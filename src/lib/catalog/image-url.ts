/**
 * Responsive sizes for catalog photos.
 * Shopify CDN: `width=` query parameter (aspect kept).
 * Cards display ~300–400 CSS px; request DPR-aware widths without downloading full originals.
 * Rehosted product photos: pre-built WebP derivatives (see REHOSTED).
 * Other hosts (local, approved Supabase CMS media) are left untouched (no srcset), so behaviour stays safe
 * without relying on paid Supabase image transforms.
 */
const SHOPIFY = /^https:\/\/cdn\.shopify\.com\//i;
const SHOPIFY_FILES = /^https:\/\/[^/]+\.myshopify\.com\//i;

/**
 * Photos rehosted into the store's own Supabase Storage (scripts/media/rehost-product-media.mjs) keep the original at
 * `products/<sha256>/original.<ext>` with WebP derivatives `w480`, `w960`, `w1440` beside it. Free plan safe: no
 * on-the-fly transforms, only pre-built files.
 */
const REHOSTED = /^((?:https:\/\/[^/?#]+|http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?)\/storage\/v1\/object\/public\/cms-media\/products\/[0-9a-f]{64}\/)original\.(?:jpg|png|webp|gif)$/i;
export const REHOSTED_WIDTHS = [480, 960, 1440];

function isSizable(url: string): boolean {
  return SHOPIFY.test(url) || SHOPIFY_FILES.test(url) || REHOSTED.test(url);
}

export function sizedImage(url: string, width: number): string {
  if (!isSizable(url)) return url;
  const rehosted = REHOSTED.exec(url);
  if (rehosted) {
    const w = REHOSTED_WIDTHS.find((d) => d >= width);
    return w ? `${rehosted[1]}w${w}.webp` : url;
  }
  try {
    const u = new URL(url);
    u.searchParams.set("width", String(Math.round(width)));
    return u.toString();
  } catch {
    return url;
  }
}

/** `srcset` for a sizable URL, or undefined when the host cannot resize. */
export function imageSrcSet(url: string, widths: number[] = [320, 480, 640, 800, 1200]): string | undefined {
  if (!isSizable(url)) return undefined;
  if (REHOSTED.test(url)) return REHOSTED_WIDTHS.map((w) => `${sizedImage(url, w)} ${w}w`).join(", ");
  const unique = [...new Set(widths.map((w) => Math.round(w)).filter((w) => w > 0))].sort((a, b) => a - b);
  return unique.map((w) => `${sizedImage(url, w)} ${w}w`).join(", ");
}

/** Card photo `sizes`: one column on phones, two on tablets, up to four on desktop (V5 card grid). */
export const CARD_IMAGE_SIZES = "(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 280px";

/** PDP main gallery — large but capped for DPR 2–3. */
export const PDP_MAIN_SIZES = "(max-width: 768px) 92vw, (max-width: 1200px) 48vw, 640px";

/** PDP / cart / compare thumbnails. */
export const THUMB_IMAGE_SIZES = "(max-width: 640px) 20vw, 96px";

/** Mega-menu / chrome feature tile. */
export const MEGA_FEAT_SIZES = "(max-width: 1024px) 40vw, 220px";
