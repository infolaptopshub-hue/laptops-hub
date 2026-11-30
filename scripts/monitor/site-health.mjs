#!/usr/bin/env node
/**
 * Read-only public health check for Laptops HUB (and the shared CRM). GET/HEAD requests only, no credentials.
 * Exit 1 on any failure, so the scheduled GitHub workflow fails and GitHub emails the repository owner.
 *
 *   node scripts/monitor/site-health.mjs [--site https://www.laptopshub.pk] [--crm https://app.laptopshub.pk]
 */
import tls from "node:tls";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const SITE = arg("site", "https://www.laptopshub.pk").replace(/\/$/, "");
const CRM = arg("crm", "https://app.laptopshub.pk").replace(/\/$/, "");
const MIN_CERT_DAYS = Number(arg("min-cert-days", "14"));
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`); };
const get = async (url, init = {}) => {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(30_000), headers: { "user-agent": "laptopshub-site-health/1" }, ...init });
    return { r, ms: Date.now() - t0, body: init.method === "HEAD" ? "" : await r.text() };
  } catch (e) { return { r: null, ms: Date.now() - t0, body: "", err: e.message }; }
};

const site = new URL(SITE);
const home = await get(`${SITE}/`);
check("home 200", home.r?.status === 200, `${home.r?.status ?? home.err} in ${home.ms} ms`);
const robotsHeader = home.r?.headers.get("x-robots-tag") || "";
const metaRobots = /<meta name="robots" content="([^"]*)"/.exec(home.body)?.[1] || "";
check("home indexable (no noindex)", !/noindex/i.test(robotsHeader + " " + metaRobots), `header="${robotsHeader}" meta="${metaRobots}"`);
check("home canonical is the site", new RegExp(`<link rel="canonical" href="${SITE}/?"`).test(home.body));
check("no coming-soon page", !/coming soon/i.test(home.body));
check("HSTS", /max-age=\d{7,}/.test(home.r?.headers.get("strict-transport-security") || ""));
const sm = await get(`${SITE}/sitemap.xml`);
const locs = (sm.body.match(/<loc>/g) || []).length;
check("sitemap", sm.r?.status === 200 && locs >= 10, `${sm.r?.status} ${locs} URLs`);
const rb = await get(`${SITE}/robots.txt`);
check("robots.txt allows the site and lists the sitemap", rb.r?.status === 200 && /Allow: \//.test(rb.body) && !/^Disallow: \/\s*$/m.test(rb.body) && rb.body.includes(`Sitemap: ${SITE}/sitemap.xml`));
if (site.hostname.startsWith("www.")) {
  const apex = await get(`https://${site.hostname.slice(4)}/`);
  const loc = apex.r?.headers.get("location") || "";
  check("apex permanently redirects to www", [301, 308].includes(apex.r?.status) && loc.startsWith(`${SITE}/`), `${apex.r?.status ?? apex.err} → ${loc}`);
}
const days = await new Promise((res) => {
  const s = tls.connect({ host: site.hostname, port: 443, servername: site.hostname, timeout: 20_000 }, () => {
    const c = s.getPeerCertificate(); s.end(); res(c?.valid_to ? (Date.parse(c.valid_to) - Date.now()) / 864e5 : -1);
  });
  s.on("error", () => res(-1)); s.on("timeout", () => { s.destroy(); res(-1); });
});
check(`certificate valid > ${MIN_CERT_DAYS} days`, days > MIN_CERT_DAYS, `${days.toFixed(0)} days left`);
const crm = await get(`${CRM}/`, { method: "HEAD" });
check("CRM answers", crm.r && crm.r.status < 500, `${crm.r?.status ?? crm.err} in ${crm.ms} ms`);

const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `site-health: ${failed} FAILED` : `site-health: all ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
