# 11 — Security and role tests (Option B)

## 1. Production-write identity (write guard, `src/lib/security/merchant-write-guard.ts`)

**Rule:** writes to production Supabase `xvmmjkrkgznnakcobmww` are allowed only for:
- Vercel production (`VERCEL_ENV=production`), as before; or
- the self-hosted production deployment, which needs **all** of these:
  - no `VERCEL` or `VERCEL_ENV`;
  - `APP_DEPLOY_ENV=production`;
  - `SITE_URL` exactly `https://www.laptopshub.pk` or `https://laptopshub.pk`.

`MERCHANT_MUTATIONS_DISABLED=1` always wins. **No header is used for this decision.**

**`tests/unit/merchant-write-guard.test.ts`: PASS.**

| Case | Expected | Result |
|---|---|---|
| no marker (staging default) | refused | PASS |
| marker + `https://www.laptopshub.pk` / apex / upper case | allowed | PASS |
| marker copied to a staging subdomain | refused | PASS |
| lookalike host `www.laptopshub.pk.evil.example` | refused | PASS |
| `http://` instead of `https://` | refused | PASS |
| `https://app.laptopshub.pk` (CRM) | refused | PASS |
| marker without `SITE_URL` | refused | PASS |
| wrong marker (`staging`) with the production URL | refused | PASS |
| Vercel preview carrying the marker | refused | PASS |
| `MERCHANT_MUTATIONS_DISABLED=1` with a valid marker | refused | PASS |
| wrong Supabase project | production rules do not apply (unknown remote → refused) | PASS (existing cases) |
| local loopback URL with production keys (tunnel) | refused | PASS (existing cases) |

## 2. Origin (CSRF) check, `isCrossSite`

**Change:**
- With `APP_DEPLOY_ENV` set, "this site" is **only** the `SITE_URL` host.
- `Host` and `X-Forwarded-Host` are no longer trusted.
- Vercel and local behaviour are unchanged (no marker).

**`tests/unit/admin-origin.test.ts`: PASS.** It covers:
- own origin behind a proxy → allowed;
- forged `X-Forwarded-Host` → refused;
- the internal origin `127.0.0.1` → refused;
- apex vs `www` → refused;
- the staging own origin → allowed;
- a production origin sent to staging → refused;
- legacy behaviour without the marker.

## 3. Runtime checks (glibc 2.28 container and standalone bundle, staging configuration)

| Check | Expected | Result |
|---|---|---|
| `POST /api/contact`, same origin | 503 `preview_read_only` | **PASS** |
| `POST /api/checkout/cod`, same origin | 503 `preview_read_only` | **PASS** |
| `POST /api/reviews`, same origin | 503 | **PASS** |
| `POST /api/admin/products/bulk`, `Origin: https://evil.example` | 403 `forbidden_origin` | **PASS** |
| same, plus forged `X-Forwarded-Host: evil.example` | 403 | **PASS after the fix** (was 401 before: origin passed, sign-in still required) |
| admin write, own origin, no session | 401 `unauthenticated` | **PASS** |
| admin write, no Origin, no session | 401 | **PASS** |
| `POST /api/orders/lookup` cross-origin | 403 | **PASS** |
| `GET /admin/orders` anonymous | 307 → login | **PASS** |
| `/api/cron/*` without a secret configured | 503 `cron_disabled` | **PASS** |
| `/preview/homepage` anonymous | 404 | **PASS** (e2e) |
| security headers | nosniff, SAMEORIGIN, Referrer-Policy, Permissions-Policy; no `X-Powered-By` | **PASS** |
| standalone bundle contains no env or key files | refused by `package-standalone.mjs` | **PASS** (bundle inspected; the script refuses env files) |

## 4. Roles

**Staff roles are unchanged by Option B:** owner, admin, editor, staff, viewer; RLS and server checks.
- The full isolated suite covers them (role specs `p0-*`, `staff-*`, `p1-*`).
- Result on the Hostinger-style build: doc 04 §5.

## 4b. On Hostinger itself (staging, 2026-11-29, doc 04 §6.3)

| Check | Result |
|---|---|
| Forged `Origin` on an origin-checked admin API | 403 |
| Forged `Origin` + forged `X-Forwarded-Host` | 403 (pinned to `SITE_URL` because `APP_DEPLOY_ENV` is set) |
| Anonymous `/admin/orders`; anonymous admin API | 307 to login; 401 |
| Contact write from the site's own origin | 503 `preview_read_only` (staging cannot write) |
| Cron without, or with a wrong, bearer | 503 `cron_disabled` (no `CRON_SECRET` on staging) |
| Deployed bundle | content scan: no service-role JWT, no private key, none of the server secret values (doc 04 §6.1) |

