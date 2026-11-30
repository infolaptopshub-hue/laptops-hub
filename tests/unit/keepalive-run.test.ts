import assert from "node:assert/strict";
import { runKeepalive } from "../../src/lib/cron/keepalive-run";
import { runNotificationsCron } from "../../src/lib/cron/notifications-run";
import { keepaliveVerdict, notificationsVerdict } from "../../scripts/monitor/cron-verdict.mjs";

const NOW = new Date("2026-11-30T12:00:00Z");
const prevRow = { last_ping_at: "2026-11-30T11:30:00Z", last_source: "hostinger-cron", ping_count: 41 };
const readOk = async () => ({ error: null });

type V = { exitCode: number; lines: string[] };
const kv = (o: object) => keepaliveVerdict(o as never) as V;
const nv = (o: object) => notificationsVerdict(o as never) as V;

async function main() {
  // 1. Genuine success: the counter advanced.
  const ok = await runKeepalive(
    {
      readPrevious: async () => prevRow,
      touch: async () => ({ data: { ok: true, last_ping_at: NOW.toISOString(), ping_count: 42, source: "github" }, error: null }),
      fallbackRead: readOk,
    },
    NOW,
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.outcome, "touched");
  assert.equal(ok.verified, true);
  assert.equal(ok.ping_count, 42);
  assert.equal(ok.previous_ping_count, 41);
  assert.equal(ok.gap_seconds, 1800);

  // 2. RPC fails but the fallback read works: NOT success (the earlier false green).
  const fallback = await runKeepalive(
    { readPrevious: async () => prevRow, touch: async () => ({ data: null, error: { message: "function missing" } }), fallbackRead: readOk },
    NOW,
  );
  assert.equal(fallback.ok, false);
  assert.equal(fallback.outcome, "read_only_fallback");
  assert.equal(fallback.verified, false);
  assert.match(fallback.error ?? "", /touch_failed: function missing/);

  // 3. RPC "succeeds" but the counter did not advance (e.g. stale replica / wrong row).
  const stuck = await runKeepalive(
    {
      readPrevious: async () => prevRow,
      touch: async () => ({ data: { ok: true, last_ping_at: NOW.toISOString(), ping_count: 41 }, error: null }),
      fallbackRead: readOk,
    },
    NOW,
  );
  assert.equal(stuck.ok, false);
  assert.equal(stuck.outcome, "touch_unverified");

  // 4. Database unreachable (both fail; a thrown touch is handled).
  const down = await runKeepalive(
    {
      readPrevious: async () => null,
      touch: async () => {
        throw new Error("fetch failed");
      },
      fallbackRead: async () => ({ error: { message: "project paused" } }),
    },
    NOW,
  );
  assert.equal(down.ok, false);
  assert.equal(down.outcome, "db_unreachable");
  assert.match(down.error ?? "", /project paused.*fetch failed/);

  // 5. Missing service credentials.
  const nokey = await runKeepalive(
    {
      readPrevious: async () => {
        throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
      },
      touch: async () => ({ data: null, error: null }),
      fallbackRead: readOk,
    },
    NOW,
  );
  assert.equal(nokey.ok, false);
  assert.equal(nokey.outcome, "missing_credentials");

  // 6. First ever touch (no previous row) counts when ping_count >= 1.
  const first = await runKeepalive(
    { readPrevious: async () => null, touch: async () => ({ data: { last_ping_at: NOW.toISOString(), ping_count: 1 }, error: null }), fallbackRead: readOk },
    NOW,
  );
  assert.equal(first.outcome, "touched");

  // Notifications cron: a failed heartbeat makes the run partial (207), never a plain 200.
  const partial = await runNotificationsCron({
    touchKeepalive: async () => ({ ok: false, mode: "store_settings_read", outcome: "read_only_fallback" }),
    processOutbox: async () => ({ configured: true, processed: 0, accepted: 0, failed: 0, lost: 0 }),
    countNeedsAttention: async () => 0,
  });
  assert.equal(partial.status, 207);
  const thrown = await runNotificationsCron({
    touchKeepalive: async () => {
      throw new Error("boom");
    },
    processOutbox: async () => ({ configured: true, processed: 1, accepted: 1, failed: 0, lost: 0 }),
    countNeedsAttention: async () => 0,
  });
  assert.equal(thrown.status, 207, "a throwing heartbeat must not abort outbox processing");
  assert.equal(thrown.body.processed, 1);

  // ---- Keepalive monitor verdicts ----
  const good = { ok: true, outcome: "touched", verified: true, ping_count: 42, previous_ping_count: 41, gap_seconds: 1800 };
  assert.equal(kv({ secretPresent: true, httpCode: "200", body: good }).exitCode, 0);
  assert.equal(kv({ secretPresent: false, httpCode: "000", body: null }).exitCode, 1, "missing secret fails");
  assert.equal(kv({ secretPresent: true, httpCode: "401", body: { error: "unauthorized" } }).exitCode, 1, "wrong secret fails");
  assert.equal(kv({ secretPresent: true, httpCode: "503", body: { ...fallback } }).exitCode, 1, "fallback fails");
  // Old-style false green: 200 + ok:true but read-only mode.
  assert.equal(kv({ secretPresent: true, httpCode: "200", body: { ok: true, mode: "store_settings_read" } }).exitCode, 1);
  const stale = kv({ secretPresent: true, httpCode: "200", body: { ...good, gap_seconds: 30 * 3600 }, maxGapHours: 26 });
  assert.equal(stale.exitCode, 1, "stale heartbeat fails");
  assert.ok(stale.lines.some((l) => l.includes("STALE")));
  assert.equal(kv({ secretPresent: false, disabled: true, httpCode: "000", body: null }).exitCode, 0, "deliberately disabled");

  // ---- Notification monitor verdicts ----
  const sent = { configured: true, processed: 2, accepted: 2, failed: 0, needsAttention: 0, keepalive: { ok: true } };
  assert.equal(nv({ secretPresent: true, httpCode: "200", body: sent, minuteUtc: 5 }).exitCode, 0, "retry success");
  assert.equal(nv({ secretPresent: false, httpCode: "000", body: null }).exitCode, 1, "missing repo secret fails (was a silent skip)");
  assert.equal(nv({ secretPresent: true, httpCode: "401", body: { error: "unauthorized" } }).exitCode, 1, "invalid secret");
  assert.equal(nv({ secretPresent: true, httpCode: "503", body: { error: "cron_disabled" } }).exitCode, 1, "host secret missing");
  assert.equal(
    nv({ secretPresent: true, httpCode: "200", body: { ...sent, configured: false } }).exitCode,
    1,
    "missing Resend configuration fails (was a warning)",
  );
  assert.equal(nv({ secretPresent: true, httpCode: "200", body: { ...sent, failed: 1 } }).exitCode, 1, "transport failure");
  assert.equal(
    nv({ secretPresent: true, httpCode: "207", body: { ...sent, outboxError: "provider_down" } }).exitCode,
    1,
    "processing failure",
  );
  assert.equal(nv({ secretPresent: true, httpCode: "200", body: { ...sent, needsAttention: 1 }, minuteUtc: 5 }).exitCode, 1);
  assert.equal(nv({ secretPresent: true, httpCode: "200", body: { ...sent, needsAttention: 1 }, minuteUtc: 40 }).exitCode, 0, "hourly reminder only");
  assert.equal(nv({ secretPresent: false, disabled: true, httpCode: "000", body: null }).exitCode, 0, "staging deliberately off");

  console.log("keepalive-run: ok");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
