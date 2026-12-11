import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AdminLog,
  Banner,
  Category,
  Coupon,
  Customer,
  DeliveryZone,
  NotificationItem,
  Order,
  OrderStatus,
  PlatformPayment,
  Product,
  Profile,
  ShippingMethod,
  Shop,
  ShopTypeConfig,
  StockMovement,
  Subscription,
  SubscriptionPlan,
  SupportTicket,
  SystemSettings,
} from '../src/types/index.ts';
import {
  INITIAL_ADMIN_LOGS,
  INITIAL_BANNERS,
  INITIAL_CATEGORIES,
  INITIAL_COUPONS,
  INITIAL_CUSTOMERS,
  INITIAL_DELIVERY_ZONES,
  INITIAL_NOTIFICATIONS,
  INITIAL_ORDERS,
  INITIAL_PLANS,
  INITIAL_PLATFORM_PAYMENTS,
  INITIAL_PRODUCTS,
  INITIAL_PROFILES,
  INITIAL_SHIPPING_METHODS,
  INITIAL_SHOPS,
  INITIAL_SHOP_TYPES,
  INITIAL_STOCK_MOVEMENTS,
  INITIAL_SUBSCRIPTIONS,
  INITIAL_SYSTEM_SETTINGS,
  INITIAL_TICKETS,
  buildKhqrSvgDataUrl,
} from './initialData.ts';
import {
  appendAuditLogToSupabase,
  forceFullSyncToSupabase,
  getStateRecordCounts,
  hydrateFromSupabase,
  isRelationalTablesActive,
  isSupabaseConfigured,
  persistStateToSupabase,
  type StateCollectionKey,
} from './supabaseStore.ts';

export interface SaltedScryptCredential {
  saltHex: string;
  hashHex: string;
  updatedAt: string;
}

export interface ClaimedBootstrapCredential extends SaltedScryptCredential {
  claimedBy: string;
  claimedAt: string;
}

export interface DatabaseState {
  version: number;
  systemSettings: SystemSettings;
  adminBootstrap: ClaimedBootstrapCredential | null;
  ownerCredentials: Record<string, SaltedScryptCredential>;
  shopTypes: ShopTypeConfig[];
  plans: SubscriptionPlan[];
  profiles: Profile[];
  shops: Shop[];
  categories: Category[];
  products: Product[];
  stockMovements: StockMovement[];
  customers: Customer[];
  shippingMethods: ShippingMethod[];
  deliveryZones: DeliveryZone[];
  coupons: Coupon[];
  banners: Banner[];
  orders: Order[];
  subscriptions: Subscription[];
  platformPayments: PlatformPayment[];
  notifications: NotificationItem[];
  tickets: SupportTicket[];
  adminLogs: AdminLog[];
}

export const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Pending: ['Confirmed', 'Cancelled'],
  Confirmed: ['Processing', 'Cancelled'],
  Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Delivered', 'Refunded'],
  Delivered: ['Refunded'],
  Cancelled: [],
  Refunded: [],
};

const IS_VERCEL = process.env.VERCEL === '1';
const DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'super-mini-shop-data')
  : path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const SAFE_RASTER_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[a-z0-9+/=\s]+$/i;
const SAFE_SVG_DATA_IMAGE_RE = /^data:image\/svg\+xml(;utf8,|;base64,)/i;
const SAFE_ASSET_PATH_RE = /^\/(src\/)?assets\/[a-z0-9/_\-.]+$/i;
const MAX_IMAGE_CHARS = 3_200_000; // ~2.4 MB decoded

export function sanitizeImageValue(
  raw: unknown,
  options: {allowAssetPath?: boolean; allowExistingSvg?: boolean} = {},
): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const val = raw.trim();
  if (!val) return undefined;
  if (val.length > MAX_IMAGE_CHARS) return undefined;
  if (options.allowAssetPath !== false && SAFE_ASSET_PATH_RE.test(val)) return val;
  if (SAFE_RASTER_DATA_IMAGE_RE.test(val)) return val;
  if (options.allowExistingSvg && SAFE_SVG_DATA_IMAGE_RE.test(val)) return val;
  if (/^https?:\/\//i.test(val)) {
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function sanitizeExternalUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('@')) {
    const cleanHandle = trimmed.slice(1).replace(/[^a-zA-Z0-9_]/g, '');
    return cleanHandle ? `https://t.me/${cleanHandle}` : undefined;
  }
  const normalized =
    /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(normalized);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return url.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function hashSecretScrypt(secret: string, saltHex?: string): {saltHex: string; hashHex: string} {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64);
  return {saltHex: salt, hashHex: derived.toString('hex')};
}

