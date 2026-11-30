import assert from "node:assert/strict";

type Rule = { source: string; headers: { key: string; value: string }[] };
const KEYS = ["APP_DEPLOY_ENV", "VERCEL", "SITE_PRELAUNCH"] as const;

async function rules(env: Partial<Record<(typeof KEYS)[number], string>>): Promise<Rule[]> {
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  for (const k of KEYS) delete process.env[k];
  Object.assign(process.env, env);
  try {
    const { default: config } = await import("../../next.config.mjs");
    return (await config.headers!()) as Rule[];
  } finally {
    for (const k of KEYS) (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]));
  }
}
const hsts = (r: Rule[]) => r.flatMap((x) => x.headers).find((h) => h.key === "Strict-Transport-Security")?.value;

void (async () => {
  // Self-hosted production (Hostinger) sends HSTS on every path, without includeSubDomains (CRM subdomain untouched).
  const prod = await rules({ APP_DEPLOY_ENV: "production" });
  assert.equal(hsts(prod), "max-age=63072000");
  assert.equal(prod.find((r) => r.headers.some((h) => h.key === "Strict-Transport-Security"))?.source, "/:path*");
  // Staging, Vercel (edge adds its own) and local: no HSTS from the app.
  assert.equal(hsts(await rules({ APP_DEPLOY_ENV: "staging" })), undefined);
  assert.equal(hsts(await rules({ APP_DEPLOY_ENV: "production", VERCEL: "1" })), undefined);
  assert.equal(hsts(await rules({})), undefined);
  // Baseline headers are unchanged everywhere.
  for (const r of [prod, await rules({})]) {
    const keys = r.flatMap((x) => x.headers).map((h) => h.key);
    for (const k of ["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]) assert.ok(keys.includes(k), k);
  }
  console.log("security-headers-config: ok");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
