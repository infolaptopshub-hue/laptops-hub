import assert from "node:assert/strict";
import {
  evaluateMerchantWritePolicy,
  localOnlyIdentityProblems,
  jwtProjectRef,
  PRODUCTION_SUPABASE_REF,
  isProductionDeployment,
  selfHostedProduction,
} from "../../src/lib/security/merchant-write-guard";

function policy(env: Record<string, string | undefined>) {
  return evaluateMerchantWritePolicy(env as NodeJS.ProcessEnv);
}

const jwt = (payload: object) =>
  ["e30", Buffer.from(JSON.stringify(payload)).toString("base64url"), "sig"].join(".");
const localKey = jwt({ iss: "supabase-demo", role: "service_role" });
const hostedKey = jwt({ iss: "supabase", ref: PRODUCTION_SUPABASE_REF, role: "service_role" });
const otherHostedKey = jwt({ iss: "supabase", ref: "abcdefghijklmnopqrst", role: "service_role" });

assert.equal(jwtProjectRef(localKey), null);
assert.equal(jwtProjectRef(hostedKey), PRODUCTION_SUPABASE_REF);

assert.deepEqual(localOnlyIdentityProblems("http://127.0.0.1:54321", [localKey]), []);
assert.ok(localOnlyIdentityProblems("http://127.0.0.1:54321", [hostedKey]).length, "tunnel keys");
assert.ok(localOnlyIdentityProblems(`https://${PRODUCTION_SUPABASE_REF}.supabase.co`, [localKey]).length);

assert.equal(
  policy({
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SERVICE_ROLE_KEY: localKey,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: localKey,
  }).allowed,
  true,
  "genuine local",
);

assert.equal(
  policy({
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SERVICE_ROLE_KEY: hostedKey,
  }).allowed,
  false,
  "localhost forwarding Production keys",
);

assert.equal(
  policy({
    NEXT_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`,
    VERCEL_ENV: "preview",
    VERCEL: "1",
    SUPABASE_SERVICE_ROLE_KEY: hostedKey,
  }).allowed,
  false,
  "Preview must not mutate Production",
);

assert.equal(
  policy({
    NEXT_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`,
    VERCEL_ENV: "production",
    VERCEL: "1",
    SUPABASE_SERVICE_ROLE_KEY: hostedKey,
  }).allowed,
  true,
  "Vercel Production may write Production",
);

assert.equal(
  policy({
    NEXT_PUBLIC_SUPABASE_URL: "https://staging-xyz.supabase.co",
    MERCHANT_WRITES_ALLOW_REMOTE: "1",
    SUPABASE_SERVICE_ROLE_KEY: otherHostedKey,
  }).allowed,
  true,
  "approved isolated staging",
);

assert.equal(
  policy({
    NEXT_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`,
    MERCHANT_WRITES_ALLOW_REMOTE: "1",
    SUPABASE_SERVICE_ROLE_KEY: hostedKey,
  }).allowed,
  false,
  "ALLOW_REMOTE cannot target Production",
);

assert.equal(
  policy({
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SERVICE_ROLE_KEY: localKey,
    MERCHANT_MUTATIONS_DISABLED: "1",
  }).allowed,
  false,
  "explicit disable",
);

assert.equal(policy({}).allowed, false, "missing env");

// Option B (Hostinger self-hosting): production writes need APP_DEPLOY_ENV=production AND the canonical https host.
{
  const PROD_URL = `https://${PRODUCTION_SUPABASE_REF}.supabase.co`;
  const prod = { NEXT_PUBLIC_SUPABASE_URL: PROD_URL, SUPABASE_SERVICE_ROLE_KEY: hostedKey };
  assert.equal(policy(prod).allowed, false, "self-hosted without marker is read-only (staging default)");
  assert.equal(policy({ ...prod, APP_DEPLOY_ENV: "production", SITE_URL: "https://www.laptopshub.pk" }).allowed, true, "self-hosted production");
  assert.equal(policy({ ...prod, APP_DEPLOY_ENV: "production", SITE_URL: "https://laptopshub.pk/" }).allowed, true, "apex host");
  assert.equal(policy({ ...prod, APP_DEPLOY_ENV: "production", SITE_URL: "https://WWW.LAPTOPSHUB.PK" }).allowed, true, "host case-insensitive");
  for (const [label, extra] of [
    ["marker copied to a staging subdomain", { APP_DEPLOY_ENV: "production", SITE_URL: "https://lh-staging.hostingersite.com" }],
    ["lookalike host", { APP_DEPLOY_ENV: "production", SITE_URL: "https://www.laptopshub.pk.evil.example" }],
    ["http, not https", { APP_DEPLOY_ENV: "production", SITE_URL: "http://www.laptopshub.pk" }],
    ["CRM subdomain", { APP_DEPLOY_ENV: "production", SITE_URL: "https://app.laptopshub.pk" }],
    ["no SITE_URL", { APP_DEPLOY_ENV: "production" }],
    ["staging marker", { APP_DEPLOY_ENV: "staging", SITE_URL: "https://www.laptopshub.pk" }],
    ["Vercel preview with the marker", { APP_DEPLOY_ENV: "production", SITE_URL: "https://www.laptopshub.pk", VERCEL: "1", VERCEL_ENV: "preview" }],
    ["explicit disable wins", { APP_DEPLOY_ENV: "production", SITE_URL: "https://www.laptopshub.pk", MERCHANT_MUTATIONS_DISABLED: "1" }],
  ] as const) {
    assert.equal(policy({ ...prod, ...extra }).allowed, false, label);
  }
  assert.equal(isProductionDeployment({ VERCEL_ENV: "production" } as unknown as NodeJS.ProcessEnv), true);
  assert.equal(isProductionDeployment({ APP_DEPLOY_ENV: "production", SITE_URL: "https://www.laptopshub.pk" } as unknown as NodeJS.ProcessEnv), true);
  assert.equal(isProductionDeployment({ APP_DEPLOY_ENV: "production", SITE_URL: "https://x.hostingersite.com" } as unknown as NodeJS.ProcessEnv), false);
  assert.equal(selfHostedProduction({} as unknown as NodeJS.ProcessEnv), false);
}

console.log("merchant-write-guard.test.ts: ok");
