# 40 — Handover acknowledgement and client delivery message (final text, 2026-12-06)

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

## 2. Client delivery message (final, ready to send; NOT YET SENT as of 2026-12-06)

Sender: the developer, from their own email or WhatsApp, to the business owner. It contains no passwords or keys.
No approved sending channel was available to engineering, so it has not been sent.

> **Subject: Laptops HUB — handover of your website, accounts and backups**
>
> Assalam o Alaikum,
>
> Your Laptops HUB store and its management system are now fully yours. Here is a short summary and the few steps
> only you can do.
>
> **1. Your website and Admin**
> - Store: https://www.laptopshub.pk — Admin: https://www.laptopshub.pk/admin
> - Your business account is the Admin **Owner**. Please sign in once yourself to confirm you know the password
>   (use "Forgot password" if not).
>
> **2. Your accounts (all in the business name)**
> - Hosting and domain: your Hostinger account (plan renews automatically, next renewal August 2030).
> - Database and images: Supabase, organization "Laptops Hub-Works", on the **free plan**. You are the Owner.
> - Code: GitHub, account `infolaptopshub-hue`. You approve every production release.
> - Email sending: Resend, domain `send.laptopshub.pk`. You are the only member.
> Both transfers (Supabase and GitHub) were completed and re-checked on 5 December.
>
> **3. What runs by itself**
> - Every 10 and 30 minutes, small scheduled jobs keep the free database active and send order alerts. This lowers the
>   risk of the free plan pausing the database. It cannot remove that risk completely.
> - Every night at 02:40 (Pakistan time) an encrypted database backup and a copy of all product images are saved on your
>   Hostinger account. 14 daily, 8 weekly and 6 monthly backups are kept.
> - Current usage is small: about 1–7% of the free allowances, and about 1% of your hosting disk.
>
> **4. Your private recovery copy**
> - A complete encrypted recovery package is in your Google Drive, folder
>   "Laptops HUB Recovery Package 2026-12-06 (encrypted, no keys)". We downloaded it back and tested that it opens.
> - It cannot be opened without four recovery secrets (three passphrases and one key file). These are **not** in Drive
>   and are **not** in this message. I will hand them to you in person on a USB stick. Please put them in your password
>   manager and keep one offline copy. If they are lost, the backups cannot be opened.
> - Once a month, download the newest backup file from Hostinger and add it to that Drive folder (steps in the package,
>   doc 40 §9.1).
>
> **5. Please do these (about 20 minutes)**
> 1. Receive the USB with the recovery secrets and save them in your password manager.
> 2. Turn on two-step login for your GitHub account (Settings → Password and authentication). Resend also uses this login.
> 3. Turn on two-step login for Supabase (Account → Security).
> 4. Sign in to the Admin yourself once.
> 5. Optional but recommended: in Resend, replace the full-access key with a sending-only key (I can guide you on a call).
>
> **6. Later, with your approval**
> - The old Shopify store can be closed from **11 December** and the old Vercel copy from **14 December**, only after you
>   approve. My temporary developer access is removed after at least 7 stable days, also only after you approve.
>
> **7. Please reply to confirm**
> Please reply with: "I confirm I received the Laptops HUB handover, I can access my accounts and the recovery copy,
> and I accept the delivery, with Shopify/Vercel closure and developer-access removal deferred as described."
>
> Ongoing maintenance, fulfilment, stock, prices, content and renewals are your responsibility from now on. New
> features or support are a separate arrangement.

## 3. Certificate (status 2026-12-06)

| Gate | Result |
|---|---|
| Supabase belongs to the client (doc 30 §A) | PASS: org Laptops Hub-Works, client Owner, Free plan |
| GitHub belongs to the client (doc 30 §B) | PASS: `infolaptopshub-hue`, same repo ID; client is sole `production` reviewer |
| Hostinger, domain, DNS: client | PASS: client Hostinger account; plan renews 2030-08-11 |
| Client admin access works | PASS (technical): business Owner session verified in Admin. Client to confirm they hold the password |
| Ordering works; genuine order records intact | PASS: 2 orders, totals unchanged |
| Product media accessible | PASS: 2,845 objects on Supabase Storage, no Shopify dependency |
| Notifications operational | PASS: Resend domain verified, outbox 0 failed |
| Automatic deployment works | PASS (manual release path accepted; one-click optional) |
| Backups held by the client | PARTIAL: encrypted package in client Drive and verified; recovery secrets not yet in client custody |
| Keepalive + monitoring alerts reach the client | PASS: keepalive advancing; GitHub production reviewer is the client |
| No essential runtime on the developer's computer or credentials | PASS |
| Developer access removable / removed | DEFERRED: ≥ 7 stable days + client approval |
| Agreed exceptions | Shopify ≥ 2026-12-11, Vercel ≥ 2026-12-14, Resend key change recommended |

Final status line, issued only after the client's reply and the credential hand-over:
`LAPTOPS HUB — OFFICIAL CLIENT DELIVERY COMPLETE`. **Not yet issued.**
