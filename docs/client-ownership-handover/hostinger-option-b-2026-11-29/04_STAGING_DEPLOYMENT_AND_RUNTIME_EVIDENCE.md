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

- After these two failures nothing ran on the site (Hostinger's "Coming soon" page) until the path B deploys in §6.
- **Update 2026-11-29 23:11 UTC:** the app now runs on staging, deployed by path B (prebuilt, no build on the
  server). See §6.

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

**Result: PASS — 305 passed, 0 failed, 0 flaky, 0 skipped, 0 not run (1.2 h, uninterrupted).**

| Item | Value |
|---|---|
| Build | `next build --webpack` with WASM SWC forced (`NEXT_TEST_WASM=1`), the Hostinger path, on Windows |
| Code | branch at `d35bf48` (all source fixes; later commits only touch the packaging script and docs) |
| Database | fresh local reset (all local migrations), seeded fixture; fake Resend on :4599 |
| Run | 2026-11-29 20:40:34 → 21:51:11 UTC, `playwright.isolated.config.ts`, every spec in `tests/e2e-isolated` |
| Re-runs needed | none |

The run rewrote 40 tracked `docs/evidence/*` screenshots; they were restored from Git (not part of any commit).

**What this does and does not prove:** the Hostinger-style build is functionally identical to the Vercel build on
every tested journey (storefront, cart, COD order with the local fixture, admin, roles, theme, notifications with a
fake provider). It does **not** prove anything about Hostinger's own runtime (doc 04 §4).

## 6. Hostinger staging deploy by path B (prebuilt standalone), 2026-11-29

**Result: PASS — the full Next.js app runs on the client's Hostinger plan** at
`https://jovial-lightcyan-crab-43.hostingersite.com`. It is **staging only**: read-only, noindex, no secrets.
Production is still on Vercel.

### 6.1 How it was deployed (supported API only)

| Step | Mechanism | Detail |
|---|---|---|
| Build | off-server, `almalinux:8` container (glibc 2.28, 2 CPU / 3 GB cap), Node 22.23.5, `npm ci` from the lockfile (sha256 `fed72e58…f355`), `NEXT_OUTPUT=standalone npm run build:hostinger` | 363–391 s per build |
| Package | `scripts/hostinger/package-standalone.mjs` | bundle in `./app`, 2-line `server.js`, dependency-free `package.json` with a no-op `build` script, `MANIFEST.json` (per-file sha256) |
| Upload | `hostinger hosting files generate-upload-url` + TUS upload of the zip | 19.3 MB in about 4 s |
| Deploy | `hostinger hosting nodejs start-build --source-type archive --app-type other --entry-file server.js --build-script build` | Hostinger's own pipeline: extract → `npm install` → `npm run build` → publish a versioned release → restart |

**Why the bundle sits in `./app`:** Hostinger always runs `npm install` on the uploaded source. Tested locally: with a
dependency-free `package.json`, npm prunes `./node_modules` as extraneous (it removed `next`, `react` and 19 others).
`hostinger up` cannot be used either: its packer leaves out every `node_modules` folder (dry run: 792 of 2,804 files).

### 6.2 Deployments

| # | Commit | Zip sha256 | Hostinger build | Pipeline time | Result |
|---|---|---|---|---|---|
| 1 | `0fb971a` | `a5cf3363…6414` (19,324,328 B) | 23:11:40 UTC | 9.2 s (install 2.6 s, "build" 2.7 s) | running; mega menu empty (see 6.4) |
| 2 | `db8a5b2` | `810e7a62…e314` (19,349,262 B; tree `bf4925e3…1130`) | 23:39:03 UTC | 8.9 s (install 2.1 s, "build" 1.8 s) | **current**, all checks below |

Hostinger's install step printed "up to date, audited 1 package": nothing was downloaded or compiled on the shared
server. Runtime log: `Next.js 16.4.5`, `Ready`, listening on Hostinger's port 3000, no errors. Hostinger keeps each
deploy as a numbered release and switches "current" (rollback, doc 14).

### 6.3 Checks on the real staging site (after deploy 2)

| Area | Check | Result |
|---|---|---|
| SSR | `/`, `/collections/all`, `/search?q=dell`, `/cart`, `/compare`, `/guides`, `/pages/faq`, `/collections/chromebooks`, `/track-order`, `/admin/login`, a PDP | all 200, TTFB 0.35–0.51 s from the workstation |
| Hydration | `window.next.router` present, no console errors | PASS |
| Home | one footer, map once and after it, 44 product links, one H1, WhatsApp button, no horizontal overflow (1024 and 375 px) | PASS |
| Mega menu | opens, 458 px, 8 links (same as production) | PASS (after the fix in 6.4) |
| Collection | 24 cards; first photo eager + high priority; sort changes the URL and the order | PASS |
| PDP | gallery (8 photos, 3 thumbs), variant controls, add to cart → header "1 item"; cart page lists it | PASS |
| Checkout | "checkout is not open yet"; `/api/contact` → 503 `preview_read_only` | PASS (read-only) |
| Images | `/_next/image` local and Shopify sources → AVIF (and WebP) via sharp on Hostinger, 0.35–0.61 s | PASS |
| Admin | `/admin/orders` → 307 `/admin/login`; admin API anonymous → 401 | PASS |
| Origin | forged `Origin` → 403; forged `Origin` + `X-Forwarded-Host` → 403 | PASS |
| Cron | no auth / bad bearer → 503 (`CRON_SECRET` deliberately unset on staging) | PASS (fail-closed) |
| Errors | unknown URL → 404 | PASS |
| Indexing | `X-Robots-Tag: noindex`, `<meta name=robots content="noindex, follow">`; canonical = staging URL | PASS. Note: Hostinger's CDN serves its **own** `robots.txt` on the temporary subdomain (`Googlebot Disallow: /`), not the app's. Recheck on the real domain at cut-over. |
| Small load | 4 parallel × 5 rounds (20 requests, dynamic pages) | 20/20 × 200, average TTFB 0.44 s, max 0.49 s |
| Headers | `nosniff`, `SAMEORIGIN`, referrer and permissions policies; served through `hcdn` | PASS |

### 6.4 Defect found on staging and fixed (`db8a5b2`)

Deploy 1 showed **no mega menu** and a product count of 0. The cause was `loadChrome` in
`src/app/(storefront)/layout.tsx`. It awaited `getActiveAutomaticDiscount()` (a service-role read) inside
`Promise.all` without a catch, so a failed campaign read emptied the whole header data. Staging has no service-role key
by design, so the read always fails there. On production the same failure would blank the menu.

The fix treats the campaign as optional, as the home and PDP pages already did. It was reproduced locally with the
deployed bundle (`totalCount: 0`), fixed (`226`), and redeployed.

### 6.5 Limits of this staging evidence

- **Published merchant content is not visible on staging.** About 14 server readers (published homepage, navigation,
  SEO defaults, social proof, contact, store settings, …) use the service-role client. Without the key, staging shows
  V5 defaults. Content parity can only be proven on Hostinger production, during cut-over acceptance (doc 15).
- **Admin sign-in and every write path were not exercised on Hostinger:** staging is read-only on purpose. They are
  proven off-server (39/39 auth specs on the standalone bundle, 305/305 suite).
- **Resource use on the account (CPU, RAM, processes) is NOT TESTED:** hPanel needs the owner's sign-in. The
  substitute evidence is in doc 19 §6.
- TTFB was measured from the workstation, not from Pakistan.
