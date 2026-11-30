/**
 * The visitor's IP address for rate limits and the order IP hash.
 *
 * - Vercel (and local): unchanged. The first `X-Forwarded-For` entry, then `X-Real-IP`. Vercel's edge sets these
 *   itself.
 * - Self-hosted (`APP_DEPLOY_ENV` set: Hostinger, Option B): Hostinger's proxy APPENDS the real address to whatever
 *   `X-Forwarded-For` the client sent, so the first entry is attacker-chosen. It OVERWRITES `X-Real-IP` with the
 *   connecting address (both measured on the staging site, 2026-11-30; doc 11 §7). So `X-Real-IP` is used, then
 *   the LAST `X-Forwarded-For` entry, never the first.
 */
export function clientIpFromHeaders(
  headers: Pick<Headers, "get">,
  env: Record<string, string | undefined> = process.env,
): string {
  const xff = (headers.get("x-forwarded-for") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const realIp = headers.get("x-real-ip")?.trim();
  if (env.APP_DEPLOY_ENV) return realIp || xff[xff.length - 1] || "unknown";
  return xff[0] || realIp || "unknown";
}
