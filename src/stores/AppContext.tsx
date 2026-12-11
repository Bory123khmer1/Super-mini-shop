import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {
  cachePublicCatalog,
  cacheScopedOrders,
  clearCartItems,
  clearPrivateScopedData,
  deleteSyncOperation,
  getLastSyncTimestamp,
  loadCachedCatalog,
  loadCartItems,
  loadProductDrafts,
  loadSyncOperations,
  putSyncOperation,
  removeProductDraft,
  saveCartItems,
  saveProductDraft,
} from '../lib/indexedDb';
import {runSyncQueue} from '../lib/syncEngine';
import type {
  AdminBootstrapStatus,
  AdminLog,
  Banner,
  CartItem,
  Category,
  Coupon,
  Customer,
  DeliveryZone,
  NotificationItem,
  Order,
  OrderStatus,
  PaymentMethod,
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
  SyncOperation,
  SystemSettings,
  WorkspaceView,
} from '../types';

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  botUsername: '@SuperMiniShopBot',
  defaultExchangeRate: 4100,
  rateLimitPerMin: 20,
};

interface PublicTrackSummary {
  orderNumber: string;
  shopName: Shop['name'];
  status: OrderStatus;
  paymentStatus: Order['paymentStatus'];
  createdAt: string;
  itemsSummary: string;
  total: number;
  currency: Shop['currency'];
  exchangeRate: number;
}

export interface StorageDiagnostics {
  storage: 'supabase';
  supabaseConfigured: boolean;
  supabaseConnected: boolean;
  relationalTablesActive: boolean;
  lastSupabaseSyncAt: string | null;
  lastError?: string | null;
  counts: Record<string, number>;
  collectionsSynced?: number;
  relationalTablesSynced?: number;
  missing006?: boolean;
  missing007?: boolean;
  error?: string;
}

export interface TelegramAdminStatus {
  botTokenConfigured: boolean;
  botTokenFormatOk: boolean;
  webhookSecretConfigured: boolean;
  superAdminChatConfigured: boolean;
  httpsAppReady: boolean;
  suggestedWebhookUrl: string;
  botApiReachable: boolean;
  botApiError?: string | null;
  botInfo?: {id: number; username?: string; firstName?: string} | null;
  webhookInfo?: {
    url?: string;
    hasCustomCertificate?: boolean;
    pendingUpdateCount?: number;
    lastErrorMessage?: string;
  } | null;
}

async function waitForBackendHealth(maxWaitMs = 2500): Promise<boolean> {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    try {
      const healthRes = await fetch('/api/health', {cache: 'no-store'});
      const contentType = (healthRes.headers.get('content-type') || '').toLowerCase();
      if (healthRes.ok && contentType.includes('application/json')) {
        const parsed = (await healthRes.json()) as {ok?: boolean};
        if (parsed.ok) return true;
      }
    } catch {
      // Backend still restarting
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function fetchApiJson<T extends {error?: string}>(
  url: string,
  init: RequestInit,
): Promise<{
  ok: boolean;
  status: number;
  data: T;
  networkError?: boolean;
}> {
  let lastStatus = 0;
  let lastNetworkError = false;

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const mergedHeaders = new Headers(init.headers);
      if (!mergedHeaders.has('X-Requested-With')) {
        mergedHeaders.set('X-Requested-With', 'XMLHttpRequest');
      }
      const res = await fetch(url, {
        ...init,
        credentials: 'same-origin',
        headers: mergedHeaders,
      });
      lastStatus = res.status;
      lastNetworkError = false;
      const rawText = await res.text();
      let parsed: T | null = null;
      if (rawText) {
        try {
          parsed = JSON.parse(rawText) as T;
        } catch {
          parsed = null;
        }
      } else if (res.ok) {
        parsed = {} as T;
      }

      if (parsed !== null) {
        return {ok: res.ok, status: res.status, data: parsed};
      }

      // Nginx intercepts upstream 502/503/504 during dev/server restart and redirects POST to
      // static /warmup.html, which returns 405 Not Allowed HTML. Poll /api/health and retry.
      const isTransientProxyWarmup =
        res.status === 405 || res.status === 502 || res.status === 503 || res.status === 504;
      if (isTransientProxyWarmup && attempt < 3) {
        await waitForBackendHealth(1800);
        continue;
      }

      if (res.status === 405) {
        const backendAlive = await waitForBackendHealth(800);
        const msg = backendAlive
          ? 'Server was briefly restarting (405). Please click again to continue.'
          : 'API server is unavailable on this URL (405). Open the live app URL or restart the server.';
        return {ok: false, status: res.status, data: {error: msg} as T};
      }

      return {
        ok: false,
        status: res.status,
        data: {error: `Server returned unexpected response (${res.status}). Please try again.`} as T,
      };
    } catch {
      lastNetworkError = true;
      if (attempt < 3) {
        await waitForBackendHealth(1500);
        continue;
      }
    }
  }

  return {
    ok: false,
    status: lastStatus,
    networkError: lastNetworkError,
    data: {
      error: lastNetworkError
        ? 'Cannot connect to server right now. Please refresh and try again.'
        : `Server did not respond (${lastStatus || 'timeout'}). Please try again.`,
    } as T,
  };
}

interface AppContextValue {
  workspace: WorkspaceView;
  setWorkspace: (view: WorkspaceView) => void;
  activeStoreSlug: string;
  setActiveStoreSlug: (slug: string) => void;
  sharedOrderRef: {shopSlug: string; orderNumber: string; token?: string; pay?: boolean} | null;
  setSharedOrderRef: (ref: {shopSlug: string; orderNumber: string; token?: string; pay?: boolean} | null) => void;
  sharedOrder: Order | null;
  sharedOrderLoading: boolean;
  fetchSharedOrderByToken: (shopSlug: string, orderNumber: string, token: string) => Promise<Order | null>;
  ownerInitialTab: string | null;
  setOwnerInitialTab: (tab: string | null) => void;

  // Bootstrap & Public Data
  bootstrapLoading: boolean;
  backendUnavailable: boolean;
  backendErrorStatus: number | null;
  backendErrorHint: string | null;
  refreshPublicBootstrap: () => Promise<void>;
  systemSettings: SystemSettings;

  // Owner Auth & Profile (in-memory Bearer token only)
  currentProfile: Profile | null;
  ownerVerified: boolean;
  ownerRecoveryCode: string | null;
  clearOwnerRecoveryCode: () => void;
  loginShopOwner: (username: string, passcode: string) => Promise<{ok: boolean; error?: string}>;
  authenticateTelegramWebApp: (
    initData: string,
    options?: {checkOnly?: boolean; shopTypeSlug?: Shop['shopTypeSlug']},
  ) => Promise<{
    ok: boolean;
    error?: string;
    code?: string;
    status?: number;
    shop?: Shop;
    isNewShop?: boolean;
    alreadyBound?: boolean;
    user?: {id: string; username?: string; firstName: string; lastName?: string};
  }>;
  autoContinueWithTelegram: (override?: {
    initData?: string;
    telegramUserId?: string;
    username?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    passcode?: string;
    shopTypeSlug?: Shop['shopTypeSlug'];
  }) => Promise<{ok: boolean; error?: string; profile?: Profile; shop?: Shop; isNewShop?: boolean; recoveryCode?: string}>;
  createShopFromWizard: (
    shopInput: Omit<Shop, 'id' | 'ownerId' | 'subscriptionId' | 'createdAt'>,
    ownerMeta: {
      telegramUserId: string;
      username: string;
      firstName: string;
      lastName?: string;
      phone?: string;
      passcode: string;
    },
  ) => Promise<{ok: boolean; error?: string; shop?: Shop}>;
  changeOwnerPassword: (currentPasscode: string, newPasscode: string) => Promise<{ok: boolean; error?: string}>;
  logoutShopOwner: (returnToHub?: boolean) => Promise<void>;

  // Connectivity & Sync
  isOnline: boolean;
  syncOutbox: SyncOperation[];
  lastSyncedAt: string | null;
  isSyncing: boolean;
  triggerSyncNow: () => Promise<void>;
  resolveSyncConflict: (opId: string, resolution: 'keep_local' | 'accept_server') => Promise<void>;

  // Core Data
  shopTypes: ShopTypeConfig[];
  profiles: Profile[];
  shops: Shop[];
  currentOwnerShop: Shop | undefined;
  categories: Category[];
  products: Product[];
  offlineDrafts: Product[];
  stockMovements: StockMovement[];
  customers: Customer[];
  shippingMethods: ShippingMethod[];
  deliveryZones: DeliveryZone[];
  coupons: Coupon[];
  banners: Banner[];
  orders: Order[];
  plans: SubscriptionPlan[];
  setPlans: React.Dispatch<React.SetStateAction<SubscriptionPlan[]>>;
  subscriptions: Subscription[];
  platformPayments: PlatformPayment[];
  notifications: NotificationItem[];
  tickets: SupportTicket[];
  adminLogs: AdminLog[];

  // Cart
  cart: CartItem[];
  cartConflictShopName: string | null;
  pendingCartAddition: CartItem | null;
  confirmCartShopSwitch: () => Promise<void>;
  dismissCartShopSwitch: () => void;
  addToCart: (item: CartItem) => Promise<void>;
  updateCartQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  clearCart: () => Promise<void>;

