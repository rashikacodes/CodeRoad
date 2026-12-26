import fs from "fs";
import path from "path";
import { runSubmission, TestSpec } from "./runSubmission";
import { DockerRunner, isDockerAvailable, judgeImageExists } from "./runners/dockerRunner";

interface ProblemJson {
  timeLimit?: number;
  memoryLimit?: number;
  visibleTestCases: Array<{ input: string; expectedOutput: string; tag?: string }>;
  hiddenTestCases: Array<{ input: string; expectedOutput: string; tag?: string }>;
}

async function main() {
  const args = process.argv.slice(2);
  const runOnly = args.includes("--run");
  const positional = args.filter((a) => a !== "--run");
  const [slug, solutionPath] = positional;

  if (!slug || !solutionPath) {
    console.error("Usage: npm run judge:try -- <slug> <path-to-solution.cpp> [--run]");
    process.exit(1);
  }

  if (!(await isDockerAvailable())) {
    console.error("Docker is not running. Start Docker Desktop and retry.");
    process.exit(1);
  }
  if (!(await judgeImageExists())) {
    console.error("Judge image missing. Run: npm run judge:build");
    process.exit(1);
  }

  const problemFile = path.resolve(__dirname, "..", "scripts", "data", "problems", `${slug}.json`);
  if (!fs.existsSync(problemFile)) {
    console.error(`Problem file not found: ${problemFile}`);
    process.exit(1);
  }

  const resolvedSolution = path.resolve(process.cwd(), solutionPath);
  if (!fs.existsSync(resolvedSolution)) {
    console.error(`Solution file not found: ${resolvedSolution}`);
    process.exit(1);
  }

  const problem = JSON.parse(fs.readFileSync(problemFile, "utf8")) as ProblemJson;
  const code = fs.readFileSync(resolvedSolution, "utf8");

  const tests: TestSpec[] = [
    ...problem.visibleTestCases.map((tc) => ({
      kind: "visible" as const,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      tag: tc.tag,
    })),
    ...problem.hiddenTestCases.map((tc) => ({
      kind: "hidden" as const,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      tag: tc.tag,
    })),
  ];

  const result = await runSubmission({
    runner: new DockerRunner(),
    code,
    tests,
    mode: runOnly ? "run" : "submit",
    timeLimitMs: problem.timeLimit ?? 1000,
    memoryLimitMb: problem.memoryLimit ?? 256,
  });

  console.log(`\nProblem: ${slug} (${runOnly ? "run" : "submit"} mode)`);
  if (result.caseResults.length > 0) {
    console.table(
      result.caseResults.map((c) => ({
        case: c.index,
        kind: c.kind,
        verdict: c.verdict,
        ms: c.timeMs,
        ...(c.tag ? { tag: c.tag } : {}),
      }))
    );
  }

  console.log(`Verdict: ${result.verdict}`);
  console.log(`Passed:  ${result.passedCount}/${result.totalCount}`);
  console.log(`Runtime: ${result.runtimeMs} ms`);
  if (result.failedTag) {
    console.log(`Failed tag: ${result.failedTag}`);
  }
  if (result.compileOutput) {
    console.log(`Compile output:\n${result.compileOutput}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
