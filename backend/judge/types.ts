export interface TestRunResult {
  stdout: string;
  stderrTail: string;
  exitCode: number | null;
  timeMs: number;
  timedOut: boolean;
  oomKilled: boolean;
  outputTruncated: boolean;
}

export interface SandboxRequest {
  language: "cpp";
  code: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  devExpectedOutputs?: string[];
}

export interface Sandbox {
  compile(): Promise<{ ok: boolean; output: string }>;
  runTest(input: string, index: number): Promise<TestRunResult>;
  dispose(): Promise<void>;
}

export interface Runner {
  createSandbox(req: SandboxRequest): Promise<Sandbox>;
}
