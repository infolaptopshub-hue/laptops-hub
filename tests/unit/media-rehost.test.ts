import assert from "node:assert/strict";
import { eligible, isAllowedRedirectTarget, isShopifySource, objectPaths, publicUrl, sniffImage, targetGuard } from "../../scripts/media/rehost-lib.mjs";

// Source detection: only https Shopify hosts.
assert.equal(isShopifySource("https://cdn.shopify.com/s/files/1/a.jpg?v=1"), true);
assert.equal(isShopifySource("https://shop-x.myshopify.com/files/a.jpg"), true);
assert.equal(isShopifySource("http://cdn.shopify.com/a.jpg"), false);
assert.equal(isShopifySource("https://evilcdn.shopify.com.example.org/a.jpg"), false);
assert.equal(isShopifySource("https://abc.supabase.co/storage/v1/object/public/cms-media/a.jpg"), false);
assert.equal(isShopifySource("not a url"), false);

// Signatures decide the type, not the extension or header.
const pad = (b: number[]) => Buffer.concat([Buffer.from(b), Buffer.alloc(16)]);
assert.deepEqual(sniffImage(pad([0xff, 0xd8, 0xff, 0xe0])), { ext: "jpg", mime: "image/jpeg" });
assert.deepEqual(sniffImage(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), { ext: "png", mime: "image/png" });
assert.deepEqual(sniffImage(Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")])), { ext: "webp", mime: "image/webp" });
assert.deepEqual(sniffImage(pad([...Buffer.from("GIF89a")])), { ext: "gif", mime: "image/gif" });
assert.equal(sniffImage(Buffer.from("<html><body>not found</body></html>")), null);
assert.equal(sniffImage(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")), null);
assert.equal(sniffImage(Buffer.alloc(3)), null);

// Content-addressed, stable paths.
const h = "a".repeat(64);
const p = objectPaths(h, "jpg");
assert.equal(p.original, `products/${h}/original.jpg`);
assert.deepEqual(p.derived.map((d) => d.path), [`products/${h}/w480.webp`, `products/${h}/w960.webp`, `products/${h}/w1440.webp`]);
assert.throws(() => objectPaths("../etc", "jpg"));
assert.equal(publicUrl("https://x.supabase.co/", p.original), `https://x.supabase.co/storage/v1/object/public/cms-media/${p.original}`);

// Production guard: hosted needs the exact ref; local needs nothing.
assert.deepEqual(targetGuard("http://127.0.0.1:54321", undefined), { hosted: false, ref: null });
assert.throws(() => targetGuard("https://xvmmjkrkgznnakcobmww.supabase.co", undefined), /confirm-production/);
assert.throws(() => targetGuard("https://xvmmjkrkgznnakcobmww.supabase.co", "otherrefotherrefothe"), /confirm-production/);
assert.deepEqual(targetGuard("https://xvmmjkrkgznnakcobmww.supabase.co", "xvmmjkrkgznnakcobmww"), { hosted: true, ref: "xvmmjkrkgznnakcobmww" });
assert.throws(() => targetGuard("https://example.org", "x"));

// Rights are never inferred.
const row = (approval: string) => ({ url: "https://cdn.shopify.com/a.jpg", approval });
assert.equal(eligible(row("pending"), "approved"), false);
assert.equal(eligible(row("approved"), "approved"), true);
assert.equal(eligible(row("pending"), "all"), true);
assert.equal(eligible({ url: "https://x.supabase.co/a.jpg", approval: "approved" }, "all"), false);
assert.throws(() => eligible(row("approved"), "everything"));

// SSRF / redirect target allowlist.
const supa = "https://xvmmjkrkgznnakcobmww.supabase.co";
assert.equal(isAllowedRedirectTarget("https://cdn.shopify.com/s/files/1/a.jpg", supa, false), true);
assert.equal(isAllowedRedirectTarget(`${supa}/storage/v1/object/public/cms-media/products/a/original.jpg`, supa, false), true);
assert.equal(isAllowedRedirectTarget("https://169.254.169.254/latest/meta-data", supa, false), false);
assert.equal(isAllowedRedirectTarget("http://127.0.0.1:54321/storage/v1/object/public/cms-media/x.jpg", supa, false), false);
assert.equal(isAllowedRedirectTarget("http://127.0.0.1:54321/storage/v1/object/public/cms-media/x.jpg", "http://127.0.0.1:54321", true), true);
assert.equal(isAllowedRedirectTarget("https://evil.example.org/a.jpg", supa, false), false);

console.log("media-rehost tests passed");
