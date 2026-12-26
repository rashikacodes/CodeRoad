import test from "node:test";
import assert from "node:assert/strict";
import { judgeTest, normalizeOutput } from "./evaluate";
import { TestRunResult } from "./types";

function makeResult(overrides: Partial<TestRunResult> = {}): TestRunResult {
  return {
    stdout: "",
    stderrTail: "",
    exitCode: 0,
    timeMs: 10,
    timedOut: false,
    oomKilled: false,
    outputTruncated: false,
    ...overrides,
  };
}

test("normalizeOutput converts CRLF, strips trailing line spaces and trailing blank lines", () => {
  assert.equal(normalizeOutput("1 2   \r\n3 4\t \r\n\r\n"), "1 2\n3 4");
  assert.equal(normalizeOutput("hello  \n\n\n"), "hello");
  assert.equal(normalizeOutput("   \r\n"), "");
});

test("judgeTest returns accepted for exact and trailing-whitespace-only differences", () => {
  assert.equal(judgeTest(makeResult({ stdout: "0 1" }), "0 1"), "accepted");
  assert.equal(
    judgeTest(makeResult({ stdout: "0 1  \r\n\r\n" }), "0 1\n"),
    "accepted"
  );
});

test("judgeTest returns wrong_answer when normalized output differs", () => {
  assert.equal(judgeTest(makeResult({ stdout: "1 0" }), "0 1"), "wrong_answer");
});

test("judgeTest returns time_limit_exceeded and prioritizes timedOut over exitCode", () => {
  assert.equal(
    judgeTest(makeResult({ timedOut: true, exitCode: 1 }), "0 1"),
    "time_limit_exceeded"
  );
});

test("judgeTest returns memory_limit_exceeded when oomKilled is true", () => {
  assert.equal(
    judgeTest(makeResult({ oomKilled: true, exitCode: 137 }), "0 1"),
    "memory_limit_exceeded"
  );
});

test("judgeTest returns output_limit_exceeded when outputTruncated is true", () => {
  assert.equal(
    judgeTest(makeResult({ outputTruncated: true, exitCode: 0 }), "0 1"),
    "output_limit_exceeded"
  );
});

test("judgeTest returns runtime_error when exitCode is non-zero", () => {
  assert.equal(
    judgeTest(makeResult({ exitCode: 139, stdout: "0 1" }), "0 1"),
    "runtime_error"
  );
});
