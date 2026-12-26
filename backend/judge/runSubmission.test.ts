import test from "node:test";
import assert from "node:assert/strict";
import { runSubmission, TestSpec } from "./runSubmission";
import { Runner, Sandbox, SandboxRequest, TestRunResult } from "./types";

interface StubOptions {
  compileResult?: { ok: boolean; output: string };
  outputs?: Array<Partial<TestRunResult> | Error>;
  onDispose?: () => void;
  onRunTest?: (index: number) => void;
}

function makeStubRunner(opts: StubOptions): Runner {
  return {
    async createSandbox(_req: SandboxRequest): Promise<Sandbox> {
      return {
        async compile() {
          return opts.compileResult ?? { ok: true, output: "" };
        },
        async runTest(_input: string, index: number): Promise<TestRunResult> {
          opts.onRunTest?.(index);
          const item = opts.outputs?.[index];
          if (item instanceof Error) throw item;
          return {
            stdout: "",
            stderrTail: "",
            exitCode: 0,
            timeMs: 5,
            timedOut: false,
            oomKilled: false,
            outputTruncated: false,
            ...(item ?? {}),
          };
        },
        async dispose() {
          opts.onDispose?.();
        },
      };
    },
  };
}

const sampleTests: TestSpec[] = [
  { kind: "visible", input: "1 2", expectedOutput: "3", tag: "basic" },
  { kind: "hidden", input: "-1 -2", expectedOutput: "-3", tag: "negatives" },
  { kind: "hidden", input: "0 0", expectedOutput: "0", tag: "zero" },
];

test("runSubmission: all pass -> accepted", async () => {
  let disposed = false;
  const runner = makeStubRunner({
    outputs: [
      { stdout: "3", stderrTail: "vis-warn", exitCode: 0 },
      { stdout: "-3", stderrTail: "hid-secret", exitCode: 0 },
      { stdout: "0", stderrTail: "hid-secret-2", exitCode: 0 },
    ],
    onDispose: () => {
      disposed = true;
    },
  });

  const res = await runSubmission({
    runner,
    code: "int main(){}",
    tests: sampleTests,
    mode: "submit",
    timeLimitMs: 1000,
    memoryLimitMb: 64,
  });

  assert.equal(res.verdict, "accepted");
  assert.equal(res.passedCount, 3);
  assert.equal(res.totalCount, 3);
  assert.equal(res.failedTag, undefined);
  assert.equal(disposed, true);
  assert.equal(res.caseResults[0].input, "1 2");
  assert.equal(res.caseResults[0].exitCode, 0);
  assert.equal(res.caseResults[0].stderr, "vis-warn");
  assert.equal(res.caseResults[1].exitCode, 0);
  assert.equal(res.caseResults[1].stderr, undefined);
  assert.equal(res.caseResults[1].input, undefined);
  assert.equal(res.caseResults[1].expected, undefined);
  assert.equal(res.caseResults[1].actual, undefined);
});

test("runSubmission: compile error", async () => {
  let disposed = false;
  const runner = makeStubRunner({
    compileResult: { ok: false, output: "error: missing ;" },
    onDispose: () => {
      disposed = true;
    },
  });

  const res = await runSubmission({
    runner,
    code: "bad",
    tests: sampleTests,
    mode: "submit",
    timeLimitMs: 1000,
    memoryLimitMb: 64,
  });

  assert.equal(res.verdict, "compile_error");
  assert.equal(res.compileOutput, "error: missing ;");
  assert.equal(res.passedCount, 0);
  assert.equal(res.totalCount, 3);
  assert.equal(res.caseResults.length, 0);
  assert.equal(disposed, true);
});

test("runSubmission: submit mode stops at first failure and sets failedTag for hidden case", async () => {
  const ranIndices: number[] = [];
  const runner = makeStubRunner({
    outputs: [
      { stdout: "3", exitCode: 0 },
      { stdout: "999", stderrTail: "hidden-stderr", exitCode: 139 },
      { stdout: "0" },
    ],
    onRunTest: (i) => ranIndices.push(i),
  });

  const res = await runSubmission({
    runner,
    code: "int main(){}",
    tests: sampleTests,
    mode: "submit",
    timeLimitMs: 1000,
    memoryLimitMb: 64,
  });

  assert.deepEqual(ranIndices, [0, 1]);
  assert.equal(res.verdict, "runtime_error");
  assert.equal(res.passedCount, 1);
  assert.equal(res.totalCount, 3);
  assert.equal(res.failedTag, "negatives");
  assert.equal(res.caseResults.length, 2);
  assert.equal(res.caseResults[1].kind, "hidden");
  assert.equal(res.caseResults[1].tag, "negatives");
  assert.equal(res.caseResults[1].exitCode, 139);
  assert.equal(res.caseResults[1].stderr, undefined);
  assert.equal(res.caseResults[1].input, undefined);
  assert.equal(res.caseResults[1].expected, undefined);
  assert.equal(res.caseResults[1].actual, undefined);
});

test("runSubmission: run mode never runs hidden tests", async () => {
  const ranIndices: number[] = [];
  const runner = makeStubRunner({
    outputs: [{ stdout: "3" }, { stdout: "-3" }, { stdout: "0" }],
    onRunTest: (i) => ranIndices.push(i),
  });

  const res = await runSubmission({
    runner,
    code: "int main(){}",
    tests: sampleTests,
    mode: "run",
    timeLimitMs: 1000,
    memoryLimitMb: 64,
  });

  assert.deepEqual(ranIndices, [0]);
  assert.equal(res.verdict, "accepted");
  assert.equal(res.passedCount, 1);
  assert.equal(res.totalCount, 1);
});

test("runSubmission: dispose is called even when runTest throws", async () => {
  let disposed = false;
  const runner = makeStubRunner({
    outputs: [new Error("boom")],
    onDispose: () => {
      disposed = true;
    },
  });

  await assert.rejects(
    runSubmission({
      runner,
      code: "int main(){}",
      tests: sampleTests,
      mode: "submit",
      timeLimitMs: 1000,
      memoryLimitMb: 64,
    }),
    /boom/
  );
  assert.equal(disposed, true);
});
