# 01 — Current infrastructure and source snapshot (2026-11-29)

**Method:** read-only. The account username, client ID and order ID are left out on purpose (the repository is
public).

## Source

| Item | Value |
|---|---|
| `origin/main` | `efaa0b5` (Merge #116) |
| Production deploy (Vercel) | `BfKSGK3L9W1AsRME3zP9j6eqm9U9`, success, region `sin1` |
| Migration branch | `migration/hostinger-option-b-2026-11-29` (from `efaa0b5`) |
| Open PRs | #62 (draft, diagnostic, not merged on purpose) |
| Stack | Next.js 16.4.5 (Turbopack build), React 19.3.0, TypeScript, Tailwind 4, `@supabase/ssr`, Resend over REST |
| Scripts | `build: next build`, `start: next start`; no `engines` field |
| Database | Supabase `xvmmjkrkgznnakcobmww`, 45 migrations applied, none pending (2026-11-27) |
| Schedulers | Vercel Cron `/api/cron/notifications` daily 06:00; GitHub `supabase-keepalive` and `notification-retry` (doc 08) |
| GitHub secrets / variables | secret `CRON_SECRET` (set 2026-11-18); variable `NOTIFY_CRON_URL` (names only) |

## Hosting

| Service | Holds | Today |
|---|---|---|
| Vercel (Hobby) | storefront, admin, API routes, cron | `www.laptopshub.pk`, `laptopshub.pk` (Vercel DNS: `ns1/ns2.vercel-dns.com`) |
| Supabase (Free) | Postgres, Auth, Storage, RLS/RPC | `xvmmjkrkgznnakcobmww` |
| Resend | outbound email | owner of the account not inspected (doc 34 E) |
| Hostinger Unlimited Web Hosting (shared, plan `hostinger_business_v5`, paid to 2030-08-11) | CRM `app.laptopshub.pk` (main website, PHP 8.3); `easequran.org` (add-on, another business) | unchanged by this work |
| Hostinger (new, 2026-11-29) | **staging only:** `jovial-lightcyan-crab-43.hostingersite.com` (temporary free subdomain, Node.js) | created for Option B tests; noindex; read-only; see doc 04 |

## Application facts that matter for moving host

- **Write guard** (`src/lib/security/merchant-write-guard.ts`): writes to production were allowed only when
  `VERCEL_ENV=production`. The branch adds an explicit, hostname-locked self-hosted marker (doc 05 §2).
- **Origin checks:** they compare `Origin` with `x-forwarded-host`, falling back to `host`. This covers the
  middleware for `/api/admin/*` writes and the contact, reviews, order lookup and account routes.
- **Client IP for rate limits:** the first `x-forwarded-for` entry.
- **`after()`:** used in `/api/checkout/cod` and `/api/contact`. The outbox and cron make it safe to lose (doc 08 §3).
- **`siteUrl()`:** uses `SITE_URL`, else Vercel variables, else `http://localhost:3000`. **`SITE_URL` is required
  off Vercel.**
- **`next/image`:** used in 5 files, with remote patterns for Shopify CDN, Supabase and ronin.pk. Optimisation needs
  `sharp` on the server.
- **No filesystem state:** all media and data live in Supabase or on CDNs.
