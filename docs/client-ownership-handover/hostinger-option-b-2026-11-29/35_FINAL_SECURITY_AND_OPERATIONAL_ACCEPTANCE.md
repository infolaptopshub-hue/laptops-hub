# 35 — Final security, privacy and operational acceptance (updated 2026-12-03)

Read-only production checks plus the isolated regression record. Values of secrets are never written here.

## 1. Baseline (production, re-verified 2026-12-03)

| Item | Value |
|---|---|
| GitHub `main` | `a878c29` (PR #137 merged); `ci` (`46896679059`) and `hostinger-release` build-only (`46897229153`, artifact `15612376845`) green; branch `fix/r2-hardening-and-suite-2026-12-03` adds Gate R2 hardening + doc closure |
| Live release (`/api/health`) | `c722685` (`200` on 2026-12-03; `#137` not yet deployed) |
| Supabase | `xvmmjkrkgznnakcobmww` (`ACTIVE_HEALTHY`), ledger head `20261201160000`, database 16 MB, Storage 1 object (8,386 bytes) |
| Catalog | 233 active products, 237 variants (`0` variant `media_id` FKs), 964 photos (all 964 distinct URLs on Shopify CDN, 0 approved), 16 collections |
| Orders | 2, both `placed` / `unpaid_cod`, nothing collected (the 2026-11-18 order and the genuine 2026-12-01 Rs 95,410 order) |
| Staff | 2 memberships |
| Commerce settings | "Storewide 5% Off" active; zone "All Over PK" Rs 360 delivery + Rs 50 COD; COD enabled (`POST /api/checkout/cod` returns `400` on empty payload, not `403`) |
| Notifications | outbox: 2 accepted, 0 pending/failed; staff alert recipient: 1 business Gmail address (not the developer's); customer emails OFF; inquiry alerts OFF; sender `send.laptopshub.pk` |
| Keepalive | `ping_count` **738** at `2026-12-03 20:30:04 UTC`, `last_source: hostinger-cron` (advanced from `645` at `09:01 UTC`, ~8.1/h across `hostinger-cron` and `hostinger-notifications-cron:hostinger`; Dec 3 GitHub monitors `supabase-keepalive` `47071860885`, `site-health` `47075946296`, `notification-retry` `47116841316` all green) |
| Hostinger cron | 2 jobs: keepalive and notifications (secret read from `~/.lh-cron-auth`, pinned to the server IP) |
| DNS / TLS / SEO | athena/apollo authoritative; Cloudflare, Google, Quad9 (`9.9.9.9`), and OpenDNS RFC 8484 DoH return `45.130.228.253` for `@`, `www`, `app`; Resend `send.send.laptopshub.pk` MX (`10 feedback-smtp.ap-northeast-1.amazonses.com.`), SPF (`v=spf1 include:amazonses.com ~all`), and DKIM (`resend._domainkey.send.laptopshub.pk`) verified; CAA `pki.goog`/`letsencrypt.org`/`sectigo.com`; Google TXT intact; `_dmarc` TXT empty; certificates valid to `2027-01-22` (apex/www) and `2027-01-23` (app); apex→www `308` preserves path and query; HSTS 2 years; `sitemap.xml` `200` with `279` `<loc>` entries |
| CRM `app.laptopshub.pk` | 200 |

## 2. Security

| Check | Verdict | Evidence |
|---|---|---|
| Admin auth, roles, cross-origin, cron secrets, anon table access, headers | PASS | Doc 25 (live 2026-12-02): admin PATCH/PUT 401 anonymous, cross-origin 403, crons 401 without the secret, anon `orders` 42501, HSTS/XFO/nosniff |
| Server-only functions (`save_product_edit`, `sync_product_variants`, `create_cod_order`, `touch_keepalive`, COD corrections) | PASS | Execute granted to `service_role` only; anon REST call 401 (doc 25 §4e); restore test shows grants intact |
| Storage writes | PASS | No insert/update/delete policy on `storage.objects`; anon upload 403 (RLS), anon delete 403 (rehearsal, doc 32 §4) |
| New backup route & media rehost tool | PASS (unit + isolated restore drill) | Bearer `CRON_SECRET` constant-time compare; `backup.lock` overlap protection (`409`); `safeMediaDest` path traversal check; `.part` cleanup; refuses in-app/`public_html` paths; holds public key only; `toSql` requires `lh.allow_logical_restore = 'yes'` + empty `orders`; media tool enforces `redirect: "manual"` allowlist (Shopify or Supabase origin) and `MAX_BYTES` streaming cap |
| Dependencies | PASS | `npm audit --omit=dev`: 0 vulnerabilities |
| GitHub Actions | PASS | Workflows `contents: read` except where needed; release only by manual dispatch + `production` environment reviewers; no secrets on pull-request runs |
| Repository visibility | **PUBLIC** (owner decision D9) | Recommended: make it **private after the transfer**. See §3 for plan limits |
| Public history since the 2026-11-26 review (doc `../28_GIT_HISTORY_EXPOSURE_REVIEW.md`) | PASS | Scan of every added line on `main` since 2026-11-26 for provider tokens, JWTs, hosting user ids, Pakistani mobile numbers and Gmail addresses: none. Two order numbers in `docs/evidence/acceptance/db-evidence.json` are **isolated-test fixtures**, checked to match no production order. Earlier contained exposure (test order, 2026-11-18) is unchanged: still in old history and not erasable by rewriting |

## 3. Private repository and plan limits (for the GitHub transfer)

On GitHub Free, a **private** repository owned by a user or a Free organization does **not** enforce branch protection
rules or environment required reviewers. Pick one:

- **(a) Recommended:** a GitHub organization on **Team** (paid), with the repository private. Protection and the
  `production` approval keep working.
- **(b)** Keep the repository **public** on Free. Protections keep working; the code stays visible. No secrets are in it (§2).
- **(c)** Private on Free. Protections become advisory only: anyone with write access could deploy without review.
  Not recommended.

Engineering will not weaken protections to avoid a paid plan.

## 4. Credential inventory (names and purpose only)

| Credential | Lives in | Purpose | After transfer |
|---|---|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Hostinger env, Vercel env, developer secrets file (outside Git) | server database access | Rotate (Supabase → API keys) **after** the Supabase transfer is verified; update Hostinger env (full save), redeploy; then remove from Vercel at retirement |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Hostinger env, build env | public read API | Not secret; changes only if rotated |
| Supabase database password | Supabase dashboard | full backups (`pg_dump`) | Owner resets it after the transfer; give it only to the engineer who does backups |
| `RESEND_API_KEY` | Hostinger env, Vercel env | send email | If Resend is in the developer's account: client creates its own account and domain, a new key, full env save, test, **then** revoke the old key (doc 39 §3) |
| `CRON_SECRET` | Hostinger env, `~/.lh-cron-auth` on Hostinger, GitHub repository secret, Vercel env | protects cron endpoints | Rotate after the GitHub transfer: new value in all three places at once, then verify all 3 schedulers |
| `HOSTINGER_API_TOKEN` (to be created) | GitHub `production` environment secret | one-click release | Owner-created; yearly expiry |
| `HOSTINGER_USERNAME` | GitHub `production` environment secret | release target | Not a password |
| Backup passphrases + backup private key | developer workstation today | decrypt backups | Owner moves them to the password manager; developer copies deleted after a test decrypt (doc 34 §4) |
| Hostinger, WebSouls, Google (Search Console), Resend, GitHub, Supabase account logins | owner / respective accounts | administration | Two-factor authentication on each; recovery email = business address |

Rotation order: never all at once.
1. Supabase transfer.
2. Rotate the service key.
3. Verify (doc 30 §A).
4. GitHub transfer.
5. Rotate `CRON_SECRET`.
6. Verify (doc 30 §B).
7. Resend switch.
8. Revoke developer access (doc 39 §4).

## 5. Monitoring

| Monitor | Runs on | Alerts to | Verdict |
|---|---|---|---|
| Keepalive (Hostinger cron, every 30 min) + inside the notifications cron (every 10 min) | Hostinger | 503 + email to the staff address on write failure | PASS |
| `supabase-keepalive.yml` (4×/day, staleness alarm `KEEPALIVE_MAX_GAP_HOURS=2`) | GitHub | GitHub failure email | PASS |
| `notification-retry.yml` (every 15 min, delayed by GitHub in practice) | GitHub | GitHub failure email | PASS |
| `site-health.yml` (hourly: store pages, health, CRM) | GitHub | GitHub failure email | PASS |
| Daily backup failure | Hostinger | email to the staff address | after activation (doc 34) |
| External uptime + certificate expiry (independent of Hostinger and GitHub) | — | — | **OWNER OPERATION:** create a free UptimeRobot (or similar) account in the business name, with monitors for `https://www.laptopshub.pk/api/health` (keyword `"ok":true`) and `https://app.laptopshub.pk/`, alerts to the business address |

**GitHub alert routing:** GitHub emails a scheduled-workflow failure to the user who last changed that workflow's
schedule. After the transfer, a client administrator must make one commit that touches each workflow (or re-enable the
workflows). Then the client receives the failures (doc 30 §B step). Until then they go to the developer.

**Inactive repositories:** GitHub disables scheduled workflows in a public repository after 60 days without
repository activity. The Hostinger crons are the primary schedulers and are not affected. Still, the owner (or their
developer) should make a small commit at least every 6 weeks, or re-enable the workflows under Actions when GitHub
warns. Doc 39 lists this in the monthly routine.

## 6. Vercel independence

| Reference | Active dependency? | Action |
|---|---|---|
| Live traffic and DNS | No: DNS is Hostinger-authoritative; apex and www point at Hostinger | none |
| Vercel project `laptops-hub` | Still builds `main` and pull requests (preview checks) and serves `laptops-hub.vercel.app` with production variables | retire after 2026-12-14 (§7) |
| `vercel.json` daily cron `/api/cron/notifications` | Runs on Vercel against the same database; duplicate-safe (outbox lease + Resend idempotency key) | removed at retirement |
| Workflow comments mentioning Vercel | historical text only | cosmetic |
| Keepalive, monitoring, backups, deploys | none use Vercel | — |

**Rollback today:** the hosting rollback is a Hostinger bundle redeploy (doc 24 §6). A DNS rollback to Vercel would
need a Hostinger DNS change: A `@` → `76.76.21.21` and CNAME `www` → `cname.vercel-dns.com`. Vercel would also have to
re-verify the domain, and certificates would be re-issued. It is a last resort, and it ends when Vercel is retired.

## 7. Vercel retirement (not before 2026-12-14; owner decision)

All of these must hold:
- 14 days with no hosting incident since 2026-11-30;
- both Hostinger crons green;
- GitHub monitors green;
- one-click release proven (doc 33);
- the client holds the backups (doc 34);
- no Vercel dependency (§6).

Then, in Vercel:
1. Remove the domain(s) from the project.
2. Delete the project environment variables (they hold the service key).
3. Disconnect the GitHub integration.
4. Delete the project, or keep it paused.
5. In Git: delete `vercel.json` and the Vercel notes in the workflow comments, in one reviewed PR.

## 8. Full isolated regression record (2026-12-03, branch `fix/r2-hardening-and-suite-2026-12-03`)

Run on a freshly reset local Supabase stack (`supabase/config.toml` with Storage enabled), `fake-resend` on port 4599, and a fresh `.next-local` production build on port 3001 (`check-isolated-app.mjs` ok).

| Check | Result | Notes |
|---|---|---|
| `npx tsc --noEmit` | **PASS** | 0 errors |
| `npm run lint` | **PASS** | 0 errors, 16 pre-existing warnings (`.next-wasm/**`, `.next-webpack/**` ignored in `eslint.config.mjs`) |
| `npm run test:unit` | **PASS** | All 75 unit test files, including `media-rehost.test.ts` (SSRF/redirect tests) and `logical-backup.test.ts` (`safeMediaDest` + `toSql` guard tests) |
| Daily backup isolated restore drill | **PASS** | 2026-12-04 4-way `keygen → export → decrypt → to-sql → psql` drill: refused without `lh.allow_logical_restore = 'yes'` (exit 3), refused when `system_keepalive.ping_count > 0` (exit 3), refused when `products` non-empty (exit 3), restored all 38 tables identically on disposable DB (exit 0) |
| Targeted prior-#137 rerun | **7 passed** (4.2 m) | `p1-media-rehost.spec.ts` (`2/2`, after Next.js catalog cache revalidation added) + `p1-navigation-editor-g26-g49.spec.ts` (`5/5`) |
| Full isolated Playwright suite (`playwright.isolated.config.ts`) | **317 passed, 1 failed, 2 skipped** (1.7 h) | All 317 executed tests passed, including `p1-media-rehost.spec.ts` (`2/2`) and `p1-navigation-editor-g26-g49.spec.ts` (`5/5`). The 1 failure in `p2-theme-globals-publish.spec.ts` (`"unsafe links are refused; a save without globals keeps the stored header/footer text"`, `beforeAll` → `rollback_failed: invalid_target`) came from a stale `.isolated/run-guard/theme-globals-publish.json` left by an earlier interrupted run before `db reset`. The **2 skipped tests** were the remaining two serial tests in `p2-theme-globals-publish.spec.ts` (`"owner edits header & footer text; draft does not change public pages; publish does; restore reverts"` and `"Settings → SEO title suffix drives page titles; empty keeps the V5 template"`), auto-skipped by Playwright when `beforeAll` failed. `seed-isolated.mjs` now clears `.isolated/run-guard/` on seed. |
| Targeted rerun (`p2-theme-globals-publish.spec.ts --trace=off`) | **3 passed** (54.3 s) | Clean pass after stale guard removal (`--trace=off` bypassed Playwright's Windows `.network` trace-file copy race on rapid `BrowserContext` closes while running all assertions unchanged). Reported honestly as `317/320 + 3/3 rerun` (**PASS WITH 1 HARNESS RERUN**, not a single uninterrupted 320/320 pass; zero product defects observed). |
