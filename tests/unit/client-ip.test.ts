import assert from "node:assert/strict";
import { clientIpFromHeaders } from "../../src/lib/security/client-ip";

// Documentation addresses only (RFC 5737). Header shapes are the ones Hostinger's proxy produced on staging
// (2026-11-30, doc 11 §7): it APPENDS the real address to X-Forwarded-For and OVERWRITES X-Real-IP.
const h = (o: Record<string, string>) => new Headers(o);
const SELF = { APP_DEPLOY_ENV: "staging" };
const PROD = { APP_DEPLOY_ENV: "production" };
const VERCEL = {};

// Self-hosted: a forged first X-Forwarded-For entry never becomes the rate-limit key.
for (const env of [SELF, PROD]) {
  assert.equal(clientIpFromHeaders(h({ "x-forwarded-for": "198.51.100.7, 203.0.113.9", "x-real-ip": "203.0.113.9" }), env), "203.0.113.9");
  // Rotating the forged value keeps the same key (the bypass this fixes).
  assert.equal(clientIpFromHeaders(h({ "x-forwarded-for": "192.0.2.1, 203.0.113.9", "x-real-ip": "203.0.113.9" }), env), "203.0.113.9");
  // No X-Real-IP: the LAST X-Forwarded-For entry (the one the proxy appended).
  assert.equal(clientIpFromHeaders(h({ "x-forwarded-for": "198.51.100.7, 203.0.113.9" }), env), "203.0.113.9");
  assert.equal(clientIpFromHeaders(h({ "x-forwarded-for": "203.0.113.9, " }), env), "203.0.113.9");
  assert.equal(clientIpFromHeaders(h({ "x-real-ip": " 203.0.113.9 " }), env), "203.0.113.9");
  assert.equal(clientIpFromHeaders(h({}), env), "unknown");
}

// Vercel / local: unchanged (Vercel's edge sets X-Forwarded-For itself).
assert.equal(clientIpFromHeaders(h({ "x-forwarded-for": "203.0.113.9, 198.51.100.7", "x-real-ip": "198.51.100.7" }), VERCEL), "203.0.113.9");
assert.equal(clientIpFromHeaders(h({ "x-real-ip": "203.0.113.9" }), VERCEL), "203.0.113.9");
assert.equal(clientIpFromHeaders(h({}), VERCEL), "unknown");

console.log("client-ip: ok");
