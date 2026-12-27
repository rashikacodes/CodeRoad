import { Response } from "express";
import { AuthRequest } from "../middleware/auth";
import { Problem } from "../models/Problem";
import { Submission } from "../models/Submission";
import {
  ProgressProblem,
  ProgressSubmission,
  computeStatuses,
  computeSummary,
  normalizeTz,
} from "../progess/computeProgress";

async function loadData(userId: string) {
  const problemDocs = (await Problem.find()
    .select("slug title difficulty topics failureHints")
    .lean()) as unknown as Array<{
    _id: unknown;
    slug: string;
    title: string;
    difficulty: "Easy" | "Medium" | "Hard";
    topics?: string[];
    failureHints?: { tag: string; concept: string }[];
  }>;

  const problems: ProgressProblem[] = problemDocs.map((p) => ({
    id: String(p._id),
    slug: p.slug,
    title: p.title,
    difficulty: p.difficulty,
    topics: p.topics ?? [],
    failureHints: (p.failureHints ?? []).map((h) => ({ tag: h.tag, concept: h.concept })),
  }));

  const subDocs = (await Submission.find({
    user: userId,
    mode: "submit",
    status: "done",
    verdict: { $ne: "internal_error" },
  })
    .select("problem verdict hintsUsed failedTag createdAt")
    .sort({ createdAt: 1 })
    .limit(5000)
    .lean()) as unknown as Array<{
    _id: unknown;
    problem: unknown;
    verdict: string;
    hintsUsed?: number;
    failedTag?: string;
    createdAt: Date;
  }>;

  const submissions: ProgressSubmission[] = subDocs.map((s) => ({
    id: String(s._id),
    problemId: String(s.problem),
    verdict: s.verdict,
    hintsUsed: s.hintsUsed ?? 0,
    createdAt: new Date(s.createdAt),
    failedTag: s.failedTag,
  }));

  return { problems, submissions };
}

function readTz(req: AuthRequest): string {
  const raw = typeof req.query.tz === "string" ? req.query.tz.slice(0, 64) : undefined;
  return normalizeTz(raw);
}

export async function getSummary(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { problems, submissions } = await loadData(req.userId as string);
    res.json(computeSummary({ problems, submissions, tz: readTz(req), now: new Date() }));
  } catch (err) {
    console.error("getSummary error:", err);
    res.status(500).json({ message: "Something went wrong" });
  }
}

export async function getStatuses(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { problems, submissions } = await loadData(req.userId as string);
    res.json({ statuses: computeStatuses({ problems, submissions }) });
  } catch (err) {
    console.error("getStatuses error:", err);
    res.status(500).json({ message: "Something went wrong" });
  }
}