# 28 — Supabase keepalive and scheduled automation (2026-11-30)

Verdict: **KEEPALIVE VERIFIED — MONITORED FREE-TIER ACTIVITY PROTECTION.**
Supabase can still pause a Free project under its own policy (doc 08 §6, LB-15). The keepalive makes real
database activity on a schedule and raises an alarm when it stops; it is not a guarantee. A paid plan removes the
pause entirely (owner decision, doc 18).

## 1. Architecture (unchanged, preserved)

| Part | What it does |
|---|---|
| `public.system_keepalive` (1 row) + RPC `touch_keepalive` | each call writes `last_ping_at`, increments `ping_count`, records `last_source` |
| `GET /api/cron/keepalive` (Bearer `CRON_SECRET`) | calls the RPC; **200 only when the counter really advanced** (`outcome=touched`), otherwise 503 with `read_only_fallback`, `touch_unverified`, `db_unreachable` or `missing_credentials` (PR #117, `keepalive-run.ts`) |
| `GET /api/cron/notifications` (Bearer) | processes the outbox and also touches the heartbeat; 207 if the heartbeat or the outbox fails |
| Hostinger cron `5DuBlfHYoD` | `*/30 * * * *` → keepalive (primary) |
| Hostinger cron `YhXqQusivB` | `*/10 * * * *` → notifications (also touches the heartbeat) |
| GitHub `supabase-keepalive` | `17 1,7,13,19 * * *` → supplemental; fails (email) unless `touched` and fresh (`KEEPALIVE_MAX_GAP_HOURS=2`) |
| GitHub `notification-retry` | `*/15 * * * *` → supplemental outbox run + verdict |
| GitHub `site-health` | `41 * * * *` → public store + CRM health |

Both Hostinger jobs pin the server IP with `curl --resolve`, so they keep working during DNS changes. The Bearer
header lives in `$HOME/.lh-cron-auth` (mode 600, outside `public_html`); `%` is never used in crontab lines.
None of this depends on Vercel.

## 2. Evidence (production, read-only)

| Time (UTC) | `ping_count` | `last_source` |
|---|---|---|
| 2026-11-30 ~09:10 | 43 → 44 | GitHub keepalive (before cut-over) |
| 11:30:18 | ~88 | `hostinger-cron` |
| 14:50:01 | 106 | `hostinger-notifications-cron:hostinger` |
| 15:00:04 | 108 | `hostinger-cron` (both jobs fired at :00) |

- Hostinger cron output for both jobs: `ok` (`hostinger hosting cron-jobs output`).
- GitHub (after the secret switch to Hostinger at 13:54): `supabase-keepalive`, `notification-retry`, `site-health`
  dispatched → all success. Scheduled GitHub runs: keepalive 2026-11-29 08:43, 21:17, 2026-11-30 09:51 (GitHub
  delays schedules by hours; that is why Hostinger is primary). `site-health` had no *scheduled* run yet at the
  time of writing (GitHub starts new schedules late); re-check.
- Failure behaviour is covered by unit tests (`keepalive-run.test.ts`, 7 verdict cases + `cron-verdict.mjs` CLI
  exit codes): missing secret → 401/fail, read-only fallback → 503, unchanged counter → 503, unreachable DB → 503,
  stale heartbeat → workflow fails. Not tested by breaking production on purpose.

**Observation window:** 24 h of scheduled operation starts 2026-11-30 13:54 UTC (secret switch). Close it on
2026-12-01 ≥ 14:00 UTC: `ping_count` should have advanced by about 140 (6 per hour from notifications + 2 from
keepalive) with `last_ping_at` < 15 minutes old. Record the result here.

**Interim readings (scheduled only, no manual dispatch):**

| UTC | `ping_count` | `last_source` | Note |
|---|---|---|---|
| 14:50 → 15:00 | 106 → 108 | `hostinger-cron` | first readings |
| 16:40 | 121 | `hostinger-notifications-cron:hostinger` | during the DNS incident (doc 27 §4a): the Hostinger cron runs on the server, so it did not depend on public DNS |
| 17:10 | 125 | same | Hostinger cron output for both jobs: `{"output":"ok"}` |
| 19:20 | 142 | same | +17 in 130 min ≈ the expected 7.7/h |
| 2026-12-01 07:30 | 243 | `hostinger-cron` | +101 in 12 h 10 min = 8.3/h overnight |
| 08:10 | 248 | `hostinger-notifications-cron:hostinger` | steady |

GitHub scheduled runs (delayed but succeeding overnight): `site-health` 2026-11-30 20:30, `notification-retry` 23:44,
`supabase-keepalive` 2026-12-01 03:50 — all success.

Earlier note: GitHub scheduled runs remain heavily delayed by GitHub (last scheduled `notification-retry` 10:39 UTC,
`supabase-keepalive` 09:51 UTC; `site-health` has not yet had a scheduled run). They stay as the **secondary**
scheduler and as the alarm path; the primary is Hostinger. Outbox: 1 row, `accepted` (no stuck or duplicate rows).

**24 h window closed (2026-12-01):** `ping_count` **296** at 14:00:05 UTC, `last_source` `hostinger-cron` —
+190 since 106 at 2026-11-30 14:50 (≈ 8.2/h against the expected 8/h). Hostinger crons (`*/30` keepalive,
`*/10` notifications) output `{"output":"ok"}`. Supabase project ACTIVE_HEALTHY. GitHub scheduled runs on
2026-12-01 all success (keepalive 03:50, site-health 09:34, notification-retry 12:21; delayed by GitHub as usual).
Outbox: 1 row, `accepted` — no stuck rows, no false success. No Vercel dependency (Hostinger cron runs on the
server). **Verdict: KEEPALIVE VERIFIED — MONITORED FREE-TIER ACTIVITY PROTECTION.** This reduces but cannot
eliminate the risk of a pause: Supabase Free can still pause under its own policy (§4).

**Pre-transfer recheck (2026-12-01 15:54 UTC):**
- `ping_count` **310**, `last_ping_at` 15:50:05 UTC (under 5 minutes old), source
  `hostinger-notifications-cron:hostinger`; +14 since 14:00:05, about 7.5/h.
- Outbox: 2 rows, both `accepted` (including the genuine order's staff alert).
- Configuration preserved:
  - Hostinger crons `*/30` keepalive and `*/10` notifications;
  - GitHub `supabase-keepalive`, `notification-retry` and `site-health` still scheduled, all green;
  - staleness alarm `KEEPALIVE_MAX_GAP_HOURS`.
- The primary path runs on the Hostinger server and does not use Vercel.
- **Protection is activity-based, not a guarantee:** Supabase Free may still pause a project under its own policy;
  restore steps are in §4.

**Final pre-transfer verification (2026-12-02 01:33 UTC):**
- `ping_count` **388**, `last_ping_at` 01:30:02 UTC, source `hostinger-cron`: +78 since 15:50 (about 8.1/h),
  overnight with no customer traffic, so the schedule alone advances the heartbeat.
- Hostinger cron `5DuBlfHYoD` `*/30` and `YhXqQusivB` `*/10`: both outputs `{"output":"ok"}`.
- Cron endpoints without the secret → 401.
- GitHub `supabase-keepalive`, `notification-retry`, `site-health`: last scheduled runs all success;
  `KEEPALIVE_MAX_GAP_HOURS=2`.
- Failure verdicts (missing secret, read-only fallback, unchanged counter, unreachable DB) are covered by unit tests
  `keepalive-run` and `cron-notifications-keepalive`, which pass. Outbox: 2 rows `accepted`, no duplicates (lease +
  provider idempotency key).

**After each ownership transfer, check:**
1. The next `:00`/`:30` cron advances `ping_count` with source `hostinger-*`.
2. Both Hostinger cron outputs read `ok`.
3. Run `supabase-keepalive` and `notification-retry` in GitHub: green.
4. Confirm `CRON_SECRET` and `NOTIFY_CRON_URL` still exist in the new repository.
5. The Supabase dashboard shows the project ACTIVE_HEALTHY in the client organisation.

## 3. Free-plan footprint

About 200 small writes a day to one row, plus outbox reads. Negligible against Free limits; no artificial traffic.

## 4. If Supabase pauses anyway (owner)

1. The GitHub keepalive / notification workflows fail and email the repository owner; Supabase also emails the
   organisation owner.
2. Supabase dashboard → project `xvmmjkrkgznnakcobmww` → **Restore project**. Wait until it is healthy.
3. Run GitHub → Actions → `supabase-keepalive` → Run workflow; it must go green. Orders and data are kept.
