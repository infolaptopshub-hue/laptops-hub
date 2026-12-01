# 31 — Final client handover report (updated 2026-12-01)

**Milestone status: ENGINEERING ACCEPTANCE COMPLETE — LIVE-COMMERCE ACCEPTANCE PENDING (genuine order).**
**Certification level: B — OPERATIONAL, OWNER ACCEPTANCE PENDING.**

Not yet "READY FOR CLIENT OWNERSHIP TRANSFER". That needs three owner actions:
- the genuine order (doc 26 / 37), with the order desk steps (doc 36 steps 8–9);
- the off-site backup copy (doc 23 §2b);
- the remaining owner-only walkthrough steps (doc 36 steps 2 and 10–13).

Neither transfer has been performed, and engineering will not perform them.

Production release: **`4ebf81e`** (`/api/health`), deployed 2026-12-01 08:47 UTC.

## 1. Verdicts

| Area | Verdict | Evidence |
|---|---|---|
| Hostinger production | **PASS** | `/api/health` = `4ebf81e`; key pages 200; COD endpoint enabled (400 on an empty request, not 403); TLS, HSTS, apex 308 (doc 25 §1, doc 24 §8) |
| DNS | **PASS except OpenDNS** | All 6 PKNIC servers delegate to athena/apollo (wrong-pair incident recovered, doc 27 §4b). Cloudflare, Google and Quad9 resolve every name. CAA, TXT, DKIM/SPF/MX intact; no DS. **OpenDNS still returns SERVFAIL for this domain only** (DoH rcode 2; other .pk names resolve). Owner cache refresh and support ask in doc 27 §4c. Not declared converged |
| Genuine commerce | **NOT TESTED — owner** | Doc 26: configuration verified (5 %, Rs 360, Rs 50, COD on). Engineering never submits a production order (doc 37). Isolated stack covers the full COD lifecycle (spec steps 10–22, 9/9) |
| Merchant admin | **PARTIAL** | Doc 25 §4b: steps 1, 3, 4, 5, 6, 7 and 14 proven on production with reversible test data. 3 defects found, fixed (PR #127, #128) and verified live. Steps 2 and 8–13 need the owner or a genuine order. Gap: collections cannot be deleted in Admin |
| Security and accessibility | **PASS** | RLS/anon probes, 401 on admin/cron, headers, rate limit, origin pinning (doc 25 §1); axe 0 violations |
| Keepalive | **KEEPALIVE VERIFIED — MONITORED FREE-TIER ACTIVITY PROTECTION** (24 h window closes 2026-12-01 ≥ 14:00 UTC, doc 28) | `ping_count` 106 → 248 from the Hostinger crons (8.3/h overnight). GitHub keepalive, notification-retry and site-health scheduled runs all succeeded. Supabase Free can still pause under its own policy |
| Email / notifications | **PASS (configuration)** | Resend `send.laptopshub.pk` verified; staff test email delivered (doc 24 §2b). Outbox: 1 row, accepted. First customer email arrives with the genuine order |
| Backup | **PASS (engineering) / PARTIAL off-site** | Doc 23 §2b: encrypted, decrypt-verified, restore-tested (36/36 tables, 964/964 images). Copy to client storage pending. Refresh before a transfer if orders arrive |
| Deployment pipeline | **PARTIAL** | Main protected (required `quality`, PR, no force-push). Environment `production` requires the owner's approval and protected branches. Two build-only runs produced the live bundles today (doc 24 §8). One-click `release` mode still needs the `HOSTINGER_API_TOKEN` secret (owner). Manual deploy and rollback are proven |
| Client ownership | **PARTIAL** | Hostinger (hosting and DNS) and WebSouls (registrar) are already the client's. Supabase, GitHub, Resend and Search Console are pending (§2). Checklists: doc 29; post-transfer runbook: doc 30 |
| External limitations | — | OpenDNS cache (third party). IPv6 path not testable from this workstation. GitHub delays scheduled runs (Hostinger cron is primary). Supabase Free pause policy |

## 2. Remaining actions — owner / client only (one list)

1. **Genuine order** (doc 37): choose the product, the real customer details and who places it. Then process it in
   Orders: steps 8–9 of doc 36. Engineering then verifies the stock, ledger, emails and COD collection read-only.
2. **Walkthrough steps that need you** (doc 36):
   - 2: your own product photos;
   - 10: a real inquiry;
   - 11: confirm the contact facts;
   - 12: Send test to your mailbox;
   - 13: a backup named "After walkthrough".
3. **Backup off-site**:
   - Copy `lh-backup-2026-11-30-final.tar.gpg` to your storage.
   - Put the passphrase in a password manager.
   - Then delete the KEY file (doc 23 §2b).
4. **Hostinger API token**: create it in hPanel → Account → API and save it as the GitHub environment `production`
   secret `HOSTINGER_API_TOKEN`. Paste it yourself; engineering never handles it. This enables one-click releases
   (doc 29 §C.4).
5. **OpenDNS**:
   - Refresh `laptopshub.pk` at cachecheck.opendns.com.
   - If it still fails, ask Hostinger support (doc 27 §4c).
   - Do not change nameservers.
6. **Resend**: confirm which account holds `send.laptopshub.pk` and whether it moves to the client (doc 29 §D).
7. **Search Console**: confirm the Domain property is still verified, and add the client as Owner.
8. **Transfers**, done by you, one at a time:
   - Supabase project first; engineering then runs doc 30.
   - GitHub repository next; engineering then checks secrets, variables, schedules, environments and integrations.
9. **Vercel**: keep it until at least 2026-12-14 and 7 stable days on Hostinger DNS, then retire it (doc 27 §5).
10. Optional tidy-up:
    - The empty draft collection `walkthrough-qa-collection` can't be deleted in Admin (it is hidden). Reuse it or
      ignore it.
    - One Chrome tab still holds unsaved test text. Close it and choose "Leave".

Already done today: `main` protection and the production approval gate (the former item 5).

## 3. Rollback (unchanged)

- **Site**: doc 24 §6. Redeploy a previous bundle; artifacts are kept 30 days, and `57a5808` and `2fd8082` are both
  available.
- **DNS**: doc 27 §5.
- **Data**: doc 23.
