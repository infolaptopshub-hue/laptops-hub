/**
 * Merchant collection delete (2026-12-01): owner/admin/manager can delete a merchant-made collection from its admin
 * page, with safeguards — typed handle, never while visible, never a built-in collection, never for an editor.
 * Products are untouched. Isolated stack only.
 */
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import fs from "fs";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(SB_URL)) throw new Error("isolated tests need a local Supabase");
const fx = JSON.parse(fs.readFileSync(".isolated/fixture.json", "utf8"));
const sb = createClient(SB_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const RUN = Date.now().toString(36);
const SLUG = `qa-delete-${RUN}`;

async function signIn(page: Page, role: "owner" | "editor") {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(fx.staff[role].email);
  await page.getByLabel("Password").fill(fx.staff[role].password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?|$|\/(?!login))/);
}

async function del(page: Page, slug: string, confirmSlug: string) {
  return page.evaluate(
    async ({ slug, confirmSlug }) => {
      const r = await fetch(`/api/admin/collections/${encodeURIComponent(slug)}`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmSlug }),
      });
      return { status: r.status, json: await r.json().catch(() => ({})) };
    },
    { slug, confirmSlug },
  );
}

test.describe.serial("Collection delete (isolated)", () => {
  let productId = "";
  test.beforeAll(async () => {
    const { data: p } = await sb.from("products").select("id").eq("handle", fx.products[0].handle).single();
    productId = p!.id;
    const { data: c, error } = await sb.from("collections").insert({ slug: SLUG, title: `QA delete ${RUN}`, published: true }).select("id").single();
    if (error) throw error;
    await sb.from("collection_products").insert({ collection_id: c!.id, product_id: productId, position: 1 });
  });
  test.afterAll(async () => {
    await sb.from("collections").delete().eq("slug", SLUG);
  });

  test("an editor sees no delete control and the API refuses", async ({ page }) => {
    await signIn(page, "editor");
    await page.goto(`/admin/collections/${SLUG}`);
    await expect(page.getByRole("heading", { name: `QA delete ${RUN}` })).toBeVisible();
    await expect(page.getByTestId("collection-danger-zone")).toHaveCount(0);
    expect((await del(page, SLUG, SLUG)).status).toBe(403);
  });

  test("refused while visible, with a wrong handle, or for a built-in collection", async ({ page }) => {
    await signIn(page, "owner");
    await page.goto(`/admin/collections/${SLUG}`);
    expect((await del(page, SLUG, "wrong")).json.error).toBe("confirm_mismatch");
    const visible = await del(page, SLUG, SLUG);
    expect(visible.status).toBe(409);
    expect(visible.json.error).toBe("still_visible");
    expect((await del(page, "core-i5", "core-i5")).json.error).toBe("built_in");
    const { count } = await sb.from("collections").select("id", { count: "exact", head: true }).eq("slug", SLUG);
    expect(count).toBe(1);
  });

  test("once hidden, the owner deletes it from the page; the product is untouched", async ({ page, request }) => {
    await sb.from("collections").update({ published: false }).eq("slug", SLUG);
    await signIn(page, "owner");
    await page.goto(`/admin/collections/${SLUG}`);
    const zone = page.getByTestId("collection-danger-zone");
    const button = zone.getByRole("button", { name: "Delete collection" });
    await expect(button).toBeDisabled();
    await zone.getByLabel(`Type handle to confirm: ${SLUG}`).fill(SLUG);
    await button.click();
    await page.waitForURL(/\/admin\/collections(\?|$)/);
    const { count } = await sb.from("collections").select("id", { count: "exact", head: true }).eq("slug", SLUG);
    expect(count).toBe(0);
    const { data: p } = await sb.from("products").select("id, deleted_at").eq("id", productId).single();
    expect(p!.deleted_at).toBeNull();
    const { data: audit } = await sb.from("audit_logs").select("action").eq("action", "collection.delete").order("created_at", { ascending: false }).limit(1);
    expect(audit?.[0]?.action).toBe("collection.delete");
    expect((await request.get(`/collections/${SLUG}`)).status()).toBe(404);
  });
});
