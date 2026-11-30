# 29 — Client ownership transfer checklist (owner actions)

Two transfers, done by the owner, **one at a time**, each followed by doc 30 before the next. Engineering never
performs them. Recommended order: **Supabase first** (the store depends on it every second), GitHub a day later.

## A. Before either transfer

- [ ] A **fresh** encrypted backup exists (the 2026-11-30 06:45 backup predates live orders). Doc 23 §2 procedure;
      store it off-site in client-controlled storage; record its sha256 in doc 23.
- [ ] Nameserver move finished and stable (doc 27 §4).
- [ ] No release or migration in progress; GitHub monitors green.

## B. Transfer A — Supabase project `xvmmjkrkgznnakcobmww` (same project, no copy)

Prerequisites (owner, in the Supabase dashboard; doc 23 §3):
- [ ] The client has a Supabase account and an **organisation** where they are **Owner**.
- [ ] That organisation has room for one more Free project (Free plan allows a limited number of active projects
      per organisation) or is on a paid plan.
- [ ] The person transferring is Owner of the current organisation.
- [ ] Re-read Supabase's current "Transfer project" documentation on the day (requirements change).

Steps: Project → Settings → General → **Transfer project** → choose the client's organisation → confirm.
The project reference, URL and API keys are expected to stay the same; doc 30 §A verifies it rather than assuming.

## C. Transfer B — GitHub repository `mudasarimamofficial/laptops-hub` (same repository)

What exists today (names only):

| Item | Today | Follows a transfer? |
|---|---|---|
| Repository secret `CRON_SECRET` | Hostinger cron secret | yes (repository secrets move with the repo) — verify |
| Repository variables `KEEPALIVE_MAX_GAP_HOURS`, `NOTIFY_CRON_URL` | set | yes — verify |
| Environment `production` | variables: 5 public build values; secret `HOSTINGER_USERNAME`; **`HOSTINGER_API_TOKEN` not yet set** | yes — verify |
| Workflows | `ci`, `supabase-keepalive`, `notification-retry`, `site-health`, `hostinger-release` | yes; scheduled workflows may need re-enabling (Actions tab) |
| Branch protection on `main` | **none** | — set it after transfer (below) |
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
