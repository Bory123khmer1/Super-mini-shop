import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import type {AdminLog} from '../src/types/index.ts';
import type {DatabaseState} from './store.ts';

export const STATE_COLLECTION_KEYS = [
  'systemSettings',
  'adminBootstrap',
  'ownerCredentials',
  'shopTypes',
  'plans',
  'profiles',
  'shops',
  'categories',
  'products',
  'stockMovements',
  'customers',
  'shippingMethods',
  'deliveryZones',
  'coupons',
  'banners',
  'orders',
  'subscriptions',
  'platformPayments',
  'notifications',
  'tickets',
  'adminLogs',
] as const;

export type StateCollectionKey = (typeof STATE_COLLECTION_KEYS)[number];

const STATE_TABLE = 'sms_state_collections';
const AUDIT_TABLE = 'sms_admin_audit_logs';

let adminClient: SupabaseClient | null | undefined;

function resolveValidatedSupabaseUrl(): string | null {
  const raw = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') {
      return parsed.origin;
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.origin;
    }
    console.warn('Supabase URL must use https:// (or http://localhost for local CLI).');
    return null;
  } catch {
    console.warn('Invalid SUPABASE_URL / VITE_SUPABASE_URL format.');
    return null;
  }
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (adminClient !== undefined) {
    return adminClient;
  }

  const supabaseUrl = resolveValidatedSupabaseUrl();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!supabaseUrl || !serviceRoleKey) {
    adminClient = null;
    return null;
  }

  adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return adminClient;
}

function buildStateRows(state: DatabaseState, keys: readonly StateCollectionKey[]) {
  const now = new Date().toISOString();
  return keys.map((key) => ({
    collection_key: key,
    payload: state[key] ?? null,
    updated_at: now,
  }));
}

export async function hydrateFromSupabase(
  defaults: DatabaseState,
): Promise<{connected: boolean; state: DatabaseState | null}> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return {connected: false, state: null};
  }

  try {
    const {data, error} = await client
      .from(STATE_TABLE)
      .select('collection_key, payload');

    if (error) {
      const code = (error as {code?: string}).code || '';
      if (code === '42P01' || code === 'PGRST205') {
        console.warn(
          'Supabase credentials detected, but table sms_state_collections was not found. Run supabase/migrations/006_app_backend_store.sql in Supabase SQL Editor.',
        );
      } else {
        console.error('Supabase hydration failed; falling back to local store:', error.message);
      }
      return {connected: false, state: null};
    }

    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) {
      const seedRows = buildStateRows(defaults, STATE_COLLECTION_KEYS);
      const {error: seedError} = await client
        .from(STATE_TABLE)
        .upsert(seedRows, {onConflict: 'collection_key'});

      if (seedError) {
        console.error('Failed to seed initial collections into Supabase:', seedError.message);
        return {connected: false, state: null};
      }

      if (defaults.adminLogs.length > 0) {
        await seedAuditLogsToSupabase(client, defaults.adminLogs);
      }

      return {connected: true, state: defaults};
    }

    const byKey = new Map<string, unknown>();
    for (const row of rows) {
      if (typeof row.collection_key === 'string') {
        byKey.set(row.collection_key, row.payload);
      }
    }

    const merged: DatabaseState = {
      ...defaults,
      systemSettings:
        byKey.has('systemSettings') &&
        byKey.get('systemSettings') &&
        typeof byKey.get('systemSettings') === 'object'
          ? {
              ...defaults.systemSettings,
              ...(byKey.get('systemSettings') as DatabaseState['systemSettings']),
            }
          : defaults.systemSettings,
      adminBootstrap: byKey.has('adminBootstrap')
        ? (byKey.get('adminBootstrap') as DatabaseState['adminBootstrap'])
        : defaults.adminBootstrap,
      ownerCredentials:
        byKey.has('ownerCredentials') &&
        byKey.get('ownerCredentials') &&
        typeof byKey.get('ownerCredentials') === 'object'
          ? (byKey.get('ownerCredentials') as DatabaseState['ownerCredentials'])
          : defaults.ownerCredentials,
      shopTypes: Array.isArray(byKey.get('shopTypes'))
        ? (byKey.get('shopTypes') as DatabaseState['shopTypes'])
        : defaults.shopTypes,
      plans: Array.isArray(byKey.get('plans'))
        ? (byKey.get('plans') as DatabaseState['plans'])
        : defaults.plans,
      profiles: Array.isArray(byKey.get('profiles'))
        ? (byKey.get('profiles') as DatabaseState['profiles'])
        : defaults.profiles,
      shops: Array.isArray(byKey.get('shops'))
        ? (byKey.get('shops') as DatabaseState['shops'])
        : defaults.shops,
      categories: Array.isArray(byKey.get('categories'))
        ? (byKey.get('categories') as DatabaseState['categories'])
        : defaults.categories,
      products: Array.isArray(byKey.get('products'))
        ? (byKey.get('products') as DatabaseState['products'])
        : defaults.products,
      stockMovements: Array.isArray(byKey.get('stockMovements'))
        ? (byKey.get('stockMovements') as DatabaseState['stockMovements'])
        : defaults.stockMovements,
      customers: Array.isArray(byKey.get('customers'))
        ? (byKey.get('customers') as DatabaseState['customers'])
        : defaults.customers,
      shippingMethods: Array.isArray(byKey.get('shippingMethods'))
        ? (byKey.get('shippingMethods') as DatabaseState['shippingMethods'])
        : defaults.shippingMethods,
      deliveryZones: Array.isArray(byKey.get('deliveryZones'))
        ? (byKey.get('deliveryZones') as DatabaseState['deliveryZones'])
        : defaults.deliveryZones,
      coupons: Array.isArray(byKey.get('coupons'))
        ? (byKey.get('coupons') as DatabaseState['coupons'])
        : defaults.coupons,
      banners: Array.isArray(byKey.get('banners'))
        ? (byKey.get('banners') as DatabaseState['banners'])
        : defaults.banners,
      orders: Array.isArray(byKey.get('orders'))
        ? (byKey.get('orders') as DatabaseState['orders'])
        : defaults.orders,
      subscriptions: Array.isArray(byKey.get('subscriptions'))
        ? (byKey.get('subscriptions') as DatabaseState['subscriptions'])
        : defaults.subscriptions,
      platformPayments: Array.isArray(byKey.get('platformPayments'))
        ? (byKey.get('platformPayments') as DatabaseState['platformPayments'])
        : defaults.platformPayments,
      notifications: Array.isArray(byKey.get('notifications'))
        ? (byKey.get('notifications') as DatabaseState['notifications'])
        : defaults.notifications,
      tickets: Array.isArray(byKey.get('tickets'))
        ? (byKey.get('tickets') as DatabaseState['tickets'])
        : defaults.tickets,
      adminLogs: Array.isArray(byKey.get('adminLogs'))
        ? (byKey.get('adminLogs') as DatabaseState['adminLogs'])
        : defaults.adminLogs,
    };

    const missingKeys = STATE_COLLECTION_KEYS.filter((k) => !byKey.has(k));
    if (missingKeys.length > 0) {
      await client
        .from(STATE_TABLE)
        .upsert(buildStateRows(merged, missingKeys), {onConflict: 'collection_key'});
    }

    return {connected: true, state: merged};
  } catch (err) {
    console.error(
      'Unexpected error hydrating from Supabase; falling back to local store:',
      err instanceof Error ? err.message : 'Unknown error',
    );
    return {connected: false, state: null};
  }
}

