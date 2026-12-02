import assert from "node:assert/strict";
import { imageSrcSet, sizedImage } from "../../src/lib/catalog/image-url";

const cdn = "https://cdn.shopify.com/s/files/1/0981/4720/5393/files/a.webp?v=1792934111";
assert.equal(sizedImage(cdn, 400), "https://cdn.shopify.com/s/files/1/0981/4720/5393/files/a.webp?v=1792934111&width=400");
assert.equal(sizedImage(`${cdn}&width=1200`, 600), "https://cdn.shopify.com/s/files/1/0981/4720/5393/files/a.webp?v=1792934111&width=600");
assert.equal(
  imageSrcSet(cdn, [400, 600, 800]),
  `${sizedImage(cdn, 400)} 400w, ${sizedImage(cdn, 600)} 600w, ${sizedImage(cdn, 800)} 800w`,
);
assert.ok(imageSrcSet(cdn)?.includes("320w"));
assert.ok(imageSrcSet(cdn)?.includes("1200w"));
// Other hosts (local files, Supabase storage, approved uploads) are untouched.
for (const u of ["/images/hero.webp", "https://xyz.supabase.co/storage/v1/object/public/m/a.webp", "http://cdn.shopify.com/a.png"]) {
  assert.equal(sizedImage(u, 400), u);
  assert.equal(imageSrcSet(u), undefined);
}
// Rehosted product photos use their pre-built derivatives.
const base = `https://xvmmjkrkgznnakcobmww.supabase.co/storage/v1/object/public/cms-media/products/${"b".repeat(64)}/`;
const orig = `${base}original.jpg`;
assert.equal(sizedImage(orig, 300), `${base}w480.webp`);
assert.equal(sizedImage(orig, 480), `${base}w480.webp`);
assert.equal(sizedImage(orig, 700), `${base}w960.webp`);
assert.equal(sizedImage(orig, 1200), `${base}w1440.webp`);
assert.equal(sizedImage(orig, 2000), orig);
assert.equal(imageSrcSet(orig), `${base}w480.webp 480w, ${base}w960.webp 960w, ${base}w1440.webp 1440w`);
const local = `http://127.0.0.1:54321/storage/v1/object/public/cms-media/products/${"c".repeat(64)}/original.png`;
assert.ok(sizedImage(local, 400).endsWith("/w480.webp"));
// Not rehosted: other buckets/paths, query strings, non-hex names, plain http off-loopback stay untouched.
for (const u of [
  `${base}original.jpg?x=1`,
  `https://x.supabase.co/storage/v1/object/public/cms-media/products/abc/original.jpg`,
  `https://x.supabase.co/storage/v1/object/public/other/products/${"b".repeat(64)}/original.jpg`,
  `http://x.supabase.co/storage/v1/object/public/cms-media/products/${"b".repeat(64)}/original.jpg`,
]) {
  assert.equal(sizedImage(u, 400), u);
  assert.equal(imageSrcSet(u), undefined);
}
console.log("image-url tests passed");
