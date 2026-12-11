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

const RELATIONAL_TABLE_MAP: Record<Exclude<StateCollectionKey, 'adminLogs'>, string> = {
  systemSettings: 'sms_system_settings',
  adminBootstrap: 'sms_auth_credentials',
  ownerCredentials: 'sms_auth_credentials',
  shopTypes: 'sms_shop_types',
  plans: 'sms_plans',
  profiles: 'sms_profiles',
  shops: 'sms_shops',
  categories: 'sms_categories',
  products: 'sms_products',
  stockMovements: 'sms_stock_movements',
  customers: 'sms_customers',
  shippingMethods: 'sms_shipping_methods',
  deliveryZones: 'sms_delivery_zones',
  coupons: 'sms_coupons',
  banners: 'sms_banners',
  orders: 'sms_orders',
  subscriptions: 'sms_subscriptions',
  platformPayments: 'sms_platform_payments',
  notifications: 'sms_notifications',
  tickets: 'sms_support_tickets',
};

let adminClient: SupabaseClient | null | undefined;
let relationalTablesActive = false;
let warnedMissing007 = false;

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = String((error as {code?: unknown}).code || '');
  return code === '42P01' || code === 'PGRST205';
}

function cleanEnvVal(raw: string | undefined): string {
  let val = (raw || '').replace(/[\r\n]+/g, '').trim();
  if (
    val.length >= 2 &&
    ((val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'")))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (/^Bearer\s+/i.test(val)) {
    val = val.replace(/^Bearer\s+/i, '').trim();
  }
  return val;
}

function detectInvalidServiceKeyReason(key: string): string | null {
  if (!key) return 'SUPABASE_SERVICE_ROLE_KEY is missing.';
  if (/^(your_|placeholder|example|replace_)/i.test(key)) {
    return 'SUPABASE_SERVICE_ROLE_KEY is still set to a placeholder value.';
  }
  if (key.startsWith('sb_publishable_')) {
    return 'SUPABASE_SERVICE_ROLE_KEY is using a publishable key instead of a service_role / sb_secret_ key.';
  }
  const parts = key.split('.');
  if (parts.length === 3 && key.startsWith('eyJ')) {
    try {
      const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
      const parsed = JSON.parse(payloadJson) as {role?: string};
      if (parsed.role === 'anon') {
        return 'SUPABASE_SERVICE_ROLE_KEY is currently an "anon" JWT key. Replace it with your Supabase "service_role" (or "sb_secret_...") key.';
      }
    } catch {
      // Ignore malformed JWT inspection; Supabase client will validate directly
    }
  }
  return null;
}

function formatSupabaseConnectionError(error: {message?: string; details?: string}): string {
  const msg = String(error?.message || 'Supabase connection failed.');
  if (/invalid api key/i.test(msg)) {
    return 'Supabase rejected SUPABASE_SERVICE_ROLE_KEY ("Invalid API key"). Verify SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY belong to the same project, use the secret/service_role key (not anon), and have no quotes or line breaks.';
  }
  if (/fetch failed/i.test(msg)) {
    const details = typeof error?.details === 'string' && error.details ? ` (${error.details.slice(0, 140)})` : '';
    return `Unable to reach Supabase over HTTPS${details}. Verify SUPABASE_URL, network/DNS connectivity, and SSL certificates.`;
  }
  return msg;
}

function resolveValidatedSupabaseUrl(): string | null {
  const raw = cleanEnvVal(process.env.SUPABASE_URL) || cleanEnvVal(process.env.VITE_SUPABASE_URL);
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

export function isSupabaseConfigured(): boolean {
  const key = cleanEnvVal(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return Boolean(resolveValidatedSupabaseUrl() && key && !detectInvalidServiceKeyReason(key));
}

export function getSupabaseKeyMisconfiguration(): string | null {
  const url = resolveValidatedSupabaseUrl();
  if (!url) {
    return 'SUPABASE_URL is missing or invalid (must be https://<project-ref>.supabase.co).';
  }
  const key = cleanEnvVal(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return detectInvalidServiceKeyReason(key);
}

export function isRelationalTablesActive(): boolean {
  return relationalTablesActive;
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (adminClient) {
    return adminClient;
  }

  const supabaseUrl = resolveValidatedSupabaseUrl();
  const serviceRoleKey = cleanEnvVal(process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (!supabaseUrl || !serviceRoleKey || detectInvalidServiceKeyReason(serviceRoleKey)) {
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

const NULL_PAYLOAD_MARKER = '__sms_state_collection_null_v1__';

function encodeStatePayload(value: unknown): unknown {
  if (value === null || value === undefined) {
    return {[NULL_PAYLOAD_MARKER]: true};
  }

  return value;
}

function decodeStatePayload(value: unknown): unknown {
  if (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    (value as Record<string, unknown>)[NULL_PAYLOAD_MARKER] === true
  ) {
    return null;
  }

  return value;
}

function buildStateRows(state: DatabaseState, keys: readonly StateCollectionKey[]) {
  const now = new Date().toISOString();

  return keys.map((key) => ({
    collection_key: key,
    payload: encodeStatePayload(state[key]),
    updated_at: now,
  }));
}

async function upsertRowsChunked(
  client: SupabaseClient,
  table: string,
  rows: Record<string, unknown>[],
  onConflict = 'id',
): Promise<{ok: boolean; missingTable?: boolean; error?: string}> {
  const chunkSize = 100;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const {error} = await client.from(table).upsert(chunk, {onConflict});
    if (error) {
      if (isMissingTableError(error)) {
        return {ok: false, missingTable: true, error: error.message};
      }
      return {ok: false, error: error.message};
    }
  }
  return {ok: true};
}

async function reconcileTableRows(
  client: SupabaseClient,
  table: string,
  rows: Record<string, unknown>[],
  options: {deleteStale?: boolean; stalePrefix?: string} = {},
): Promise<{ok: boolean; missingTable?: boolean; error?: string}> {
  if (rows.length > 0) {
    const up = await upsertRowsChunked(client, table, rows);
    if (!up.ok) return up;
  }

  if (options.deleteStale !== false) {
    const {data: existing, error: selErr} = await client.from(table).select('id');
    if (selErr) {
      if (isMissingTableError(selErr)) {
        return {ok: false, missingTable: true, error: selErr.message};
      }
      return {ok: false, error: selErr.message};
    }
    const keepIds = new Set(rows.map((r) => String(r.id)));
    const staleIds = (existing || [])
      .map((r) => String((r as {id?: unknown}).id || ''))
      .filter((id) => {
        if (!id || keepIds.has(id)) return false;
        if (options.stalePrefix && !id.startsWith(options.stalePrefix)) return false;
        return true;
      });
    if (staleIds.length > 0) {
      for (let i = 0; i < staleIds.length; i += 100) {
        const slice = staleIds.slice(i, i + 100);
        const {error: delErr} = await client.from(table).delete().in('id', slice);
        if (delErr) {
          return {ok: false, error: delErr.message};
        }
      }
    }
  }

  return {ok: true};
}

function buildRelationalRowsForKey(
  state: DatabaseState,
  key: StateCollectionKey,
): {table: string; rows: Record<string, unknown>[]; deleteStale: boolean; stalePrefix?: string} | null {
  const now = new Date().toISOString();

  switch (key) {
    case 'systemSettings':
      return {
        table: RELATIONAL_TABLE_MAP.systemSettings,
        deleteStale: false,
        rows: [
          {
            id: 'global',
            bot_username: state.systemSettings.botUsername || '@SuperMiniShopBot',
            default_exchange_rate: state.systemSettings.defaultExchangeRate || 4100,
            rate_limit_per_min: state.systemSettings.rateLimitPerMin || 20,
            free_trial_days: state.systemSettings.freeTrialDays || 14,
            platform_qr_bank_name: state.systemSettings.platformQrBankName || null,
            platform_qr_account_name: state.systemSettings.platformQrAccountName || null,
            platform_qr_account_number: state.systemSettings.platformQrAccountNumber || null,
            platform_qr_image_url: state.systemSettings.platformQrImageUrl || null,
            super_admin_telegram_chat_id: state.systemSettings.superAdminTelegramChatId || null,
            super_admin_telegram_handle: state.systemSettings.superAdminTelegramHandle || null,
            raw_payload: state.systemSettings,
            updated_at: now,
          },
        ],
      };

    case 'adminBootstrap': {
      const rows: Record<string, unknown>[] = [];
      if (state.adminBootstrap) {
        rows.push({
          id: 'admin_bootstrap:global',
          kind: 'admin_bootstrap',
          salt_hex: state.adminBootstrap.saltHex,
          hash_hex: state.adminBootstrap.hashHex,
          claimed_by: state.adminBootstrap.claimedBy,
          claimed_at: state.adminBootstrap.claimedAt,
          updated_at: state.adminBootstrap.updatedAt || now,
        });
      }
      return {
        table: RELATIONAL_TABLE_MAP.adminBootstrap,
        deleteStale: true,
        stalePrefix: 'admin_bootstrap:',
        rows,
      };
    }

    case 'ownerCredentials': {
      const rows = Object.entries(state.ownerCredentials || {}).map(([profileId, cred]) => ({
        id: `owner:${profileId}`,
        kind: 'owner_password',
        salt_hex: cred.saltHex,
        hash_hex: cred.hashHex,
        claimed_by: profileId,
        claimed_at: cred.updatedAt || now,
        updated_at: cred.updatedAt || now,
      }));
      return {
        table: RELATIONAL_TABLE_MAP.ownerCredentials,
        deleteStale: true,
        stalePrefix: 'owner:',
        rows,
      };
    }

    case 'shopTypes':
      return {
        table: RELATIONAL_TABLE_MAP.shopTypes,
        deleteStale: true,
        rows: state.shopTypes.map((st) => ({
          id: st.id,
          slug: st.slug,
          name_km: st.name.km,
          name_en: st.name.en,
          description_km: st.description.km || '',
          description_en: st.description.en || '',
          attribute_schema: st.attributeSchema || [],
          regulatory_note: st.regulatoryNote || null,
          active: st.active !== false,
          updated_at: now,
        })),
      };

    case 'plans':
      return {
        table: RELATIONAL_TABLE_MAP.plans,
        deleteStale: true,
        rows: state.plans.map((pl) => ({
          id: pl.id,
          code: pl.code,
          name_km: pl.name.km,
          name_en: pl.name.en,
          price_monthly: pl.priceMonthly,
          product_limit: pl.productLimit,
          offline_sync_enabled: pl.offlineSyncEnabled,
          custom_banners_limit: pl.customBannersLimit,
          description_km: pl.description.km || '',
          description_en: pl.description.en || '',
          active: pl.active !== false,
          updated_at: now,
        })),
      };

    case 'profiles':
      return {
        table: RELATIONAL_TABLE_MAP.profiles,
        deleteStale: true,
        rows: state.profiles.map((p) => ({
          id: p.id,
          telegram_user_id: p.telegramUserId,
          username: p.username,
          first_name: p.firstName,
          last_name: p.lastName || null,
          phone: p.phone || null,
          role: p.role,
          created_at: p.createdAt || now,
          updated_at: now,
        })),
      };

    case 'shops':
      return {
        table: RELATIONAL_TABLE_MAP.shops,
        deleteStale: true,
        rows: state.shops.map((s) => ({
          id: s.id,
          owner_id: s.ownerId,
          shop_type_slug: s.shopTypeSlug,
          slug: s.slug,
          name_km: s.name.km,
          name_en: s.name.en,
          description_km: s.description.km || '',
          description_en: s.description.en || '',
          logo_text: s.logoText || 'SM',
          logo_url: s.logoUrl || null,
          banner_url: s.bannerUrl || null,
          default_language: s.defaultLanguage || 'km',
          currency: s.currency || 'USD',
          exchange_rate: s.exchangeRate || 4100,
          status: s.status || 'active',
          disabled_reason: s.disabledReason || null,
          phone: s.phone || '',
          telegram_handle: s.telegramHandle || '',
          address: s.address || '',
          payment_qr_account_name: s.paymentQrAccountName || '',
          payment_qr_bank_name: s.paymentQrBankName || '',
          payment_qr_payload: s.paymentQrPayload || '',
          payment_qr_image_url: s.paymentQrImageUrl || null,
          admin_order_link: s.adminOrderLink || null,
          auto_send_telegram_order_summary: s.autoSendTelegramOrderSummary !== false,
          cod_enabled: s.codEnabled !== false,
          admin_link_enabled: s.adminLinkEnabled !== false,
          qr_enabled: s.qrEnabled !== false,
          subscription_id: s.subscriptionId || '',
          created_at: s.createdAt || now,
          updated_at: now,
        })),
      };

    case 'categories':
      return {
        table: RELATIONAL_TABLE_MAP.categories,
        deleteStale: true,
        rows: state.categories.map((c) => ({
          id: c.id,
          shop_id: c.shopId,
          name_km: c.name.km,
          name_en: c.name.en,
          sort_order: c.sortOrder || 0,
          active: c.active !== false,
          updated_at: now,
        })),
      };

    case 'products':
      return {
        table: RELATIONAL_TABLE_MAP.products,
        deleteStale: true,
        rows: state.products.map((p) => ({
          id: p.id,
          shop_id: p.shopId,
          category_id: p.categoryId || '',
          name_km: p.name.km,
          name_en: p.name.en,
          description_km: p.description.km || '',
          description_en: p.description.en || '',
          sku: p.sku || '',
          main_image: p.mainImage || '',
          additional_images: p.additionalImages || [],
          regular_price: p.regularPrice,
          sale_price: p.salePrice ?? null,
          stock: p.stock || 0,
          low_stock_threshold: p.lowStockThreshold ?? 5,
          status: p.status || 'active',
          featured: Boolean(p.featured),
          attributes: p.attributes || {},
          variants: p.variants || [],
          version: p.version || 1,
          is_offline_draft: Boolean(p.isOfflineDraft),
          deleted_at: p.deletedAt || null,
          created_at: p.createdAt || now,
          updated_at: p.updatedAt || now,
        })),
      };

    case 'stockMovements':
      return {
        table: RELATIONAL_TABLE_MAP.stockMovements,
        deleteStale: true,
        rows: state.stockMovements.map((m) => ({
          id: m.id,
          shop_id: m.shopId,
          product_id: m.productId,
          product_name: m.productName || '',
          variant_id: m.variantId || null,
          variant_name: m.variantName || null,
          movement_type: m.movementType,
          quantity: m.quantity,
          reference: m.reference || '',
          created_by: m.createdBy || '',
          created_at: m.createdAt || now,
        })),
      };

    case 'customers':
      return {
        table: RELATIONAL_TABLE_MAP.customers,
        deleteStale: true,
        rows: state.customers.map((c) => ({
          id: c.id,
          shop_id: c.shopId,
          name: c.name,
          phone: c.phone,
          province: c.province || '',
          district: c.district || '',
          address: c.address || '',
          orders_count: c.ordersCount || 0,
          total_spent: c.totalSpent || 0,
          last_order_at: c.lastOrderAt || now,
        })),
      };

    case 'shippingMethods':
      return {
        table: RELATIONAL_TABLE_MAP.shippingMethods,
        deleteStale: true,
        rows: state.shippingMethods.map((m) => ({
          id: m.id,
          shop_id: m.shopId,
          type: m.type,
          name_km: m.name.km,
          name_en: m.name.en,
          base_fee: m.baseFee || 0,
          notes: m.notes || '',
          active: m.active !== false,
        })),
      };

    case 'deliveryZones':
      return {
        table: RELATIONAL_TABLE_MAP.deliveryZones,
        deleteStale: true,
        rows: state.deliveryZones.map((z) => ({
          id: z.id,
          shop_id: z.shopId,
          province: z.province,
          district: z.district,
          fee: z.fee || 0,
          estimated_time: z.estimatedTime || '',
          active: z.active !== false,
        })),
      };

    case 'coupons':
      return {
        table: RELATIONAL_TABLE_MAP.coupons,
        deleteStale: true,
        rows: state.coupons.map((c) => ({
          id: c.id,
          shop_id: c.shopId,
          code: c.code,
          discount_type: c.discountType,
          discount_value: c.discountValue,
          min_order_amount: c.minOrderAmount || 0,
          max_uses: c.maxUses || 100,
          used_count: c.usedCount || 0,
          expires_at: c.expiresAt || now,
          active: c.active !== false,
        })),
      };

    case 'banners':
      return {
        table: RELATIONAL_TABLE_MAP.banners,
        deleteStale: true,
        rows: state.banners.map((b) => ({
          id: b.id,
          shop_id: b.shopId,
          title_km: b.title.km,
          title_en: b.title.en,
          subtitle_km: b.subtitle.km || '',
          subtitle_en: b.subtitle.en || '',
          image_url: b.imageUrl || '',
          cta_label_km: b.ctaLabel.km || '',
          cta_label_en: b.ctaLabel.en || '',
          active: b.active !== false,
          sort_order: b.sortOrder || 0,
        })),
      };

    case 'orders':
      return {
        table: RELATIONAL_TABLE_MAP.orders,
        deleteStale: true,
        rows: state.orders.map((o) => ({
          id: o.id,
          shop_id: o.shopId,
          order_number: o.orderNumber,
          tracking_token: o.trackingToken,
          customer_name: o.customerName,
          customer_phone: o.customerPhone,
          customer_telegram: o.customerTelegram || null,
          delivery_address: o.deliveryAddress || '',
          province: o.province || '',
          district: o.district || '',
          notes: o.notes || null,
          shipping_method_id: o.shippingMethodId || '',
          shipping_method_name: o.shippingMethodName || '',
          coupon_code: o.couponCode || null,
          subtotal: o.subtotal,
          shipping_fee: o.shippingFee || 0,
          discount_amount: o.discountAmount || 0,
          total: o.total,
          status: o.status,
          payment_method: o.paymentMethod,
          payment_status: o.paymentStatus,
          receipt_image_data: o.receiptImageData || null,
          receipt_uploaded_at: o.receiptUploadedAt || null,
          telegram_dispatch_at: o.telegramDispatchAt || null,
          verified_by: o.verifiedBy || null,
          verified_at: o.verifiedAt || null,
          verification_note: o.verificationNote || null,
          idempotency_key: o.idempotencyKey || '',
          items: o.items || [],
          history: o.history || [],
          created_at: o.createdAt || now,
          updated_at: o.updatedAt || now,
        })),
      };

    case 'subscriptions':
      return {
        table: RELATIONAL_TABLE_MAP.subscriptions,
        deleteStale: true,
        rows: state.subscriptions.map((sub) => ({
          id: sub.id,
          shop_id: sub.shopId,
          plan_id: sub.planId,
          status: sub.status,
          is_trial: Boolean(sub.isTrial),
          starts_at: sub.startsAt || now,
          ends_at: sub.endsAt || now,
        })),
      };

    case 'platformPayments':
      return {
        table: RELATIONAL_TABLE_MAP.platformPayments,
        deleteStale: true,
        rows: state.platformPayments.map((pp) => ({
          id: pp.id,
          shop_id: pp.shopId,
          shop_name: pp.shopName || '',
          subscription_id: pp.subscriptionId || '',
          plan_id: pp.planId || null,
          plan_name: pp.planName || '',
          amount: pp.amount,
          status: pp.status,
          receipt_preview: pp.receiptPreview || null,
          submitted_at: pp.submittedAt || now,
          reviewed_by: pp.reviewedBy || null,
          reviewed_at: pp.reviewedAt || null,
          note: pp.note || null,
          telegram_notified: Boolean(pp.telegramNotified),
        })),
      };

    case 'notifications':
      return {
        table: RELATIONAL_TABLE_MAP.notifications,
        deleteStale: true,
        rows: state.notifications.map((n) => ({
          id: n.id,
          shop_id: n.shopId || null,
          channel: n.channel || 'in_app',
          type: n.type,
          title_km: n.title.km,
          title_en: n.title.en,
          message_km: n.message.km,
          message_en: n.message.en,
          read: Boolean(n.read),
          event_key: n.eventKey || '',
          order_id: n.orderId || null,
          action_url: n.actionUrl || null,
          action_payload: n.actionPayload || null,
          created_at: n.createdAt || now,
        })),
      };

    case 'tickets':
      return {
        table: RELATIONAL_TABLE_MAP.tickets,
        deleteStale: true,
        rows: state.tickets.map((t) => ({
          id: t.id,
          shop_id: t.shopId,
          shop_name: t.shopName || '',
          subject: t.subject,
          message: t.message,
          status: t.status || 'open',
          reply: t.reply || null,
          created_at: t.createdAt || now,
        })),
      };

    case 'adminLogs':
      return null;
  }
}

export async function syncRelationalTablesToSupabase(
  state: DatabaseState,
  keys: readonly StateCollectionKey[] = STATE_COLLECTION_KEYS,
): Promise<{ok: boolean; tablesSynced: number; missing007: boolean; error?: string}> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return {ok: false, tablesSynced: 0, missing007: false, error: 'Supabase credentials are not configured.'};
  }

  let tablesSynced = 0;

  for (const key of keys) {
    if (key === 'adminLogs') {
      if (state.adminLogs.length > 0) {
        const auditRes = await seedAuditLogsToSupabase(client, state.adminLogs);
        if (auditRes.ok) tablesSynced++;
      }
      continue;
    }

    const mapped = buildRelationalRowsForKey(state, key);
    if (!mapped) continue;

    const res = await reconcileTableRows(client, mapped.table, mapped.rows, {
      deleteStale: mapped.deleteStale,
      stalePrefix: mapped.stalePrefix,
    });

    if (!res.ok) {
      if (res.missingTable) {
        relationalTablesActive = false;
        if (!warnedMissing007) {
          warnedMissing007 = true;
          console.warn(
            `Supabase relational table "${mapped.table}" was not found. Run supabase/migrations/007_relational_sync_tables.sql in Supabase SQL Editor to store every entity in dedicated tables.`,
          );
        }
        return {ok: false, tablesSynced, missing007: true, error: res.error};
      }
      console.warn(`Supabase relational sync warning (${mapped.table}):`, res.error);
      return {ok: false, tablesSynced, missing007: false, error: res.error};
    }

    tablesSynced++;
  }

  relationalTablesActive = true;
  return {ok: true, tablesSynced, missing007: false};
}

export async function hydrateFromSupabase(
  defaults: DatabaseState,
): Promise<{connected: boolean; state: DatabaseState | null; error?: string; missing006?: boolean}> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return {
      connected: false,
      state: null,
      error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured on the server.',
    };
  }

  try {
    const {data, error} = await client
      .from(STATE_TABLE)
      .select('collection_key, payload');

    if (error) {
      const missing006 = isMissingTableError(error);
      const msg = missing006
        ? 'Table sms_state_collections is missing. Run supabase/migrations/006_app_backend_store.sql and 007_relational_sync_tables.sql in Supabase SQL Editor.'
        : formatSupabaseConnectionError(error);
      if (missing006) {
        console.warn(
          'Supabase credentials detected, but table sms_state_collections was not found (local storage is disabled). Run supabase/migrations/006_app_backend_store.sql and 007_relational_sync_tables.sql in Supabase SQL Editor.',
        );
      } else {
        console.error('Supabase hydration failed (local storage is disabled):', msg);
      }
      return {connected: false, state: null, error: msg, missing006};
    }

    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) {
      const seedRows = buildStateRows(defaults, STATE_COLLECTION_KEYS);
      const {error: seedError} = await client
        .from(STATE_TABLE)
        .upsert(seedRows, {onConflict: 'collection_key'});

      if (seedError) {
        console.error('Failed to seed initial collections into Supabase:', seedError.message);
        return {connected: false, state: null, error: seedError.message};
      }

      if (defaults.adminLogs.length > 0) {
        await seedAuditLogsToSupabase(client, defaults.adminLogs);
      }
      await syncRelationalTablesToSupabase(defaults, STATE_COLLECTION_KEYS);

      return {connected: true, state: defaults};
    }

    const byKey = new Map<string, unknown>();
    for (const row of rows) {
      if (typeof row.collection_key === 'string') {
       byKey.set(row.collection_key, decodeStatePayload(row.payload));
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

    // Ensure relational tables (Migration 007) are probed/synced on first boot
    if (!relationalTablesActive) {
      await syncRelationalTablesToSupabase(merged, STATE_COLLECTION_KEYS);
    }

    return {connected: true, state: merged};
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Unknown error';
    const msg = /fetch failed/i.test(rawMsg)
      ? formatSupabaseConnectionError({message: rawMsg})
      : rawMsg;
    console.error('Unexpected error hydrating from Supabase (local storage is disabled):', msg);
    return {connected: false, state: null, error: msg};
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

  await syncRelationalTablesToSupabase(state, keys);
  return true;
}

export async function forceFullSyncToSupabase(state: DatabaseState): Promise<{
  ok: boolean;
  collectionsSynced: number;
  relationalTablesSynced: number;
  missing006?: boolean;
  missing007?: boolean;
  error?: string;
}> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return {
      ok: false,
      collectionsSynced: 0,
      relationalTablesSynced: 0,
      error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured on the server.',
    };
  }

  const rows = buildStateRows(state, STATE_COLLECTION_KEYS);
  const {error} = await client
    .from(STATE_TABLE)
    .upsert(rows, {onConflict: 'collection_key'});

  if (error) {
    return {
      ok: false,
      collectionsSynced: 0,
      relationalTablesSynced: 0,
      missing006: isMissingTableError(error),
      error: isMissingTableError(error)
        ? 'Table sms_state_collections is missing. Run supabase/migrations/006_app_backend_store.sql and 007_relational_sync_tables.sql in Supabase SQL Editor.'
        : formatSupabaseConnectionError(error),
    };
  }

  const relRes = await syncRelationalTablesToSupabase(state, STATE_COLLECTION_KEYS);
  return {
    ok: true,
    collectionsSynced: rows.length,
    relationalTablesSynced: relRes.tablesSynced,
    missing007: relRes.missing007,
    error: relRes.missing007
      ? 'Collections saved to sms_state_collections, but 007 relational tables are not created yet.'
      : relRes.error,
  };
}

export function getStateRecordCounts(state: DatabaseState) {
  return {
    profiles: state.profiles.length,
    shops: state.shops.length,
    shopTypes: state.shopTypes.length,
    plans: state.plans.length,
    categories: state.categories.length,
    products: state.products.length,
    stockMovements: state.stockMovements.length,
    customers: state.customers.length,
    shippingMethods: state.shippingMethods.length,
    deliveryZones: state.deliveryZones.length,
    coupons: state.coupons.length,
    banners: state.banners.length,
    orders: state.orders.length,
    subscriptions: state.subscriptions.length,
    platformPayments: state.platformPayments.length,
    notifications: state.notifications.length,
    tickets: state.tickets.length,
    adminLogs: state.adminLogs.length,
  };
}

async function seedAuditLogsToSupabase(
  client: SupabaseClient,
  logs: AdminLog[],
): Promise<{ok: boolean}> {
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

  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    const {error} = await client
      .from(AUDIT_TABLE)
      .upsert(chunk, {onConflict: 'id', ignoreDuplicates: true});

    if (error) {
      if (!isMissingTableError(error)) {
        console.warn('Could not mirror audit logs to sms_admin_audit_logs:', error.message);
      }
      return {ok: false};
    }
  }
  return {ok: true};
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

  if (error && !isMissingTableError(error)) {
    console.warn('Could not append immutable audit log to Supabase:', error.message);
  }
}

const TELEGRAM_DELIVERY_TABLE = 'sms_telegram_delivery_logs';

export async function claimTelegramDelivery(params: {
  eventKey: string;
  shopId: string;
  orderId?: string;
  telegramUserId: string;
  eventType?: string;
}): Promise<{claimed: boolean; tableAvailable: boolean}> {
  const client = getSupabaseAdminClient();
  if (!client) {
    return {claimed: true, tableAvailable: false};
  }

  const {error} = await client.from(TELEGRAM_DELIVERY_TABLE).insert({
    event_key: params.eventKey,
    shop_id: params.shopId,
    order_id: params.orderId || null,
    telegram_user_id: params.telegramUserId,
    event_type: params.eventType || 'new_order',
    status: 'queued',
  });

  if (!error) {
    return {claimed: true, tableAvailable: true};
  }

  if (isMissingTableError(error)) {
    return {claimed: true, tableAvailable: false};
  }

  const code = String((error as {code?: unknown}).code || '');
  if (code === '23505') {
    return {claimed: false, tableAvailable: true};
  }

  console.warn('Could not claim Telegram delivery log:', error.message);
  return {claimed: true, tableAvailable: false};
}

export async function updateTelegramDeliveryStatus(
  eventKey: string,
  status: 'sent' | 'failed' | 'skipped',
  errorMessage?: string,
): Promise<void> {
  const client = getSupabaseAdminClient();
  if (!client) return;

  const {error} = await client
    .from(TELEGRAM_DELIVERY_TABLE)
    .update({
      status,
      error_message: errorMessage ? errorMessage.slice(0, 500) : null,
      sent_at: status === 'sent' ? new Date().toISOString() : null,
    })
    .eq('event_key', eventKey);

  if (error && !isMissingTableError(error)) {
    console.warn('Could not update Telegram delivery status:', error.message);
  }
}

