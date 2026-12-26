import mongoose from "mongoose";
import { env } from "../config/env";
import { connectDB } from "../db/connect";
import { Problem } from "../models/Problem";
import { Submission } from "../models/Submission";
import { runSubmission, TestSpec } from "./runSubmission";
import { getRunner } from "./runners";
import {
  isDockerAvailable,
  judgeImageExists,
  removeAllJudgeContainers,
} from "./runners/dockerRunner";
import { ISubmission } from "../models/Submission";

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
  try {
    const problem = await Problem.findById(submission.problem).lean();
    if (!problem) {
      throw new Error(`Problem not found for submission ${submission._id}`);
    }

    const tests: TestSpec[] = [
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

    const runner = getRunner();
    const result = await runSubmission({
      runner,
      code: submission.code,
      tests,
      mode: submission.mode,
      timeLimitMs: problem.timeLimit,
      memoryLimitMb: problem.memoryLimit,
      passDevOutputs: env.judgeRunner === "fake",
    });

    await Submission.findByIdAndUpdate(submission._id, {
      $set: {
        status: "done",
        active: false,
        verdict: result.verdict,
        passedCount: result.passedCount,
        totalCount: result.totalCount,
        runtimeMs: result.runtimeMs,
        caseResults: result.caseResults,
        ...(result.compileOutput ? { compileOutput: result.compileOutput } : {}),
        ...(result.failedTag ? { failedTag: result.failedTag } : {}),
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
  getRunner(); // Fail closed in production if fake runner is configured

  if (env.judgeRunner === "fake") {
    console.warn(
      "[worker] WARNING: Running in FAKE mode — any submission containing a // fake:... marker will be judged by marker!"
    );
  } else {
    const dockerOk = await isDockerAvailable();
    if (!dockerOk) {
      console.error("Docker is not running. Start Docker Desktop and retry.");
      process.exit(1);
    }
    const imageOk = await judgeImageExists();
    if (!imageOk) {
      console.error("Judge image missing. Run: npm run judge:build");
      process.exit(1);
    }
    await removeAllJudgeContainers();
  }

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
