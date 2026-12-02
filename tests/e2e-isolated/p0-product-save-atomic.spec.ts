/**
 * Product save is one PostgreSQL transaction (2026-12-01, save_product_edit). A refused or failed "Save product" leaves
 * the product, its variant, its stock, the stock ledger and the audit log exactly as they were; a concurrent order or
 * a second editor is never overwritten. The variant matrix keeps orders placed while it was open.
 * Isolated stack only (local Supabase); every value is restored afterwards.
 */
import { execFileSync, spawn } from "node:child_process";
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
let savedFunction = "";
let paused: string[] = [];

async function snap(): Promise<Snap> {
  const { data: product } = await sb.from("products").select("title, seo_title, seo_description, status").eq("handle", P.handle).single();
  const { data: variant } = await sb
    .from("product_variants")
    .select("price_paisa, purchasable, inventory_mode, quantity_on_hand")
    .eq("id", P.variantId)
    .single();
  return { product: product!, variant: variant! };
}

async function counts() {
  const ledger = await sb.from("inventory_ledger").select("id", { count: "exact", head: true }).eq("variant_id", P.variantId);
  const audit = await sb.from("audit_logs").select("id", { count: "exact", head: true }).in("action", ["product.patch", "product.patch_partial"]);
  return { ledger: ledger.count, audit: audit.count };
}

async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(fx.staff.owner.email);
  await page.getByLabel("Password").fill(fx.staff.owner.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(\?|$|\/(?!login))/);
  await page.goto(`/admin/products/${P.handle}`);
}

