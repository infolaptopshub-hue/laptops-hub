# 08 — Cron and keepalive after leaving Vercel

## 1. Today (verified 2026-11-29, read-only)

| Scheduler | What | Schedule | Evidence |
|---|---|---|---|
| **Vercel Cron** (`vercel.json`) | `GET /api/cron/notifications`: touches keepalive first, then sends pending notifications | `0 6 * * *` (daily, Hobby limit) | in `vercel.json` |
| **GitHub Actions** `supabase-keepalive.yml` | `GET /api/cron/keepalive?source=github` | `17 1,7,13,19 * * *` | last 4 runs green; GitHub delays them (actual gaps 11–13 h) |
| **GitHub Actions** `notification-retry.yml` | `GET /api/cron/notifications` (`vars.NOTIFY_CRON_URL`) | `*/15 * * * *` | last runs green; GitHub runs them hours apart, not every 15 min |
| Hostinger cron | — | — | `hosting cron-jobs list`: **none** |

**How both endpoints authenticate:**
- They need `Authorization: Bearer $CRON_SECRET` and compare it in constant time.
- The secret is never in the URL.
- **`notifications`** also passes the write guard. Staging without the marker gets `503 preview_read_only`; without
  `CRON_SECRET` it gets `503 cron_disabled`.
- **Duplicate safety:** `claim_notifications()` claims rows atomically, and Resend calls use idempotency keys.
  - A second scheduler calling the same endpoint cannot send twice.
  - It only adds load.

## 2. After the cut-over: one primary scheduler

**Vercel Cron disappears with Vercel.** Proposed set-up:

| Role | Scheduler | Calls | Schedule |
|---|---|---|---|
| **PRIMARY** | **Hostinger cron job** (on the account, `hosting cron-jobs create`) | `https://www.laptopshub.pk/api/cron/notifications` (keepalive runs inside it first) | `*/30 * * * *` |
| Independent monitor | GitHub Actions `supabase-keepalive.yml` (unchanged URL default, `www.laptopshub.pk`) | `/api/cron/keepalive?source=github` | as today; it alerts when it fails |
| Off | `notification-retry.yml` | set `NOTIFY_CRON_URL` to empty, or disable the workflow, so Hostinger is the only notification scheduler | — |

**Why Hostinger is primary:**
- It runs on the same account as the app, on time.
- It does not depend on GitHub's best-effort schedule.

**Why keep the GitHub keepalive:** it checks from **outside** Hostinger, so it also notices when the Hostinger site is
down. A failed run emails the repository owner.

**Hostinger cron command.** The secret is kept in a file, never on the command line or in a URL:

```sh
# one-time, by the owner or in front of the owner (hPanel → File manager, or SSH):
#   ~/.lh-cron-auth  contains exactly one line:  Authorization: Bearer <CRON_SECRET>
#   chmod 600 ~/.lh-cron-auth   (outside public_html, so it is never served)
curl -fsS --max-time 100 -H @"$HOME/.lh-cron-auth" "https://www.laptopshub.pk/api/cron/notifications?source=hostinger-cron" -o /dev/null
```

- `-H @file` reads the header from the file (curl 7.55+).
- `-o /dev/null` keeps the response, which can include error text, out of cron mail.
- `--max-time 100` stays under Hostinger's 120 s request limit.

**Not done:** creating this cron job, writing the secret file and changing the workflows. All three need the
production cut-over authorisation (doc 13); none was done on 2026-11-29.

## 3. Hostinger-specific risks

- **`after()` in `/api/checkout/cod` and `/api/contact`.** `next start` is a long-running Node process, so `after()`
  callbacks run after the response, as on Vercel.
  - If Hostinger stops an idle process between requests, a pending `after()` attempt can be lost.
  - **This is safe by design:** the notification is already in `notification_outbox`, and the 30-minute primary
    cron delivers it.
  - Staff alert delay in the worst case: about 30 minutes. Acceptance check 9 below.
- **120 s request limit:** the cron processes at most 25 messages per call with a per-message timeout. Expected run:
  seconds.
- **No always-on worker:** nothing in Laptops HUB needs one.

## 4. Acceptance matrix (15 points)

**Status: NOT TESTED** (no production Hostinger site exists).

**What staging already showed:** both cron endpoints refuse without the secret and without production write
permission (doc 04).

