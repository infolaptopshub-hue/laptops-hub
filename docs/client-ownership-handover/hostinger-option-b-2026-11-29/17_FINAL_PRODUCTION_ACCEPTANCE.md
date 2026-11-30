# 17 — Final production acceptance (Option B)

**Status: NOT ACCEPTED.**
- Production is still on Vercel; nothing has been cut over.
- This page is the checklist that must be all PASS before Hostinger production is declared live.

| # | Gate | Evidence required | Status 2026-11-30 |
|---|---|---|---|
| 0 | `main` builds (hotfix PR #118) and PR #117 reviewed | CI `quality` + Vercel deploy green on `main` | **PASS** for `main`: #118 merged 2026-11-30 (`e2f07e2`), CI `quality` + Vercel production deploy green, production smoke test 200s. #117 still a draft. |
| 1 | Shared-hosting incident resolved | doc 19: hPanel graphs reviewed, decision recorded | **BLOCKED**: owner hPanel sign-in |
| 2 | Hostinger build/runtime compatibility | doc 03: B1–B8 fixed; glibc 2.28 container build + runtime + standalone pass | **PASS (off-server)** |
| 3 | Staging deploy on Hostinger serves the app | doc 04 §6 | **PASS (staging, read-only)**: path B, 2026-11-29, `db8a5b2` |
| 4 | Staging resource use acceptable (24 h, hPanel) and CRM/easequran unaffected | doc 20, doc 12 §3, doc 19 §7 | **PARTIAL**: hPanel peaks far below limits (CPU 5 %, 169 MB, 21 processes); gentle load 207/207 OK, CRM unaffected; faults/EP not shown; commercial peak unproven (doc 20 §5) |
| 5 | Full regression suite on the Hostinger-style build | doc 04 §5 | **PASS (off-server)**: 305/305 on the webpack + WASM build, 2026-11-29 UTC |
| 6 | Security (write identity, origin pinning, guards) | doc 11 | **PASS** (unit, glibc 2.28 runtime, Hostinger staging §4b). Proxy measured 2026-11-30 (§7): XFF spoofing, missing HSTS and missing apex redirect **fixed with tests**. Production re-check (doc 21 §3.4) NOT TESTED. |
| 7 | Supabase transferred by the owner, then verified | docs 06, 07 | NOT STARTED (owner; after gate 3) |
| 8 | Backup taken on transfer day, restore-verified | doc 06 §3, §3.1 | procedure **rehearsed PASS 2026-11-30** (local full round trip, production schema restore); the real backup NOT STARTED (transfer day) |
| 9 | Hostinger cron primary + GitHub monitor, 15-point matrix | doc 08 §4, §5 | NOT TESTED on Hostinger; GitHub keepalive + retry green on `main` 2026-11-30; order of change in §5 |
| 10 | Notifications from Hostinger (send test, delayed-alert recovery) | doc 09 | NOT TESTED |
| 11 | DNS/SSL cut-over with explicit owner authorisation | doc 13 | NOT AUTHORISED |
| 12 | SEO checks after the switch (no noindex, canonical host, sitemap) | doc 13 §4 | NOT TESTED |
| 13 | Owner walkthrough + first genuine COD order | doc 15 | NOT STARTED |
| 14 | Rollback ready (Vercel kept 14 days, zone export saved) | doc 14 | prepared (path B re-deploy, write kill-switch, TLS rollback trigger); read-only DNS snapshot in doc 13 §1; full zone export NOT DONE (owner, Vercel dashboard) |

**Label:** `READY FOR OWNER APPROVAL — NOT YET LIVE-COMMERCE CERTIFIED`. This applies to the code changes only; the
Hostinger production itself is not ready.
