import { Router } from "express";
import { authenticate } from "../middleware/auth";
import {
  createSubmission,
  getSubmissionById,
  listSubmissions,
} from "../controllers/submissionController";

const router = Router();

router.post("/", authenticate, createSubmission);
router.get("/", authenticate, listSubmissions);
router.get("/:id", authenticate, getSubmissionById);

export default router;
