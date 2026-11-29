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
