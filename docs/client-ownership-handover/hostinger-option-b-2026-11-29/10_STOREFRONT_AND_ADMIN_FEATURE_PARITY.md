# 10 — Storefront and admin feature parity (Vercel → Hostinger)

**The code is the same app.** The Hostinger build differs only in:
- the build tool (webpack + WASM SWC instead of Turbopack);
- the config file format (`next.config.mjs`);
- one routing detail (explicit `@after` pages instead of a catch-all);
- two pure-CSS selector rewrites;
- an unexported helper.

The parity evidence is:
- the full isolated regression suite on the Hostinger-style build: **305/305** (doc 04 §5);
- the checks on the real Hostinger staging site (doc 04 §6.3).

**Limit:** staging has no service-role key, so it shows V5 defaults instead of published merchant content (doc 04 §6.5).

| Area | What could differ on Hostinger | Evidence | Status |
|---|---|---|---|
| V5 homepage (sections, hero, carousels, reels, reviews, map after footer) | `@after` slot change; map reveal CSS | `after-slot-navigation` 13/13 (both builds, and standalone); map, header and responsive specs 42/42 (WASM); on Hostinger staging: map once after the footer, mega menu, 375 px layout | **PASS (Hostinger staging)** |
| Catalog, variants, product cards, galleries | none (same code) | full suite | doc 04 §5 |
| Collections, search, filters, compare | none | full suite; on Hostinger staging: collection 24 cards + sort, search 24 results, compare 200 | **PASS (Hostinger staging)** |
| Cart, checkout, COD shipping quotes | write guard on Hostinger production (marker) | unit tests; full suite on local Supabase; on staging: add to cart works and checkout is closed (read-only) | PASS (local); COD on Hostinger NOT TESTED (needs production) |
| Orders, inventory, staff roles, theme editor, CMS, navigation, blog, reels, reviews, backups, media | none (admin pages were **dropped** by the webpack build before the fix) | admin login 200 in all builds; full suite | doc 04 §5 |
| Notifications | `after()` on a long-running process | doc 09 | partly NOT TESTED on Hostinger |
| SEO (titles, canonicals, sitemap, robots, JSON-LD, noindex in pre-launch) | `SITE_URL` must be set off Vercel | `sitemap.xml` and `robots.txt` 200 in the container; SEO specs in the full suite | doc 04 §5; doc 13 |
| Image optimisation (`next/image`, admin + selective storefront) | `sharp` on glibc 2.28 | AVIF/WebP from local and Shopify sources in the container, the standalone bundle and **on Hostinger staging** | **PASS (Hostinger staging)** |
| Responsive interactions | none | responsive specs | PASS (local) |
| Edge/serverless-only features | Laptops HUB uses none (middleware runs in the Node server) | — | n/a |

**Not a parity item:** performance from Pakistan on Hostinger's Singapore server compared with Vercel `sin1`. It is
NOT TESTED (doc 12).
