import { Runner, Sandbox, SandboxRequest, TestRunResult } from "../types";

type FakeBehavior =
  | "accept"
  | "wrong"
  | "compile_error"
  | "tle"
  | "mle"
  | "crash"
  | "ole";

function detectBehavior(code: string): FakeBehavior {
  if (code.includes("// fake:compile_error")) return "compile_error";
  if (code.includes("// fake:tle")) return "tle";
  if (code.includes("// fake:mle")) return "mle";
  if (code.includes("// fake:crash")) return "crash";
  if (code.includes("// fake:ole")) return "ole";
  if (code.includes("// fake:accept")) return "accept";
  return "wrong";
}

function randomTimeMs(): number {
  return Math.floor(Math.random() * 40) + 1;
}

export class FakeRunner implements Runner {
  async createSandbox(req: SandboxRequest): Promise<Sandbox> {
    const behavior = detectBehavior(req.code);
    const expectedOutputs = req.devExpectedOutputs ?? [];

    return {
      async compile(): Promise<{ ok: boolean; output: string }> {
        if (behavior === "compile_error") {
          return {
            ok: false,
            output: "fake.cpp:1:1: error: simulated compile error",
          };
        }
        return { ok: true, output: "" };
      },

      async runTest(_input: string, index: number): Promise<TestRunResult> {
        const timeMs = randomTimeMs();

        switch (behavior) {
          case "accept":
            return {
              stdout: expectedOutputs[index] ?? "",
              stderrTail: "",
              exitCode: 0,
              timeMs,
              timedOut: false,
              oomKilled: false,
              outputTruncated: false,
            };
          case "tle":
            return {
              stdout: "",
              stderrTail: "",
              exitCode: null,
              timeMs: req.timeLimitMs,
              timedOut: true,
              oomKilled: false,
              outputTruncated: false,
            };
          case "mle":
            return {
              stdout: "",
              stderrTail: "",
              exitCode: 137,
              timeMs,
              timedOut: false,
              oomKilled: true,
              outputTruncated: false,
            };
          case "crash":
            return {
              stdout: "",
              stderrTail: "Segmentation fault (core dumped)",
              exitCode: 139,
              timeMs,
              timedOut: false,
              oomKilled: false,
              outputTruncated: false,
            };
          case "ole":
            return {
              stdout: "",
              stderrTail: "",
              exitCode: 0,
              timeMs,
              timedOut: false,
              oomKilled: false,
              outputTruncated: true,
            };
          case "wrong":
          default:
            return {
              stdout: "0",
              stderrTail: "",
              exitCode: 0,
              timeMs,
              timedOut: false,
              oomKilled: false,
              outputTruncated: false,
            };
        }
      },

      async dispose(): Promise<void> {
        // Nothing to clean up in fake runner
      },
    };
  }
}
