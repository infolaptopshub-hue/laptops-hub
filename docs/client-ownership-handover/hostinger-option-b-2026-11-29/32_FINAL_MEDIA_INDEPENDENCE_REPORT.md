# 32 — Product-media independence (Shopify CDN → the store's own Storage)

Status 2026-12-02: **tool built, rehearsed and dry-run on production (no writes). Production migration BLOCKED on one
owner decision (media rights, §5).** The Shopify store must stay open until §6 passes.

## 1. Dependency manifest (production, read-only, 2026-12-02)

| Where | Shopify references | Notes |
|---|---|---|
| `product_media` (gallery, primary image, variant images, cards, quick view, compare, cart/checkout thumbnails, Product JSON-LD, Open Graph) | **964 rows / 964 URLs** on `cdn.shopify.com` | All `approval = pending`, `origin = remote`. Every storefront image path reads this one table. |
| Homepage hero / product-story presets | **13 URLs** in code (`src/lib/content/homepage-image-presets.ts`) | Theme stores preset keys, not URLs. |
| Admin hint text | 1 placeholder (`homepage-section-editor.tsx`) | Text only, no request. |
| articles, content pages, revisions, reels, theme versions/publications/templates, settings, testimonials, collections, reviews, FAQ, snapshots | **0** | Checked by full-row text search. |
| `cms_media_assets` (media library) | 0 rows | Uploads go to Storage already. |
| Email templates | 0 | Emails carry no product images. |
| Storage today | 1 object (favicon, 8 KB) | Bucket `cms-media`: public read, writes service-role only, 5 MB/file, JPEG/PNG/WebP/GIF. |

Production dry run: 964 rows, 964 source URLs, **0 failures**. Content dedupe by sha256 gives **704 unique files,
71.9 MB**. The 13 presets download cleanly too. The run made no writes; the evidence file is
`D:/LaptopsHub-Backups/media-rehost/dryrun-2026-12-02.json`. The originals are cached beside it (95 MB) for the real run.

## 2. Destination decision: the existing Supabase project's Storage (`xvmmjkrkgznnakcobmww`)

- **No new service or cost.** The same project and bucket are used, with the same backup procedure (doc 23 §2 already
  copies Storage).
- **Capacity:** 1 GB storage on Free. Originals 72 MB plus 3 WebP derivatives per file comes to about 150 MB in all.
- **Egress:** Free gives 5 GB origin + 5 GB cached egress a month, **per organization** (shared with the client's other
  projects after the transfer). Pages request pre-built WebP sizes (480/960/1440 px, about 10–60 KB) instead of
  originals, and objects carry `Cache-Control: max-age=31536000`.
  - **Estimate:** a few tens of thousands of product and collection page views a month fit. Repeat visits come from the browser cache.
  - Watch Usage → Egress monthly (doc 39). If it is outgrown, the options are Supabase Pro or serving the same files from Hostinger; the paths are content-addressed and portable.
- **No paid image transforms.** The derivatives are made once by the tool. `src/lib/catalog/image-url.ts` maps a
  rehosted URL to its derivative (`sizedImage`, `imageSrcSet`).
- **Security** (proven on the isolated stack): an anonymous upload gets `403 new row violates row-level security policy`; an anonymous
  delete gets `403 Access denied`, and the object remains.
- **Alternatives rejected:**
  - Hostinger disk: images would go through the shared Node process, with a bigger deploy and no CDN.
  - A new CDN account: a new vendor, billing and credentials.

## 3. Tool — `scripts/media/rehost-product-media.mjs` (+ `rehost-lib.mjs`, unit test `tests/unit/media-rehost.test.ts`)

**Pipeline, per URL:**
1. Download with retry, or reuse the cached copy.
2. Validate the real file signature (JPEG, PNG, WebP or GIF; HTML, SVG and anything else are refused).
3. Check the 5 MB limit, then fully decode the file (corrupt images are refused).
4. Hash with sha256 and upload `products/<sha>/original.<ext>` plus `w480/w960/w1440.webp` (alpha kept, never upscaled).
5. Re-read through the public URL; the original's checksum must match.
6. Update the row **only if it still has the old URL**: a concurrent merchant edit wins and is reported.

