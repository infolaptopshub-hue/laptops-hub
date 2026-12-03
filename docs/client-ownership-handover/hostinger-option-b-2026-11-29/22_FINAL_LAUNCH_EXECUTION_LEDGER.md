# 22 — Final launch execution ledger (Option B: Laptops HUB on the client's Hostinger)

> **The single persistent record for the launch.** Update after every milestone. A new session resumes from
> **§0 Resume**, then reads §2 (blockers) and §3 (gates). Facts only; every PASS cites evidence.

## 0. Resume (last update 2026-12-03 ~20:35 UTC, Antigravity continuation)

**2026-12-03 ~20:35 UTC — Gate R0/R1/R2 recovery, hardening, 4-way restore drill & doc reconciliation on `fix/r2-hardening-and-suite-2026-12-03` (from `origin/main` `a878c29`). Read doc 31 §0 and doc 35 §1, §8.**
- **Git / CI / Live:** `origin/main` = `a878c29` (PR #137 merged; `ci` run `46896679059` PASS; `hostinger-release` build-only run `46897229153` PASS, artifact `15612376845`, 18,659,571 bytes). Production `/api/health` = `c722685` (`#137` and R2 hardening not yet deployed).
- **Hardening (Gate R2 + §4/§5):** Added `backup.lock` overlap protection (`409`), `safeMediaDest` path traversal check, mtime/size/SHA256 media verification, and `.part` cleanup in `/api/cron/backup`; added 4-way disposable-DB guard in `toSql` (`lh.allow_logical_restore = 'yes'`, empty `orders`, empty `products`, `system_keepalive.ping_count = 0`); enforced `BACKUP_DIR`/`BACKUP_PUBLIC_KEY` build-refusal and runtime public-key checks in `scripts/hostinger/preflight-env.mjs`; added `redirect: "manual"` SSRF allowlist + `MAX_BYTES` streaming cap in `scripts/media/rehost-product-media.mjs`; wired `logical-backup.test.ts` into `test:unit`; fixed ISR cache invalidation in `p1-media-rehost.spec.ts`.
- **Verification:** `tsc --noEmit` PASS; `npm run lint` PASS (0 errors); `npm run test:unit` PASS (75 files); 4-way isolated `keygen → export → decrypt → to-sql → psql` drill PASS (3 refusals exit 3; full 38-table restore exit 0). Full isolated Playwright suite (`playwright.isolated.config.ts`): **317 passed, 1 failed, 2 skipped** (1.7 h, `p1-media-rehost` 2/2, `p1-navigation-editor-g26-g49` 5/5); the 1 failure and 2 auto-skipped tests in `p2-theme-globals-publish.spec.ts` (`beforeAll` stale `.isolated/run-guard`) passed **3/3** on rerun (`seed-isolated.mjs` now clears `.isolated/run-guard`).
- **Production baseline (2026-12-03 20:35 UTC):** `xvmmjkrkgznnakcobmww` `ACTIVE_HEALTHY`, migration head `20261201160000`, `system_keepalive` **738** at `20:30:04 UTC` (`hostinger-cron`), Dec 3 GitHub monitors (`47071860885`, `47075946296`, `47116841316`) green, 2 orders (`placed`/`unpaid_cod`), 964 media rows (all Shopify CDN, 0 approved), 2 accepted / 0 failed outbox, OpenDNS/Quad9/Google/Cloudflare `45.130.228.253`, Resend SPF/MX/DKIM intact, `sitemap.xml` 279 URLs, CRM 200.
- **Next:** Owner opens/merges PR for `fix/r2-hardening-and-suite-2026-12-03` (local `gh` hit proxy TLS CA error), adds `HOSTINGER_API_TOKEN`, deploys new `main` release via `hostinger-release`, activates daily backup env/cron, resolves D-B8 media rights + off-site full backup custody + Resend/notifications, then Transfer A (Supabase) → doc 30 §A → Transfer B (GitHub) → doc 30 §B.

**2026-12-02 ~15:00 UTC — final independence phase. Read doc 31 §0 (closure register), then docs 32–35, 39, 40.**
- Media: `scripts/media/rehost-product-media.mjs`, rehearsed locally. Production dry run: 964 rows, 704 unique
  files, 71.9 MB, 0 failures, no writes. The production run waits for owner decision D-B8 (doc 32 §5).
- Backups: daily encrypted logical backup route `/api/cron/backup` + owner tool (doc 34). The key pair is in
  `D:/LaptopsHub-Backups/daily-backup-keys/` (passphrase in the `KEY-daily-backup-private-key.txt` file, outside Git).
- Release automation still blocked only on `HOSTINGER_API_TOKEN` (doc 33).

**2026-12-02 ~02:30 UTC — ENGINEERING AND LIVE-COMMERCE ACCEPTED — READY FOR CLIENT OWNERSHIP TRANSFER. Read doc 31.**
- The owner approved migration `20261201160000`. It was applied 01:25 UTC after a restore-tested backup (doc 25 §4e). Only the 2
  intended functions changed, and the genuine order is byte-identical. The RPC was proven live on a hidden product (PR #135 adds lock and statement timeouts).
- Final backup after the migration, including 964 images: restore tested and encrypted (doc 23 §2c).
- Re-verified: genuine order Rs 95,410 unchanged (doc 26); DNS converged, OpenDNS 24/24 (doc 27); keepalive 388 (doc 28).
- Official ownership is **not** declared until the transfers (doc 29 §E → doc 30). Owner list: doc 31 §2.

**2026-12-02 — final commercial acceptance pass. Read doc 31 first.**
- Release **`c722685`** (PR #133): `save_product_edit`, one transaction; the variant matrix keeps concurrent orders. Migration
  `20261201160000` awaiting owner approval (doc 25 §4d).
- Genuine COD order 2026-12-01 15:43 UTC verified read-only (doc 26 §4); fulfilment is the owner's (steps 8–9).
- DNS: OpenDNS partly converged (doc 27 §4c). Keepalive 310 (doc 28). Transfer checklist: doc 29 §E. Images: doc 18 §3.

**2026-12-01 ~14:40 UTC — commerce-acceptance pass. Read doc 31 first.**
- Release **`2ebfa78`** live: atomic product save + collection delete (PR #130), Pakistan time in admin (PR #131).
- Doc 36: 12 of 14 steps proven on production (doc 25 §4b–4c). Steps 8–9 wait for the genuine order.
- Keepalive 24 h window closed: 296 at 14:00 UTC, ≈ 8.2/h (doc 28). DNS readings and OpenDNS: doc 27 §4c.
- Checkout quote verified without submitting (Rs 360 + Rs 50). Level B until the owner places the genuine order.

**2026-12-01 — acceptance closure pass. Read doc 31 first.**
- Release **`4ebf81e`** live (PR #127 and #128: three merchant-admin defects found in the production walkthrough and
  fixed; isolated owner-acceptance spec 9/9).
- Doc 36 steps 1, 3–7 and 14 proven on production with reversible test data (doc 25 §4b). Test data cleaned up.
- `main` protected; environment `production` requires the owner's approval.
- DNS: all registry servers on athena/apollo; OpenDNS still returns SERVFAIL (owner cache refresh, doc 27 §4c).
- Keepalive 248 at 08:10 UTC. The 24 h window closes at 14:00 UTC (doc 28).
- Still level **B**: the genuine order, the off-site backup and the owner-only walkthrough steps remain (doc 31 §2).


**2026-11-30 evening — final certification pass. Read doc 31 first** (verdicts + the single owner action list).
- Release `57a5808` live (checkout list/savings display, COD abuse limit, `/api/health`, `hostinger-release` workflow).
- Nameservers moved to Hostinger: wrong pair (aurora/nebula) caused a partial outage 16:11–19:10 UTC; corrected to
  **athena/apollo** (Hostinger support) at 16:47, registry published 19:10. Doc 27 §4a–4b.
- Fresh encrypted backup, restore-tested, 964/964 product images: doc 23 §2b. QA: doc 25. Genuine order prepared: doc 26.
- Checkout delivery note replaced in Admin (owner-authorised). Keepalive 106 → 142 from Hostinger: doc 28.
- Level **B — OPERATIONAL, OWNER ACCEPTANCE PENDING**; transfers not performed (docs 29/30).

**Two milestones (owner decision 2026-11-30):**
- **A. Hostinger ecommerce production: LIVE.** DNS cut over 2026-11-30 13:49 UTC on the owner's "cut over now"
  (doc 24 §7). Hostinger now serves `www.laptopshub.pk` and the apex. Vercel stays deployable as rollback for 14 days.
- **B. Supabase organisation transfer: DEFERRED BY OWNER** (doc 23 §6). Not a launch gate.

**Verdict now: B — LIVE AND OPERATIONAL; FINAL MERCHANT SIGN-OFF PENDING.**
Remaining owner items, and only these:
1. The first genuine order (doc 37), placed or supervised by the owner. Delivery and cash are recorded only when
   they really happen.
2. The 14-step merchant walkthrough (doc 36), including the owner's own admin sign-in on Hostinger.

No engineering defect is open.

**Done 2026-11-30 (cut-over, doc 24 §7):**
- Vercel DNS: 2 A records added (`@` and `www` → Hostinger). Nothing else changed. Authoritative and public
  resolvers (1.1.1.1, 8.8.8.8, 9.9.9.9) answer Hostinger.
- Live checks without forced resolution: home 200, apex 308 → www, http → https 301, HSTS, certificate for both
  names to 2027-01-22, robots/canonical/`index, follow`, sitemap 279 URLs.
- COD on: `COD_CHECKOUT_ENABLED=true` (preflight `live` 16/16, full env save, same zip redeployed). `/api/checkout/cod`
  now answers 400 (validation), not 403. Checkout page shows "Place COD order". Server quote correct (list Rs 49,000
  → Rs 46,550 after the 5 % campaign + Rs 360 delivery + Rs 50 COD = Rs 46,960). No order was submitted.
- GitHub: `CRON_SECRET` replaced with the Hostinger secret; `KEEPALIVE_MAX_GAP_HOURS=2`. `supabase-keepalive`,
  `notification-retry` and `site-health` dispatched: all 3 green against Hostinger.
- CRM `app.laptopshub.pk` 200 and easequran.org 200, both unaffected. No runtime errors in the Hostinger log.

**Exact next action (engineering):** after 14 days with no rollback, retire the Vercel daily cron and plan the
Vercel teardown (DNS zone move is a separate, planned change: §5). Watch the 3 GitHub monitors.

**Exact next action (owner):** doc 37 (first genuine order), then doc 36 (walkthrough), then sign off.

**Rollback (historical 2026-11-30 Vercel-DNS procedure — superseded 2026-12-03 by Hostinger-authoritative DNS):** do NOT run `npx vercel dns rm`; update `@` A and `www` CNAME in Hostinger hPanel DNS per doc 14 §3 and doc 35 §6.

### Status report

**A. Hostinger production and ecommerce readiness**

| Area | Status | Evidence |
|---|---|---|
| Production deployment | **PASS (LIVE)** | doc 24 §1, §7; bundle `3b84263`, build `01a22cba…` (COD-on redeploy) |
| Public storefront | **PASS (LIVE)** | public DNS → Hostinger; 279 sitemap URLs; earlier Playwright parity desktop + mobile |
| Full admin | **PARTIAL** | guards PASS on Hostinger; full admin suites PASS isolated (§3 gate 7); the owner's own sign-in (doc 36) |
| COD checkout | **PASS (open)** | all gates open; API 400 on invalid input; checkout renders; server quote correct; no test order created |
| Real order processing | NOT TESTED in production | first genuine order (doc 37) |
| Resend notifications | **PASS** | test email delivered 13:40:54 UTC; owner confirmed receipt |
| Scheduled keepalive | **PASS** | Hostinger cron `*/30`; GitHub keepalive green after secret switch |
| DNS and SSL | **PASS (LIVE)** | doc 24 §7 |
| Performance | PARTIAL | live pages 1–2 s; peak traffic unproven (LB-09) |
| Security | PASS | HSTS, apex 308, origin pinning, RLS, admin guards, cron auth, secret scan |
| Backups | PASS | doc 23 §2; owner confirmed the off-site copy |
| Recovery | PASS (documented) | doc 24 §6–7 |
| Customer acceptance | NOT TESTED | first genuine order |
| Merchant acceptance | NOT TESTED | doc 36 walkthrough with the owner |

**B. Deferred client ownership tasks**

| Item | Status |
|---|---|
| Supabase organisation transfer | **DEFERRED BY OWNER**. Later: refresh the backup if data changed, owner transfers, engineering runs doc 23 §4 |
| Other account ownership (GitHub, Vercel/DNS, Resend, registrar) | owner decisions, §5 |
| Final merchant sign-off | needs the owner's participation |

## 1. Phases

### Phase A — Engineering (status: COMPLETE, pending owner merge approval)

| Commit | Change | Evidence |
|---|---|---|
| `a0ea1ae` | Proxy-aware visitor IP (`src/lib/security/client-ip.ts`): `X-Real-IP`, then the LAST `X-Forwarded-For` entry when `APP_DEPLOY_ENV` is set; COD `ip_hash` uses it. HSTS when `APP_DEPLOY_ENV=production` (not on Vercel). | unit `client-ip` (fails on the old code), `security-headers-config`; Hostinger header probe (doc 11 §7) |
| `cf4dcb4` | Apex → www 308 in middleware (`canonical-host.ts`) | unit `canonical-host`; **runtime: 308 with path + query on `/`, `/collections/laptops?page=2`, `/sitemap.xml`, and with Hostinger's appended `X-Forwarded-Host`** (bundle `8b53acc`, §A.1) |
| `e35264e` | `Secure` auth cookies on HTTPS deployments (`src/lib/supabase/cookie-options.ts`; server + browser + auth confirm route). `scripts/hostinger/preflight-env.mjs` (launch-contract check). | unit `auth-cookie-options`, `hostinger-preflight` (20 negative cases). CI failed on this head (a test type directive); fixed in `8b53acc`. |
| `8b53acc` | Keepalive staleness alarm (`previous_ping_at`, `gap_seconds`; workflow fails above `KEEPALIVE_MAX_GAP_HOURS`). Host-aware keepalive label for the notifications cron. | unit `keepalive-label`; workflow check dry-run: stale 55.6 h → exit 1, fresh → exit 0; runtime §A.1 |
| `93020fb` | `X-Robots-Tag: noindex, nofollow` on any non-canonical host in self-hosted production (the temporary `*.hostingersite.com` name never becomes a duplicate indexed site) | unit `canonical-host`; runtime §A.2 |
| `3a61278` | Hourly `site-health` workflow + `scripts/monitor/site-health.mjs` | live production 10/10 PASS; staging 4 FAIL → exit 1 (alarm proven) |

Checks on every commit: `tsc` 0 errors, `eslint` 0, `npm run test:unit` all pass (71 unit test files since `fb75826`).

**What PR #117 changes on Vercel:** the build (`next build`, Turbopack) is unchanged, `NEXT_OUTPUT=standalone` is
opt-in, and every self-hosted rule needs `APP_DEPLOY_ENV`, which Vercel never sets. Vercel-visible changes are
limited to:
- `Secure` on auth cookies (HTTPS anyway);
- the keepalive response gains three fields;
- the notifications cron's keepalive label adds `:source` when one is passed.

#### A.3 Review findings A and B — commit `fb75826` (2026-11-30)

| Finding | Fix | Evidence |
|---|---|---|
| **A — false-green keepalive.** If `touch_keepalive` failed but a fallback read worked, the endpoint returned 200 `ok:true`. | `src/lib/cron/keepalive-run.ts`: 200 only for `outcome=touched` (heartbeat written and `ping_count` advanced past the previous value). Every other outcome is 503: `read_only_fallback`, `touch_unverified`, `db_unreachable`, `missing_credentials`. The failure alert email still fires. The notifications cron returns 207 when its heartbeat fails. | **Unit:** `keepalive-run` (success, RPC failure + read OK, counter not advanced, unreachable, missing key, first touch). **Real route on the local DB:** wrong secret 401; correct secret 200 `touched` 9→10; missing key 503 `missing_credentials`; no `CRON_SECRET` 503. With EXECUTE revoked on the RPC (local only, restored after): **503 `read_only_fallback`**, the old false green. **Bundle `fb75826` in EL8, database unreachable:** keepalive 503 `db_unreachable`, notifications 207. |
| **B — false-green notification retry.** A missing `CRON_SECRET` exited 0; missing email configuration was a warning. | Verdicts moved to `scripts/monitor/cron-verdict.mjs` (unit tested). Both workflows call it. A failed run makes GitHub email the alert. It fails on: missing repo secret, 401, host `cron_disabled` 503, `configured:false` (no Resend/sender/recipient), a failed send, a 207 partial run (outbox error or heartbeat failure), and needs-attention items (hourly). Keepalive fails unless `outcome=touched`/`verified`, or when stale. A deliberate off is explicit only: repository variables `NOTIFY_MONITOR_DISABLED` / `KEEPALIVE_MONITOR_DISABLED` = `true`. | Unit (10 notification + 7 keepalive verdict cases). CLI exit codes checked: missing secret → 1, unconfigured email → 1, old false-green body → 1, disabled → 0. |

**Unchanged:**
- token protection;
- duplicate prevention (outbox idempotency keys; earlier runtime proof: 16 orders → 16 alerts, retry delivered
  exactly once, §A.1).

**On Vercel:** the keepalive response shape changes, and the workflows on `main` expect the new shape. A scheduled
run that starts in the 1–2 minutes before the Vercel deploy finishes can fail once (one alert email). The next run
recovers.

**Observed:** GitHub runs the `*/15` retry schedule only every 6–9 h (last 30 runs, 20–30 Nov). It is a safety net,
not the primary retry. The primary retry is the Hostinger cron (doc 08), plus `after()` on each order.

#### A.1 Runtime proof — bundle `8b53acc` (2026-11-30)

**Build:** off-server, `scripts/hostinger/build-in-el8.sh` in AlmaLinux 8 / glibc 2.28 / Node 22.23.5, 376 s.
- Output: 2,804 files; zip sha256 `d16917d24c1ffd4a9c23674de25427b4e9b9666a518d8fc6cab85cc62acc285d`.
- Build env: `APP_DEPLOY_ENV=production`, `SITE_URL=https://www.laptopshub.pk`, `NEXT_PUBLIC_COD_CHECKOUT_ENABLED=true`,
  `SITE_PRELAUNCH` unset. The Supabase URL and anon key were those of the **local** stack.

**Run:** in a fresh AlmaLinux 8 container exactly as Hostinger runs it (`npm install` → "up to date"; `node server.js`),
against the local Supabase and a stand-in mail API. No production system was involved.

| Check | Result |
|---|---|
| Secret scan of the zip | 0 `.env` files, 0 server-secret values, 0 `service_role` tokens. One `sb_secret_` pattern match is library code (a prefix check). The browser COD flag is inlined. |
| Launch mode | `index, follow`; no noindex header; canonical and `og:url` = `https://www.laptopshub.pk`; JSON-LD present; no coming-soon. Admin login page: `noindex, nofollow`. |
| `robots.txt` | `Allow: /`, private paths disallowed, `Sitemap: https://www.laptopshub.pk/sitemap.xml` |
| `sitemap.xml` | 200 `application/xml`, `https://www.laptopshub.pk/…` URLs |
| HSTS | `max-age=63072000` |
| Apex | 308 → `https://www.laptopshub.pk/<path>?<query>` |
| Origin pinning | forged Origin on contact → 403; admin write with forged `X-Forwarded-Host` → 403 |
| Pre-live env (no `COD_CHECKOUT_ENABLED`) | `POST /api/checkout/cod` → **403 `checkout_disabled`** |
| Live env (`COD_CHECKOUT_ENABLED=true`, restart) | `POST {}` → 400 (gate open). Isolated COD integrity suite through the bundle's HTTP API: **31/32**. Covered: forged prices ignored (with and without a storewide 5% campaign), double submits make one order, no oversell, limits, drafts, zones, anonymous RPC/table access denied, shipping quotes for served and unserved addresses, confirmation by token, policy withdrawal stops orders. The 1 "fail" is the contact test's `127.0.0.1` origin being refused by the pinned origin, which is correct; contact from `https://www.laptopshub.pk` → 200 and stored. |
| Order alerts (`after()`) | 16 HTTP orders → 16 staff alerts delivered immediately, one each, 0 duplicates |
| Alert recovery | mail API failing → immediate attempt `failed`, retry scheduled. Provider back → one cron run `accepted` (attempt 2); next run `processed: 0`; exactly 1 email |
| Cron auth | wrong bearer → 401; secret only in the query string → 401 |
| Keepalive | `touch_keepalive` OK; returns `previous_source=hostinger-notifications-cron:hostinger-cron`, `gap_seconds`; row `last_source`/`ping_count` advance |
| Staff sign-in (Secure-cookie code) | isolated `admin-mobile-shell` spec **2/2** (sign-in, settings/products/orders, drawer) |

#### A.2 Runtime proof — bundle `93020fb`

**Build:** same procedure as A.1. Output: 2,804 files; zip sha256
`b3fe5e100e9a835835f53cb7e2e7fcae3e4a06c7f5b629ca507825342fb96a9a`.

| Host | `/`, `/products` (404), `/admin/login`, `/sitemap.xml` |
|---|---|
| `www.laptopshub.pk` | no `X-Robots-Tag` (indexable) |
| a temporary `*.hostingersite.com` name | `X-Robots-Tag: noindex, nofollow` on every path, also with Hostinger's appended `X-Forwarded-Host` |
| `laptopshub.pk` | 308 → `https://www.laptopshub.pk/x?y=1` (unchanged) |

### Phase B — Infrastructure (status: BLOCKED on the owner)

| Item | Status | Evidence / next |
|---|---|---|
| hPanel Resource Usage (CPU, RAM, entry processes, NPROC, I/O, IOPS, faults, inodes, restarts) | **PASS for shown metrics** | read in the owner's signed-in hPanel 2026-11-30: 7-day peaks CPU 5 %, memory 169 of 3,072 MB, 21 of 120 processes, IOPS 19 of 512. Faults and entry processes are not shown by this UI. Doc 20 §5. |
| 29 Nov slowdown cause | **NOT this account's limits** | account near idle 21:33–22:11 PKT (CPU ≤ 1 %, ≤ 25 MB). Server-wide/neighbour event likely, unproven (doc 19 §8). |
| Gentle guarded load (staging) | PASS (smoke only) | 2 visitors × 4 min, 207/207 200, p90 416 ms; CRM/easequran max 901 ms, no abort |
| CRM and easequran.org health | PASS (external probe) | 200 in about 1.1 s after every staging action today |
| Deploy method (path B, no server build) | PASS | 9 s pipeline; doc 04 §6 |
| Runtime env change mechanism | **PASS (proven on staging)** | full-replace API; runtime change live in 1–2 s without a rebuild; staging restored exactly (doc 05 §6) |
| Bad-build recovery | PASS (documented and observed) | failed builds never replace the running version; re-deploy the previous zip in 9 s (doc 14 §4) |

**Capacity verdict: HEADROOM CONFIRMED AT STAGING LOAD — COMMERCIAL PEAK UNPROVEN.** Measured peaks are far below
every limit; this is not proof of peak commercial capacity.

### Phase C — Commerce launch preparation (status: READY except owner items)

**Checkout gates** (the evaluator in `src/lib/commerce/checkout-readiness*.ts`):

| # | Gate | Production today (Vercel) | Hostinger production plan |
|---|---|---|---|
| 1 | `NEXT_PUBLIC_COD_CHECKOUT_ENABLED` | set (name verified; value not read) | `true` in the build env (preflight enforces) |
| 2 | `COD_CHECKOUT_ENABLED` | set | absent on the temporary domain, `true` at cut-over (doc 21 §3b) |
| 3 | `store_settings.cod_checkout.enabled` | **`true`** (fresh dump 2026-11-30) | unchanged: same database |
| 4 | Active shipping zones | **1 active**: "All Over PK", 7 provinces, delivery Rs 360 + COD fee Rs 50 (fresh dump) | unchanged; the migration changes no fee |
| 5 | Mandatory policies published | **PASS, re-verified 2026-11-30**: `/pages/shipping`, `returns`, `warranty`, `privacy`, `terms` all 200, indexable, no pending text | unchanged |
| 6 | Purchasable catalog | 234 products / 235 variants (fresh dump; 228 purchasable at the last independent check) | unchanged |
| 7 | Notification transport | `RESEND_API_KEY`, `STORE_FROM_EMAIL`, `STORE_NOTIFY_EMAIL` set | same values (owner enters) |
| 8 | Active owner/admin | **2 active** (owner + admin; fresh dump) | unchanged |

- Gates 3, 4, 6 and 8 were **not re-read this session**. Engineering has no production SQL access without the
  owner's credentials, and does not use the CLI's stored token for ad-hoc SQL.
- The admin **Checkout readiness** card shows all eight on production. The owner re-checks it at §4 item 7.
- Shipping fees, COD charges and policies are the owner's approved settings; nothing was changed.

**Production env contract:** doc 05 §6 lists the 10 Vercel variables plus 3 additions. It is enforced by
`preflight-env.mjs --phase build|prelive|live`.

### Phase D — Owner handoff: §4 (issued 2026-11-30)

### Phase E — Execute migration: NOT STARTED (needs §4)

Order: verify the transfer (doc 07) → production env + bundle (doc 21 §1) → temporary-domain checks → TLS plan
(doc 13 §2.6) → DNS (owner approval) → COD activation (doc 21 §3b) → schedulers (doc 08 §5) → monitoring (§F).

### Phase F — Business acceptance: NOT STARTED

Walkthrough doc 36 (14 steps, owner) and the first genuine order, doc 37. No order, payment or delivery is ever
fabricated.

### Phase G — Stabilisation: NOT STARTED

Real scheduled runs over several days: the GitHub keepalive log prints `last_ping_at`/`ping_count`, plus
`site-health` hourly and hPanel graphs.
Vercel stays deployable for 14 days (doc 14).

## 2. Launch blocker register

| ID | Sev | Feature | Finding / reproduction | Root cause | Resolution | Evidence | Owner | Status |
|---|---|---|---|---|---|---|---|---|
| LB-01 | P0 | Rate limits, order IP hash | Fake `X-Forwarded-For` rotates the key on Hostinger | the proxy appends to XFF; the app trusted the first entry | `client-ip.ts` | unit + header probe | eng | **PASS** (fixed) |
| LB-02 | P1 | HTTPS | No HSTS on Hostinger | Vercel's edge added it | `next.config.mjs` | unit + runtime | eng | **PASS** |
| LB-03 | P1 | SEO / admin on apex | Apex served the site instead of redirecting | Vercel's edge did the redirect | middleware 308 | unit + runtime | eng | **PASS** |
| LB-04 | P1 | SEO | Production-configured temporary domain indexable | launch mode applied on every host | noindex on non-canonical hosts | unit + runtime §A.2 | eng | **PASS** |
| LB-05 | P0 | Data safety | Temporary domain could take real orders | COD has no origin check (anonymous endpoint) | server flag off until cut-over; preflight `prelive` enforces | runtime 403 | eng | **PASS** |
| LB-06 | P2 | Auth cookies | No `Secure` flag | library default | `cookie-options.ts` | unit + sign-in spec | eng | **PASS** |
| LB-07 | P1 | Keepalive | A stopped primary scheduler goes unnoticed | the endpoint reported only its own touch | staleness alarm | unit + dry-run | eng | **PASS** (live after merge) |
| LB-08 | P1 | Monitoring | No uptime alerting | none existed | `site-health` workflow | live run 10/10, alarm proven | eng | **PASS** (runs after merge) |
| LB-09 | P1 | Capacity | Headroom confirmed at staging load; faults/EP not visible; commercial peak unproven; 29 Nov slowdown external to this account | hPanel read 2026-11-30 | watch hPanel the first launch week; ask Hostinger support about 29 Nov if wanted | doc 20 §5 | owner + engineering | **PARTIAL** (downgraded from P0) |
| LB-10 | P0 | TLS at cut-over | Browsers hold HSTS for www; a missing certificate is a hard error | HTTP-01 issuance after DNS | Hostinger already serves a valid certificate for both names (doc 24 §1) | openssl + strict curl | eng | **PASS** |
| LB-11 | P1 | Env changes | Hostinger env save is a full replace (a partial save deletes secrets) | provider API | one complete owner file + preflight before every save | doc 05 §6 | owner | **MITIGATED** (procedure) |
| LB-12 | P2 | HttpOnly | Auth cookies readable by page JS | the browser sign-in client needs them | accepted; SameSite=Lax + origin check; no third-party admin scripts | doc 11 U6 | — | **ACCEPTED** |
| LB-13 | P3 | Docs | `touched_at` in docs; Vercel `SITE_URL` "probably unset" | stale notes | corrected (doc 08 §6, doc 21, doc 05) | — | eng | **PASS** |
| LB-14 | P2 | GitHub schedules | Disabled after 60 days without repository activity | GitHub policy | Hostinger cron is primary; re-enable on GitHub's warning email | doc 08 §6 | owner | **ACCEPTED** (documented) |
| LB-16 | P1 | Monitoring | Keepalive / notification monitors could report green while broken | fallback read counted as success; missing secret/email = skip | `keepalive-run.ts`, `cron-verdict.mjs` | unit + real route + bundle (§A.3); live on `main`: keepalive `touched` 43 → 44 | eng | **PASS** |
| LB-17 | P2 | Catalogue media | All 964 product images on `cdn.shopify.com` | imported from Shopify | backed up (doc 23); migrate to `cms-media` = owner decision D-B8 | — | owner | **OPEN** (not launch-blocking while Shopify files exist) |
| LB-15 | P0 | Supabase Free | Inactivity pause still possible despite keepalive | provider policy | best-effort keepalive + alarm; a paid plan removes it (owner decision) | doc 08 §6 | owner | **DISCLOSED** |

No unresolved P0 defect exists in the code. The open P0 items (LB-10, LB-15) are infrastructure or provider
decisions.

## 3. Final launch acceptance matrix (40 gates)

| # | Gate | Status | Evidence |
|---|---|---|---|
| 1 | PR #117 reviewed, merged | **PASS** | findings A+B fixed (§A.3); merged `232e2fa` on the owner's approval; `main` CI + Vercel production deploy success |
| 2 | Production build green | PASS (Vercel `main` + PR preview on `fb75826`; Hostinger EL8 bundle of `fb75826`, sha `b3c4f5f1…`) / production-env bundle NOT BUILT (needs §4.6 public values only) | CI; §A.3 |
| 3 | Hostinger capacity acceptable | **PARTIAL** | headroom confirmed, peak unproven (LB-09, doc 20 §5) |
| 4 | Real Hostinger production app deployed | **PASS (LIVE)** | doc 24 §1–2, §7 |
| 5 | Public launch mode correct | PARTIAL | bundle runtime PASS (§A.1); production domain NOT TESTED |
| 6 | Full storefront works | PARTIAL | 305/305 isolated (earlier), staging browser checks, bundle §A.1; production NOT TESTED |
| 7 | Full merchant admin works | PARTIAL | isolated suites + walkthrough doc 36 prepared; production on Hostinger NOT TESTED |
| 8 | Same Supabase project under client ownership | **DEFERRED BY OWNER** (milestone B; not a launch gate) | doc 23 §6 |
| 9 | Production data intact | NOT TESTED | after transfer (doc 07) |
| 10 | Auth and permissions intact | PARTIAL | role matrices (isolated); production after transfer |
| 11 | Storage and product media | PARTIAL | staging images OK (doc 04); bucket copy on transfer day |
| 12 | COD browser checkout enabled | PASS (Vercel today); Hostinger: in the bundle (§A.1) | — |
| 13 | COD server API enabled | PASS (Vercel today); Hostinger: procedure proven | doc 21 §3b |
| 14 | DB COD setting enabled | **PASS** | fresh dump 2026-11-30 (§C) |
| 15 | Shipping quotes accurate | PASS (isolated, served/unserved); production NOT RE-TESTED | §A.1 |
| 16 | Mandatory policies published | **PASS** | 5 pages, 2026-11-30 |
| 17 | Catalog purchasable | PASS | 235 variants in the fresh dump; 228 purchasable at the last evaluator run |
| 18 | Notification email works | **PASS** (Hostinger runtime configured; test email delivered per Resend) | doc 24 §2b |
| 19 | Automatic notification retry | PASS (isolated, §A.1); GitHub retry green on Vercel | — |
| 20 | Automatic Supabase keepalive | **PASS on Hostinger cron** (scheduled run 09:10 UTC wrote the heartbeat) + GitHub | doc 24 §3 |
| 21 | GitHub backup keepalive | PASS | scheduled runs green |
| 22 | Failure alerts work | PARTIAL | false greens removed (§A.3); exit codes proven; a real GitHub failure email not yet observed |
| 23 | Database backup verified | **PASS** (off-site copy: owner confirmed stored and verified, 2026-11-30) | fresh production dump restore-tested, 36/36 tables equal (doc 23 §2); owner moves the encrypted file (§4.5a) |
| 24 | Storage backup verified | **PASS** | `cms-media` 1/1 object size-verified; 964/964 Shopify-hosted product images with sha256 (doc 23 §2) |
| 25 | DNS moved correctly | **PASS** | doc 24 §7 (2026-11-30 13:49 UTC) |
| 26 | SSL valid | **PASS (pre-issued)**: Hostinger serves a valid Let's Encrypt certificate for both names until 2027-01-22 | doc 24 §1 |
| 27 | Apex → www | PASS (Vercel today; Hostinger bundle runtime) | §A.1 |
| 28 | Public SEO indexing correct | PASS (Vercel today; bundle runtime) | site-health; §A.1 |
| 29 | Production sitemap correct | PASS (Vercel today: 279 URLs) | site-health |
| 30 | No staging content exposed | PASS (bundle runtime) / re-check on production | staging noindex; temporary production name noindex (§A.2) |
| 31 | CRM unaffected | PASS so far (external probes) | hPanel not seen |
| 32 | easequran.org unaffected | PASS so far (external probes) | — |
| 33 | Security regression tests pass | PASS | 70 unit test files; isolated COD 31/32 (the 1 is expected) |
| 34 | Responsive/browser tests pass | **PASS** | Full isolated suite on `main` `3b84263` (2026-11-30, webpack build, local DB): 300/305 on the first pass, 1.2 h on a loaded machine. Media rights, inventory desk, staff invitations and COD ledger passed on rerun (load flakiness). Owner acceptance steps 23–27: test fixed (own 180 s budget; badge check scoped to the product's own badge, since the Featured preset adds badges to other cards), then 9/9 on a fresh DB. Hostinger production: Playwright parity desktop + mobile (doc 24 §2). |
| 35 | No new major performance regression | NOT TESTED | needs the production domain + hPanel |
| 36 | Rollback proven | PARTIAL | documented; staging env revert proven; DNS rollback untested by design |
| 37 | Client owner can administer the store | NOT TESTED (on Hostinger) | doc 36 walkthrough |
| 38 | Genuine merchant-approved COD order | NOT TESTED | doc 37 |
| 39 | Client operating instructions | PASS (docs 36, 37, 16, 21, this ledger) | — |
| 40 | Provider limitations disclosed | PASS | doc 18; LB-14, LB-15 |

**Technical readiness** and **commercial acceptance** are separate: gates 37 and 38 need the owner even after every
technical gate passes.

## 4. Consolidated owner action package (one list; nothing here is repeated later)

1. **hPanel capacity (LB-09): DONE 2026-11-30** (read in your signed-in Chrome; doc 20 §5). One question: a fourth
   website, `spry-firebrick-sparrow-48…`, appeared on the plan on 2026-11-29. Engineering did not create it. Please
   confirm what it is.
2. **Host decision (D-B3, doc 18).** Hostinger shared only if item 1 shows headroom. Otherwise Vercel stays (no
   purchase needed) or a VPS is bought (your purchase).
3. **DONE 2026-11-30: PR #117 merged (`232e2fa`).** Earlier text kept for the record. **Merge approval for PR #117.** Repository rules don't require it (`main` is unprotected), but earlier
   instructions do.

   Engineering then merges and checks `main` CI, the Vercel deploy and the read-only production smoke test.

   PR #117 adds the new `site-health` workflow (hourly) and the keepalive staleness alarm to `main`.
4. **Supabase target organisation.** Confirm the client's organisation exists, you are Owner of both, and its plan
   (Free keeps the pause rule; paid removes it: your decision). The dashboard's transfer page lists any blockers, for
   example connected integrations; read them there.
5. **Supabase transfer (doc 23 = SUPABASE_TRANSFER_READY).**
   a. **Backup off-site:** copy `D:\LaptopsHub-Backups\2026-11-30-pre-transfer\lh-backup-2026-11-30.tar.gpg` to your
      own storage. Put the passphrase from `D:\LaptopsHub-Backups\KEY-lh-backup-2026-11-30.txt` in your password
      manager, then delete that KEY file.
   b. **You transfer** project `xvmmjkrkgznnakcobmww` (doc 23 §3–§4). Tell engineering "transferred at HH:MM"; the
      doc 23 §4 checks follow at once.
   c. If more than about 3 days pass before the transfer, engineering takes a new dump on the day (same procedure,
      about 30 minutes).
6. **Production secrets.** Enter them in hPanel for the new production site, or keep `lh-prod.env` on your machine
   and run the preflight. Values: Vercel's 10 + `APP_DEPLOY_ENV=production`, `NEXT_PUBLIC_SITE_URL`,
   `NEXT_TELEMETRY_DISABLED=1`; **no** `COD_CHECKOUT_ENABLED` yet (doc 05 §6, doc 21 §1.2).
7. **Merchant confirmations.** In Admin → Checkout readiness, confirm the 8 gates are green. Shipping fees, COD
   charges and policies are yours as already approved; nothing is changed by the migration.
8. **Notifications test.** In Admin → Settings → Notifications, press "Send test" once on Hostinger before
   cut-over; it goes to staff only.
9. **DNS + TLS approval.** Export the full Vercel DNS zone (rollback copy).
   - Approve changing only the apex and `www` to Hostinger's records.
   - Cut-over happens only if Hostinger can show a valid certificate for both names (LB-10); otherwise it is NO-GO
     for that day.
10. **Live orders.** Your go-ahead to set `COD_CHECKOUT_ENABLED=true` after the domain checks pass (doc 21 §3b),
    then the supervised first genuine order (doc 37) and the 14-step walkthrough (doc 36).
11. **Account ownership** (§5): decide which engineer-held accounts move to you.
12. **Product images (D-B8, optional):** keep them on Shopify's CDN, or approve copying them into Supabase Storage
    before the Shopify store is closed.

## 5. Ownership map (who controls what today)

| Service | Today | Evidence | Action |
|---|---|---|---|
| Hostinger (web hosting, CRM, staging) | client's account (the CLI session works in it) | `hosting websites` | keep; the staging site is deleted after the decision (D-B7) |
| Supabase project `xvmmjkrkgznnakcobmww` | engineer organisation `ueulxpdsqoxctaonswwm` | brief | owner transfers to the client's organisation (§4.5) |
| GitHub repository `mudasarimamofficial/laptops-hub` (public) | engineer account | remote URL | transfer the repository or add the client as admin. The workflows and the `CRON_SECRET` secret move with it; re-check the schedules after a transfer. |
| Vercel project `prj_yNteTkvgFWqroKMU8NGC8y4p3pT2` | engineer team | env listing | keep 14 days as rollback, then remove or transfer |
| DNS zone `laptopshub.pk` | **Vercel DNS** (`ns1/ns2.vercel-dns.com`) in the engineer's Vercel account | doc 13 §1 | before removing Vercel: move the zone to the registrar's DNS or Hostinger, re-creating every record (separate, planned change) |
| Domain registrar (`.pk`) | not visible to engineering | — | owner confirms the registrar account is the client's |
| Resend (sender domain, API key) | not visible to engineering | — | owner confirms the account owner; rotate the key into the client's account if needed |
| Search Console | business account (Domain property) | memory note 2026-11-25 | keep the apex TXT |
| Monitoring | GitHub Actions emails the repository owner | workflows | after a repository transfer, the client receives them |
| Merchant admin | owner + staff in the same database | — | unchanged |