/** The same request the admin page sends, from the signed-in page (same origin, staff cookie). */
async function call(page: Page, method: "PATCH" | "PUT", path: string, body: Record<string, unknown>) {
  return page.evaluate(
    async ({ method, path, body }) => {
      const r = await fetch(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return { status: r.status, json: await r.json().catch(() => ({})) };
    },
    { method, path, body },
  );
}
const save = (page: Page, body: Record<string, unknown>) => call(page, "PATCH", `/api/admin/products/${encodeURIComponent(P.handle)}`, body);

function psql(sql: string) {
  return execFileSync("docker", ["exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1", "-c", sql], {
    stdio: "pipe",
  }).toString();
}

/** A checkout in progress: takes the variant row lock, sells one unit and commits after `seconds`. */
function concurrentOrder(seconds: number) {
  const sql = `begin; update public.product_variants set quantity_on_hand = quantity_on_hand - 1 where id = '${P.variantId}'; select pg_sleep(${seconds}); commit;`;
  const child = spawn("docker", ["exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-c", sql], { stdio: "ignore" });
  const done = new Promise<number>((resolve) => child.on("exit", (code) => resolve(code ?? 1)));
  return { done, started: new Promise((r) => setTimeout(r, 1500)) };
}

async function setStock(qty: number) {
  await sb.from("product_variants").update({ inventory_mode: "tracked", quantity_on_hand: qty }).eq("id", P.variantId);
}

test.describe.serial("Product save is one transaction (isolated)", () => {
  test.beforeAll(async () => {
    original = await snap();
    paused = await pauseActiveCampaigns(sb); // the storefront check reads the exact list price
    savedFunction = psql("select pg_get_functiondef('public.save_product_edit(jsonb)'::regprocedure)");
    await setStock(5);
  });
  test.afterAll(async () => {
    psql(
      "drop trigger if exists qa_fail_product_save on public.products; drop function if exists public.qa_fail_product_save();" +
        "drop trigger if exists qa_fail_audit on public.audit_logs; drop function if exists public.qa_fail_audit();",
    );
    if (savedFunction && !psql("select to_regprocedure('public.save_product_edit(jsonb)')").trim()) {
      psql(savedFunction);
      psql("revoke all on function public.save_product_edit(jsonb) from public, anon, authenticated; grant execute on function public.save_product_edit(jsonb) to service_role; notify pgrst, 'reload schema';");
    }
    await sb.from("products").update(original.product).eq("handle", P.handle);
    await sb.from("product_variants").update(original.variant).eq("id", P.variantId);
    await resumeCampaigns(sb, paused);
  });

  test("a variant of another product is refused and nothing is written", async ({ page }) => {
    await signIn(page);
    const before = await snap();
    const r = await save(page, { title: `Should not save ${RUN}`, seoTitle: `nope ${RUN}`, variantId: OTHER.variantId, pricePkr: 1 });
    expect(r.status).toBe(400);
    expect(r.json.error).toBe("variant_mismatch");
    expect(r.json.message).toMatch(/nothing was saved/i);
    expect(await snap()).toEqual(before);
  });

  test("a stale stock count is refused and nothing is written", async ({ page }) => {
    await signIn(page);
    await setStock(4); // an order changed stock after the editor loaded 5
    const before = await snap();
    const r = await save(page, { title: `Should not save ${RUN}`, variantId: P.variantId, pricePkr: 12345, quantityOnHand: 9, expectedQuantityOnHand: 5 });
    expect(r.status).toBe(409);
    expect(r.json.currentQuantity).toBe(4);
    expect(r.json.message).toMatch(/nothing was saved/i);
    expect(await snap()).toEqual(before);
  });

  test("a failure in the LAST write rolls back stock, price, ledger and audit (one transaction)", async ({ page }) => {
    await signIn(page);
    psql(`create or replace function public.qa_fail_product_save() returns trigger language plpgsql as $$
      begin if new.title like 'QA-FAIL-ATOMIC%' then raise exception 'qa forced failure'; end if; return new; end $$;
      drop trigger if exists qa_fail_product_save on public.products;
      create trigger qa_fail_product_save before update on public.products for each row execute function public.qa_fail_product_save();`);
    const before = await snap();
    const c0 = await counts();
    const current = Number(before.variant.quantity_on_hand);
    const r = await save(page, {
      title: `QA-FAIL-ATOMIC ${RUN}`,
      variantId: P.variantId,
      pricePkr: 23456,
      quantityOnHand: current + 3,
      expectedQuantityOnHand: current,
    });
    psql("drop trigger if exists qa_fail_product_save on public.products; drop function if exists public.qa_fail_product_save();");
    expect(r.status).toBe(500);
    expect(r.json.message).toMatch(/nothing was saved/i);
    expect(await snap()).toEqual(before);
    expect(await counts()).toEqual(c0); // no ledger row, no audit row: nothing happened at all
  });

  test("a failure writing the audit row rolls back the whole save", async ({ page }) => {
    await signIn(page);
    psql(`create or replace function public.qa_fail_audit() returns trigger language plpgsql as $$
      begin if new.after->>'title' like 'QA-FAIL-AUDIT%' then raise exception 'qa audit failure'; end if; return new; end $$;
      drop trigger if exists qa_fail_audit on public.audit_logs;
      create trigger qa_fail_audit before insert on public.audit_logs for each row execute function public.qa_fail_audit();`);
    const before = await snap();
    const c0 = await counts();
    const current = Number(before.variant.quantity_on_hand);
    const r = await save(page, {
      title: `QA-FAIL-AUDIT ${RUN}`,
      variantId: P.variantId,
      pricePkr: 34567,
      quantityOnHand: current + 1,
      expectedQuantityOnHand: current,
    });
    psql("drop trigger if exists qa_fail_audit on public.audit_logs; drop function if exists public.qa_fail_audit();");
    expect(r.status).toBe(500);
    expect(await snap()).toEqual(before);
    expect(await counts()).toEqual(c0);
  });

  test("an order placed DURING a stock edit is kept; the edit is refused", async ({ page }) => {
    await signIn(page);
    await setStock(5);
    const before = await snap();
    const order = concurrentOrder(4);
    await order.started; // the order holds the variant row and has sold one unit (not yet committed)
    const r = await save(page, { title: `Should not save ${RUN}`, variantId: P.variantId, pricePkr: 11111, quantityOnHand: 9, expectedQuantityOnHand: 5 });
    expect(await order.done).toBe(0);
    expect(r.status).toBe(409);
    expect(r.json.error).toBe("stale_quantity");
    expect(r.json.currentQuantity).toBe(4);
    const after = await snap();
    expect(after.variant.quantity_on_hand).toBe(4); // the order's sale stands
    expect(after.product).toEqual(before.product);
    expect(after.variant.price_paisa).toBe(before.variant.price_paisa);
  });

  test("a field another editor changed is refused; untouched fields are never rewritten", async ({ page }) => {
    await signIn(page);
    const loaded = await snap();
    await sb.from("products").update({ seo_title: `Other editor ${RUN}` }).eq("handle", P.handle); // editor B

    // Editor A changes the same field, based on the value it loaded: refused, nothing written.
    const c0 = await counts();
    const r = await save(page, {
      title: `Also not saved ${RUN}`,
      seoTitle: `Editor A ${RUN}`,
      expected: { title: loaded.product.title, seoTitle: loaded.product.seo_title },
    });
    expect(r.status).toBe(409);
    expect(r.json.error).toBe("stale_product");
    expect(r.json.fields).toEqual(["seo_title"]);
    expect(r.json.message).toMatch(/nothing was saved/i);
    expect((await snap()).product.title).toBe(loaded.product.title);
    expect(await counts()).toEqual(c0);

    // Editor A changes only the description: B's search title survives.
    const ok = await save(page, { seoDescription: `A desc ${RUN}`, expected: { seoDescription: loaded.product.seo_description } });
    expect(ok.status, JSON.stringify(ok.json)).toBe(200);
    const after = await snap();
    expect(after.product.seo_title).toBe(`Other editor ${RUN}`);
    expect(after.product.seo_description).toBe(`A desc ${RUN}`);
    expect(ok.json.product.seo_description).toBe(`A desc ${RUN}`);

    // A price another editor changed is refused too.
    const price = Number(after.variant.price_paisa) / 100;
    await sb.from("product_variants").update({ price_paisa: (price + 1) * 100 }).eq("id", P.variantId);
    const p = await save(page, { variantId: P.variantId, pricePkr: price + 5, expectedPricePkr: price });
    expect(p.status).toBe(409);
    expect(p.json.fields).toEqual(["price_paisa"]);
    expect((await snap()).variant.price_paisa).toBe((price + 1) * 100);
  });

  test("the variant matrix keeps an order placed while it saves, and refuses a stale stock edit", async ({ page }) => {
    await signIn(page);
    const { data: v } = await sb.from("product_variants").select("title, price_paisa, option_values").eq("id", P.variantId).single();
    const { data: p } = await sb.from("products").select("option_names").eq("handle", P.handle).single();
    const matrix = (qty: number) => ({
      optionNames: p!.option_names || [],
      variants: [
        {
          id: P.variantId,
          title: v!.title,
          pricePkr: Number(v!.price_paisa) / 100,
          inventoryMode: "tracked",
          quantityOnHand: qty,
          expectedQuantityOnHand: 5,
          optionValues: v!.option_values || {},
        },
      ],
      removeMissing: false,
    });
    const put = (body: Record<string, unknown>) => call(page, "PUT", `/api/admin/products/${encodeURIComponent(P.handle)}/variants`, body);

    // Count not edited (5 as loaded): the order's sale is kept (before the fix the save wrote 5 back).
    await setStock(5);
    let order = concurrentOrder(4);
    await order.started;
    const keep = await put(matrix(5));
    expect(await order.done).toBe(0);
    expect(keep.status, JSON.stringify(keep.json)).toBe(200);
    expect((await snap()).variant.quantity_on_hand).toBe(4);

    // Count edited from 5 to 9 while an order sells one: refused, the sale stands.
    await setStock(5);
    order = concurrentOrder(4);
    await order.started;
    const edit = await put(matrix(9));
    expect(await order.done).toBe(0);
    expect(edit.status).toBe(409);
    expect(edit.json.error).toBe("stale_quantity");
    expect(edit.json.currentQuantity).toBe(4);
    expect((await snap()).variant.quantity_on_hand).toBe(4);
  });

  test("a valid save persists every field and writes one ledger row and one audit row", async ({ page, request }) => {
    await signIn(page);
    await setStock(5);
    const loaded = await snap();
    const c0 = await counts();
    const title = `${String(original.product.title)} ${RUN}`;
    const r = await save(page, {
      title,
      seoTitle: `Search ${RUN}`,
      expected: { title: loaded.product.title, seoTitle: loaded.product.seo_title },
      variantId: P.variantId,
      pricePkr: 76543,
      expectedPricePkr: Number(loaded.variant.price_paisa) / 100,
      quantityOnHand: 7,
      expectedQuantityOnHand: 5,
    });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(r.json.product.title).toBe(title);
    expect(r.json.variant.quantity_on_hand).toBe(7);
    const after = await snap();
    expect(after.product.title).toBe(title);
    expect(after.product.seo_title).toBe(`Search ${RUN}`);
    expect(after.variant.price_paisa).toBe(7_654_300);
    expect(after.variant.quantity_on_hand).toBe(7);
    const c1 = await counts();
    expect(c1.ledger).toBe((c0.ledger ?? 0) + 1);
    expect(c1.audit).toBe((c0.audit ?? 0) + 1);
    const { data: led } = await sb.from("inventory_ledger").select("delta, quantity_after, reason, reference_type").eq("variant_id", P.variantId).order("created_at", { ascending: false }).limit(1).single();
    expect(led).toEqual({ delta: 2, quantity_after: 7, reason: "count_correction", reference_type: "manual_adjustment" });

    await page.reload();
    await expect(page.getByLabel("Title", { exact: true })).toHaveValue(title);
    await expect(page.getByLabel("Price (PKR)")).toHaveValue("76543");
    expect(original.product.status).toBe("active");
    await expect
      .poll(async () => {
        const html = await (await request.get(`/products/${P.handle}`)).text();
        return html.includes(RUN) && /76,543/.test(html);
      }, { timeout: 20_000 })
      .toBe(true);
  });

  test("the admin form saves through the page and a second save is based on the stored values", async ({ page }) => {
    await signIn(page);
    const t1 = `Form save ${RUN}`;
    await page.getByLabel("Title", { exact: true }).fill(t1);
    await page.getByRole("button", { name: /save product/i }).click();
    await expect(page.getByText("Product saved.")).toBeVisible();
    await page.getByLabel("Title", { exact: true }).fill(`${t1} 2`);
    await page.getByRole("button", { name: /save product/i }).click();
    await expect(page.getByText("Product saved.")).toBeVisible();
    expect((await snap()).product.title).toBe(`${t1} 2`);
  });

  test("without the database function (migration not yet applied) the earlier path still saves", async ({ page }) => {
    psql("drop function public.save_product_edit(jsonb); notify pgrst, 'reload schema';");
    await new Promise((r) => setTimeout(r, 2000));
    try {
      await signIn(page);
      const r = await save(page, { seoTitle: `Fallback ${RUN}` });
      expect(r.status, JSON.stringify(r.json)).toBe(200);
      expect((await snap()).product.seo_title).toBe(`Fallback ${RUN}`);
    } finally {
      psql(savedFunction);
      psql("revoke all on function public.save_product_edit(jsonb) from public, anon, authenticated; grant execute on function public.save_product_edit(jsonb) to service_role; notify pgrst, 'reload schema';");
      await new Promise((r) => setTimeout(r, 2000));
    }
  });
});
