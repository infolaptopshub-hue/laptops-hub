import assert from "node:assert/strict";
import { checkEnv } from "../../scripts/hostinger/preflight-env.mjs";

type R = { name: string; ok: boolean };
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (role: string) => `${b64({ alg: "HS256" })}.${b64({ role, ref: "xvmmjkrkgznnakcobmww" })}.sig`;
const fails = (env: Record<string, string>, phase: string) => (checkEnv(env, phase) as R[]).filter((r) => !r.ok).map((r) => r.name);

const BUILD = {
  APP_DEPLOY_ENV: "production",
  SITE_URL: "https://www.laptopshub.pk",
  NEXT_PUBLIC_SITE_URL: "https://www.laptopshub.pk/",
  NEXT_PUBLIC_SUPABASE_URL: "https://xvmmjkrkgznnakcobmww.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt("anon"),
  NEXT_PUBLIC_COD_CHECKOUT_ENABLED: "true",
};
const RUNTIME = {
  ...BUILD,
  SUPABASE_SERVICE_ROLE_KEY: jwt("service_role"),
  RESEND_API_KEY: "re_test_not_real",
  CRON_SECRET: "x".repeat(40),
  STORE_FROM_EMAIL: "Laptops HUB <orders@example.com>",
  STORE_NOTIFY_EMAIL: "staff@example.com",
};

assert.deepEqual(fails(BUILD, "build"), []);
assert.deepEqual(fails(RUNTIME, "prelive"), []);
assert.deepEqual(fails({ ...RUNTIME, COD_CHECKOUT_ENABLED: "true" }, "live"), []);

// Launch mode: any pre-launch value fails (no accidental noindex / coming-soon in production).
for (const v of ["1", "true", "seo", "restricted", " SEO "]) assert.ok(fails({ ...BUILD, SITE_PRELAUNCH: v }, "build").includes("SITE_PRELAUNCH"), v);
// Wrong host, wrong project, staging marker, Vercel markers.
assert.ok(fails({ ...BUILD, SITE_URL: "https://jovial-lightcyan-crab-43.hostingersite.com" }, "build").includes("SITE_URL"));
assert.ok(fails({ ...BUILD, SITE_URL: "https://laptopshub.pk" }, "build").includes("SITE_URL"));
assert.ok(fails({ ...BUILD, NEXT_PUBLIC_SUPABASE_URL: "https://otherproject.supabase.co" }, "build").includes("NEXT_PUBLIC_SUPABASE_URL"));
assert.ok(fails({ ...BUILD, APP_DEPLOY_ENV: "staging" }, "build").includes("APP_DEPLOY_ENV"));
assert.ok(fails({ ...BUILD, VERCEL: "1" }, "build").includes("VERCEL"));
// Browser COD flag must be inlined at build time.
assert.ok(fails({ ...BUILD, NEXT_PUBLIC_COD_CHECKOUT_ENABLED: "false" }, "build").includes("NEXT_PUBLIC_COD_CHECKOUT_ENABLED"));
// Secrets: never in the build env, never in NEXT_PUBLIC_*.
assert.ok(fails({ ...BUILD, SUPABASE_SERVICE_ROLE_KEY: jwt("service_role") }, "build").includes("SUPABASE_SERVICE_ROLE_KEY"));
assert.ok(fails({ ...BUILD, NEXT_PUBLIC_SUPABASE_ANON_KEY: jwt("service_role") }, "build").includes("NEXT_PUBLIC_SUPABASE_ANON_KEY"));
assert.ok(fails({ ...BUILD, NEXT_PUBLIC_EXTRA: "re_leak" }, "build").includes("NEXT_PUBLIC_EXTRA"));
// Temporary domain: server COD must be off; live: on.
assert.ok(fails({ ...RUNTIME, COD_CHECKOUT_ENABLED: "true" }, "prelive").includes("COD_CHECKOUT_ENABLED"));
assert.ok(fails(RUNTIME, "live").includes("COD_CHECKOUT_ENABLED"));
// Runtime requirements.
assert.ok(fails({ ...RUNTIME, CRON_SECRET: "short" }, "prelive").includes("CRON_SECRET"));
assert.ok(fails({ ...RUNTIME, RESEND_API_URL: "http://127.0.0.1:4599" }, "prelive").includes("RESEND_API_URL"));
assert.ok(fails({ ...RUNTIME, MERCHANT_MUTATIONS_DISABLED: "1" }, "live").includes("MERCHANT_MUTATIONS_DISABLED"));
assert.ok(fails({ ...RUNTIME, SUPABASE_SERVICE_ROLE_KEY: jwt("anon") }, "prelive").includes("SUPABASE_SERVICE_ROLE_KEY"));
// Daily backup env checks: forbidden in build; paired and public-key-only at runtime.
const PUB = Buffer.from("-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\n-----END PUBLIC KEY-----\n").toString("base64");
assert.ok(fails({ ...BUILD, BACKUP_PUBLIC_KEY: PUB }, "build").includes("BACKUP_PUBLIC_KEY"));
assert.deepEqual(fails({ ...RUNTIME, BACKUP_DIR: "/home/u123/lh-backups", BACKUP_PUBLIC_KEY: PUB }, "live"), ["COD_CHECKOUT_ENABLED"]);
assert.deepEqual(fails({ ...RUNTIME, COD_CHECKOUT_ENABLED: "true", BACKUP_DIR: "/home/u123/lh-backups", BACKUP_PUBLIC_KEY: PUB }, "live"), []);
assert.ok(fails({ ...RUNTIME, COD_CHECKOUT_ENABLED: "true", BACKUP_DIR: "/home/u123/public_html/b", BACKUP_PUBLIC_KEY: PUB }, "live").includes("BACKUP_DIR"));
assert.ok(fails({ ...RUNTIME, COD_CHECKOUT_ENABLED: "true", BACKUP_DIR: "/home/u123/lh-backups", BACKUP_PUBLIC_KEY: Buffer.from("-----BEGIN PRIVATE KEY-----\nX\n-----END PRIVATE KEY-----").toString("base64") }, "live").includes("BACKUP_PUBLIC_KEY"));
console.log("hostinger-preflight: ok");
