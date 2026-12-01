# 31 — Final client handover report (2026-11-30)

**Milestone status: ENGINEERING ACCEPTANCE COMPLETE — LIVE-COMMERCE ACCEPTANCE AND OWNER WALKTHROUGH PENDING.**
**Certification level: B — OPERATIONAL, OWNER ACCEPTANCE PENDING.**
Not yet "READY FOR CLIENT OWNERSHIP TRANSFER": that needs the genuine order (doc 26), the owner walkthrough
(doc 36) and the off-site backup copy (doc 23 §2b). Neither transfer has been performed; engineering will not
perform them.

## 1. Verdicts

| Area | Verdict | Evidence |
|---|---|---|
| DNS migration and public availability | **PASS (monitoring)** — incident recovered | Doc 27 §4a–4b. Root cause: wrong Hostinger nameserver pair (aurora/nebula belongs to another domain on the account; correct pair athena/apollo, confirmed by Hostinger support). Corrected 16:47 UTC, registry published 19:10 UTC; Cloudflare, Google, Quad9 resolve; every record verified; no DS. Open: OpenDNS cache and two registry servers still on the (working) Vercel delegation |
| Hostinger production hosting | **PASS** | `/api/health` = `57a5808`; all routes 200; TLS, HSTS, redirects (doc 25 §1) |
| Customer storefront | **PASS** | Doc 25 §2: journeys, pricing, cart, checkout quote, 50/50 layouts, axe 0 violations |
| Genuine production commerce | **NOT TESTED — owner** | Doc 26: configuration verified (5 %, Rs 360, Rs 50, COD on, Rs 46,960 sample); order not yet placed |
| Merchant admin acceptance | **PARTIAL** | 29 screens 200 with the owner session; real save → public output (shipping note); isolated suite covers editors. Owner 14-step walkthrough (doc 36) pending |
| Security and accessibility | **PASS** | RLS/anon probes, 401s on admin/cron, headers, rate limit (doc 25 §1); axe |
| Transactional email | **PASS (configuration)** | Resend `send.laptopshub.pk` verified; DKIM/SPF/MX served by Hostinger DNS; Admin shows "Email provider: connected". First real order email = doc 26 #5 |
| Supabase keepalive | **KEEPALIVE VERIFIED — MONITORED FREE-TIER ACTIVITY PROTECTION** (observation window open until 2026-12-01 ≥ 14:00 UTC) | Doc 28: ping_count 106 → 142 from the Hostinger scheduler, including through the DNS incident. Supabase Free can still pause under its own policy — not a guarantee |
| Backup and restore | **PASS (engineering) / PARTIAL off-site** | Doc 23 §2b: encrypted, decrypt-verified, restore-tested (36/36 tables). Copy to client storage pending |
| CI/CD and deployment | **PARTIAL** | `ci` green on main; `hostinger-release` build-only green (run 46458064944, bundle deployed and live). Automatic `release` mode needs the `HOSTINGER_API_TOKEN` secret (owner); manual artifact deploy (doc 24) proven |
| Ownership-transfer readiness | **PARTIAL** | Checklists ready (docs 29, 30). Pending owner items in §2 |

## 2. Remaining actions — owner / client only (one list)

1. **Genuine order** (doc 26 / doc 37): choose the product and real customer details, place it, process it.
2. **14-step walkthrough** (doc 36) with your own owner login.
3. **Backup off-site**: copy `lh-backup-2026-11-30-final.tar.gpg` to your storage, passphrase to a password manager,
   delete the KEY file (doc 23 §2b).
4. **Hostinger API token** (hPanel → Account → API) → GitHub environment `production` secret `HOSTINGER_API_TOKEN`
   to enable one-click releases (doc 29 §C.4).
5. **GitHub**: protect `main`, add required reviewers on `production`, decide repository visibility (doc 29 §C).
6. **Resend**: confirm which account holds the sending domain and whether it moves to the client (doc 29 §D).
7. **Search Console**: confirm the Domain property is still verified; add the client as Owner.
8. **Transfers** (you, one at a time): Supabase project first, then GitHub (doc 29); engineering runs doc 30 after each.
9. **Vercel**: keep until at least 2026-12-14 and 7 stable days on Hostinger DNS; then retire (doc 27 §5).

Already under client control: Hostinger account (hosting, DNS zone), WebSouls registrar account (`laptopshub.pk`,
nameservers athena/apollo), the production data in Supabase (transfer pending).

## 3. Rollback (unchanged)

Site: doc 24 §6 (redeploy previous bundle; artifacts kept 30 days). DNS: doc 27 §5 (A records in hPanel, or
nameservers back to `ns1/ns2.vercel-dns.com` at WebSouls — the Vercel zone still holds every record). Data: doc 23.