export function safeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function safeEqualHex(aHex: string, bHex: string): boolean {
  const bufA = Buffer.from(aHex, 'hex');
  const bufB = Buffer.from(bHex, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function buildCustomerPaymentMessage(shop: Shop, order: Order, paymentUrl: string): string {
  const khrTotal = Math.round(order.total * shop.exchangeRate).toLocaleString('en-US');
  const itemsText = order.items
    .map(
      (item) =>
        `• ${item.productName.km || item.productName.en}${item.variantName ? ` (${item.variantName})` : ''} × ${item.quantity} = $${item.total.toFixed(2)}`,
    )
    .join('\n');

  return [
    `🛍️ ${shop.name.km} (${shop.name.en})`,
    `🧾 Order: ${order.orderNumber}`,
    `👤 សួស្តី ${order.customerName}! នេះជាបញ្ជីទំនិញ និងតំណភ្ជាប់ទូទាត់ប្រាក់របស់អ្នក៖`,
    ``,
    `📦 Item Summary:`,
    itemsText,
    `🚚 Shipping: $${order.shippingFee.toFixed(2)}`,
    order.discountAmount > 0 ? `🎟️ Discount: -$${order.discountAmount.toFixed(2)}` : '',
    `💰 Total: $${order.total.toFixed(2)} (${khrTotal} ៛)`,
    `🏦 QR: ${shop.paymentQrBankName} (${shop.paymentQrAccountName})`,
    ``,
    `💳 Direct Payment & Receipt Upload Link:`,
    paymentUrl,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildCustomerTelegramUrl(
  customerTelegram: string | undefined,
  paymentUrl: string,
  message: string,
): string {
  const cleanHandle = (customerTelegram || '')
    .trim()
    .replace(/^@/, '')
    .replace(/^https?:\/\/t\.me\//i, '')
    .replace(/[^a-zA-Z0-9_]/g, '');
  if (cleanHandle) {
    return `https://t.me/${encodeURIComponent(cleanHandle)}?text=${encodeURIComponent(message)}`;
  }
  return `https://t.me/share/url?url=${encodeURIComponent(paymentUrl)}&text=${encodeURIComponent(message)}`;
}

function createInitialState(): DatabaseState {
  return {
    version: 1,
    systemSettings: structuredClone(INITIAL_SYSTEM_SETTINGS),
    adminBootstrap: null,
    ownerCredentials: {},
    shopTypes: structuredClone(INITIAL_SHOP_TYPES),
    plans: structuredClone(INITIAL_PLANS),
    profiles: structuredClone(INITIAL_PROFILES),
    shops: structuredClone(INITIAL_SHOPS),
    categories: structuredClone(INITIAL_CATEGORIES),
    products: structuredClone(INITIAL_PRODUCTS),
    stockMovements: structuredClone(INITIAL_STOCK_MOVEMENTS),
    customers: structuredClone(INITIAL_CUSTOMERS),
    shippingMethods: structuredClone(INITIAL_SHIPPING_METHODS),
    deliveryZones: structuredClone(INITIAL_DELIVERY_ZONES),
    coupons: structuredClone(INITIAL_COUPONS),
    banners: structuredClone(INITIAL_BANNERS),
    orders: structuredClone(INITIAL_ORDERS),
    subscriptions: structuredClone(INITIAL_SUBSCRIPTIONS),
    platformPayments: structuredClone(INITIAL_PLATFORM_PAYMENTS),
    notifications: structuredClone(INITIAL_NOTIFICATIONS),
    tickets: structuredClone(INITIAL_TICKETS),
    adminLogs: structuredClone(INITIAL_ADMIN_LOGS),
  };
}

function loadDatabase(): DatabaseState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, {recursive: true});
    }
    if (!fs.existsSync(DB_FILE)) {
      const initial = createInitialState();
      const tmp = `${DB_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(initial, null, 2), 'utf8');
      fs.renameSync(tmp, DB_FILE);
      return initial;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    const defaults = createInitialState();
    return {
      ...defaults,
      ...parsed,
      systemSettings: {...defaults.systemSettings, ...(parsed.systemSettings || {})},
      ownerCredentials: parsed.ownerCredentials || {},
    };
  } catch (err) {
    console.error('Failed to load persistent DB, initializing fresh state:', err);
    return createInitialState();
  }
}

export const db: DatabaseState = createInitialState();

let supabaseBackendActive = false;
let dbInitialized = false;
let lastSupabaseSyncAt = 0;
let activeHydrationPromise: Promise<void> | null = null;
let persistChain: Promise<void> = Promise.resolve();

export function isSupabaseBackendActive(): boolean {
  return supabaseBackendActive;
}

export function isDatabaseInitialized(): boolean {
  return dbInitialized;
}

function applyUpgradeDefaults(defaults: DatabaseState): void {
  if (!db.systemSettings.freeTrialDays) {
    db.systemSettings.freeTrialDays = 14;
  }
  if (!db.systemSettings.platformQrImageUrl) {
    db.systemSettings.platformQrImageUrl = defaults.systemSettings.platformQrImageUrl;
  }
  if (!db.systemSettings.platformQrBankName) {
    db.systemSettings.platformQrBankName = defaults.systemSettings.platformQrBankName;
  }
  if (!db.systemSettings.platformQrAccountName) {
    db.systemSettings.platformQrAccountName = defaults.systemSettings.platformQrAccountName;
  }
}

export async function initDatabase(): Promise<void> {
  if (activeHydrationPromise) {
    return activeHydrationPromise;
  }

  activeHydrationPromise = (async () => {
    const defaults = createInitialState();
    const seedState = !dbInitialized && fs.existsSync(DB_FILE) ? loadDatabase() : defaults;
    const result = await hydrateFromSupabase(seedState);
    if (result.connected && result.state) {
      Object.assign(db, result.state);
      supabaseBackendActive = true;
      lastSupabaseSyncAt = Date.now();
      if (!dbInitialized) {
        console.log('SUPER MINI SHOP connected to Supabase PostgreSQL backend.');
      }
    } else if (!dbInitialized) {
      Object.assign(db, loadDatabase());
      supabaseBackendActive = false;
    }

    applyUpgradeDefaults(defaults);
    dbInitialized = true;

    if (enforceSubscriptionExpiries()) {
      await persistDb(['subscriptions', 'shops', 'notifications', 'adminLogs']);
    }
  })().finally(() => {
    activeHydrationPromise = null;
  });

  return activeHydrationPromise;
}

export function getStorageDiagnostics() {
  return {
    storage: supabaseBackendActive ? ('supabase' as const) : ('local' as const),
    supabaseConfigured: isSupabaseConfigured(),
    relationalTablesActive: isRelationalTablesActive(),
    lastSupabaseSyncAt: lastSupabaseSyncAt ? new Date(lastSupabaseSyncAt).toISOString() : null,
    counts: getStateRecordCounts(db),
  };
}

export async function syncAllDataToSupabase() {
  await persistChain;
  const result = await forceFullSyncToSupabase(db);
  if (result.ok) {
    supabaseBackendActive = true;
    lastSupabaseSyncAt = Date.now();
  }
  return {
    ...result,
    ...getStorageDiagnostics(),
  };
}

/**
 * Ensures serverless instances (e.g. Vercel Functions) always hold fresh state
 * from Supabase PostgreSQL before reading or mutating records.
 */
export async function syncDatabaseFromSupabaseIfNeeded(force = false): Promise<void> {
  if (!dbInitialized) {
    await initDatabase();
    return;
  }
  if (!supabaseBackendActive) {
    return;
  }
  const staleMs = force ? 0 : 1500;
  if (!force && Date.now() - lastSupabaseSyncAt < staleMs) {
    return;
  }
  // Wait for any pending local write to finish before refreshing from Supabase
  await persistChain;
  await initDatabase();
}

export function sanitizePublicSystemSettings(settings: SystemSettings): SystemSettings {
  return {
    botUsername: settings.botUsername,
    defaultExchangeRate: settings.defaultExchangeRate,
    rateLimitPerMin: settings.rateLimitPerMin,
    freeTrialDays: settings.freeTrialDays || 14,
    platformQrBankName: settings.platformQrBankName || 'ABA Bank / Bakong KHQR',
    platformQrAccountName: settings.platformQrAccountName || 'SUPER MINI SHOP PLATFORM',
    platformQrAccountNumber: settings.platformQrAccountNumber || '',
    platformQrImageUrl: sanitizeImageValue(settings.platformQrImageUrl, {
      allowAssetPath: true,
      allowExistingSvg: true,
    }),
    superAdminTelegramHandle: settings.superAdminTelegramHandle || settings.botUsername,
  };
}

/**
 * Authoritative subscription lifecycle enforcement:
 * Automatically expires subscriptions past endsAt and auto-closes their shop
 * until a paid subscription is approved by Super Admin.
 */
export function enforceSubscriptionExpiries(): boolean {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let changed = false;

  for (const sub of db.subscriptions) {
    const endsMs = new Date(sub.endsAt).getTime();
    if (!Number.isFinite(endsMs)) continue;

    if (endsMs <= nowMs) {
      const shop = db.shops.find((s) => s.id === sub.shopId);

      if (sub.status === 'active') {
        sub.status = 'expired';
        changed = true;
      }

      if (shop && shop.status === 'active') {
        shop.status = 'disabled';
        shop.disabledReason = 'subscription_expired';
        changed = true;

        const eventKey = `sub_expired:${sub.id}:${sub.endsAt}`;
        if (!db.notifications.some((n) => n.eventKey === eventKey)) {
          db.notifications.unshift({
            id: `notif-exp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            shopId: shop.id,
            channel: 'in_app',
            type: 'subscription_expiring',
            title: {
              km: 'គម្រោងសេវាបានផុតកំណត់ · ហាងត្រូវបានបិទដោយស្វ័យប្រវត្តិ',
              en: 'Subscription Expired · Shop Auto-Closed',
            },
            message: {
              km: 'សូមស្កេន QR បង់ប្រាក់ និងផ្ទុកឡើងវិក្កយបត្រនៅផ្ទាំងគម្រោងសេវា ដើម្បីបើកដំណើរការហាងឡើងវិញ។',
              en: 'Scan the platform QR and upload your payment receipt in Subscription to reopen your shop.',
            },
            read: false,
            eventKey,
            createdAt: nowIso,
          });
        }

        appendAdminAudit({
          actorName: 'System Scheduler',
          action: 'SHOP_AUTO_CLOSED_EXPIRED',
          targetType: 'shop',
          targetId: shop.id,
          details: `Auto-closed shop "${shop.name.en}" (/${shop.slug}) because ${sub.isTrial ? '14-day free trial' : 'subscription'} ended at ${sub.endsAt}`,
          severity: 'warning',
        });
      }
    }
  }

  return changed;
}

