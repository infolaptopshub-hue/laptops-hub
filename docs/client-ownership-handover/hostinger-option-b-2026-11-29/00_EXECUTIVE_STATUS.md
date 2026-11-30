# 00 — Option B executive status (updated 2026-11-30, final-launch mandate)

> **Current state lives in doc 22 (execution ledger): phases, blocker register, 40-gate matrix, owner package.**
> Verdict: **NO-GO** until the owner items in doc 22 §4 are done. No code blocker remains.

> **2026-11-30 continuation (readiness): verdict NO-GO for production cut-over; engineering items closed.**
> - **Hostinger proxy measured on staging** (doc 11 §7). Three real gaps fixed with regression tests:
>   - rate-limit key spoofable through `X-Forwarded-For` (Hostinger appends; first entry is client-chosen) →
>     `client-ip.ts` (`X-Real-IP`, then last entry; Vercel unchanged);
>   - no HSTS from Hostinger → sent by the app on self-hosted production;
>   - no apex → www redirect off Vercel → 308 by the app on self-hosted production (`canonical-host.ts`).
> - **Backup restore rehearsed: PASS** (doc 06 §3.1): full roles+schema+data round trip on the local fixture DB
>   (row counts identical on 61 tables), and the production schema (read-only dump, no rows) restored cleanly.
> - **Keepalive/notifications:** GitHub schedulers green; retire-Vercel-last order in doc 08 §5.
> - **DNS:** read-only snapshot and a new SSL/HSTS ordering risk in doc 13 §1, §2.6.
> - **Capacity: still INSUFFICIENT EVIDENCE** (hPanel needs the owner's sign-in; doc 20).

> **2026-11-30 review pass:**
> - **`main` does not build** since `220231a` (`next build --webpack`; CI `quality` and the Vercel production deploy failed; production still serves the previous deploy).
>   - Hotfix **PR #118** (one line, the tree identical to `efaa0b5`) was **merged 2026-11-30** as `e2f07e2`. `main` CI and the Vercel production deploy are green; the read-only production smoke test passed. #117 now keeps `next build` for Vercel and `build:hostinger` for Hostinger.
>   - #117 stays a draft for full review.
> - **Security review of #117: PASS after one fix** (`82f087a`, origin check fails closed when `SITE_URL` is missing; doc 11 §6).
> - **Capacity: UNVERIFIED**; owner checklist in doc 20.
> - **Production runbook:** doc 21.

**Option B:** move the Laptops HUB Next.js app from Vercel to the client's Hostinger Unlimited Web Hosting. It keeps
the **same** Supabase project `xvmmjkrkgznnakcobmww`, which the owner will transfer personally.

## Decision today: CONDITIONAL (class B), now with a working Hostinger staging site

| Question | Answer | Evidence |
|---|---|---|
| Can Next.js 16 build for this Hostinger server? | **Yes, off-server.** The server's glibc 2.28 breaks native SWC and Turbopack. A webpack + WASM build in an AlmaLinux 8 container works after 6 code fixes. | doc 03 |
| Is the Hostinger-style build functionally identical? | **Yes.** The full isolated suite passed 305/305, uninterrupted. The auth specs passed 39/39 against the standalone bundle. | doc 04 §5, doc 11 §4b |
| Does the app run **on Hostinger**? | **Yes, on staging** (`jovial-lightcyan-crab-43.hostingersite.com`, read-only, noindex). Deployed as a prebuilt bundle through Hostinger's own API, with a 9 s pipeline and no compile on the server. SSR, hydration, menus, collection, PDP, cart, search, images (sharp → AVIF), admin redirect, origin guards and the read-only guard are all verified on the real site. | doc 04 §6 |
| Did deploying affect the CRM or easequran.org? | **No visible effect.** 181 samples each over 21:54–23:40 UTC: 0 failures, CRM average 1.08 s (max 1.54 s), easequran.org average 0.97 s, unchanged during both deploys. | doc 19 §7 |
| Is the earlier slowdown (16:33–17:11 UTC) explained? | **No.** hPanel graphs still need the owner's sign-in; the cause stays UNKNOWN. | doc 19 |
| Is account headroom (CPU/RAM/processes) proven? | **No.** That needs hPanel, ideally over 24 h with the staging app running. | doc 12, doc 17 gate 4 |
| Is production cut-over safe today? | **No.** These gates are still open: graphs (owner), the production host decision (D-B3), the Supabase transfer and backup, production env with the server key, cron, DNS authorisation, and owner acceptance. | doc 17 |
| Classification | **B: technically proven on Hostinger, operational risk not yet proven acceptable.** It becomes **A** after the owner's hPanel review shows headroom with the staging app running and a 24 h quiet period. It becomes **C** if the graphs show the account at its limits. | — |

## Branch `migration/hostinger-option-b-2026-11-29` (pushed; draft PR #117)

| Commit | Change |
|---|---|
| `9b01c1d` | production-write identity for self-hosting: `APP_DEPLOY_ENV=production` + https `SITE_URL` on www/apex only |
| `6bfb562` | docs 01, 05–08, 14 |
| `86b98da` | webpack/WASM-compatible build: explicit `@after` pages, pure CSS-module selectors, unexported PDP helper, `next.config.mjs`, `build:hostinger` |
| `fe93b22` | origin check pinned to `SITE_URL` on self-hosted deployments (forged `X-Forwarded-Host` → 403) |
| `acaaf4f` | opt-in `NEXT_OUTPUT=standalone` |
| `d35bf48` | docs 00, 02–04, 09–13, 15–19; standalone packaging script |
| `927debf` | bundle in `./app` so it survives Hostinger's mandatory `npm install`; `MANIFEST.json`; stricter bans |
| `0fb971a` | no-op `build` script (Hostinger's API requires one) |
| `db8a5b2` | **storefront fix found on staging:** a failed campaign read no longer empties the mega menu |
| `4d01681` | docs updated with the staging evidence |
| `4e40e22` | merge of `origin/main` (`220231a`, build script uses webpack) |
| `82f087a` | security review fix: origin check fails closed without `SITE_URL` |
| `a65c8ed`…`d9ba041` | docs 20 (hPanel checklist), 21 (production runbook), doc 11 §6 (security review); merge of `main` after #118 |
| `a0ea1ae` | proxy-aware visitor IP, HSTS for self-hosted production, `deploy-archive.mjs`, `build-in-el8.sh` |
| `1e9f80e` | LF line endings for shell scripts |
| (next commit) | apex → www redirect on self-hosted production; restore rehearsal, DNS/rollback/cron docs |

**Deployed on staging:** `db8a5b2`. Zip sha256 `810e7a62783098e5478a6ed7e383114f839d4e668c1d505aa1e8c6225df1e314`
(19,349,262 bytes), tree sha256 `bf4925e3…1130`, Next 16.4.5, built on Node 22.23.5 / linux-x64 / glibc 2.28.

**Not done (by rule):**
- no Supabase transfer request;
- no DNS change;
- no production env change;
- no production data write;
- no customer email;
- no build on the shared server (path A stays forbidden);
- Al Hafiz untouched.

## Next steps

1. **Owner:** sign in to hPanel → Resource usage. Share the 2026-11-29 16:00–17:30 UTC view (doc 19 §4), and the
   current view with the staging app running.
2. Leave staging running 24 h; engineering keeps the light monitor (doc 19 §7) and re-reads `runtime-logs`.
3. **Owner decision D-B3** (doc 18): Hostinger shared, Vercel Pro on a client team, or a Hostinger VPS.
4. If Hostinger: production preparation (docs 05–09, 13). That means the env with the server key, a cron plan,
   Supabase transfer by the owner with a backup, then a DNS cut-over **only** with written authorisation.
