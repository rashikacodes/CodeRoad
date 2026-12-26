import { execFile, spawn } from "child_process";
import crypto from "crypto";
import { env } from "../../config/env";
import { Runner, Sandbox, SandboxRequest, TestRunResult } from "../types";

const COMPILE_TIMEOUT_S = 20;
const COMPILE_MEMORY_MB = 768;
const RUN_MEMORY_SLACK_MB = 32;
const MAX_BINARY_BYTES = 20 * 1024 * 1024;
const CONTAINER_LABEL = "coderoad.judge=1";

function newContainerName(suffix: "c" | "r"): string {
  const id = crypto.randomBytes(4).toString("hex");
  if (!/^[0-9a-f]{8}$/.test(id)) {
    throw new Error("Invalid container hex id");
  }
  return `cr-${id}-${suffix}`;
}

function commonRunFlags(image: string, name: string, memoryMb: number, pidsLimit: number): string[] {
  return [
    "run",
    "-d",
    "--rm",
    "--name",
    name,
    "--label",
    CONTAINER_LABEL,
    "--network",
    "none",
    "--cpus",
    "1",
    "--memory",
    `${memoryMb}m`,
    "--memory-swap",
    `${memoryMb}m`,
    "--pids-limit",
    String(pidsLimit),
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges",
    "--read-only",
    "--user",
    "10001:10001",
    "--ulimit",
    "core=0",
    "--ulimit",
    "nofile=256:256",
    "--tmpfs",
    "/work:rw,exec,nosuid,size=64m,mode=1777",
    "--tmpfs",
    "/tmp:rw,nosuid,size=128m,mode=1777",
    image,
    "sleep",
    "600",
  ];
}

function runDockerExecFile(
  args: string[],
  timeoutMs = 15000
): Promise<{ ok: boolean; stdout: string; stderr: string; code: number | null }> {
  return new Promise((resolve) => {
    execFile(
      "docker",
      args,
      { shell: false, timeout: timeoutMs, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (!err) {
          resolve({ ok: true, stdout, stderr, code: 0 });
          return;
        }
        const code =
          typeof (err as NodeJS.ErrnoException & { code?: unknown }).code === "number"
            ? ((err as unknown as { code: number }).code)
            : null;
        resolve({ ok: false, stdout: stdout ?? "", stderr: stderr ?? "", code });
      }
    );
  });
}

function runDockerSpawn(
  args: string[],
  stdinData?: string | Buffer,
  maxStdoutBytes?: number
): Promise<{
  stdout: Buffer;
  stderr: string;
  exitCode: number | null;
  outputTruncated: boolean;
  wallMs: number;
}> {
  return new Promise((resolve, reject) => {
    const start = process.hrtime.bigint();
    const child = spawn("docker", args, {
      shell: false,
      stdio: ["pipe", "pipe", "pipe"],
    });

    const stdoutChunks: Buffer[] = [];
    let stdoutLen = 0;
    let outputTruncated = false;
    let stderrText = "";

    child.on("error", (err) => {
      reject(err);
    });

    child.stdin.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code !== "EPIPE" && err.code !== "ERR_STREAM_DESTROYED") {
        // Ignore broken pipe when child exits before reading all stdin
      }
    });

    if (stdinData !== undefined) {
      child.stdin.end(stdinData);
    } else {
      child.stdin.end();
    }

    child.stdout.on("data", (chunk: Buffer) => {
      if (outputTruncated) return;
      if (maxStdoutBytes !== undefined && stdoutLen + chunk.length > maxStdoutBytes) {
        const remaining = maxStdoutBytes - stdoutLen;
        if (remaining > 0) {
          stdoutChunks.push(chunk.subarray(0, remaining));
          stdoutLen += remaining;
        }
        outputTruncated = true;
        child.stdout.pause();
        child.kill("SIGKILL");
        return;
      }
      stdoutChunks.push(chunk);
      stdoutLen += chunk.length;
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderrText += chunk.toString("utf8");
      if (stderrText.length > 8192) {
        stderrText = stderrText.slice(-4096);
      }
    });

    child.on("close", (code) => {
      const wallMs = Number(process.hrtime.bigint() - start) / 1_000_000;
      resolve({
        stdout: Buffer.concat(stdoutChunks),
        stderr: stderrText,
        exitCode: code,
        outputTruncated,
        wallMs,
      });
    });
  });
}

