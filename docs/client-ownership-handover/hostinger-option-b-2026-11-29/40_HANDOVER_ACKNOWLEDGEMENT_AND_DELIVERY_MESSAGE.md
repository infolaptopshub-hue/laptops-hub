# 40 — Handover acknowledgement and client delivery message (DRAFT until both transfers pass)

The final certificate line in §3 is filled in only after Transfer A and Transfer B have been verified (doc 30 §A and
§B) and the owner accepts. Nothing here creates or cancels a contractual obligation. Any existing agreement between
the parties prevails.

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

## 2. Client delivery message (draft; sent by the owner, not by engineering)

> Laptops HUB is now running on your own Hostinger account at https://www.laptopshub.pk, with the original store
> preserved: the same products, prices, settings, staff accounts, order history and database.
>
> **What was done**
> - Moved the application from Vercel to your Hostinger hosting.
>   - Hostinger's servers use older Linux system libraries than Next.js's native compiler expects. We therefore build the
>     site off the server, in an identical Linux environment, using Next.js's portable WebAssembly/webpack build.
>   - We upload a ready-made package. This avoids heavy builds on the shared server and protects your CRM and other sites.
> - Kept the existing Supabase database, the same project, with no reset or copy. The business records and the first
>   genuine cash-on-delivery order (Rs 95,410) are intact. That order was verified end to end: storefront, checkout,
>   database, Admin and staff email.
> - Strengthened production safety:
>   - product edits save as one database transaction, so a failure can no longer save half an edit;
>   - concurrent edits and stock changes cannot silently overwrite each other;
>   - stricter security headers;
>   - protected cron endpoints and least-privilege database functions.
> - Email: order alerts are sent from send.laptopshub.pk and were delivered successfully.
> - Supabase activity protection: scheduled jobs on Hostinger, with GitHub as a second scheduler, write a real
>   database heartbeat every few minutes and alert by email if they fail. This reduces the risk that the Free-plan project
>   is paused for inactivity. It cannot remove that risk entirely.
> - DNS: when the nameservers moved to Hostinger, a delegation mismatch made the site unreachable for some networks
>   for a period. It was diagnosed and corrected. All major public resolvers now return the correct address, and the
>   certificates are valid until January 2027.
> - Backups: full encrypted backups were taken and test-restored before and after the last database change. A daily
>   encrypted backup runs on your hosting (doc 34).
> - Deployment: releases are built by GitHub, approved by you, and installed on Hostinger. Earlier versions are kept
>   for rollback.
>
> **Ownership:** Supabase and GitHub are transferred to your accounts (dates: …). After each transfer, everything
> was re-verified (doc 30).
>
> **Remaining agreed items:** … (for example: Vercel kept until … for rollback; product photos moving off Shopify
> after your media decision; customer order emails off until you switch them on).
>
> **Your guide:** doc 39 explains daily work, monthly checks, accounts and what to do in an emergency.

## 3. Certificate (filled in after both transfers)

| Gate | Result |
|---|---|
| Supabase belongs to the client (doc 30 §A) | |
| GitHub belongs to the client (doc 30 §B) | |
| Hostinger, domain, DNS: client | |
| Client admin access works | |
| Ordering works; genuine order records intact | |
| Product media accessible | |
| Notifications operational | |
| Automatic deployment works | |
| Backups held by the client | |
| Keepalive + monitoring alerts reach the client | |
| No essential runtime on the developer's computer or credentials | |
| Developer access removable / removed | |
| Agreed exceptions | |

Final status line, to be issued only when every gate passes:
`CLIENT OWNERSHIP TRANSFERRED — PRODUCTION ECOMMERCE SYSTEM OPERATIONAL — TECHNICAL HANDOVER COMPLETE`.