  // Owner & Storefront Actions
  updateShop: (shopId: string, patch: Partial<Shop>) => Promise<{ok: boolean; error?: string}>;
  saveProduct: (product: Product, forceOfflineDraft?: boolean) => Promise<{ok: boolean; error?: string}>;
  archiveProduct: (productId: string) => Promise<void>;
  duplicateProduct: (productId: string) => Promise<void>;
  adjustStock: (params: {
    shopId: string;
    productId: string;
    variantId?: string;
    delta: number;
    movementType: StockMovement['movementType'];
    reference: string;
  }) => Promise<{ok: boolean; error?: string}>;
  saveCategory: (cat: Category) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  saveCoupon: (coupon: Coupon) => Promise<void>;
  saveShippingMethod: (method: ShippingMethod) => Promise<void>;
  saveDeliveryZone: (zone: DeliveryZone) => Promise<void>;
  saveBanner: (banner: Banner) => Promise<void>;
  validateCouponPublic: (
    shopId: string,
    code: string,
    subtotal: number,
  ) => Promise<{valid: boolean; discountAmount: number; code?: string; error?: string}>;
  submitGuestOrder: (input: {
    shopId: string;
    customerName: string;
    customerPhone: string;
    customerTelegram?: string;
    deliveryAddress: string;
    province: string;
    district: string;
    notes?: string;
    shippingMethodId: string;
    couponCode?: string;
    paymentMethod: PaymentMethod;
    receiptImageData?: string;
    idempotencyKey: string;
  }) => Promise<{ok: boolean; error?: string; order?: Order}>;
  transitionOrderStatus: (orderId: string, toStatus: OrderStatus, note?: string) => Promise<{ok: boolean; error?: string}>;
  verifyOrderPayment: (orderId: string, decision: 'approved' | 'rejected' | 'cod_collected', note?: string) => Promise<void>;
  markOrderTelegramSent: (orderId: string, customerTelegram?: string) => Promise<void>;
  uploadOrderReceipt: (shopSlug: string, orderNumber: string, token: string, receiptImageData: string) => Promise<{ok: boolean; error?: string}>;
  trackOrderPublic: (
    shopSlug: string,
    orderNumber: string,
    phoneOrToken: string,
  ) => Promise<{ok: boolean; error?: string; summary?: PublicTrackSummary}>;
  submitSubscriptionPayment: (
    shopId: string,
    planId: string,
    receiptPreview: string,
    note?: string,
  ) => Promise<{
    ok: boolean;
    error?: string;
    telegramNotified?: boolean;
    telegramFallbackUrl?: string;
  }>;
  addSupportTicket: (shopId: string, subject: string, message: string) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;

  // Super Admin Actions
  adminVerified: boolean;
  adminSessionExpiresAt: string | null;
  adminBootstrapStatus: AdminBootstrapStatus | null;
  refreshAdminBootstrapStatus: () => Promise<AdminBootstrapStatus | null>;
  claimAdminBootstrap: (passcode: string, actorName?: string) => Promise<{ok: boolean; error?: string}>;
  verifyAdminBootstrap: (passcode: string) => Promise<{ok: boolean; error?: string}>;
  lockAdminConsole: (returnToHub?: boolean) => Promise<void>;
  updateShopAdmin: (shopId: string, patch: Partial<Shop>) => Promise<{ok: boolean; error?: string}>;
  toggleShopStatusAdmin: (shopId: string, status: Shop['status']) => Promise<void>;
  savePlanAdmin: (planId: string, patch: {priceMonthly: number; productLimit: number}) => Promise<{ok: boolean; error?: string}>;
  reviewPlatformPayment: (paymentId: string, decision: 'Paid' | 'Rejected', note?: string) => Promise<void>;
  manageSubscriptionAdmin: (
    shopId: string,
    action: 'activate_30d' | 'expire_now',
    planId?: string,
  ) => Promise<void>;
  resolveTicketAdmin: (ticketId: string, reply: string) => Promise<void>;
  saveSystemSettingsAdmin: (patch: Partial<SystemSettings>) => Promise<{ok: boolean; error?: string}>;
  storageStatus: StorageDiagnostics | null;
  refreshStorageStatus: () => Promise<StorageDiagnostics | null>;
  syncAllDataToSupabase: () => Promise<{ok: boolean; error?: string; diagnostics?: StorageDiagnostics}>;
  telegramAdminStatus: TelegramAdminStatus | null;
  refreshTelegramAdminStatus: () => Promise<TelegramAdminStatus | null>;
  registerTelegramWebhookAdmin: () => Promise<{ok: boolean; webhookUrl?: string; error?: string}>;
  sendTelegramTestAdmin: () => Promise<{ok: boolean; error?: string}>;
  recordAdminAudit: (entry: {
    action: string;
    targetType: string;
    targetId: string;
    details: string;
    severity?: AdminLog['severity'];
  }) => Promise<void>;

  // Toasts
  toasts: ToastMessage[];
  pushToast: (type: ToastMessage['type'], message: string) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {isOnline} = useOnlineStatus();

  const [workspace, setWorkspace] = useState<WorkspaceView>('hub');
  const [ownerInitialTab, setOwnerInitialTab] = useState<string | null>(null);
  const [activeStoreSlug, setActiveStoreSlug] = useState<string>('');
  const [sharedOrderRef, setSharedOrderRef] = useState<{
    shopSlug: string;
    orderNumber: string;
    token?: string;
    pay?: boolean;
  } | null>(null);
  const [sharedOrder, setSharedOrder] = useState<Order | null>(null);
  const [sharedOrderLoading, setSharedOrderLoading] = useState(false);

  const [bootstrapLoading, setBootstrapLoading] = useState(true);
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [backendErrorStatus, setBackendErrorStatus] = useState<number | null>(null);
  const [backendErrorHint, setBackendErrorHint] = useState<string | null>(null);
  const [systemSettings, setSystemSettings] = useState<SystemSettings>(DEFAULT_SYSTEM_SETTINGS);

