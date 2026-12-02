-- Product save in one PostgreSQL transaction (2026-12-01).
--
-- 1. save_product_edit(payload): the admin "Save product" writes the stock count, the variant and the product fields
--    and its audit row inside ONE function call, so either everything is saved or nothing is. Rows are locked
--    (product, then variant: the same order as sync_product_variants; checkout locks only variants), so a concurrent
--    order or a second editor is serialised, and stale edits are refused instead of overwritten:
--      * expected_product / expected_variant: the loaded value of every field being changed; a field changed
--        meanwhile -> stale_product (the save is refused, nothing is written).
--      * stock.expected: the count the edit was based on; an order placed meanwhile -> stale_quantity.
--    Stock changes write the same inventory_ledger row as adjust_inventory (count_correction / manual_adjustment).
--    Permissions are re-checked here: any active staff role may edit, stock needs owner/admin/manager (as before).
-- 2. sync_product_variants (variant matrix): variant rows are locked and an unedited tracked count keeps the live
--    count (keep_quantity); an edited count is refused if it no longer matches (expected_quantity_on_hand). Both
--    keys are optional, so the previous application code keeps working unchanged.
--
-- Additive and backwards compatible: no table, column, policy or data change.
-- Rollback: scripts/db-rollback/20261201160000_product_save_transaction.down.sql (drops save_product_edit and restores
-- the previous sync_product_variants). The application falls back to its earlier path when save_product_edit is absent.

