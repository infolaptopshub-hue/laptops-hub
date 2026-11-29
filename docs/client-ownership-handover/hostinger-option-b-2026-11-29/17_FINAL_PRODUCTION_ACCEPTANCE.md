# 17 — Final production acceptance (Option B)

**Status: NOT ACCEPTED.**
- Production is still on Vercel; nothing has been cut over.
- This page is the checklist that must be all PASS before Hostinger production is declared live.

| # | Gate | Evidence required | Status 2026-11-30 |
|---|---|---|---|
| 1 | Shared-hosting incident resolved | doc 19: hPanel graphs reviewed, decision recorded | **BLOCKED**: owner hPanel sign-in |
| 2 | Hostinger build/runtime compatibility | doc 03: B1–B8 fixed; glibc 2.28 container build + runtime + standalone pass | **PASS (off-server)** |
| 3 | Staging deploy on Hostinger serves the app | doc 04 §4 | NOT TESTED (no build allowed until gate 1) |
| 4 | Staging resource use acceptable (24 h, hPanel) and CRM/easequran unaffected | doc 12 §3, doc 19 §5 | NOT TESTED |
| 5 | Full regression suite on the Hostinger-style build | doc 04 §5 | see doc 04 §5 |
| 6 | Security (write identity, origin pinning, guards) | doc 11 | **PASS** (unit + glibc 2.28 runtime); proxy headers on Hostinger NOT TESTED |
| 7 | Supabase transferred by the owner, then verified | docs 06, 07 | NOT STARTED (owner; after gate 3) |
| 8 | Backup taken on transfer day | doc 06 §3 | NOT STARTED |
| 9 | Hostinger cron primary + GitHub monitor, 15-point matrix | doc 08 §4 | NOT TESTED |
| 10 | Notifications from Hostinger (send test, delayed-alert recovery) | doc 09 | NOT TESTED |
| 11 | DNS/SSL cut-over with explicit owner authorisation | doc 13 | NOT AUTHORISED |
| 12 | SEO checks after the switch (no noindex, canonical host, sitemap) | doc 13 §4 | NOT TESTED |
| 13 | Owner walkthrough + first genuine COD order | doc 15 | NOT STARTED |
| 14 | Rollback ready (Vercel kept 14 days, zone export saved) | doc 14 | prepared; zone export NOT DONE |

**Label:** `READY FOR OWNER APPROVAL — NOT YET LIVE-COMMERCE CERTIFIED`. This applies to the code changes only; the
Hostinger production itself is not ready.
