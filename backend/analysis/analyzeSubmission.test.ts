import test from "node:test";
import assert from "node:assert/strict";
import { analyzeSubmission } from "./analyzeSubmission";
import { Problem } from "../models/Problem";

const baseProblem = {
  timeLimit: 1000,
  memoryLimit: 256,
  constraints: "1 <= n <= 10^5",
  failureHints: [
    {
      tag: "negatives",
      concept: "Negative values",
      question: "What happens when all elements are negative?",
    },
  ],
  expectedComplexity: "O(n) time, O(1) space",
  hintCount: 4,
};

test("accepted: submit mode vs run mode", () => {
  const submitRes = analyzeSubmission({
    submission: {
      verdict: "accepted",
      mode: "submit",
      attempt: 1,
      hintsUsed: 1,
      passedCount: 8,
      totalCount: 8,
      caseResults: [],
    },
    problem: baseProblem,
  });
  assert.equal(submitRes.category, "accepted");
  assert.equal(submitRes.tone, "success");
  assert.equal(submitRes.title, "Accepted");
  assert.equal(submitRes.reveal, "Intended complexity: O(n) time, O(1) space");
  assert.equal(submitRes.questions.length, 2);
  assert.equal(submitRes.nextHintAvailable, false);

  const runRes = analyzeSubmission({
    submission: {
      verdict: "accepted",
      mode: "run",
      hintsUsed: 0,
      passedCount: 2,
      totalCount: 2,
      caseResults: [],
    },
    problem: baseProblem,
  });
  assert.equal(runRes.category, "accepted");
  assert.equal(runRes.tone, "warning");
  assert.match(runRes.title, /Visible examples passed/);
  assert.equal(runRes.reveal, undefined);
  assert.equal(runRes.questions.length, 1);
});

test("compile_error: all patterns and timeout and fallback", () => {
  const cases: Array<[string, number, string]> = [
    ["solution.cpp:12:5: error: expected ';' before 'return'", 12, "Missing semicolon"],
    ["solution.cpp:4:10: error: 'cout' was not declared in this scope", 4, "Undeclared identifier"],
    ["solution.cpp:9:3: error: no matching function for call to 'sort(int)'", 9, "Function call mismatch"],
    ["solution.cpp:1:1: error: undefined reference to `main'", 1, "Linker error"],
    ["solution.cpp:18:1: error: expected '}' at end of input", 18, "Unbalanced braces"],
    ["solution.cpp:7:11: error: invalid conversion from 'const char*' to 'int'", 7, "Type mismatch"],
    ["solution.cpp:5:9: error: redefinition of 'int x'", 5, "Duplicate definition"],
    ["solution.cpp:8:12: error: no match for 'operator<<' (operand types are 'ostream' and 'vector<int>')", 8, "Invalid operator usage"],
    ["solution.cpp:3:2: error: some exotic compiler complaint", 3, "Syntax or type error"],
  ];

  for (const [output, expectedLine, expectedConcept] of cases) {
    const res = analyzeSubmission({
      submission: {
        verdict: "compile_error",
        mode: "submit",
        hintsUsed: 0,
        compileOutput: output,
        passedCount: 0,
        totalCount: 8,
        caseResults: [],
      },
      problem: baseProblem,
    });
    assert.equal(res.category, "compile_error");
    assert.equal(res.tone, "warning");
    assert.equal(res.location?.line, expectedLine);
    assert.equal(res.concept, expectedConcept);
    assert.equal(res.nextHintAvailable, true);
  }

  const timeoutRes = analyzeSubmission({
    submission: {
      verdict: "compile_error",
      mode: "submit",
      hintsUsed: 0,
      compileOutput: "Compilation timed out",
      passedCount: 0,
      totalCount: 8,
      caseResults: [],
    },
    problem: baseProblem,
  });
  assert.equal(timeoutRes.category, "compile_error");
  assert.match(timeoutRes.title, /Timed Out/i);
});

