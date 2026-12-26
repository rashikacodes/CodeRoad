import { ICaseResult, SubmissionVerdict } from "../models/Submission";
import { judgeTest } from "./evaluate";
import { Runner, Sandbox } from "./types";

export interface TestSpec {
  input: string;
  expectedOutput: string;
  kind: "visible" | "hidden";
  tag?: string;
}

export interface EvalInput {
  runner: Runner;
  code: string;
  tests: TestSpec[];
  mode: "run" | "submit";
  timeLimitMs: number;
  memoryLimitMb: number;
  passDevOutputs?: boolean;
}

export type CaseRecord = ICaseResult;

export interface EvalOutput {
  verdict: SubmissionVerdict;
  passedCount: number;
  totalCount: number;
  runtimeMs: number;
  failedTag?: string;
  compileOutput?: string;
  caseResults: CaseRecord[];
}

export async function runSubmission(input: EvalInput): Promise<EvalOutput> {
  const activeTests =
    input.mode === "run"
      ? input.tests.filter((t) => t.kind === "visible")
      : input.tests;

  const totalCount = activeTests.length;
  let sandbox: Sandbox | null = null;

  try {
    sandbox = await input.runner.createSandbox({
      language: "cpp",
      code: input.code,
      timeLimitMs: input.timeLimitMs,
      memoryLimitMb: input.memoryLimitMb,
      ...(input.passDevOutputs
        ? { devExpectedOutputs: activeTests.map((t) => t.expectedOutput) }
        : {}),
    });

    const compileResult = await sandbox.compile();
    if (!compileResult.ok) {
      return {
        verdict: "compile_error",
        passedCount: 0,
        totalCount,
        runtimeMs: 0,
        compileOutput: compileResult.output.slice(0, 4000),
        caseResults: [],
      };
    }

    const caseResults: CaseRecord[] = [];
    let passedCount = 0;
    let runtimeMs = 0;
    let overallVerdict: SubmissionVerdict = "accepted";
    let failedTag: string | undefined;

    for (let i = 0; i < activeTests.length; i++) {
      const test = activeTests[i];
      const runResult = await sandbox.runTest(test.input, i);
      const verdict = judgeTest(runResult, test.expectedOutput);
      const passed = verdict === "accepted";

      runtimeMs = Math.max(runtimeMs, runResult.timeMs);
      if (passed) {
        passedCount++;
      } else if (overallVerdict === "accepted") {
        overallVerdict = verdict;
        if (test.kind === "hidden" && test.tag) {
          failedTag = test.tag;
        }
      }

      if (test.kind === "visible") {
        caseResults.push({
          index: i + 1,
          kind: "visible",
          passed,
          verdict,
          timeMs: runResult.timeMs,
          exitCode: runResult.exitCode,
          stderr: runResult.stderrTail.slice(-500),
          ...(test.tag ? { tag: test.tag } : {}),
          input: test.input.slice(0, 2000),
          expected: test.expectedOutput.slice(0, 2000),
          actual: runResult.stdout.slice(0, 2000),
        });
      } else {
        caseResults.push({
          index: i + 1,
          kind: "hidden",
          passed,
          verdict,
          timeMs: runResult.timeMs,
          exitCode: runResult.exitCode,
          ...(!passed && test.tag ? { tag: test.tag } : {}),
        });
      }

      if (!passed && input.mode === "submit") {
        break;
      }
    }

    return {
      verdict: overallVerdict,
      passedCount,
      totalCount,
      runtimeMs,
      ...(failedTag ? { failedTag } : {}),
      caseResults,
    };
  } finally {
    if (sandbox) {
      await sandbox.dispose();
    }
  }
}
