# 24 — Hostinger production deployment and status report (2026-11-30)

> Two separate milestones (owner decision, 2026-11-30):
> - **A. Fully operational Hostinger ecommerce production**: this document.
> - **B. Client Supabase ownership transfer**: **DEFERRED BY OWNER** (doc 23 §6). Not a launch gate.

## 1. What now exists on Hostinger (client's account, Business plan)

| Item | Value |
|---|---|
| Website | `laptopshub.pk` (serves `www.laptopshub.pk` too), Node.js app type "other", entry `server.js`, created 2026-11-30 08:33 UTC. It is distinct from staging and from the CRM. |
| Deployed bundle | `main` `3b84263`, built off-server in AlmaLinux 8 (glibc 2.28, Node 22.23.5, Next 16.4.5). Zip sha256 `c643624891d37ca4f6ffc597253bb5315e87b03e0282822775d31a832edee75f`, tree sha256 `50f6d594…edfc`, 2,804 files. Path B deploy, Hostinger build `01a22ba4…`, "Deployment completed in 3.9s". |
| Secret scan | 2,805 files scanned against the real service-key and cron-secret values: 0 hits. No `.env` files. |
| Build env (public values only) | `APP_DEPLOY_ENV=production`, `SITE_URL` and `NEXT_PUBLIC_SITE_URL` = `https://www.laptopshub.pk`, the production Supabase URL and anon key, `NEXT_PUBLIC_COD_CHECKOUT_ENABLED=true`, `NEXT_TELEMETRY_DISABLED=1`. Preflight `--phase build`: **13/13 PASS**. |
| Runtime env (hPanel; one full replace from a private file) | the build values + `SUPABASE_SERVICE_ROLE_KEY` (from the Supabase CLI, same project) + `CRON_SECRET` (new, 64 hex, Hostinger-only). **`COD_CHECKOUT_ENABLED` is absent**, so the server refuses orders until cut-over. Names verified with `list-environment-variables` (9). |
| Email values | **Added 2026-11-30 13:30 UTC** from the owner's file (`owner-email.env`). The sender is on `send.laptopshub.pk` (the Resend records in DNS); the recipient is the staff address. Preflight `--phase prelive`: **16/16 PASS**. Saved as one full replace: 12 variables. |
| Private files (workstation only, never committed) | `D:\LaptopsHub-Backups\secrets\lh-prod-build.env`, `lh-prod-runtime.env`. Every later env save must start from `lh-prod-runtime.env` (full-replace rule, doc 05 §6). |
| Certificate | Hostinger already serves a **valid Let's Encrypt certificate for `laptopshub.pk` and `www.laptopshub.pk`**, until 2027-01-22. Lifetime SSL, auto-renewed; CAA allows Let's Encrypt. Checked with `openssl s_client` and strict `curl`. **LB-10 cleared before cut-over.** |

## 2. Runtime evidence (Hostinger production, reached at the server IP; live DNS untouched)

| Check | Result |
|---|---|
| Key pages: `/`, laptops collection, search, shipping, `/admin/login`, `/track-order`, sitemap, robots | all 200, 0.4–2.2 s |
| Launch mode | `index, follow`, canonical `https://www.laptopshub.pk`, no coming-soon text |
| HSTS | `max-age=63072000` |
| Apex | `https://laptopshub.pk/collections/laptops?page=2` → 308 → `https://www.laptopshub.pk/collections/laptops?page=2` |
| Sitemap | 279 URLs. **All 279 fetched on Hostinger: 279 × 200.** Fetched one at a time with a CRM guard. |
| Parity with Vercel (Playwright, desktop 1366 + Pixel 7) | 11 pages × 2 devices: same status, title, canonical, robots, header/footer link counts and section headings. Home: 21 = 21 products after a full scroll. Sampled products/collections/pages: identical title and H1. No horizontal overflow, no broken images. |
| COD order API | **403 `checkout_disabled`** (server flag absent, as intended before cut-over) |
| Admin without a session | `/admin`, orders, products, settings → 307 to `/admin/login`. Admin APIs → 401/404/405. |
| Origin pinning | cross-origin `POST /api/contact` → 403 |
| RLS via the public key | `orders`, `admin_memberships`, `notification_outbox`, `system_keepalive`, `order_addresses` → 42501. `rpc/touch_keepalive` → permission denied. |
| Cron auth | wrong secret → 401 |
| Real heartbeat | `outcome=touched` 45 → 46 (manual), 47 (notifications cron) |