async function removeContainer(name: string | null): Promise<void> {
  if (!name) return;
  await runDockerExecFile(["rm", "-f", name], 10000);
}

export async function isDockerAvailable(): Promise<boolean> {
  const res = await runDockerExecFile(["info", "--format", "{{.ServerVersion}}"], 5000);
  return res.ok && res.stdout.trim().length > 0;
}

export async function judgeImageExists(): Promise<boolean> {
  const res = await runDockerExecFile(["image", "inspect", env.judgeDockerImage], 5000);
  return res.ok;
}

export async function listJudgeContainers(): Promise<string[]> {
  const res = await runDockerExecFile(
    ["ps", "-aq", "--filter", `label=${CONTAINER_LABEL}`],
    5000
  );
  if (!res.ok) return [];
  return res.stdout
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function removeAllJudgeContainers(): Promise<void> {
  const ids = await listJudgeContainers();
  if (ids.length === 0) return;
  await runDockerExecFile(["rm", "-f", ...ids], 15000);
}

async function readOomKillCount(containerName: string): Promise<number | null> {
  const res = await runDockerExecFile(
    ["exec", containerName, "cat", "/sys/fs/cgroup/memory.events"],
    3000
  );
  if (!res.ok) return null;
  const match = res.stdout.match(/^oom_kill\s+(\d+)/m);
  return match ? Number(match[1]) : 0;
}

async function inspectOomKilled(containerName: string): Promise<boolean> {
  const res = await runDockerExecFile(
    ["inspect", "-f", "{{.State.OOMKilled}}", containerName],
    3000
  );
  return res.ok && res.stdout.trim() === "true";
}

export class DockerRunner implements Runner {
  async createSandbox(req: SandboxRequest): Promise<Sandbox> {
    const image = env.judgeDockerImage;
    const maxOutputBytes = env.judgeMaxOutputBytes;

    let compileContainer: string | null = null;
    let runContainer: string | null = null;
    let binary: Buffer | null = null;
    let baselineMs = 0;
    let tainted = false;
    let disposed = false;

    async function startRunContainer(): Promise<void> {
      if (runContainer) {
        await removeContainer(runContainer);
        runContainer = null;
      }

      const name = newContainerName("r");
      const memLimit = req.memoryLimitMb + RUN_MEMORY_SLACK_MB;
      const startRes = await runDockerExecFile(
        commonRunFlags(image, name, memLimit, 64),
        15000
      );
      if (!startRes.ok) {
        throw new Error(`Failed to start run container: ${startRes.stderr}`);
      }
      runContainer = name;

      if (!binary) {
        throw new Error("No compiled binary available");
      }

      const writeBin = await runDockerSpawn(
        ["exec", "-i", name, "sh", "-c", "cat > /work/main && chmod 755 /work/main"],
        binary
      );
      if (writeBin.exitCode !== 0) {
        throw new Error(`Failed to upload binary to container: ${writeBin.stderr}`);
      }

      let minExecMs = Infinity;
      for (let i = 0; i < 3; i++) {
        const probe = await runDockerSpawn(["exec", name, "true"]);
        if (probe.wallMs < minExecMs) {
          minExecMs = probe.wallMs;
        }
      }
      baselineMs = Number.isFinite(minExecMs) ? minExecMs : 0;
      tainted = false;
    }

    return {
      async compile(): Promise<{ ok: boolean; output: string }> {
        const name = newContainerName("c");
        compileContainer = name;

        try {
          const startRes = await runDockerExecFile(
            commonRunFlags(image, name, COMPILE_MEMORY_MB, 128),
            15000
          );
          if (!startRes.ok) {
            return {
              ok: false,
              output: `Failed to start compile container: ${startRes.stderr}`.slice(0, 4000),
            };
          }

          const uploadRes = await runDockerSpawn(
            ["exec", "-i", name, "sh", "-c", "cat > /work/main.cpp"],
            req.code
          );
          if (uploadRes.exitCode !== 0) {
            return {
              ok: false,
              output: `Failed to write source file: ${uploadRes.stderr}`.slice(0, 4000),
            };
          }

          const compileRes = await runDockerSpawn([
            "exec",
            name,
            "timeout",
            "-s",
            "KILL",
            String(COMPILE_TIMEOUT_S),
            "g++",
            "-O2",
            "-std=c++17",
            "-pipe",
            "-o",
            "/work/main",
            "/work/main.cpp",
          ]);

          if (compileRes.exitCode === 124 || compileRes.exitCode === 137) {
            return { ok: false, output: "Compilation timed out" };
          }

          if (compileRes.exitCode !== 0) {
            const combined = (
              compileRes.stdout.toString("utf8") +
              "\n" +
              compileRes.stderr
            )
              .trim()
              .replaceAll("/work/main.cpp", "solution.cpp")
              .slice(0, 4000);
            return { ok: false, output: combined || "Compilation failed" };
          }

          const readBin = await runDockerSpawn(
            ["exec", name, "cat", "/work/main"],
            undefined,
            MAX_BINARY_BYTES + 1
          );
          if (readBin.outputTruncated || readBin.stdout.length > MAX_BINARY_BYTES) {
            return {
              ok: false,
              output: "Compiled binary exceeds 20 MB limit",
            };
          }
          if (readBin.exitCode !== 0) {
            return {
              ok: false,
              output: "Failed to read compiled binary",
            };
          }

          binary = readBin.stdout;
          return { ok: true, output: "" };
        } finally {
          await removeContainer(compileContainer);
          compileContainer = null;
        }
      },

      async runTest(input: string, _index: number): Promise<TestRunResult> {
        if (disposed) {
          throw new Error("Sandbox has already been disposed");
        }
        if (!runContainer || tainted) {
          await startRunContainer();
        }
        const name = runContainer!;

        const oomBefore = await readOomKillCount(name);
        const timeoutSeconds = (req.timeLimitMs / 1000).toFixed(3);

        const execRes = await runDockerSpawn(
          [
            "exec",
            "-i",
            name,
            "timeout",
            "-s",
            "KILL",
            timeoutSeconds,
            "/work/main",
          ],
          input,
          maxOutputBytes
        );

        const oomAfter = await readOomKillCount(name);
        let oomKilled = false;
        if (oomBefore !== null && oomAfter !== null) {
          oomKilled = oomAfter > oomBefore;
        } else {
          oomKilled = await inspectOomKilled(name);
        }

        const timedOut =
          !oomKilled &&
          (execRes.exitCode === 124 || execRes.exitCode === 137) &&
          execRes.wallMs >= req.timeLimitMs * 0.9;

        const timeMs = Math.max(0, Math.round(execRes.wallMs - baselineMs));
        const stderrTail = execRes.stderr.slice(-500);

        if (
          timedOut ||
          oomKilled ||
          execRes.outputTruncated ||
          execRes.exitCode !== 0
        ) {
          tainted = true;
        }

        return {
          stdout: execRes.stdout.toString("utf8"),
          stderrTail,
          exitCode: execRes.exitCode,
          timeMs,
          timedOut,
          oomKilled,
          outputTruncated: execRes.outputTruncated,
        };
      },

      async dispose(): Promise<void> {
        if (disposed) return;
        disposed = true;
        await removeContainer(compileContainer);
        compileContainer = null;
        await removeContainer(runContainer);
        runContainer = null;
      },
    };
  }
}
