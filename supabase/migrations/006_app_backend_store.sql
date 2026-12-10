-- ============================================================================
-- SUPER MINI SHOP — Migration 006: Express Backend Supabase Persistence Store
-- Run this SQL once in your Supabase Dashboard -> SQL Editor.
-- ============================================================================

-- 1. Server-only tenant & platform state collections table.
-- RLS is enabled with ZERO public/anon policies so ONLY the backend Express
-- server using SUPABASE_SERVICE_ROLE_KEY can read or write application state.
CREATE TABLE IF NOT EXISTS public.sms_state_collections (
  collection_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.sms_state_collections ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.sms_state_collections FROM anon, authenticated;

-- 2. Append-only immutable Super Admin audit trail in PostgreSQL.
-- RLS is enabled with ZERO public/anon policies and a database trigger blocks
-- any UPDATE or DELETE to guarantee tamper-evident audit history.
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

CREATE INDEX IF NOT EXISTS idx_sms_admin_audit_logs_created_at
  ON public.sms_admin_audit_logs (created_at DESC);

ALTER TABLE public.sms_admin_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.sms_admin_audit_logs FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.prevent_sms_admin_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'sms_admin_audit_logs is append-only and immutable';
END;
$$;

DROP TRIGGER IF EXISTS trg_sms_admin_audit_logs_immutable ON public.sms_admin_audit_logs;
CREATE TRIGGER trg_sms_admin_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.sms_admin_audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_sms_admin_audit_mutation();
