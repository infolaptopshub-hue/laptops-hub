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
- **Other records** (MX, SPF, DKIM, DMARC, verification) must be exported and kept exactly.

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
5. **Production env on Hostinger** (doc 05):
   - `APP_DEPLOY_ENV=production`, `SITE_URL=https://www.laptopshub.pk`;
   - the service-role key, Resend, `CRON_SECRET` and COD flags copied from Vercel;
   - then a **rebuild** (path A) or a rebuilt artifact (path B).

## 3. Cut-over (freeze window, owner present)

1. Freeze admin edits.
2. Switch the apex and `www` records to Hostinger's targets.
3. Wait for SSL to become active; check `https://www.laptopshub.pk` and `https://laptopshub.pk` (the apex redirects
   to `www`).
4. Run doc 07 checks 5, 6, 9 and 10, plus doc 08 checks 1–8.
5. Swap the cron schedulers (doc 08 §2). Keep the Vercel project **intact** for 14 days (doc 14).

## 4. SEO continuity

| Item | Requirement |
|---|---|
| Canonical host | `www.laptopshub.pk` (same as now); `SITE_URL` must be set, or canonicals fall back to `localhost` |
| `robots.txt`, `sitemap.xml` | served by the app; check them after the switch |
| No pre-launch noindex | `SITE_PRELAUNCH` **unset** on Hostinger production; check there is **no** `X-Robots-Tag: noindex` |
| HTTPS redirects | http → https and apex → `www` |
| Search Console | the Domain property (memory: owned by the business account) keeps working. Submit the sitemap again after the switch. |
| URLs | unchanged; no redirects needed |

## 5. Rollback

Doc 14 §3: restore the exported apex and `www` records.
