# 40 — Handover acknowledgement and client delivery message (READY FOR CLIENT ACKNOWLEDGMENT)

Both infrastructure transfers (Supabase and GitHub) and post-transfer verification (doc 30 §A and §B) completed on **2026-12-05**. The final delivery line in §3 is recorded only when client custody, account access verification, and genuine client acceptance are confirmed. Nothing here creates or cancels a contractual obligation. Any existing agreement between the parties prevails.

## 1. Transition of operational responsibility

After a successful ownership transfer and client acceptance:

1. The client controls the Laptops HUB business and its infrastructure: Hostinger, the domain, the DNS zone,
   Supabase, GitHub, email sending, Search Console, backups and monitoring.
2. The client controls products, stock, prices, discounts, orders, refunds and all commercial and legal policies.
3. The client controls account credentials and decides who is authorised staff.
4. The client pays hosting, domain and provider renewals and any provider charges.
5. The client is responsible for monitoring, routine backups and their safekeeping (doc 34, doc 39 §5).
6. The client arranges ongoing security updates and maintenance with a developer of their choice.
7. New features and ongoing technical support are separate services, unless an existing agreement already includes them.

## 2. Client delivery message (ready to send by authorized sender)

> Laptops HUB is now running on your own Hostinger account at https://www.laptopshub.pk, with the original store
> preserved: the same products, prices, settings, staff accounts, order history and database.
>
> **What was done**
> - Moved the application from Vercel to your Hostinger hosting (`c1fdffe6da99dc7a978cf3487f06c391eae7a64f`).
>   - Hostinger's servers use older Linux system libraries than Next.js's native compiler expects. We therefore build the
>     site off the server, in an identical Linux environment, using Next.js's portable WebAssembly/webpack build.
>   - We upload a ready-made package (`lh-release-c1fdffe6da99.zip`). This avoids heavy builds on the shared server and protects your CRM (`app.laptopshub.pk`) and other sites.
> - Kept the existing Supabase database (`xvmmjkrkgznnakcobmww`), the same project, with no reset or copy. The business records (235 products, 237 variants, 964 product images) and the first genuine cash-on-delivery order (Rs 95,410) are intact.
> - Moved all 964 product photos and the 7 active homepage images off Shopify CDN onto your own Supabase Storage (`cms-media`, 2,845 objects / 133.79 MB). Zero live storefront images load from Shopify.
> - Strengthened production safety:
>   - product edits save as one database transaction, so a failure can no longer save half an edit;
>   - concurrent edits and stock changes cannot silently overwrite each other;
>   - stricter security headers (HSTS, nosniff, X-Frame-Options);
>   - protected cron endpoints and server-only (`service_role`) database functions.
> - Email: order alerts are sent from `send.laptopshub.pk` and were delivered successfully.
> - Supabase activity protection: scheduled jobs on Hostinger (every 30 minutes and every 10 minutes), with GitHub Actions as supplementary monitoring, write a real database heartbeat and alert by email if they fail. This reduces the risk that the Free-plan project is paused for inactivity, subject to Supabase's Free-plan rules and service availability.
> - DNS: when the nameservers moved to Hostinger (`athena.dns-parking.com` / `apollo.dns-parking.com`), a delegation mismatch made the site unreachable for some networks for a period. It was diagnosed and corrected. All major public resolvers now return `45.130.228.253`, and the SSL certificates are valid until January 2027.
> - Backups: full encrypted backups (`lh-backup-2026-12-04-final.tar.gpg`), a complete encrypted media archive (`lh-media-2026-12-05-complete.tar.gpg`), and a verified daily-format export (`lh-db-2026-12-05-verified.lhbk`) were produced and restore-tested in isolated PostgreSQL 17. A daily encrypted backup and incremental media mirror run on your Hostinger account at 21:40 UTC (`02:40 PKT`).
> - Deployment: releases are built by GitHub Actions and deployed to Hostinger. Earlier versions are kept for rollback.
>
> **Ownership:** Both Supabase (project `xvmmjkrkgznnakcobmww` → organization `Laptops Hub-Works` `srhmkxfycqghnheoormp`) and GitHub (`infolaptopshub-hue/laptops-hub`, ID `1427979451`) were transferred on **2026-12-05** and verified (doc 30 §A and §B; documentation PRs #140 and #141 merged).
>
> **Remaining agreed items & deferred actions:**
> - **Client actions needed to close custody & security:** see `00_START_HERE/CLIENT_ACTIONS_REQUIRED.md` (download the server `.lhbk` from hPanel `/home/u272872974/lh-backups/`, copy the delivery package and separate credential custody folder to client storage, store passphrases/keys in your password manager and verify one decrypt, confirm Supabase dashboard sign-in/MFA & monthly usage, confirm Resend ownership and rotate to a client `sending_access` key, sign in to `/admin`, and update GitHub `production` environment required reviewer to `infolaptopshub-hue`).
> - **Customer order emails:** currently OFF until you test and enable them in Admin → Settings → Notifications.
> - **Shopify:** kept open until at least **2026-12-11** (7 days of stable image serving) before closing.
> - **Vercel:** kept as emergency rollback until at least **2026-12-14** before retirement.
> - **Developer access removal:** after 7+ stable days, verified client custody/access, and your authorization.
>
> **Your guide:** doc 39 explains daily work, monthly checks, accounts and what to do in an emergency.

## 3. Acceptance certificate (status as of 2026-12-05 16:35 UTC)

| Gate | Result | Notes |
|---|---|---|
| Supabase belongs to the client (doc 30 §A) | PASS (API) / CLIENT SIGN-IN PENDING | Project `xvmmjkrkgznnakcobmww` in org `srhmkxfycqghnheoormp`; `infolaptopshub@gmail.com` is `Owner`; client dashboard sign-in + MFA + usage check pending |
| GitHub belongs to the client (doc 30 §B) | PASS (admin) / REVIEWER UPDATE PENDING | `infolaptopshub-hue/laptops-hub` (ID `1427979451`); client updates `production` env `required_reviewers` |
| Hostinger, domain, DNS: client | PASS (account) / DASHBOARD CHECK PENDING | Account `u272872974`, WebSouls domain, Hostinger DNS; hPanel resource metrics & `.lhbk` download require client hPanel login |
| Client admin access works | PARTIAL | `/admin` reachable, 2 admin memberships intact; client personal `/admin` sign-in pending |
| Ordering works; genuine order records intact | PASS | Live checkout quote 200 (`Rs 46,960` on Dell 5400); genuine order Rs 95,410 intact |
| Product media accessible | PASS | 2,845 objects in `cms-media`; homepage/collection/PDP verified with 0 Shopify CDN requests |
| Notifications operational | PASS (as configured) / RESEND ROTATION PENDING | Outbox 2 accepted, 0 stuck; client confirms Resend ownership and rotates `full_access` key to `sending_access` |
| Deployment and rollback ready | PASS (manual) / ONE-CLICK OPTIONAL | `deploy-archive.mjs` verified; `HOSTINGER_API_TOKEN` optional |
| Backups held by the client | PENDING CLIENT CUSTODY | Packages & checksums verified locally; client must copy package + credentials separately, download server `.lhbk`, and verify decrypt |
| Keepalive + monitoring alerts reach the client | PASS (keepalive) / ALERTS PARTIAL | `ping_count` 1,102 (`2026-12-05T16:20:05Z`); client updates GitHub workflow alert routing and optional UptimeRobot |
| No essential runtime on the developer's computer or credentials | PASS | Runtime runs on Hostinger + Supabase + GitHub Actions |
| Developer access removable / removed | DEFERRED | Remove after 7+ stable days, verified custody/access, and client authorization |
| Agreed exceptions | ACCEPTED AS DEFERRED | Shopify ≥ 2026-12-11; Vercel ≥ 2026-12-14 |

**Current verdict:** `PRODUCTION OPERATIONAL — BOTH INFRASTRUCTURE TRANSFERS VERIFIED — TECHNICAL ACCEPTANCE COMPLETE (AWAITING CLIENT CUSTODY, ACCOUNT VERIFICATION & OFFICIAL ACKNOWLEDGMENT)`

Final status line, to be issued only when client custody, account verification, credential transition, and genuine client acknowledgment are confirmed:
`LAPTOPS HUB — OFFICIAL CLIENT DELIVERY COMPLETE`.
