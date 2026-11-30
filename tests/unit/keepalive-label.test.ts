import assert from "node:assert/strict";
import { keepaliveGapSeconds, notificationsKeepaliveLabel } from "../../src/lib/cron/keepalive-label";

const U = "https://www.laptopshub.pk/api/cron/notifications";
// Vercel history unchanged when no source is given.
assert.equal(notificationsKeepaliveLabel(U, { VERCEL: "1" }), "vercel-notifications-cron");
assert.equal(notificationsKeepaliveLabel(`${U}?source=github-retry`, { VERCEL: "1" }), "vercel-notifications-cron:github-retry");
// Self-hosted is labelled as such (it was "vercel-…" before, which would be misleading on Hostinger).
assert.equal(notificationsKeepaliveLabel(`${U}?source=hostinger-cron`, { APP_DEPLOY_ENV: "production" }), "hostinger-notifications-cron:hostinger-cron");
assert.equal(notificationsKeepaliveLabel(U, { APP_DEPLOY_ENV: "production" }), "hostinger-notifications-cron");
assert.equal(notificationsKeepaliveLabel(U, {}), "local-notifications-cron");
// Unsafe or oversized source values are ignored, never stored.
for (const bad of ["<script>", "a b", "x".repeat(41), "drop;table", "%00"]) {
  assert.equal(notificationsKeepaliveLabel(`${U}?source=${encodeURIComponent(bad)}`, { APP_DEPLOY_ENV: "production" }), "hostinger-notifications-cron", bad);
}
// Gap since the previous touch.
const now = new Date("2026-11-30T12:00:00Z");
assert.equal(keepaliveGapSeconds("2026-11-30T11:30:00+00:00", now), 1800);
assert.equal(keepaliveGapSeconds("2026-11-29T21:17:32.956986+00:00", now), 52947);
assert.equal(keepaliveGapSeconds("2026-11-30T12:05:00Z", now), 0); // clock skew never negative
assert.equal(keepaliveGapSeconds(null, now), null);
assert.equal(keepaliveGapSeconds("not a date", now), null);
console.log("keepalive-label: ok");
