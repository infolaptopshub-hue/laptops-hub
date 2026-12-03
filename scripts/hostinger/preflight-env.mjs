#!/usr/bin/env node
/**
 * Option B: check a Hostinger PRODUCTION env against the launch contract BEFORE building or restarting.
 * Prints variable NAMES and verdicts only, never a value.
 *
 *   node scripts/hostinger/preflight-env.mjs --phase build    <public-build.env>
 *   node scripts/hostinger/preflight-env.mjs --phase prelive  <runtime.env>   (temporary domain: server COD OFF)
 *   node scripts/hostinger/preflight-env.mjs --phase live     <runtime.env>   (after DNS + TLS: server COD ON)
 *
 * Exit 0 = every check passed. The env file uses KEY=value lines (hPanel export or a local file kept OUTSIDE Git).
 */
import fs from "node:fs";

export const CANONICAL = "https://www.laptopshub.pk";
export const PROJECT_HOST = "xvmmjkrkgznnakcobmww.supabase.co";
const SERVER_ONLY = ["SUPABASE_SERVICE_ROLE_KEY", "RESEND_API_KEY", "CRON_SECRET"];
const RUNTIME_ONLY = ["BACKUP_DIR", "BACKUP_PUBLIC_KEY"];

function decodePublicKeyPem(raw) {
  const s = (raw || "").trim();
  if (!s) return "";
  return s.includes("BEGIN PUBLIC KEY") || /PRIVATE KEY/i.test(s) ? s.replace(/\\n/g, "\n") : Buffer.from(s, "base64").toString("utf8");
}

export function parseEnv(text) {
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !line.trim().startsWith("#")) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return env;
}

function jwtRole(v) {
  try {
    return JSON.parse(Buffer.from(String(v).split(".")[1], "base64url").toString("utf8")).role;
  } catch {
    return undefined;
  }
}

/** Returns [{ name, ok, why }]. Pure: no I/O, no values in the output. */
export function checkEnv(env, phase) {
  const out = [];
  const check = (name, ok, why) => out.push({ name, ok: Boolean(ok), why });
  const isLaunch = !["1", "true", "seo", "restricted"].includes((env.SITE_PRELAUNCH || "").trim().toLowerCase());

  check("APP_DEPLOY_ENV", env.APP_DEPLOY_ENV === "production", "must be exactly 'production' (write guard, HSTS, apex redirect)");
  check("SITE_URL", (env.SITE_URL || "").replace(/\/+$/, "") === CANONICAL, `must be ${CANONICAL}`);
  check("NEXT_PUBLIC_SITE_URL", (env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "") === CANONICAL, `must be ${CANONICAL}`);
  check("SITE_PRELAUNCH", isLaunch, "must be unset (public launch mode: no noindex, sitemap on)");
  check("NEXT_PUBLIC_SUPABASE_URL", (() => { try { return new URL(env.NEXT_PUBLIC_SUPABASE_URL).host === PROJECT_HOST; } catch { return false; } })(), `must be https://${PROJECT_HOST} (the same project)`);
  const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  check("NEXT_PUBLIC_SUPABASE_ANON_KEY", anon.startsWith("sb_publishable_") || jwtRole(anon) === "anon", "must be the anon/publishable key, never service_role");
  check("NEXT_PUBLIC_COD_CHECKOUT_ENABLED", env.NEXT_PUBLIC_COD_CHECKOUT_ENABLED === "true", "must be 'true' at BUILD time (inlined into the browser bundle)");
  for (const [k, v] of Object.entries(env)) {
    if (k.startsWith("NEXT_PUBLIC_") && (jwtRole(v) === "service_role" || /^(sb_secret_|re_)/.test(v) || /PRIVATE KEY/i.test(v))) {
      check(k, false, "a server secret in a NEXT_PUBLIC_ variable would ship to every browser");
    }
  }
  check("VERCEL", !env.VERCEL && !env.VERCEL_ENV, "must not be set on Hostinger");
  check("MERCHANT_MUTATIONS_DISABLED", env.MERCHANT_MUTATIONS_DISABLED !== "1", "must be unset in production (it is the emergency write stop)");

  if (phase === "build") {
    for (const k of [...SERVER_ONLY, ...RUNTIME_ONLY]) check(k, !env[k], "runtime/server var must NOT be in the build env (set it in hPanel only)");
    check("COD_CHECKOUT_ENABLED", !env.COD_CHECKOUT_ENABLED, "runtime flag: not part of the build env");
  } else {
    const svc = env.SUPABASE_SERVICE_ROLE_KEY || "";
    check("SUPABASE_SERVICE_ROLE_KEY", svc.startsWith("sb_secret_") || jwtRole(svc) === "service_role", "required: server key of the same project");
    check("RESEND_API_KEY", /^re_/.test(env.RESEND_API_KEY || ""), "required for order/inquiry alerts");
    check("RESEND_API_URL", !env.RESEND_API_URL, "test-only override: must be unset in production");
    check("CRON_SECRET", (env.CRON_SECRET || "").length >= 32, "required, at least 32 characters, same as the GitHub secret");
    for (const k of ["STORE_FROM_EMAIL", "STORE_NOTIFY_EMAIL"]) check(k, /^[^@\s<>]+@[^@\s<>]+\.[a-z]{2,}>?$/i.test((env[k] || "").replace(/^.*</, "")), "required email address");
    const bDir = (env.BACKUP_DIR || "").trim();
    const bKey = (env.BACKUP_PUBLIC_KEY || "").trim();
    if (bDir || bKey) {
      check("BACKUP_DIR", /^(\/|[A-Za-z]:[\\/])/.test(bDir) && !/public_html/i.test(bDir), "must be an absolute path outside public_html when daily backup is configured");
      const pem = decodePublicKeyPem(bKey);
      check("BACKUP_PUBLIC_KEY", pem.includes("BEGIN PUBLIC KEY") && !/PRIVATE KEY/i.test(pem), "must be an RSA public key (never a private key)");
    }
    if (phase === "prelive") check("COD_CHECKOUT_ENABLED", env.COD_CHECKOUT_ENABLED !== "true", "must stay OFF while the site is reachable on the temporary domain");
    else if (phase === "live") check("COD_CHECKOUT_ENABLED", env.COD_CHECKOUT_ENABLED === "true", "must be 'true' once the canonical domain + TLS are verified");
  }
  return out;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const i = process.argv.indexOf("--phase");
  const phase = process.argv[i + 1];
  const file = process.argv[i + 2];
  if (!["build", "prelive", "live"].includes(phase) || !file) {
    console.error("usage: preflight-env.mjs --phase build|prelive|live <env-file>");
    process.exit(2);
  }
  const results = checkEnv(parseEnv(fs.readFileSync(file, "utf8")), phase);
  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.ok ? "" : ` — ${r.why}`}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `preflight ${phase}: ${failed} FAILED` : `preflight ${phase}: all ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
}
