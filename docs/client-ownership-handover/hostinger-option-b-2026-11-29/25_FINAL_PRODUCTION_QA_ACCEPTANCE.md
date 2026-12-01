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
| Doc 36 operations exercised on production by engineering (2026-12-01, §4b) | **PASS** for 1, 3, 4, 5, 6 (warnings), 7, 14; 3 defects found and fixed (PR #127, #128) |
| Doc 36 operations that need the owner or real data | **NOT TESTED** — 2 (no owned photos), 8–9 (no genuine order yet), 10–13 (real inquiry, contact facts, staff mailbox test, backup naming) |

## 4b. Production walkthrough by engineering (2026-12-01, owner Chrome session, reversible)

All with a draft test product `walkthrough-test-qa` (never public: 404, not in the sitemap), cleaned up afterwards.

| Doc 36 step | What was done on production | Result |
|---|---|---|
| 1 Product, variants, specs | Created draft (Rs 1,000), option RAM, matrix 8GB/16GB, prices, specifications saved; reload shows them | PASS after fixes |
| 1 — defect A | Typing `8GB, 16GB` in the option values produced `8GB16GB` (comma swallowed per keystroke) | **FIXED** PR #127, verified live: `8GB, 16GB, 32GB` typed key by key |
| 1/3 — defect B | After **Save variants** removed the selected variant, **Save product** failed: "Variant does not belong to this product." | **FIXED** PR #127, verified live: 8GB removed → card follows 16GB → "Product saved."; DB `seo_title` updated |
| 1/3 — observation | The failed save in defect B had already written the product fields (the API updates the product before it checks the variant). Harmless now that the form no longer sends a stale variant; noted for a later atomic save | Minor, open |
| 3 Search appearance | Page title changed and saved; DB shows it | PASS |
| 4 Collection | Created unpublished manual collection, added the product, reload shows 1 product; storefront 404 while draft; product removed again | PASS. **Gap:** a collection cannot be deleted in Admin (no delete action) — the empty draft `walkthrough-qa-collection` remains; owner may reuse or ignore it |
| 5 Homepage draft | Hero button text → draft "Shop laptops QA": preview shows it, live HTML unchanged; restored to default and saved | PASS (Publish/Versions-restore covered by the isolated suite, not run on live) |
| 6 Navigation | Editor flagged 4 working spec links (`/collections/core-i5`, `core-i7`, `ram-16gb`, `touchscreen`) as "not found", and `/pages/about` as "not published" while it is live | **FIXED** PR #127 + #128, verified live: 0 false warnings; 4 remaining hints are genuine (pages pending owner content, 404 and hidden) |
| 7 Blog draft | Created hidden draft: 404, not under /guides, not in sitemap; deleted | PASS |
| 14 Theme draft | Site-wide search text changed and saved as draft; live unchanged; restored to default | PASS. As the editor states, header/footer text has no draft preview (only product-page text does) — doc 36 step 14 adjusted |
| Clean-up | Test product soft-deleted (restorable, 404). Homepage/theme drafts back to defaults. | Done |

Evidence of the fixes: isolated `z-owner-acceptance-36-steps.spec.ts` **9/9 passed**; unit `navigation.test.ts`; CI
`quality` green on both PRs; releases `2fd8082` then `4ebf81e` live (§ doc 24 §8).

## 5. Verdicts

| Area | Verdict |
|---|---|
| Customer storefront | **PASS** |
| Security and accessibility (production probes + axe) | **PASS** |
| Merchant admin | **PARTIAL** — 7 of 14 doc 36 operations proven on production (§4b), 3 defects fixed; steps 2 and 8–13 need the owner or a genuine order |
| Genuine production commerce | **NOT TESTED — owner** (doc 26) |
