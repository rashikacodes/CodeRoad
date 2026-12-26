import { explainCompileError } from "./compileErrors";

export type AnalysisCategory =
  | "accepted"
  | "compile_error"
  | "runtime_crash"
  | "runtime_nonzero_exit"
  | "wrong_answer_visible"
  | "wrong_answer_hidden"
  | "time_limit"
  | "memory_limit"
  | "output_limit"
  | "internal_error";

export interface Analysis {
  category: AnalysisCategory;
  tone: "success" | "failure" | "warning";
  title: string;
  summary: string;
  concept?: string;
  questions: string[];
  location?: { line: number; column?: number };
  signal?: "SIGSEGV" | "SIGFPE" | "SIGABRT" | "OTHER";
  reveal?: string;
  nextHintAvailable: boolean;
}

export interface AnalysisCaseInput {
  index: number;
  kind: "visible" | "hidden";
  passed: boolean;
  verdict: string;
  timeMs: number;
  exitCode?: number | null;
  stderr?: string;
  tag?: string;
  input?: string;
  expected?: string;
  actual?: string;
}

export interface AnalyzeSubmissionInput {
  submission: {
    verdict: string;
    mode: "run" | "submit";
    attempt?: number;
    hintsUsed: number;
    compileOutput?: string;
    failedTag?: string;
    passedCount: number;
    totalCount: number;
    caseResults: AnalysisCaseInput[];
  };
  problem: {
    timeLimit: number;
    memoryLimit: number;
    constraints: string;
    failureHints: { tag: string; concept: string; question: string }[];
    expectedComplexity?: string;
    hintCount: number;
  };
}

const FALLBACK_TAG_HINTS: Record<string, { concept: string; question: string }> = {
  negatives: {
    concept: "Negative values",
    question: "What happens to your logic when numbers are negative?",
  },
  "all-negative": {
    concept: "All-negative inputs",
    question: "If every value in the input is negative, does your initialization still produce a valid answer?",
  },
  empty: {
    concept: "Empty input",
    question: "Does your code handle an empty input cleanly without reading out of bounds?",
  },
  minimum: {
    concept: "Minimum input size",
    question: "What does your code do on the smallest possible input allowed by the constraints?",
  },
  "min-size": {
    concept: "Minimum input size",
    question: "What does your code do on the smallest possible input allowed by the constraints?",
  },
  "max-size": {
    concept: "Maximum input size",
    question: "Does your logic still hold and stay within limits at the largest input size?",
  },
  large: {
    concept: "Large inputs",
    question: "Does your logic still hold and stay within limits at the largest input size?",
  },
  duplicates: {
    concept: "Duplicate values",
    question: "What happens when the same value appears multiple times in the input?",
  },
  overflow: {
    concept: "Integer overflow",
    question: "Could intermediate sums or products overflow a 32-bit int?",
  },
};

function lookupHiddenTagHint(
  tag: string | undefined,
  failureHints: { tag: string; concept: string; question: string }[]
): { concept?: string; question: string } {
  if (tag) {
    const custom = failureHints.find((h) => h.tag === tag);
    if (custom) {
      return { concept: custom.concept, question: custom.question };
    }
    const fallback = FALLBACK_TAG_HINTS[tag];
    if (fallback) {
      return { concept: fallback.concept, question: fallback.question };
    }
  }
  return {
    question: "What kinds of inputs are not shown in the examples?",
  };
}

function tokenize(s: string): string[] {
  return s.trim().split(/\s+/).filter(Boolean);
}

function isNumericToken(t: string): boolean {
  return /^-?\d+(?:\.\d+)?$/.test(t);
}

function sameMultiset(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const counts = new Map<string, number>();
  for (const x of a) counts.set(x, (counts.get(x) ?? 0) + 1);
  for (const x of b) {
    const c = counts.get(x);
    if (!c) return false;
    counts.set(x, c - 1);
  }
  return true;
}

