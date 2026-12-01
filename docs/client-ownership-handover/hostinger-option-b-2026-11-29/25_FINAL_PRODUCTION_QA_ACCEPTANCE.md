# 25 — Final production QA acceptance (2026-11-30, release `57a5808`)

Production: `https://www.laptopshub.pk` on Hostinger, `/api/health` → commit `57a5808`, packaged 2026-11-30 16:08 UTC
(built by GitHub Actions run `46458064944`, AlmaLinux 8). All checks below ran against production over normal public
DNS (no forced IP), read-only unless stated. Isolated-stack evidence (the full suite) is referenced, not repeated.

## 1. Public platform

| Check | Result |
|---|---|
| HTTP → HTTPS (apex, www, app) | PASS — 301 |
| Apex → www, path + query kept | PASS — 308 `https://laptopshub.pk/pages/contact?x=1` → `https://www.laptopshub.pk/pages/contact?x=1` |
| TLS | PASS — Let's Encrypt; `laptopshub.pk`+`www` valid to 2027-01-22; `app` valid to 2027-01-23 |
| HSTS | PASS — `max-age=63072000` |
| Launch mode | PASS — `index, follow`, no `X-Robots-Tag: noindex`, 0 "coming soon" markers |
| Canonical | PASS — home `https://www.laptopshub.pk`, PDP self-canonical on www |
| robots.txt / sitemap | PASS — admin, api, checkout, cart, search, preview disallowed; sitemap 200, 279 URLs |
| Admin `noindex, nofollow` | PASS |
| Security headers | PASS — nosniff, SAMEORIGIN, strict-origin-when-cross-origin, Permissions-Policy, CSP `upgrade-insecure-requests` |
| Anonymous key vs RLS | PASS — `orders`, `order_addresses`, `admin_memberships`, `notification_outbox`, `contact_inquiries`, `audit_logs`, `system_keepalive`, `rate_limit_buckets`: 401/42501; anon insert into `orders` 401 |
| Unauthenticated admin / cron APIs | PASS — 401 / 401 |
| Exposed internal text | PASS — 284 public pages scanned (sitemap + cart, checkout, track-order, compare, search) for admin/QA/TODO/launch/placeholder/staging wording: 0 hits. One client-rendered checkout note fixed (§3) |

## 2. Customer journeys (owner's Chrome, production; no order submitted)

| Journey | Result |
|---|---|
| Home, collection (`/collections/all`, 226 products), PDP, search, cart, checkout, guide, contact, track-order, admin login, CRM | PASS — all 200, 0.9–1.4 s (CRM 2.3 s) |
| All 8 policy pages (about, contact, FAQ, shipping, returns, warranty, privacy, terms) | PASS — 200 |
| PDP price | PASS — Dell 5400 Rs 46,550, strike Rs 49,000, "5% OFF"; storewide bar "FLAT 5% OFF STOREWIDE" |
| Buy now → checkout before address | PASS — list Rs 49,000, savings −Rs 2,450, items Rs 46,550 (estimate) (the Rs 49,000 vs Rs 46,550 defect is fixed live) |
| Checkout with city + province | PASS — "All Over PK", delivery Rs 360, COD Rs 50, cash due **Rs 46,960** = server quote |
| Cart: add from collection, quantity +, drawer, remove | PASS — 2× = Rs 93,100 (−Rs 4,900); with HP 430 G5 Rs 142,500 (−Rs 7,500); emptied after |
| WhatsApp | PASS — business short link `api.whatsapp.com/message/…` |
| PDP primary button | "Buy now" by merchant setting (`storefront_checkout.pdpCta = buy_now`); Add to cart on cards |
| V5 correctness spec on production | 9 passed, 1 skipped (asserts COD off — obsolete since COD launch), 1 test assumes the default "Add to cart" PDP button (setting above, not a defect) |
| Layout 360/390/768/1280/1440 × 10 pages | PASS — 50/50: no horizontal overflow, no broken images |
| Accessibility (axe-core, WCAG 2 A/AA) × 8 pages | PASS — 0 violations on home, collection, PDP, search, cart, checkout, contact, track-order |

## 3. Defect fixed on production (owner-authorised, through Admin)

The checkout delivery option displayed the zone's internal note ("Launch tariffs… Editable in Admin…").
Admin → Settings → Shipping → All Over PK → "Note shown at checkout" was replaced at ~19:15 UTC with
"Delivery charges and any applicable cash-on-delivery fee are shown in your order summary." Before and after the save:
delivery 360, COD 50, no free threshold, active (form values and database). Public checkout (Karachi, Sindh) shows the
new note; cash due unchanged at Rs 46,960.

## 4. Merchant admin (production, owner session)

| Check | Result |
|---|---|
| 29 admin screens (dashboard, account, activity, analytics, blog list/new, collections list/new, content, customers, discounts, help, inquiries, inventory, media, merchandising, navigation, online store, orders, products list/new/bulk/import, reels, reviews, testimonials, SEO, settings, staff) | PASS — all 200 with the owner session, 0.3–0.75 s, no error pages |
| Real save → reload → public output | PASS — §3 |
| Full save/publish/restore behaviour of every editor | PASS on the isolated stack (304/305 → fixed spec 1/1; merchant, theme, navigation, blog, reels, reviews, discounts, shipping, staff, backups specs) |
| 14-step owner walkthrough (doc 36) | **NOT TESTED — owner** (needs the owner's own hands; engineering does not use owner credentials) |

## 5. Verdicts

| Area | Verdict |
|---|---|
| Customer storefront | **PASS** |
| Security and accessibility (production probes + axe) | **PASS** |
| Merchant admin | **PARTIAL** — engineering checks pass; owner walkthrough pending |
| Genuine production commerce | **NOT TESTED — owner** (doc 26) |
