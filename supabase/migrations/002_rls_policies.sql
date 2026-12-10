-- ============================================================================
-- SUPER MINI SHOP — Migration 002: Tenant Isolation & Row Level Security (RLS)
-- ============================================================================

CREATE OR REPLACE FUNCTION current_actor_id() RETURNS UUID
LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid,
    auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION is_super_admin() RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = current_actor_id()
      AND role = 'super_admin'
  );
$$;

CREATE OR REPLACE FUNCTION owns_shop(target_shop_id UUID) RETURNS BOOLEAN
LANGUAGE SQL STABLE SECURITY DEFINER AS $$
  SELECT EXISTS (
    SELECT 1 FROM shops
    WHERE id = target_shop_id
      AND owner_id = current_actor_id()
  );
$$;

-- Enable RLS across all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_domains ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_features ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE shipping_methods ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupon_usages ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;

-- Profiles: User sees own profile or Super Admin
CREATE POLICY profiles_select_own ON profiles FOR SELECT
  USING (id = current_actor_id() OR is_super_admin());

-- User roles: Read own roles or Super Admin; mutations only via service role
CREATE POLICY user_roles_select_own ON user_roles FOR SELECT
  USING (user_id = current_actor_id() OR is_super_admin());

-- Shop Types & Plans: Public readable active items; mutations restricted to Super Admin
CREATE POLICY shop_types_public_read ON shop_types FOR SELECT USING (active = true OR is_super_admin());
CREATE POLICY shop_types_admin_write ON shop_types FOR ALL USING (is_super_admin()) WITH CHECK (is_super_admin());
CREATE POLICY plans_public_read ON plans FOR SELECT USING (active = true OR is_super_admin());
CREATE POLICY plans_admin_write ON plans FOR ALL USING (is_super_admin()) WITH CHECK (is_super_admin());

-- Shops: Public sees active shops; owners manage own shop; Super Admin manages all
CREATE POLICY shops_public_read ON shops FOR SELECT
  USING (status = 'active' OR owner_id = current_actor_id() OR is_super_admin());
CREATE POLICY shops_owner_update ON shops FOR UPDATE
  USING (owner_id = current_actor_id() OR is_super_admin())
  WITH CHECK (owner_id = current_actor_id() OR is_super_admin());

-- Public storefront catalog (only active shops & active products)
CREATE POLICY categories_tenant_select ON categories FOR SELECT
  USING (owns_shop(shop_id) OR is_super_admin() OR EXISTS (SELECT 1 FROM shops s WHERE s.id = shop_id AND s.status = 'active'));
CREATE POLICY categories_tenant_write ON categories FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());

CREATE POLICY products_tenant_select ON products FOR SELECT
  USING (owns_shop(shop_id) OR is_super_admin() OR (status = 'active' AND deleted_at IS NULL AND EXISTS (SELECT 1 FROM shops s WHERE s.id = shop_id AND s.status = 'active')));
CREATE POLICY products_tenant_write ON products FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());

CREATE POLICY product_variants_select ON product_variants FOR SELECT
  USING (owns_shop(shop_id) OR is_super_admin() OR EXISTS (SELECT 1 FROM shops s WHERE s.id = shop_id AND s.status = 'active'));
CREATE POLICY product_variants_write ON product_variants FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());

CREATE POLICY product_attributes_select ON product_attributes FOR SELECT
  USING (owns_shop(shop_id) OR is_super_admin() OR EXISTS (SELECT 1 FROM shops s WHERE s.id = shop_id AND s.status = 'active'));
CREATE POLICY product_attributes_write ON product_attributes FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());

-- Private tenant operational tables (NEVER exposed to anonymous public queries)
CREATE POLICY inventory_owner_only ON inventory FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());
CREATE POLICY stock_movements_owner_only ON stock_movements FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());
CREATE POLICY customers_owner_only ON customers FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());
CREATE POLICY orders_owner_only ON orders FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());
CREATE POLICY order_items_owner_only ON order_items FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());
CREATE POLICY payments_owner_only ON payments FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());
CREATE POLICY payment_receipts_owner_only ON payment_receipts FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());
CREATE POLICY payment_verifications_owner_only ON payment_verifications FOR ALL
  USING (owns_shop(shop_id) OR is_super_admin()) WITH CHECK (owns_shop(shop_id) OR is_super_admin());

-- Super Admin only governance tables
CREATE POLICY admin_logs_admin_only ON admin_logs FOR ALL
  USING (is_super_admin()) WITH CHECK (is_super_admin());
CREATE POLICY settings_admin_only ON settings FOR ALL
  USING (is_super_admin()) WITH CHECK (is_super_admin());