function analyzeVisibleWrongAnswer(
  input: string,
  expected: string,
  actual: string
): { summary: string; concept: string; question: string } {
  if (actual.trim().length === 0) {
    return {
      concept: "No output",
      summary: `Your program printed nothing on the example with input "${input.replace(/\s+/g, " ").trim().slice(0, 80)}".`,
      question: "Did you print the result, and print it on every execution path?",
    };
  }

  const expTokens = tokenize(expected);
  const actTokens = tokenize(actual);

  if (
    expTokens.length > 0 &&
    expTokens.every(isNumericToken) &&
    actTokens.some((t) => !isNumericToken(t))
  ) {
    return {
      concept: "Extra output text",
      summary: "Your output contains text or labels where only numbers were expected.",
      question: "Did you leave debug prints or prompts like 'Answer:' in stdout?",
    };
  }

  if (expTokens.length > 1 && sameMultiset(expTokens, actTokens)) {
    return {
      concept: "Output ordering",
      summary: "Your output has the right values, but in the wrong order or format.",
      question: "Re-read the output format requirements—does the order of values matter?",
    };
  }

  if (
    expTokens.length > 0 &&
    expTokens.length === actTokens.length &&
    expTokens.every(isNumericToken) &&
    actTokens.every(isNumericToken)
  ) {
    const diffs = expTokens.map((e, i) => Number(actTokens[i]) - Number(e));
    if (diffs.every((d) => d === 1) || diffs.every((d) => d === -1)) {
      return {
        concept: "Off-by-one",
        summary: "Every printed number is off by 1 from the expected output.",
        question: "Check for an off-by-one error or 0-based vs 1-based indexing.",
      };
    }
  }

  if (expTokens.length !== actTokens.length) {
    return {
      concept: "Output count mismatch",
      summary: `Your output has the wrong number of values: expected ${expTokens.length}, got ${actTokens.length}.`,
      question: "Does your program print once per answer and match the exact output format?",
    };
  }

  return {
    concept: "Logic mismatch",
    summary: `Your output did not match the expected answer on the example with input "${input.replace(/\s+/g, " ").trim().slice(0, 80)}".`,
    question: "Trace the example by hand and compare each step with what your code does.",
  };
}

