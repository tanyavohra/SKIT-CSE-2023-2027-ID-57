// Boots the real server (database stubbed out) and checks that it starts and that the
// main route modules are mounted. Catches crashes at startup that a syntax check misses.
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

const root = path.join(__dirname, "..");

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForHealth(base, child) {
  for (let i = 0; i < 40; i++) {
    if (child.exitCode !== null) throw new Error("Server exited during startup");
    try {
      const res = await fetch(`${base}/health`);
      if (res.ok) return res;
    } catch {
      // not listening yet
    }
    await sleep(250);
  }
  throw new Error("Server did not become healthy within 10 seconds");
}

async function main() {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  let output = "";

  const child = spawn(
    process.execPath,
    ["-r", path.join(__dirname, "stub-mongo.js"), "server.js"],
    {
      cwd: root,
      env: {
        ...process.env,
        PORT: String(port),
        MONGO_URI: "mongodb://stub/ci",
        JWT_SECRET: "ci-only-secret",
        CLIENT_URL: "http://localhost:5173",
      },
    }
  );
  child.stdout.on("data", (d) => (output += d));
  child.stderr.on("data", (d) => (output += d));

  const failures = [];
  const expect = (ok, label) => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
    if (!ok) failures.push(label);
  };

  try {
    const health = await waitForHealth(base, child);
    expect(health.status === 200, "GET /health returns 200");
    expect(
      health.headers.get("x-content-type-options") === "nosniff",
      "security headers are set (helmet)"
    );

    // Each protected route should answer 401 (no token). A crash or 404 means it is not mounted.
    const protectedRoutes = [
      ["GET", "/api/auth/me"],
      ["GET", "/api/profile/directory"],
      ["POST", "/api/jobs"],
      ["GET", "/api/connections/count/000000000000000000000000"],
      ["GET", "/api/notifications"],
      ["GET", "/api/messages/conversations"],
      ["GET", "/api/admin/pending-users"],
    ];
    for (const [method, url] of protectedRoutes) {
      const res = await fetch(base + url, { method });
      expect(res.status === 401, `${method} ${url} is mounted and requires login (got ${res.status})`);
    }
  } catch (err) {
    failures.push(err.message);
    console.error(`FAIL  ${err.message}`);
    console.error("--- server output ---\n" + output);
  } finally {
    child.kill();
  }

  if (failures.length) {
    console.error(`\n${failures.length} smoke check(s) failed.`);
    process.exit(1);
  }
  console.log("\nSmoke test passed.");
}

main();
