import { Router } from "express";
import { getStatuses, getSummary } from "../controllers/progressController";
import { authenticate } from "../middleware/auth";

const router = Router();

router.get("/summary", authenticate, getSummary);
router.get("/status", authenticate, getStatuses);

export default router;