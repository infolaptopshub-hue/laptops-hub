# 05 — Environment variables and secrets: Vercel → Hostinger (names only)

**This file never contains a value.** Values are set:
- by the owner, or by engineering in front of the owner;
- with `hostinger hosting nodejs replace-environment-variables` (or hPanel → Node.js → Environment variables);
- from the owner's password manager or the Vercel dashboard.

Never paste them into chat, Git, a ticket or a URL.

**How Hostinger handles variables (from the CLI's own help, 2026-11-29):**
- It is a **full replace**: any variable left out of the request is deleted.
- Listing returns masked values (`********`), so **never copy values back from a listing**.
- Saving restarts the Node.js process. `NEXT_PUBLIC_*` values and `SITE_PRELAUNCH` (used in `next.config.mjs` headers)
  are baked in at build time, so **a rebuild is required** after changing them.

## 1. Variables the code reads (from `grep process.env` on `migration/hostinger-option-b-2026-11-29`)

| Variable | Secret? | Read where | Vercel production today | Hostinger production | Hostinger staging (`jovial-lightcyan-crab-43.hostingersite.com`) |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | no (public) | browser + server | set | same value | same value (production project, read-only use) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | no (public, RLS-limited) | browser + server | set | same value | same value. **Role verified as `anon`** before upload. |
| `SUPABASE_SERVICE_ROLE_KEY` | **SECRET, server only** | admin pages, write APIs, cron | set | same value. Never with a `NEXT_PUBLIC_` prefix. | **NOT SET** (staging has no elevated credential) |
| `SITE_URL` | no | canonical, sitemap, OG, write-guard | probably unset (Vercel uses `VERCEL_PROJECT_PRODUCTION_URL`) | **`https://www.laptopshub.pk`** (required: the write guard checks it) | `https://jovial-lightcyan-crab-43.hostingersite.com` |
| `APP_DEPLOY_ENV` | no | write guard, content preview, **origin check** (when set, only the `SITE_URL` host counts as "this site") | not used | **`production`** (new, see §2) | `staging` |
| `NEXT_OUTPUT` | no | `next.config.mjs` (build time only) | never set | `standalone` **only** when building the off-server artifact (path B, doc 03 §5) | same |
| `SITE_PRELAUNCH` | no | `next.config.mjs` headers, robots, sitemap | unset (launch) | unset | `1` (noindex everywhere; robots.txt stays crawlable and advertises no sitemap) |
| `MERCHANT_MUTATIONS_DISABLED` | no | write guard | unset | unset | `1` |
| `THEME_PUBLISH_DISABLED` | no | theme publish API | per Vercel | copy Vercel's value | `1` |
| `COD_CHECKOUT_ENABLED`, `NEXT_PUBLIC_COD_CHECKOUT_ENABLED` | no | checkout | set (owner mandate 2026-11-18) | copy Vercel's values | **NOT SET** (checkout off) |
| `RESEND_API_KEY` | **SECRET** | email | per Vercel | same value | **NOT SET** (no email can leave) |
| `RESEND_API_URL` | no | email (tests point it at a fake) | unset | unset | unset |
| `STORE_FROM_EMAIL`, `STORE_NOTIFY_EMAIL` | no (addresses) | email | per Vercel | same values | not set |
| `NOTIFY_TIMEOUT_MS` | no | email | unset | unset | unset |
| `CRON_SECRET` | **SECRET** | `/api/cron/*` (Bearer) | set (also a GitHub secret, set 2026-11-18) | same value as the GitHub secret | **NOT SET** (cron endpoints answer 503 `cron_disabled`) |
| `V5_CUTOUT_BASE`, `V5_CONTENT_PREVIEW` | no | media, content preview | unset | unset | unset |
| `THEME_PUBLISHED_DISABLED` | no | theme | unset | unset | unset |
| `NEXT_DIST_DIR` | no | `next.config.mjs` (isolated QA only) | unset | **unset** (Hostinger expects `.next`) | unset |
| `VERCEL`, `VERCEL_ENV`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL` | no | set by Vercel itself | automatic | **must stay unset** (if `VERCEL`/`VERCEL_ENV` are present the self-hosted marker is ignored) | unset |
| `NEXT_TELEMETRY_DISABLED` | no | Next.js | — | `1` (optional) | `1` |
| `NODE_ENV` | no | Next.js | `production` | set by `next start` | same |

The Vercel-only `VERCEL_GIT_*`, `VERCEL_OIDC_TOKEN` and `TURBO_*` entries in `.env.production.local` are pulled
automatically by `vercel env pull` and are **not** needed on Hostinger.

## 2. Code change this needs (PR on `migration/hostinger-option-b-2026-11-29`)

**The defect:** `src/lib/security/merchant-write-guard.ts` allowed production writes only when
`VERCEL_ENV=production`. On any other host every write was refused (fail-closed), which is correct for staging but
would make **Hostinger production read-only**:
- COD checkout, contact form, reviews;
- every admin save;
- password recovery;
- the notification cron.

**The fix:** a self-hosted deployment may write to production only when **all** of these hold:
1. `VERCEL` and `VERCEL_ENV` are unset;
2. `APP_DEPLOY_ENV=production`;
3. `SITE_URL` is `https://www.laptopshub.pk` or `https://laptopshub.pk`.

**Effect on staging:** a staging site on a temporary subdomain stays read-only even if someone copies
`APP_DEPLOY_ENV=production` to it.

**Content preview:** `previewAllContent()` in `src/lib/content/resolve.ts` now uses the same production test, so
`V5_CONTENT_PREVIEW` can never show unapproved templates on Hostinger production.

**Tests:** `tests/unit/merchant-write-guard.test.ts` adds 14 Option B cases, covering:
- a staging subdomain;
- a lookalike host;
- `http` instead of `https`;
- `app.laptopshub.pk`;
- no `SITE_URL`;
- the staging marker;
- a Vercel preview carrying the marker;
- `MERCHANT_MUTATIONS_DISABLED` winning.

`tests/unit/content-resolve.test.ts` covers the preview gate. The unit suite, `tsc` and `eslint` pass.

## 3. Rules

- `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY` and `CRON_SECRET` are server-only.
  - They are never prefixed `NEXT_PUBLIC_`.
  - They are never in Git, logs, screenshots, URLs or query strings.
- Do not copy `.env.production.local` or `.env.local` to Hostinger or into Git.
  - The staging upload was made from `git archive` of the branch, so it contained neither file. The CLI dry run
    listed 558 files and no env file.
- Never overwrite production variables with local fixture values (`127.0.0.1:54321` keys).
- **Rotation:** rotating `CRON_SECRET` means updating the Hostinger variable, the GitHub secret `CRON_SECRET`, and
  any Hostinger cron secret file (doc 08) in one sitting. Rotating Supabase keys is an owner decision; it is **not**
  part of this migration.
