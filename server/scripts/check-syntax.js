// Syntax-checks every server .js file without running it (so no database is needed).
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const skip = new Set(["node_modules", ".git"]);
let failed = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".js")) {
      try {
        execFileSync(process.execPath, ["--check", full], { stdio: "pipe" });
      } catch (err) {
        failed++;
        console.error(`Syntax error in ${path.relative(root, full)}\n${err.stderr}`);
      }
    }
  }
}

walk(root);
if (failed) process.exit(1);
console.log("All server files passed the syntax check.");
