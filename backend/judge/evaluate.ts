import { TestCaseVerdict } from "../models/Submission";
import { TestRunResult } from "./types";

export function normalizeOutput(s: string): string {
  const lines = s
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/, ""));

  while (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }

  return lines.join("\n");
}

export function judgeTest(
  result: TestRunResult,
  expectedOutput: string
): TestCaseVerdict {
  if (result.timedOut) return "time_limit_exceeded";
  if (result.oomKilled) return "memory_limit_exceeded";
  if (result.outputTruncated) return "output_limit_exceeded";
  if (result.exitCode !== 0) return "runtime_error";

  const actual = normalizeOutput(result.stdout);
  const expected = normalizeOutput(expectedOutput);
  return actual === expected ? "accepted" : "wrong_answer";
}
