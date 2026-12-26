import { Response } from "express";
import mongoose from "mongoose";
import { AuthRequest } from "../middleware/auth";
import { Problem } from "../models/Problem";
import { HintSession } from "../models/HintSession";
import { ICaseResult, ISubmission, Submission } from "../models/Submission";
import { createSubmissionSchema } from "../schemas/submissionSchema";
import { Analysis, analyzeSubmission } from "../analysis/analyzeSubmission";

export interface PublicCaseResult {
  index: number;
  kind: "visible" | "hidden";
  passed: boolean;
  verdict: ICaseResult["verdict"];
  timeMs: number;
  exitCode?: number | null;
  stderr?: string;
  tag?: string;
  input?: string;
  expected?: string;
  actual?: string;
}

interface PublicSubmission {
  _id: string;
  problem: string;
  language: "cpp";
  mode: "run" | "submit";
  status: "queued" | "running" | "done";
  verdict: ISubmission["verdict"];
  passedCount: number;
  totalCount: number;
  runtimeMs: number;
  hintsUsed: number;
  attempt?: number;
  failedTag?: string;
  compileOutput?: string;
  createdAt: Date;
  startedAt?: Date;
  finishedAt?: Date;
  code?: string;
  caseResults?: PublicCaseResult[];
  analysis?: Analysis;
}

function toPublicCaseResult(c: ICaseResult): PublicCaseResult {
  if (c.kind === "visible") {
    return {
      index: c.index,
      kind: "visible",
      passed: c.passed,
      verdict: c.verdict,
      timeMs: c.timeMs,
      ...(c.exitCode !== undefined ? { exitCode: c.exitCode } : {}),
      ...(c.stderr !== undefined ? { stderr: c.stderr } : {}),
      ...(c.tag ? { tag: c.tag } : {}),
      ...(c.input !== undefined ? { input: c.input } : {}),
      ...(c.expected !== undefined ? { expected: c.expected } : {}),
      ...(c.actual !== undefined ? { actual: c.actual } : {}),
    };
  }

  return {
    index: c.index,
    kind: "hidden",
    passed: c.passed,
    verdict: c.verdict,
    timeMs: c.timeMs,
    ...(c.exitCode !== undefined ? { exitCode: c.exitCode } : {}),
    ...(!c.passed && c.tag ? { tag: c.tag } : {}),
  };
}

export function toPublicSubmission(
  sub: Pick<
    ISubmission,
    | "_id"
    | "problem"
    | "language"
    | "mode"
    | "status"
    | "verdict"
    | "passedCount"
    | "totalCount"
    | "runtimeMs"
    | "hintsUsed"
    | "attempt"
    | "failedTag"
    | "compileOutput"
    | "createdAt"
    | "startedAt"
    | "finishedAt"
  > & { code?: string; caseResults?: ICaseResult[] },
  opts: { includeCode: boolean; includeCases: boolean }
): PublicSubmission {
  const pub: PublicSubmission = {
    _id: String(sub._id),
    problem: String(sub.problem),
    language: sub.language,
    mode: sub.mode,
    status: sub.status,
    verdict: sub.verdict,
    passedCount: sub.passedCount,
    totalCount: sub.totalCount,
    runtimeMs: sub.runtimeMs,
    hintsUsed: sub.hintsUsed,
    ...(sub.attempt !== undefined ? { attempt: sub.attempt } : {}),
    ...(sub.failedTag ? { failedTag: sub.failedTag } : {}),
    ...(sub.compileOutput ? { compileOutput: sub.compileOutput } : {}),
    createdAt: sub.createdAt,
    ...(sub.startedAt ? { startedAt: sub.startedAt } : {}),
    ...(sub.finishedAt ? { finishedAt: sub.finishedAt } : {}),
  };

  if (opts.includeCode && sub.code !== undefined) {
    pub.code = sub.code;
  }

  if (opts.includeCases && Array.isArray(sub.caseResults)) {
    pub.caseResults = sub.caseResults.map(toPublicCaseResult);
  }

  return pub;
}

