import express from "express";
import cors from "cors";
import { env } from "./config/env";
import { connectDB } from "./db/connect";
import authRoutes from "./routes/authRoutes";
import problemRoutes from "./routes/problemRoutes";
import submissionRoutes from "./routes/submissionRoutes";
import progressRoutes from "./routes/progressRoutes";


const app = express();

app.use(cors({ origin: env.webUrl, credentials: true }));
app.use(express.json({ limit: "200kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use("/api/auth", authRoutes);
app.use("/api/problems", problemRoutes);
app.use("/api/submissions", submissionRoutes);
app.use("/api/progress", progressRoutes);

async function start() {
  await connectDB();
  app.listen(env.port, () => {
    console.log(`CodeRoad API running on http://localhost:${env.port}`);
  });
}

start();