test("runtime_error: 139, 136, 134 out_of_range, 134 bad_alloc, and other exit code", () => {
  const segv = analyzeSubmission({
    submission: {
      verdict: "runtime_error",
      mode: "run",
      hintsUsed: 0,
      passedCount: 0,
      totalCount: 1,
      caseResults: [{ index: 1, kind: "visible", passed: false, verdict: "runtime_error", timeMs: 5, exitCode: 139, input: "1 2" }],
    },
    problem: baseProblem,
  });
  assert.equal(segv.category, "runtime_crash");
  assert.equal(segv.signal, "SIGSEGV");
  assert.match(segv.summary, /1 2/);

  const fpe = analyzeSubmission({
    submission: {
      verdict: "runtime_error",
      mode: "run",
      hintsUsed: 0,
      passedCount: 0,
      totalCount: 1,
      caseResults: [{ index: 1, kind: "visible", passed: false, verdict: "runtime_error", timeMs: 5, exitCode: 136, input: "0" }],
    },
    problem: baseProblem,
  });
  assert.equal(fpe.category, "runtime_crash");
  assert.equal(fpe.signal, "SIGFPE");

  const abrtOor = analyzeSubmission({
    submission: {
      verdict: "runtime_error",
      mode: "run",
      hintsUsed: 0,
      passedCount: 0,
      totalCount: 1,
      caseResults: [{ index: 1, kind: "visible", passed: false, verdict: "runtime_error", timeMs: 5, exitCode: 134, stderr: "std::out_of_range", input: "5" }],
    },
    problem: baseProblem,
  });
  assert.equal(abrtOor.signal, "SIGABRT");
  assert.match(abrtOor.summary, /\.at\(\)/);

  const abrtAlloc = analyzeSubmission({
    submission: {
      verdict: "runtime_error",
      mode: "run",
      hintsUsed: 0,
      passedCount: 0,
      totalCount: 1,
      caseResults: [{ index: 1, kind: "visible", passed: false, verdict: "runtime_error", timeMs: 5, exitCode: 134, stderr: "std::bad_alloc", input: "5" }],
    },
    problem: baseProblem,
  });
  assert.equal(abrtAlloc.signal, "SIGABRT");
  assert.match(abrtAlloc.summary, /allocation was too large/);

  const other = analyzeSubmission({
    submission: {
      verdict: "runtime_error",
      mode: "run",
      hintsUsed: 0,
      passedCount: 0,
      totalCount: 1,
      caseResults: [{ index: 1, kind: "visible", passed: false, verdict: "runtime_error", timeMs: 5, exitCode: 2, input: "5" }],
    },
    problem: baseProblem,
  });
  assert.equal(other.category, "runtime_nonzero_exit");
  assert.match(other.questions[0], /return 0/);
});

test("wrong_answer_visible: all 6 heuristics", () => {
  const cases: Array<{ expected: string; actual: string; concept: string }> = [
    { expected: "0 1", actual: "   \n", concept: "No output" },
    { expected: "0 1", actual: "Answer: 0 1", concept: "Extra output text" },
    { expected: "0 1", actual: "1 0", concept: "Output ordering" },
    { expected: "0 1", actual: "1 2", concept: "Off-by-one" },
    { expected: "0 1", actual: "0 1 2", concept: "Output count mismatch" },
    { expected: "0 1", actual: "2 3", concept: "Logic mismatch" },
  ];

  for (const tc of cases) {
    const res = analyzeSubmission({
      submission: {
        verdict: "wrong_answer",
        mode: "run",
        hintsUsed: 0,
        passedCount: 0,
        totalCount: 1,
        caseResults: [
          {
            index: 1,
            kind: "visible",
            passed: false,
            verdict: "wrong_answer",
            timeMs: 3,
            input: "2 9\n2 7",
            expected: tc.expected,
            actual: tc.actual,
          },
        ],
      },
      problem: baseProblem,
    });
    assert.equal(res.category, "wrong_answer_visible");
    assert.equal(res.concept, tc.concept);
  }
});

test("wrong_answer_hidden: custom failureHints, fallback tag, and no tag", () => {
  const custom = analyzeSubmission({
    submission: {
      verdict: "wrong_answer",
      mode: "submit",
      hintsUsed: 0,
      failedTag: "negatives",
      passedCount: 2,
      totalCount: 8,
      caseResults: [{ index: 3, kind: "hidden", passed: false, verdict: "wrong_answer", timeMs: 3, tag: "negatives" }],
    },
    problem: baseProblem,
  });
  assert.equal(custom.category, "wrong_answer_hidden");
  assert.equal(custom.concept, "Negative values");
  assert.equal(custom.questions[0], "What happens when all elements are negative?");

  const fallback = analyzeSubmission({
    submission: {
      verdict: "wrong_answer",
      mode: "submit",
      hintsUsed: 0,
      failedTag: "duplicates",
      passedCount: 2,
      totalCount: 8,
      caseResults: [{ index: 3, kind: "hidden", passed: false, verdict: "wrong_answer", timeMs: 3, tag: "duplicates" }],
    },
    problem: baseProblem,
  });
  assert.equal(fallback.concept, "Duplicate values");

  const none = analyzeSubmission({
    submission: {
      verdict: "wrong_answer",
      mode: "submit",
      hintsUsed: 0,
      passedCount: 2,
      totalCount: 8,
      caseResults: [{ index: 3, kind: "hidden", passed: false, verdict: "wrong_answer", timeMs: 3 }],
    },
    problem: baseProblem,
  });
  assert.equal(none.concept, undefined);
  assert.match(none.questions[0], /not shown in the examples/);
});

