# 35 — Final security, privacy and operational acceptance (2026-12-02)

Read-only production checks plus the isolated regression record. Values of secrets are never written here.

## 1. Baseline (production, 2026-12-02 ~13:00 UTC)

| Item | Value |
|---|---|
| GitHub `main` | `00de852` (PR #136); CI, keepalive, notification-retry, site-health green on it |
| Live release (`/api/health`) | `c722685`; no application-code difference to `main` |
| Supabase | `xvmmjkrkgznnakcobmww`, ledger head `20261201160000`, database 16 MB, Storage 1 object |
| Catalog | 235 products (233 not deleted), 237 variants, 964 photos (all Shopify CDN, rights pending), 16 collections |
| Orders | 2, both `placed` / `unpaid_cod`, nothing collected (the 2026-11-18 order and the genuine 2026-12-01 Rs 95,410 order) |
| Staff | 2 memberships |
| Commerce settings | "Storewide 5% Off" active (no end date); zone "All Over PK" Rs 360 delivery + Rs 50 COD; COD enabled |
| Notifications | outbox: 2 accepted, 0 pending/failed; staff alert recipient: 1 business Gmail address (not the developer's); customer emails OFF; inquiry alerts OFF; sender `send.laptopshub.pk` |
| Keepalive | `ping_count` 481 at 12:50 UTC, last source Hostinger cron (388 at 01:30 → about 8/h) |
| Hostinger cron | 2 jobs: keepalive and notifications (secret read from `~/.lh-cron-auth`, pinned to the server IP) |
| DNS / TLS | athena/apollo authoritative (UDP+TCP); Cloudflare, Google, Quad9, OpenDNS all `45.130.228.253`; CAA sectigo/pki.goog/letsencrypt; no DS (DNSSEC off, consistent); certificates to 2027-01-22 (apex/www) and 2027-01-23 (app); http→https 301; apex→www 308 with path and query kept; HSTS 2 years |
| CRM `app.laptopshub.pk` | 200 |

## 2. Security

| Check | Verdict | Evidence |
|---|---|---|
| Admin auth, roles, cross-origin, cron secrets, anon table access, headers | PASS | Doc 25 (live 2026-12-02): admin PATCH/PUT 401 anonymous, cross-origin 403, crons 401 without the secret, anon `orders` 42501, HSTS/XFO/nosniff |
| Server-only functions (`save_product_edit`, `sync_product_variants`, `create_cod_order`, `touch_keepalive`, COD corrections) | PASS | Execute granted to `service_role` only; anon REST call 401 (doc 25 §4e); restore test shows grants intact |
| Storage writes | PASS | No insert/update/delete policy on `storage.objects`; anon upload 403 (RLS), anon delete 403 (rehearsal, doc 32 §4) |
| New backup route | PASS (unit) | Bearer `CRON_SECRET` with constant-time compare; refuses directories inside the app or `public_html`; holds only a public key |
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
