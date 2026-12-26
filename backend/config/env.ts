import dotenv from "dotenv";

dotenv.config();

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 5000),
  mongoUri: requireEnv("MONGODB_URI"),
  jwtSecret: requireEnv("JWT_SECRET"),
  webUrl: process.env.WEB_URL ?? "http://localhost:3000",
  judgeRunner: process.env.JUDGE_RUNNER === "fake" ? "fake" : "docker",
  judgePollMs: Number(process.env.JUDGE_POLL_MS ?? 1000),
  judgeDockerImage: process.env.JUDGE_DOCKER_IMAGE ?? "coderoad-judge-cpp:1",
  judgeMaxOutputBytes: Number(process.env.JUDGE_MAX_OUTPUT_BYTES ?? 1048576),
};