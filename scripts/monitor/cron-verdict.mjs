#!/usr/bin/env node
// Verdicts for the scheduled GitHub monitors (supabase-keepalive.yml, notification-retry.yml).
// A run is green only when the endpoint proves the work happened; missing configuration on Production is a failure,
// not a skip. Prints counts and outcomes only — never the response body's error text verbatim beyond 200 chars,
// never secrets.
//
//   node scripts/monitor/cron-verdict.mjs keepalive <body.json> <httpCode>
//   node scripts/monitor/cron-verdict.mjs notifications <body.json> <httpCode>
// Env: CRON_SECRET_PRESENT=1|0, MONITOR_DISABLED=true (deliberately inactive, e.g. before launch),
//      MAX_GAP_HOURS (keepalive), MINUTE_UTC (notifications; defaults to the current minute).
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const clip = (s) => String(s ?? "").slice(0, 200);

/** @returns {{ exitCode: 0|1, lines: string[] }} */
export function keepaliveVerdict({ secretPresent, disabled, httpCode, body, maxGapHours = 26 }) {
  if (disabled) return { exitCode: 0, lines: ["::notice::keepalive monitor deliberately disabled (KEEPALIVE_MONITOR_DISABLED=true)"] };
  if (!secretPresent) {
    return { exitCode: 1, lines: ["::error::CRON_SECRET repository secret is not set — the keepalive cannot run"] };
  }
  const lines = [`HTTP ${httpCode}`];
  const j = body && typeof body === "object" ? body : {};
  if (httpCode === "401") return { exitCode: 1, lines: [...lines, "::error::keepalive rejected the CRON_SECRET (401) — the repository secret does not match the production host"] };
  if (httpCode !== "200") {
    const why = j.outcome ? `${j.outcome}: ${clip(j.error)}` : clip(j.error) || "no response";
    return { exitCode: 1, lines: [...lines, `::error::keepalive failed (HTTP ${httpCode}) — ${why}`] };
  }
  if (j.ok !== true || j.outcome !== "touched" || j.verified !== true || typeof j.ping_count !== "number") {
    return { exitCode: 1, lines: [...lines, `::error::keepalive answered 200 without a verified heartbeat write (outcome=${j.outcome ?? "missing"})`] };
  }
  lines.push(
    `ok outcome=touched ping_count=${j.ping_count} previous_count=${j.previous_ping_count ?? "n/a"} previous=${j.previous_ping_at ?? "n/a"} by=${j.previous_source ?? "n/a"} gap_h=${j.gap_seconds == null ? "n/a" : (j.gap_seconds / 3600).toFixed(1)}`,
  );
  const max = Number(maxGapHours) * 3600;
  if (j.gap_seconds != null && Number.isFinite(max) && j.gap_seconds > max) {
    lines.push(
      `::error::Supabase keepalive was STALE: ${(j.gap_seconds / 3600).toFixed(1)} h since the previous touch (limit ${maxGapHours} h). The primary scheduler may have stopped; this run touched the database again.`,
    );
    return { exitCode: 1, lines };
  }
  return { exitCode: 0, lines };
}

/** @returns {{ exitCode: 0|1, lines: string[] }} */
export function notificationsVerdict({ secretPresent, disabled, httpCode, body, minuteUtc }) {
  if (disabled) return { exitCode: 0, lines: ["::notice::notification monitor deliberately disabled (NOTIFY_MONITOR_DISABLED=true) — production delivery is not being checked"] };
  if (!secretPresent) {
    return { exitCode: 1, lines: ["::error::CRON_SECRET repository secret is not set — unsent order notifications are not being retried or checked. Set the secret, or set the repository variable NOTIFY_MONITOR_DISABLED=true only if production email is deliberately off."] };
  }
  const lines = [`HTTP ${httpCode}`];
  const j = body && typeof body === "object" ? body : {};
  if (httpCode === "401") return { exitCode: 1, lines: [...lines, "::error::notification cron rejected the CRON_SECRET (401) — the repository secret does not match the production host"] };
  if (httpCode === "503" && j.error === "cron_disabled") return { exitCode: 1, lines: [...lines, "::error::CRON_SECRET is not set on the production host — notification cron is disabled there"] };
  if (httpCode === "207") {
    const parts = [];
    if (j.outboxError) parts.push(`outbox: ${clip(j.outboxError)}`);
    if (j.keepalive && j.keepalive.ok !== true) parts.push(`heartbeat: ${j.keepalive.outcome ?? "failed"}`);
    return { exitCode: 1, lines: [...lines, `::error::notification cron ran partially — ${parts.join("; ") || "unknown"}`] };
  }
  if (httpCode !== "200") return { exitCode: 1, lines: [...lines, `::error::notification endpoint returned HTTP ${httpCode}`] };
  const n = (v) => (typeof v === "number" ? v : 0);
  lines.push(`configured=${j.configured === true} processed=${n(j.processed)} accepted=${n(j.accepted)} failed=${n(j.failed)} needsAttention=${n(j.needsAttention)}`);
  if (j.configured !== true) {
    lines.push("::error::email is not configured on Production (RESEND_API_KEY / STORE_FROM_EMAIL / STORE_NOTIFY_EMAIL) — order alerts are NOT being delivered");
    return { exitCode: 1, lines };
  }
  if (n(j.failed) > 0) {
    lines.push(`::error::${n(j.failed)} notification(s) failed again (email transport or provider error) — Admin → Unsent notifications`);
    return { exitCode: 1, lines };
  }
  const minute = Number.isFinite(minuteUtc) ? minuteUtc : new Date().getUTCMinutes();
  if (n(j.needsAttention) > 0 && minute < 15) {
    lines.push(`::error::${n(j.needsAttention)} notification(s) need staff action (automatic retries stopped) — open the order, fix the cause, press Retry sending`);
    return { exitCode: 1, lines };
  }
  return { exitCode: 0, lines };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [kind, file, code] = process.argv.slice(2);
  let body = null;
  try {
    body = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    body = null;
  }
  const common = {
    secretPresent: process.env.CRON_SECRET_PRESENT === "1",
    disabled: process.env.MONITOR_DISABLED === "true",
    httpCode: String(code || "000"),
    body,
  };
  const v =
    kind === "keepalive"
      ? keepaliveVerdict({ ...common, maxGapHours: process.env.MAX_GAP_HOURS || 26 })
      : notificationsVerdict({ ...common, minuteUtc: process.env.MINUTE_UTC ? Number(process.env.MINUTE_UTC) : undefined });
  for (const l of v.lines) console.log(l);
  process.exit(v.exitCode);
}
