import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import "../config/env";
import { connectDB } from "../db/connect";
import { Problem } from "../models/Problem";
import { User } from "../models/User";
import { createProblemSchema } from "../schemas/problemSchema";

function getAdminEmail(args: string[]): string | null {
  const idx = args.indexOf("--admin");
  if (idx === -1) return null;
  const email = args[idx + 1];
  if (!email) {
    console.error("Error: --admin requires an email address.");
    return null;
  }
  return email.trim().toLowerCase();
}

async function seedProblems(): Promise<{ created: number; updated: number; failed: number }> {
  const dataDir = path.join(__dirname, "data", "problems");
  const files = fs.existsSync(dataDir)
    ? fs.readdirSync(dataDir).filter((f) => f.endsWith(".json")).sort()
    : [];

  let created = 0;
  let updated = 0;
  let failed = 0;

  for (const file of files) {
    const fullPath = path.join(dataDir, file);
    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(fullPath, "utf8"));
    } catch (err) {
      console.error(`[FAIL] ${file}: invalid JSON - ${err instanceof Error ? err.message : err}`);
      failed++;
      continue;
    }

    const parsed = createProblemSchema.safeParse(raw);
    if (!parsed.success) {
      console.error(`[FAIL] ${file}: validation failed`);
      for (const issue of parsed.error.issues) {
        console.error(`  - ${issue.path.join(".") || "(root)"}: ${issue.message}`);
      }
      failed++;
      continue;
    }

    const data = parsed.data;
    const existing = await Problem.findOne({ slug: data.slug }).select("_id").lean();

    await Problem.findOneAndUpdate(
      { slug: data.slug },
      data,
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    if (existing) {
      console.log(`[updated] ${data.slug}`);
      updated++;
    } else {
      console.log(`[created] ${data.slug}`);
      created++;
    }
  }

  return { created, updated, failed };
}

async function promoteAdmin(email: string): Promise<boolean> {
  const user = await User.findOneAndUpdate(
    { email },
    { role: "admin" },
    { new: true }
  );

  if (!user) {
    console.error(`[FAIL] Admin promotion: user not found for email "${email}"`);
    return false;
  }

  console.log(`[admin] Promoted ${user.email} to admin`);
  return true;
}

async function main() {
  const args = process.argv.slice(2);
  const adminFlagPresent = args.includes("--admin");
  const adminEmail = getAdminEmail(args);

  if (adminFlagPresent && !adminEmail) {
    process.exit(1);
  }

  await connectDB();

  let hasError = false;
  try {
    const summary = await seedProblems();
    console.log(
      `\nSummary: ${summary.created} created, ${summary.updated} updated, ${summary.failed} failed`
    );
    if (summary.failed > 0) {
      hasError = true;
    }

    if (adminEmail) {
      const ok = await promoteAdmin(adminEmail);
      if (!ok) hasError = true;
    }
  } finally {
    await mongoose.disconnect();
  }

  if (hasError) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Seed script failed:", err);
  mongoose.disconnect().finally(() => process.exit(1));
});
