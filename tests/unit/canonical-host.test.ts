import assert from "node:assert/strict";
import { apexRedirectTarget, nonCanonicalProductionHost } from "../../src/lib/security/canonical-host";

const PROD = { APP_DEPLOY_ENV: "production", SITE_URL: "https://www.laptopshub.pk" };
const req = (host: string | null, forwardedHost: string | null = null, pathname = "/collections/laptops", search = "?page=2") => ({ host, forwardedHost, pathname, search });

// Self-hosted production: the apex is redirected to www with path and query kept.
assert.equal(apexRedirectTarget(req("laptopshub.pk"), PROD), "https://www.laptopshub.pk/collections/laptops?page=2");
assert.equal(apexRedirectTarget(req("LaptopsHub.pk:443"), PROD), "https://www.laptopshub.pk/collections/laptops?page=2");
// Hostinger appends to X-Forwarded-Host: the last entry is the served host.
assert.equal(apexRedirectTarget(req("127.0.0.1:3000", "evil.example, laptopshub.pk"), PROD), "https://www.laptopshub.pk/collections/laptops?page=2");
assert.equal(apexRedirectTarget(req("127.0.0.1:3000", "laptopshub.pk, www.laptopshub.pk"), PROD), null);
// The canonical host and anything else are served normally; the target is never taken from a header.
assert.equal(apexRedirectTarget(req("www.laptopshub.pk"), PROD), null);
assert.equal(apexRedirectTarget(req("evil.example"), PROD), null);
assert.equal(apexRedirectTarget(req("sub.laptopshub.pk"), PROD), null);
assert.equal(apexRedirectTarget(req("app.laptopshub.pk"), PROD), null);
assert.equal(apexRedirectTarget(req(null), PROD), null);
// Never on Vercel (its edge redirects), staging, local, or a misconfigured SITE_URL.
assert.equal(apexRedirectTarget(req("laptopshub.pk"), { ...PROD, VERCEL: "1" }), null);
assert.equal(apexRedirectTarget(req("laptopshub.pk"), { ...PROD, APP_DEPLOY_ENV: "staging" }), null);
assert.equal(apexRedirectTarget(req("laptopshub.pk"), {}), null);
assert.equal(apexRedirectTarget(req("laptopshub.pk"), { APP_DEPLOY_ENV: "production" }), null);
assert.equal(apexRedirectTarget(req("laptopshub.pk"), { APP_DEPLOY_ENV: "production", SITE_URL: "http://www.laptopshub.pk" }), null);
assert.equal(apexRedirectTarget(req("laptopshub.pk"), { APP_DEPLOY_ENV: "production", SITE_URL: "https://laptopshub.pk" }), null);
assert.equal(apexRedirectTarget(req("laptopshub.pk"), { APP_DEPLOY_ENV: "production", SITE_URL: "not a url" }), null);

// Temporary Hostinger name on a production-configured site: noindex. Canonical www (and the redirecting apex): not.
const nc = (host: string | null, forwardedHost: string | null = null, env: Record<string, string> = PROD) => nonCanonicalProductionHost({ host, forwardedHost }, env);
assert.equal(nc("lh-prod-temp.hostingersite.com"), true);
assert.equal(nc("127.0.0.1:3000", "evil.example, lh-prod-temp.hostingersite.com"), true);
assert.equal(nc("www.laptopshub.pk"), false);
assert.equal(nc("WWW.LaptopsHub.pk:443"), false);
assert.equal(nc("127.0.0.1:3000", "x, www.laptopshub.pk"), false);
assert.equal(nc("laptopshub.pk"), false);
assert.equal(nc(null), false);
assert.equal(nc("lh-prod-temp.hostingersite.com", null, { ...PROD, VERCEL: "1" }), false);
assert.equal(nc("jovial-lightcyan-crab-43.hostingersite.com", null, { APP_DEPLOY_ENV: "staging", SITE_URL: "https://jovial-lightcyan-crab-43.hostingersite.com" }), false);
assert.equal(nc("x.hostingersite.com", null, {}), false);

console.log("canonical-host: ok");
