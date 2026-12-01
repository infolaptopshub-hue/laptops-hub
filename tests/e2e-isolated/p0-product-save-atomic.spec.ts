/**
 * Product save is all-or-nothing (2026-12-01). A refused or failed "Save product" must leave the product, its variant
 * and its stock exactly as they were. Before the fix, a stale variant reference was rejected only AFTER the product
 * fields had been written. Isolated stack only (local Supabase); every value is restored afterwards.
 */
import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import { pauseActiveCampaigns, resumeCampaigns } from "./helpers/campaigns";

const SB_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(SB_URL)) throw new Error("isolated tests need a local Supabase");
const fx = JSON.parse(fs.readFileSync(".isolated/fixture.json", "utf8"));
const sb = createClient(SB_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const P = fx.products[0] as { handle: string; variantId: string };
const OTHER = fx.products[1] as { handle: string; variantId: string };
const RUN = Date.now().toString(36);
const DB_CONTAINER = process.env.ISOLATED_DB_CONTAINER || "supabase_db_Laptops_Hub_Vercel_Development";

type Snap = { product: Record<string, unknown>; variant: Record<string, unknown> };
let original: Snap;
let paused: string[] = [];

async function snap(): Promise<Snap> {
  const { data: product } = await sb.from("products").select("title, seo_title, status").eq("handle", P.handle).single();
  const { data: variant } = await sb
    .from("product_variants")
    .select("price_paisa, purchasable, inventory_mode, quantity_on_hand")
    .eq("id", P.variantId)
    .single();
  return { product: product!, variant: variant! };
}

async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(fx.staff.owner.email);
  await page.getByLabel("Password").fill(fx.staff.owner.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?|$|\/(?!login))/);
}

/** The same request the product form sends, from the signed-in admin page (same origin, staff cookie). */
async function save(page: Page, body: Record<string, unknown>) {
  return page.evaluate(
    async ({ handle, body }) => {
      const r = await fetch(`/api/admin/products/${encodeURIComponent(handle)}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: r.status, json: await r.json().catch(() => ({})) };
    },
    { handle: P.handle, body },
  );
}

function psql(sql: string) {
  execFileSync("docker", ["exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-c", sql], { stdio: "pipe" });
}

test.describe.serial("Product save is atomic (isolated)", () => {
  test.beforeAll(async () => {
    original = await snap();
    paused = await pauseActiveCampaigns(sb); // the storefront check reads the exact list price
    // Start every case from a tracked variant with a known count.
    await sb.from("product_variants").update({ inventory_mode: "tracked", quantity_on_hand: 5 }).eq("id", P.variantId);
  });
  test.afterAll(async () => {
    psql("drop trigger if exists qa_fail_product_save on public.products; drop function if exists public.qa_fail_product_save();");
    await sb.from("products").update(original.product).eq("handle", P.handle);
    await sb.from("product_variants").update(original.variant).eq("id", P.variantId);
    await resumeCampaigns(sb, paused);
  });

  test("a variant of another product is refused and nothing is written", async ({ page }) => {
    await signIn(page);
    await page.goto(`/admin/products/${P.handle}`);
    const before = await snap();
    const r = await save(page, { title: `Should not save ${RUN}`, seoTitle: `nope ${RUN}`, variantId: OTHER.variantId, pricePkr: 1 });
    expect(r.status).toBe(400);
    expect(r.json.error).toBe("variant_mismatch");
    expect(r.json.message).toMatch(/nothing was saved/i);
    expect(await snap()).toEqual(before);
  });

  test("a stale stock count is refused and nothing is written (an order changed stock meanwhile)", async ({ page }) => {
    await signIn(page);
    await page.goto(`/admin/products/${P.handle}`);
    const loaded = 5;
    await sb.from("product_variants").update({ quantity_on_hand: 4 }).eq("id", P.variantId); // the concurrent order
    const before = await snap();
    const r = await save(page, {
      title: `Should not save ${RUN}`,
      variantId: P.variantId,
      pricePkr: 12345,
      inventoryMode: "tracked",
      quantityOnHand: 9,
      expectedQuantityOnHand: loaded,
    });
    expect(r.status).toBe(409);
    expect(r.json.currentQuantity).toBe(4);
    expect(r.json.message).toMatch(/nothing was saved/i);
    expect(await snap()).toEqual(before);
  });

  test("a write that fails after the stock and price were changed is undone completely", async ({ page }) => {
    await signIn(page);
    await page.goto(`/admin/products/${P.handle}`);
    // Make the LAST write (the product row) fail, after stock and variant were already written.
    psql(`create or replace function public.qa_fail_product_save() returns trigger language plpgsql as $$
      begin if new.title like 'QA-FAIL-ATOMIC%' then raise exception 'qa forced failure'; end if; return new; end $$;
      drop trigger if exists qa_fail_product_save on public.products;
      create trigger qa_fail_product_save before update on public.products for each row execute function public.qa_fail_product_save();`);
    const before = await snap();
    const current = Number(before.variant.quantity_on_hand);
    const r = await save(page, {
      title: `QA-FAIL-ATOMIC ${RUN}`,
      variantId: P.variantId,
      pricePkr: 23456,
      inventoryMode: "tracked",
      quantityOnHand: current + 3,
      expectedQuantityOnHand: current,
    });
    psql("drop trigger if exists qa_fail_product_save on public.products; drop function if exists public.qa_fail_product_save();");
    expect(r.status).toBe(500);
    expect(r.json.message).toMatch(/nothing was changed/i);
    expect(await snap()).toEqual(before); // price, purchasable, stock and title all as before
    // The stock ledger shows the change and its reversal (the audit trail is kept, the count is unchanged).
    const { data: ledger, error: ledgerErr } = await sb
      .from("inventory_ledger")
      .select("quantity_after")
      .eq("variant_id", P.variantId)
      .order("created_at", { ascending: false })
      .limit(2);
    expect(ledgerErr).toBeNull();
    expect((ledger || []).map((m) => m.quantity_after).sort()).toEqual([current, current + 3].sort());
  });

  test("a valid save persists every field; reload and storefront show the saved values", async ({ page, request }) => {
    await signIn(page);
    await page.goto(`/admin/products/${P.handle}`);
    const current = Number((await snap()).variant.quantity_on_hand);
    const title = `${String(original.product.title)} ${RUN}`;
    const r = await save(page, {
      title,
      seoTitle: `Search ${RUN}`,
      variantId: P.variantId,
      pricePkr: 76543,
      inventoryMode: "tracked",
      quantityOnHand: current + 2,
      expectedQuantityOnHand: current,
    });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    const after = await snap();
    expect(after.product.title).toBe(title);
    expect(after.product.seo_title).toBe(`Search ${RUN}`);
    expect(after.variant.price_paisa).toBe(7_654_300);
    expect(after.variant.quantity_on_hand).toBe(current + 2);

    await page.reload();
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue(title);
    await expect(page.getByLabel("Price (PKR)")).toHaveValue("76543");

    expect(original.product.status).toBe("active");
    {
      await expect
        .poll(async () => {
          const html = await (await request.get(`/products/${P.handle}`)).text();
          return html.includes(RUN) && /76,543/.test(html);
        }, { timeout: 20_000 })
        .toBe(true);
    }
  });
});
