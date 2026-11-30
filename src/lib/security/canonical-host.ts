/**
 * Self-hosted production only (Hostinger, Option B): the apex `laptopshub.pk` permanently redirects to the
 * canonical `www` host, as Vercel's edge does today. Hostinger serves every domain attached to the Node.js website
 * from the same app, so without this the apex would be a duplicate site (SEO) on which admin writes are refused by
 * the pinned origin check (doc 11 §6.4 U4).
 *
 * Returns the redirect target, or null. Only ever redirects TO `SITE_URL`'s own origin, so a forged Host or
 * X-Forwarded-Host can at most redirect the sender to the real site. Vercel, staging and local: always null.
 */
export function apexRedirectTarget(
  input: { host: string | null; forwardedHost: string | null; pathname: string; search: string },
  env: Record<string, string | undefined> = process.env,
): string | null {
  if (env.APP_DEPLOY_ENV !== "production" || env.VERCEL) return null;
  let site: URL;
  try {
    site = new URL(env.SITE_URL || "");
  } catch {
    return null;
  }
  if (site.protocol !== "https:" || !site.hostname.startsWith("www.")) return null;
  const apex = site.hostname.slice(4).toLowerCase();
  // Hostinger's proxy APPENDS to X-Forwarded-Host, so the last entry is the host it actually served.
  const served = (input.forwardedHost?.split(",").pop() || input.host || "").trim().toLowerCase().replace(/:\d+$/, "");
  if (served !== apex) return null;
  return `${site.origin}${input.pathname}${input.search}`;
}