## 2b. Email (2026-11-30)

| Check | Result |
|---|---|
| App reports email configured | `/api/cron/notifications` → `configured: true`, 0 failed, 0 needing attention (13:40 UTC) |
| One test email to the staff recipient | sent through Resend with the production key and sender (idempotency key `lh-hostinger-email-test-2026-11-30`). **Resend status `delivered` at 13:40:54 UTC.** Inbox receipt: the owner confirms. |
| Customers | none emailed; the customer-email mode is unchanged (database settings) |

**Operational rule found: an env save takes effect only in a NEW Node process.**
- Hostinger's LiteSpeed runner (`lsnode`) stops the process after 300 s without requests and starts it on the next
  request.
- `restart-application` returned success but did not replace the running process. It still reported
  `configured: false` until the 13:40 cold start.
- **At cut-over, live traffic keeps the old process alive.** So after setting `COD_CHECKOUT_ENABLED=true`,
  redeploy the same zip (path B, about 9 s), which always starts a fresh process. Then verify
  `/api/checkout/cod` returns 400, not 403.
- Never assume a save applied: check it.

## 3. Schedulers (keepalive no longer depends on Vercel)

| Scheduler | What | Status |
|---|---|---|
| **Hostinger cron** `5DuBlfHYoD` | `*/30`: `GET /api/cron/keepalive?source=hostinger-cron` | created 09:02 UTC |
| **Hostinger cron** `YhXqQusivB` | `*/10`: `GET /api/cron/notifications?source=hostinger` (also touches the heartbeat) | **scheduled run observed: 09:10:00 output `ok`; the database shows `previous_source = hostinger-notifications-cron:hostinger` at 09:10:03 UTC.** |
| GitHub `supabase-keepalive` | 4×/day, fails unless `outcome=touched` (doc 08 §7) | unchanged; hits `www` (Vercel until cut-over) |
| GitHub `notification-retry` | safety net (runs every 6–9 h in practice) | unchanged |
| GitHub `site-health` | hourly uptime / SEO / certificate / CRM check | unchanged |
| Vercel daily cron | `/api/cron/notifications` on the Vercel deployment | **kept until the Hostinger schedulers are proven after cut-over** (doc 08 §5) |

**Cron mechanics:**
- The jobs call their own site at the server IP: `curl --resolve www.laptopshub.pk:443:<server IP>`. They work
  before and after the DNS switch.
- They read the `Authorization` header from `$HOME/.lh-cron-auth` (mode 600, outside `public_html`), written once
  by a self-deleting bootstrap job. No cron command contains the secret.
- crontab treats `%` as a newline: never put `%` in a Hostinger cron command (the first attempt failed with 401
  for this reason; fixed).
- `curl -f` makes a non-2xx a failed run. The endpoint itself emails the keepalive-failure alert once email is
  configured. GitHub's staleness alarm catches a stopped Hostinger cron.
- **After cut-over:** set the repository variable `KEEPALIVE_MAX_GAP_HOURS=2` and the repository secret
  `CRON_SECRET` to the Hostinger value (from `lh-prod-runtime.env`; `gh secret set` reads it from a file). The
  GitHub monitors then authenticate against Hostinger.

**Duplicate workers:** every outbox row is claimed by the `claim_notifications` RPC, so a Vercel run and a Hostinger
run can overlap without sending twice (runtime-proven earlier: 16 orders → 16 alerts). Until email is configured on
Hostinger, its outbox step returns `configured:false` before claiming anything.

**Supabase Free:** the keepalive reduces the inactivity-pause risk; it cannot guarantee the project never pauses
(LB-15).

