import assert from "node:assert/strict";
import { isCrossSiteAdminWrite } from "../../src/lib/security/admin-origin";

const URL_ = "https://www.laptopshub.pk/api/admin/notifications/settings";
const base = { pathname: "/api/admin/notifications/settings", url: URL_, host: "www.laptopshub.pk" };

// Cross-site writes to admin APIs are refused, whatever the method.
for (const method of ["POST", "PUT", "PATCH", "DELETE", "put"]) {
  assert.equal(isCrossSiteAdminWrite({ ...base, method, origin: "https://evil.example" }), true, method);
}
// A malformed Origin is treated as cross-site.
assert.equal(isCrossSiteAdminWrite({ ...base, method: "POST", origin: "not a url" }), true);
// Same site (as addressed by the proxy host) is allowed.
assert.equal(isCrossSiteAdminWrite({ ...base, method: "PUT", origin: "https://www.laptopshub.pk" }), false);
// The apex host is a different site from www unless the request was addressed to it.
assert.equal(isCrossSiteAdminWrite({ ...base, method: "PUT", origin: "https://laptopshub.pk" }), true);
// Local isolated server: url built from localhost, request addressed to 127.0.0.1.
assert.equal(
  isCrossSiteAdminWrite({ method: "POST", pathname: "/api/admin/posts", url: "http://localhost:3001/api/admin/posts", host: "127.0.0.1:3001", origin: "http://127.0.0.1:3001" }),
  false,
);
// No Origin (server-to-server, curl): left to the route's own staff check.
assert.equal(isCrossSiteAdminWrite({ ...base, method: "POST", origin: null }), false);
// Reads are never blocked here.
assert.equal(isCrossSiteAdminWrite({ ...base, method: "GET", origin: "https://evil.example" }), false);
assert.equal(isCrossSiteAdminWrite({ ...base, method: "HEAD", origin: "https://evil.example" }), false);
// Only /api/admin/*: public APIs keep their own rules (e.g. contact, checkout).
assert.equal(isCrossSiteAdminWrite({ ...base, pathname: "/api/contact", method: "POST", origin: "https://evil.example" }), false);
assert.equal(isCrossSiteAdminWrite({ ...base, pathname: "/api/administrator", method: "POST", origin: "https://evil.example" }), false);

// Option B: a self-hosted deployment pins "this site" to SITE_URL; forged Host / X-Forwarded-Host are ignored.
{
  process.env.APP_DEPLOY_ENV = "production";
  process.env.SITE_URL = "https://www.laptopshub.pk";
  const w = { method: "POST", pathname: "/api/admin/products/bulk", url: "http://127.0.0.1:3000/api/admin/products/bulk" };
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://www.laptopshub.pk", host: "127.0.0.1:3000" }), false, "own origin behind a proxy");
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://evil.example", host: "evil.example" }), true, "forged X-Forwarded-Host");
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "http://127.0.0.1:3000", host: "127.0.0.1:3000" }), true, "internal origin is not the site");
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://laptopshub.pk", host: "laptopshub.pk" }), true, "apex is not the pinned host");
  process.env.APP_DEPLOY_ENV = "staging";
  process.env.SITE_URL = "https://jovial-lightcyan-crab-43.hostingersite.com";
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://jovial-lightcyan-crab-43.hostingersite.com", host: "x" }), false, "staging own origin");
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://www.laptopshub.pk", host: "www.laptopshub.pk" }), true, "production origin on staging");
  // Misconfiguration fails closed: the marker without a usable SITE_URL never falls back to trusting the headers.
  delete process.env.SITE_URL;
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://evil.example", host: "evil.example" }), true, "marker without SITE_URL: forged host refused");
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://www.laptopshub.pk", host: "www.laptopshub.pk" }), true, "marker without SITE_URL: everything refused");
  process.env.SITE_URL = "not a url";
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://evil.example", host: "evil.example" }), true, "unparseable SITE_URL refused");
  process.env.APP_DEPLOY_ENV = "production";
  process.env.SITE_URL = "https://WWW.LaptopsHub.pk";
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://www.laptopshub.pk", host: "x" }), false, "host compare is case-insensitive");
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://www.laptopshub.pk:8443", host: "x" }), true, "other port is another origin");
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://www.laptopshub.pk.evil.example", host: "x" }), true, "suffix lookalike refused");
  delete process.env.APP_DEPLOY_ENV;
  delete process.env.SITE_URL;
  // Without the marker (Vercel, local): unchanged.
  assert.equal(isCrossSiteAdminWrite({ ...w, origin: "https://evil.example", host: "evil.example" }), false, "legacy: request host trusted");
}

console.log("admin-origin: ok");
