#!/usr/bin/env node
/**
 * Option B, deploy path B (doc 03 §5): assemble a Hostinger "Other" Node.js app from a standalone build made OFF the
 * shared server.
 *
 *   1. On Linux x64 with glibc <= 2.28 (e.g. an `almalinux:8` container), with the PRODUCTION public env set
 *      (NEXT_PUBLIC_* are baked in at build time):
 *        NEXT_OUTPUT=standalone npm run build:hostinger
 *   2. node scripts/hostinger/package-standalone.mjs [outDir]      (default: .hostinger-deploy)
 *   3. Deploy outDir as framework "Other", build command None, entry file server.js; set the runtime env vars in
 *      Hostinger (doc 05). Never upload a bundle built on Windows/macOS: sharp's native binary would be wrong.
 *
 * The bundle's own package.json lists every dependency, and Hostinger runs `npm install` on deploy, which would
 * download them all again on the shared server. It is replaced by a minimal one with no dependencies.
 * Refuses to package env files, keys or a build that is not Linux.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const standalone = path.join(root, ".next", "standalone");
const out = path.resolve(process.argv[2] || ".hostinger-deploy");

function fail(msg) {
  console.error(`package-standalone: ${msg}`);
  process.exit(1);
}

if (!fs.existsSync(path.join(standalone, "server.js"))) fail("no .next/standalone/server.js — run NEXT_OUTPUT=standalone npm run build:hostinger first");
if (!fs.existsSync(path.join(standalone, "node_modules", "@img", "sharp-linux-x64"))) {
  fail("the bundle has no @img/sharp-linux-x64: it was not built on Linux x64 (glibc). Build it in an almalinux:8 container.");
}

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(standalone, out, { recursive: true });
fs.cpSync(path.join(root, ".next", "static"), path.join(out, ".next", "static"), { recursive: true });
if (fs.existsSync(path.join(root, "public"))) fs.cpSync(path.join(root, "public"), path.join(out, "public"), { recursive: true });

const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
fs.writeFileSync(
  path.join(out, "package.json"),
  JSON.stringify(
    {
      name: pkg.name,
      version: pkg.version,
      private: true,
      description: "Prebuilt Next.js standalone server (Laptops HUB, Option B). Do not npm install.",
      scripts: { start: "node server.js" },
      engines: { node: ">=20.9.0" },
    },
    null,
    2,
  ) + "\n",
);
for (const lock of ["package-lock.json", "yarn.lock", "pnpm-lock.yaml"]) fs.rmSync(path.join(out, lock), { force: true });

// Never ship secrets: any env file or key material anywhere in the bundle aborts.
const banned = /(^|[\\/])(\.env(\..*)?|.*\.pem|.*\.key|id_rsa.*|\.npmrc)$/i;
const found = [];
let files = 0;
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else {
      files++;
      if (banned.test(p)) found.push(path.relative(out, p));
    }
  }
})(out);
if (found.length) {
  fs.rmSync(out, { recursive: true, force: true });
  fail(`refused, secret-like files in the bundle: ${found.join(", ")}`);
}
console.log(`package-standalone: ${out} (${files} files). Entry file: server.js. Set runtime env vars in Hostinger.`);
