# 31 — Final client handover report (updated 2026-12-01 ~14:40 UTC)

**Milestone status: ENGINEERING ACCEPTANCE COMPLETE — LIVE-COMMERCE ACCEPTANCE PENDING (genuine order).**
**Certification level: B — OPERATIONAL, OWNER ACCEPTANCE PENDING.**

The next milestone, "ENGINEERING AND LIVE-COMMERCE ACCEPTANCE COMPLETE — READY FOR CLIENT OWNERSHIP TRANSFER", is
declared only after the owner places the genuine order and engineering verifies it read-only (§2 item 1). Neither
transfer has been performed, and engineering will not perform them.

Production release: **`2ebfa78`** (`/api/health`). Earlier today: `773a1fe`, `4ebf81e`, `2fd8082`.

## 1. Verdicts

| Area | Verdict | Evidence |
|---|---|---|
| Hostinger production | **PASS** | `/api/health` = `2ebfa78`; key pages 200; COD enabled (400 on an empty request, not 403); TLS, HSTS, apex 308 |
| Genuine commerce | **NOT TESTED — owner** | Checkout quote verified on production without submitting (doc 25 §4c): Rs 360 delivery, Rs 50 COD fee, 5 % storewide. The isolated stack covers the full COD lifecycle. Engineering never submits a production order |
| Merchant walkthrough (doc 36) | **PARTIAL — 12 of 14 PASS** | Steps 1–7 and 10–14 PASS on production (doc 25 §4b–4c). Steps 8–9 NOT TESTED until the genuine order |
| Product-save atomicity | **PASS (fixed)** | PR #130; isolated 4/4; live refusal leaves the product unchanged. No migration needed |
| Collection delete | **PASS (fixed)** | PR #130; isolated 3/3; leftover `walkthrough-qa-collection` deleted on production |
| Admin times | **PASS (fixed)** | PR #131: Pakistan time everywhere |
| Header/footer draft preview | Limitation (by design) | Doc 05 Phase 2a; only product-page text has a draft preview |
| 4 navigation pages | **BLOCKED — owner content** | Hidden and 404; the navigation editor flags them |
| DNS | **PASS except OpenDNS** | Doc 27 §4c: registry, both nameservers (TCP), Cloudflare/Google/Quad9, CAA, TXT, AAAA published, DNSSEC off and consistent. **OpenDNS SERVFAIL** (third-party cache). IPv6 reachability NOT TESTED (no IPv6 here) |
| Keepalive | **KEEPALIVE VERIFIED — MONITORED FREE-TIER ACTIVITY PROTECTION** | Doc 28: 296 at 14:00 UTC, ≈ 8.2/h, crons ok, GitHub runs green, no false success. Supabase Free can still pause under its own policy |
| Email / notifications | **PASS (staff test)** | Resend delivered 13:45 UTC. Customer emails mode Off and inquiry alerts Off — owner decisions |
| Security and accessibility | **PASS** | RLS/anon probes, 401 on admin/cron, headers, rate limit, origin pinning; axe 0 violations (doc 25 §1). No auth/CSRF/RLS change in today's PRs |
| Backup | **PASS (engineering) / PARTIAL off-site** | Doc 23 §2b: encrypted, restore-tested. CMS snapshot taken today. Refresh after the genuine order; off-site copy is the owner's |
| Deployment pipeline | **PARTIAL** | Main protected; `production` environment needs approval; build-only runs produced all of today's bundles (artifact checksum + `RELEASE.json` checked). One-click release needs `HOSTINGER_API_TOKEN` (owner). Rollback proven |
| Client ownership | **PARTIAL** | Hostinger and the registrar are the client's. Supabase, GitHub, Resend and Search Console pending (doc 29; afterwards doc 30) |

## 2. Remaining actions — owner / client only (one list)

1. **Genuine order** (doc 37): choose an available product, enter the real customer's details yourself and place
   the COD order. Tell engineering when it is submitted. Engineering then checks read-only: exactly one order,
   items and prices, stock, admin view, staff alert, outbox/Resend, tracking, audit, no duplicates. Then process it
   in Orders (doc 36 steps 8–9). Record cash as collected only when it has really been received.
2. **Owner settings**: customer order emails mode (Off now), staff inquiry alerts (Off now), staff email list (empty).
3. **Content**: text for the 4 hidden pages; reply to the one real inquiry; your own product photos and media
   rights (D-B8: 964 images still on the Shopify CDN).
4. **Backup off-site**: copy `lh-backup-2026-11-30-final.tar.gpg` to your storage, keep the passphrase in a password
   manager, then delete the KEY file (doc 23 §2b). Engineering refreshes the backup after the genuine order.
5. **Hostinger API token**: create it in hPanel → Account → API and save it yourself as the GitHub environment
   `production` secret `HOSTINGER_API_TOKEN` (doc 29 §C.4).
6. **OpenDNS**: "Refresh Cache" for `laptopshub.pk` at cachecheck.opendns.com (CAPTCHA). If it still fails, ask
   Hostinger support whether athena/apollo answer OpenDNS over IPv4 and IPv6, quoting doc 27 §4c. Do not change
   nameservers.
7. **Resend** account and **Search Console** owner: confirm (doc 29 §D).
8. **Transfers**, done by you, one at a time: Supabase project, then tell engineering (doc 30); GitHub repository,
   then tell engineering.
9. **Vercel**: keep until at least 2026-12-14 and 7 stable days on Hostinger DNS (doc 27 §5).
10. Close the old Chrome Admin tab holding unsaved test text ("Leave").

## 3. Rollback (unchanged)

- **Site**: doc 24 §6. Redeploy a previous bundle; artifacts are kept 30 days, and `2fd8082`, `4ebf81e`, `773a1fe` and `2ebfa78` are available.
- **DNS**: doc 27 §5.
- **Data**: doc 23.
