# 00 — Option B executive status (2026-11-30)

**Option B:** move the Laptops HUB Next.js app from Vercel to the client's Hostinger Unlimited Web Hosting. It keeps
the **same** Supabase project `xvmmjkrkgznnakcobmww`, which the owner will transfer personally.

## Decision today: CONDITIONAL — not production-ready, not ruled out

| Question | Answer | Evidence |
|---|---|---|
| Can Next.js 16 build for this Hostinger server? | **Yes, with fixes.** The server's glibc 2.28 breaks native SWC and Turbopack. A webpack + WASM build works after 6 code fixes (all on the branch, both build paths verified). | doc 03 |
| Does the app run on that platform? | **Yes, off-server proof.** In an AlmaLinux 8 (glibc 2.28) container capped like the plan, the build, SSR, APIs, admin redirect, sharp image optimisation and security guards all work. A prebuilt standalone `server.js` runs with no `npm install`. | docs 03, 04, 11 |
| Has it run on Hostinger itself? | **No.** Both Hostinger staging builds (2026-11-29) failed before the fixes. No build has run since. | doc 04 |
| Is the shared plan safe for the CRM and easequran.org? | **Unknown.** Both sites were slow or unreachable from the workstation 16:33–17:11 UTC, after the builds had ended. The cause is unknown until hPanel's resource graphs are reviewed. | doc 19 |
| Is another Hostinger build allowed? | **Not yet.** First the owner shares hPanel → Resource usage for Nov 29 16:00–17:30 UTC. If clear, **one** deploy by path B (prebuilt artifact, no server build). | doc 19 §5, doc 18 D-B1/B2 |
| Classification (mandate §6) | **B: technically possible, risk not yet proven acceptable.** Becomes A only if a path B staging deploy plus 24 h of hPanel graphs show headroom and no CRM impact. Becomes C if the graphs show limits hit during builds and path B is refused by Hostinger. | — |

## What was done (branch `migration/hostinger-option-b-2026-11-29`, local, not pushed)

| Commit | Change |
|---|---|
| `9b01c1d` | production-write identity for self-hosting: `APP_DEPLOY_ENV=production` + https `SITE_URL` on www/apex only |
| `6bfb562` | docs 01, 05–08, 14 |
| `86b98da` | webpack/WASM-compatible build: explicit `@after` pages (fixes admin pages dropped by strict route matching), pure CSS-module selectors, unexported PDP helper, `next.config.mjs`, `build:hostinger` |
| `fe93b22` | origin check pinned to `SITE_URL` on self-hosted deployments (forged `X-Forwarded-Host` now 403) |
| `acaaf4f` | opt-in `NEXT_OUTPUT=standalone` for off-server artifacts |
| (this commit) | `scripts/hostinger/package-standalone.mjs`; docs 00, 02–04, 09–13, 15–19; doc 38 committed |

**Not done (by rule):**
- no Supabase transfer request;
- no DNS change;
- no production env change;
- no production data write;
- no customer email;
- Al Hafiz untouched.

## Next three steps

1. **Owner:** sign in to hPanel and open **Resource usage** for 2026-11-29 16:00–17:30 UTC (doc 19 §4).
2. If clear, engineering does **one** staging deploy by path B, with CRM/easequran/control monitoring and live hPanel
   watching. Then the staging checks: doc 04 §4, doc 11 §5, doc 12 §3.
3. Owner decision D-B3 (doc 18): Hostinger shared, Vercel Pro on a client team, or a Hostinger VPS.
