# 29 — Client ownership transfer checklist (owner actions)

Two transfers, done by the owner, **one at a time**, each followed by doc 30 before the next. Engineering never
performs them. Recommended order: **Supabase first** (the store depends on it every second), GitHub a day later.

## A. Before either transfer

- [x] A **fresh** encrypted backup exists: `2026-12-02-final` was taken after the migration and the genuine order,
      restore tested, and its sha256 is in doc 23 §2c (engineering, 2026-12-02).
- [ ] Owner: store it off-site in client-controlled storage, with the passphrase in a password manager.
- [ ] Nameserver move finished and stable (doc 27 §4).
- [ ] No release or migration in progress; GitHub monitors green.

## B. Transfer A — Supabase project `xvmmjkrkgznnakcobmww` (same project, no copy)

Prerequisites (owner, in the Supabase dashboard; doc 23 §3):
- [ ] The client has a Supabase account and an **organisation** where they are **Owner**.
- [ ] That organisation has room for one more Free project (Free plan allows a limited number of active projects
      per organisation) or is on a paid plan.
- [ ] The person transferring is Owner of the current organisation.
- [ ] Re-read Supabase's current "Transfer project" documentation on the day (requirements change).

- [ ] **Same account in both organisations** (Supabase rule, checked 2026-12-02): the account doing the transfer
      must be **Owner** of the current organisation **and a member, with an organisation-wide role, of the client's
      organisation**. The client invites that account into their organisation (Team → Invite), and it accepts. The
      client removes it after doc 30 §A passes.
- [ ] The dialog's **preview** shows no blocker: for example a GitHub connection, an overdue invoice, a feature the target
      plan lacks, or a Vercel-Marketplace-managed organisation (those cannot move into a Supabase-managed one). If it
      lists a blocker, stop and send it to engineering.
- [ ] Moving into a Free organisation removes paid add-ons (there are none today), and there is no undo.

Steps: Project → Settings → General → **Transfer project** → choose the client's organisation → check the
preview → confirm.
The project reference, URL and API keys are expected to stay the same; doc 30 §A verifies it rather than assuming.

## C. Transfer B — GitHub repository `mudasarimamofficial/laptops-hub` (same repository)

What exists today (names only):

| Item | Today | Follows a transfer? |
|---|---|---|
| Repository secret `CRON_SECRET` | Hostinger cron secret | yes (repository secrets move with the repo) — verify |
| Repository variables `KEEPALIVE_MAX_GAP_HOURS`, `NOTIFY_CRON_URL` | set | yes — verify |
| Environment `production` | variables: 5 public build values; secret `HOSTINGER_USERNAME`; **`HOSTINGER_API_TOKEN` not yet set**; required reviewer = current owner account | yes — verify; reviewer must be changed to the client |
| Workflows | `ci`, `supabase-keepalive`, `notification-retry`, `site-health`, `hostinger-release` | yes; scheduled workflows may need re-enabling (Actions tab) |
| Branch protection on `main` | **set 2026-12-01**: PR required, required check `quality`, no force-push; environment `production` requires approval | rules follow the repository — verify; the client replaces the reviewer with their own approver |
| Vercel GitHub app | connected to the old owner's Vercel account | **no**: it stops deploying Vercel previews; harmless once Vercel is retired |
| Visibility | **public** | owner decision: private after the transfer is recommended (old commits contain business contact data; making it private does not erase forks/caches) |

Steps:
1. Client: GitHub account or organisation ready; on a Free organisation, protected branches and environment
   reviewers work for public repositories; for a private repository they need GitHub Team/Pro.
2. Owner: Settings → General → Danger zone → **Transfer ownership** → client account/organisation → confirm.
3. Client: accept; then Settings → Branches → protect `main` (require the `ci` check, no force-push), and
   Settings → Environments → `production` → **Required reviewers** = the client's release approver.
4. Client: create a Hostinger API token (hPanel → Account → API) and add it as environment secret
   `HOSTINGER_API_TOKEN` in `production`. Until then releases are `build-only`.