  const [shopTypes, setShopTypes] = useState<ShopTypeConfig[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [shops, setShops] = useState<Shop[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [offlineDrafts, setOfflineDrafts] = useState<Product[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([]);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [platformPayments, setPlatformPayments] = useState<PlatformPayment[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [adminLogs, setAdminLogs] = useState<AdminLog[]>([]);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [pendingCartAddition, setPendingCartAddition] = useState<CartItem | null>(null);

  const [syncOutbox, setSyncOutbox] = useState<SyncOperation[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Strict in-memory + HttpOnly cookie auth state (NEVER localStorage/sessionStorage)
  const [ownerAuthenticated, setOwnerAuthenticated] = useState(false);
  const ownerAuthenticatedRef = useRef(false);
  const ownerBearerTokenRef = useRef<string | null>(null);
  const [ownerProfile, setOwnerProfile] = useState<Profile | null>(null);
  const [ownerShopId, setOwnerShopId] = useState<string | null>(null);
  const [ownerRecoveryCode, setOwnerRecoveryCode] = useState<string | null>(null);

  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const adminAuthenticatedRef = useRef(false);
  const adminBearerTokenRef = useRef<string | null>(null);
  const [adminSessionExpiresAt, setAdminSessionExpiresAt] = useState<string | null>(null);
  const [adminBootstrapStatus, setAdminBootstrapStatus] = useState<AdminBootstrapStatus | null>(null);
  const [adminActorName, setAdminActorName] = useState<string>('Super Admin');
  const [storageStatus, setStorageStatus] = useState<StorageDiagnostics | null>(null);
  const [telegramAdminStatus, setTelegramAdminStatus] = useState<TelegramAdminStatus | null>(null);

  const processedIdempotencyKeysRef = useRef<Set<string>>(new Set());

  const buildAuthHeaders = useCallback((token: string | null, json = false): Record<string, string> => {
    const headers: Record<string, string> = {'X-Requested-With': 'XMLHttpRequest'};
    if (json) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }, []);

  const currentProfile = useMemo<Profile | null>(() => {
    if (adminAuthenticated && workspace === 'admin') {
      return {
        id: 'prof-admin-1',
        telegramUserId: 'admin',
        username: 'super_admin',
        firstName: adminActorName,
        role: 'super_admin',
        createdAt: '',
      };
    }
    return ownerProfile || null;
  }, [adminAuthenticated, adminActorName, workspace, ownerProfile]);

  const currentOwnerShop = useMemo(
    () => (ownerShopId ? shops.find((s) => s.id === ownerShopId) : undefined),
    [shops, ownerShopId],
  );

  const scopeKey = `${ownerProfile?.id || 'guest'}:${currentOwnerShop?.id || 'no-shop'}`;

  const pushToast = useCallback((type: ToastMessage['type'], message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, {id, type, message}]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshPublicBootstrap = useCallback(async () => {
    try {
      type BootstrapPayload = {
        shopTypes: ShopTypeConfig[];
        plans: SubscriptionPlan[];
        shops: Shop[];
        categories: Category[];
        products: Product[];
        shippingMethods: ShippingMethod[];
        deliveryZones: DeliveryZone[];
        banners: Banner[];
        systemSettings?: SystemSettings;
      };
      let data: BootstrapPayload | null = null;
      let lastStatus = 0;
      let lastWasNonJson = false;

      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const res = await fetch('/api/public/bootstrap', {cache: 'no-store'});
          lastStatus = res.status;
          const contentType = (res.headers.get('content-type') || '').toLowerCase();
          lastWasNonJson = !contentType.includes('application/json');

          if (res.ok && !lastWasNonJson) {
            data = (await res.json()) as BootstrapPayload;
            break;
          }

          // Transient warmup HTML or 405/502/503/504 during container cold-start / restart:
          // wait briefly for /api/health before concluding the backend is absent.
          if (attempt < 3) {
            const healthy = await waitForBackendHealth(1800);
            if (healthy) continue;
          }
        } catch {
          if (attempt < 3) {
            await waitForBackendHealth(1500);
          }
        }
      }

      if (!data) {
        if (lastStatus === 404 || lastStatus === 405 || lastStatus >= 500 || lastStatus === 401 || lastStatus === 403 || lastWasNonJson) {
          setBackendUnavailable(true);
          setBackendErrorStatus(lastStatus || null);
          if (lastStatus === 401 || lastStatus === 403) {
            setBackendErrorHint(
              'Vercel Deployment Protection កំពុងបិទសិទ្ធិចូលប្រើ /api/*។ សូមចូល Vercel Project Settings → Deployment Protection ហើយបិទ Vercel Authentication ដើម្បីឱ្យ Telegram Mini App និងអតិថិជនអាចប្រើប្រាស់បាន។',
            );
          } else if (lastStatus >= 500) {
            setBackendErrorHint(
              `Serverless API មានបញ្ហា (HTTP ${lastStatus})។ សូមពិនិត្យ Vercel Function Logs និង Environment Variables (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) រួច Redeploy។`,
            );
          } else {
            setBackendErrorHint(
              `តំណភ្ជាប់នេះកំពុងបើកជា Static Preview ដោយគ្មាន Backend API (HTTP ${lastStatus || 'HTML'})។ សូមបើកតាម Vercel URL (ដែលបាន Redeploy ជាមួយ api/index.js), AI Studio Dev Preview ឬ Cloud Run ដើម្បីឱ្យ Telegram Mini App និង /api/* ដំណើរការ 100%។`,
            );
          }
        }
        throw new Error(`Bootstrap failed (${lastStatus || 'network'})`);
      }

      setBackendUnavailable(false);
      setBackendErrorStatus(null);
      setBackendErrorHint(null);
      setShopTypes(data.shopTypes || []);
      setPlans(data.plans || []);
      setShops(data.shops || []);
      setCategories(data.categories || []);
      setProducts(data.products || []);
      setShippingMethods(data.shippingMethods || []);
      setDeliveryZones(data.deliveryZones || []);
      setBanners(data.banners || []);
      if (data.systemSettings) setSystemSettings(data.systemSettings);

      if (data.shops?.length) {
        setActiveStoreSlug((prev) =>
          data.shops.some((s) => s.slug === prev) ? prev : data.shops[0].slug,
        );
      }
      await cachePublicCatalog(data.shops || [], data.products || [], data.categories || []).catch(() => {});
    } catch {
      const cached = await loadCachedCatalog().catch(() => null);
      if (cached && cached.shops.length > 0) {
        setShops(cached.shops);
        setProducts(cached.products);
        setCategories(cached.categories);
      }
    } finally {
      setBootstrapLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPublicBootstrap();
  }, [refreshPublicBootstrap]);

  // Auto-recover if the backend was momentarily warming up or restarting
  useEffect(() => {
    if (!backendUnavailable || !isOnline) return;
    let active = true;
    let checks = 0;
    const timer = setInterval(async () => {
      if (!active) return;
      checks += 1;
      try {
        const res = await fetch('/api/health', {cache: 'no-store'});
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && ct.includes('application/json')) {
          const parsed = (await res.json()) as {ok?: boolean};
          if (parsed.ok && active) {
            void refreshPublicBootstrap();
            return;
          }
        }
      } catch {
        // Still unavailable
      }
      if (checks >= 8) {
        clearInterval(timer);
      }
    }, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [backendUnavailable, isOnline, refreshPublicBootstrap]);

  // Hydrate IndexedDB drafts/cart/outbox when scopeKey changes
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [savedCart, drafts, outbox, lastSync] = await Promise.all([
          loadCartItems(),
          loadProductDrafts(scopeKey),
          loadSyncOperations(scopeKey),
          getLastSyncTimestamp(scopeKey),
        ]);
        if (currentOwnerShop) {
          const shopOrders = orders.filter((o) => o.shopId === currentOwnerShop.id);
          await cacheScopedOrders(scopeKey, shopOrders);
        }
        if (!active) return;
        setCart(savedCart);
        setOfflineDrafts(drafts);
        setSyncOutbox(outbox);
        setLastSyncedAt(lastSync);
      } catch {
        // Ignore IndexedDB unavailability
      }
    })();
    return () => {
      active = false;
    };
  }, [scopeKey, currentOwnerShop, orders]);

  const hydrateOwnerWorkspace = useCallback(
    async (token?: string | null): Promise<boolean> => {
      try {
        const res = await fetch('/api/owner/workspace', {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: buildAuthHeaders(token ?? ownerBearerTokenRef.current),
        });
        if (!res.ok) return false;
        const data = (await res.json()) as {
          profile: Profile;
          shop: Shop;
          categories: Category[];
          products: Product[];
          stockMovements: StockMovement[];
          customers: Customer[];
          shippingMethods: ShippingMethod[];
          deliveryZones: DeliveryZone[];
          coupons: Coupon[];
          banners: Banner[];
          orders: Order[];
          notifications: NotificationItem[];
          subscription: Subscription | null;
          platformPayments: PlatformPayment[];
          tickets: SupportTicket[];
        };

        ownerAuthenticatedRef.current = true;
        setOwnerAuthenticated(true);
        setOwnerProfile(data.profile);
        setOwnerShopId(data.shop.id);
        setShops((prev) =>
          prev.some((s) => s.id === data.shop.id)
            ? prev.map((s) => (s.id === data.shop.id ? data.shop : s))
            : [data.shop, ...prev],
        );
        setCategories((prev) => [
          ...prev.filter((c) => c.shopId !== data.shop.id),
          ...(data.categories || []),
        ]);
        setProducts((prev) => [
          ...prev.filter((p) => p.shopId !== data.shop.id),
          ...(data.products || []),
        ]);
        setShippingMethods((prev) => [
          ...prev.filter((m) => m.shopId !== data.shop.id),
          ...(data.shippingMethods || []),
        ]);
        setDeliveryZones((prev) => [
          ...prev.filter((z) => z.shopId !== data.shop.id),
          ...(data.deliveryZones || []),
        ]);
        setBanners((prev) => [
          ...prev.filter((b) => b.shopId !== data.shop.id),
          ...(data.banners || []),
        ]);
        setStockMovements(data.stockMovements || []);
        setCustomers(data.customers || []);
        setCoupons(data.coupons || []);
        setOrders(data.orders || []);
        setNotifications(data.notifications || []);
        setPlatformPayments(data.platformPayments || []);
        setTickets(data.tickets || []);
        if (data.subscription) {
          setSubscriptions([data.subscription]);
        }
        setActiveStoreSlug(data.shop.slug);
        return true;
      } catch {
        return false;
      }
    },
    [buildAuthHeaders],
  );

  const hydrateAdminConsole = useCallback(
    async (token?: string | null): Promise<boolean> => {
      try {
        const res = await fetch('/api/admin/console-data', {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: buildAuthHeaders(token ?? adminBearerTokenRef.current),
        });
        if (!res.ok) return false;
        const data = (await res.json()) as {
          profiles: Profile[];
          shops: Shop[];
          shopTypes: ShopTypeConfig[];
          plans: SubscriptionPlan[];
          subscriptions: Subscription[];
          platformPayments: PlatformPayment[];
          tickets: SupportTicket[];
          adminLogs: AdminLog[];
          systemSettings: SystemSettings;
        };
        adminAuthenticatedRef.current = true;
        setAdminAuthenticated(true);
        setProfiles(data.profiles || []);
        setShops(data.shops || []);
        setShopTypes(data.shopTypes || []);
        setPlans(data.plans || []);
        setSubscriptions(data.subscriptions || []);
        setPlatformPayments(data.platformPayments || []);
        setTickets(data.tickets || []);
        setAdminLogs(data.adminLogs || []);
        if (data.systemSettings) setSystemSettings(data.systemSettings);
        const usedToken = token ?? adminBearerTokenRef.current;
        fetch('/api/admin/storage/status', {
          cache: 'no-store',
          credentials: 'same-origin',
          headers: buildAuthHeaders(usedToken),
        })
          .then((r) => (r.ok ? (r.json() as Promise<StorageDiagnostics & {ok?: boolean}>) : null))
          .then((diag) => {
            if (diag) setStorageStatus(diag);
          })
          .catch(() => {});
        return true;
      } catch {
        return false;
      }
    },
    [buildAuthHeaders],
  );

  // Real Server-Backed Sync Engine Runner
  const triggerSyncNow = useCallback(async () => {
    if (!isOnline || isSyncing || !ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const ops = await loadSyncOperations(scopeKey);
    const pendingCount = ops.filter((o) => o.status === 'pending' || o.status === 'failed').length;
    if (pendingCount === 0) return;

    setIsSyncing(true);
    try {
      const {updated, syncedAt} = await runSyncQueue(
        ops,
        scopeKey,
        {
          isOnline,
          commitOperationToServer: async (op) => {
            if (op.entityType === 'product' && op.operation === 'upsert') {
              const incoming = op.payload as unknown as Product;
              const res = await fetch('/api/owner/products', {
                method: 'POST',
                credentials: 'same-origin',
                headers: buildAuthHeaders(token, true),
                body: JSON.stringify({product: incoming, baseVersion: op.baseVersion}),
              });
              const data = (await res.json().catch(() => ({}))) as {
                ok?: boolean;
                product?: Product;
                error?: string;
                serverSnapshot?: Record<string, unknown>;
              };
              if (res.status === 409) {
                return {
                  ok: false,
                  conflict: true,
                  serverSnapshot: data.serverSnapshot,
                  errorMessage: data.error || 'Version conflict detected on server.',
                };
              }
              if (!res.ok || !data.product) {
                return {ok: false, errorMessage: data.error || 'Failed to sync product.'};
              }
              setProducts((prev) =>
                prev.some((p) => p.id === data.product!.id)
                  ? prev.map((p) => (p.id === data.product!.id ? data.product! : p))
                  : [data.product!, ...prev],
              );
              await removeProductDraft(incoming.id).catch(() => {});
              setOfflineDrafts((prev) => prev.filter((d) => d.id !== incoming.id));
              return {ok: true};
            }

            if (op.entityType === 'product' && op.operation === 'archive') {
              const res = await fetch(`/api/owner/products/${encodeURIComponent(op.entityId)}/archive`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: buildAuthHeaders(token),
              });
              const data = (await res.json().catch(() => ({}))) as {product?: Product; error?: string};
              if (!res.ok) {
                return {ok: false, errorMessage: data.error || 'Archive sync failed.'};
              }
              if (data.product) {
                setProducts((prev) => prev.map((p) => (p.id === data.product!.id ? data.product! : p)));
              }
              return {ok: true};
            }

            return {ok: true};
          },
        },
        processedIdempotencyKeysRef.current,
      );
      setSyncOutbox(updated);
      if (syncedAt) {
        setLastSyncedAt(syncedAt);
        pushToast('success', 'Offline changes synchronized with server.');
      }
      if (updated.some((o) => o.status === 'conflict')) {
        pushToast('error', 'Sync conflict detected. Please review pending conflicts.');
      }
    } finally {
      setIsSyncing(false);
    }
  }, [isOnline, isSyncing, scopeKey, pushToast, buildAuthHeaders]);

  useEffect(() => {
    if (isOnline && ownerAuthenticated) {
      void triggerSyncNow();
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && isOnline && ownerAuthenticated) {
        void triggerSyncNow();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    const interval = setInterval(() => {
      if (isOnline && ownerAuthenticated) {
        void triggerSyncNow();
      }
    }, 10000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(interval);
    };
  }, [isOnline, ownerAuthenticated, triggerSyncNow]);

  const resolveSyncConflict = async (opId: string, resolution: 'keep_local' | 'accept_server') => {
    const op = syncOutbox.find((o) => o.id === opId);
    const token = ownerBearerTokenRef.current;
    if (!op) return;

    if (resolution === 'keep_local' && op.entityType === 'product' && ownerAuthenticatedRef.current) {
      const incoming = op.payload as unknown as Product;
      const serverSnap = op.conflictServerSnapshot as Partial<Product> | undefined;
      const nextBaseVersion = typeof serverSnap?.version === 'number' ? serverSnap.version : incoming.version;
      const res = await fetch('/api/owner/products', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildAuthHeaders(token, true),
        body: JSON.stringify({
          product: {...incoming, version: nextBaseVersion},
          baseVersion: nextBaseVersion,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {product?: Product; error?: string};
      if (!res.ok || !data.product) {
        pushToast('error', data.error || 'Could not resolve conflict on server.');
        return;
      }
      setProducts((prev) => prev.map((p) => (p.id === data.product!.id ? data.product! : p)));
      await removeProductDraft(incoming.id).catch(() => {});
      setOfflineDrafts((prev) => prev.filter((d) => d.id !== incoming.id));
      pushToast('success', 'Local edits confirmed; server stock preserved.');
    } else {
      await removeProductDraft(op.entityId).catch(() => {});
      setOfflineDrafts((prev) => prev.filter((d) => d.id !== op.entityId));
      if (op.conflictServerSnapshot) {
        const snap = op.conflictServerSnapshot as unknown as Product;
        setProducts((prev) => prev.map((p) => (p.id === snap.id ? snap : p)));
      }
      pushToast('info', 'Accepted server version and discarded conflicting draft.');
    }

    await deleteSyncOperation(opId);
    setSyncOutbox((prev) => prev.filter((o) => o.id !== opId));
  };

  // Owner Authentication Actions
  const loginShopOwner: AppContextValue['loginShopOwner'] = async (username, passcode) => {
    const result = await fetchApiJson<{
      ok?: boolean;
      token?: string;
      profile?: Profile;
      shop?: Shop;
      error?: string;
    }>('/api/owner/auth/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({username, passcode}),
    });
    if (!result.ok || !result.data.token) {
      return {ok: false, error: result.data.error || 'Invalid credentials.'};
    }
    ownerAuthenticatedRef.current = true;
    setOwnerAuthenticated(true);
    ownerBearerTokenRef.current = result.data.token;
    setOwnerRecoveryCode(null);
    await hydrateOwnerWorkspace(result.data.token);
    pushToast('success', `Signed in as @${result.data.profile?.username || username}.`);
    return {ok: true};
  };

  const authenticateTelegramWebApp: AppContextValue['authenticateTelegramWebApp'] = async (
    initData,
    options,
  ) => {
    const result = await fetchApiJson<{
      ok?: boolean;
      token?: string;
      shop?: Shop;
      isNewShop?: boolean;
      alreadyBound?: boolean;
      user?: {id: string; username?: string; firstName: string; lastName?: string};
      code?: string;
      error?: string;
    }>('/api/owner/auth/telegram-webapp', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        initData,
        checkOnly: options?.checkOnly === true,
        shopTypeSlug: options?.shopTypeSlug,
      }),
    });
    const data = result.data;
    if (!result.ok) {
      return {
        ok: false,
        code: data.code,
        status: result.status,
        error: data.error || 'Telegram WebApp verification failed.',
      };
    }
    if (options?.checkOnly && !data.alreadyBound) {
      return {
        ok: true,
        alreadyBound: false,
        user: data.user,
      };
    }
    if (!data.token) {
      return {ok: false, error: data.error || 'Telegram WebApp verification failed.'};
    }
    ownerAuthenticatedRef.current = true;
    setOwnerAuthenticated(true);
    ownerBearerTokenRef.current = data.token;
    await Promise.all([
      hydrateOwnerWorkspace(data.token),
      refreshPublicBootstrap(),
    ]);
    pushToast(
      'success',
      data.isNewShop
        ? `Shop "${data.shop?.name.en}" auto-created!`
        : `Welcome back to ${data.shop?.name.en}!`,
    );
    return {
      ok: true,
      shop: data.shop,
      isNewShop: data.isNewShop,
      alreadyBound: data.alreadyBound,
      user: data.user,
    };
  };

  const autoContinueWithTelegram: AppContextValue['autoContinueWithTelegram'] = async (override) => {
    const tgWebApp = (
      window as Window & {
        Telegram?: {
          WebApp?: {
            ready?: () => void;
            expand?: () => void;
            initData?: string;
            initDataUnsafe?: {
              user?: {
                id?: number | string;
                username?: string;
                first_name?: string;
                last_name?: string;
              };
            };
          };
        };
      }
    ).Telegram?.WebApp;
    tgWebApp?.ready?.();
    tgWebApp?.expand?.();

    // If genuine Telegram Mini App signed initData is present, verify cryptographically first.
    const signedInitData = override?.initData || tgWebApp?.initData;
    if (signedInitData) {
      const tgRes = await authenticateTelegramWebApp(signedInitData, {
        shopTypeSlug: override?.shopTypeSlug,
      });
      if (tgRes.ok && tgRes.shop) {
        return {ok: true, shop: tgRes.shop, isNewShop: tgRes.isNewShop ?? true};
      }
      // Only fall back to manual auto-create-shop when server has no TELEGRAM_BOT_TOKEN set.
      // Any other error (e.g. Supabase 503 or expired/invalid signature) should surface directly.
      if (tgRes.code !== 'TELEGRAM_BOT_TOKEN_MISSING') {
        const msg = tgRes.error || 'Telegram Mini App verification failed.';
        pushToast('error', msg);
        return {ok: false, error: msg};
      }
    }

    let tgUser = tgWebApp?.initDataUnsafe?.user;
    if (!tgUser?.id && signedInitData) {
      try {
        const initParams = new URLSearchParams(signedInitData);
        const userJson = initParams.get('user');
        if (userJson) {
          tgUser = JSON.parse(userJson) as typeof tgUser;
        }
      } catch {
        // Ignore malformed initData
      }
    }
    const resolvedTgId = override?.telegramUserId || (tgUser?.id ? String(tgUser.id) : undefined);
    const resolvedUsername =
      override?.username ||
      tgUser?.username ||
      (resolvedTgId ? `tg_${resolvedTgId}` : undefined);

    const payload = {
      telegramUserId: resolvedTgId,
      username: resolvedUsername,
      firstName: override?.firstName || tgUser?.first_name,
      lastName: override?.lastName || tgUser?.last_name,
      phone: override?.phone,
      passcode: override?.passcode,
      shopTypeSlug: override?.shopTypeSlug,
    };

    const result = await fetchApiJson<{
      ok?: boolean;
      token?: string;
      profile?: Profile;
      shop?: Shop;
      recoveryCode?: string;
      isNewShop?: boolean;
      error?: string;
    }>('/api/owner/auth/auto-create-shop', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });

    const data = result.data;
    if (!result.ok || !data.token || !data.shop || !data.profile) {
      const msg = data.error || `Could not auto-create shop (${result.status || 'network'}).`;
      pushToast('error', msg);
      return {ok: false, error: msg};
    }

    ownerAuthenticatedRef.current = true;
    setOwnerAuthenticated(true);
    ownerBearerTokenRef.current = data.token;
    setOwnerProfile(data.profile);
    setOwnerShopId(data.shop.id);
    setOwnerRecoveryCode(data.recoveryCode || null);
    setShops((prev) =>
      prev.some((s) => s.id === data.shop!.id)
        ? prev.map((s) => (s.id === data.shop!.id ? data.shop! : s))
        : [data.shop!, ...prev],
    );
    setActiveStoreSlug(data.shop.slug);

    try {
      await Promise.all([
        hydrateOwnerWorkspace(data.token),
        refreshPublicBootstrap(),
      ]);
    } catch {
      // Shop is already created and active; secondary refresh errors are non-fatal.
    }

    pushToast('success', `Shop "${data.shop.name.en}" auto-created!`);
    return {
      ok: true,
      profile: data.profile,
      shop: data.shop,
      recoveryCode: data.recoveryCode,
      isNewShop: true,
    };
  };

