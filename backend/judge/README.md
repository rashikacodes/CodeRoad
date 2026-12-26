# CodeRoad C++ Judge Sandbox

## Commands

Run from `backend/`:

- **Build the judge image:**
  ```bash
  npm run judge:build
  ```
- **Start the worker:**
  ```bash
  npm run worker
  ```
  By default (`JUDGE_RUNNER=docker`), the worker checks that Docker is running and `coderoad-judge-cpp:1` exists, cleans up any leftover `coderoad.judge=1` containers, and polls MongoDB for queued submissions.
- **Run unit tests (no Docker or DB needed):**
  ```bash
  npm test
  ```
- **Run hostile-program integration tests (requires Docker + built image):**
  ```bash
  npm run test:sandbox
  ```
- **Try a local `.cpp` file against a problem JSON without UI/DB:**
  ```bash
  npm run judge:try -- two-sum scripts/data/solutions/two-sum.ok.cpp
  npm run judge:try -- two-sum scripts/data/solutions/two-sum.buggy.cpp --run
  ```

## Container Security Flags

Both compile and run containers are launched with:
- `--label coderoad.judge=1` — identifies judge containers for startup/test cleanup.
- `--network none` — disables all network access.
- `--cpus 1` — caps CPU usage to 1 core.
- `--memory <M>m --memory-swap <M>m` — hard memory limit with swap disabled (`768m` for compile; `memoryLimitMb + 32m` for run).
- `--pids-limit 128` (compile) / `--pids-limit 64` (run) — blocks fork bombs.
- `--cap-drop ALL --security-opt no-new-privileges` — drops all Linux capabilities and prevents privilege escalation.
- `--read-only --user 10001:10001` — read-only root filesystem and unprivileged UID.
- `--ulimit core=0 --ulimit nofile=256:256` — disables core dumps and bounds open file descriptors.
- `--tmpfs /work:rw,exec,nosuid,size=64m,mode=1777` and `--tmpfs /tmp:rw,nosuid,size=128m,mode=1777` — writable scratch space in RAM only.
- `sleep 600` — automatic TTL so orphaned containers exit if the worker crashes.

User code is written to `/work/main.cpp` via `docker exec -i` stdin; it is never passed in `argv` or environment variables, and expected outputs never enter any container.

## Known Limits

- **Shared host kernel:** Docker containers share the host Linux kernel. For untrusted public deployments, run inside gVisor (`runsc`), Firecracker, or a dedicated VM.
- **Timing accuracy:** Wall-clock timing on Docker Desktop for Windows has tens of milliseconds of jitter (even after subtracting the measured `docker exec` baseline).
- **Memory slack:** Run containers allocate `memoryLimitMb + 32 MB` to account for container/runtime overhead.
- **Stack size:** Uses the default 8 MB stack limit.
- **Wall vs CPU time:** `timeout -s KILL` enforces wall-clock time; CPU time is not measured separately.
