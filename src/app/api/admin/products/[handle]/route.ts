import { NextResponse } from "next/server";
import { z } from "zod";
import { createAuthorizedStaffWriter, staffErrorResponse } from "@/lib/auth/staff";
import { pkrMajorToPaisa } from "@/lib/money";
import { withCatalogRefresh } from "@/lib/catalog/refresh";
import { canonicalBrand, canonicalCategory } from "@/lib/catalog/taxonomy-options";
import { INVENTORY_ADJUST_ROLES, inventoryProblemMessage } from "@/lib/commerce/inventory-adjust";
import { makeSellableOnActivate, purchasableAfterPrice } from "@/lib/catalog/sellable";
import { applySpecEdit, specEditSchema } from "@/lib/catalog/spec-edit";

const patchSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    descriptionSafe: z.string().max(8000).optional(),
    summary: z.string().max(500).optional(),
    status: z.enum(["draft", "active", "archived"]).optional(),
    featured: z.boolean().optional(),
    manufacturer: z.string().trim().max(120).nullable().optional(),
    productType: z.string().trim().max(120).nullable().optional(),
    category: z.string().trim().max(120).nullable().optional(),
    vendor: z.string().trim().max(120).optional(),
    tags: z.array(z.string().trim().max(60)).max(40).optional(),
    seoTitle: z.string().trim().max(200).nullable().optional(),
    seoDescription: z.string().trim().max(500).nullable().optional(),
    /** Required when changing price — targets one variant only. */
    variantId: z.string().uuid().optional(),
    pricePkr: z.number().min(0).max(10_000_000).optional(),
    compareAtPkr: z.number().min(0).max(10_000_000).nullable().optional(),
    inventoryMode: z.enum(["tracked", "untracked"]).optional(),
    quantityOnHand: z.number().int().min(0).max(1_000_000).nullable().optional(),
    /**
     * Stock the editor loaded. Required to change the count of a variant that already tracks stock: the change goes
     * through adjust_inventory (ledger + stale check), so an order placed meanwhile is never overwritten.
     */
    expectedQuantityOnHand: z.number().int().nullable().optional(),
    sku: z.string().trim().max(120).nullable().optional(),
    restore: z.boolean().optional(),
    /** Laptop specs and condition (filters, chips, compare, spec table). Unknown stored keys are kept. */
    specs: specEditSchema.optional(),
    /**
     * The values the editor loaded for the fields it changes (same names as above). A field someone else changed
     * meanwhile makes the whole save fail with 409 stale_product instead of silently overwriting their change.
     */
    expected: z.record(z.string(), z.unknown()).optional(),
    /** The price the editor loaded for the variant whose price it changes (same stale-edit check). */
    expectedPricePkr: z.number().min(0).max(10_000_000).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.pricePkr !== undefined && !val.variantId) {
      ctx.addIssue({
        code: "custom",
        message: "variantId is required when updating price",
        path: ["variantId"],
      });
    }
    if (val.inventoryMode === "tracked" && val.quantityOnHand === null) {
      ctx.addIssue({
        code: "custom",
        message: "Starting quantity required when enabling tracked inventory",
        path: ["quantityOnHand"],
      });
    }
  });

const deleteSchema = z.object({
  mode: z.enum(["archive", "soft_delete"]).default("archive"),
  confirmHandle: z.string().min(1),
});

const VARIANT_COLUMNS = "id, product_id, price_paisa, compare_at_paisa, sku, purchasable, inventory_mode, quantity_on_hand";
type VariantRow = {
  id: string;
  product_id: string;
  price_paisa: number;
  compare_at_paisa: number | null;
  sku: string | null;
  purchasable: boolean;
  inventory_mode: string;
  quantity_on_hand: number | null;
};

/** The audit "before" keeps the fields it always kept (not the whole row with descriptions). */
function auditSnapshot(p: Record<string, unknown>) {
  const { id, handle, title, status, featured, deleted_at, specs } = p;
  return { id, handle, title, status, featured, deleted_at, specs };
}

type Writer = Awaited<ReturnType<typeof createAuthorizedStaffWriter>>["supabase"];
function adjustStock(supabase: Writer, actor: string, variantId: string, amount: number, expected: number) {
  return supabase.rpc("adjust_inventory", {
    payload: { variant_id: variantId, mode: "set", amount, reason: "count_correction", actor_user_id: actor, expected_quantity: expected },
  });
}

type Ctx = { params: Promise<{ handle: string }> };