## 4. Capacity observations during this work

- **CRM latency with nothing of ours running:** p50 1.17 s, max **3.4 s** (24 samples, 09:1x UTC). Its own spikes
  above 3 s are normal.
- The sitemap pass at about 1 request/s and at 0.4 request/s each saw one CRM sample at 3.1 s: within that
  baseline. The last 69 URLs, with a baseline-calibrated guard: CRM max 1.7 s. easequran.org stayed at 0.9–1.3 s.
- **Watch item:** product pages are rendered per request (`Cache-Control: private, no-store`). Real traffic peaks
  remain unproven (LB-09). After cut-over, check hPanel Resource usage daily for the first week.
  - Abort threshold: sustained CPU above 70 %, any process or memory fault, or CRM p50 above 3 s for 15 minutes.
  - Then roll back (§6).

## 5. Exact owner approvals still needed (only these)

1. **DONE 2026-11-30: email values** (file received, configured, test delivered; inbox receipt for the owner to
   confirm). Earlier text kept for the record. **Email values:**
   - Put `RESEND_API_KEY`, `STORE_FROM_EMAIL` and `STORE_NOTIFY_EMAIL` (the same values as on Vercel, or a new
     Resend key) into `D:\LaptopsHub-Backups\secrets\owner-email.env`, one `NAME=value` per line, and say "email
     file ready".
   - Engineering then merges them into the runtime file, runs the preflight and saves the full set once. It then
     sends **one** admin "Send test" to the staff recipient and confirms Resend accepted it and the mailbox
     received it.
2. **Cut-over approval.** Engineering does it when you say "approved, cut over now":
   - In Vercel DNS, add `A @ 45.130.228.253` and `A www 45.130.228.253` (TTL 60). Nothing else changes: the CRM,
     the Resend `send.` records, the Google verification TXT and the CAA records stay.
   - Verify DNS, the certificate, HSTS, the apex 308 and the home page from outside.
   - Set `COD_CHECKOUT_ENABLED=true` (full env save; preflight `--phase live`), then **redeploy the same zip** to
     force a fresh process (§2b). Check that `/api/checkout/cod` returns 400 (validation), not 403.
   - Switch the GitHub secret and variable (§3). Run the 3 GitHub monitors once.
   - Rollback: delete the two A records; Vercel serves again within the TTL.
3. **First genuine order + walkthrough** (docs 37 and 36): you place or supervise it after cut-over. Delivery and
   cash are recorded only when they really happen.

## 6. Rollback

| Situation | Action | Time |
|---|---|---|
| Any failed check right after cut-over | delete the 2 A records in Vercel DNS; `www` falls back to Vercel's defaults | TTL (60 s) + caches |
| Bad Hostinger release | re-deploy the previous zip (path B, 9 s); a failed build never replaces the running one | minutes |
| Orders taken on Hostinger before a rollback | they live in the same database; Vercel shows them too | none |
| Never | restore an old database over newer genuine orders (doc 14) | — |

Vercel stays deployable and keeps its env for at least 14 days after cut-over.

## 7. Cut-over record (2026-11-30, owner: "Arrived, cut over now")

