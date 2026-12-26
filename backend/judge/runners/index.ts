import { env } from "../../config/env";
import { Runner } from "../types";
import { FakeRunner } from "./fakeRunner";
import { DockerRunner } from "./dockerRunner";

export function getRunner(): Runner {
  if (env.judgeRunner === "docker") {
    return new DockerRunner();
  }
  return new FakeRunner();
}