export function persistDb(changedKeys?: readonly StateCollectionKey[]): Promise<void> {
  persistChain = persistChain.then(async () => {
    if (supabaseBackendActive) {
      const ok = await persistStateToSupabase(db, changedKeys);
      if (ok) {
        lastSupabaseSyncAt = Date.now();
        return;
      }
      console.warn('Supabase persist failed; retaining in-memory state.');
      return;
    }

    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, {recursive: true});
      }
      const tmp = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('Failed to persist database:', err);
    }
  });
  return persistChain;
}

export function appendAdminAudit(entry: Omit<AdminLog, 'id' | 'source' | 'createdAt'>): AdminLog {
  const log: AdminLog = {
    ...entry,
    id: `srv-log-${crypto.randomUUID()}`,
    source: 'server',
    createdAt: new Date().toISOString(),
  };
  db.adminLogs.unshift(log);
  if (db.adminLogs.length > 2000) {
    db.adminLogs.length = 2000;
  }
  if (supabaseBackendActive) {
    persistChain = persistChain.then(async () => {
      await appendAuditLogToSupabase(log);
    });
  }
  void persistDb(['adminLogs']);
  return log;
}

const SHOP_TYPE_DEFAULT_BANNERS: Record<Shop['shopTypeSlug'], string> = {
  coffee: '/src/assets/images/shop_banner_coffee_1796879853773.jpg',
  clothing: '/src/assets/images/product_linen_shirt_1796879855323.jpg',
  shoes: '/src/assets/images/product_linen_shirt_1796879855323.jpg',
  cosmetics: '/src/assets/images/product_skincare_serum_1796879852812.jpg',
  grocery: '/src/assets/images/product_matcha_oat_1796879852986.jpg',
  electronics: '/src/assets/images/shop_banner_coffee_1796879853773.jpg',
  jewelry: '/src/assets/images/product_skincare_serum_1796879852812.jpg',
  pharmacy: '/src/assets/images/product_skincare_serum_1796879852812.jpg',
  home_supplies: '/src/assets/images/product_coffee_beans_1796879855640.jpg',
};