export function analyzeSubmission({
  submission,
  problem,
}: AnalyzeSubmissionInput): Analysis {
  const { verdict, mode, attempt, hintsUsed, compileOutput, failedTag, caseResults } =
    submission;

  const nextHintAvailable =
    hintsUsed < problem.hintCount &&
    verdict !== "accepted" &&
    verdict !== "internal_error";

  if (verdict === "accepted") {
    const questions = ["What is the time and space complexity of your solution?"];
    if (hintsUsed > 0) {
      questions.push("Which hint changed your approach?");
    }

    if (mode === "run") {
      return {
        category: "accepted",
        tone: "warning",
        title: "Visible examples passed. Now submit to test hidden cases.",
        summary:
          "Your solution passed all sample test cases. Submit to verify it against hidden edge cases.",
        questions: questions.slice(0, 3),
        nextHintAvailable: false,
      };
    }

    return {
      category: "accepted",
      tone: "success",
      title: "Accepted",
      summary: `All ${submission.totalCount} test cases passed.`,
      questions: questions.slice(0, 3),
      ...(problem.expectedComplexity
        ? { reveal: `Intended complexity: ${problem.expectedComplexity}` }
        : {}),
      nextHintAvailable: false,
    };
  }

  if (verdict === "internal_error") {
    return {
      category: "internal_error",
      tone: "warning",
      title: "Internal Error",
      summary: "This was a problem on our side, not in your code. Try again.",
      questions: ["Try submitting again in a moment."],
      nextHintAvailable: false,
    };
  }

  if (verdict === "compile_error") {
    const raw = compileOutput ?? "";
    if (/Compilation timed out/i.test(raw)) {
      return {
        category: "compile_error",
        tone: "warning",
        title: "Compilation Timed Out",
        summary: "Your code took too long to compile within the compiler time limit.",
        concept: "Compile timeout",
        questions: [
          "Are you using heavy templates or deep compile-time recursion?",
        ],
        nextHintAvailable,
      };
    }

    const match = raw.match(/solution\.cpp:(\d+):(\d+):\s*error:\s*(.+)/);
    const location = match
      ? { line: Number(match[1]), column: Number(match[2]) }
      : undefined;
    const errMsg = match ? match[3] : raw.split(/\r?\n/)[0] ?? "";
    const explained = explainCompileError(errMsg);

    return {
      category: "compile_error",
      tone: "warning",
      title: "Compile Error",
      summary: explained.summary,
      concept: explained.concept,
      questions: [explained.question],
      ...(location ? { location } : {}),
      nextHintAvailable,
    };
  }

  const firstFailure = caseResults.find((c) => !c.passed);

  if (verdict === "runtime_error") {
    const exitCode = firstFailure?.exitCode;
    const isVisible = firstFailure?.kind === "visible";
    const caseContext = isVisible
      ? `on the example with input "${(firstFailure.input ?? "").replace(/\s+/g, " ").trim().slice(0, 80)}"`
      : "on a hidden test";

    if (exitCode === 139) {
      const hiddenHint = !isVisible
        ? lookupHiddenTagHint(failedTag ?? firstFailure?.tag, problem.failureHints)
        : null;
      return {
        category: "runtime_crash",
        tone: "failure",
        title: "Runtime Crash (SIGSEGV)",
        signal: "SIGSEGV",
        summary: `Your program crashed with a segmentation fault ${caseContext}. This usually means an out-of-bounds array/vector access, a null or dangling pointer, or runaway recursion.`,
        concept: hiddenHint?.concept ?? "Invalid memory access",
        questions: [
          hiddenHint?.question ??
            "Could an array or vector index be negative or >= size?",
        ].slice(0, 3),
        nextHintAvailable,
      };
    }

    if (exitCode === 136) {
      const hiddenHint = !isVisible
        ? lookupHiddenTagHint(failedTag ?? firstFailure?.tag, problem.failureHints)
        : null;
      return {
        category: "runtime_crash",
        tone: "failure",
        title: "Runtime Crash (SIGFPE)",
        signal: "SIGFPE",
        summary: `Your program crashed with an arithmetic exception ${caseContext}, typically caused by division or modulo by zero (or INT_MIN / -1).`,
        concept: hiddenHint?.concept ?? "Division by zero",
        questions: [
          hiddenHint?.question ??
            "Can any divisor or modulo operand ever be zero?",
        ].slice(0, 3),
        nextHintAvailable,
      };
    }

    if (exitCode === 134) {
      const stderr = isVisible ? firstFailure?.stderr ?? "" : "";
      let detail = "Your program aborted abnormally (SIGABRT).";
      let concept = "Aborted";
      let question = "Check assertions, container bounds, and memory allocations.";

      if (/out_of_range/i.test(stderr)) {
        detail = `Your program aborted ${caseContext} because a .at() or vector access was out of range.`;
        concept = "Out-of-range access";
        question = "Are you indexing past the end of a vector or string?";
      } else if (/bad_alloc/i.test(stderr)) {
        detail = `Your program aborted ${caseContext} because a memory allocation was too large.`;
        concept = "Allocation failure";
        question = "Are you trying to allocate an array or vector larger than needed?";
      } else {
        detail = `Your program aborted (SIGABRT) ${caseContext}.`;
      }

      if (!isVisible) {
        const hiddenHint = lookupHiddenTagHint(
          failedTag ?? firstFailure?.tag,
          problem.failureHints
        );
        if (hiddenHint.concept) concept = hiddenHint.concept;
        question = hiddenHint.question;
      }

      return {
        category: "runtime_crash",
        tone: "failure",
        title: "Runtime Crash (SIGABRT)",
        signal: "SIGABRT",
        summary: detail,
        concept,
        questions: [question],
        nextHintAvailable,
      };
    }

    const hiddenHint = !isVisible
      ? lookupHiddenTagHint(failedTag ?? firstFailure?.tag, problem.failureHints)
      : null;

    return {
      category: "runtime_nonzero_exit",
      tone: "failure",
      title: "Non-zero Exit Code",
      signal: "OTHER",
      summary: `Your program exited with code ${exitCode ?? "non-zero"} ${caseContext}.`,
      ...(hiddenHint?.concept ? { concept: hiddenHint.concept } : {}),
      questions: [
        hiddenHint?.question ?? "Does main return 0 on every path?",
      ],
      nextHintAvailable,
    };
  }

  if (verdict === "wrong_answer") {
    if (firstFailure?.kind === "visible") {
      const detail = analyzeVisibleWrongAnswer(
        firstFailure.input ?? "",
        firstFailure.expected ?? "",
        firstFailure.actual ?? ""
      );
      return {
        category: "wrong_answer_visible",
        tone: "failure",
        title: "Wrong Answer on Example",
        summary: detail.summary,
        concept: detail.concept,
        questions: [detail.question],
        nextHintAvailable,
      };
    }

    const tag = failedTag ?? firstFailure?.tag;
    const hint = lookupHiddenTagHint(tag, problem.failureHints);
    return {
      category: "wrong_answer_hidden",
      tone: "failure",
      title: "Wrong Answer on Hidden Test",
      summary:
        "Your code passes the examples, but fails a hidden test.",
      ...(hint.concept ? { concept: hint.concept } : {}),
      questions: [hint.question],
      nextHintAvailable,
    };
  }

  if (verdict === "time_limit_exceeded") {
    const seconds = (problem.timeLimit / 1000).toFixed(
      problem.timeLimit % 1000 === 0 ? 0 : 1
    );
    const canReveal =
      Boolean(problem.expectedComplexity) &&
      ((attempt !== undefined && attempt >= 3) || hintsUsed >= 2);

    return {
      category: "time_limit",
      tone: "failure",
      title: "Time Limit Exceeded",
      summary: `Your program did not finish within the ${seconds}s time limit.`,
      concept: "Time complexity",
      questions: [
        `How many basic operations does your approach perform when n is at its maximum? (${problem.constraints.replace(/\s+/g, " ").trim()})`,
        "Is some work repeated that could be remembered or avoided?",
      ],
      ...(canReveal
        ? { reveal: `Intended complexity: ${problem.expectedComplexity}` }
        : {}),
      nextHintAvailable,
    };
  }

  if (verdict === "memory_limit_exceeded") {
    return {
      category: "memory_limit",
      tone: "failure",
      title: "Memory Limit Exceeded",
      summary: `Your program exceeded the ${problem.memoryLimit} MB memory limit.`,
      concept: "Memory usage",
      questions: [
        "How large do your data structures grow relative to n?",
        "Do you need to store everything at once, or can you discard old state?",
      ],
      nextHintAvailable,
    };
  }

  if (verdict === "output_limit_exceeded") {
    return {
      category: "output_limit",
      tone: "failure",
      title: "Output Limit Exceeded",
      summary:
        "Your program printed too much output, which usually means an infinite loop that prints or leftover debug output.",
      concept: "Excessive output",
      questions: [
        "Can your loop condition ever become false, and did you remove all debug prints?",
      ],
      nextHintAvailable,
    };
  }

  return {
    category: "internal_error",
    tone: "warning",
    title: "Internal Error",
    summary: "This was a problem on our side, not in your code. Try again.",
    questions: ["Try submitting again in a moment."],
    nextHintAvailable: false,
  };
}
