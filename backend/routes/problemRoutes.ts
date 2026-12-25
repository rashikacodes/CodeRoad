import { Router } from "express";
import {
  createProblem,
  getAllProblems,
  getProblemBySlug,
} from "../controllers/problemController";
import { authenticate, adminOnly } from "../middleware/auth";
import { getRevealedHints,revealNextHint } from "../controllers/problemController";
const router = Router();

router.get("/", getAllProblems);
router.get("/:slug", getProblemBySlug);
router.get("/:slug/hints", authenticate, getRevealedHints);
router.post("/:slug/hints/next", authenticate, revealNextHint);
router.post("/", authenticate, adminOnly, createProblem);

export default router;