-- The Supabase CLI applies a migration file in one transaction (verified locally 2026-12-02: a failing statement left
-- nothing behind). Bound how long it may wait for locks or run, so it can never queue behind live traffic.
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE FUNCTION public.save_product_edit(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := NULLIF(payload->>'actor_user_id', '')::uuid;
  v_product_id uuid := NULLIF(payload->>'product_id', '')::uuid;
  v_patch jsonb := COALESCE(payload->'product_patch', '{}'::jsonb);
  v_expected jsonb := COALESCE(payload->'expected_product', '{}'::jsonb);
  v_variant_id uuid := NULLIF(payload->>'variant_id', '')::uuid;
  v_vpatch jsonb := COALESCE(payload->'variant_patch', '{}'::jsonb);
  v_expected_v jsonb := COALESCE(payload->'expected_variant', '{}'::jsonb);
  v_stock jsonb := NULLIF(payload->'stock', 'null'::jsonb);
  v_allowed_p text[] := ARRAY['title', 'description_safe', 'summary', 'status', 'featured', 'manufacturer', 'product_type',
                              'category', 'merchant_vendor', 'tags', 'seo_title', 'seo_description', 'specs'];
  v_allowed_v text[] := ARRAY['price_paisa', 'compare_at_paisa', 'sku', 'purchasable', 'inventory_mode', 'quantity_on_hand'];
  v_role text;
  v_p public.products%ROWTYPE;
  v_np public.products%ROWTYPE;
  v_v public.product_variants%ROWTYPE;
  v_nv public.product_variants%ROWTYPE;
  v_key text;
  v_stale text[];
  v_new integer;
  v_exp integer;
  v_qty_after integer;
  v_sellable integer := 0;
BEGIN
  IF v_actor IS NULL OR v_product_id IS NULL
     OR jsonb_typeof(v_patch) <> 'object' OR jsonb_typeof(v_vpatch) <> 'object' OR jsonb_typeof(v_expected) <> 'object'
     OR jsonb_typeof(v_expected_v) <> 'object' THEN
    RAISE EXCEPTION 'invalid_payload' USING ERRCODE = 'P0001';
  END IF;
  FOR v_key IN SELECT jsonb_object_keys(v_patch) UNION ALL SELECT jsonb_object_keys(v_expected) LOOP
    IF NOT v_key = ANY (v_allowed_p) THEN RAISE EXCEPTION 'invalid_field' USING ERRCODE = 'P0001', DETAIL = v_key; END IF;
  END LOOP;
  FOR v_key IN SELECT jsonb_object_keys(v_vpatch) UNION ALL SELECT jsonb_object_keys(v_expected_v) LOOP
    IF NOT v_key = ANY (v_allowed_v) THEN RAISE EXCEPTION 'invalid_field' USING ERRCODE = 'P0001', DETAIL = v_key; END IF;
  END LOOP;

  SELECT m.role::text INTO v_role FROM public.admin_memberships m
  WHERE m.user_id = v_actor AND m.is_active AND m.role IN ('owner', 'admin', 'manager', 'editor')
  ORDER BY CASE m.role::text WHEN 'owner' THEN 1 WHEN 'admin' THEN 2 WHEN 'manager' THEN 3 ELSE 4 END
  LIMIT 1;
  IF v_role IS NULL THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = 'P0001'; END IF;
  IF v_stock IS NOT NULL AND v_role NOT IN ('owner', 'admin', 'manager') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_p FROM public.products WHERE id = v_product_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001'; END IF;

  -- Stale merchant edit: a field this save changes was changed by someone else after the editor loaded it.
  SELECT array_agg(e.key ORDER BY e.key) INTO v_stale
  FROM jsonb_each(v_expected) e
  WHERE CASE WHEN jsonb_typeof(e.value) IN ('object', 'array')
             THEN (to_jsonb(v_p) -> e.key) IS DISTINCT FROM e.value
             ELSE COALESCE(to_jsonb(v_p) ->> e.key, '') <> COALESCE(e.value #>> '{}', '') END;
  IF v_stale IS NOT NULL THEN
    RAISE EXCEPTION 'stale_product' USING ERRCODE = 'P0001', DETAIL = array_to_string(v_stale, ',');
  END IF;

  IF v_variant_id IS NOT NULL THEN
    SELECT * INTO v_v FROM public.product_variants WHERE id = v_variant_id FOR UPDATE;
    IF NOT FOUND OR v_v.product_id <> v_product_id THEN
      RAISE EXCEPTION 'variant_mismatch' USING ERRCODE = 'P0001';
    END IF;
    SELECT array_agg(e.key ORDER BY e.key) INTO v_stale
    FROM jsonb_each(v_expected_v) e
    WHERE COALESCE(to_jsonb(v_v) ->> e.key, '') <> COALESCE(e.value #>> '{}', '');
    IF v_stale IS NOT NULL THEN
      RAISE EXCEPTION 'stale_product' USING ERRCODE = 'P0001', DETAIL = array_to_string(v_stale, ',');
    END IF;
  ELSIF v_vpatch <> '{}'::jsonb OR v_stock IS NOT NULL OR v_expected_v <> '{}'::jsonb THEN
    RAISE EXCEPTION 'variant_mismatch' USING ERRCODE = 'P0001';
  END IF;

  -- Stock count (same rules and ledger row as adjust_inventory 'set').
  IF v_stock IS NOT NULL THEN
    v_new := (v_stock->>'amount')::integer;
    v_exp := (v_stock->>'expected')::integer;
    IF v_new IS NULL OR v_exp IS NULL THEN RAISE EXCEPTION 'expected_quantity_required' USING ERRCODE = 'P0001'; END IF;
    IF v_v.inventory_mode IS DISTINCT FROM 'tracked' OR v_v.quantity_on_hand IS NULL THEN
      RAISE EXCEPTION 'not_tracked' USING ERRCODE = 'P0001';
    END IF;
    IF v_exp <> v_v.quantity_on_hand THEN
      RAISE EXCEPTION 'stale_quantity' USING ERRCODE = 'P0001', DETAIL = v_v.quantity_on_hand::text;
    END IF;
    IF v_new < 0 THEN RAISE EXCEPTION 'negative_stock' USING ERRCODE = 'P0001'; END IF;
    IF v_new <> v_v.quantity_on_hand THEN
      UPDATE public.product_variants SET quantity_on_hand = v_new WHERE id = v_variant_id;
      INSERT INTO public.inventory_ledger (variant_id, delta, quantity_after, reason, reference_type, reference_id, actor_user_id)
      VALUES (v_variant_id, v_new - v_v.quantity_on_hand, v_new, 'count_correction', 'manual_adjustment', NULL, v_actor);
      v_qty_after := v_new;
    END IF;
  END IF;

  IF v_vpatch <> '{}'::jsonb THEN
    SELECT * INTO v_v FROM public.product_variants WHERE id = v_variant_id; -- after the stock step
    v_nv := jsonb_populate_record(v_v, v_vpatch);
    UPDATE public.product_variants SET
      price_paisa = v_nv.price_paisa,
      compare_at_paisa = v_nv.compare_at_paisa,
      sku = v_nv.sku,
      purchasable = v_nv.purchasable,
      inventory_mode = v_nv.inventory_mode,
      quantity_on_hand = v_nv.quantity_on_hand
    WHERE id = v_variant_id AND product_id = v_product_id;
  END IF;

  IF v_patch <> '{}'::jsonb THEN
    v_np := jsonb_populate_record(v_p, v_patch);
    UPDATE public.products SET
      title = v_np.title,
      description_safe = v_np.description_safe,
      summary = v_np.summary,
      status = v_np.status,
      featured = v_np.featured,
      manufacturer = v_np.manufacturer,
      product_type = v_np.product_type,
      category = v_np.category,
      merchant_vendor = v_np.merchant_vendor,
      tags = v_np.tags,
      seo_title = v_np.seo_title,
      seo_description = v_np.seo_description,
      specs = v_np.specs,
      updated_by = v_actor
    WHERE id = v_product_id;

    -- Becoming active with no sellable variant (state left by draft creation): sell every priced variant.
    IF v_np.status = 'active' AND v_p.status IS DISTINCT FROM 'active'
       AND NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = v_product_id AND purchasable) THEN
      UPDATE public.product_variants SET purchasable = true WHERE product_id = v_product_id AND price_paisa > 0;
      GET DIAGNOSTICS v_sellable = ROW_COUNT;
    END IF;
  END IF;

  INSERT INTO public.audit_logs (actor_user_id, action, entity_type, entity_id, before, after)
  VALUES (
    v_actor, 'product.patch', 'products', v_product_id::text,
    jsonb_build_object('id', v_p.id, 'handle', v_p.handle, 'title', v_p.title, 'status', v_p.status,
                       'featured', v_p.featured, 'deleted_at', v_p.deleted_at, 'specs', v_p.specs),
    COALESCE(payload->'audit_after', '{}'::jsonb)
  );

  SELECT * INTO v_np FROM public.products WHERE id = v_product_id;
  RETURN jsonb_build_object(
    'ok', true, 'updated_at', v_np.updated_at, 'quantity_after', v_qty_after, 'made_sellable', v_sellable,
    -- The stored values, so the editor bases its next save on them (stale-edit check).
    'product', jsonb_build_object('title', v_np.title, 'description_safe', v_np.description_safe, 'status', v_np.status,
                                  'featured', v_np.featured, 'manufacturer', v_np.manufacturer, 'product_type', v_np.product_type,
                                  'category', v_np.category, 'seo_title', v_np.seo_title, 'seo_description', v_np.seo_description),
    'variant', (SELECT jsonb_build_object('id', v.id, 'price_paisa', v.price_paisa, 'inventory_mode', v.inventory_mode,
                                          'quantity_on_hand', v.quantity_on_hand)
                FROM public.product_variants v WHERE v.id = v_variant_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.save_product_edit(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_product_edit(jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.sync_product_variants(payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := (payload->>'actor_user_id')::uuid;
  v_product_id uuid := (payload->>'product_id')::uuid;
  v_option_names text[] := ARRAY(
    SELECT jsonb_array_elements_text(COALESCE(payload->'option_names', '[]'::jsonb))
  );
  v_variants jsonb := COALESCE(payload->'variants', '[]'::jsonb);
  v_remove_missing boolean := COALESCE((payload->>'remove_missing')::boolean, true);
  v_row jsonb;
  v_id uuid;
  v_existing uuid;
  v_opts jsonb;
  v_title text;
  v_sku text;
  v_barcode text;
  v_price bigint;
  v_compare bigint;
  v_mode text;
  v_qty int;
  v_purchasable boolean;
  v_pos int;
  v_kept uuid[] := ARRAY[]::uuid[];
  v_created int := 0;
  v_updated int := 0;
  v_disabled int := 0;
  v_deleted int := 0;
  v_keys text[] := ARRAY[]::text[];
  v_key text;
  v_ex RECORD;
  v_order_count bigint;
  v_old_qty int;
  v_old_mode text;
  v_allow_oversell boolean;
BEGIN
  IF v_actor IS NULL OR v_product_id IS NULL THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.admin_memberships m
    WHERE m.user_id = v_actor AND m.is_active
      AND m.role IN ('owner', 'admin', 'manager', 'editor')
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.products p WHERE p.id = v_product_id AND p.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'not_found' USING ERRCODE = 'P0001';
  END IF;
  IF jsonb_typeof(v_variants) <> 'array' OR jsonb_array_length(v_variants) < 1 OR jsonb_array_length(v_variants) > 250 THEN
    RAISE EXCEPTION 'validation_failed' USING ERRCODE = 'P0001';
  END IF;

  FOR v_row IN SELECT * FROM jsonb_array_elements(v_variants)
  LOOP
    v_opts := COALESCE(v_row->'option_values', '{}'::jsonb);
    v_key := v_opts::text;
    IF v_key = ANY (v_keys) THEN
      RAISE EXCEPTION 'duplicate_options' USING ERRCODE = 'P0001';
    END IF;
    v_keys := array_append(v_keys, v_key);
  END LOOP;

  PERFORM 1 FROM public.products WHERE id = v_product_id FOR UPDATE;

  BEGIN
    UPDATE public.products
    SET option_names = COALESCE(v_option_names[1:3], '{}'::text[]),
        updated_by = v_actor,
        updated_at = now()
    WHERE id = v_product_id;
  EXCEPTION WHEN undefined_column THEN
    NULL;
  END;

  UPDATE public.product_variants
  SET position = COALESCE(position, 1) + 10000
  WHERE product_id = v_product_id;

  v_pos := 0;
  FOR v_row IN SELECT * FROM jsonb_array_elements(v_variants)
  LOOP
    v_pos := v_pos + 1;
    v_id := NULLIF(v_row->>'id', '')::uuid;
    v_opts := COALESCE(v_row->'option_values', '{}'::jsonb);
    v_title := COALESCE(NULLIF(trim(v_row->>'title'), ''), 'Default');
    v_sku := NULLIF(trim(v_row->>'sku'), '');
    v_barcode := NULLIF(trim(v_row->>'barcode'), '');
    v_price := (v_row->>'price_paisa')::bigint;
    v_compare := NULLIF(v_row->>'compare_at_paisa', '')::bigint;
    v_mode := COALESCE(NULLIF(v_row->>'inventory_mode', ''), 'untracked');
    v_qty := NULLIF(v_row->>'quantity_on_hand', '')::int;
    v_purchasable := COALESCE((v_row->>'purchasable')::boolean, true);
    v_allow_oversell := COALESCE((v_row->>'allow_oversell')::boolean, false);

    IF v_price IS NULL OR v_price < 0 THEN
      RAISE EXCEPTION 'validation_failed' USING ERRCODE = 'P0001', MESSAGE = 'invalid price_paisa';
    END IF;
    IF v_mode NOT IN ('tracked', 'untracked') THEN
      RAISE EXCEPTION 'validation_failed' USING ERRCODE = 'P0001';
    END IF;
    IF v_mode = 'untracked' THEN
      v_qty := NULL;
    ELSE
      IF v_qty IS NULL THEN v_qty := 0; END IF;
      IF v_qty < 0 AND NOT v_allow_oversell THEN
        RAISE EXCEPTION 'negative_stock_blocked' USING ERRCODE = 'P0001';
      END IF;
    END IF;

    v_existing := NULL;
    v_old_qty := NULL;
    v_old_mode := NULL;
    IF v_id IS NOT NULL THEN
      SELECT id, quantity_on_hand, inventory_mode::text
        INTO v_existing, v_old_qty, v_old_mode
      FROM public.product_variants
      WHERE id = v_id AND product_id = v_product_id
      FOR UPDATE;
      IF v_existing IS NULL THEN
        RAISE EXCEPTION 'cross_product_variant' USING ERRCODE = 'P0001';
      END IF;
    ELSE
      SELECT id, quantity_on_hand, inventory_mode::text
        INTO v_existing, v_old_qty, v_old_mode
      FROM public.product_variants
      WHERE product_id = v_product_id AND option_values = v_opts
      LIMIT 1
      FOR UPDATE;
      IF v_existing IS NULL AND v_sku IS NOT NULL THEN
        SELECT id, quantity_on_hand, inventory_mode::text
          INTO v_existing, v_old_qty, v_old_mode
        FROM public.product_variants
        WHERE product_id = v_product_id AND sku = v_sku
        LIMIT 1
        FOR UPDATE;
      END IF;
    END IF;

    -- Stock of a variant that already tracks stock is decided under the row lock, so an order placed while the matrix
    -- was open is never overwritten. keep_quantity = this row's count was not edited (keep the live count);
    -- expected_quantity_on_hand = the count an edit was based on (refuse the whole save if it has changed).
    IF v_existing IS NOT NULL AND v_mode = 'tracked' AND v_old_mode = 'tracked' THEN
      IF COALESCE((v_row->>'keep_quantity')::boolean, false) THEN
        v_qty := v_old_qty;
      ELSIF NULLIF(v_row->>'expected_quantity_on_hand', '') IS NOT NULL
            AND (v_row->>'expected_quantity_on_hand')::int IS DISTINCT FROM v_old_qty THEN
        RAISE EXCEPTION 'stale_quantity' USING ERRCODE = 'P0001', DETAIL = v_existing::text || ':' || COALESCE(v_old_qty::text, '');
      END IF;
    END IF;

    IF v_existing IS NOT NULL THEN
      UPDATE public.product_variants SET
        title = v_title,
        sku = v_sku,
        price_paisa = v_price,
        compare_at_paisa = v_compare,
        inventory_mode = v_mode::public.inventory_mode,
        quantity_on_hand = v_qty,
        purchasable = v_purchasable,
        option_values = v_opts,
        position = v_pos,
        barcode = COALESCE(v_barcode, barcode),
        allow_oversell = v_allow_oversell,
        updated_at = now()
      WHERE id = v_existing;

      IF v_mode = 'tracked' AND (v_old_qty IS DISTINCT FROM v_qty OR v_old_mode IS DISTINCT FROM 'tracked') THEN
        INSERT INTO public.inventory_ledger (
          variant_id, delta, quantity_after, reason, reference_type, reference_id, actor_user_id
        ) VALUES (
          v_existing,
          COALESCE(v_qty, 0) - COALESCE(v_old_qty, 0),
          v_qty,
          CASE WHEN v_old_mode IS DISTINCT FROM 'tracked' THEN 'mode_to_tracked' ELSE 'merchant_adjust' END,
          'variant_sync',
          v_product_id::text,
          v_actor
        );
      END IF;

      v_kept := array_append(v_kept, v_existing);
      v_updated := v_updated + 1;
    ELSE
      INSERT INTO public.product_variants (
        product_id, title, sku, barcode, price_paisa, compare_at_paisa,
        inventory_mode, quantity_on_hand, purchasable, option_values, position, allow_oversell
      ) VALUES (
        v_product_id, v_title, v_sku, v_barcode, v_price, v_compare,
        v_mode::public.inventory_mode, v_qty, v_purchasable, v_opts, v_pos, v_allow_oversell
      ) RETURNING id INTO v_existing;

      IF v_mode = 'tracked' THEN
        INSERT INTO public.inventory_ledger (
          variant_id, delta, quantity_after, reason, reference_type, reference_id, actor_user_id
        ) VALUES (
          v_existing, COALESCE(v_qty, 0), v_qty, 'initial_stock', 'variant_sync', v_product_id::text, v_actor
        );
      END IF;

      v_kept := array_append(v_kept, v_existing);
      v_created := v_created + 1;
    END IF;
  END LOOP;

  IF v_remove_missing THEN
    FOR v_ex IN
      SELECT id FROM public.product_variants
      WHERE product_id = v_product_id AND NOT (id = ANY (v_kept))
    LOOP
      SELECT count(*) INTO v_order_count FROM public.order_items WHERE variant_id = v_ex.id;
      IF v_order_count > 0 THEN
        UPDATE public.product_variants SET purchasable = false, updated_at = now() WHERE id = v_ex.id;
        v_disabled := v_disabled + 1;
      ELSE
        DELETE FROM public.product_variants WHERE id = v_ex.id AND product_id = v_product_id;
        v_deleted := v_deleted + 1;
      END IF;
    END LOOP;
  END IF;

  INSERT INTO public.audit_logs (actor_user_id, action, entity_type, entity_id, after)
  VALUES (
    v_actor, 'products.variants.sync', 'products', v_product_id::text,
    jsonb_build_object('created', v_created, 'updated', v_updated, 'disabled', v_disabled, 'deleted', v_deleted)
  );

  RETURN jsonb_build_object(
    'ok', true, 'created', v_created, 'updated', v_updated,
    'disabled', v_disabled, 'deleted', v_deleted, 'kept_ids', to_jsonb(v_kept)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sync_product_variants(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_product_variants(jsonb) TO service_role;
