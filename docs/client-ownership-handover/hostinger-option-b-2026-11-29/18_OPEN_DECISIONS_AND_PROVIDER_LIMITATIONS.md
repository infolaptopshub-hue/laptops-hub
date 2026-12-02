# 18 — Open decisions and provider limitations

## 1. Provider limitations (verified)

| # | Limitation | Source | Impact on Laptops HUB | Handled by |
|---|---|---|---|---|
| L1 | Server glibc 2.28 (CloudLinux 8): Next.js 16 native SWC and Turbopack cannot run | Hostinger build log; Hostinger support article; container reproduction | must build with webpack + WASM SWC (slower: about 7 min vs 1 min) | `build:hostinger`, code fixes B3–B6 (doc 03) |
| L2 | Builds run on the same server as the CRM and easequran.org | build paths in Hostinger logs | a 7–9 min build may affect them (doc 19: unresolved) | path B, the off-server artifact (doc 03 §5) |
| L3 | NPROC 120 / entry processes 60 shared by all sites; Next uses about 10–11 threads per process; `www` + apex = 2 processes | Hostinger Node.js limits page | about 22 of 120 for the app, plus PHP for the CRM and easequran.org | monitor hPanel; never add more Node sites |
| L4 | 120 s request limit; no always-on workers; no inbound WebSockets; no custom ports | same | none needed; cron replaces Vercel Cron | doc 08 |
| L5 | No resource-usage API (hPanel only) | every CLI command group checked | resource evidence needs the owner's sign-in | doc 19 §4 |
| L6 | No Edge network or CDN in front of dynamic pages like Vercel's; one server in Singapore | plan | time to first byte from Pakistan not measured yet | doc 12 §3 |
| L7 | Shared plan, no root, no Docker, no PostgreSQL | doc 38 | Supabase stays hosted (Option B) | — |
| L8 | The deploy pipeline always runs `npm install`; `hostinger up` drops `node_modules`; `start-build` requires a build script | build logs, CLI dry run (doc 04 §6.1) | a standalone bundle must keep its modules in `./app` and carry a no-op build script | `package-standalone.mjs` |
| L9 | Hostinger's CDN replaces `robots.txt` on the temporary `*.hostingersite.com` subdomain | staging check | none on staging; **recheck on the real domain** | doc 13 §4 |
| L10 | Proxy appends to `X-Forwarded-For`/`X-Forwarded-Host`, overwrites `X-Real-IP`; adds no HSTS; no apex → www redirect (Vercel's edge did both) | header probe on staging, 2026-11-30 | rate-limit bypass, HSTS loss, duplicate apex host | fixed in code (doc 11 §7) |
| L11 | Free SSL is issued only after DNS resolves to Hostinger, while browsers hold a 2-year HSTS for `www` | doc 13 §2.6 | possible hard TLS error at cut-over | pre-issue if hPanel allows; else 30-min rollback trigger |

## 2. Decisions only the owner can take

| # | Decision | Options | Engineering recommendation |
|---|---|---|---|
| D-B1 | **Review the incident graphs** (doc 19 §4) | sign in to hPanel and share the 16:00–17:30 UTC view | needed before anything else on Hostinger |
| D-B2 | Allow **one** staging deploy by path B (no server build) | yes / no | **Done 2026-11-29** under the mandate's conservative criteria (doc 19 §7). There were 2 deploys of 9 s each: the second shipped a fix found on staging. |
| D-B3 | Production host | (a) Hostinger shared (Option B), only if staging and 24 h of graphs pass; (b) stay on Vercel and move to a client-owned Vercel Pro team (doc 34 A, about US$20/month); (c) a Hostinger VPS (doc 38 §5, from PKR 38,388 first year for KVM 2) | decide after D-B2's evidence. If the shared plan shows any contention, (b) is the low-risk choice and the Hostinger plan keeps serving the CRM. |
| D-B4 | Supabase transfer timing | the owner transfers project `xvmmjkrkgznnakcobmww` (doc 06) | after Hostinger staging is proven (per the mandate); independent of the host decision |
| D-B5 | DNS location | keep Vercel DNS and change 2 records, or move the nameservers | keep Vercel DNS (doc 13 §2) |
| D-B6 | Merge draft PR #117 | merge / keep as draft | **DONE 2026-11-30:** merged on the owner's approval (`232e2fa`); `main` CI and the Vercel production deploy succeeded. |
| D-B7 | Delete the staging website when finished | `hosting websites delete` on the exact staging domain | after the decision |
| D-B8 | Product images hosted on `cdn.shopify.com` (964 rows) | keep as is / copy into Supabase `cms-media` and rewrite the rows (data change) | images backed up 2026-11-30 (doc 23 §2); owner decides before closing the Shopify store |

## 3. D-B8 — product images: migration plan (prepared 2026-12-01, NOT executed)

**Today:**
- All 964 `product_media` rows (705 unique files) load from `cdn.shopify.com`.
- Their media rights are `pending`.
- A verified copy of every file (sha256 each) is in the encrypted backup (doc 23 §2b, `SHOPIFY_MEDIA_MANIFEST.json`).

**Risk if the Shopify store is closed first:**
- Shopify removes the store's files once the store is closed (its CDN URLs stop working).
- Every product page, collection card, search result and order email would then show broken images. This holds
  whatever the hosting.
- **Do not close or downgrade the Shopify store until the migration below has been executed and verified**, or until
  the owner has replaced the photos.

**Plan.** Each step is reversible, and nothing is published or approved without the owner.

1. **Authorization (owner).** For each image, confirm that Laptops HUB may use it: own photo, or supplier permission.
   Images that are not authorized are **not migrated**; the owner replaces them with new photos in Admin → product →
   Media.
2. **Copy, not move.** For the authorized files, upload the backed-up bytes to Supabase Storage `cms-media` under
   `products/<handle>/<sha256>.<ext>`. Check each upload's sha256 against the manifest. Production rows are not
   touched yet.
3. **Verify.** Every new URL returns 200 with the expected content type and size, from the storefront domain's
   point of view (CSP `img-src` already allows the Supabase host — check before step 4).
4. **Switch in batches**, one data change per batch with owner approval (for example 50 products):
   - Rewrite `product_media.url` from the Shopify URL to the `cms-media` URL in one transaction per batch.
   - Keep the old URL in an audit row (`product_media.migrate`) so a batch can be reverted with one update.
   - The storefront refreshes through the normal catalogue refresh.
5. **Check after each batch.** The PDPs, collection cards and sitemap image entries show the new host, and nothing
   is broken (the site-health workflow plus a scripted 200 check of every switched URL).
6. **Rights flag.** `media_approval` / per-image approval is set to approved **only by the owner in Admin** — never by
   the migration script.
7. **Only after all authorized images are switched and verified for 7 days** may the Shopify store be closed.
   Unauthorized images must have been replaced first.

**Rollback:** per batch, restore the old URLs from the audit rows (works while Shopify still serves the files).
**Effort and capacity:** 91 MB is well within the Supabase Free storage quota. Egress grows with traffic; watch
usage in the Supabase dashboard after the switch.