| Time (UTC) | Step | Result |
|---|---|---|
| 13:47 | Pre-flight: Hostinger home 200, apex 308, certificate SAN `laptopshub.pk` + `www` to 2027-01-22; CRM 200; full Vercel DNS zone exported off-repo | PASS |
| ~13:49 | Vercel DNS: `A www 45.130.228.253` (`rec_59cbe5e9c7cbe8f8e4d83608`) and `A @ 45.130.228.253` (`rec_9f11c0917a5a54c30a738c69`). No other record touched | done |
| ~13:50 | `ns1`/`ns2.vercel-dns.com`, 1.1.1.1, 8.8.8.8, 9.9.9.9 all answer Hostinger for apex and www | PASS |
| ~13:50 | Without forced resolution: `https://www` 200, apex 308 → www, `http://` 301 → https, HSTS `max-age=63072000`, `Server: LiteSpeed`, robots/canonical/`index, follow`, sitemap 279 URLs, key pages 200 | PASS |
| 13:51 | `COD_CHECKOUT_ENABLED=true` added to the runtime file; preflight `--phase live` 16/16; one full env save (13 variables) | PASS |
| 13:52 | Same bundle (`c6436248…`, commit `3b84263`) redeployed to force a fresh process: build `01a22cba…` completed | PASS |
| 13:53 | `POST /api/checkout/cod` with an empty body → **400** validation (was 403). Checkout page renders "Place COD order". `POST /api/checkout/quote` → Rs 46,550 items (Rs 2,450 campaign saving), Rs 360 delivery, Rs 50 COD, Rs 46,960 due. **No order submitted** | PASS |
| 13:54 | GitHub secret `CRON_SECRET` → Hostinger secret; variable `KEEPALIVE_MAX_GAP_HOURS=2`; `supabase-keepalive`, `notification-retry`, `site-health` dispatched | all 3 green |
| 13:58 | CRM `app.laptopshub.pk` 200 (still `45.130.228.253`, unchanged); easequran.org 200; Hostinger runtime log has no errors | PASS |

Notes:
- `/blogs` is 404 by design: there is no storefront `/blogs` route; articles live under `/guides`.
- Before a city and province are entered, the checkout summary shows the list subtotal (Rs 49,000). The server quote
  replaces it with the discounted figure once the address is complete. This is the existing behaviour and not
  related to the cut-over.
- The anonymous COD endpoint has no origin check by design (LB-05); a cross-origin empty POST also gets 400.
- The Vercel project's own daily cron would now reach Hostinger with Vercel's old secret and get 401 (expected, not yet observed; harmless).
  Retire it once the 14-day rollback window ends.

**Rollback (unchanged):** `npx vercel dns rm rec_59cbe5e9c7cbe8f8e4d83608` and `npx vercel dns rm
rec_9f11c0917a5a54c30a738c69`. The Vercel defaults (ALIAS) serve again within the TTL. Then set the GitHub
`CRON_SECRET` back to the Vercel value if the Vercel crons are to be monitored again.

## 8. Release pipeline (GitHub Actions → Hostinger, no workstation)

Workflow `.github/workflows/hostinger-release.yml` (manual: Actions → hostinger-release → Run workflow).

| Mode | What it does | Status |
|---|---|---|
| `build-only` | gate (commit on `main`, `ci` green) → AlmaLinux 8 build → bundle artifact (30 days) with `app/RELEASE.json` | **proven**: run `46458064944` built `57a5808`; that bundle was deployed and `/api/health` reports it |
| `release` | the same, then upload + archive build through the Hostinger API, then waits until `/api/health` reports the SHA and home is 200 | **needs secret `HOSTINGER_API_TOKEN`** in environment `production` (owner, doc 29 §C.4) |

**Releases on 2026-12-01** (owner approval gate on environment `production` in force; build-only, approved as
no-deploy runs, then the artifact deployed with `deploy-archive.mjs`):

| Commit | Run | Bundle sha256 (first 12) | Deployed (UTC) | `/api/health` |
|---|---|---|---|---|
| `2fd8082` (PR #127) | 46607210368 | `d4f039dc8a1e` | 08:31, 7.1 s | `2fd8082` ✓, COD endpoint 400 (enabled) |
| `4ebf81e` (PR #128) | 46609457422 | checksum verified | 08:47, 6.1 s | `4ebf81e` ✓, COD 400, key pages 200 |

Repository controls now in place: `main` protected (required check `quality`, PR required, no force-push/deletion);
environment `production` requires the owner's approval and only accepts protected branches.

Until the token exists: download the artifact from the run and deploy it with `scripts/hostinger/deploy-archive.mjs`
(§2) or hPanel → Websites → laptopshub.pk → Deployments (upload the zip, entry `server.js`). Runtime env vars on
Hostinger are not touched by a release. Rollback: §6 (any earlier artifact).
