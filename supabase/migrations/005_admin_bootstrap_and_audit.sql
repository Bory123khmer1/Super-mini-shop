-- ============================================================================
-- SUPER MINI SHOP — Migration 005: Super Admin Bootstrap & Immutable Audit Logs
-- ============================================================================

-- Server-only storage for claimed Super Admin bootstrap credential hash.
-- Never queryable from browser client (RLS enabled with zero public policies).
CREATE TABLE IF NOT EXISTS admin_bootstrap_credentials (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id = true),
  salt_hex TEXT NOT NULL,
  scrypt_hash_hex TEXT NOT NULL,
  claimed_by TEXT NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE admin_bootstrap_credentials ENABLE ROW LEVEL SECURITY;

-- Enhance admin_logs with severity & source tracking
ALTER TABLE admin_logs
  ADD COLUMN IF NOT EXISTS severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'server' CHECK (source IN ('server', 'client')),
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Enforce append-only immutability on admin_logs
CREATE OR REPLACE FUNCTION prevent_admin_log_mutation() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'admin_logs is immutable and append-only';
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_logs_no_update ON admin_logs;
CREATE TRIGGER trg_admin_logs_no_update
  BEFORE UPDATE OR DELETE ON admin_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_admin_log_mutation();
