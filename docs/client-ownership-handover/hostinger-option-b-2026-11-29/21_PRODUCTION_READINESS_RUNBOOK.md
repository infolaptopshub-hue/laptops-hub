# 21 — Production readiness and cut-over runbook (Option B)

This is the ordered path from "staging runs" to "Hostinger serves www.laptopshub.pk".

**Status columns:**
- **READY**: engineering prepared it and it is verified where it can be before production.
- **NOT TESTED**: it can only be proven on production.
- **OWNER**: the owner does it or approves it.
- **BLOCKED**: a previous step must pass first.

**The migration is not complete until every row in §6 is PASS.**

## 0. Preconditions (nothing below starts without them)

| # | Item | Status | Doc |
|---|---|---|---|
| P1 | `main` builds again (one-line hotfix PR #118 restores `next build`) | OWNER: review and merge | — |
| P2 | PR #117 reviewed and merged (webpack-compatible build, self-hosting guards) | OWNER: review; CI green | doc 11 §6 |
| P3 | Hostinger capacity verified from hPanel | **UNVERIFIED**: owner checklist | doc 20 |
| P4 | Production host decision D-B3: Hostinger shared vs Vercel Pro (client team) vs VPS | OWNER | doc 18 |

If P3 fails, or D-B3 is not "Hostinger shared", stop here: production stays on Vercel and none of the steps below run.

## 1. Before the cut-over day

| # | Step | Status | Doc |
|---|---|---|---|
| 1.1 | Create the production website `www.laptopshub.pk` on the plan, as a Node.js app (type "other"). Hostinger creates a temporary domain until DNS moves. | OWNER approval (it is a hosting change) | doc 16 |
| 1.2 | Production env on Hostinger (names in doc 05):<br>- `APP_DEPLOY_ENV=production` (also in the **build** env of the off-server bundle: HSTS is fixed at build time);<br>- `SITE_URL=https://www.laptopshub.pk`;<br>- Supabase URL and anon key;<br>- `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `CRON_SECRET` (server-only);<br>- COD flags and email addresses copied from Vercel.<br>Set by or in front of the owner; never pasted into chat or Git. | READY (list); OWNER (values) | doc 05 |
| 1.3 | Production bundle: `scripts/hostinger/build-in-el8.sh` at the merged `main` commit with the **production public env**: `APP_DEPLOY_ENV=production`, `SITE_URL`/`NEXT_PUBLIC_SITE_URL=https://www.laptopshub.pk`, the project URL + anon key, **`NEXT_PUBLIC_COD_CHECKOUT_ENABLED=true`** (inlined into the browser bundle), `SITE_PRELAUNCH` unset. The script runs `preflight-env.mjs --phase build` for any production-project build and refuses server secrets. Then the secret scan and the manifest. | READY (procedure proven; last runtime proof `8b53acc`/`93020fb`, doc 22 §A) | doc 22, doc 16 §1 |
| 1.4 | Deploy to the temporary domain (about 9 s) with the full production env **without `COD_CHECKOUT_ENABLED`** (`preflight-env.mjs --phase prelive`). On the temporary name: the checkout page looks open (browser flag) but the server refuses every order with 403 `checkout_disabled`; origin-checked writes are refused (pinned to www); every response is `noindex, nofollow` (non-canonical host). Staff can sign in and check admin read paths there. | READY (behaviour proven on the bundle, doc 22 §A) | doc 22 |
| 1.5 | Verify published-content parity on the temporary domain: homepage sections, navigation, SEO defaults, reviews, contact links. Compare with Vercel production. Staging could not show these: no server key (doc 04 §6.5). | NOT TESTED | doc 10 |
| 1.6 | Supabase Auth: confirm the Site URL and redirect allow-list still hold `https://www.laptopshub.pk/**`. The domain does not change, so no edit is expected. | NOT TESTED (read-only check) | doc 07 |
| 1.7 | Take a backup (roles + schema + data dumps, plus the `cms-media` bucket), **restore-verify it** in a throwaway DB, store it encrypted off-site | OWNER (on the day); procedure rehearsed PASS 2026-11-30 | doc 06 §3, §3.1 |
| 1.8 | Lower the TTL of the apex and `www` to 300 s, 24 h before | OWNER | doc 13 §2 |
| 1.9 | Export the DNS zone (rollback copy) | OWNER | doc 14 |

## 2. Supabase transfer (owner, independent of the host)

| # | Step | Status | Doc |
|---|---|---|---|
| 2.1 | The owner transfers project `xvmmjkrkgznnakcobmww` to the client organisation. Engineering never initiates it. **Al Hafiz Enterprises is not touched.** | OWNER; preconditions in doc 06 §2 | doc 06 |
| 2.2 | Read-only verification after the transfer: catalog, orders, staff sign-in, storage, migrations list, RLS | READY (checklist) / NOT TESTED | doc 07 |

The project URL and keys do not change on transfer, so the app needs no redeploy.

## 3. Cut-over (freeze window, owner present)

| # | Step | Status | Doc |
|---|---|---|---|
| 3.1 | Switch the apex and `www` records to Hostinger. **Keep apex → `www` as a permanent redirect** (Vercel does 308 today). The origin check refuses POSTs whose `Origin` is the apex, so the apex must never serve pages directly. **On Hostinger the app does this redirect itself** (`canonical-host.ts`, 308, self-hosted production only; unit test). Attach both names to the Node.js website. | OWNER authorisation in writing | doc 13 §3 |
| 3.2 | SSL active on both names; `http` → `https` | NOT TESTED | doc 13 |
| 3.3 | `robots.txt` on the real domain is the app's own file (Hostinger's CDN replaced it on the temporary subdomain; L9) | NOT TESTED | doc 18 L9 |
| 3.4 | Proxy headers: measured on staging 2026-11-30 (XFF appended, X-Real-IP overwritten, no HSTS). Fixed in code (`client-ip.ts`, HSTS in `next.config.mjs`). On production, re-check: `curl -sI https://www.laptopshub.pk/` shows `strict-transport-security`; 11 order-lookup POSTs (`/api/orders/lookup`, a made-up order number, so each answers 404 and nothing is read or sent) with a different fake `X-Forwarded-For` each: the 11th must be 429. | PASS (staging); production re-check NOT TESTED | doc 11 §7 |
| 3.5 | Smoke test: home, collection, PDP, search, cart, `/admin/login`, `/sitemap.xml`; staff sign-in by the owner | NOT TESTED | doc 15 |

