-- ============================================================================
-- SUPER MINI SHOP — Migration 008: Instant Owner Telegram Order Notifications
-- Run this SQL in Supabase Dashboard -> SQL Editor (after 006 & 007).
--
-- Provides:
-- 1. public.sms_telegram_delivery_logs for atomic deduplication across both
--    the Node/Vercel backend and Supabase Database Webhooks / Edge Functions.
-- 2. Helpful index on public.sms_orders(shop_id, created_at DESC).
--
-- Optional Supabase Database Webhook Setup (Dashboard -> Database -> Webhooks):
--   Table: public.sms_orders
--   Event: INSERT
--   Type:  Supabase Edge Function -> telegram-notify
--   HTTP Header: x-webhook-secret = <your TELEGRAM_WEBHOOK_SECRET>
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.sms_telegram_delivery_logs (
  event_key TEXT PRIMARY KEY,
  shop_id TEXT,
  order_id TEXT,
  telegram_user_id TEXT,
  event_type TEXT NOT NULL DEFAULT 'new_order',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'skipped')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_sms_tg_logs_shop_created
  ON public.sms_telegram_delivery_logs (shop_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sms_tg_logs_order
  ON public.sms_telegram_delivery_logs (order_id);

ALTER TABLE public.sms_telegram_delivery_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.sms_telegram_delivery_logs FROM anon, authenticated;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'sms_orders'
  ) THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_sms_orders_shop_created_desc ON public.sms_orders (shop_id, created_at DESC)';
  END IF;
END $$;
