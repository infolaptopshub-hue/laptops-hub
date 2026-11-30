#!/usr/bin/env node
/**
 * Option B, deploy path B (doc 03 §5): assemble a Hostinger "Other" Node.js app from a standalone build made OFF the
 * shared server.
 *
 *   1. On Linux x64 with glibc <= 2.28 (e.g. an `almalinux:8` container), with the PUBLIC env of the target set
 *      (NEXT_PUBLIC_* and SITE_PRELAUNCH are baked in at build time):
 *        NEXT_OUTPUT=standalone npm run build:hostinger
 *   2. node scripts/hostinger/package-standalone.mjs [outDir]      (default: .hostinger-deploy)
 *   3. Zip outDir's CONTENTS and deploy as app type "other", no build script, entry file server.js; set the runtime
 *      env vars in Hostinger (doc 05). Never upload a bundle built on Windows/macOS: sharp's native binary is wrong.
 *
 * Layout (why): Hostinger's pipeline ALWAYS runs `npm install` in the uploaded source before the build step
 * (build logs, 2026-11-29). With a dependency-free package.json, npm 10/11 then PRUNES every "extraneous" package in
 * ./node_modules — tested: it removed next, react and 19 others. So the standalone bundle is placed in ./app, whose
 * node_modules npm does not manage, and ./server.js is a two-line wrapper. The root package.json has no
 * dependencies, so that npm install downloads and compiles nothing on the shared server.
 *
 * Output also gets MANIFEST.json (commit, versions, sha256 of every file). Refuses env files, keys, non-Linux builds.
 */
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
const out = path.resolve(process.argv[2] || ".hostinger-deploy");
const app = path.join(out, "app");

function fail(msg) {
  console.error(`package-standalone: ${msg}`);
  process.exit(1);
}

if (!fs.existsSync(path.join(standalone, "server.js"))) fail("no .next/standalone/server.js — run NEXT_OUTPUT=standalone npm run build:hostinger first");
if (!fs.existsSync(path.join(standalone, "node_modules", "@img", "sharp-linux-x64"))) {
  fail("the bundle has no @img/sharp-linux-x64: it was not built on Linux x64 (glibc). Build it in an almalinux:8 container.");
}

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(standalone, app, { recursive: true });
fs.cpSync(path.join(root, ".next", "static"), path.join(app, ".next", "static"), { recursive: true });
if (fs.existsSync(path.join(root, "public"))) fs.cpSync(path.join(root, "public"), path.join(app, "public"), { recursive: true });
// The traced package.json lists every dependency; nothing must ever npm-install inside ./app.
for (const f of ["package.json", "package-lock.json", "yarn.lock", "pnpm-lock.yaml"]) fs.rmSync(path.join(app, f), { force: true });
fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ private: true, description: "prebuilt; do not install" }) + "\n");

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
fs.writeFileSync(
  path.join(out, "package.json"),
  JSON.stringify(
    {
      name: pkg.name,
      version: pkg.version,
      private: true,
      description: "Prebuilt Next.js standalone server (Laptops HUB, Option B). No dependencies on purpose.",
      main: "server.js",
      // Hostinger's start-build API requires a build script: this one compiles nothing and exits at once.
      scripts: { build: 'node -e "console.log(\'prebuilt standalone: nothing to build\')"', start: "node server.js" },
      engines: { node: ">=20.9.0" },
    },
    null,
    2,
  ) + "\n",
);
fs.writeFileSync(
  path.join(out, "server.js"),
  [
    "// Hostinger entry file. The prebuilt Next.js standalone server is in ./app (see scripts/hostinger/package-standalone.mjs).",
    "// Bind like `next start` (all interfaces) unless LISTEN_HOST is set; a shell's HOSTNAME must not pick the interface.",
    'process.env.HOSTNAME = process.env.LISTEN_HOST || "0.0.0.0";',
    'require("./app/server.js");',
    "",
  ].join("\n"),
);

// Release identity served by GET /api/health (the standalone server chdirs into ./app), so a deploy can prove which
// commit is live. Public information only: the repository and its commits are already public.
const releaseCommit = (() => {
  if (process.env.BUILD_COMMIT) return process.env.BUILD_COMMIT;
  try {
    return execSync("git rev-parse HEAD", { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return null;
  }
})();
fs.writeFileSync(path.join(app, "RELEASE.json"), JSON.stringify({ commit: releaseCommit, packagedAt: new Date().toISOString() }) + "\n");

// Never ship secrets or repo internals: any match anywhere in the bundle aborts.
const banned = /(^|[\\/])(\.env(\..*)?|.*\.pem|.*\.key|id_rsa.*|\.npmrc|\.git|\.isolated|fixture\.json|.*\.sql|.*\.csv)$/i;
const found = [];
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (banned.test(p)) found.push(path.relative(out, p));
    if (e.isDirectory()) walk(p);
    else files.push(p);
  }
})(out);
if (found.length) {
  fs.rmSync(out, { recursive: true, force: true });
  fail(`refused, secret-like files in the bundle: ${found.join(", ")}`);
}

const sh = (c) => {
  try {
    return execSync(c, { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return null;
  }
};
const entries = files
  .map((p) => ({ path: path.relative(out, p).split(path.sep).join("/"), sha256: crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"), bytes: fs.statSync(p).size }))
  .sort((a, b) => (a.path < b.path ? -1 : 1));
const treeHash = crypto.createHash("sha256").update(entries.map((e) => `${e.sha256}  ${e.path}`).join("\n")).digest("hex");
const nextVersion = JSON.parse(fs.readFileSync(path.join(app, "node_modules", "next", "package.json"), "utf8")).version;
const manifest = {
  // A container build gets a `git archive` (no .git): pass BUILD_COMMIT=$(git rev-parse HEAD) from the host.
  commit: process.env.BUILD_COMMIT || sh("git rev-parse HEAD"),
  dirty: process.env.BUILD_COMMIT ? false : sh("git status --porcelain --untracked-files=no") ? true : false,
  next: nextVersion,
  node: process.version,
  platform: `${process.platform}-${process.arch}`,
  glibc: process.report?.getReport?.().header?.glibcVersionRuntime ?? null,
  files: entries.length,
  bytes: entries.reduce((n, e) => n + e.bytes, 0),
  treeSha256: treeHash,
  entries,
};
fs.writeFileSync(path.join(out, "MANIFEST.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log(
  `package-standalone: ${out} — ${manifest.files} files, ${(manifest.bytes / 1048576).toFixed(1)} MiB, tree sha256 ${treeHash}, ` +
    `commit ${manifest.commit ? manifest.commit.slice(0, 7) : "unknown"}${manifest.dirty ? " (DIRTY)" : ""}, next ${nextVersion}, ${manifest.platform}, glibc ${manifest.glibc}. Entry file: server.js.`,
);