**Off-server auth, closing the earlier harness gap:** 39/39 specs against the standalone bundle in a fresh AlmaLinux 8
container. They cover:
- staff sign-in, roles and sign-out;
- password recovery and the hash bridge;
- the staff account page;
- admin cross-site checks;
- staff preview.

The container forwards `127.0.0.1:54321` to the host so the browser and the server share one Supabase URL. Admin
sign-in **on Hostinger** is NOT TESTED, because staging is deliberately read-only.

## 5. Not tested yet (needs a Hostinger deployment)

- What `X-Forwarded-For`, `X-Forwarded-Host` and `X-Forwarded-Proto` look like behind Hostinger's proxy:
  - rate limits use the first `X-Forwarded-For` entry;
  - if Hostinger appends rather than replaces it, a client could spoof its rate-limit key.
- To check on staging: one request with a fake `X-Forwarded-For`, then confirm what the app sees (a temporary debug
  log, removed after).
- Cookie `Secure` flags and the HTTPS redirect on the custom domain.

## 6. Security review of PR #117 (2026-11-30)

**Verdict: PASS after one fix.**
- Vercel production behaviour is unchanged.
- Hostinger staging cannot write.
- Production writes off Vercel need server-owned configuration plus the server key.
- The normal role checks still apply.

### 6.1 `evaluateMerchantWritePolicy()` (`src/lib/security/merchant-write-guard.ts`)

Order of checks:
1. missing URL → refuse;
2. `MERCHANT_MUTATIONS_DISABLED=1` → refuse (**always wins**);
3. loopback URL with hosted keys → refuse (tunnel);
4. verified local → allow;
5. Vercel non-production against production → refuse;
6. **Vercel production → allow (unchanged)**;
7. **new:** `selfHostedProduction()` → allow;
8. `MERCHANT_WRITES_ALLOW_REMOTE` for non-production only;
9. otherwise refuse.

| Property | How it holds | Test |
|---|---|---|
| Vercel production unchanged | step 6 runs before the new step 7. `selfHostedProduction()` returns false whenever `VERCEL=1` or any `VERCEL_ENV` is present. | merchant-write-guard (Vercel preview + marker → refused) |
| Production Supabase reference | `isProductionSupabase` = the URL contains `xvmmjkrkgznnakcobmww` (`PRODUCTION_SUPABASE_REF`) | existing |
| Self-hosted production identity | `APP_DEPLOY_ENV === "production"` **and** `SITE_URL` parses as `https:` with host exactly `www.laptopshub.pk` or `laptopshub.pk` (case-insensitive) | 14 cases: staging subdomain, lookalike host, http, CRM host, missing `SITE_URL`, staging marker, disable wins |
| No request header is trusted | the policy reads only process env, which is server-owned (Hostinger env vars); no `Host`/`X-Forwarded-*` input | by construction |
| Staging stays read-only | `APP_DEPLOY_ENV=staging` + staging `SITE_URL` → step 9 refuses; `MERCHANT_MUTATIONS_DISABLED=1` refuses earlier; **and** no service-role key, so public write routes cannot even create their client | Hostinger: contact → 503 `preview_read_only` (doc 04 §6.3) |
| Business authorisation unchanged | the guard only adds a deployment gate; staff routes still require a session and role (`requireStaff…`), and RLS still applies | full suite 305/305 |

### 6.2 `isProductionDeployment()`

Used only by `previewAllContent()`, which shows unapproved V5 templates when `V5_CONTENT_PREVIEW=1`. It is true on
Vercel production or self-hosted production, so preview content can never show on either production site.

### 6.3 `isCrossSite()` (`src/lib/validation/contact.ts`)

It is used by:
- the middleware, for every non-GET `/api/admin/*`;
- contact;
- reviews;
- order lookup;
- the admin account routes.

| Mode | Behaviour |
|---|---|
| `APP_DEPLOY_ENV` unset (Vercel, local) | unchanged: the own host is `request.url` plus `X-Forwarded-Host`/`Host`. On Vercel the edge sets `X-Forwarded-Host` itself. |
| `APP_DEPLOY_ENV` set | "this site" is exactly the `SITE_URL` host; request headers are ignored. A forged `X-Forwarded-Host` gets 403 (unit test, container, and Hostinger staging). |
| **Fixed in review (`82f087a`)** | `APP_DEPLOY_ENV` set but `SITE_URL` missing used to fall back to trusting the headers (fail-open on misconfiguration). It is now refused. An unparseable `SITE_URL` was already refused. New negative tests (they fail on the old code): missing / unparseable `SITE_URL`, case, another port, suffix lookalike. |

### 6.4 Cases not covered by code (documented, accepted or handled by procedure)

