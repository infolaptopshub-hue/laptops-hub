# 13 — DNS, SSL and SEO cut-over plan

**Status: NOT STARTED, and not allowed yet.**

**What must happen first:**
1. A passing Hostinger staging deployment (doc 04).
2. The doc 19 decision.
3. The Supabase transfer and its checks (docs 06 and 07).
4. **Explicit written production cut-over authorisation from the owner.**

## 1. Today

- **Zone `laptopshub.pk`:** hosted on **Vercel DNS** (`ns1/ns2.vercel-dns.com`).
- **Apex and `www`:** point to Vercel.
- **`app`:** `45.130.228.253`, the Hostinger CRM. **Never touched.**
- **Other records** (SPF, DKIM, DMARC, verification) must be exported and kept exactly.

**Read-only check, 2026-11-30:**

| Item | Observed |
|---|---|
| Nameservers | `ns1/ns2.vercel-dns.com` |
| `laptopshub.pk`, `www` | A `216.198.79.65` (Vercel) |
| `app` | A `45.130.228.253` (CRM) |
| MX | **none** published (so no mail is received on the domain today; nothing to break, but verify in the zone export) |
| Redirects | `http://laptopshub.pk` → 308 `https://laptopshub.pk` → 308 `https://www.laptopshub.pk`; `http://www` → 308 https |
| HSTS | `max-age=63072000` on www (browsers remember it for 2 years) |
| Certificate | Let's Encrypt, valid to 2027-01-24 (managed by Vercel) |
| `robots.txt` | app version (`Disallow: /admin/ /api/ /order/ /checkout /cart /track-order`) |
| `sitemap.xml` | 200 `application/xml`, 279 URLs |

## 2. Before the cut-over day

1. **Export the full zone from Vercel DNS** (all records) and save it with this document. This is the rollback
   source, so no IP address is ever guessed.
2. **Decide where DNS lives.**
   - **Option 1 (recommended): keep Vercel DNS** and change only the apex and `www` records to the targets Hostinger
     gives for the website. This is the smallest change; MX and other records stay untouched.
   - **Option 2: move the nameservers to Hostinger.** Only after re-creating **every** record there first.
     Wholesale migration is not done casually.
3. **Lower the TTL** of the apex and `www` to 300 s at least 24 h before.
4. **In Hostinger:**
   - Add `laptopshub.pk` and `www.laptopshub.pk` to the Node.js website.
   - Note the exact A/CNAME targets **shown by Hostinger**.
   - Issue SSL. Hostinger's free SSL needs the records to resolve, so plan for minutes of certificate provisioning
     after the switch.
5. **Production env on Hostinger** (doc 05, doc 21 §1):
   - `APP_DEPLOY_ENV=production`, `SITE_URL=https://www.laptopshub.pk`;
   - the service-role key, Resend and `CRON_SECRET` copied from Vercel, entered by or in front of the owner;
   - **COD flags left unset until step 3.6**: while the site is only reachable on its temporary name, no public
     order can be created there;
   - deploy a **path B bundle built with `APP_DEPLOY_ENV=production`** (`scripts/hostinger/build-in-el8.sh`, then
     `deploy-archive.mjs`). HSTS and the apex redirect are fixed at build/run time by that marker (doc 11 §7).
6. **SSL ordering (new risk, 2026-11-30).** Browsers already hold Vercel's 2-year HSTS for `www`. If DNS reaches
   Hostinger before Hostinger's certificate for `www`/apex is active, visitors get a **hard TLS error with no
   "continue" button** until it is. Therefore:
   - ask Hostinger (hPanel → SSL) whether the certificate can be issued before the switch (HTTP-01 needs the record
     to resolve; some panels allow DNS-01 or a pre-issue). If yes, issue it first.
   - if not, switch at the lowest-traffic hour with TTL 300, watch `openssl s_client -servername www.laptopshub.pk`
     every minute, and **roll back (doc 14 §3) if no valid certificate after 30 min**.

## 3. Cut-over (freeze window, owner present)

1. Freeze admin edits.
2. Switch the apex and `www` records to Hostinger's targets.
3. Wait for SSL to become active (§2.6); check `https://www.laptopshub.pk` and `https://laptopshub.pk`.
   - apex → **308** `https://www.laptopshub.pk/…` (done by the app on Hostinger: `src/lib/security/canonical-host.ts`);
   - `curl -sI https://www.laptopshub.pk/` shows `strict-transport-security: max-age=63072000`.
4. Run doc 07 checks 5, 6, 9 and 10, plus doc 08 checks 1–8.
5. Swap the cron schedulers in the order of doc 08 §5. Keep the Vercel project **intact** for 14 days (doc 14).
6. Only now, on the owner's COD decision: set the COD flags on the Hostinger production site and restart it.

## 4. SEO continuity

| Item | Requirement |
|---|---|
| Canonical host | `www.laptopshub.pk` (same as now); `SITE_URL` must be set, or canonicals fall back to `localhost` |
| `robots.txt`, `sitemap.xml` | served by the app; check them after the switch |
| No pre-launch noindex | `SITE_PRELAUNCH` **unset** on Hostinger production; check there is **no** `X-Robots-Tag: noindex` |
| HTTPS redirects | http → https (Hostinger, 301 measured on staging) and apex → `www` (the app, 308, unit test `canonical-host`) |
| HSTS | kept: the app sends it on self-hosted production (unit test `security-headers-config`) |
| Search Console | the Domain property (memory: owned by the business account) keeps working. Submit the sitemap again after the switch. |
| URLs | unchanged; no redirects needed |

## 5. Rollback

Doc 14 §3: restore the exported apex and `www` records.
