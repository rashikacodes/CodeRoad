import mongoose from "mongoose";
import { env } from "../config/env";
import { connectDB } from "../db/connect";
import { Problem } from "../models/Problem";
import {
  ICaseResult,
  ISubmission,
  Submission,
  SubmissionVerdict,
} from "../models/Submission";
import { judgeTest } from "./evaluate";
import { getRunner } from "./runners";
import { Sandbox } from "./types";

const STALE_JOB_MS = 2 * 60 * 1000;
let shuttingDown = false;
let currentJobPromise: Promise<void> | null = null;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function recoverStaleJobs(): Promise<void> {
  const cutoff = new Date(Date.now() - STALE_JOB_MS);
  const res = await Submission.updateMany(
    { status: "running", startedAt: { $lt: cutoff } },
    { $set: { status: "queued" }, $unset: { startedAt: 1 } }
  );
  if (res.modifiedCount > 0) {
    console.log(`[worker] Requeued ${res.modifiedCount} stale submission(s)`);
  }
}

async function processSubmission(submission: ISubmission): Promise<void> {
  let sandbox: Sandbox | null = null;

  try {
    const problem = await Problem.findById(submission.problem).lean();
    if (!problem) {
      throw new Error(`Problem not found for submission ${submission._id}`);
    }

    const tests: Array<{
      kind: "visible" | "hidden";
      input: string;
      expectedOutput: string;
      tag?: string;
    }> = [
      ...problem.visibleTestCases.map((tc) => ({
        kind: "visible" as const,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        tag: tc.tag,
      })),
      ...(submission.mode === "submit"
        ? problem.hiddenTestCases.map((tc) => ({
            kind: "hidden" as const,
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            tag: tc.tag,
          }))
        : []),
    ];

    const totalCount = tests.length;
    const runner = getRunner();
    sandbox = await runner.createSandbox({
      language: submission.language,
      code: submission.code,
      timeLimitMs: problem.timeLimit,
      memoryLimitMb: problem.memoryLimit,
      ...(env.judgeRunner === "fake"
        ? { devExpectedOutputs: tests.map((t) => t.expectedOutput) }
        : {}),
    });

    const compileResult = await sandbox.compile();
    if (!compileResult.ok) {
      await Submission.findByIdAndUpdate(submission._id, {
        $set: {
          status: "done",
          active: false,
          verdict: "compile_error",
          compileOutput: compileResult.output.slice(0, 4000),
          passedCount: 0,
          totalCount,
          runtimeMs: 0,
          caseResults: [],
          finishedAt: new Date(),
        },
      });
      return;
    }

    const caseResults: ICaseResult[] = [];
    let passedCount = 0;
    let runtimeMs = 0;
    let overallVerdict: SubmissionVerdict = "accepted";
    let failedTag: string | undefined;

    for (let i = 0; i < tests.length; i++) {
      const test = tests[i];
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
          ...(!passed && test.tag ? { tag: test.tag } : {}),
        });
      }

      if (!passed && submission.mode === "submit") {
        break;
      }
    }

    await Submission.findByIdAndUpdate(submission._id, {
      $set: {
        status: "done",
        active: false,
        verdict: overallVerdict,
        passedCount,
        totalCount,
        runtimeMs,
        caseResults,
        ...(failedTag ? { failedTag } : {}),
        finishedAt: new Date(),
      },
    });
  } catch (err) {
    console.error(`[worker] Error processing submission ${submission._id}:`, err);
    await Submission.findByIdAndUpdate(submission._id, {
      $set: {
        status: "done",
        active: false,
        verdict: "internal_error",
        finishedAt: new Date(),
      },
    });
  } finally {
    if (sandbox) {
      try {
        await sandbox.dispose();
      } catch (disposeErr) {
        console.error("[worker] Failed to dispose sandbox:", disposeErr);
      }
    }
  }
}

async function pollLoop(): Promise<void> {
  while (!shuttingDown) {
    try {
      const job = await Submission.findOneAndUpdate(
        { status: "queued" },
        { status: "running", startedAt: new Date() },
        { sort: { createdAt: 1 }, new: true }
      );

      if (job) {
        currentJobPromise = processSubmission(job);
        await currentJobPromise;
        currentJobPromise = null;
        continue;
      }
    } catch (err) {
      console.error("[worker] Poll loop error:", err);
    }

    await sleep(env.judgePollMs);
  }
}

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  console.log(`[worker] Received ${signal}, shutting down...`);
  shuttingDown = true;

  if (currentJobPromise) {
    await currentJobPromise;
  }

  await mongoose.disconnect();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

async function start(): Promise<void> {
  await connectDB();
  await recoverStaleJobs();
  console.log(
    `[worker] Started (runner=${env.judgeRunner}, pollMs=${env.judgePollMs})`
  );
  await pollLoop();
}

start().catch((err) => {
  console.error("[worker] Fatal startup error:", err);
  mongoose.disconnect().finally(() => process.exit(1));
});