**Preserved:**
- The row's id, product, variant, position, `is_primary`, alt text, `approval` and `rights_note` are never written.
- Only `url` plus technical metadata change: origin `rehosted`, `source_provider` shopify, health, type, width and height.

**Run behaviour:**
- Dry run by default; `--apply` writes.
- `--scope approved` is the default (rights are never inferred); `--scope all` needs the owner decision in §5.
- `--include-code-presets` covers the homepage presets.
- Hosted projects need `--confirm-production <ref>`.
- Resumable and idempotent: content-addressed objects, a URL cache and `journal.jsonl`.
- A manifest of old → new URLs with checksums is written to the state folder **and** to Storage
  (`products/_manifests/`), so it survives without this workstation.
- `--verify` re-reads every rehosted URL and counts any rows still on Shopify.
- `--rollback <manifest> --apply` restores the old URL and metadata for every row that still points at the rehosted
  copy. Objects are kept.

## 4. Local rehearsal (isolated stack with Storage enabled, real Shopify files) — PASS

| Case | Result |
|---|---|
| Dry run | 10 rows, 9 sources, **7 unique files** (same bytes behind 2 URLs deduped), 1 missing file reported `http_404`; nothing written |
| Upload failure injected (every `w960`) | 0 rows moved, failures listed, exit 1 |
| Resume | 9 moved, 7 objects reused from the failed run, the 404 still reported |
| Re-run | 0 changes (idempotent) |
| `--verify` | 9 rehosted, 0 failing; the pending-rights row stayed on Shopify under `--scope approved` |
| Preserved fields (product, position, primary, variant, alt, approval, rights note) | md5 **identical** before, after migration and after rollback |
| Derivatives | original 200 `image/jpeg`; w480/w960/w1440 200 `image/webp` (10.8 KB / 29.8 KB) |
| Rollback | 9/9 restored to the Shopify URLs; re-apply afterwards reused every object |
| Production guard | without `--confirm-production`: exit 2, nothing done |
| Storefront render | `tests/e2e-isolated/p1-media-rehost.spec.ts`: product page uses the derivative `srcset`, the image decodes, and JSON-LD carries the original; the product card loads `w480.webp` |

## 5. Owner decision D-B8 (one decision covers all 977 files)

> "The 964 product photos and 13 homepage images on the former Shopify store belong to Laptops HUB or are licensed
> for our use, and may be copied into our own storage." — **Yes / No / Only these products: …**

- **Yes:** engineering runs §6 with `--scope all`. The rights status stays *pending* in Admin until the owner confirms each photo
  (Admin → Products → Media → Rights). Rehosting does not certify rights.
- **No:** the photos stay on Shopify, and the Shopify store must stay open. Replacement photos are uploaded in Admin.

Copying is a bulk production data change, so this same "Yes" is the approval for §6.

## 6. Production run (after the "Yes")

1. Fresh backup (doc 23 §2 / doc 34) and a pre-run snapshot of `product_media`.
2. `--apply --scope all --include-code-presets --confirm-production xvmmjkrkgznnakcobmww`. Then `--verify`: all 964
   rehosted, 0 failing, 0 left on Shopify.
3. PR replacing the 13 preset URLs in code with the manifest's new URLs; then the usual release.
4. Storefront checks: home, collections, 10+ product pages, compare, cart and checkout thumbnails, JSON-LD, Open
   Graph; product, price, stock and order counts unchanged; Storage usage recorded.
5. Shopify retirement check:
   - `grep` for Shopify in code and data is empty;
   - 7 days without a request to `cdn.shopify.com` from the storefront;
   - the owner keeps the Shopify export.
   Only then may the owner close the store. After closure, a Shopify CSV imported in Admin would carry Shopify
   image addresses that no longer work. Upload new product photos in Admin instead.

Rollback: `--rollback <manifest> --apply` within minutes, while Shopify is still open.