export async function persistStateToSupabase(
  state: DatabaseState,
  keys: readonly StateCollectionKey[] = STATE_COLLECTION_KEYS,
): Promise<boolean> {
  const client = getSupabaseAdminClient();
  if (!client) return false;

  const rows = buildStateRows(state, keys);
  const {error} = await client
    .from(STATE_TABLE)
    .upsert(rows, {onConflict: 'collection_key'});

  if (error) {
    console.error('Supabase persist failed:', error.message);
    return false;
  }
  return true;
}

async function seedAuditLogsToSupabase(client: SupabaseClient, logs: AdminLog[]): Promise<void> {
  const rows = logs.map((entry) => ({
    id: entry.id,
    actor_name: entry.actorName,
    action: entry.action,
    target_type: entry.targetType,
    target_id: entry.targetId,
    details: entry.details || '',
    severity: entry.severity || 'info',
    source: entry.source || 'server',
    created_at: entry.createdAt,
  }));

  const {error} = await client
    .from(AUDIT_TABLE)
    .upsert(rows, {onConflict: 'id', ignoreDuplicates: true});

  if (error) {
    console.warn('Could not mirror initial audit logs to sms_admin_audit_logs:', error.message);
  }
}

export async function appendAuditLogToSupabase(entry: AdminLog): Promise<void> {
  const client = getSupabaseAdminClient();
  if (!client) return;

  const {error} = await client.from(AUDIT_TABLE).upsert(
    {
      id: entry.id,
      actor_name: entry.actorName,
      action: entry.action,
      target_type: entry.targetType,
      target_id: entry.targetId,
      details: entry.details || '',
      severity: entry.severity || 'info',
      source: entry.source || 'server',
      created_at: entry.createdAt,
    },
    {onConflict: 'id', ignoreDuplicates: true},
  );

  if (error) {
    console.warn('Could not append immutable audit log to Supabase:', error.message);
  }
}
