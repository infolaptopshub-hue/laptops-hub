#!/usr/bin/env node
/**
 * Option B, path B: deploy a prebuilt zip to a Hostinger Node.js website through Hostinger's own API (doc 16 §1).
 *
 *   node scripts/hostinger/deploy-archive.mjs --domain <site> --username <account> --zip <file.zip> [--name <remote.zip>]
 *
 * 1. `hosting files generate-upload-url` → TUS upload of the zip into the site's file storage.
 * 2. `hosting nodejs start-build --source-type archive --app-type other --entry-file server.js --build-script build`.
 *    The zip must come from package-standalone.mjs (modules in ./app, a no-op `build` script), so Hostinger's
 *    pipeline only unzips, runs a zero-package `npm install`, and restarts: no compile on the shared server.
 * 3. Waits for the build and prints the key log lines (the account's home path is redacted).
 *
 * Needs the Hostinger CLI (`hostinger`, already authenticated). Prints no credential; the upload keys stay in memory.
 * ONE deploy per run, never in a loop: a failed deploy leaves the previous version running (doc 14 §4).
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const { domain, username, zip } = args;
if (!domain || !username || !zip) {
  console.error("usage: deploy-archive.mjs --domain <site> --username <account> --zip <file.zip> [--name <remote.zip>]");
  process.exit(2);
}
const cli = process.env.HOSTINGER_CLI || "hostinger";
const name = args.name || path.basename(zip);
if (!/^[\w.-]+\.zip$/.test(name)) throw new Error("remote name must be a plain .zip file name");
const run = (a) => execFileSync(cli, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const redact = (s) => String(s).replace(/\/home\/u\d+/g, "/home/<account>");

const size = fs.statSync(zip).size;
const up = JSON.parse(run(["hosting", "files", "generate-upload-url", "--domain", domain, "--username", username, "-o", "json"]));
const d = up.data || up;
const target = `${d.url.replace(/\/$/, "")}/${encodeURIComponent(name)}?override=true`;
const h = { "X-Auth": d.auth_key, "X-Auth-Rest": d.rest_auth_key, "Tus-Resumable": "1.0.0" };
let r = await fetch(target, { method: "POST", headers: { ...h, "Upload-Length": String(size), "Upload-Offset": "0" } });
if (r.status !== 201) throw new Error(`upload create failed: HTTP ${r.status}`);
r = await fetch(target, { method: "PATCH", headers: { ...h, "Content-Type": "application/offset+octet-stream", "Upload-Offset": "0" }, body: fs.readFileSync(zip) });
if (r.status !== 204 || Number(r.headers.get("upload-offset")) !== size) throw new Error(`upload failed: HTTP ${r.status}`);
console.log(`uploaded ${name} (${size} bytes)`);

const started = JSON.parse(
  run([
    "hosting", "nodejs", "start-build", domain, "--username", username,
    "--app-type", "other", "--node-version", "22", "--build-script", "build", "--entry-file", "server.js",
    "--output-directory", ".", "--root-directory", ".", "--package-manager", "npm",
    "--source-type", "archive", "--source-options", JSON.stringify({ archive_path: name }), "--no-input", "-o", "json",
  ]),
);
const uuid = (started.data || started).uuid;
console.log(`build ${uuid} started ${new Date().toISOString()}`);

let state = "pending";
for (let i = 0; i < 60 && !["completed", "failed"].includes(state); i++) {
  await new Promise((res) => setTimeout(res, 5000));
  const builds = JSON.parse(run(["hosting", "nodejs", "list-builds", domain, "--username", username, "-o", "json"]));
  state = (builds.data || []).find((b) => b.uuid === uuid)?.state ?? state;
}
const logs = JSON.parse(run(["hosting", "nodejs", "build-logs", domain, uuid, "--username", username, "-o", "json"])).logs || "";
for (const line of redact(logs).replace(/\x1b\[[0-9;]*m/g, "").split("\n")) {
  if (/Extraction completed|up to date|added \d+ packages|Dependencies installed|Build completed|Published|Deployment completed|rror|failed/i.test(line)) console.log("  " + line.trim());
}
console.log(`state: ${state}`);
process.exit(state === "completed" ? 0 : 1);
