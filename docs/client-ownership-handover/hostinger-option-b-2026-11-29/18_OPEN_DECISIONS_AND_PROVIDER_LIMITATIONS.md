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
| D-B6 | Merge draft PR #117 | merge / keep as draft | pushed and open as a **draft**; CI green. Merging changes Vercel's build inputs (config `.mjs`, `@after` files, middleware); the Vercel preview builds it. Owner authorisation required. |
| D-B7 | Delete the staging website when finished | `hosting websites delete` on the exact staging domain | after the decision |
| D-B8 | Product images hosted on `cdn.shopify.com` (964 rows) | keep as is / copy into Supabase `cms-media` and rewrite the rows (data change) | images backed up 2026-11-30 (doc 23 §2); owner decides before closing the Shopify store |
