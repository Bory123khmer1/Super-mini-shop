-- ============================================================================
-- SUPER MINI SHOP — Migration 007: Complete Relational Supabase Tables
-- Run this SQL once in your Supabase Dashboard -> SQL Editor (after 006).
-- Mirrors every application record (shops, profiles, products, orders,
-- customers, subscriptions, payments, notifications, tickets, settings, logs)
-- into queryable relational tables using the app's string IDs.
-- RLS is enabled with ZERO anon/authenticated access so only the server
-- backend (using SUPABASE_SERVICE_ROLE_KEY) can read or write records.
-- ============================================================================

-- Ensure Migration 006 core store tables also exist if 007 is run standalone
CREATE TABLE IF NOT EXISTS public.sms_state_collections (
  collection_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.sms_state_collections ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_state_collections FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.sms_admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  source TEXT NOT NULL DEFAULT 'server' CHECK (source IN ('server', 'client')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.sms_admin_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_admin_audit_logs FROM anon, authenticated;

-- 1. System Settings (global singleton row id = 'global')
CREATE TABLE IF NOT EXISTS public.sms_system_settings (
  id TEXT PRIMARY KEY,
  bot_username TEXT NOT NULL DEFAULT '@SuperMiniShopBot',
  default_exchange_rate INTEGER NOT NULL DEFAULT 4100,
  rate_limit_per_min INTEGER NOT NULL DEFAULT 20,
  free_trial_days INTEGER NOT NULL DEFAULT 14,
  platform_qr_bank_name TEXT,
  platform_qr_account_name TEXT,
  platform_qr_account_number TEXT,
  platform_qr_image_url TEXT,
  super_admin_telegram_chat_id TEXT,
  super_admin_telegram_handle TEXT,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.sms_system_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_system_settings FROM anon, authenticated;

-- 2. Auth Credentials (server-only scrypt hashes for Super Admin bootstrap & Shop Owners)
CREATE TABLE IF NOT EXISTS public.sms_auth_credentials (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('admin_bootstrap', 'owner_password')),
  salt_hex TEXT NOT NULL,
  hash_hex TEXT NOT NULL,
  claimed_by TEXT,
  claimed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.sms_auth_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_auth_credentials FROM anon, authenticated;

-- 3. Shop Types
CREATE TABLE IF NOT EXISTS public.sms_shop_types (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_km TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description_km TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  attribute_schema JSONB NOT NULL DEFAULT '[]'::jsonb,
  regulatory_note JSONB,
  active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.sms_shop_types ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_shop_types FROM anon, authenticated;

-- 4. Subscription Plans
CREATE TABLE IF NOT EXISTS public.sms_plans (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_km TEXT NOT NULL,
  name_en TEXT NOT NULL,
  price_monthly NUMERIC(10, 2) NOT NULL DEFAULT 0,
  product_limit INTEGER NOT NULL DEFAULT 25,
  offline_sync_enabled BOOLEAN NOT NULL DEFAULT true,
  custom_banners_limit INTEGER NOT NULL DEFAULT 1,
  description_km TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.sms_plans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_plans FROM anon, authenticated;

-- 5. Profiles (Super Admins & Shop Owners)
CREATE TABLE IF NOT EXISTS public.sms_profiles (
  id TEXT PRIMARY KEY,
  telegram_user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'shop_owner')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sms_profiles_tg ON public.sms_profiles (telegram_user_id);
ALTER TABLE public.sms_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_profiles FROM anon, authenticated;

-- 6. Shops
CREATE TABLE IF NOT EXISTS public.sms_shops (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  shop_type_slug TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  name_km TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description_km TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  logo_text TEXT NOT NULL DEFAULT 'SM',
  logo_url TEXT,
  banner_url TEXT,
  default_language TEXT NOT NULL DEFAULT 'km',
  currency TEXT NOT NULL DEFAULT 'USD',
  exchange_rate INTEGER NOT NULL DEFAULT 4100,
  status TEXT NOT NULL DEFAULT 'active',
  disabled_reason TEXT,
  phone TEXT NOT NULL DEFAULT '',
  telegram_handle TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  payment_qr_account_name TEXT NOT NULL DEFAULT '',
  payment_qr_bank_name TEXT NOT NULL DEFAULT '',
  payment_qr_payload TEXT NOT NULL DEFAULT '',
  payment_qr_image_url TEXT,
  admin_order_link TEXT,
  auto_send_telegram_order_summary BOOLEAN NOT NULL DEFAULT true,
  cod_enabled BOOLEAN NOT NULL DEFAULT true,
  admin_link_enabled BOOLEAN NOT NULL DEFAULT true,
  qr_enabled BOOLEAN NOT NULL DEFAULT true,
  subscription_id TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sms_shops_owner ON public.sms_shops (owner_id);
ALTER TABLE public.sms_shops ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_shops FROM anon, authenticated;

-- 7. Categories
CREATE TABLE IF NOT EXISTS public.sms_categories (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  name_km TEXT NOT NULL,
  name_en TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sms_categories_shop ON public.sms_categories (shop_id);
ALTER TABLE public.sms_categories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_categories FROM anon, authenticated;

-- 8. Products
CREATE TABLE IF NOT EXISTS public.sms_products (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  category_id TEXT NOT NULL DEFAULT '',
  name_km TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description_km TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  sku TEXT NOT NULL DEFAULT '',
  main_image TEXT NOT NULL DEFAULT '',
  additional_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  regular_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  sale_price NUMERIC(12, 2),
  stock INTEGER NOT NULL DEFAULT 0,
  low_stock_threshold INTEGER NOT NULL DEFAULT 5,
  status TEXT NOT NULL DEFAULT 'active',
  featured BOOLEAN NOT NULL DEFAULT false,
  attributes JSONB NOT NULL DEFAULT '{}'::jsonb,
  variants JSONB NOT NULL DEFAULT '[]'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  is_offline_draft BOOLEAN DEFAULT false,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sms_products_shop ON public.sms_products (shop_id);
ALTER TABLE public.sms_products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_products FROM anon, authenticated;

-- 9. Stock Movements
CREATE TABLE IF NOT EXISTS public.sms_stock_movements (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL DEFAULT '',
  variant_id TEXT,
  variant_name TEXT,
  movement_type TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  reference TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sms_stock_movements_shop ON public.sms_stock_movements (shop_id, created_at DESC);
ALTER TABLE public.sms_stock_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_stock_movements FROM anon, authenticated;

-- 10. Customers
CREATE TABLE IF NOT EXISTS public.sms_customers (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  province TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  orders_count INTEGER NOT NULL DEFAULT 0,
  total_spent NUMERIC(12, 2) NOT NULL DEFAULT 0,
  last_order_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sms_customers_shop ON public.sms_customers (shop_id);
ALTER TABLE public.sms_customers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_customers FROM anon, authenticated;

-- 11. Shipping Methods
CREATE TABLE IF NOT EXISTS public.sms_shipping_methods (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  type TEXT NOT NULL,
  name_km TEXT NOT NULL,
  name_en TEXT NOT NULL,
  base_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS idx_sms_shipping_methods_shop ON public.sms_shipping_methods (shop_id);
ALTER TABLE public.sms_shipping_methods ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_shipping_methods FROM anon, authenticated;

-- 12. Delivery Zones
CREATE TABLE IF NOT EXISTS public.sms_delivery_zones (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  province TEXT NOT NULL,
  district TEXT NOT NULL,
  fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  estimated_time TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS idx_sms_delivery_zones_shop ON public.sms_delivery_zones (shop_id);
ALTER TABLE public.sms_delivery_zones ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_delivery_zones FROM anon, authenticated;

-- 13. Coupons
CREATE TABLE IF NOT EXISTS public.sms_coupons (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  code TEXT NOT NULL,
  discount_type TEXT NOT NULL,
  discount_value NUMERIC(12, 2) NOT NULL DEFAULT 0,
  min_order_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  max_uses INTEGER NOT NULL DEFAULT 100,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true
);
CREATE INDEX IF NOT EXISTS idx_sms_coupons_shop ON public.sms_coupons (shop_id);
ALTER TABLE public.sms_coupons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_coupons FROM anon, authenticated;

-- 14. Banners
CREATE TABLE IF NOT EXISTS public.sms_banners (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  title_km TEXT NOT NULL,
  title_en TEXT NOT NULL,
  subtitle_km TEXT NOT NULL DEFAULT '',
  subtitle_en TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  cta_label_km TEXT NOT NULL DEFAULT '',
  cta_label_en TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sms_banners_shop ON public.sms_banners (shop_id);
ALTER TABLE public.sms_banners ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_banners FROM anon, authenticated;

-- 15. Orders
CREATE TABLE IF NOT EXISTS public.sms_orders (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  order_number TEXT NOT NULL,
  tracking_token TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_telegram TEXT,
  delivery_address TEXT NOT NULL DEFAULT '',
  province TEXT NOT NULL DEFAULT '',
  district TEXT NOT NULL DEFAULT '',
  notes TEXT,
  shipping_method_id TEXT NOT NULL DEFAULT '',
  shipping_method_name TEXT NOT NULL DEFAULT '',
  coupon_code TEXT,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  shipping_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Pending',
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'Unpaid',
  receipt_image_data TEXT,
  receipt_uploaded_at TIMESTAMPTZ,
  telegram_dispatch_at TIMESTAMPTZ,
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  verification_note TEXT,
  idempotency_key TEXT NOT NULL DEFAULT '',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sms_orders_shop ON public.sms_orders (shop_id, created_at DESC);
ALTER TABLE public.sms_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_orders FROM anon, authenticated;

-- 16. Subscriptions
CREATE TABLE IF NOT EXISTS public.sms_subscriptions (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  status TEXT NOT NULL,
  is_trial BOOLEAN DEFAULT false,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sms_subscriptions_shop ON public.sms_subscriptions (shop_id);
ALTER TABLE public.sms_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_subscriptions FROM anon, authenticated;

-- 17. Platform Subscription Payments
CREATE TABLE IF NOT EXISTS public.sms_platform_payments (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  shop_name TEXT NOT NULL DEFAULT '',
  subscription_id TEXT NOT NULL DEFAULT '',
  plan_id TEXT,
  plan_name TEXT NOT NULL DEFAULT '',
  amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Pending Verification',
  receipt_preview TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  note TEXT,
  telegram_notified BOOLEAN DEFAULT false
);
CREATE INDEX IF NOT EXISTS idx_sms_platform_payments_shop ON public.sms_platform_payments (shop_id);
ALTER TABLE public.sms_platform_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_platform_payments FROM anon, authenticated;

-- 18. Notifications
CREATE TABLE IF NOT EXISTS public.sms_notifications (
  id TEXT PRIMARY KEY,
  shop_id TEXT,
  channel TEXT NOT NULL DEFAULT 'in_app',
  type TEXT NOT NULL,
  title_km TEXT NOT NULL,
  title_en TEXT NOT NULL,
  message_km TEXT NOT NULL,
  message_en TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT false,
  event_key TEXT NOT NULL DEFAULT '',
  order_id TEXT,
  action_url TEXT,
  action_payload TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sms_notifications_shop ON public.sms_notifications (shop_id, created_at DESC);
ALTER TABLE public.sms_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_notifications FROM anon, authenticated;

-- 19. Support Tickets
CREATE TABLE IF NOT EXISTS public.sms_support_tickets (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL,
  shop_name TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  reply TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sms_support_tickets_shop ON public.sms_support_tickets (shop_id);
ALTER TABLE public.sms_support_tickets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_support_tickets FROM anon, authenticated;