| # | Check | Expected |
|---|---|---|
| 1 | Hostinger cron job exists, schedule `*/30 * * * *` | listed by `hosting cron-jobs list` |
| 2 | Its command has no secret in it | `cron-jobs list` output shows `-H @…/.lh-cron-auth` only |
| 3 | Secret file permissions | `600`, outside `public_html`; `https://www.laptopshub.pk/.lh-cron-auth` → 404 |
| 4 | First run succeeds | `cron-jobs output` shows no curl error; `last_source` is `hostinger-notifications-cron:hostinger-cron` (label from `src/lib/cron/keepalive-label.ts`; on Vercel it stays `vercel-notifications-cron`) and `last_ping_at` is the run time |
| 5 | Keepalive row advances on each run | `ping_count` increases |
| 6 | Wrong secret is refused | `401 unauthorized` |
| 7 | Secret in a query string is ignored | `?secret=…` without a header → `401` |
| 8 | GitHub keepalive still green after cut-over | `supabase-keepalive` run → `mode=touch_keepalive` |
| 9 | `after()` loss is recovered | a contact message's staff alert arrives within 30 min even if the immediate attempt failed (supervised, doc 09) |
| 10 | Exactly one notification scheduler | `notification-retry` disabled or `NOTIFY_CRON_URL` empty; Vercel project removed or its cron off |
| 11 | No double sends | two manual runs back-to-back → second shows `processed: 0` |
| 12 | Run time | under 10 s typical, under 100 s worst case |
| 13 | Resource use | no CPU or entry-process alarms in hPanel for the account |
| 14 | Alert on failure | GitHub failure email reaches the owner (repository notification settings) |
| 15 | Paused-project alert | keepalive 503 path sends the daily "keepalive failed" email to `STORE_NOTIFY_EMAIL` (code exists; prove once on the owner's instruction) |

**Not promised:** keepalive lowers the chance of a Supabase Free pause; it is not a guarantee. A Pro plan (doc 34 B)
removes the pause rule.

## 5. Order of change (the Vercel scheduler is retired LAST)

Verified 2026-11-30: `supabase-keepalive` and `notification-retry` (GitHub) are green on `main`, and both call
`www.laptopshub.pk` by name. After the DNS cut-over they reach Hostinger without any edit, **provided the Hostinger
production site has the same `CRON_SECRET` as the GitHub repository secret** (doc 05).

1. Before DNS: production site env includes `CRON_SECRET` (same value). Nothing else changes.
2. Cut-over (doc 13). Within 1 h: run `supabase-keepalive` once by hand (`workflow_dispatch`) → `mode=touch_keepalive`
   (check 8). This proves the Hostinger endpoint, the secret and the database together.
3. Create the Hostinger cron job (§2) and see one successful run (checks 1–7).
4. Only then turn off the duplicates: disable `notification-retry`, and delete the Vercel project's cron (or the
   project itself, after the rollback window in doc 14 closes). Until step 3 passes, Vercel's daily cron and the
   GitHub retry stay as the fallback; with DNS on Hostinger they call Hostinger anyway, and duplicate calls are safe
   (§1).
5. Leave `supabase-keepalive` on permanently as the outside monitor.

`system_keepalive`, `touch_keepalive()`, `/api/cron/keepalive`, the notification outbox and its retry logic are
unchanged by Option B (no migration, no route change; unit test `cron-notifications-keepalive`).

## 6. Keepalive evidence and the staleness alarm (2026-11-30)

**Schema** (migration `20261123120000`): `system_keepalive(id = 1, last_ping_at, last_source, ping_count)`, updated
only by `touch_keepalive(p_source)` (service role). Older notes that say `touched_at` are wrong.

**Observed on production (GitHub `supabase-keepalive` logs, read-only):**

| Scheduled run (UTC) | `last_ping_at` | `ping_count` |
|---|---|---|
| 2026-11-28 20:54 | 2026-11-28 20:54:28 | 34 |
| 2026-11-29 08:43 | 2026-11-29 08:43:47 | 38 |
| 2026-11-29 21:17 | 2026-11-29 21:17:32 | 41 |

The count rises by 3–4 between GitHub runs, so the other schedulers (Vercel cron, `notification-retry`) also touch the
database today.

**Staleness alarm (PR #117):**
- `/api/cron/keepalive` now also returns `previous_ping_at`, `previous_source` and `gap_seconds`, i.e. the touch made
  by *any* scheduler before this one.
- The GitHub workflow fails, and GitHub emails the repository owner, when `gap_seconds` exceeds
  `vars.KEEPALIVE_MAX_GAP_HOURS` (default 26 h). Once the Hostinger 30-minute cron is live, set the variable to `2`;
  a failed run then means the primary scheduler stopped. The run itself still touches the database.
- Dry-run of the workflow's check: a 55.6 h gap → exit 1 with `::error::`; a 1 h gap → exit 0. Against today's
  production (no gap field yet) it prints `n/a` and passes, so it can merge safely before the cut-over.

**GitHub schedule inactivity risk:** GitHub disables scheduled workflows in a public repository after 60 days without
repository activity, and emails a warning first. The Hostinger cron (primary) does not depend on GitHub. When GitHub
emails that warning, re-enable the workflow from the Actions tab, or push any commit.

**Not promised:** keepalive lowers the chance of a Supabase Free inactivity pause; it is not a guarantee. A paid plan
is the provider's way to remove pausing. Keepalive is not a backup (doc 06 §3).

## 7. No false greens (commit `fb75826`, 2026-11-30)

- `/api/cron/keepalive` answers **200 only for `outcome=touched`**: `touch_keepalive` wrote the row and `ping_count`
  rose past the previous value. Every other outcome is 503 with its `outcome`:
  - `read_only_fallback`, `touch_unverified`, `db_unreachable`: the alert email fires;
  - `missing_credentials`: no alert email.
- Both GitHub workflows judge the response with `scripts/monitor/cron-verdict.mjs`.
  - A missing `CRON_SECRET`, a 401, missing production email configuration, a failed send or a partial run **fails
    the run**. GitHub then emails the repository owner.
  - Deliberately inactive (staging, or email intentionally off): set the repository variable
    `NOTIFY_MONITOR_DISABLED` or `KEEPALIVE_MONITOR_DISABLED` to `true`.
- **GitHub delay, observed:** the `*/15` retry schedule ran every 6–9 h (30 runs, 20–30 Nov). GitHub is a safety net.
  The Hostinger cron job (every 30 min, §2) is the primary scheduler for both endpoints. After it is live, set
  `KEEPALIVE_MAX_GAP_HOURS=2`.