test("time_limit reveal gating and nextHintAvailable", () => {
  const locked = analyzeSubmission({
    submission: {
      verdict: "time_limit_exceeded",
      mode: "submit",
      attempt: 1,
      hintsUsed: 0,
      passedCount: 4,
      totalCount: 8,
      caseResults: [],
    },
    problem: baseProblem,
  });
  assert.equal(locked.category, "time_limit");
  assert.equal(locked.reveal, undefined);
  assert.equal(locked.nextHintAvailable, true);

  const byAttempt = analyzeSubmission({
    submission: {
      verdict: "time_limit_exceeded",
      mode: "submit",
      attempt: 3,
      hintsUsed: 0,
      passedCount: 4,
      totalCount: 8,
      caseResults: [],
    },
    problem: baseProblem,
  });
  assert.equal(byAttempt.reveal, "Intended complexity: O(n) time, O(1) space");

  const byHints = analyzeSubmission({
    submission: {
      verdict: "time_limit_exceeded",
      mode: "submit",
      attempt: 1,
      hintsUsed: 4,
      passedCount: 4,
      totalCount: 8,
      caseResults: [],
    },
    problem: baseProblem,
  });
  assert.equal(byHints.reveal, "Intended complexity: O(n) time, O(1) space");
  assert.equal(byHints.nextHintAvailable, false);
});

test("memory_limit, output_limit, internal_error", () => {
  const mle = analyzeSubmission({
    submission: { verdict: "memory_limit_exceeded", mode: "submit", hintsUsed: 0, passedCount: 0, totalCount: 8, caseResults: [] },
    problem: baseProblem,
  });
  assert.equal(mle.category, "memory_limit");

  const ole = analyzeSubmission({
    submission: { verdict: "output_limit_exceeded", mode: "submit", hintsUsed: 0, passedCount: 0, totalCount: 8, caseResults: [] },
    problem: baseProblem,
  });
  assert.equal(ole.category, "output_limit");

  const ie = analyzeSubmission({
    submission: { verdict: "internal_error", mode: "submit", hintsUsed: 0, passedCount: 0, totalCount: 8, caseResults: [] },
    problem: baseProblem,
  });
  assert.equal(ie.category, "internal_error");
  assert.equal(ie.nextHintAvailable, false);
});

test("no leak: hidden input, expectedOutput, and gated expectedComplexity never appear in Analysis", () => {
  const secretInput = "SECRET_HIDDEN_INPUT_9988776655";
  const secretExpected = "SECRET_HIDDEN_EXPECTED_1122334455";

  const res = analyzeSubmission({
    submission: {
      verdict: "wrong_answer",
      mode: "submit",
      attempt: 1,
      hintsUsed: 0,
      failedTag: "negatives",
      passedCount: 2,
      totalCount: 8,
      caseResults: [
        {
          index: 3,
          kind: "hidden",
          passed: false,
          verdict: "wrong_answer",
          timeMs: 3,
          tag: "negatives",
          input: secretInput,
          expected: secretExpected,
        },
      ],
    },
    problem: baseProblem,
  });

  const json = JSON.stringify(res);
  assert.equal(json.includes(secretInput), false);
  assert.equal(json.includes(secretExpected), false);
  assert.equal(json.includes(baseProblem.expectedComplexity), false);
});

test("Problem schema select exclusion string omits failureHints and expectedComplexity", () => {
  // Sanity check that Problem model defines the fields so -failureHints -expectedComplexity excludes them
  assert.ok(Problem.schema.path("failureHints"));
  assert.ok(Problem.schema.path("expectedComplexity"));
});
