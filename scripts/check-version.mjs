#!/usr/bin/env node
// Checks that the installed plugin version matches the latest version published
// in the marketplace on GitHub.
//
// Not part of the plugin (lives outside plugins/), so it is never shipped to users.
// Zero dependencies. Needs: node, the `claude` CLI, and the `gh` CLI (authenticated,
// so private repos work). No shell is spawned; arguments are validated.
//
// Usage: node scripts/check-version.mjs [--repo owner/repo] [--ref main] [--plugin voice-style] [--json]
// Exit codes: 0 up to date, 1 outdated or ahead, 2 not installed / cannot determine.

import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const asJson = args.includes("--json");

const repo = opt("repo", "rivsas-ux/test-plugin");
const ref = opt("ref", "main");
const plugin = opt("plugin", "voice-style");

if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) fail("Invalid --repo (expected owner/repo)");
if (!/^[\w./-]+$/.test(ref) || ref.includes("..")) fail("Invalid --ref");
if (!/^[a-z0-9][\w.-]*$/i.test(plugin)) fail("Invalid --plugin");

function fail(msg, code = 2) {
  if (asJson) console.log(JSON.stringify({ ok: false, error: msg }));
  else console.error(`ERROR: ${msg}`);
  process.exit(code);
}

function run(cmd, cmdArgs) {
  try {
    return execFileSync(cmd, cmdArgs, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    fail(`'${cmd}' failed: ${(e.stderr || e.message).toString().trim().split("\n")[0]}`);
  }
}

function ghFile(path) {
  const out = run("gh", [
    "api",
    "-H", "Accept: application/vnd.github.raw+json",
    `repos/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`,
  ]);
  try {
    return JSON.parse(out);
  } catch {
    fail(`${path} on ${repo}@${ref} is not valid JSON`);
  }
}

// Compare dotted numeric versions. Returns -1, 0, or 1.
function cmp(a, b) {
  const pa = a.split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  const pb = b.split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

// 1. Latest published version, from the marketplace on GitHub.
const marketplace = ghFile(".claude-plugin/marketplace.json");
const entry = (marketplace.plugins || []).find((p) => p.name === plugin);
if (!entry) fail(`Plugin '${plugin}' not listed in marketplace '${marketplace.name}'`);

let latest = entry.version;
if (!latest) {
  if (typeof entry.source !== "string" || !entry.source.startsWith("./") || entry.source.includes("..")) {
    fail("Only relative-path plugin sources are supported by this checker");
  }
  const dir = entry.source.replace(/^\.\//, "").replace(/\/$/, "");
  latest = ghFile(`${dir}/.claude-plugin/plugin.json`).version;
}
if (!latest) fail(`'${plugin}' has no version set (users track the commit SHA); version comparison not possible`);

// 2. Installed version, from the Claude CLI.
const id = `${plugin}@${marketplace.name}`;
let list;
try {
  list = JSON.parse(run("claude", ["plugin", "list", "--json"]));
} catch {
  fail("Could not parse `claude plugin list --json` output");
}
const installed = list.find((p) => p.id === id);
if (!installed) fail(`${id} is not installed. Run: /plugin install ${id}`);

// 3. Compare.
const c = cmp(installed.version, latest);
const status = c === 0 ? "up-to-date" : c < 0 ? "outdated" : "ahead";
const result = { ok: c === 0, id, installed: installed.version, latest, status, source: `${repo}@${ref}` };

if (asJson) console.log(JSON.stringify(result));
else {
  console.log(`${id}: installed ${installed.version}, latest ${latest} (${repo}@${ref}) -> ${status}`);
  if (c < 0) console.log(`Update with: /plugin marketplace update ${marketplace.name}  then  /plugin update ${id}`);
  if (c > 0) console.log("Installed version is newer than the published one (installed from a different branch?).");
}
process.exit(c === 0 ? 0 : 1);
