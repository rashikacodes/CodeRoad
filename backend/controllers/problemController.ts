import { Request, Response } from "express";
import { Problem } from "../models/Problem";
import { createProblemSchema } from "../schemas/problemSchema";
import { AuthRequest } from "../middleware/auth";
import { HintSession } from "../models/HintSession";

export async function createProblem(
  req: AuthRequest,
  res: Response
): Promise<void> {
  try {
    const parsed = createProblemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: parsed.error.issues[0].message });
      return;
    }

    const existing = await Problem.findOne({ slug: parsed.data.slug });
    if (existing) {
      res.status(409).json({ message: "A problem with this slug already exists" });
      return;
    }

    const problem = await Problem.create(parsed.data);

    res.status(201).json({
      message: "Problem created successfully",
      problem,
    });
  } catch (err) {
    console.error("createProblem error:", err);
    res.status(500).json({ message: "Something went wrong" });
  }
}

export async function getAllProblems(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const filter: Record<string, unknown> = {};

    if (req.query.difficulty) {
      filter.difficulty = req.query.difficulty;
    }

    if (req.query.topic) {
      filter.topics = req.query.topic;
    }

    if (req.query.company) {
      filter.companies = req.query.company;
    }

    const problems = await Problem.find(filter)
      .select("title slug difficulty topics companies")
      .sort({ createdAt: -1 });  

    res.json({
      count: problems.length,
      problems,
    });
  } catch (err) {
    console.error("getAllProblems error:", err);
    res.status(500).json({ message: "Something went wrong" });
  }
}

export async function getProblemBySlug(req: Request, res: Response): Promise<void> {
  try {
    const { slug } = req.params;

    const problem = await Problem.findOne({ slug }).select(
      "-hiddenTestCases -editorial -failureHints -expectedComplexity"
    );
    if (!problem) {
      res.status(404).json({ message: "Problem not found" });
      return;
    }

    // never send hint text to the browser, only how many hints exist
    const { hintLadder, ...safe } = problem.toObject();
    res.json({ problem: { ...safe, hintCount: hintLadder.length } });
  } catch (err) {
    console.error("getProblemBySlug error:", err);
    res.status(500).json({ message: "Something went wrong" });
  }
}
export async function getRevealedHints(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId as string;
    const problem = await Problem.findOne({ slug: req.params.slug }).select("hintLadder");
    if (!problem) {
      res.status(404).json({ message: "Problem not found" });
      return;
    }

    const sorted = [...problem.hintLadder].sort((a, b) => a.level - b.level);
    const session = await HintSession.findOne({ user: userId, problem: problem._id });
    const revealed = session?.hintsRevealed ?? 0;

    res.json({
      total: sorted.length,
      hints: sorted.slice(0, revealed).map((h) => ({ level: h.level, content: h.content })),
    });
  } catch (err) {
    console.error("getRevealedHints error:", err);
    res.status(500).json({ message: "Something went wrong" });
  }
}

export async function revealNextHint(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.userId as string;
    const problem = await Problem.findOne({ slug: req.params.slug }).select("hintLadder");
    if (!problem) {
      res.status(404).json({ message: "Problem not found" });
      return;
    }

    const sorted = [...problem.hintLadder].sort((a, b) => a.level - b.level);
    const total = sorted.length;
    if (total === 0) {
      res.status(404).json({ message: "This problem has no hints" });
      return;
    }

    await HintSession.updateOne(
      { user: userId, problem: problem._id },
      { $setOnInsert: { hintsRevealed: 0 } },
      { upsert: true }
    );

    const session = await HintSession.findOneAndUpdate(
      { user: userId, problem: problem._id, hintsRevealed: { $lt: total } },
      { $inc: { hintsRevealed: 1 } },
      { new: true }
    );
    if (!session) {
      res.status(409).json({ message: "No more hints" });
      return;
    }

    const hint = sorted[session.hintsRevealed - 1];
    res.json({
      hint: { level: hint.level, content: hint.content },
      revealed: session.hintsRevealed,
      total,
    });
  } catch (err) {
    console.error("revealNextHint error:", err);
    res.status(500).json({ message: "Something went wrong" });
  }
}