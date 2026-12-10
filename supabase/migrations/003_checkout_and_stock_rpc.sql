-- ============================================================================
-- SUPER MINI SHOP — Migration 003: Atomic Transactional Stock & Checkout RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION adjust_inventory_tx(
  p_shop_id UUID,
  p_product_id UUID,
  p_variant_id UUID,
  p_delta INTEGER,
  p_movement_type TEXT,
  p_reference TEXT,
  p_actor_id UUID
) RETURNS INTEGER
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_new_qty INTEGER;
BEGIN
  IF NOT (owns_shop(p_shop_id) OR is_super_admin()) THEN
    RAISE EXCEPTION 'Unauthorized inventory mutation for shop %', p_shop_id;
  END IF;

  SELECT qty_on_hand + p_delta INTO v_new_qty
  FROM inventory
  WHERE shop_id = p_shop_id
    AND product_id = p_product_id
    AND (variant_id IS NOT DISTINCT FROM p_variant_id)
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory record not found';
  END IF;

  IF v_new_qty < 0 THEN
    RAISE EXCEPTION 'Negative stock prevented (resulting qty: %)', v_new_qty;
  END IF;

  UPDATE inventory
  SET qty_on_hand = v_new_qty, updated_at = now()
  WHERE shop_id = p_shop_id
    AND product_id = p_product_id
    AND (variant_id IS NOT DISTINCT FROM p_variant_id);

  INSERT INTO stock_movements (shop_id, product_id, variant_id, movement_type, quantity, reference, created_by)
  VALUES (p_shop_id, p_product_id, p_variant_id, p_movement_type, p_delta, p_reference, p_actor_id);

  RETURN v_new_qty;
END;
$$;
