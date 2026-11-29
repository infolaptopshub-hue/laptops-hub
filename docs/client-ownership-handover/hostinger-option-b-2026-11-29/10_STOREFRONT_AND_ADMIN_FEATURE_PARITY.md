# 10 — Storefront and admin feature parity (Vercel → Hostinger)

**The code is the same app.** The Hostinger build differs only in:
- the build tool (webpack + WASM SWC instead of Turbopack);
- the config file format (`next.config.mjs`);
- one routing detail (explicit `@after` pages instead of a catch-all);
- two pure-CSS selector rewrites;
- an unexported helper.

The full isolated regression suite on the Hostinger-style build is the parity evidence (doc 04 §5).

| Area | What could differ on Hostinger | Evidence | Status |
|---|---|---|---|
| V5 homepage (sections, hero, carousels, reels, reviews, map after footer) | `@after` slot change; map reveal CSS | `after-slot-navigation` 13/13 (both builds); map, header and responsive specs 42/42 (WASM) | PASS (local) |
| Catalog, variants, product cards, galleries | none (same code) | full suite | doc 04 §5 |
| Collections, search, filters, compare | none | full suite + direct loads in the glibc 2.28 container | doc 04 §5 |
| Cart, checkout, COD shipping quotes | write guard on Hostinger production (marker) | unit tests; full suite on local Supabase | doc 04 §5 |
| Orders, inventory, staff roles, theme editor, CMS, navigation, blog, reels, reviews, backups, media | none (admin pages were **dropped** by the webpack build before the fix) | admin login 200 in all builds; full suite | doc 04 §5 |
| Notifications | `after()` on a long-running process | doc 09 | partly NOT TESTED on Hostinger |
| SEO (titles, canonicals, sitemap, robots, JSON-LD, noindex in pre-launch) | `SITE_URL` must be set off Vercel | `sitemap.xml` and `robots.txt` 200 in the container; SEO specs in the full suite | doc 04 §5; doc 13 |
| Image optimisation (`next/image`, admin + selective storefront) | `sharp` on glibc 2.28 | AVIF from local and Shopify sources in the container and the standalone bundle | PASS (container) |
| Responsive interactions | none | responsive specs | PASS (local) |
| Edge/serverless-only features | Laptops HUB uses none (middleware runs in the Node server) | — | n/a |

**Not a parity item:** performance from Pakistan on Hostinger's Singapore server compared with Vercel `sin1`. It is
NOT TESTED (doc 12).