5. Client: Settings → Notifications — make sure failed-workflow emails reach the person who looks after the store.

## D. Other dependencies still tied to the outgoing developer

| Service | Today | Action |
|---|---|---|
| Vercel project + DNS zone | developer's Vercel account | keep until 2026-12-14 (rollback); then retire (doc 31 §Vercel) |
| Resend (sending domain `send.laptopshub.pk`) | account holding `RESEND_API_KEY` | owner: confirm which account; transfer or create a client account and re-verify the domain, then update the Hostinger env (full save, doc 05 §6) |
| Google Search Console (Domain property) | business Google account (owner) | add the client as Owner |
| Hostinger | client's account | developer access removed after handover |
| WebSouls (registrar) | client's account | none |
| Encrypted backups | `D:\LaptopsHub-Backups` (developer workstation) | copy to client storage; hand over the key separately |
| Supabase access tokens / CLI logins | developer workstation | revoke after doc 30 passes |

Credential rotation (after the client has access, never during a transfer): new `CRON_SECRET` → update Hostinger env
(full save + redeploy) → `~/.lh-cron-auth` → GitHub secret → run the 3 monitors; only then discard the old one.

## E. Ordered checklist (2026-12-01): who does what, in which order

**Before (owner and engineering):**
1. **Done 2026-12-02 (doc 23 §2c):** Engineering refreshed the encrypted backup after the genuine order and the migration (database,
   storage and 964 product images), and recorded its sha256 in doc 23. Owner: copy it off-site and store the passphrase in a password manager.
2. Engineering: confirm the following, and record each in doc 22:
   - `/api/health` = the latest release, and main CI is green;
   - keepalive fresh (`last_ping_at` < 15 min) and both Hostinger crons `ok`;
   - outbox has no stuck rows;
   - DNS answers correctly on Cloudflare, Google and Quad9.
3. Owner: no release, migration or bulk edit in progress. Note the counts from doc 30 §A.4 (engineering provides
   them).

**Transfer 1 — Supabase (owner)**, then engineering runs doc 30 §A. It covers:
- same project ref `xvmmjkrkgznnakcobmww`;
- database, Auth, Storage, RLS, functions;
- Hostinger env unchanged;
- keepalive and notification crons;
- one checkout quote, and staff sign-in.

**Transfer 2 — GitHub (owner), a day later at the earliest**, then engineering runs doc 30 §B. It covers:
- Actions secrets and variables, environment `production` and its reviewer;
- branch protection on `main`;
- the scheduled workflows (re-enable them if GitHub disabled them);
- one `build-only` release;
- local remotes updated.

**After both transfers:**
| Area | Check / action | Owner of the action |
|---|---|---|
| Hostinger deployment access | client hPanel account; `HOSTINGER_API_TOKEN` created by the client and stored as a `production` environment secret; developer access removed | client |
| Keepalive and notifications | Hostinger crons `*/30` keepalive, `*/10` notifications; GitHub keepalive / notification-retry / site-health still scheduled | engineering verifies |
| Resend | which account owns `send.laptopshub.pk`; transfer or re-verify on a client account, then a full env save (doc 05 §6) | owner |
| Google Search Console | Domain property verified (apex TXT kept); client added as Owner | owner |
| DNS | WebSouls registrar → Hostinger athena/apollo; Hostinger zone in the client account; no change needed | client (already) |
| Backup custody | encrypted backups in client storage; developer copies deleted after confirmation | owner |
| Client administrator access | client staff account in Admin → Staff as `owner`; outgoing developer accounts deactivated | owner |
| Monitoring and recovery | failed-workflow emails reach the client; Supabase org emails reach the client; doc 14 rollback and doc 23 restore known to the client | client |
| Credential rotation | `CRON_SECRET`, then the Supabase service key if desired — only after access is confirmed (above) | engineering with owner |
| Vercel | kept until **≥ 2026-12-14** and 7 stable days on Hostinger DNS (doc 27 §5); then retired | owner |

Official handover is declared only when both transfers and doc 30 §A and §B have passed.
