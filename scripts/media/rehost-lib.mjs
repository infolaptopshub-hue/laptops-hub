/**
 * Pure helpers for the product-media rehosting tool (rehost-product-media.mjs). No I/O here, so they are unit-tested
 * (tests/unit/media-rehost.test.ts).
 */
import { createHash } from "node:crypto";

export const BUCKET = "cms-media";
export const PREFIX = "products";
/** Derivative widths written next to each original. Must match src/lib/catalog/image-url.ts REHOSTED_WIDTHS. */
export const DERIVED_WIDTHS = [480, 960, 1440];
/** The cms-media bucket's own limit (storage.buckets.file_size_limit). */
export const MAX_BYTES = 5 * 1024 * 1024;

const SOURCE_HOSTS = [/^cdn\.shopify\.com$/i, /\.myshopify\.com$/i];

/** True for an https URL on the Shopify CDN / a myshopify file host (the dependency being removed). */
export function isShopifySource(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && SOURCE_HOSTS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

function isPrivateHost(hostname) {
  const h = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h === "::1" || h.startsWith("fe80:") || h.startsWith("fc") || h.startsWith("fd")) {
    return true;
  }
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!v4) return false;
  const [a, b] = [+v4[1], +v4[2]];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/**
 * SSRF guard for media downloads and verification reads. Allows only https Shopify hosts or the configured
 * Supabase origin (plus loopback http only when running against local Supabase).
 */
export function isAllowedRedirectTarget(url, allowedOrigin, allowLoopback = false) {
  try {
    const u = new URL(url);
    if (u.username || u.password) return false;
    const loopback = /^(127\.0\.0\.1|localhost|\[::1\])$/i.test(u.hostname);
    if (allowLoopback && loopback && u.protocol === "http:") {
      return !allowedOrigin || u.origin === allowedOrigin;
    }
    if (u.protocol !== "https:") return false;
    if (isPrivateHost(u.hostname)) return false;
    if (isShopifySource(url)) return true;
    return !!allowedOrigin && u.origin === allowedOrigin;
  } catch {
    return false;
  }
}

/** Real file type from the leading bytes. Returns { ext, mime } or null (rejected: not an allowed image). */
export function sniffImage(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: "png", mime: "image/png" };
  if (buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return { ext: "webp", mime: "image/webp" };
  if (buf.subarray(0, 4).toString("latin1") === "GIF8") return { ext: "gif", mime: "image/gif" };
  return null;
}

export function sha256(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

/** Content-addressed object paths: identical bytes share one object (dedupe), and a path never changes meaning. */
export function objectPaths(hash, ext) {
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("bad hash");
  const dir = `${PREFIX}/${hash}`;
  return {
    original: `${dir}/original.${ext}`,
    derived: DERIVED_WIDTHS.map((w) => ({ width: w, path: `${dir}/w${w}.webp` })),
  };
}

export function publicUrl(supabaseUrl, path) {
  return `${String(supabaseUrl).replace(/\/+$/, "")}/storage/v1/object/public/${BUCKET}/${path}`;
}

/**
 * Refuses a hosted project unless the operator names its ref exactly (`--confirm-production <ref>`). Local (loopback)
 * stacks need no confirmation. Returns { hosted, ref } or throws.
 */
export function targetGuard(supabaseUrl, confirmRef) {
  const u = new URL(supabaseUrl);
  if (/^(127\.0\.0\.1|localhost|\[::1\])$/.test(u.hostname)) return { hosted: false, ref: null };
  const m = /^([a-z0-9]{20})\.supabase\.co$/.exec(u.hostname);
  if (!m) throw new Error(`unrecognised Supabase host ${u.hostname}`);
  if (confirmRef !== m[1]) throw new Error(`hosted project ${m[1]}: pass --confirm-production ${m[1]} to write to it`);
  return { hosted: true, ref: m[1] };
}

/** Which rows a run may touch. Rights are never inferred: "approved" (default) only migrates approved media. */
export function eligible(row, scope) {
  if (!isShopifySource(row.url)) return false;
  if (scope === "approved") return row.approval === "approved";
  if (scope === "all") return true;
  throw new Error(`unknown scope ${scope}`);
}
