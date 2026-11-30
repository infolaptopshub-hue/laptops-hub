/**
 * `system_keepalive.last_source` label for the notifications cron. On Vercel it stays "vercel-notifications-cron"
 * (unchanged history); self-hosted it is "hostinger-notifications-cron". An optional `?source=` (a-z, 0-9, dash,
 * max 40) is appended so each scheduler is identifiable, e.g. "hostinger-notifications-cron:hostinger-cron".
 */
export function notificationsKeepaliveLabel(requestUrl: string, env: Record<string, string | undefined> = process.env): string {
  const base = `${env.VERCEL ? "vercel" : env.APP_DEPLOY_ENV ? "hostinger" : "local"}-notifications-cron`;
  let source = "";
  try {
    source = (new URL(requestUrl).searchParams.get("source") || "").toLowerCase();
  } catch {
    /* no source */
  }
  return /^[a-z0-9-]{1,40}$/.test(source) ? `${base}:${source}` : base;
}

/** Seconds since the previous successful touch (null when unknown). Used by the GitHub staleness alarm. */
export function keepaliveGapSeconds(previous: string | null | undefined, now: Date = new Date()): number | null {
  if (!previous) return null;
  const t = Date.parse(previous);
  return Number.isFinite(t) ? Math.max(0, Math.round((now.getTime() - t) / 1000)) : null;
}