async function handlePATCH(request: Request, ctx: Ctx) {
  try {
    const { staff, supabase } = await createAuthorizedStaffWriter(["owner", "admin", "manager", "editor"]);
    const { handle } = await ctx.params;
    const body = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "validation_failed",
          message:
            parsed.error.issues[0]?.path[0] === "specs"
              ? `Specifications: ${parsed.error.issues[0].path.slice(1).join(" ")} ${parsed.error.issues[0].message}`.replace(/\s+/g, " ")
              : "Check required fields. Price updates need a specific variant.",
        },
        { status: 400 },
      );
    }

    const { data: existing, error: findErr } = await supabase.from("products").select("*").eq("handle", handle).maybeSingle();
    if (findErr || !existing) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (parsed.data.restore) {
      const restorePatch: Record<string, unknown> = { status: "draft", updated_by: staff.userId };
      // deleted_at may not exist pre-migration
      restorePatch.deleted_at = null;
      restorePatch.deleted_by = null;
      const { error } = await supabase.from("products").update(restorePatch).eq("id", existing.id);
      if (error && error.message.includes("deleted_at")) {
        await supabase.from("products").update({ status: "draft" }).eq("id", existing.id);
      } else if (error) {
        return NextResponse.json({ error: "server_error", message: "The change could not be saved. Try again." }, { status: 500 });
      }
      await supabase.from("audit_logs").insert({
        actor_user_id: staff.userId,
        action: "product.restore",
        entity_type: "products",
        entity_id: existing.id,
        before: auditSnapshot(existing),
      });
      return NextResponse.json({ ok: true, restored: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const productPatch: Record<string, unknown> = { updated_by: staff.userId };
    if (parsed.data.title !== undefined) productPatch.title = parsed.data.title;
    if (parsed.data.descriptionSafe !== undefined) productPatch.description_safe = parsed.data.descriptionSafe;
    if (parsed.data.summary !== undefined) productPatch.summary = parsed.data.summary;
    if (parsed.data.status !== undefined) productPatch.status = parsed.data.status;
    if (parsed.data.featured !== undefined) productPatch.featured = parsed.data.featured;
    if (parsed.data.manufacturer !== undefined) productPatch.manufacturer = canonicalBrand(parsed.data.manufacturer);
    if (parsed.data.productType !== undefined) productPatch.product_type = parsed.data.productType;
    if (parsed.data.category !== undefined) productPatch.category = canonicalCategory(parsed.data.category);
    if (parsed.data.vendor !== undefined) productPatch.merchant_vendor = parsed.data.vendor;
    if (parsed.data.tags !== undefined) productPatch.tags = parsed.data.tags;
    if (parsed.data.seoTitle !== undefined) productPatch.seo_title = parsed.data.seoTitle;
    if (parsed.data.seoDescription !== undefined) productPatch.seo_description = parsed.data.seoDescription;
    if (parsed.data.specs !== undefined) productPatch.specs = applySpecEdit(existing.specs as Record<string, unknown> | null, parsed.data.specs);

    // 1. Validate the whole operation before writing anything: a refused save changes nothing.
    let variant: VariantRow | null = null;
    if (parsed.data.variantId) {
      const { data, error: vErr } = await supabase
        .from("product_variants")
        .select(VARIANT_COLUMNS)
        .eq("id", parsed.data.variantId)
        .maybeSingle();
      if (vErr || !data || data.product_id !== existing.id) {
        return NextResponse.json(
          {
            error: "variant_mismatch",
            message: "This product's variants were changed (for example in the variant matrix). Reload the page; nothing was saved.",
          },
          { status: 400 },
        );
      }
      variant = data as VariantRow;
    }

    // Stock change on a variant that already tracks stock goes through adjust_inventory (ledger + stale check).
    let stockSet: { variantId: string; amount: number; expected: number } | null = null;
    if (variant && typeof parsed.data.quantityOnHand === "number" && parsed.data.inventoryMode !== "untracked" && variant.inventory_mode === "tracked") {
      const current = Number(variant.quantity_on_hand ?? 0);
      if (parsed.data.quantityOnHand !== current) {
        if (!INVENTORY_ADJUST_ROLES.includes(staff.role)) {
          return NextResponse.json({ error: "forbidden", message: inventoryProblemMessage("forbidden") }, { status: 403 });
        }
        if (parsed.data.expectedQuantityOnHand !== current) {
          return NextResponse.json(
            {
              error: "stale_quantity",
              message: `${inventoryProblemMessage("stale_quantity")} Stock is now ${current}. Nothing was saved.`,
              currentQuantity: current,
            },
            { status: 409 },
          );
        }
        stockSet = { variantId: variant.id, amount: parsed.data.quantityOnHand, expected: current };
      }
    }

    const variantPatch: Record<string, unknown> = {};
    if (variant) {
      if (parsed.data.pricePkr !== undefined) {
        const price = pkrMajorToPaisa(parsed.data.pricePkr);
        variantPatch.price_paisa = price;
        // Keep the variant's Sell switch (set in the variant matrix) unless the price makes it unsellable/sellable.
        variantPatch.purchasable = purchasableAfterPrice(Number(variant.price_paisa), price, !!variant.purchasable);
      }
      if (parsed.data.compareAtPkr !== undefined) {
        variantPatch.compare_at_paisa = parsed.data.compareAtPkr === null ? null : pkrMajorToPaisa(parsed.data.compareAtPkr);
      }
      if (parsed.data.sku !== undefined) variantPatch.sku = parsed.data.sku;
      // A tracked variant's count changes only through adjust_inventory (stockSet). Writing quantity_on_hand here is
      // limited to switching tracking on (starting count) or off.
      if (parsed.data.inventoryMode !== undefined && parsed.data.inventoryMode !== variant.inventory_mode) {
        variantPatch.inventory_mode = parsed.data.inventoryMode;
        if (parsed.data.inventoryMode === "untracked") variantPatch.quantity_on_hand = null;
        else if (parsed.data.quantityOnHand !== undefined) variantPatch.quantity_on_hand = parsed.data.quantityOnHand;
      }
    }

    // 2. Write everything in ONE PostgreSQL transaction (save_product_edit): stock, variant, product fields, the
    //    "make sellable on activate" rule and the audit row. Rows are locked, the stock and the changed fields are
    //    re-checked under the lock, and any failure rolls the whole save back.
    const expectedProduct: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(parsed.data.expected ?? {})) {
      const column = EXPECTED_COLUMNS[field];
      if (column && column in productPatch) expectedProduct[column] = value ?? null;
    }
    // Specs are merged with what was read above: refuse if they changed in between (read-modify-write guard).
    if ("specs" in productPatch) expectedProduct.specs = existing.specs ?? null;
    const rpcProductPatch = { ...productPatch };
    delete rpcProductPatch.updated_by;
    const auditAfter = { ...parsed.data };
    delete auditAfter.expected;
    delete auditAfter.expectedPricePkr;

    const { data: saved, error: rpcErr } = await supabase.rpc("save_product_edit", {
      payload: {
        actor_user_id: staff.userId,
        product_id: existing.id,
        product_patch: rpcProductPatch,
        expected_product: expectedProduct,
        variant_id: variant?.id ?? null,
        variant_patch: variantPatch,
        expected_variant:
          variant && "price_paisa" in variantPatch && parsed.data.expectedPricePkr !== undefined
            ? { price_paisa: pkrMajorToPaisa(parsed.data.expectedPricePkr) }
            : {},
        stock: stockSet ? { amount: stockSet.amount, expected: stockSet.expected } : null,
        audit_after: auditAfter,
      },
    });
    if (rpcErr?.code === "PGRST202") {
      // The database function is not installed yet (migration pending): the earlier multi-step path.
      return legacyWrite(supabase, staff.userId, existing, parsed.data, productPatch, variant, variantPatch, stockSet);
    }
    if (rpcErr) return saveProblem(rpcErr);

    const result = (saved ?? {}) as { updated_at?: string; product?: Record<string, unknown>; variant?: Record<string, unknown> | null };
    return NextResponse.json(
      { ok: true, updatedAt: result.updated_at ?? null, product: result.product ?? null, variant: result.variant ?? null },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return staffErrorResponse(e);
  }
}

/** Editor field name -> products column, for the stale-edit check. */
const EXPECTED_COLUMNS: Record<string, string> = {
  title: "title",
  descriptionSafe: "description_safe",
  summary: "summary",
  status: "status",
  featured: "featured",
  manufacturer: "manufacturer",
  productType: "product_type",
  category: "category",
  vendor: "merchant_vendor",
  tags: "tags",
  seoTitle: "seo_title",
  seoDescription: "seo_description",
};
const FIELD_LABELS: Record<string, string> = {
  title: "title",
  description_safe: "description",
  summary: "summary",
  status: "status",
  featured: "featured",
  manufacturer: "brand",
  product_type: "product type",
  category: "category",
  merchant_vendor: "vendor",
  tags: "tags",
  seo_title: "search title",
  seo_description: "search description",
  specs: "specifications",
  price_paisa: "price",
};

const NOTHING_SAVED = "Nothing was saved.";

/** Maps a save_product_edit failure. A database error means the transaction was rolled back: nothing was saved. */
function saveProblem(error: { code?: string; message?: string; details?: string | null }) {
  const code = (error.message || "").match(/^[a-z_]+/)?.[0] ?? "";
  const detail = error.details ?? "";
  if (code === "stale_product") {
    const fields = detail.split(",").filter(Boolean);
    const names = fields.map((f) => FIELD_LABELS[f] ?? f).join(", ");
    return NextResponse.json(
      {
        error: "stale_product",
        fields,
        message: `Someone else changed this product (${names}) after you opened it. Reload the page to see the latest version. ${NOTHING_SAVED}`,
      },
      { status: 409 },
    );
  }
  if (code === "stale_quantity") {
    const current = Number(detail);
    return NextResponse.json(
      {
        error: "stale_quantity",
        message: `${inventoryProblemMessage("stale_quantity")} Stock is now ${current}. ${NOTHING_SAVED}`,
        currentQuantity: current,
      },
      { status: 409 },
    );
  }
  if (code === "variant_mismatch") {
    return NextResponse.json(
      {
        error: "variant_mismatch",
        message: `This product's variants were changed (for example in the variant matrix). Reload the page; nothing was saved.`,
      },
      { status: 400 },
    );
  }
  if (code === "forbidden") {
    return NextResponse.json({ error: "forbidden", message: `${inventoryProblemMessage("forbidden")} ${NOTHING_SAVED}` }, { status: 403 });
  }
  if (code === "not_found") return NextResponse.json({ error: "not_found" }, { status: 404 });
  const known = inventoryProblemMessage(code);
  if (known) return NextResponse.json({ error: code, message: `${known} ${NOTHING_SAVED}` }, { status: 409 });
  if (/^[0-9A-Z]{5}$/.test(error.code || "")) {
    // Raised inside the database function: PostgreSQL rolled the whole transaction back.
    return NextResponse.json({ error: "server_error", message: `The change could not be saved. ${NOTHING_SAVED} Try again.` }, { status: 500 });
  }
  // No database answer (network or timeout): the outcome is unknown, so do not claim either way.
  return NextResponse.json(
    { error: "save_unconfirmed", message: "The save could not be confirmed. Reload the page to check whether it was saved before trying again." },
    { status: 502 },
  );
}

/**
 * Earlier multi-step path, used only while the save_product_edit migration is not installed. Each step is undone if a
 * later one fails; the response says "nothing was saved" only when every undo step succeeded.
 */
async function legacyWrite(
  supabase: Writer,
  actor: string,
  existing: Record<string, unknown> & { id: string; status?: string },
  request: z.infer<typeof patchSchema>,
  productPatch: Record<string, unknown>,
  variant: VariantRow | null,
  variantPatch: Record<string, unknown>,
  stockSet: { variantId: string; amount: number; expected: number } | null,
) {
  const undo: (() => PromiseLike<{ error: unknown }>)[] = [];
  const failed = async () => {
    let clean = true;
    for (const step of undo.reverse()) {
      const r = await Promise.resolve(step()).then(
        (x) => x,
        (e) => ({ error: e }),
      );
      if (r.error) clean = false;
    }
    if (!clean) {
      await supabase.from("audit_logs").insert({
        actor_user_id: actor,
        action: "product.patch_partial",
        entity_type: "products",
        entity_id: existing.id,
        before: auditSnapshot(existing),
        after: request,
      });
      return NextResponse.json(
        {
          error: "partial_save",
          message: "Part of this change may have been saved. Reload the page and check the product before saving again.",
        },
        { status: 500 },
      );
    }
    return NextResponse.json({ error: "server_error", message: `The change could not be saved. ${NOTHING_SAVED} Try again.` }, { status: 500 });
  };

  if (stockSet) {
    const set = stockSet;
    const { error } = await adjustStock(supabase, actor, set.variantId, set.amount, set.expected);
    if (error) {
      const code = (error.message || "").match(/[a-z_]+/)?.[0] ?? "adjust_failed";
      const known = inventoryProblemMessage(code);
      return NextResponse.json(
        { error: known ? code : "adjust_failed", message: `${known ?? "The stock could not be changed."} ${NOTHING_SAVED}` },
        { status: known ? 409 : 500 },
      );
    }
    undo.push(() => adjustStock(supabase, actor, set.variantId, set.expected, set.amount));
  }

  if (variant && Object.keys(variantPatch).length) {
    const before = Object.fromEntries(Object.keys(variantPatch).map((k) => [k, variant[k as keyof VariantRow] ?? null]));
    const { error } = await supabase.from("product_variants").update(variantPatch).eq("id", variant.id).eq("product_id", existing.id);
    if (error) return failed();
    const id = variant.id;
    undo.push(() => supabase.from("product_variants").update(before).eq("id", id));
  }

  if (Object.keys(productPatch).length > 1) {
    let { error } = await supabase.from("products").update(productPatch).eq("id", existing.id);
    if (error) {
      // Strip columns that may not exist until migration is applied
      const retry = { ...productPatch };
      delete retry.summary;
      delete retry.updated_by;
      ({ error } = await supabase.from("products").update(retry).eq("id", existing.id));
    }
    if (error) return failed();
  }

  if (request.status === "active" && existing.status !== "active") await makeSellableOnActivate(supabase, existing.id);

  await supabase.from("audit_logs").insert({
    actor_user_id: actor,
    action: "product.patch",
    entity_type: "products",
    entity_id: existing.id,
    before: auditSnapshot(existing),
    after: request,
  });

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * Soft-delete / archive. Hard delete is refused when order_items reference the product.
 * Never cascade-deletes historical order line snapshots.
 */
async function handleDELETE(request: Request, ctx: Ctx) {
  try {
    const { staff, supabase } = await createAuthorizedStaffWriter(["owner", "admin", "manager"]);
    const { handle } = await ctx.params;
    const body = await request.json().catch(() => ({}));
    const parsed = deleteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "validation_failed", message: "confirmHandle and mode are required." },
        { status: 400 },
      );
    }
    if (parsed.data.confirmHandle !== handle) {
      return NextResponse.json(
        { error: "confirm_mismatch", message: "Type the product handle to confirm deletion." },
        { status: 400 },
      );
    }

    const { data: existing, error: findErr } = await supabase
      .from("products")
      .select("id, handle, title, status")
      .eq("handle", handle)
      .maybeSingle();
    if (findErr || !existing) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    if (parsed.data.mode === "archive") {
      const { error } = await supabase
        .from("products")
        .update({ status: "archived", updated_by: staff.userId })
        .eq("id", existing.id);
      if (error && error.message.includes("updated_by")) {
        await supabase.from("products").update({ status: "archived" }).eq("id", existing.id);
      } else if (error) {
        return NextResponse.json({ error: "server_error", message: "The change could not be saved. Try again." }, { status: 500 });
      }
      await supabase.from("audit_logs").insert({
        actor_user_id: staff.userId,
        action: "product.archive",
        entity_type: "products",
        entity_id: existing.id,
        before: existing,
      });
      return NextResponse.json({ ok: true, mode: "archive" }, { headers: { "Cache-Control": "no-store" } });
    }

    // soft_delete
    const softPatch: Record<string, unknown> = {
      status: "archived",
      deleted_at: new Date().toISOString(),
      deleted_by: staff.userId,
      updated_by: staff.userId,
    };
    const { error } = await supabase.from("products").update(softPatch).eq("id", existing.id);
    if (error) {
      // Pre-migration fallback: archive only
      await supabase.from("products").update({ status: "archived" }).eq("id", existing.id);
      await supabase.from("audit_logs").insert({
        actor_user_id: staff.userId,
        action: "product.archive",
        entity_type: "products",
        entity_id: existing.id,
        before: existing,
        after: { note: "soft_delete_columns_unavailable_archived_instead" },
      });
      return NextResponse.json(
        {
          ok: true,
          mode: "archive",
          message: "Soft-delete columns not yet migrated; product archived instead.",
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    await supabase.from("audit_logs").insert({
      actor_user_id: staff.userId,
      action: "product.soft_delete",
      entity_type: "products",
      entity_id: existing.id,
      before: existing,
    });

    return NextResponse.json({ ok: true, mode: "soft_delete" }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return staffErrorResponse(e);
  }
}

// Every successful catalog write refreshes the storefront (src/lib/catalog/refresh.ts).
export const PATCH = withCatalogRefresh(handlePATCH);
export const DELETE = withCatalogRefresh(handleDELETE);