| # | Case | Why it is not a code fix | Handling |
|---|---|---|---|
| U1 | A copy of the **full production env**, including the service key, on another Hostinger site would make that site production | The policy trusts server-owned config by design; checking the request `Host` would trust a forgeable header | Production secrets exist only in the production site's env (doc 05 §3). Staging never gets the service key. |
| U2 | **COD checkout and quote have no origin check** (existing, the same on Vercel) | They are anonymous public endpoints, so CSRF has no victim session | They are gated by the write guard, two COD env flags and `store_settings.cod_checkout`. On a production-configured temporary domain, keep the COD flags off until cut-over (doc 21 §1.4). |
| U3 | A missing `Origin` header counts as same-site | Browsers send `Origin` on cross-site POSTs; non-browser clients are not a CSRF vector | Existing behaviour, unchanged |
| U4 | The pinned host refuses an `Origin` on the apex `laptopshub.pk` | Correct only if the apex never serves pages | **Handled in code 2026-11-30:** on self-hosted production the app 308-redirects the apex to `www` (`canonical-host.ts`, unit test `canonical-host`; §7). Re-check after cut-over (doc 21 §3.1). |
| U5 | ~~`X-Forwarded-For` behind Hostinger's proxy (rate-limit key)~~ | **Measured and fixed**: §7 | — |
| U6 | Supabase auth cookies have no `Secure` flag (library default `SameSite=Lax`; the same on Vercel today) | Pre-existing; the browser client also writes them, so a server-only flag would be partial | HTTP is 301-redirected to HTTPS, and self-hosted production now sends HSTS (§7). Low; possible later hardening, not a migration blocker. |

## 7. Hostinger reverse proxy (measured on the staging site, 2026-11-30)

A temporary header-echo app was deployed to the **staging** site with the same path B pipeline, probed with crafted
headers, and then replaced by the normal staging bundle (`db8a5b2`, 226 files re-verified; the CRM and the other
shared site answered 200 throughout). No production site was involved.

| Header / behaviour | What Hostinger's proxy does | Effect on Laptops HUB | Status |
|---|---|---|---|
| `X-Forwarded-For` | **Appends** the real client address; a client-sent value stays first | The old `clientIp()` used the **first** entry, so a visitor could pick a new rate-limit key per request (contact, order lookup, reviews, recovery, quote) and fake the order `ip_hash` | **FIXED** (`src/lib/security/client-ip.ts`): with `APP_DEPLOY_ENV` set, `X-Real-IP`, then the **last** `X-Forwarded-For` entry. Vercel unchanged. COD route uses the same function. Test `tests/unit/client-ip.test.ts` fails on the old logic. |
| `X-Real-IP` | **Overwritten** with the real client address | Trusted source on self-hosted | used |
| `X-Forwarded-Host` | Appended (`<forged>, <site>`) | None: with `APP_DEPLOY_ENV` set the origin check uses only `SITE_URL` (§6.3) | PASS (forged value → 403) |
| `X-Forwarded-Proto` | Overwritten with `https` | — | PASS |
| Socket peer | `127.0.0.1` (local proxy) | Never used | — |
| `http://` | 301 to `https://` | — | PASS |
| `Strict-Transport-Security` | **Not added** by Hostinger (Vercel adds `max-age=63072000`) | Production would lose HSTS on migration | **FIXED** (`next.config.mjs`): sent when `APP_DEPLOY_ENV=production` and not on Vercel; same value, no `includeSubDomains` (CRM untouched). Evaluated at **build** time in standalone output: the production build must set `APP_DEPLOY_ENV=production` (doc 21). Test `tests/unit/security-headers-config.test.ts`. |
| Apex → `www` | Not done by Hostinger (Vercel's edge did it) | The apex would serve a duplicate site, with admin writes refused there (U4) | **FIXED** (`src/lib/security/canonical-host.ts` in middleware): 308 to `SITE_URL` with path and query, only when `APP_DEPLOY_ENV=production`, not on Vercel; target never taken from a header. Test `tests/unit/canonical-host.test.ts`. |
| `robots.txt` on `*.hostingersite.com` | Served by Hostinger's CDN, not the app | Temporary domain only; pages still carry `noindex` (headers + meta) | accepted |

**Runtime proof (2026-11-30):** `1e9f80e` was built with `scripts/hostinger/build-in-el8.sh` from a `git archive`.
- The build env had `APP_DEPLOY_ENV=production` and dummy public values; no secret.
- Result: 2,804 files, zip sha256 `49359c1d…d1d1`.
- It ran in a fresh AlmaLinux 8 container with Hostinger's `npm install` step, which reported `up to date`.
- `/`, `/robots.txt` and `/admin/login` each returned `Strict-Transport-Security: max-age=63072000`.

The apex redirect landed after that build (`cf4dcb4`). It is covered by its unit test, and is re-checked on the next
bundle and after cut-over (doc 21 §3.1).
