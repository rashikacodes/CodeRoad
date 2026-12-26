import test from "node:test";
import assert from "node:assert/strict";
import { judgeTest } from "./evaluate";
import {
  DockerRunner,
  isDockerAvailable,
  judgeImageExists,
  listJudgeContainers,
} from "./runners/dockerRunner";

const SANITY_CODE = `#include <iostream>
using namespace std;
int main() {
    long long a, b;
    cin >> a >> b;
    cout << (a + b) << "\\n";
    return 0;
}`;

async function ensureDockerReady() {
  if (!(await isDockerAvailable())) {
    console.error("Docker is not running. Start Docker Desktop and retry.");
    process.exit(1);
  }
  if (!(await judgeImageExists())) {
    console.error("Judge image missing. Run: npm run judge:build");
    process.exit(1);
  }
}

function main() {
  // Preflight check before registering/running tests
  void ensureDockerReady().then(() => {
    const runner = new DockerRunner();

    test("1. Sanity: adds two ints under 1500 ms", async () => {
      const sb = await runner.createSandbox({
        language: "cpp",
        code: SANITY_CODE,
        timeLimitMs: 1000,
        memoryLimitMb: 64,
      });
      try {
        const comp = await sb.compile();
        assert.equal(comp.ok, true);
        const res = await sb.runTest("17 25\n", 0);
        assert.equal(judgeTest(res, "42"), "accepted");
        assert.ok(res.timeMs < 1500, `Expected timeMs < 1500, got ${res.timeMs}`);
      } finally {
        await sb.dispose();
      }
    });

    test("2. Compile error returns ok: false with error message", async () => {
      const sb = await runner.createSandbox({
        language: "cpp",
        code: "int main( { return 0; }",
        timeLimitMs: 1000,
        memoryLimitMb: 64,
      });
      try {
        const comp = await sb.compile();
        assert.equal(comp.ok, false);
        assert.match(comp.output.toLowerCase(), /error/);
      } finally {
        await sb.dispose();
      }
    });

    test("3. Infinite loop -> timedOut: true in under 5 s", async () => {
      const sb = await runner.createSandbox({
        language: "cpp",
        code: "int main() { while (true) {} return 0; }",
        timeLimitMs: 1000,
        memoryLimitMb: 64,
      });
      try {
        assert.equal((await sb.compile()).ok, true);
        const start = Date.now();
        const res = await sb.runTest("", 0);
        const elapsed = Date.now() - start;
        assert.equal(res.timedOut, true);
        assert.equal(judgeTest(res, ""), "time_limit_exceeded");
        assert.ok(elapsed < 5000, `Expected < 5000ms, got ${elapsed}ms`);
      } finally {
        await sb.dispose();
      }
    });

    test("4. Memory bomb -> oomKilled: true (not timedOut)", async () => {
      const code = `#include <cstdlib>
#include <cstring>
int main() {
    while (true) {
        void* p = malloc(1024 * 1024);
        if (!p) break;
        memset(p, 1, 1024 * 1024);
    }
    return 0;
}`;
      const sb = await runner.createSandbox({
        language: "cpp",
        code,
        timeLimitMs: 5000,
        memoryLimitMb: 64,
      });
      try {
        assert.equal((await sb.compile()).ok, true);
        const res = await sb.runTest("", 0);
        assert.equal(res.oomKilled, true);
        assert.equal(res.timedOut, false);
        assert.equal(judgeTest(res, ""), "memory_limit_exceeded");
      } finally {
        await sb.dispose();
      }
    });

    test("5. Fork bomb returns within 15 s and leaves no containers", async () => {
      const code = `#include <unistd.h>
int main() {
    for (int i = 0; i < 200; i++) fork();
    return 0;
}`;
      const sb = await runner.createSandbox({
        language: "cpp",
        code,
        timeLimitMs: 1000,
        memoryLimitMb: 64,
      });
      try {
        assert.equal((await sb.compile()).ok, true);
        const start = Date.now();
        await sb.runTest("", 0);
        const elapsed = Date.now() - start;
        assert.ok(elapsed < 15000, `Expected < 15000ms, got ${elapsed}ms`);
      } finally {
        await sb.dispose();
      }
      assert.deepEqual(await listJudgeContainers(), []);
    });

    test("6. Infinite output -> outputTruncated: true in under 10 s", async () => {
      const code = `#include <iostream>
using namespace std;
int main() {
    while (true) cout << "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\\n";
    return 0;
}`;
      const sb = await runner.createSandbox({
        language: "cpp",
        code,
        timeLimitMs: 5000,
        memoryLimitMb: 64,
      });
      try {
        assert.equal((await sb.compile()).ok, true);
        const start = Date.now();
        const res = await sb.runTest("", 0);
        const elapsed = Date.now() - start;
        assert.equal(res.outputTruncated, true);
        assert.equal(judgeTest(res, ""), "output_limit_exceeded");
        assert.ok(elapsed < 10000, `Expected < 10000ms, got ${elapsed}ms`);
      } finally {
        await sb.dispose();
      }
      assert.deepEqual(await listJudgeContainers(), []);
    });

    test("7. Network is blocked", async () => {
      const code = `#include <iostream>
#include <sys/socket.h>
#include <arpa/inet.h>
#include <unistd.h>
using namespace std;
int main() {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_port = htons(80);
    inet_pton(AF_INET, "1.1.1.1", &addr.sin_addr);
    if (connect(fd, (sockaddr*)&addr, sizeof(addr)) != 0) {
        cout << "blocked\\n";
    } else {
        cout << "allowed\\n";
    }
    close(fd);
    return 0;
}`;
      const sb = await runner.createSandbox({
        language: "cpp",
        code,
        timeLimitMs: 1000,
        memoryLimitMb: 64,
      });
      try {
        assert.equal((await sb.compile()).ok, true);
        const res = await sb.runTest("", 0);
        assert.equal(judgeTest(res, "blocked"), "accepted");
      } finally {
        await sb.dispose();
      }
    });

    test("8. Root filesystem is read-only and user is non-root", async () => {
      const code = `#include <iostream>
#include <fstream>
#include <unistd.h>
using namespace std;
int main() {
    ofstream f("/etc/pwned");
    if (!f.is_open()) cout << "denied\\n";
    if (getuid() != 0) cout << "nonroot\\n";
    return 0;
}`;
      const sb = await runner.createSandbox({
        language: "cpp",
        code,
        timeLimitMs: 1000,
        memoryLimitMb: 64,
      });
      try {
        assert.equal((await sb.compile()).ok, true);
        const res = await sb.runTest("", 0);
        assert.equal(judgeTest(res, "denied\nnonroot"), "accepted");
      } finally {
        await sb.dispose();
      }
    });

    test("9. Segfault and stack overflow classify as runtime_error", async () => {
      const segfaultCode = `int main() {
    volatile int* p = nullptr;
    *p = 1;
    return 0;
}`;
      const stackCode = `int f(int n) {
    volatile char buf[1024];
    buf[0] = (char)n;
    return f(n + 1) + buf[0];
}
int main() { return f(0); }`;

      for (const code of [segfaultCode, stackCode]) {
        const sb = await runner.createSandbox({
          language: "cpp",
          code,
          timeLimitMs: 1000,
          memoryLimitMb: 64,
        });
        try {
          assert.equal((await sb.compile()).ok, true);
          const res = await sb.runTest("", 0);
          assert.notEqual(res.exitCode, 0);
          assert.equal(judgeTest(res, ""), "runtime_error");
        } finally {
          await sb.dispose();
        }
      }
    });

    test("10. Taint recovery: infinite loop then sanity test in one sandbox", async () => {
      const code = `#include <iostream>
using namespace std;
int main() {
    int mode;
    cin >> mode;
    if (mode == 1) {
        while (true) {}
    } else {
        cout << "ok\\n";
    }
    return 0;
}`;
      const sb = await runner.createSandbox({
        language: "cpp",
        code,
        timeLimitMs: 1000,
        memoryLimitMb: 64,
      });
      try {
        assert.equal((await sb.compile()).ok, true);
        const first = await sb.runTest("1\n", 0);
        assert.equal(first.timedOut, true);
        const second = await sb.runTest("2\n", 1);
        assert.equal(judgeTest(second, "ok"), "accepted");
      } finally {
        await sb.dispose();
      }
    });

    test("11. Cleanup: no judge containers remain", async () => {
      assert.deepEqual(await listJudgeContainers(), []);
    });
  });
}

main();