export function createAutoShopRecord(params: {
  profile: Profile;
  shopTypeSlug?: Shop['shopTypeSlug'];
}): {shop: Shop; subscription: Subscription} {
  const cleanUserBase = params.profile.username;
  const baseSlug =
    cleanUserBase.replace(/_/g, '-').replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') ||
    `shop-${params.profile.telegramUserId.slice(-4)}`;
  let uniqueSlug = baseSlug;
  let suffix = 2;
  while (db.shops.some((s) => s.slug === uniqueSlug)) {
    uniqueSlug = `${baseSlug}-${suffix++}`;
  }

  const resolvedShopType =
    db.shopTypes.find((st) => st.slug === params.shopTypeSlug && st.active) ||
    db.shopTypes.find((st) => st.active) ||
    db.shopTypes[0];
  const resolvedSlug: Shop['shopTypeSlug'] = resolvedShopType?.slug || 'coffee';

  const shopId = `shop-${Date.now()}`;
  const subId = `sub-${Date.now()}`;
  const now = new Date().toISOString();
  const displayNameEn = `${params.profile.firstName}'s ${resolvedShopType ? resolvedShopType.name.en : 'Shop'}`;
  const displayNameKm = `${resolvedShopType ? resolvedShopType.name.km : 'ហាង'} · ${params.profile.firstName}`;
  const logoLetters =
    `${params.profile.firstName.slice(0, 1)}${(params.profile.lastName || params.profile.firstName.slice(1)).slice(0, 1)}`.toUpperCase() ||
    'SM';

  const newShop: Shop = {
    id: shopId,
    ownerId: params.profile.id,
    shopTypeSlug: resolvedSlug,
    slug: uniqueSlug,
    name: {km: displayNameKm, en: displayNameEn},
    description: resolvedShopType
      ? {
          km: `${resolvedShopType.description.km} — កែប្រែព័ត៌មានហាង និងទំនិញនៅផ្ទាំង Admin`,
          en: `${resolvedShopType.description.en} — Customize branding, products, and QR anytime in Shop Admin.`,
        }
      : {
          km: 'ហាងអនឡាញបង្កើតដោយស្វ័យប្រវត្តិ — កែប្រែព័ត៌មាននៅផ្ទាំង Admin គ្រប់ពេល',
          en: 'Auto-created Telegram shop — customize your branding, products, and QR anytime in Shop Admin.',
        },
    logoText: logoLetters,
    bannerUrl: SHOP_TYPE_DEFAULT_BANNERS[resolvedSlug] || '/src/assets/images/shop_banner_coffee_1796879853773.jpg',
    defaultLanguage: 'km',
    currency: 'USD',
    exchangeRate: db.systemSettings.defaultExchangeRate || 4100,
    status: 'active',
    phone: params.profile.phone || '012 000 000',
    telegramHandle: `@${params.profile.username}`,
    adminOrderLink: `https://t.me/${params.profile.username}`,
    address: 'Phnom Penh, Cambodia',
    paymentQrAccountName: `${params.profile.firstName} ${params.profile.lastName || ''}`.trim().toUpperCase(),
    paymentQrBankName: 'ABA / Bakong KHQR',
    paymentQrPayload: `KHQR:${uniqueSlug}:${params.profile.telegramUserId}`,
    paymentQrImageUrl: buildKhqrSvgDataUrl(
      'ABA / Bakong KHQR',
      `${params.profile.firstName} ${params.profile.lastName || ''}`.trim().toUpperCase(),
      logoLetters,
    ),
    codEnabled: true,
    adminLinkEnabled: true,
    qrEnabled: true,
    autoSendTelegramOrderSummary: true,
    subscriptionId: subId,
    createdAt: now,
  };

  const trialDays = Math.max(1, Number(db.systemSettings.freeTrialDays) || 14);
  const newSub: Subscription = {
    id: subId,
    shopId,
    planId: 'plan-free',
    status: 'active',
    isTrial: true,
    startsAt: now,
    endsAt: new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000).toISOString(),
  };

  db.shops.push(newShop);
  db.subscriptions.push(newSub);
  db.shippingMethods.push(
    {
      id: `ship-pickup-${shopId}`,
      shopId,
      type: 'pickup',
      name: {km: 'មកទទួលនៅហាងផ្ទាល់', en: 'In-Store Pickup'},
      baseFee: 0,
      notes: 'Pickup at shop counter',
      active: true,
    },
    {
      id: `ship-local-${shopId}`,
      shopId,
      type: 'local_delivery',
      name: {km: 'ដឹកជញ្ជូនក្នុងក្រុង', en: 'Local Delivery'},
      baseFee: 1.5,
      notes: 'Same-day local rider',
      active: true,
    },
  );
  db.categories.push({
    id: `cat-auto-${shopId}`,
    shopId,
    name: resolvedShopType
      ? {km: resolvedShopType.name.km, en: resolvedShopType.name.en}
      : {km: 'ទំនិញទូទៅ', en: 'General Items'},
    sortOrder: 1,
    active: true,
  });

  return {shop: newShop, subscription: newSub};
}
