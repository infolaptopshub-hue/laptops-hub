# 14 — Rollback and disaster recovery

> **Update (2026-12-03, Hostinger DNS authoritative):** Authoritative DNS moved to Hostinger (`athena`/`apollo.dns-parking.com`, doc 27 §4b). Rollback no longer uses `vercel dns rm` (an older 2026-11-30 procedure). Hosting rollback is a Hostinger bundle redeploy (§4); emergency DNS rollback to Vercel requires editing the A (`@`) and CNAME (`www`) records in **Hostinger hPanel → DNS** (doc 35 §6).

## 1. Principle

- **Vercel stays deployable until Hostinger has run production cleanly for 14 days.** Do not delete the Vercel
  project, its env vars or its domain settings during that time.
- **Rollback is a DNS change back**, plus moving the notification cron back. Nothing else.

**Why rollback is simple:**
- The database is the same Supabase project on both hosts.
- No data lives on Hostinger: no uploads, no local files, no sessions beyond cookies.
- Orders, stock and Auth users therefore need no copy or merge in either direction.

## 2. Rollback triggers (any one)

- Checkout, contact or admin saves fail on Hostinger for more than 10 minutes.
- 5xx on the home page or product pages for more than 5 minutes.
- The CRM (`app.laptopshub.pk`) or `easequran.org` slows or fails because of the Node.js site (shared account).
- Hostinger suspends or throttles the account (entry processes, CPU).
- A security problem specific to the Hostinger set-up.

## 3. Rollback steps (owner or engineering with the owner)

1. **DNS (in Hostinger hPanel → DNS, since Hostinger DNS is authoritative):** point `@` A → `76.76.21.21` and `www` CNAME → `cname.vercel-dns.com` (and re-verify the domain in Vercel if needed).
   - Do not touch `app`, MX, SPF, DKIM, DMARC, CAA or Google verification records.
2. **Vercel:** confirm the production deployment is still "Ready" on the same commit, or redeploy `main`.
3. **Cron:**
   - Disable the Hostinger cron job (`hosting cron-jobs delete <uid>`; the secret file can stay).
   - Re-enable `notification-retry.yml`.
   - Vercel Cron resumes on its own.
4. **Hostinger site:**
   - Leave it running but unreachable on the production name.
   - To stop all writes from it at once: in hPanel remove `SUPABASE_SERVICE_ROLE_KEY` (or set
     `MERCHANT_MUTATIONS_DISABLED=1`) and restart; no rebuild is needed. Or deploy the 503 holding app (§4).
5. **Verify:** run doc 07 checks 5, 6, 9 and 10 against Vercel.

**DNS propagation:** the old records' TTL decides how fast clients return.
- **Lower the TTL to 300 s at least 24 h before cut-over** (doc 13).
- With TTL 300, most clients are back within about 5–30 minutes.

## 4. Hostinger-side rollback (bad build on Hostinger)

- Hostinger keeps the live app in `hbuilds/current` and up to 2 earlier versions (Hostinger documentation).
- Use hPanel → Node.js → Deployments to restore the previous build, or re-deploy the previous path B zip with
  `node scripts/hostinger/deploy-archive.mjs --domain <site> --username <account> --zip <previous.zip>`.
  (`hostinger up` cannot ship a path B bundle: its packer drops `node_modules`.)
- A failed build leaves the running version in place. On 2026-11-29 the first failed staging build never replaced
  anything.
- **Observed on the path B deploys (doc 04 §6):** each deploy is published as its own version ("Copying build output
  to version <build-id>", "Switching current"). Re-deploying the previous zip takes about 9 s and compiles nothing.
  Keep the last two deploy zips and their `MANIFEST.json`.
- **Emergency holding app:** a 613-byte, dependency-free `server.js` that answers 503 + noindex can be deployed the
  same way in about 9 s, if the app must be taken offline without deleting the website. It is not committed: it is
  six lines and is described here.

## 5. Disaster recovery (Supabase is the system of record)

| Loss | Recovery |
|---|---|
| Hostinger site deleted or account suspended | Vercel rollback (§3); or rebuild on Hostinger from Git. No data is lost. |
| Supabase project paused (Free) | Resume it in the dashboard. The keepalive alert email names the project. |
| Supabase data damaged | Restore from the latest dump (doc 06 §3) **into the same project**, only on the owner's written instruction, after a fresh dump of the damaged state. The restore command was rehearsed on 2026-11-30 (doc 06 §3.1). Storage files come from the separate `cms-media` copy. Pro plan adds daily backups (doc 34 B). |
| TLS error after cut-over (certificate not issued) | Roll back DNS (§3) after 30 min at most; see doc 13 §2.6 (HSTS makes the error a hard block). |
| Secrets leaked | Owner decision: rotate in Supabase/Resend, then update Hostinger env vars and the GitHub secret together (doc 05 §3). |
| CRM broken by the Node site | Stop the Node app (hPanel → Node.js → Stop, or delete the Node website). The CRM is a separate website and is never edited. |

## 6. Staging teardown

The staging website `jovial-lightcyan-crab-43.hostingersite.com` holds no data and no secret.

- **Delete:** `hostinger hosting websites delete` on that exact domain, with the owner's OK, once Option B is
  decided.
- **Never** run a delete command without `--domain` set to the staging name.
