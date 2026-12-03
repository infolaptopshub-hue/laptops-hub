# 31 — Final client handover report (updated 2026-12-04)

**Milestone status: PARTIAL — PRE-TRANSFER INDEPENDENCE & RELEASE CLOSURE IN PROGRESS.**

Baseline established on 2026-12-02 (`c722685` live on Hostinger):
- Engineering: the product-save migration (`20261201160000`) is applied and verified on production.
- Live commerce: the genuine COD order (Rs 95,410) was placed and verified end to end on the system side.
- Order desk: the full workflow is proven on the isolated stack.
- Backup: a fresh, restore-tested encrypted backup taken after the migration (`lh-backup-2026-12-02-final.tar.gpg`).
- Physical fulfilment of the genuine order (confirm, ship, deliver, cash) is a business event still in progress. It is
  recorded by the owner when it really happens (§2 item 1). Nothing is fabricated.

**Official client ownership and handover is NOT declared.** Pre-transfer closure requires merging/deploying `fix/r2-hardening-and-suite-2026-12-03`, activating daily backups, owner custody/decrypt proof of the full backup, and resolving `HOSTINGER_API_TOKEN`, media (`D-B8`), and notification/Resend custody before Transfer A and Transfer B (doc 30 §A and §B).

Production release: **`c722685`** (`/api/health`, verified 2026-12-03). `main` = `a878c29` (PR #137 merged; build-only artifact `15612376845` built in run `46897229153`, not yet deployed). Branch `fix/r2-hardening-and-suite-2026-12-03` adds Gate R2 security/restore hardening and the completed 2026-12-03 isolated regression record.

## 0. Closure register — final independence phase (updated 2026-12-03)

Blocks transfer = must be done before Supabase/GitHub transfer. Blocks ordering = customers cannot order without it.

| Task | Status | Evidence | Action | Who | Blocks transfer | Blocks ordering |
|---|---|---|---|---|---|---|
| Fresh production baseline | PASS | doc 35 §1 (re-verified 2026-12-03) | — | engineering | — | — |
| Product media off Shopify | **BLOCKED** (owner D-B8) | tool (SSRF/redirect/size-cap hardened) + rehearsal + prod dry run 964/964 OK (704 unique files, 71.9 MB), 0 written (doc 32) | answer D-B8; engineering runs doc 32 §6 | owner → engineering | no | no |
| Shopify retirement | DEFERRED | doc 32 §6 step 5 | after media run + 7 days | owner | no | no |
| Notification settings | PASS (as configured) / OWNER decision | staff alert to business Gmail; customer emails off; inquiry alerts off; 2 accepted, 0 failed/pending (doc 35 §1) | choose per doc 39 §2 | owner | no | no |
| Resend account ownership | **OWNER to confirm** | domain verified, sending works | doc 39 §3 | owner | no | no |
| One-click release | **BLOCKED** (`HOSTINGER_API_TOKEN`) | build-only `a878c29` PASS (run `46897229153`, artifact `15612376845`); doc 33 | doc 33 §2 | owner | no | no |
| Daily encrypted backup | **PARTIAL** (code + unit + 4-way isolated restore drill PASS; Hostinger activation awaits release) | `/api/cron/backup` hardened (`backup.lock`, path traversal guard, `.part` cleanup, mtime/size/sha256 media verification); `preflight-env` guards `BACKUP_DIR`/`BACKUP_PUBLIC_KEY`; 2026-12-04 4-way `psql` restore drill PASS (refused on missing flag, active `ping_count > 0`, and non-empty `products`; restored 38 tables on disposable DB; doc 34 §2, §5, §6) | merge PR, deploy release, configure `BACKUP_DIR`/`BACKUP_PUBLIC_KEY` + cron | engineering + owner | no | no |
| Client custody of full backup | OWNER OPERATION | `lh-backup-2026-12-02-final.tar.gpg` sha256 verified on disk (doc 34 §1, §4) | copy + test decrypt | owner | **yes** (doc 29 §A) | no |
| Keepalive | KEEPALIVE VERIFIED — MONITORED FREE-TIER ACTIVITY PROTECTION | `ping_count` 738 at 2026-12-03 20:30:04 UTC (`hostinger-cron`; 645 → 738 across Dec 3, ~8.1/h; Dec 3 GitHub monitors green; doc 35 §1) | — | — | no | no |
| External uptime monitor | OWNER OPERATION | doc 35 §5 | free account in business name | owner | no | no |
| DNS / TLS / CRM | PASS | re-verified 2026-12-03/04: athena/apollo, Cloudflare/Google/Quad9/OpenDNS DoH `45.130.228.253`, Resend SPF/MX/DKIM intact, Let's Encrypt to Jan 2027, `sitemap.xml` 279 URLs, CRM 200 (doc 35 §1) | — | — | no | no |
| Security + privacy audit | PASS | doc 35 §2; 0 dependency vulnerabilities; SSRF/lock/restore guards added | repo visibility choice doc 35 §3 | owner | no | no |
| Full isolated regression | **PASS WITH 1 HARNESS RERUN** | `tsc` + `eslint` + 75 unit files PASS; isolated Playwright 317/320 passed (`p1-media-rehost` 2/2, `p1-navigation-editor-g26-g49` 5/5) + `p2-theme-globals-publish` 3/3 rerun after stale `.isolated/run-guard` cleared (doc 35 §8) | — | engineering | no | no |
| Hidden content pages (5) | OWNER OPERATION | `comparison-guide`, `condition-guide`, `how-to-choose`, `order-inquiries`, `why-laptops-hub` — all `pending`/404, not linked, not in sitemap (doc 39 §1) | write text in Admin | owner | no | no |
| Genuine order fulfilment | OWNER OPERATION | 2 orders total, both `placed` / `unpaid_cod`, unchanged | normal business | owner | no | no |
| Vercel retirement | DEFERRED to ≥ 2026-12-14 | doc 35 §6–7 | owner decision then | owner | no | no |
| Supabase transfer | READY (prerequisites) | `xvmmjkrkgznnakcobmww` `ACTIVE_HEALTHY`; doc 29 §B (same-account rule) | owner performs | owner | — | — |
| GitHub transfer | READY after Supabase §A | doc 29 §C; plan choice doc 35 §3 | owner performs | owner | — | — |

## 1. Final assessment

| Area | Verdict | Evidence |
|---|---|---|
| Production migration | **PASS** | Doc 25 §4e: pre-checks, backup, applied 01:25 UTC, ledger records it; only the 2 intended functions changed; data, RLS and policies unchanged |
| Transactional product save | **PASS** | One PostgreSQL transaction live; live RPC path proven on a hidden product (valid, stale field, stale price, foreign variant); failure injection and concurrency 10/10 isolated |
| Latest Hostinger release | **PASS** | `c722685`; health, COD enabled (400 on an empty request), key pages 200; runtime log: only idle-exit messages |
| Customer ecommerce | **PASS** | Live 2026-12-02: home, collections, filters, search, PDPs, compare, cart, checkout, tracking, guides, sitemap, robots; live quote = Rs 95,410 for the order's items; indexable pages without `noindex`, transactional pages `noindex` by design; mobile layouts covered by the isolated step 35 and earlier production checks |
| Genuine order | **PASS (placement and system acceptance) / NOT TESTED (physical fulfilment)** | Doc 26 §4: 1 order, 2 Dell items, Rs 100,000 − 5,000 + 360 + 50 = Rs 95,410; confirmation, Admin, staff email delivered; no duplicate; untracked stock is correctly not decremented |
| Merchant walkthrough (doc 36) | **12/14 PASS on production; 8–9 PASS simulated (isolated), genuine NOT TESTED** | All 31 Admin screens return 200 without error pages, including the order detail |
| Supabase keepalive | **KEEPALIVE VERIFIED — MONITORED FREE-TIER ACTIVITY PROTECTION** | Doc 28: 388 at 01:30 UTC; about 8/h overnight without traffic; crons ok; GitHub green; 401 without the secret; failure verdicts unit-tested. Supabase Free can still pause under its own policy |
| DNS / OpenDNS | **PASS (converged)** | Doc 27 §4c: 6/6 registry servers, authoritative UDP and TCP, Cloudflare/Google/Quad9, **OpenDNS 24/24**; TLS to 2027; Resend verified; CAA; DNSSEC off and consistent. IPv6 NOT TESTED |
| Notifications | **PASS (as configured)** | Staff order alert ON (hosting fallback, 1 recipient), delivered. Customer order emails OFF. Inquiry alerts OFF. Duplicate prevention and retries unit-tested |
| Security and accessibility | **PASS** | Live: anon admin PATCH/PUT 401, cross-origin 403, cron 401, anon `orders` denied, new functions service-role only; HSTS, nosniff, frame options; axe 0 (doc 25 §1) |
| Deployment pipeline | **PARTIAL** | Main protected (`quality`, PR, no force-push); `production` needs approval; build-only + sha256 + `RELEASE.json` + manual deploy proven; 6 rollback bundles to 2026-12-31/2027-01-01. One-click release **BLOCKED** until `HOSTINGER_API_TOKEN` |
| Final encrypted backup | **PASS** | Taken after the migration on 2026-12-02. Contents: role, schema, data, auth and storage schemas, migration ledger (records `20261201160000`), the 1 storage object, and the **964/964** product images (91.4 MB). Restore test into Postgres 17: exit 0; row counts identical in 36 tables; 39 tables / 39 RLS / 52 policies / 35 functions / 13 triggers; `save_product_edit` present; genuine order restored (Rs 95,410). AES256 encryption, decrypt verified. `lh-backup-2026-12-02-final.tar.gpg` sha256 `ad089c71e2043b0cc90b18bf384c47da931d625f2c47683ca9a85ab6990ca4f4`, 70,190,389 bytes. Kept outside Git (doc 23 §2c). Off-site copy is the owner's (§2 item 3) |
| Product images (D-B8) | **BLOCKED — owner authorization** | 964 URLs on the Shopify CDN, all backed up; plan in doc 18 §3; **do not close the Shopify store first** |
| Ownership transfer readiness | **PARTIAL — BLOCKED ON CLIENT BACKUP CUSTODY & PENDING RELEASE/OWNER ITEMS** | Doc 29 §E ordered checklist; doc 30 post-transfer runbook; §0 lists remaining PR/deploy, daily backup activation, client backup custody (**blocks transfer**), `HOSTINGER_API_TOKEN`, `D-B8`, and Resend/notifications |

## 2. Remaining actions — owner / client only (one list)

1. **Genuine order fulfilment:** in Admin → Orders, confirm the order, ship it with the real carrier and tracking
   number, then mark it delivered. Record cash only when it is actually received. Tell engineering afterwards; it
   re-reads the events and the COD ledger. That closes doc 36 steps 8–9 on genuine data.
2. **Notification decisions** (Admin → Settings → Notifications; engineering changes nothing without you):
   - (a) staff recipient addresses — today the hosting fallback address;
   - (b) customer order emails: Off / Test (copies to staff) / On;
   - (c) inquiry alerts: On/Off.
   Then press "Send test".
3. **Backup custody:**
   - copy `D:/LaptopsHub-Backups/2026-12-02-final/lh-backup-2026-12-02-final.tar.gpg` to client storage;
   - put its KEY file's passphrase in a password manager;
   - then delete the KEY files and the older backups from the workstation.
4. **`HOSTINGER_API_TOKEN`:** create it in hPanel and save it yourself as a `production` environment secret. Then
   tell engineering, which verifies one-click release.
5. **Media rights and images:** authorize which product images may be used (doc 18 §3 / doc 32 §5). Keep the Shopify store open
   until the migration is verified.
6. **Content:** the 5 hidden pages (`why-laptops-hub`, `how-to-choose`, `condition-guide`, `comparison-guide`, `order-inquiries`); reply to the real inquiry. Optional: a DMARC record (`p=none` first).
7. **Resend account and Search Console owner:** confirm (doc 29 §D).
8. **Transfers** (doc 29 §E): Supabase, then engineering runs doc 30 §A; GitHub, then doc 30 §B.
9. **Vercel:** keep until at least 2026-12-14 and the doc 27 §5 conditions.

## 3. Rollback (unchanged)

- **Site**: doc 24 §6. Redeploy a previous bundle; artifacts are kept 30 days, and `773a1fe`, `2ebfa78` and `c722685` are available (artifacts to 2026-12-31 / 2027-01-01).
- **DNS**: doc 27 §5.
- **Data**: doc 23.