## 3b. Activating real checkout at cut-over (proven procedure)

Prerequisites: steps 3.1–3.5 PASS on `https://www.laptopshub.pk` (valid certificate, apex 308, launch mode, admin
sign-in), the owner's go-ahead for live orders, and the database gates in doc 22 §C.

1. Add `COD_CHECKOUT_ENABLED=true` to the owner's complete `lh-prod.env`; run
   `node scripts/hostinger/preflight-env.mjs --phase live lh-prod.env` → all PASS.
2. Save the **complete** env (hPanel or the API; it is a full replace, doc 05 §6). The save restarts the app; the
   change is live within seconds (proven on staging). **No rebuild**: the browser flag is already in the bundle.
3. Check: `POST /api/checkout/cod` with `{}` now answers **400 `validation_failed`** (before: 403
   `checkout_disabled`). That proves the server gate is open without creating an order.
4. Supervised first genuine order (doc 37). Never a fabricated order.

**Emergency stop for orders:** remove `COD_CHECKOUT_ENABLED` (full env save) → orders refused within seconds; the
storefront stays up. **Stop all writes:** add `MERCHANT_MUTATIONS_DISABLED=1`.

## 4. Schedulers and notifications

| # | Step | Status | Doc |
|---|---|---|---|
| 4.1 | Hostinger cron:<br>- `/api/cron/notifications` every 15 min and `/api/cron/keepalive` daily;<br>- both with `Authorization: Bearer` read from `~/.lh-cron-auth` (chmod 600, outside `public_html`). | READY (commands written) / NOT TESTED | doc 08 §2 |
| 4.2 | Exactly one notification scheduler: disable `notification-retry.yml` (or empty `NOTIFY_CRON_URL`) only **after** 4.1 is seen working. Keep `supabase-keepalive.yml` as a second keepalive. | OWNER approval | doc 08 |
| 4.3 | Vercel's own cron stays until 4.1 has run for 24 h; then the Vercel project is kept, idle, for 14 days (rollback). | OWNER | doc 14 |
| 4.4 | Real keepalive evidence: `system_keepalive.last_ping_at` advances and `ping_count` increases on every scheduled run for 3 days, with `last_source` naming the scheduler (the GitHub keepalive log prints all three; no SQL needed). This does **not** guarantee Supabase Free never pauses. | NOT TESTED | doc 08 §4 |
| 4.5 | Resend from Hostinger: **Settings → Notifications → Send test** to the staff mailbox; then one delayed-alert recovery | NOT TESTED | doc 09 §3 |
| 4.6 | External uptime monitor on `www` and the CRM (free tier) | OWNER choice | doc 34 F |

## 5. Rollback (any trigger in doc 14 §2)

Restore the exported apex and `www` records to Vercel. The Vercel production deployment is kept untouched for 14
days, and Supabase is shared, so no data moves back.

On Hostinger, a bad deploy is fixed by re-deploying the previous zip (about 9 s), or by the 503 holding app.

## 6. Completion gates (all must be PASS to call the migration complete)

1. Supabase owned by the client organisation and verified (doc 07).
2. Hostinger production configured, with the deployed manifest recorded.
3. DNS and SSL cut over; SEO checks pass (doc 13 §4).
4. Full admin integration on production: staff sign-in, a product save, an order status change (owner).
5. Cron and keepalive proven (4.1, 4.4).
6. Notifications proven (4.5).
7. Capacity verified (doc 20) and 7 days without CRM impact.
8. Owner walkthrough and first genuine COD order (doc 15).
