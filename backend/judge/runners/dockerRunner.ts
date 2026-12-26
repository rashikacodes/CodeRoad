import { Runner, Sandbox, SandboxRequest } from "../types";

export class DockerRunner implements Runner {
  async createSandbox(_req: SandboxRequest): Promise<Sandbox> {
    throw new Error("DockerRunner not implemented yet");
  }
}
