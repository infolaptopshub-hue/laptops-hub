/**
 * Product photos rehosted into the store's own Storage (scripts/media/rehost-product-media.mjs, doc 32) render on
 * the storefront from their pre-built WebP derivatives: product card, product page gallery and Product JSON-LD.
 * Isolated stack only (needs local Storage enabled).
 */
import { expect, test, type Browser } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import sharp from "sharp";
import { objectPaths, publicUrl, sha256 } from "../../scripts/media/rehost-lib.mjs";
import { ORIGIN } from "./helpers/origin";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(SB_URL)) throw new Error("isolated tests need a local Supabase");
const fx = JSON.parse(fs.readFileSync(".isolated/fixture.json", "utf8"));
const sb = createClient(SB_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const HANDLE = fx.products[0].handle as string;

async function refreshProductCache(browser: Browser, mediaId: string) {
  const ctx = await browser.newContext({ baseURL: ORIGIN });
  try {
    const page = await ctx.newPage();
    await page.goto("/admin/login");
    await page.getByLabel("Email").fill(fx.staff.owner.email);
    await page.getByLabel("Password").fill(fx.staff.owner.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL(/\/admin(\?|$|\/(?!login))/);
    const res = await page.request.patch(`/api/admin/products/${HANDLE}/media`, {
      data: { mediaId, makePrimary: true },
      headers: { origin: ORIGIN },
    });
    if (!res.ok()) throw new Error(`media cache refresh failed: ${res.status()}`);
  } finally {
    await ctx.close();
  }
}

test.describe.serial("Rehosted product photos (isolated)", () => {
  let mediaId = "";
  let original = "";
  let saved: { url: string; origin: string; approval: string } | null = null;

  test.beforeAll(async ({ browser }) => {
    const buf = await sharp({ create: { width: 1600, height: 1200, channels: 3, background: { r: 30, g: 90, b: 160 } } }).jpeg({ quality: 90 }).toBuffer();
    const hash = sha256(buf);
    const p = objectPaths(hash, "jpg");
    const up = async (path: string, body: Buffer, type: string) => {
      const { error } = await sb.storage.from("cms-media").upload(path, body, { contentType: type, upsert: true });
      if (error) throw error;
    };
    await up(p.original, buf, "image/jpeg");
    for (const d of p.derived) await up(d.path, await sharp(buf).resize({ width: d.width, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(), "image/webp");
    original = publicUrl(SB_URL, p.original);
    const { data: prod } = await sb.from("products").select("id").eq("handle", HANDLE).single();
    const { data: first } = await sb.from("product_media").select("id, url, origin, approval").eq("product_id", prod!.id).order("position").limit(1).single();
    mediaId = first!.id;
    saved = { url: first!.url, origin: first!.origin, approval: first!.approval };
    const { error } = await sb.from("product_media").update({ url: original, origin: "rehosted", source_provider: "shopify", approval: "approved" }).eq("id", mediaId);
    if (error) throw error;
    await refreshProductCache(browser, mediaId);
  });

  test.afterAll(async ({ browser }) => {
    if (saved) {
      await sb.from("product_media").update(saved).eq("id", mediaId);
      await refreshProductCache(browser, mediaId);
    }
  });

  test("product page gallery and JSON-LD use the rehosted copy; derivatives load", async ({ page }) => {
    const requested: string[] = [];
    page.on("request", (r) => requested.push(r.url()));
    await page.goto(`/products/${HANDLE}`);
    const img = page.locator(`img[src*="/cms-media/products/"], img[srcset*="/cms-media/products/"]`).first();
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0)).toBe(true);
    const srcset = (await img.getAttribute("srcset")) || "";
    expect(srcset).toContain("w480.webp 480w");
    expect(srcset).toContain("w1440.webp 1440w");
    expect(requested.some((u) => /\/cms-media\/products\/[0-9a-f]{64}\/w\d+\.webp$/.test(u))).toBe(true);
    // Search engines get the full-quality original.
    const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(ld.join("\n")).toContain(original);
  });

  test("product card uses a WebP derivative", async ({ page }) => {
    await page.goto("/collections/all");
    const card = page.locator("article.v5-card", { has: page.locator(`img[src*="/cms-media/products/"]`) }).first();
    await card.scrollIntoViewIfNeeded();
    const img = card.locator("img").first();
    await expect(img).toHaveAttribute("src", /\/w480\.webp$/);
    await expect.poll(() => img.evaluate((i) => (i as HTMLImageElement).naturalWidth > 0)).toBe(true);
  });
});
