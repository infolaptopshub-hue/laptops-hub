-- Rollback of 20261201160000_product_save_transaction.sql: restores the previous sync_product_variants (from
-- 20261025150000_theme_rls_inventory_hardening.sql) and removes save_product_edit. Data is not touched.
BEGIN;
DROP FUNCTION IF EXISTS public.save_product_edit(jsonb);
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
      WHERE id = v_id AND product_id = v_product_id;
      IF v_existing IS NULL THEN
        RAISE EXCEPTION 'cross_product_variant' USING ERRCODE = 'P0001';
      END IF;
    ELSE
      SELECT id, quantity_on_hand, inventory_mode::text
        INTO v_existing, v_old_qty, v_old_mode
      FROM public.product_variants
      WHERE product_id = v_product_id AND option_values = v_opts
      LIMIT 1;
      IF v_existing IS NULL AND v_sku IS NOT NULL THEN
        SELECT id, quantity_on_hand, inventory_mode::text
          INTO v_existing, v_old_qty, v_old_mode
        FROM public.product_variants
        WHERE product_id = v_product_id AND sku = v_sku
        LIMIT 1;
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

REVOKE ALL ON FUNCTION public.sync_product_variants(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_product_variants(jsonb) TO service_role;
COMMIT;