  const createShopFromWizard: AppContextValue['createShopFromWizard'] = async (shopInput, ownerMeta) => {
    if (!isOnline) {
      return {ok: false, error: 'Creating a shop requires an online connection for slug verification.'};
    }
    const result = await fetchApiJson<{
      ok?: boolean;
      token?: string;
      shop?: Shop;
      error?: string;
    }>('/api/owner/auth/create-shop-wizard', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        ...ownerMeta,
        shop: shopInput,
      }),
    });
    const data = result.data;
    if (!result.ok || !data.token || !data.shop) {
      return {ok: false, error: data.error || 'Could not publish shop.'};
    }
    ownerAuthenticatedRef.current = true;
    setOwnerAuthenticated(true);
    ownerBearerTokenRef.current = data.token;
    setOwnerRecoveryCode(null);
    await Promise.all([
      hydrateOwnerWorkspace(data.token),
      refreshPublicBootstrap(),
    ]);
    pushToast('success', 'Shop published successfully!');
    return {ok: true, shop: data.shop};
  };

  const changeOwnerPassword: AppContextValue['changeOwnerPassword'] = async (
    currentPasscode,
    newPasscode,
  ) => {
    if (!ownerAuthenticatedRef.current) return {ok: false, error: 'Owner authentication required.'};
    const token = ownerBearerTokenRef.current;
    try {
      const res = await fetch('/api/owner/auth/change-password', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildAuthHeaders(token, true),
        body: JSON.stringify({currentPasscode, newPasscode}),
      });
      const data = (await res.json()) as {ok?: boolean; error?: string};
      if (!res.ok) return {ok: false, error: data.error || 'Could not update passcode.'};
      setOwnerRecoveryCode(null);
      pushToast('success', 'Owner access passcode updated.');
      return {ok: true};
    } catch {
      return {ok: false, error: 'Unable to reach server.'};
    }
  };

  const logoutShopOwner = async (returnToHub = true) => {
    const token = ownerBearerTokenRef.current;
    await fetch('/api/owner/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token),
    }).catch(() => {});
    await clearPrivateScopedData(scopeKey).catch(() => {});
    ownerAuthenticatedRef.current = false;
    setOwnerAuthenticated(false);
    ownerBearerTokenRef.current = null;
    setOwnerProfile(null);
    setOwnerShopId(null);
    setOwnerRecoveryCode(null);
    setOrders([]);
    setCustomers([]);
    setNotifications([]);
    setTickets([]);
    setStockMovements([]);
    setCoupons([]);
    setPlatformPayments([]);
    setSubscriptions([]);
    await refreshPublicBootstrap();
    if (returnToHub) {
      if (window.location.hash === '#/owner' || window.location.hash === '#/onboarding') {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      setWorkspace('hub');
    }
    pushToast('info', 'Signed out and cleared local private owner cache.');
  };

  // Cart Operations (Single-shop enforcement)
  const addToCart = async (item: CartItem) => {
    if (cart.length > 0 && cart[0].shopId !== item.shopId) {
      setPendingCartAddition(item);
      return;
    }
    const next = [...cart];
    const idx = next.findIndex((c) => c.id === item.id);
    if (idx >= 0) {
      const targetQty = Math.min(item.maxStock, next[idx].quantity + item.quantity);
      next[idx] = {...next[idx], quantity: targetQty};
    } else {
      next.push({...item, quantity: Math.min(item.maxStock, item.quantity)});
    }
    setCart(next);
    await saveCartItems(next).catch(() => {});
    pushToast('success', 'Added to cart.');
  };

  const confirmCartShopSwitch = async () => {
    if (!pendingCartAddition) return;
    const next = [pendingCartAddition];
    setCart(next);
    await saveCartItems(next).catch(() => {});
    setPendingCartAddition(null);
    pushToast('info', 'Started a fresh cart for this shop.');
  };

  const dismissCartShopSwitch = () => setPendingCartAddition(null);

  const updateCartQuantity = async (itemId: string, quantity: number) => {
    const next =
      quantity <= 0
        ? cart.filter((c) => c.id !== itemId)
        : cart.map((c) => (c.id === itemId ? {...c, quantity: Math.min(c.maxStock, quantity)} : c));
    setCart(next);
    await saveCartItems(next).catch(() => {});
  };

  const removeFromCart = async (itemId: string) => {
    const next = cart.filter((c) => c.id !== itemId);
    setCart(next);
    await saveCartItems(next).catch(() => {});
  };

  const clearCart = async () => {
    setCart([]);
    await clearCartItems().catch(() => {});
  };

  const cartConflictShopName = useMemo(() => {
    if (!pendingCartAddition || cart.length === 0) return null;
    const oldShop = shops.find((s) => s.id === cart[0].shopId);
    return oldShop ? oldShop.name.en : 'another shop';
  }, [pendingCartAddition, cart, shops]);

  // Owner Shop & Catalog Operations
  const updateShop: AppContextValue['updateShop'] = async (_shopId, patch) => {
    if (!ownerAuthenticatedRef.current) return {ok: false, error: 'Owner authentication required.'};
    const token = ownerBearerTokenRef.current;
    try {
      const res = await fetch('/api/owner/shop', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: buildAuthHeaders(token, true),
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as {ok?: boolean; shop?: Shop; error?: string};
      if (!res.ok || !data.shop) {
        return {ok: false, error: data.error || 'Could not update shop.'};
      }
      setShops((prev) => prev.map((s) => (s.id === data.shop!.id ? data.shop! : s)));
      setActiveStoreSlug(data.shop.slug);
      pushToast('success', 'Shop settings saved.');
      return {ok: true};
    } catch {
      return {ok: false, error: 'Unable to reach server.'};
    }
  };

  const saveProduct: AppContextValue['saveProduct'] = async (product, forceOfflineDraft = false) => {
    if (!isOnline || forceOfflineDraft || product.status === 'draft') {
      await saveProductDraft(scopeKey, product);
      setOfflineDrafts((prev) => {
        const exists = prev.some((d) => d.id === product.id);
        return exists ? prev.map((d) => (d.id === product.id ? product : d)) : [product, ...prev];
      });
      if (!isOnline && product.status !== 'draft') {
        const op: SyncOperation = {
          id: `op-${Date.now()}`,
          idempotencyId: `idem-${crypto.randomUUID()}`,
          scopeKey,
          entityType: 'product',
          entityId: product.id,
          operation: 'upsert',
          payload: product as unknown as Record<string, unknown>,
          baseVersion: product.version,
          status: 'pending',
          retryCount: 0,
          nextRetryAt: Date.now(),
          createdAt: new Date().toISOString(),
        };
        await putSyncOperation(op);
        setSyncOutbox((prev) => [...prev, op]);
        pushToast('info', 'Offline: Product change queued in sync outbox.');
        return {ok: true};
      }
      if (forceOfflineDraft || !isOnline) {
        pushToast('info', 'Product draft saved locally in IndexedDB.');
        return {ok: true};
      }
    }

    if (!ownerAuthenticatedRef.current) {
      pushToast('error', 'Owner authentication required.');
      return {ok: false, error: 'Owner authentication required.'};
    }
    const token = ownerBearerTokenRef.current;

    const res = await fetch('/api/owner/products', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify({product, baseVersion: product.version}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      product?: Product;
      error?: string;
      serverSnapshot?: Record<string, unknown>;
    };

    if (res.status === 409) {
      const op: SyncOperation = {
        id: `op-${Date.now()}`,
        idempotencyId: `idem-${crypto.randomUUID()}`,
        scopeKey,
        entityType: 'product',
        entityId: product.id,
        operation: 'upsert',
        payload: product as unknown as Record<string, unknown>,
        baseVersion: product.version,
        status: 'conflict',
        retryCount: 0,
        nextRetryAt: Date.now(),
        errorMessage: data.error || 'Version conflict detected.',
        conflictServerSnapshot: data.serverSnapshot,
        createdAt: new Date().toISOString(),
      };
      await putSyncOperation(op);
      setSyncOutbox((prev) => [...prev, op]);
      pushToast('error', data.error || 'Version conflict detected.');
      return {ok: false, error: data.error};
    }

    if (!res.ok || !data.product) {
      pushToast('error', data.error || 'Failed to save product.');
      return {ok: false, error: data.error};
    }

    setProducts((prev) =>
      prev.some((p) => p.id === data.product!.id)
        ? prev.map((p) => (p.id === data.product!.id ? data.product! : p))
        : [data.product!, ...prev],
    );
    await removeProductDraft(product.id).catch(() => {});
    setOfflineDrafts((prev) => prev.filter((d) => d.id !== product.id));
    pushToast('success', 'Product saved.');
    return {ok: true};
  };

  const archiveProduct = async (productId: string) => {
    if (!isOnline) {
      const target = products.find((p) => p.id === productId);
      const op: SyncOperation = {
        id: `op-${Date.now()}`,
        idempotencyId: `idem-${crypto.randomUUID()}`,
        scopeKey,
        entityType: 'product',
        entityId: productId,
        operation: 'archive',
        payload: {productId},
        baseVersion: target?.version || 1,
        status: 'pending',
        retryCount: 0,
        nextRetryAt: Date.now(),
        createdAt: new Date().toISOString(),
      };
      await putSyncOperation(op);
      setSyncOutbox((prev) => [...prev, op]);
      pushToast('info', 'Offline: Archive operation queued for sync.');
      return;
    }

    if (!ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const res = await fetch(`/api/owner/products/${encodeURIComponent(productId)}/archive`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token),
    });
    const data = (await res.json().catch(() => ({}))) as {product?: Product; error?: string};
    if (!res.ok || !data.product) {
      pushToast('error', data.error || 'Failed to archive product.');
      return;
    }
    setProducts((prev) => prev.map((p) => (p.id === data.product!.id ? data.product! : p)));
    pushToast('info', 'Product archived (preserved for order history integrity).');
  };

  const duplicateProduct = async (productId: string) => {
    if (!ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const res = await fetch(`/api/owner/products/${encodeURIComponent(productId)}/duplicate`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token),
    });
    const data = (await res.json().catch(() => ({}))) as {product?: Product; error?: string};
    if (!res.ok || !data.product) {
      pushToast('error', data.error || 'Could not duplicate product.');
      return;
    }
    setProducts((prev) => [data.product!, ...prev]);
    pushToast('success', 'Product duplicated as draft.');
  };

  const adjustStock: AppContextValue['adjustStock'] = async (params) => {
    if (!isOnline) {
      return {ok: false, error: 'Official stock adjustments require an online connection.'};
    }
    if (!ownerAuthenticatedRef.current) return {ok: false, error: 'Owner authentication required.'};
    const token = ownerBearerTokenRef.current;

    try {
      const res = await fetch('/api/owner/inventory/adjust', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildAuthHeaders(token, true),
        body: JSON.stringify({
          productId: params.productId,
          variantId: params.variantId,
          delta: params.delta,
          movementType: params.movementType,
          reference: params.reference,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        product?: Product;
        movement?: StockMovement;
        error?: string;
      };
      if (!res.ok || !data.product) {
        return {ok: false, error: data.error || 'Stock adjustment failed.'};
      }
      setProducts((prev) => prev.map((p) => (p.id === data.product!.id ? data.product! : p)));
      if (data.movement) {
        setStockMovements((prev) => [data.movement!, ...prev]);
      }
      pushToast('success', 'Inventory adjusted and logged.');
      return {ok: true};
    } catch {
      return {ok: false, error: 'Unable to reach server.'};
    }
  };

  const saveCategory = async (cat: Category) => {
    if (!ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const res = await fetch('/api/owner/categories', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify(cat),
    });
    const data = (await res.json().catch(() => ({}))) as {category?: Category; error?: string};
    if (!res.ok || !data.category) {
      pushToast('error', data.error || 'Could not save category.');
      return;
    }
    setCategories((prev) =>
      prev.some((c) => c.id === data.category!.id)
        ? prev.map((c) => (c.id === data.category!.id ? data.category! : c))
        : [...prev, data.category!],
    );
    pushToast('success', 'Category saved.');
  };

  const deleteCategory = async (id: string) => {
    if (!ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const res = await fetch(`/api/owner/categories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token),
    });
    if (!res.ok) {
      pushToast('error', 'Could not delete category.');
      return;
    }
    setCategories((prev) => prev.filter((c) => c.id !== id));
    pushToast('info', 'Category removed.');
  };

  const saveCoupon = async (coupon: Coupon) => {
    if (!ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const res = await fetch('/api/owner/coupons', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify(coupon),
    });
    const data = (await res.json().catch(() => ({}))) as {coupon?: Coupon; error?: string};
    if (!res.ok || !data.coupon) {
      pushToast('error', data.error || 'Could not save coupon.');
      return;
    }
    setCoupons((prev) =>
      prev.some((c) => c.id === data.coupon!.id)
        ? prev.map((c) => (c.id === data.coupon!.id ? data.coupon! : c))
        : [...prev, data.coupon!],
    );
    pushToast('success', 'Coupon saved.');
  };

  const saveShippingMethod = async (method: ShippingMethod) => {
    if (!ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const res = await fetch('/api/owner/shipping-methods', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify(method),
    });
    const data = (await res.json().catch(() => ({}))) as {shippingMethod?: ShippingMethod; error?: string};
    if (!res.ok || !data.shippingMethod) {
      pushToast('error', data.error || 'Could not save shipping method.');
      return;
    }
    setShippingMethods((prev) =>
      prev.some((m) => m.id === data.shippingMethod!.id)
        ? prev.map((m) => (m.id === data.shippingMethod!.id ? data.shippingMethod! : m))
        : [...prev, data.shippingMethod!],
    );
    pushToast('success', 'Shipping method saved.');
  };

  const saveDeliveryZone = async (zone: DeliveryZone) => {
    if (!ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const res = await fetch('/api/owner/delivery-zones', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify(zone),
    });
    const data = (await res.json().catch(() => ({}))) as {deliveryZone?: DeliveryZone; error?: string};
    if (!res.ok || !data.deliveryZone) {
      pushToast('error', data.error || 'Could not save delivery zone.');
      return;
    }
    setDeliveryZones((prev) =>
      prev.some((z) => z.id === data.deliveryZone!.id)
        ? prev.map((z) => (z.id === data.deliveryZone!.id ? data.deliveryZone! : z))
        : [...prev, data.deliveryZone!],
    );
    pushToast('success', 'Delivery zone saved.');
  };

  const saveBanner = async (banner: Banner) => {
    if (!ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const res = await fetch('/api/owner/banners', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify(banner),
    });
    const data = (await res.json().catch(() => ({}))) as {banner?: Banner; error?: string};
    if (!res.ok || !data.banner) {
      pushToast('error', data.error || 'Could not save banner.');
      return;
    }
    setBanners((prev) =>
      prev.some((b) => b.id === data.banner!.id)
        ? prev.map((b) => (b.id === data.banner!.id ? data.banner! : b))
        : [...prev, data.banner!],
    );
    pushToast('success', 'Banner saved.');
  };

  // Public Storefront Checkout & Tracking
  const validateCouponPublic: AppContextValue['validateCouponPublic'] = async (shopId, code, subtotal) => {
    try {
      const res = await fetch('/api/public/coupons/validate', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({shopId, code, subtotal}),
      });
      return (await res.json()) as {valid: boolean; discountAmount: number; code?: string; error?: string};
    } catch {
      return {valid: false, discountAmount: 0, error: 'Unable to validate coupon.'};
    }
  };

  const submitGuestOrder: AppContextValue['submitGuestOrder'] = async (input) => {
    if (!isOnline) {
      return {ok: false, error: 'Order placement requires an active internet connection to verify stock and pricing.'};
    }
    const shopCart = cart.filter((c) => c.shopId === input.shopId);
    if (shopCart.length === 0) {
      return {ok: false, error: 'Your cart is empty.'};
    }

    const result = await fetchApiJson<{ok?: boolean; order?: Order; error?: string}>(
      '/api/public/orders',
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          ...input,
          items: shopCart.map((c) => ({
            productId: c.productId,
            variantId: c.variantId,
            quantity: c.quantity,
          })),
        }),
      },
    );
    const data = result.data;
    if (!result.ok || !data.order) {
      return {ok: false, error: data.error || 'Order submission failed.'};
    }
    setSharedOrder(data.order);
    if (ownerAuthenticatedRef.current && ownerShopId === input.shopId) {
      await hydrateOwnerWorkspace(ownerBearerTokenRef.current);
    } else {
      await refreshPublicBootstrap();
    }
    await clearCart();
    return {ok: true, order: data.order};
  };

  const fetchSharedOrderByToken = useCallback(
    async (shopSlug: string, orderNumber: string, token: string): Promise<Order | null> => {
      if (!shopSlug || !orderNumber || !token) return null;
      setSharedOrderLoading(true);
      try {
        const params = new URLSearchParams({shopSlug, orderNumber, token});
        const res = await fetch(`/api/public/orders/by-token?${params.toString()}`);
        if (!res.ok) {
          setSharedOrder(null);
          return null;
        }
        const data = (await res.json()) as {ok?: boolean; order?: Order; shop?: Shop};
        if (data.shop) {
          setShops((prev) =>
            prev.some((s) => s.id === data.shop!.id)
              ? prev.map((s) => (s.id === data.shop!.id ? data.shop! : s))
              : [data.shop!, ...prev],
          );
        }
        if (data.order) {
          setSharedOrder(data.order);
          return data.order;
        }
        return null;
      } catch {
        return null;
      } finally {
        setSharedOrderLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (sharedOrderRef?.shopSlug && sharedOrderRef.orderNumber && sharedOrderRef.token) {
      void fetchSharedOrderByToken(
        sharedOrderRef.shopSlug,
        sharedOrderRef.orderNumber,
        sharedOrderRef.token,
      );
    } else {
      setSharedOrder(null);
    }
  }, [sharedOrderRef, fetchSharedOrderByToken]);

  const uploadOrderReceipt: AppContextValue['uploadOrderReceipt'] = async (
    shopSlug,
    orderNumber,
    token,
    receiptImageData,
  ) => {
    const result = await fetchApiJson<{ok?: boolean; order?: Order; error?: string}>(
      '/api/public/orders/upload-receipt',
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({shopSlug, orderNumber, token, receiptImageData}),
      },
    );
    const data = result.data;
    if (!result.ok || !data.order) {
      pushToast('error', data.error || 'Could not upload receipt.');
      return {ok: false, error: data.error};
    }
    setSharedOrder(data.order);
    if (ownerAuthenticatedRef.current && ownerShopId === data.order.shopId) {
      setOrders((prev) => prev.map((o) => (o.id === data.order!.id ? data.order! : o)));
    }
    pushToast('success', 'Receipt uploaded! Pending shop owner verification.');
    return {ok: true};
  };

  const trackOrderPublic: AppContextValue['trackOrderPublic'] = async (
    shopSlug,
    orderNumber,
    phoneOrToken,
  ) => {
    const result = await fetchApiJson<{ok?: boolean; error?: string; summary?: PublicTrackSummary}>(
      '/api/public/orders/track',
      {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({shopSlug, orderNumber, phoneOrToken}),
      },
    );
    return {
      ok: Boolean(result.ok && result.data.ok),
      error: result.data.error,
      summary: result.data.summary,
    };
  };

  // Owner Order & Notification Management
  const transitionOrderStatus: AppContextValue['transitionOrderStatus'] = async (
    orderId,
    toStatus,
    note = '',
  ) => {
    if (!ownerAuthenticatedRef.current) return {ok: false, error: 'Owner authentication required.'};
    const token = ownerBearerTokenRef.current;
    const res = await fetch(`/api/owner/orders/${encodeURIComponent(orderId)}/transition`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify({toStatus, note}),
    });
    const data = (await res.json().catch(() => ({}))) as {order?: Order; error?: string};
    if (!res.ok || !data.order) {
      pushToast('error', data.error || 'Could not update order status.');
      return {ok: false, error: data.error};
    }
    setOrders((prev) => prev.map((o) => (o.id === data.order!.id ? data.order! : o)));
    if (toStatus === 'Cancelled' || toStatus === 'Refunded') {
      await hydrateOwnerWorkspace(token);
    }
    pushToast('success', `Order ${data.order.orderNumber} updated to ${toStatus}.`);
    return {ok: true};
  };

  const verifyOrderPayment: AppContextValue['verifyOrderPayment'] = async (
    orderId,
    decision,
    note = '',
  ) => {
    if (!ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const res = await fetch(`/api/owner/orders/${encodeURIComponent(orderId)}/verify-payment`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify({decision, note}),
    });
    const data = (await res.json().catch(() => ({}))) as {order?: Order; error?: string};
    if (!res.ok || !data.order) {
      pushToast('error', data.error || 'Could not verify payment.');
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === data.order!.id ? data.order! : o)));
    pushToast('success', 'Payment verification recorded.');
  };

  const markOrderTelegramSent: AppContextValue['markOrderTelegramSent'] = async (
    orderId,
    customerTelegram,
  ) => {
    if (!ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const res = await fetch(`/api/owner/orders/${encodeURIComponent(orderId)}/telegram-dispatch`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify({customerTelegram}),
    });
    const data = (await res.json().catch(() => ({}))) as {order?: Order; error?: string};
    if (!res.ok || !data.order) {
      pushToast('error', data.error || 'Could not log Telegram dispatch.');
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === data.order!.id ? data.order! : o)));
    setNotifications((prev) =>
      prev.map((n) => (n.orderId === orderId && n.channel === 'telegram' ? {...n, read: true} : n)),
    );
    pushToast('success', 'Telegram payment link & item summary dispatched.');
  };

  const markNotificationRead = async (id: string) => {
    const token = ownerBearerTokenRef.current;
    setNotifications((prev) => prev.map((n) => (n.id === id ? {...n, read: true} : n)));
    if (!ownerAuthenticatedRef.current) return;
    await fetch(`/api/owner/notifications/${encodeURIComponent(id)}/read`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token),
    }).catch(() => {});
  };

  const submitSubscriptionPayment: AppContextValue['submitSubscriptionPayment'] = async (
    _shopId,
    planId,
    receiptPreview,
    note = '',
  ) => {
    if (!ownerAuthenticatedRef.current) return {ok: false, error: 'Owner authentication required.'};
    const token = ownerBearerTokenRef.current;
    const res = await fetch('/api/owner/subscription-payments', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify({planId, receiptPreview, note}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      payment?: PlatformPayment;
      subscription?: Subscription;
      telegramNotified?: boolean;
      telegramFallbackUrl?: string;
      error?: string;
    };
    if (!res.ok || !data.payment) {
      pushToast('error', data.error || 'Could not submit subscription receipt.');
      return {ok: false, error: data.error};
    }
    setPlatformPayments((prev) => [data.payment!, ...prev]);
    if (data.subscription) {
      setSubscriptions((prev) =>
        prev.some((s) => s.id === data.subscription!.id)
          ? prev.map((s) => (s.id === data.subscription!.id ? data.subscription! : s))
          : [data.subscription!, ...prev],
      );
    }
    pushToast(
      'success',
      data.telegramNotified
        ? 'Receipt submitted & Super Admin notified via Telegram Bot!'
        : 'Subscription receipt submitted for Super Admin verification.',
    );
    return {
      ok: true,
      telegramNotified: data.telegramNotified,
      telegramFallbackUrl: data.telegramFallbackUrl,
    };
  };

  const addSupportTicket = async (_shopId: string, subject: string, message: string) => {
    if (!ownerAuthenticatedRef.current) return;
    const token = ownerBearerTokenRef.current;
    const res = await fetch('/api/owner/tickets', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify({subject, message}),
    });
    const data = (await res.json().catch(() => ({}))) as {ticket?: SupportTicket; error?: string};
    if (!res.ok || !data.ticket) {
      pushToast('error', data.error || 'Could not submit ticket.');
      return;
    }
    setTickets((prev) => [data.ticket!, ...prev]);
    pushToast('success', 'Support ticket submitted.');
  };

  // Super Admin Authentication & Persisted Governance Actions
  const mergeAdminAuditLogs = useCallback((incoming: AdminLog[]) => {
    if (!incoming.length) return;
    setAdminLogs((prev) => {
      const seen = new Set<string>();
      const merged: AdminLog[] = [];
      for (const item of [...incoming, ...prev]) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
      }
      return merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    });
  }, []);

  const refreshAdminBootstrapStatus = useCallback(async () => {
    try {
      const token = adminBearerTokenRef.current;
      const res = await fetch('/api/admin/bootstrap/status', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: buildAuthHeaders(token),
      });
      if (!res.ok) return null;
      const status = (await res.json()) as AdminBootstrapStatus;
      setAdminBootstrapStatus(status);
      if (status.claimedBy) setAdminActorName(status.claimedBy);
      if (!status.verified && adminAuthenticatedRef.current) {
        adminAuthenticatedRef.current = false;
        setAdminAuthenticated(false);
        adminBearerTokenRef.current = null;
        setAdminSessionExpiresAt(null);
      }
      return status;
    } catch {
      return null;
    }
  }, [buildAuthHeaders]);

  // Restore saved HttpOnly cookie sessions on initial page load / refresh
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/auth/session', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          owner?: {authenticated?: boolean};
          admin?: {authenticated?: boolean; expiresAt?: string; actorName?: string};
        };
        if (!active) return;
        if (data.owner?.authenticated && !ownerAuthenticatedRef.current) {
          await hydrateOwnerWorkspace(ownerBearerTokenRef.current);
        }
        if (data.admin?.authenticated && !adminAuthenticatedRef.current) {
          adminAuthenticatedRef.current = true;
          setAdminAuthenticated(true);
          if (data.admin.expiresAt) setAdminSessionExpiresAt(data.admin.expiresAt);
          if (data.admin.actorName) setAdminActorName(data.admin.actorName);
          await Promise.all([
            refreshAdminBootstrapStatus(),
            hydrateAdminConsole(adminBearerTokenRef.current),
          ]);
        }
      } catch {
        // Ignore when offline or backend unavailable
      }
    })();
    return () => {
      active = false;
    };
  }, [hydrateOwnerWorkspace, hydrateAdminConsole, refreshAdminBootstrapStatus]);

  const recordAdminAudit: AppContextValue['recordAdminAudit'] = useCallback(async (entry) => {
    if (!adminAuthenticatedRef.current) return;
    const token = adminBearerTokenRef.current;
    try {
      const res = await fetch('/api/admin/audit-logs', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildAuthHeaders(token, true),
        body: JSON.stringify(entry),
      });
      if (res.ok) {
        const data = (await res.json()) as {entry?: AdminLog};
        if (data.entry) {
          setAdminLogs((prev) => [data.entry!, ...prev]);
        }
      }
    } catch {
      // Ignore transient network error
    }
  }, [buildAuthHeaders]);

  const claimAdminBootstrap: AppContextValue['claimAdminBootstrap'] = async (passcode, actorName) => {
    const resolvedActor = actorName?.trim() || 'Super Admin';
    try {
      const res = await fetch('/api/admin/bootstrap/claim', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest'},
        body: JSON.stringify({passcode, actorName: resolvedActor}),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        expiresAt?: string;
        error?: string;
        auditEntry?: AdminLog;
      };
      if (!res.ok || !data.token) {
        return {ok: false, error: data.error || 'Failed to claim Super Admin credentials.'};
      }
      adminAuthenticatedRef.current = true;
      setAdminAuthenticated(true);
      adminBearerTokenRef.current = data.token;
      setAdminSessionExpiresAt(data.expiresAt || null);
      setAdminActorName(resolvedActor);
      await Promise.all([refreshAdminBootstrapStatus(), hydrateAdminConsole(data.token)]);
      if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
      pushToast('success', 'Super Admin bootstrap passcode claimed and verified.');
      return {ok: true};
    } catch {
      return {ok: false, error: 'Unable to reach verification server.'};
    }
  };

  const verifyAdminBootstrap: AppContextValue['verifyAdminBootstrap'] = async (passcode) => {
    try {
      const res = await fetch('/api/admin/auth/verify', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest'},
        body: JSON.stringify({passcode, actorName: adminActorName}),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        expiresAt?: string;
        error?: string;
        auditEntry?: AdminLog;
      };
      if (!res.ok || !data.token) {
        if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
        return {ok: false, error: data.error || 'Invalid Super Admin bootstrap credentials.'};
      }
      adminAuthenticatedRef.current = true;
      setAdminAuthenticated(true);
      adminBearerTokenRef.current = data.token;
      setAdminSessionExpiresAt(data.expiresAt || null);
      await Promise.all([refreshAdminBootstrapStatus(), hydrateAdminConsole(data.token)]);
      if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
      pushToast('success', 'Super Admin session verified.');
      return {ok: true};
    } catch {
      return {ok: false, error: 'Unable to reach verification server.'};
    }
  };

  const lockAdminConsole = async (returnToHub = true) => {
    const token = adminBearerTokenRef.current;
    await fetch('/api/admin/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token),
    }).catch(() => {});
    adminAuthenticatedRef.current = false;
    setAdminAuthenticated(false);
    adminBearerTokenRef.current = null;
    setAdminSessionExpiresAt(null);
    setProfiles([]);
    setAdminLogs([]);
    setTickets([]);
    setPlatformPayments([]);
    setSubscriptions([]);
    setStorageStatus(null);
    await Promise.all([refreshAdminBootstrapStatus(), refreshPublicBootstrap()]);
    if (returnToHub) {
      if (window.location.hash === '#/admin') {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      setWorkspace('hub');
    }
    pushToast('info', 'Super Admin session locked.');
  };

  const updateShopAdmin: AppContextValue['updateShopAdmin'] = async (shopId, patch) => {
    if (!adminAuthenticatedRef.current) return {ok: false, error: 'Super Admin verification required.'};
    const token = adminBearerTokenRef.current;
    const res = await fetch(`/api/admin/shops/${encodeURIComponent(shopId)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify(patch),
    });
    const data = (await res.json().catch(() => ({}))) as {
      shop?: Shop;
      auditEntry?: AdminLog;
      error?: string;
    };
    if (!res.ok || !data.shop) {
      return {ok: false, error: data.error || 'Could not update shop.'};
    }
    setShops((prev) => prev.map((s) => (s.id === data.shop!.id ? data.shop! : s)));
    if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
    pushToast('success', 'Shop details updated.');
    return {ok: true};
  };

  const toggleShopStatusAdmin = async (shopId: string, status: Shop['status']) => {
    if (!adminAuthenticatedRef.current) {
      pushToast('error', 'Super Admin verification required.');
      return;
    }
    const token = adminBearerTokenRef.current;
    const res = await fetch(`/api/admin/shops/${encodeURIComponent(shopId)}/status`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify({status}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      shop?: Shop;
      auditEntry?: AdminLog;
      error?: string;
    };
    if (!res.ok || !data.shop) {
      pushToast('error', data.error || 'Could not update shop status.');
      return;
    }
    setShops((prev) => prev.map((s) => (s.id === data.shop!.id ? data.shop! : s)));
    if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
    pushToast('info', `Shop status set to ${status}.`);
  };

  const savePlanAdmin: AppContextValue['savePlanAdmin'] = async (planId, patch) => {
    if (!adminAuthenticatedRef.current) return {ok: false, error: 'Super Admin verification required.'};
    const token = adminBearerTokenRef.current;
    const res = await fetch(`/api/admin/plans/${encodeURIComponent(planId)}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify(patch),
    });
    const data = (await res.json().catch(() => ({}))) as {
      plan?: SubscriptionPlan;
      auditEntry?: AdminLog;
      error?: string;
    };
    if (!res.ok || !data.plan) {
      return {ok: false, error: data.error || 'Could not save plan.'};
    }
    setPlans((prev) => prev.map((p) => (p.id === data.plan!.id ? data.plan! : p)));
    if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
    pushToast('success', `Saved configurable plan "${data.plan.name.en}".`);
    return {ok: true};
  };

  const reviewPlatformPayment = async (
    paymentId: string,
    decision: 'Paid' | 'Rejected',
    note = '',
  ) => {
    if (!adminAuthenticatedRef.current) {
      pushToast('error', 'Super Admin verification required.');
      return;
    }
    const token = adminBearerTokenRef.current;
    const res = await fetch(`/api/admin/platform-payments/${encodeURIComponent(paymentId)}/review`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify({decision, note}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      payment?: PlatformPayment;
      subscriptions?: Subscription[];
      shops?: Shop[];
      auditEntry?: AdminLog;
      error?: string;
    };
    if (!res.ok || !data.payment) {
      pushToast('error', data.error || 'Could not review payment.');
      return;
    }
    setPlatformPayments((prev) => prev.map((p) => (p.id === data.payment!.id ? data.payment! : p)));
    if (data.subscriptions) setSubscriptions(data.subscriptions);
    if (data.shops) setShops(data.shops);
    if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
    pushToast(
      'success',
      decision === 'Paid'
        ? 'Approved! Subscription extended +30 days & shop is now live.'
        : 'Platform payment marked Rejected.',
    );
  };

  const manageSubscriptionAdmin: AppContextValue['manageSubscriptionAdmin'] = async (
    shopId,
    action,
    planId,
  ) => {
    if (!adminAuthenticatedRef.current) {
      pushToast('error', 'Super Admin verification required.');
      return;
    }
    const token = adminBearerTokenRef.current;
    const res = await fetch(`/api/admin/subscriptions/${encodeURIComponent(shopId)}/manage`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify({action, planId}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      subscriptions?: Subscription[];
      shops?: Shop[];
      auditEntry?: AdminLog;
      error?: string;
    };
    if (!res.ok) {
      pushToast('error', data.error || 'Could not update subscription.');
      return;
    }
    if (data.subscriptions) setSubscriptions(data.subscriptions);
    if (data.shops) setShops(data.shops);
    if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
    pushToast(
      'info',
      action === 'expire_now'
        ? 'Subscription expired and shop auto-closed.'
        : 'Subscription activated for 30 days and shop reopened.',
    );
  };

  const resolveTicketAdmin = async (ticketId: string, reply: string) => {
    if (!adminAuthenticatedRef.current) {
      pushToast('error', 'Super Admin verification required.');
      return;
    }
    const token = adminBearerTokenRef.current;
    const res = await fetch(`/api/admin/tickets/${encodeURIComponent(ticketId)}/resolve`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify({reply}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ticket?: SupportTicket;
      auditEntry?: AdminLog;
      error?: string;
    };
    if (!res.ok || !data.ticket) {
      pushToast('error', data.error || 'Could not resolve ticket.');
      return;
    }
    setTickets((prev) => prev.map((t) => (t.id === data.ticket!.id ? data.ticket! : t)));
    if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
    pushToast('success', 'Support ticket resolved.');
  };

  const saveSystemSettingsAdmin: AppContextValue['saveSystemSettingsAdmin'] = async (patch) => {
    if (!adminAuthenticatedRef.current) return {ok: false, error: 'Super Admin verification required.'};
    const token = adminBearerTokenRef.current;
    const res = await fetch('/api/admin/settings', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: buildAuthHeaders(token, true),
      body: JSON.stringify(patch),
    });
    const data = (await res.json().catch(() => ({}))) as {
      systemSettings?: SystemSettings;
      auditEntry?: AdminLog;
      error?: string;
    };
    if (!res.ok || !data.systemSettings) {
      return {ok: false, error: data.error || 'Could not update settings.'};
    }
    setSystemSettings(data.systemSettings);
    if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
    pushToast('success', 'System settings updated.');
    return {ok: true};
  };

  const refreshStorageStatus = useCallback(async (): Promise<StorageDiagnostics | null> => {
    if (!adminAuthenticatedRef.current) return null;
    try {
      const res = await fetch('/api/admin/storage/status', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: buildAuthHeaders(adminBearerTokenRef.current),
      });
      if (!res.ok) return null;
      const diag = (await res.json()) as StorageDiagnostics;
      setStorageStatus(diag);
      return diag;
    } catch {
      return null;
    }
  }, [buildAuthHeaders]);

  const syncAllDataToSupabase: AppContextValue['syncAllDataToSupabase'] = async () => {
    if (!adminAuthenticatedRef.current) {
      return {ok: false, error: 'Super Admin verification required.'};
    }
    const token = adminBearerTokenRef.current;
    try {
      const res = await fetch('/api/admin/storage/sync-supabase', {
        method: 'POST',
        credentials: 'same-origin',
        headers: buildAuthHeaders(token, true),
      });
      const data = (await res.json().catch(() => ({}))) as StorageDiagnostics & {
        ok?: boolean;
        auditEntry?: AdminLog;
      };
      if (data.storage) {
        setStorageStatus(data);
      }
      if (!res.ok || !data.ok) {
        const errMsg = data.error || 'Could not sync all data to Supabase.';
        pushToast('error', errMsg);
        return {ok: false, error: errMsg, diagnostics: data.storage ? data : undefined};
      }
      if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
      if (data.missing007) {
        pushToast(
          'info',
          `Synced ${data.collectionsSynced || 21} collections to Supabase, but 007 relational tables are not created yet.`,
        );
      } else {
        pushToast(
          'success',
          `Synced ${data.collectionsSynced || 21} collections and ${data.relationalTablesSynced || 19} relational tables to Supabase.`,
        );
      }
      return {ok: true, diagnostics: data};
    } catch {
      pushToast('error', 'Network error syncing data to Supabase.');
      return {ok: false, error: 'Network error syncing data to Supabase.'};
    }
  };

  const refreshTelegramAdminStatus = useCallback(async (): Promise<TelegramAdminStatus | null> => {
    if (!adminAuthenticatedRef.current) return null;
    try {
      const res = await fetch('/api/admin/telegram/status', {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: buildAuthHeaders(adminBearerTokenRef.current),
      });
      if (!res.ok) return null;
      const status = (await res.json()) as TelegramAdminStatus;
      setTelegramAdminStatus(status);
      return status;
    } catch {
      return null;
    }
  }, [buildAuthHeaders]);

  const registerTelegramWebhookAdmin: AppContextValue['registerTelegramWebhookAdmin'] = async () => {
    if (!adminAuthenticatedRef.current) {
      return {ok: false, error: 'Super Admin verification required.'};
    }
    const res = await fetch('/api/admin/telegram/set-webhook', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(adminBearerTokenRef.current, true),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      webhookUrl?: string;
      auditEntry?: AdminLog;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      const msg = data.error || 'Could not register Telegram webhook.';
      pushToast('error', msg);
      return {ok: false, error: msg};
    }
    if (data.auditEntry) mergeAdminAuditLogs([data.auditEntry]);
    await refreshTelegramAdminStatus();
    pushToast('success', 'Telegram Bot webhook & commands registered!');
    return {ok: true, webhookUrl: data.webhookUrl};
  };

  const sendTelegramTestAdmin: AppContextValue['sendTelegramTestAdmin'] = async () => {
    if (!adminAuthenticatedRef.current) {
      return {ok: false, error: 'Super Admin verification required.'};
    }
    const res = await fetch('/api/admin/telegram/test', {
      method: 'POST',
      credentials: 'same-origin',
      headers: buildAuthHeaders(adminBearerTokenRef.current, true),
    });
    const data = (await res.json().catch(() => ({}))) as {ok?: boolean; error?: string};
    if (!res.ok || !data.ok) {
      const msg = data.error || 'Failed to send Telegram test message.';
      pushToast('error', msg);
      return {ok: false, error: msg};
    }
    pushToast('success', 'Telegram test message delivered to Super Admin!');
    return {ok: true};
  };

  return (
    <AppContext.Provider
      value={{
        workspace,
        setWorkspace,
        ownerInitialTab,
        setOwnerInitialTab,
        activeStoreSlug,
        setActiveStoreSlug,
        sharedOrderRef,
        setSharedOrderRef,
        sharedOrder,
        sharedOrderLoading,
        fetchSharedOrderByToken,
        bootstrapLoading,
        backendUnavailable,
        backendErrorStatus,
        backendErrorHint,
        refreshPublicBootstrap,
        systemSettings,
        currentProfile,
        ownerVerified: Boolean(ownerAuthenticated && ownerProfile && ownerShopId),
        ownerRecoveryCode,
        clearOwnerRecoveryCode: () => setOwnerRecoveryCode(null),
        loginShopOwner,
        authenticateTelegramWebApp,
        autoContinueWithTelegram,
        createShopFromWizard,
        changeOwnerPassword,
        logoutShopOwner,
        isOnline,
        syncOutbox,
        lastSyncedAt,
        isSyncing,
        triggerSyncNow,
        resolveSyncConflict,
        shopTypes,
        profiles,
        shops,
        currentOwnerShop,
        categories,
        products,
        offlineDrafts,
        stockMovements,
        customers,
        shippingMethods,
        deliveryZones,
        coupons,
        banners,
        orders,
        plans,
        setPlans,
        subscriptions,
        platformPayments,
        notifications,
        tickets,
        adminLogs,
        cart,
        cartConflictShopName,
        pendingCartAddition,
        confirmCartShopSwitch,
        dismissCartShopSwitch,
        addToCart,
        updateCartQuantity,
        removeFromCart,
        clearCart,
        updateShop,
        saveProduct,
        archiveProduct,
        duplicateProduct,
        adjustStock,
        saveCategory,
        deleteCategory,
        saveCoupon,
        saveShippingMethod,
        saveDeliveryZone,
        saveBanner,
        validateCouponPublic,
        submitGuestOrder,
        transitionOrderStatus,
        verifyOrderPayment,
        markOrderTelegramSent,
        uploadOrderReceipt,
        trackOrderPublic,
        submitSubscriptionPayment,
        addSupportTicket,
        markNotificationRead,
        adminVerified: Boolean(adminAuthenticated),
        adminSessionExpiresAt,
        adminBootstrapStatus,
        refreshAdminBootstrapStatus,
        claimAdminBootstrap,
        verifyAdminBootstrap,
        lockAdminConsole,
        updateShopAdmin,
        toggleShopStatusAdmin,
        savePlanAdmin,
        reviewPlatformPayment,
        manageSubscriptionAdmin,
        resolveTicketAdmin,
        saveSystemSettingsAdmin,
        storageStatus,
        refreshStorageStatus,
        syncAllDataToSupabase,
        telegramAdminStatus,
        refreshTelegramAdminStatus,
        registerTelegramWebhookAdmin,
        sendTelegramTestAdmin,
        recordAdminAudit,
        toasts,
        pushToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
