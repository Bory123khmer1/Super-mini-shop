-- SUPER MINI SHOP Migration 004: Admin Order Link & Extended Payment Methods
-- Supports Direct Purchase ('cod'), Send Order Link to Admin ('admin_link'), and QR ('qr') with Admin QR image.

ALTER TABLE shops
  ADD COLUMN IF NOT EXISTS admin_order_link TEXT,
  ADD COLUMN IF NOT EXISTS admin_link_enabled BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE orders
  DROP CONSTRAINT IF EXISTS orders_payment_method_check;

ALTER TABLE orders
  ADD CONSTRAINT orders_payment_method_check
  CHECK (payment_method IN ('cod', 'admin_link', 'qr'));
