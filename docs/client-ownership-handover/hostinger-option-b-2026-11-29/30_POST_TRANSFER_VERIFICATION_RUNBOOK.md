# 30 — Post-transfer verification runbook (engineering, immediately after each owner transfer)

Run the section for the transfer that just happened. Read-only unless stated. Record times and results in doc 22.
A failure here is investigated before the next transfer starts.

## A. After the Supabase transfer

| # | Check | How | Pass |
|---|---|---|---|
| 1 | Same project, new organisation | `npx supabase projects list` (client grants access) or dashboard | ref `xvmmjkrkgznnakcobmww`, client org |
| 2 | Healthy | dashboard status / `GET https://xvmmjkrkgznnakcobmww.supabase.co/rest/v1/` with anon key | ACTIVE_HEALTHY / 200 |
| 3 | URL and keys unchanged | compare the Hostinger runtime env names/values with the dashboard API page (no printing) | identical; if not: full env save + redeploy (doc 05 §6, doc 24 §2b) |
| 4 | Data intact | counts: active products, variants, orders, staff memberships, testimonials vs the pre-transfer note in doc 22 | equal (or explained by real activity) |
| 5 | Auth | owner signs in at `/admin`; staff list shows 2 active | works |
| 6 | RLS | anon `select` on `orders` | 42501 / empty |
| 7 | Migrations | `npx supabase migration list --linked` | aligned through `20261201160000` (incl. `save_product_edit`; anon/authenticated must not execute it) |
| 8 | Storage | open a `cms-media` image URL | 200 |
| 9 | Storefront | home, a collection, a PDP | 200 |
| 10 | Checkout quote | `POST /api/checkout/quote` (city + province + one variant) | `ok:true` with discount |
| 11 | Keepalive | wait for the next `:00`/`:30`, read `system_keepalive` | `ping_count` advanced, source `hostinger-*` |
| 12 | GitHub monitors | run `supabase-keepalive`, `notification-retry` | green |
| 13 | Owner emails | Supabase org → billing/usage email = client | set |

## B. After the GitHub transfer

| # | Check | Pass |
|---|---|---|
| 1 | `gh repo view <new-owner>/laptops-hub` | new owner, full history, PRs, issues |
| 2 | Local remotes | `git remote set-url origin https://github.com/<new-owner>/laptops-hub.git` on every working copy |
| 3 | Secrets/variables | `CRON_SECRET`, `KEEPALIVE_MAX_GAP_HOURS`, `NOTIFY_CRON_URL`, environment `production` (5 vars, 2 secrets) present |
| 4 | Workflows enabled | Actions tab: none disabled; run `ci` on main |
| 5 | Monitors | run `supabase-keepalive`, `notification-retry`, `site-health` → green |
| 6 | Release pipeline | `hostinger-release` with `mode=build-only` → green; with a token set, one `release` of the current main → `/api/health` reports it |
| 7 | Protection | `main` protected, `production` has required reviewers |
| 8 | Alerts | a deliberately failed run is not needed; confirm the notification email in the client's settings |
| 9 | Collaborators | only the people the client wants |
