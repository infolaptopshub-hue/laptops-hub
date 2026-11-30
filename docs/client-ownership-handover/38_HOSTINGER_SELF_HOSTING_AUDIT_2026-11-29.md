# 38 — Hostinger full self-hosting eligibility audit (2026-11-29)

**Verdict: C. FULL SELF-HOSTING REQUIRES A VPS OR PLAN CHANGE.**

The product the client actually bought is **shared web hosting** ("Unlimited Web Hosting", internal plan
`hostinger_business_v5`). It is not Cloud hosting and not a VPS. It has:
- no root access;
- no Docker;
- no PostgreSQL (the account's database service is MySQL);
- about 3 GB RAM per account, below Supabase's own 4 GB minimum.

The existing subscription cannot run the full Laptops HUB backend (PostgreSQL + Supabase Auth/Storage/REST + jobs)
without buying a VPS or changing the plan.

**Method:** read-only. The authenticated Hostinger CLI (`hostinger`, Hostinger API) used `list`, `get` and `status`
commands only, plus public DNS lookups and Hostinger's and Supabase's own documentation.
- Nothing was installed, created, changed, paused, deployed or purchased.
- No DNS record was touched.
- Account usernames and client IDs are left out of this file on purpose (the repository is public).

## 1. Everything on the Hostinger account (verified via API, 2026-11-29)

| Subscription | Status | Term | Price (PKR) | Next billing |
|---|---|---|---|---|
| **Unlimited Web Hosting** | active, auto-renew on | **4 years** (created 2026-08-25) | 110,352 for the term | **2030-08-11** |
| .ORG domain | active | 1 year | 5,155 | 2027-08-12 |
| Starter Business Email (×2) | in trial | 1 year | 4,788 and 9,576 | 2027-09-10 and 2027-08-26 |

- **VPS:** none. `vps virtual-machines list` returns an empty list. There is no Cloud hosting subscription either.
- **The term is 4 years, not 3.** The API shows a 4-year billing period, active until its next billing date of
  2030-08-11 (`expires_at` is empty because it auto-renews).

**Websites on the one hosting order:**

| Website | Type | What it is |
|---|---|---|
| `app.laptopshub.pk` | main | The Laptops HUB CRM: PHP 8.3 files (`account.php`, `upload_product_image.php`) and a large static `index.html`. No Node.js build. SSL active (lifetime Hostinger SSL, current certificate to 2027-01-23), HTTPS redirect on. |
| `easequran.org` | add-on | A **different business** on the same account, with one MySQL database (7 MB of 3,072 MB). Outside this mission; not touched. |

## 2. Where `laptopshub.pk` and `app.laptopshub.pk` live

| Name | Points to | Served by |
|---|---|---|
| `laptopshub.pk`, `www.laptopshub.pk` | Vercel (`216.198.79.x`, `64.29.17.65`) | Vercel. Not a website on this Hostinger account. |
| DNS zone `laptopshub.pk` | nameservers `ns1/ns2.vercel-dns.com` | Vercel DNS. The domain is not in this Hostinger account's domain portfolio. |
| `app.laptopshub.pk` | `45.130.228.253` | This Hostinger shared plan (the CRM) |

So the Hostinger subscription serves only the CRM subdomain today. The storefront, admin and APIs run on Vercel;
data, auth and storage run on Supabase (`xvmmjkrkgznnakcobmww`).

## 3. What the purchased plan offers

Official limits for "Unlimited" (Business) web hosting, from
[Hostinger: parameters and limits](https://www.hostinger.com/support/6976044-parameters-and-limits-of-hosting-plans-in-hostinger/).
That page is based on plan version v6; this account is on **v5**, so small differences are possible.

| Resource | Plan (shared) | Notes |
|---|---|---|
| CPU | 2 cores | shared-hosting limits, not dedicated |
| RAM | 3 GB | per account, shared by every site on it (the CRM and easequran.org included) |
| Disk | 50 GB | 600,000 inodes |
| Databases | MySQL only, 3 GB per database | the API's database service is MySQL (port 3306, phpMyAdmin). No PostgreSQL. |
| Node.js apps | yes, Node 18/20/22/24, Next.js listed | [Hostinger Node.js guide](https://www.hostinger.com/support/how-to-deploy-a-nodejs-website-in-hostinger/). Limits found by search (not on that page): 5 Node.js sites, about 120 processes, 60 entry processes, requests stopped after 120 s, no inbound WebSockets, no always-running background workers. npm cannot be run over SSH. |
| Root access / Docker | **no** | Docker exists only under the API's `vps` commands; web and Cloud plans have no root. |
| Cron jobs | yes (API supports them; none exist today) | for short scheduled commands, not long-running services |
| SSL | yes (free, active on `app`) | — |
| Email | Hostinger mail (two mailboxes in trial) | outbound app email for Laptops HUB uses Resend today |
| Backups | account backups per the plan | not inspected; no PostgreSQL to back up here anyway |
| Firewall / monitoring | managed by Hostinger at the shared-server level | no per-account firewall API on web hosting |

## 4. Can each part of Laptops HUB run there?

| Component | Needs | On this plan | Result |
|---|---|---|---|
| Next.js storefront + admin + API routes | Node.js server, middleware, server rendering | Node.js apps are supported, but with a 120 s request limit, no background workers, shared 3 GB | **Possible in principle; not recommended.** It would share CPU and RAM with the live CRM, and still needs a database elsewhere. |
| PostgreSQL (45 migrations, RLS, RPCs, triggers) | PostgreSQL 15+ | **Not offered** (MySQL only) | **No** |
| Supabase Auth, REST (PostgREST), Storage, Realtime, Studio | the Supabase Docker stack (about a dozen containers) | **No Docker, no root** | **No** |
| Scheduled jobs (notifications cron, keepalive, retry) | HTTP or command cron | cron available | yes, but they only call the app |
| Image storage (CMS media) | Supabase Storage (S3-compatible) | no S3 service; plain files only | **No** (without code changes) |
| CRM (existing) | PHP | running today | unaffected only if nothing heavy is added |

**Requirement comparison:**
- [Supabase self-hosting with Docker](https://supabase.com/docs/guides/self-hosting/docker):
  - minimum 4 GB RAM, 2 CPU cores, about 40 GB SSD;
  - recommended 8 GB+ RAM, 4+ cores, 80 GB+ SSD.
- Next.js on top: about 1–2 GB RAM in production.
- The CRM is small (PHP, a few MB), but shares the account.
- **The plan has 3 GB in total and cannot run containers at all**, so the gap is in kind, not just size.

## 5. What a full self-host would need (for information only, nothing bought)

Hostinger VPS plans visible in the account's own catalog (PKR, 1-year term; first-year price, then renewal):

| Plan | vCPU / RAM / disk | Fits Supabase + Next.js? | 1-year price (PKR) |
|---|---|---|---|
| KVM 1 | 1 / 4 GB / 50 GB | Supabase minimum only, nothing to spare: not suitable | 28,788 first year, then 46,788 |
| **KVM 2** | 2 / 8 GB / 100 GB | **The smallest sensible size:** Supabase recommended RAM, plus Next.js | 38,388 first year, then 56,388 |
| KVM 4 | 4 / 16 GB / 200 GB | comfortable, with room for growth | 51,588 first year, then 105,588 |

Hostinger says VPS CPU use is limited by CPU credits and drops to 20% when they run out.

A VPS would be **in addition to** the existing web-hosting subscription, which can keep serving the CRM.

## 6. Risks and migration complexity (if the owner ever chooses a VPS)

- **Complexity: high.** It means:
  - running and patching PostgreSQL and about 12 Supabase containers ourselves;
  - moving auth users (password hashes), storage objects and all 45 migrations;
  - changing every environment variable;
  - rebuilding cron;
  - TLS and firewall;
  - off-server encrypted backups and restore drills;
  - monitoring and alerting;
  - a DNS cut-over of `www` and the apex away from Vercel DNS, keeping `app` → `45.130.228.253`.
- **Operational risk moves to the client.** Today Vercel and Supabase run patching, scaling, TLS and failover.
  Self-hosted, an outage, a full disk or a missed security update is the client's problem.
- **Shared-account risk:** anything heavy on the current shared plan competes with the live CRM and with
  easequran.org.
- **Commercial-use point (doc 34, package A):** moving off Vercel Hobby solves the non-commercial-use issue, but so
  does Vercel Pro at about US$20/month, with far less work. Self-hosting is not the cheapest way to compliance once
  engineering time and risk are counted.

## 7. Answer to the question

- **Can the plan already purchased be used for full self-hosted Laptops HUB?** **No.** It is shared web hosting with
  no PostgreSQL, no Docker or root, and 3 GB RAM.
- **Can it host the website part?** Technically a Next.js app can run on it, but the backend (database, auth,
  storage) would still have to live elsewhere. It would also share resources with the live CRM. Not recommended.
- **What it is good for today:** keeping the CRM at `app.laptopshub.pk`, which it already does, until 2030-08-11.
- **Decision for the owner:**
  - (1) keep Vercel + Supabase and upgrade them (doc 34 A and B); or
  - (2) buy a VPS (KVM 2 or larger) and accept a high-complexity self-hosting project.

  Nothing will be bought or moved without written approval.