export async function createSubmission(
  req: AuthRequest,
  res: Response
): Promise<void> {
  const parsed = createSubmissionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      message: parsed.error.issues[0]?.message || "Invalid submission payload",
    });
    return;
  }

  const { problemSlug, code, language, mode } = parsed.data;
  const userId = req.userId;

  const problem = await Problem.findOne({ slug: problemSlug })
    .select("_id supportedLanguages")
    .lean();
  if (!problem) {
    res.status(404).json({ message: "Problem not found" });
    return;
  }

  if (!problem.supportedLanguages.includes(language)) {
    res.status(400).json({
      message: `Language "${language}" is not supported for this problem`,
    });
    return;
  }

  const hintSession = await HintSession.findOne({
    user: userId,
    problem: problem._id,
  })
    .select("hintsRevealed")
    .lean();
  const hintsUsed = hintSession?.hintsRevealed ?? 0;

  let attempt: number | undefined;
  if (mode === "submit") {
    const prevCount = await Submission.countDocuments({
      user: userId,
      problem: problem._id,
      mode: "submit",
    });
    attempt = prevCount + 1;
  }

  try {
    const submission = await Submission.create({
      user: userId,
      problem: problem._id,
      language,
      code,
      mode,
      status: "queued",
      active: true,
      verdict: "pending",
      hintsUsed,
      ...(attempt !== undefined ? { attempt } : {}),
    });

    res.status(202).json({
      submissionId: String(submission._id),
      status: submission.status,
    });
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      res.status(429).json({
        message:
          "You already have a submission running. Please wait for it to finish.",
      });
      return;
    }
    console.error("createSubmission error:", err);
    res.status(500).json({ message: "Failed to queue submission" });
  }
}

export async function getSubmissionById(
  req: AuthRequest,
  res: Response
): Promise<void> {
  const id = String(req.params.id);
  if (!mongoose.isValidObjectId(id)) {
    res.status(404).json({ message: "Submission not found" });
    return;
  }

  const submission = await Submission.findOne({
    _id: id,
    user: req.userId,
  }).lean();

  if (!submission) {
    res.status(404).json({ message: "Submission not found" });
    return;
  }

  const pub = toPublicSubmission(submission, {
    includeCode: true,
    includeCases: true,
  });

  if (submission.status === "done") {
    const problem = await Problem.findById(submission.problem)
      .select(
        "failureHints expectedComplexity timeLimit memoryLimit constraints hintLadder"
      )
      .lean();
    if (problem) {
      pub.analysis = analyzeSubmission({
        submission: {
          verdict: pub.verdict,
          mode: pub.mode,
          attempt: pub.attempt,
          hintsUsed: pub.hintsUsed,
          compileOutput: pub.compileOutput,
          failedTag: pub.failedTag,
          passedCount: pub.passedCount,
          totalCount: pub.totalCount,
          caseResults: pub.caseResults ?? [],
        },
        problem: {
          timeLimit: problem.timeLimit,
          memoryLimit: problem.memoryLimit,
          constraints: problem.constraints,
          failureHints: problem.failureHints ?? [],
          expectedComplexity: problem.expectedComplexity,
          hintCount: problem.hintLadder?.length ?? 0,
        },
      });
    }
  }

  res.json(pub);
}

export async function listSubmissions(
  req: AuthRequest,
  res: Response
): Promise<void> {
  const problemSlug =
    typeof req.query.problem === "string" ? req.query.problem.trim() : "";
  if (!problemSlug) {
    res.status(400).json({ message: "problem query parameter is required" });
    return;
  }

  const problem = await Problem.findOne({ slug: problemSlug })
    .select("_id")
    .lean();
  if (!problem) {
    res.status(404).json({ message: "Problem not found" });
    return;
  }

  const rawLimit = Number(req.query.limit ?? 20);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), 50)
    : 20;

  const rawMode =
    typeof req.query.mode === "string" ? req.query.mode.trim() : "submit";
  const filter: Record<string, unknown> = {
    user: req.userId,
    problem: problem._id,
  };
  if (rawMode !== "all") {
    filter.mode = rawMode === "run" ? "run" : "submit";
  }

  const submissions = await Submission.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit)
    .select("-code -caseResults")
    .lean();

  res.json({
    submissions: submissions.map((s) =>
      toPublicSubmission(s, { includeCode: false, includeCases: false })
    ),
  });
}
