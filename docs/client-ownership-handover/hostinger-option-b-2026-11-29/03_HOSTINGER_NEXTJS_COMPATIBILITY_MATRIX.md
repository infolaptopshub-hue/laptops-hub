# 03 — Hostinger × Next.js 16 compatibility matrix

## 1. Method

- **Server facts** come from the real Hostinger account:
  - two failed staging builds on 2026-11-29 (logs quoted below);
  - `hosting php info` for the server's OS.
- **Everything after that** was reproduced and fixed **off the shared server**:
  - **Windows workstation:** the Turbopack and webpack builds, plus webpack with WASM SWC forced by
    `NEXT_TEST_WASM=1`.
  - **AlmaLinux 8 container:** the same glibc 2.28 as Hostinger's CloudLinux 8, capped at 2 CPU / 3 GB like the
    plan. Node 22.23.5 from nodejs.org.
- **No further build ran on Hostinger** (doc 19).

## 2. Blockers found and how each was fixed

| # | Blocker | Evidence | Fix (branch `migration/hostinger-option-b-2026-11-29`) | Verified |
|---|---|---|---|---|
| B1 | **Native SWC cannot load** (server glibc 2.28; SWC needs 2.29) | Hostinger build 1: `/lib64/libm.so.6: version 'GLIBC_2.29' not found`. Same error in the AlmaLinux 8 container. | Not fixable on shared hosting (no root, no glibc upgrade). Next falls back to **WASM SWC** by itself. | container: native load FAILED, WASM build OK |
| B2 | **Turbopack has no WASM fallback** (Next 16 builds with Turbopack by default) | Hostinger: ["Next.js 16.3.3 and newer … building with webpack is required"](https://www.hostinger.com/support/how-to-fix-next-js-16-turbopack-build-errors-on-hostinger/) | `build:hostinger` script = `next build --webpack`. `build` (Vercel) is unchanged. | Turbopack build still passes (Vercel path); webpack + WASM passes |
| B3 | **`next.config.ts` failed under WASM on Hostinger** (`ERR_MODULE_NOT_FOUND … next.config.compiled.js`) | Hostinger build 1 log | `next.config.ts` → `next.config.mjs`, same settings, JSDoc-typed | loads in 23–54 ms on all paths; Hostinger build 2 got past it |
| B4 | **Strict route matching (webpack) dropped every admin page** (`UnmatchedAppPagesError`, 40 `/admin/*` pages) | Hostinger build 2; reproduced locally with `next build --webpack` | **Root cause:** the storefront slot catch-all `(storefront)/@after/[...rest]` has base path `/`, so Next attached it to `/admin/*`. The strict pass then found no `(storefront)` page or default for `children` there and removed the whole route. **Fix:** the root catch-all is replaced by one empty `@after` page per storefront route (17 one-line files re-exporting `NoAfterFooter`). The map behaviour is unchanged. `deprecated.looseRouteMatching` was **not** used. | unit `after-slot-coverage`; e2e `after-slot-navigation` (13 tests) |
| B5 | **Webpack css-loader rejects non-"pure" CSS-module selectors** (`store-map.module.css`: `:global(body:has([data-map-reveal="on"])) …`) | local webpack build | Selectors now read `:global(body):has(.section[data-map-reveal="on"]) …`. `data-map-reveal` only ever appears on that `.section` element, so they match the same pages. | map reveal specs pass on the WASM build |
| B6 | **Webpack page type check** rejected a non-page export (`export async function load` in the PDP page) | local webpack build | `load` is no longer exported; nothing imported it | both builds pass |
| B7 | **Writes refused off Vercel** (write guard only trusted `VERCEL_ENV=production`) | code review | Explicit, hostname-locked marker: `APP_DEPLOY_ENV=production` + https `SITE_URL` on `www.laptopshub.pk`/`laptopshub.pk` (doc 05 §2) | 14 negative/positive unit cases |
| B8 | **Origin check trusted `X-Forwarded-Host`** (a forged header could pass the CSRF origin check; a staff session was still required) | glibc 2.28 runtime test: forged header → 401 instead of 403 | With `APP_DEPLOY_ENV` set, "this site" = the `SITE_URL` host only. Vercel unchanged. | unit cases; runtime: forged header now **403** |

## 3. Runtime capabilities on glibc 2.28 (container, staging configuration)

| Capability | Result | Notes |
|---|---|---|
| `next start` (Node 22) | **PASS** | about 200 MB RSS after light traffic |
| SSR pages (home, collection, search, cart, PDP, sitemap, robots, 404) | **PASS** | 200 (404 for unknown); time to first byte 0.03–0.72 s locally |
| Middleware/proxy (admin redirect, cross-site guard) | **PASS** | `/admin/orders` → 307 login; cross-origin admin POST → 403 |
| API routes (contact, COD, reviews, order lookup, cron) | **PASS** (staging: refused by design) | 503 `preview_read_only`; cron 503 `cron_disabled` (no secret) |
| `sharp` 0.35.5 image optimisation (`/_next/image`) | **PASS** | prebuilt `@img/sharp-linux-x64` loads on glibc 2.28; AVIF from a local asset (0.48 s) and a Shopify photo (3.4 s cold) |
| Security headers | **PASS** | nosniff, SAMEORIGIN, Referrer-Policy, Permissions-Policy; no `X-Powered-By` |
| Browser staff sign-in against the container | **NOT TESTED there** | Harness limit: the browser on the workstation cannot resolve `host.docker.internal`, the Supabase URL baked into that build. The same flow passes on the local WASM build. |
| `after()` post-response work | **Expected PASS** (one long-running Node process) | Hostinger stops "always-running workers" on deploy or restart. The outbox and cron recover it (doc 08 §3). |
| Inbound WebSockets / Edge runtime / Vercel KV | not used by Laptops HUB | — |
| Request limit 120 s | not reached | longest route is the cron, at seconds |

## 4. Build cost (why building ON the shared server is the risk)

| Step | Container (2 CPU / 3 GB cap) | Hostinger (2026-11-29) |
|---|---|---|
| `npm ci` | 1 min 24 s, 310 MB peak | about 60 s per build |
| `next build --webpack` (WASM SWC) | **6 min 30 s – 7 min 14 s, about 1.0 GB peak RSS, about 150% CPU** | never reached completion (failed earlier) |
| Output | `node_modules` 583 MB (about 25k files); `.next` 396 MB | — |

Hostinger says builds run "with separate, higher resource limits than the running app", but **on the same server**
(build paths are under the account's home directory). Whether a 7-minute WASM build affects the CRM is exactly what
doc 19 must answer from hPanel's graphs.

## 5. Two ways to deploy, both documented by Hostinger

| Path | How | Shared-server cost | Status |
|---|---|---|---|
| **A. Build on Hostinger** (standard) | upload source; framework "Next.js"; build command `npm run build:hostinger`; output `.next` | about 8–9 min of `npm ci` + WASM build on the shared server **on every deploy** | ready; **blocked** by doc 19 until hPanel graphs are reviewed |
| **B. Build off-server, deploy the result** | build `NEXT_OUTPUT=standalone npm run build:hostinger` on Linux glibc ≤ 2.28 (the AlmaLinux 8 container, or a CI runner with that image). Package with `scripts/hostinger/package-standalone.mjs` (bundle in `./app`, no-op build script) and deploy as app type **"other"**, entry file **`server.js`**. [Hostinger documents this type.](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/) | no build on the server; **9 s pipeline** measured | **PASS on Hostinger (staging), 2026-11-29**: doc 04 §6. Exact mechanism: upload a zip through `hosting files generate-upload-url` (TUS), then `hosting nodejs start-build --source-type archive --app-type other --entry-file server.js --build-script build`. The bundle must keep its modules in `./app` (Hostinger always runs `npm install`, which prunes a root `node_modules`); `hostinger up` cannot ship it (its packer drops `node_modules`). |

**Native modules in path B:** build on Linux x64 glibc **≤ 2.28**, so `sharp`'s prebuilt Linux binary is the one
traced into the bundle. A Windows- or macOS-built bundle would carry the wrong binaries and must never be uploaded.
