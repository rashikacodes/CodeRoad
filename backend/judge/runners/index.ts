import { env } from "../../config/env";
import { Runner } from "../types";
import { FakeRunner } from "./fakeRunner";
import { DockerRunner } from "./dockerRunner";

export function getRunner(): Runner {
  if (env.judgeRunner === "fake") {
    if (env.nodeEnv === "production") {
      throw new Error(
        "FakeRunner cannot be used in production. Set JUDGE_RUNNER=docker."
      );
    }
    return new FakeRunner();
  }
  return new DockerRunner();
}
