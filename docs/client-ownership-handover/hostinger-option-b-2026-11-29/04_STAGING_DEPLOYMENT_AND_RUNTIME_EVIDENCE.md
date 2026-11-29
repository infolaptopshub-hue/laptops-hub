# 04 — Staging deployment and runtime evidence

## 1. Hostinger staging website (real account)

**Website:** `jovial-lightcyan-crab-43.hostingersite.com`. It is a temporary free subdomain, created
2026-11-29 16:22 UTC on the existing plan at no cost.

**Configuration (names only, doc 05):**
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`: production project, **anon role verified** before
  upload;
- `SITE_URL`: the staging URL;
- `SITE_PRELAUNCH=1`;
- `APP_DEPLOY_ENV=staging`;
- `MERCHANT_MUTATIONS_DISABLED=1`;
- `THEME_PUBLISH_DISABLED=1`;
- `NEXT_TELEMETRY_DISABLED=1`.

**Not set:** service-role key, Resend key, cron secret, COD flags. The env file used to send these values was deleted
straight after upload.

**Uploaded source:** `git archive` of the branch, without `docs/` and `tests/`. 558 files; no env file, no
`node_modules`.

| Build | UTC | Result | Cause |
|---|---|---|---|
| 1 (`npm run build`, Turbopack) | 16:23:44 → 16:24:57 | **FAILED** | native SWC: `GLIBC_2.29 not found`; WASM fallback could not load `next.config.ts` |
| 2 (`next build --webpack`, config `.mjs`; archive-only experiment) | 16:26:29 → 16:27:53 | **FAILED** | `UnmatchedAppPagesError` (40 admin pages) |

- **Nothing is running on the staging site.** No build ever succeeded, so no app was started.
- **No further Hostinger build has run since**: hard stop pending doc 19.

## 2. Off-server reproduction (instead of more builds on the shared server)

| Environment | What ran | Result |
|---|---|---|
| Windows, Turbopack (Vercel path) | `next build` | **PASS** (before and after every change) |
| Windows, webpack | `next build --webpack` | reproduced build 2's exact error; **PASS** after fixes B4–B6 (doc 03) |
| Windows, webpack + forced WASM SWC (`NEXT_TEST_WASM=1`) | `next build --webpack` | **PASS** (51–77 s) |
| **AlmaLinux 8 (glibc 2.28), 2 CPU / 3 GB cap, Node 22.23.5** | `npm ci`; `npm run build:hostinger` | native SWC fails exactly as on Hostinger; WASM build **PASS** (6 m 30 s – 8 m 32 s, about 1.0 GB peak) |
| same container | `next start` + HTTP checks | **PASS**: SSR, admin redirect, 404, cron guard, sharp AVIF, security headers, guards (doc 03 §3, doc 11) |
| **fresh AlmaLinux 8, Node only, no `npm install`** | the `standalone` bundle (`node server.js`) | **PASS**: same checks; 366 MB, 14 tasks |

## 3. Browser tests on these builds (isolated local Supabase; no production data)

| Spec | Build | Result |
|---|---|---|
| `after-slot-navigation` (new, 13 tests: the 15 route checks the mandate lists) | Turbopack | **13/13** |
| same | webpack + WASM (Windows) | **13/13** |
| same | glibc 2.28 `next start` | **12/13**: staff preview test cannot sign in (the browser cannot resolve `host.docker.internal`, the Supabase URL baked into that test build) |
| same, without the staff test | glibc 2.28 standalone `server.js` | **12/12** |
| `ui-map-header-compositing`, `p1-store-testimonials-map`, `ui-responsive-cross-route`, `mega-menu-responsive`, `p1-theme-ordering-preview`, `perf-collection-lcp-priority` | webpack + WASM (Windows) | **42/42** |
| Full isolated suite (about 292 tests) | webpack + WASM | see §5 |

**What `after-slot-navigation` covers:**
- direct loads of home, collection, PDP, search and cart;
- the anonymous preview is a 404;
- an unknown URL is a 404;
- admin login loads;
- client-side home → collection → home → PDP → home, with a check that it **stayed client-side**;
- collection → home;
- phone back/forward;
- the sticky header after scrolling;
- staff preview ↔ homepage;
- the map exactly once and **after the single footer** wherever it is expected, and nowhere else.

## 4. What is still NOT proven on Hostinger itself

- A successful build on Hostinger (path A) or an accepted standalone upload (path B).
- The Node process under LiteSpeed/Passenger: the `PORT` hand-off, `X-Forwarded-*` from Hostinger's proxy, and
  whether `www` and the apex run as two processes (Hostinger docs say they do).
- Real resource use on the account: CPU, memory, NPROC, entry processes during build and under traffic.
- The cron job, SSL on a custom domain, and time to first byte from Pakistan.

**Next step (if doc 19 allows it):** one staging deploy, **path B** (no build on the server):
1. Build `NEXT_OUTPUT=standalone npm run build:hostinger` in the `almalinux:8` container, with the **staging** public
   env.
2. Run `node scripts/hostinger/package-standalone.mjs` to assemble the deploy folder.
3. `hostinger up .hostinger-deploy --domain jovial-lightcyan-crab-43.hostingersite.com --type nodejs --app-type other
   --entry-file server.js` (no build script).
4. Monitor the CRM, easequran.org and a control site throughout.

## 5. Full isolated regression suite on the Hostinger-style build

**Result: (filled in when the run finishes; see the final report).**
