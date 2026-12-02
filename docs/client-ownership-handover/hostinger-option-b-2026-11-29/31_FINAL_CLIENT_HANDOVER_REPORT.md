# 31 — Final client handover report (updated 2026-12-02 ~01:00 UTC)

**Milestone status: ENGINEERING AND LIVE-COMMERCE ACCEPTANCE — PENDING TWO OWNER STEPS.**

It becomes "ENGINEERING AND LIVE-COMMERCE ACCEPTED — READY FOR CLIENT OWNERSHIP TRANSFER" once:
1. the owner approves the product-save migration, and engineering applies and verifies it; and
2. the genuine order is processed in Orders, so walkthrough steps 8–9 pass and the backup is refreshed.

Neither ownership transfer has been performed; engineering will not perform them.

Production release: **`c722685`** (`/api/health`, deployed 2026-12-02 00:51 UTC).

## 1. Verdicts

| Area | Verdict | Evidence |
|---|---|---|
| Production release | **PASS** | `c722685` live; key pages 200; COD enabled (400 on an empty request); TLS, HSTS, apex 308 |
| Final regression | **PASS** | Clean isolated run 22/22 (atomic, stock, 36-step acceptance); product-related specs; unit tests; eslint; CI `quality` on the PR and main (doc 25 §4d) |
| Transactional data integrity | **PARTIAL — migration awaiting approval** | Code and migration are merged and proven in isolation: 10 failure-injection and concurrency tests, rollback rehearsed. Production still uses the earlier multi-step path, which now reports partial saves honestly, until the owner approves `20261201160000` |
| Genuine production order | **PASS (placement) / NOT TESTED (fulfilment)** | Doc 26 §4: the 15:43 UTC order is verified read-only — exactly 1 order; 2 lines; 5 % per line; Rs 360 + Rs 50; cash due Rs 95,410; confirmation page; Admin "New"; staff email delivered; no duplicate. Confirm, ship, deliver and cash are the owner's, as they really happen |
| Merchant walkthrough (doc 36) | **12/14 PASS; 8–9 NOT TESTED** | Steps 8–9 need the owner to process the real order (no artificial status changes) |
| Notifications | **PASS (as configured)** | Staff order alert ON: delivered for the genuine order. Customer order emails OFF. Inquiry alerts OFF. No saved settings, so the hosting fallback applies (1 recipient). Duplicate prevention: outbox lease plus a Resend idempotency key per row and recipient; retries by the `*/10` cron (unit-tested) |
| DNS | **PASS except OpenDNS (improving)** | Doc 27 §4c: both nameservers answer over UDP and TCP; Cloudflare, Google and Quad9 OK; CRM `app` 200. OpenDNS DoH 8/24 correct, the rest SERVFAIL: partial convergence across its resolvers. IPv6 NOT TESTED |
| Keepalive | **KEEPALIVE VERIFIED — MONITORED FREE-TIER ACTIVITY PROTECTION** | Doc 28: 310 at 15:50 UTC, under 5 minutes old; crons ok; GitHub schedules green; no Vercel in the primary path. Supabase Free can still pause |
| Backup and restore | **PARTIAL** | The 2026-11-30 backup is restore-tested. **Refresh pending**: taken after the migration is applied, so it includes the genuine order and the final schema. Off-site copy: owner |
| Deployment pipeline | **PARTIAL** | Main protected (`quality`, PR, no force-push); `production` requires approval; build-only artifact + sha256 + `RELEASE.json` → manual deploy proven 5 times; rollback bundles kept 30 days. **`HOSTINGER_API_TOKEN` not set**, so one-click release is BLOCKED (owner) |
| Product images (D-B8) | **BLOCKED — owner authorization** | 964 URLs on the Shopify CDN, backed up. Migration plan in doc 18 §3. **Do not close the Shopify store first** |
| Security and accessibility | **PASS** | No auth, CSRF or RLS change; the new function is service-role only (anon/authenticated denied); axe 0 violations (doc 25 §1) |
| Ownership transfer readiness | **PARTIAL** | Ordered checklist in doc 29 §E; runbook doc 30. Prerequisites: migration, backup refresh, off-site copy |

## 2. Remaining actions — owner / client only (one list)

1. **Approve the product-save migration** `20261201160000_product_save_transaction`. It adds two database functions
   and changes no data. Engineering then runs `supabase db push --linked` (a dry run first must show only this file),
   checks one refused save and one real save, and records the result. Rollback is one script (doc 25 §4d).
2. **Process the genuine order** in Admin → Orders as it really happens: confirm, then ship with the real carrier and
   tracking number, then deliver; record cash only when received. Tell engineering, which re-reads the events, cash
   and COD ledger (doc 36 steps 8–9).
3. **Notification decisions:** the staff recipient list (Settings → Notifications; today the hosting fallback
   address), customer order emails (Off → Test → On), inquiry alerts (Off/On). Engineering then sends one Test and
   checks Resend.
4. **Backup:** after items 1–2, engineering refreshes and restore-tests the encrypted backup. Copy it off-site, put
   the passphrase in a password manager, then delete the KEY files.
5. **Hostinger API token:** create it in hPanel → Account → API and save it yourself as the `production` environment
   secret `HOSTINGER_API_TOKEN`.
6. **Content:** the 4 hidden pages; your photos and media-rights decisions (D-B8, doc 18 §3); reply to the real
   inquiry.
7. **OpenDNS:** refresh `laptopshub.pk` at cachecheck.opendns.com. If it is still mixed after 24 h, ask Hostinger
   support (doc 27 §4c). No nameserver change.
8. **Resend account and Search Console owner:** confirm (doc 29 §D).
9. **Transfers** (doc 29 §E): Supabase first, then doc 30 §A; GitHub later, then doc 30 §B.
10. **Vercel:** keep until at least 2026-12-14 and the rollback-retirement conditions (doc 27 §5).
11. **Shopify store:** keep it open until the image migration is verified (doc 18 §3).

## 3. Rollback (unchanged)

- **Site**: doc 24 §6. Redeploy a previous bundle; artifacts are kept 30 days, and `4ebf81e`, `773a1fe`, `2ebfa78` and `c722685` are available.
- **DNS**: doc 27 §5.
- **Data**: doc 23.
