import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {
  DEMO_ADMIN_LOGS,
  DEMO_BANNERS,
  DEMO_CATEGORIES,
  DEMO_COUPONS,
  DEMO_CUSTOMERS,
  DEMO_DELIVERY_ZONES,
  DEMO_NOTIFICATIONS,
  DEMO_ORDERS,
  DEMO_PLATFORM_PAYMENTS,
  DEMO_PLANS,
  DEMO_PRODUCTS,
  DEMO_PROFILES,
  DEMO_SHIPPING_METHODS,
  DEMO_SHOPS,
  DEMO_SHOP_TYPES,
  DEMO_STOCK_MOVEMENTS,
  DEMO_SUBSCRIPTIONS,
  DEMO_TICKETS,
} from '../data/demoSeed';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {
  cachePublicCatalog,
  cacheScopedOrders,
  clearCartItems,
  clearPrivateScopedData,
  deleteSyncOperation,
  getLastSyncTimestamp,
  loadCartItems,
  loadProductDrafts,
  loadSyncOperations,
  putSyncOperation,
  removeProductDraft,
  saveCartItems,
  saveProductDraft,
} from '../lib/indexedDb';
import {
  buildCustomerPaymentTelegramMessage,
  buildCustomerTelegramSendHref,
  buildOrderShareUrl,
} from '../lib/orderLink';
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
  WorkspaceView,
} from '../types';

const VALID_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  Pending: ['Confirmed', 'Cancelled'],
  Confirmed: ['Processing', 'Cancelled'],
  Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Delivered', 'Refunded'],
  Delivered: ['Refunded'],
  Cancelled: [],
  Refunded: [],
};

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  workspace: WorkspaceView;
  setWorkspace: (view: WorkspaceView) => void;
  activeStoreSlug: string;
  setActiveStoreSlug: (slug: string) => void;
  sharedOrderRef: {shopSlug: string; orderNumber: string; token?: string; pay?: boolean} | null;
  setSharedOrderRef: (ref: {shopSlug: string; orderNumber: string; token?: string; pay?: boolean} | null) => void;
  ownerInitialTab: string | null;
  setOwnerInitialTab: (tab: string | null) => void;
  currentProfile: Profile;
  switchProfile: (profileId: string) => Promise<void>;
  registerTelegramUser: (payload: {
    telegramUserId: string;
    username: string;
    firstName: string;
    lastName?: string;
    phone?: string;
  }) => {profile: Profile; existingShop?: Shop};
  autoContinueWithTelegram: (override?: {
    telegramUserId?: string;
    username?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    shopTypeSlug?: Shop['shopTypeSlug'];
  }) => {profile: Profile; shop: Shop; isNewShop: boolean};

  // Connectivity & Sync
  isOnline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (val: boolean) => void;
  syncOutbox: SyncOperation[];
  lastSyncedAt: string | null;
  isSyncing: boolean;
  triggerSyncNow: () => Promise<void>;
  resolveSyncConflict: (opId: string, resolution: 'keep_local' | 'accept_server') => Promise<void>;

  // Core Data
  shopTypes: ShopTypeConfig[];
  setShopTypes: React.Dispatch<React.SetStateAction<ShopTypeConfig[]>>;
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

  // Actions
  createShopFromWizard: (shopInput: Omit<Shop, 'id' | 'ownerId' | 'subscriptionId' | 'createdAt'>) => {
    ok: boolean;
    error?: string;
    shop?: Shop;
  };
  updateShop: (shopId: string, patch: Partial<Shop>) => {ok: boolean; error?: string};
  updateShopAdmin: (shopId: string, patch: Partial<Shop>) => {ok: boolean; error?: string};
  saveProduct: (product: Product, forceOfflineDraft?: boolean) => Promise<void>;
  archiveProduct: (productId: string) => Promise<void>;
  duplicateProduct: (productId: string) => Promise<void>;
  adjustStock: (params: {
    shopId: string;
    productId: string;
    variantId?: string;
    delta: number;
    movementType: StockMovement['movementType'];
    reference: string;
  }) => {ok: boolean; error?: string};
  saveCategory: (cat: Category) => void;
  deleteCategory: (id: string) => void;
  saveCoupon: (coupon: Coupon) => void;
  saveShippingMethod: (method: ShippingMethod) => void;
  saveDeliveryZone: (zone: DeliveryZone) => void;
  saveBanner: (banner: Banner) => void;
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
  transitionOrderStatus: (orderId: string, toStatus: OrderStatus, note?: string) => {ok: boolean; error?: string};
  verifyOrderPayment: (orderId: string, decision: 'approved' | 'rejected' | 'cod_collected', note?: string) => void;
  markOrderTelegramSent: (orderId: string, customerTelegram?: string) => void;
  uploadOrderReceipt: (orderId: string, receiptImageData: string) => void;
  trackOrderPublic: (shopSlug: string, orderNumber: string, phoneOrToken: string) => {
    ok: boolean;
    error?: string;
    summary?: {
      orderNumber: string;
      shopName: Shop['name'];
      status: OrderStatus;
      paymentStatus: Order['paymentStatus'];
      createdAt: string;
      itemsSummary: string;
      total: number;
      currency: Shop['currency'];
      exchangeRate: number;
    };
  };
  submitSubscriptionPayment: (shopId: string, planId: string, receiptPreview: string) => void;
  reviewPlatformPayment: (paymentId: string, decision: 'Paid' | 'Rejected', note?: string) => void;
  toggleShopStatusAdmin: (shopId: string, status: Shop['status']) => void;
  addSupportTicket: (shopId: string, subject: string, message: string) => void;
  resolveTicketAdmin: (ticketId: string, reply: string) => void;
  markNotificationRead: (id: string) => void;
  simulateServerVersionBump: (productId: string) => void;

  // Super Admin Bootstrap Auth & Audit Logging
  adminVerified: boolean;
  adminSessionExpiresAt: string | null;
  adminBootstrapStatus: AdminBootstrapStatus | null;
  refreshAdminBootstrapStatus: () => Promise<AdminBootstrapStatus | null>;
  claimAdminBootstrap: (passcode: string, actorName?: string) => Promise<{ok: boolean; error?: string}>;
  verifyAdminBootstrap: (passcode: string) => Promise<{ok: boolean; error?: string}>;
  lockAdminConsole: (returnToHub?: boolean) => Promise<void>;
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
  const {isOnline, simulatedOffline, setSimulatedOffline} = useOnlineStatus();

  const [workspace, setWorkspace] = useState<WorkspaceView>('hub');
  const [ownerInitialTab, setOwnerInitialTab] = useState<string | null>(null);
  const [activeStoreSlug, setActiveStoreSlug] = useState<string>('bory-coffee');
  const [sharedOrderRef, setSharedOrderRef] = useState<{
    shopSlug: string;
    orderNumber: string;
    token?: string;
    pay?: boolean;
  } | null>(null);

  const [shopTypes, setShopTypes] = useState<ShopTypeConfig[]>(DEMO_SHOP_TYPES);
  const [profiles, setProfiles] = useState<Profile[]>(DEMO_PROFILES);
  const [currentProfileId, setCurrentProfileId] = useState<string>('prof-owner-1');
  const [shops, setShops] = useState<Shop[]>(DEMO_SHOPS);
  const [categories, setCategories] = useState<Category[]>(DEMO_CATEGORIES);
  const [products, setProducts] = useState<Product[]>(DEMO_PRODUCTS);
  const [offlineDrafts, setOfflineDrafts] = useState<Product[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(DEMO_STOCK_MOVEMENTS);
  const [customers, setCustomers] = useState<Customer[]>(DEMO_CUSTOMERS);
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>(DEMO_SHIPPING_METHODS);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>(DEMO_DELIVERY_ZONES);
  const [coupons, setCoupons] = useState<Coupon[]>(DEMO_COUPONS);
  const [banners, setBanners] = useState<Banner[]>(DEMO_BANNERS);
  const [orders, setOrders] = useState<Order[]>(DEMO_ORDERS);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(DEMO_PLANS);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>(DEMO_SUBSCRIPTIONS);
  const [platformPayments, setPlatformPayments] = useState<PlatformPayment[]>(DEMO_PLATFORM_PAYMENTS);
  const [notifications, setNotifications] = useState<NotificationItem[]>(DEMO_NOTIFICATIONS);
  const [tickets, setTickets] = useState<SupportTicket[]>(DEMO_TICKETS);
  const [adminLogs, setAdminLogs] = useState<AdminLog[]>(DEMO_ADMIN_LOGS);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [pendingCartAddition, setPendingCartAddition] = useState<CartItem | null>(null);

  const [syncOutbox, setSyncOutbox] = useState<SyncOperation[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // In-memory only Super Admin Bearer token (never persisted to localStorage/sessionStorage)
  const [adminBearerToken, setAdminBearerToken] = useState<string | null>(null);
  const [adminSessionExpiresAt, setAdminSessionExpiresAt] = useState<string | null>(null);
  const [adminBootstrapStatus, setAdminBootstrapStatus] = useState<AdminBootstrapStatus | null>(null);
  const adminBearerTokenRef = useRef<string | null>(null);

  const processedIdempotencyKeysRef = useRef<Set<string>>(new Set());
  const orderIdempotencyRef = useRef<Map<string, Order>>(new Map());
  const trackingHitsRef = useRef<{timestamps: number[]}>({timestamps: []});

  const currentProfile = useMemo(
    () => profiles.find((p) => p.id === currentProfileId) || profiles[0],
    [profiles, currentProfileId],
  );

  const currentOwnerShop = useMemo(
    () => shops.find((s) => s.ownerId === currentProfile.id),
    [shops, currentProfile.id],
  );

  const scopeKey = `${currentProfile.id}:${currentOwnerShop?.id || 'no-shop'}`;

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

  // Hydrate IndexedDB on mount & scope change
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await cachePublicCatalog(shops, products, categories);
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
        // Fallback gracefully if IndexedDB is restricted
      }
    })();
    return () => {
      active = false;
    };
  }, [scopeKey]);

  // Sync Engine Runner
  const triggerSyncNow = useCallback(async () => {
    if (!isOnline || isSyncing) return;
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
          getServerEntityVersion: (entityType, entityId) => {
            if (entityType === 'product') {
              return products.find((p) => p.id === entityId)?.version ?? null;
            }
            return null;
          },
          getServerEntitySnapshot: (entityType, entityId) => {
            if (entityType === 'product') {
              const p = products.find((item) => item.id === entityId);
              return p ? (p as unknown as Record<string, unknown>) : undefined;
            }
            return undefined;
          },
          commitOperationToAuthoritativeState: (op) => {
            if (op.entityType === 'product' && op.operation === 'upsert') {
              const incoming = op.payload as unknown as Product;
              setProducts((prev) => {
                const exists = prev.some((p) => p.id === incoming.id);
                const nextProd: Product = {
                  ...incoming,
                  isOfflineDraft: false,
                  version: incoming.version + 1,
                  updatedAt: new Date().toISOString(),
                };
                return exists
                  ? prev.map((p) => (p.id === incoming.id ? nextProd : p))
                  : [nextProd, ...prev];
              });
              removeProductDraft(incoming.id).catch(() => {});
              setOfflineDrafts((prev) => prev.filter((d) => d.id !== incoming.id));
            }
            if (op.entityType === 'product' && op.operation === 'archive') {
              setProducts((prev) =>
                prev.map((p) =>
                  p.id === op.entityId ? {...p, status: 'archived', version: p.version + 1} : p,
                ),
              );
            }
          },
        },
        processedIdempotencyKeysRef.current,
      );
      setSyncOutbox(updated);
      if (syncedAt) {
        setLastSyncedAt(syncedAt);
        pushToast('success', 'Offline changes synchronized with server.');
      }
      const hasConflict = updated.some((o) => o.status === 'conflict');
      if (hasConflict) {
        pushToast('error', 'Sync conflict detected. Please review pending conflicts.');
      }
    } finally {
      setIsSyncing(false);
    }
  }, [isOnline, isSyncing, scopeKey, products, pushToast]);

  // Auto-sync triggers: online return, visibility resume, periodic retry check
  useEffect(() => {
    if (isOnline) {
      triggerSyncNow();
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && isOnline) {
        triggerSyncNow();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    const interval = setInterval(() => {
      if (isOnline) triggerSyncNow();
    }, 10000);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(interval);
    };
  }, [isOnline, triggerSyncNow]);

  const resolveSyncConflict = async (opId: string, resolution: 'keep_local' | 'accept_server') => {
    const op = syncOutbox.find((o) => o.id === opId);
    if (!op) return;

    if (resolution === 'keep_local' && op.entityType === 'product') {
      const incoming = op.payload as unknown as Product;
      const serverProd = products.find((p) => p.id === incoming.id);
      const nextVersion = (serverProd?.version || incoming.version) + 1;
      setProducts((prev) =>
        prev.map((p) =>
          p.id === incoming.id
            ? {
                ...incoming,
                stock: serverProd ? serverProd.stock : incoming.stock, // Stock remains server-authoritative!
                version: nextVersion,
                isOfflineDraft: false,
                updatedAt: new Date().toISOString(),
              }
            : p,
        ),
      );
      await removeProductDraft(incoming.id);
      setOfflineDrafts((prev) => prev.filter((d) => d.id !== incoming.id));
      pushToast('success', 'Local edits confirmed; server stock preserved.');
    } else {
      await removeProductDraft(op.entityId);
      setOfflineDrafts((prev) => prev.filter((d) => d.id !== op.entityId));
      pushToast('info', 'Accepted server version and discarded conflicting draft.');
    }

    await deleteSyncOperation(opId);
    setSyncOutbox((prev) => prev.filter((o) => o.id !== opId));
  };

  const switchProfile = async (profileId: string) => {
    const target = profiles.find((p) => p.id === profileId);
    if (target?.role === 'super_admin' && !adminBearerTokenRef.current) {
      pushToast('error', 'Super Admin credentials verification required.');
      return;
    }
    await clearPrivateScopedData(scopeKey).catch(() => {});
    setCurrentProfileId(profileId);
    pushToast('info', 'Switched account and isolated cached owner workspace.');
  };

  const registerTelegramUser = (payload: {
    telegramUserId: string;
    username: string;
    firstName: string;
    lastName?: string;
    phone?: string;
  }) => {
    const existing = profiles.find((p) => p.telegramUserId === payload.telegramUserId);
    if (existing) {
      setCurrentProfileId(existing.id);
      const existingShop = shops.find((s) => s.ownerId === existing.id);
      return {profile: existing, existingShop};
    }
    const created: Profile = {
      id: `prof-${Date.now()}`,
      telegramUserId: payload.telegramUserId,
      username: payload.username,
      firstName: payload.firstName,
      lastName: payload.lastName,
      phone: payload.phone,
      role: 'shop_owner',
      createdAt: new Date().toISOString(),
    };
    setProfiles((prev) => [...prev, created]);
    setCurrentProfileId(created.id);
    return {profile: created, existingShop: undefined};
  };

  const autoContinueWithTelegram: AppContextValue['autoContinueWithTelegram'] = (override) => {
    const tgWebApp = (
      window as Window & {
        Telegram?: {
          WebApp?: {
            ready?: () => void;
            expand?: () => void;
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

    const tgUser = tgWebApp?.initDataUnsafe?.user;
    const rawId =
      override?.telegramUserId?.trim() ||
      (tgUser?.id ? String(tgUser.id) : '') ||
      String(Math.floor(500000000 + Math.random() * 499999999));
    const rawFirst =
      override?.firstName?.trim() ||
      tgUser?.first_name?.trim() ||
      'Merchant';
    const rawLast = override?.lastName?.trim() || tgUser?.last_name?.trim() || '';
    const cleanUserBase = (
      override?.username?.trim() ||
      tgUser?.username?.trim() ||
      `${rawFirst}_${rawId.slice(-4)}`
    )
      .replace(/^@/, '')
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .toLowerCase();

    const existingProfile = profiles.find((p) => p.telegramUserId === rawId);
    let activeProf: Profile;
    if (existingProfile) {
      activeProf = existingProfile;
      setCurrentProfileId(existingProfile.id);
    } else {
      activeProf = {
        id: `prof-${Date.now()}`,
        telegramUserId: rawId,
        username: cleanUserBase,
        firstName: rawFirst,
        lastName: rawLast || undefined,
        phone: override?.phone?.trim() || '012 000 000',
        role: 'shop_owner',
        createdAt: new Date().toISOString(),
      };
      setProfiles((prev) => [...prev, activeProf]);
      setCurrentProfileId(activeProf.id);
    }

    const existingShop = shops.find((s) => s.ownerId === activeProf.id);
    if (existingShop) {
      setActiveStoreSlug(existingShop.slug);
      pushToast('info', `Welcome back @${activeProf.username}! Loaded ${existingShop.name.en}.`);
      return {profile: activeProf, shop: existingShop, isNewShop: false};
    }

    const baseSlug =
      cleanUserBase.replace(/_/g, '-').replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') ||
      `shop-${rawId.slice(-4)}`;
    let uniqueSlug = baseSlug;
    let suffix = 2;
    while (shops.some((s) => s.slug === uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${suffix++}`;
    }

    const shopId = `shop-${Date.now()}`;
    const subId = `sub-${Date.now()}`;
    const now = new Date().toISOString();
    const displayNameEn = `${rawFirst}'s Shop`;
    const displayNameKm = `ហាង ${rawFirst}`;
    const logoLetters =
      `${rawFirst.slice(0, 1)}${(rawLast || rawFirst.slice(1)).slice(0, 1)}`.toUpperCase() || 'SM';

    const newShop: Shop = {
      id: shopId,
      ownerId: activeProf.id,
      shopTypeSlug: override?.shopTypeSlug || 'coffee',
      slug: uniqueSlug,
      name: {km: displayNameKm, en: displayNameEn},
      description: {
        km: 'ហាងអនឡាញបង្កើតដោយស្វ័យប្រវត្តិ — អ្នកអាចកែប្រែព័ត៌មាននៅផ្ទាំង Admin គ្រប់ពេល',
        en: 'Auto-created Telegram shop — customize your branding, products, and QR anytime in Admin.',
      },
      logoText: logoLetters,
      bannerUrl: '/src/assets/images/shop_banner_coffee_1796879853773.jpg',
      defaultLanguage: 'km',
      currency: 'USD',
      exchangeRate: 4100,
      status: 'active',
      phone: activeProf.phone || '012 000 000',
      telegramHandle: `@${activeProf.username}`,
      adminOrderLink: `https://t.me/${activeProf.username}`,
      address: 'Phnom Penh, Cambodia',
      paymentQrAccountName: `${rawFirst} ${rawLast}`.trim().toUpperCase(),
      paymentQrBankName: 'ABA / Bakong KHQR',
      paymentQrPayload: `KHQR:${uniqueSlug}:${activeProf.telegramUserId}`,
      codEnabled: true,
      adminLinkEnabled: true,
      qrEnabled: true,
      autoSendTelegramOrderSummary: true,
      subscriptionId: subId,
      createdAt: now,
    };

    const newSub: Subscription = {
      id: subId,
      shopId,
      planId: 'plan-free',
      status: 'active',
      startsAt: now,
      endsAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
    };

    setShops((prev) => [...prev, newShop]);
    setSubscriptions((prev) => [...prev, newSub]);
    setShippingMethods((prev) => [
      ...prev,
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
    ]);
    setCategories((prev) => [
      ...prev,
      {
        id: `cat-auto-${shopId}`,
        shopId,
        name: {km: 'ទំនិញទូទៅ', en: 'General Items'},
        sortOrder: 1,
        active: true,
      },
    ]);
    setActiveStoreSlug(newShop.slug);
    pushToast('success', `Telegram connected & "${newShop.name.en}" auto-created!`);
    return {profile: activeProf, shop: newShop, isNewShop: true};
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

  // Shop CRUD
  const createShopFromWizard = (
    shopInput: Omit<Shop, 'id' | 'ownerId' | 'subscriptionId' | 'createdAt'>,
  ) => {
    if (!isOnline) {
      return {ok: false, error: 'Creating a shop requires an online connection for slug verification.'};
    }
    if (currentOwnerShop) {
      return {ok: false, error: '1 Telegram User = 1 Shop rule: You already own a shop.'};
    }
    const cleanSlug = shopInput.slug.toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-');
    if (shops.some((s) => s.slug === cleanSlug)) {
      return {ok: false, error: `Slug "${cleanSlug}" is already taken.`};
    }
    const shopId = `shop-${Date.now()}`;
    const subId = `sub-${Date.now()}`;
    const newShop: Shop = {
      ...shopInput,
      id: shopId,
      slug: cleanSlug,
      ownerId: currentProfile.id,
      subscriptionId: subId,
      createdAt: new Date().toISOString(),
    };
    const newSub: Subscription = {
      id: subId,
      shopId,
      planId: 'plan-free',
      status: 'active',
      startsAt: new Date().toISOString(),
      endsAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
    };
    setShops((prev) => [...prev, newShop]);
    setSubscriptions((prev) => [...prev, newSub]);
    setShippingMethods((prev) => [
      ...prev,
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
    ]);
    setActiveStoreSlug(newShop.slug);
    pushToast('success', 'Shop published successfully!');
    return {ok: true, shop: newShop};
  };

  const updateShop = (shopId: string, patch: Partial<Shop>) => {
    if (patch.slug) {
      const normalized = patch.slug.toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-');
      if (shops.some((s) => s.id !== shopId && s.slug === normalized)) {
        return {ok: false, error: 'That shop slug is already in use.'};
      }
      patch.slug = normalized;
    }
    setShops((prev) => prev.map((s) => (s.id === shopId ? {...s, ...patch} : s)));
    pushToast('success', 'Shop settings saved.');
    return {ok: true};
  };

  const saveProduct = async (product: Product, forceOfflineDraft = false) => {
    if (!isOnline || forceOfflineDraft || product.status === 'draft') {
      await saveProductDraft(scopeKey, product);
      setOfflineDrafts((prev) => {
        const exists = prev.some((d) => d.id === product.id);
        return exists ? prev.map((d) => (d.id === product.id ? product : d)) : [product, ...prev];
      });
      if (isOnline && !forceOfflineDraft && product.status !== 'draft') {
        // fall through to online save
      } else if (!isOnline && product.status !== 'draft') {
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
        return;
      } else {
        pushToast('info', 'Product draft saved locally in IndexedDB.');
        return;
      }
    }

    setProducts((prev) => {
      const exists = prev.some((p) => p.id === product.id);
      const nextProd = {
        ...product,
        isOfflineDraft: false,
        version: exists ? product.version + 1 : 1,
        updatedAt: new Date().toISOString(),
      };
      return exists ? prev.map((p) => (p.id === product.id ? nextProd : p)) : [nextProd, ...prev];
    });
    await removeProductDraft(product.id).catch(() => {});
    setOfflineDrafts((prev) => prev.filter((d) => d.id !== product.id));
    pushToast('success', 'Product saved.');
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
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? {...p, status: 'archived', version: p.version + 1} : p)),
    );
    pushToast('info', 'Product archived (preserved for order history integrity).');
  };

  const duplicateProduct = async (productId: string) => {
    const src = products.find((p) => p.id === productId);
    if (!src) return;
    const copy: Product = {
      ...src,
      id: `prod-${Date.now()}`,
      name: {km: `${src.name.km} (ច្បាប់ចម្លង)`, en: `${src.name.en} (Copy)`},
      sku: `${src.sku}-COPY-${Math.floor(Math.random() * 90 + 10)}`,
      status: 'draft',
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await saveProduct(copy, true);
  };

  const adjustStock = (params: {
    shopId: string;
    productId: string;
    variantId?: string;
    delta: number;
    movementType: StockMovement['movementType'];
    reference: string;
  }) => {
    if (!isOnline) {
      return {ok: false, error: 'Official stock adjustments require an online connection.'};
    }
    const product = products.find((p) => p.id === params.productId && p.shopId === params.shopId);
    if (!product) return {ok: false, error: 'Product not found in authorized shop.'};

    if (params.variantId) {
      const variant = product.variants.find((v) => v.id === params.variantId);
      if (!variant) return {ok: false, error: 'Variant not found.'};
      if (variant.stock + params.delta < 0) {
        return {ok: false, error: 'Negative stock prevented by server validation.'};
      }
    } else if (product.stock + params.delta < 0) {
      return {ok: false, error: 'Negative stock prevented by server validation.'};
    }

    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== params.productId) return p;
        const nextVariants = params.variantId
          ? p.variants.map((v) => (v.id === params.variantId ? {...v, stock: v.stock + params.delta} : v))
          : p.variants;
        const nextStock = params.variantId
          ? nextVariants.reduce((sum, v) => sum + v.stock, 0)
          : p.stock + params.delta;
        return {...p, stock: nextStock, variants: nextVariants, updatedAt: new Date().toISOString()};
      }),
    );

    const movement: StockMovement = {
      id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      shopId: params.shopId,
      productId: product.id,
      productName: product.name.en,
      variantId: params.variantId,
      variantName: product.variants.find((v) => v.id === params.variantId)?.name,
      movementType: params.movementType,
      quantity: params.delta,
      reference: params.reference,
      createdBy: `${currentProfile.firstName} ${currentProfile.lastName || ''}`.trim(),
      createdAt: new Date().toISOString(),
    };
    setStockMovements((prev) => [movement, ...prev]);
    pushToast('success', 'Inventory adjusted and logged.');
    return {ok: true};
  };

  const saveCategory = (cat: Category) => {
    setCategories((prev) =>
      prev.some((c) => c.id === cat.id) ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat],
    );
    pushToast('success', 'Category saved.');
  };

  const deleteCategory = (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
    pushToast('info', 'Category removed.');
  };

  const saveCoupon = (coupon: Coupon) => {
    setCoupons((prev) =>
      prev.some((c) => c.id === coupon.id)
        ? prev.map((c) => (c.id === coupon.id ? coupon : c))
        : [...prev, coupon],
    );
    pushToast('success', 'Coupon saved.');
  };

  const saveShippingMethod = (method: ShippingMethod) => {
    setShippingMethods((prev) =>
      prev.some((m) => m.id === method.id)
        ? prev.map((m) => (m.id === method.id ? method : m))
        : [...prev, method],
    );
    pushToast('success', 'Shipping method saved.');
  };

  const saveDeliveryZone = (zone: DeliveryZone) => {
    setDeliveryZones((prev) =>
      prev.some((z) => z.id === zone.id) ? prev.map((z) => (z.id === zone.id ? zone : z)) : [...prev, zone],
    );
    pushToast('success', 'Delivery zone saved.');
  };

  const saveBanner = (banner: Banner) => {
    setBanners((prev) =>
      prev.some((b) => b.id === banner.id)
        ? prev.map((b) => (b.id === banner.id ? banner : b))
        : [...prev, banner],
    );
    pushToast('success', 'Banner saved.');
  };

  // Authoritative Guest Checkout Transaction
  const submitGuestOrder: AppContextValue['submitGuestOrder'] = async (input) => {
    if (!isOnline) {
      return {ok: false, error: 'Order placement requires an active internet connection to verify stock and pricing.'};
    }

    const replay = orderIdempotencyRef.current.get(input.idempotencyKey);
    if (replay) {
      return {ok: true, order: replay};
    }

    const shopCart = cart.filter((c) => c.shopId === input.shopId);
    if (shopCart.length === 0) {
      return {ok: false, error: 'Your cart is empty.'};
    }

    // Server-side price & stock validation
    const orderItems: Order['items'] = [];
    let subtotal = 0;

    for (const item of shopCart) {
      const serverProduct = products.find(
        (p) => p.id === item.productId && p.shopId === input.shopId && p.status === 'active',
      );
      if (!serverProduct) {
        return {ok: false, error: `Product "${item.productName.en}" is no longer available.`};
      }
      const serverVariant = item.variantId
        ? serverProduct.variants.find((v) => v.id === item.variantId)
        : undefined;
      const availableStock = serverVariant ? serverVariant.stock : serverProduct.stock;
      if (item.quantity > availableStock) {
        return {ok: false, error: `Insufficient stock for ${serverProduct.name.en} (only ${availableStock} left).`};
      }
      const authoritativeUnitPrice = serverVariant
        ? serverVariant.price
        : (serverProduct.salePrice ?? serverProduct.regularPrice);
      const lineTotal = Number((authoritativeUnitPrice * item.quantity).toFixed(2));
      subtotal += lineTotal;
      orderItems.push({
        id: `oi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: serverProduct.id,
        variantId: serverVariant?.id,
        productName: serverProduct.name,
        variantName: serverVariant?.name,
        sku: serverVariant?.sku || serverProduct.sku,
        unitPrice: authoritativeUnitPrice,
        quantity: item.quantity,
        discount: 0,
        total: lineTotal,
      });
    }

    const shipMethod = shippingMethods.find(
      (m) => m.id === input.shippingMethodId && m.shopId === input.shopId,
    );
    const zoneMatch = deliveryZones.find(
      (z) => z.shopId === input.shopId && z.district === input.district && z.active,
    );
    const shippingFee = shipMethod?.type === 'pickup' ? 0 : (zoneMatch?.fee ?? shipMethod?.baseFee ?? 0);

    let discountAmount = 0;
    let appliedCoupon: Coupon | undefined;
    if (input.couponCode?.trim()) {
      const code = input.couponCode.trim().toUpperCase();
      appliedCoupon = coupons.find((c) => c.shopId === input.shopId && c.code === code && c.active);
      if (!appliedCoupon) {
        return {ok: false, error: `Coupon "${code}" is invalid or inactive.`};
      }
      if (appliedCoupon.usedCount >= appliedCoupon.maxUses) {
        return {ok: false, error: `Coupon "${code}" usage limit reached.`};
      }
      if (new Date(appliedCoupon.expiresAt).getTime() < Date.now()) {
        return {ok: false, error: `Coupon "${code}" has expired.`};
      }
      if (subtotal < appliedCoupon.minOrderAmount) {
        return {ok: false, error: `Minimum order for "${code}" is $${appliedCoupon.minOrderAmount.toFixed(2)}.`};
      }
      discountAmount =
        appliedCoupon.discountType === 'percentage'
          ? Number(((subtotal * appliedCoupon.discountValue) / 100).toFixed(2))
          : Math.min(subtotal, appliedCoupon.discountValue);
    }

    const total = Number(Math.max(0, subtotal + shippingFee - discountAmount).toFixed(2));
    const shop = shops.find((s) => s.id === input.shopId);
    const prefix = (shop?.logoText || 'ORD').toUpperCase();
    const orderNumber = `${prefix}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`;
    const trackingToken = `TRK-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    // Atomic stock deduction
    for (const oi of orderItems) {
      adjustStock({
        shopId: input.shopId,
        productId: oi.productId,
        variantId: oi.variantId,
        delta: -oi.quantity,
        movementType: 'order_deduction',
        reference: orderNumber,
      });
    }

    if (appliedCoupon) {
      setCoupons((prev) =>
        prev.map((c) => (c.id === appliedCoupon!.id ? {...c, usedCount: c.usedCount + 1} : c)),
      );
    }

    const now = new Date().toISOString();
    const paymentStatus: Order['paymentStatus'] =
      input.paymentMethod === 'qr' && input.receiptImageData
        ? 'Pending Verification'
        : 'Unpaid';

    const newOrder: Order = {
      id: `ord-${Date.now()}`,
      shopId: input.shopId,
      orderNumber,
      trackingToken,
      customerName: input.customerName.trim(),
      customerPhone: input.customerPhone.trim(),
      customerTelegram: input.customerTelegram?.trim() || undefined,
      deliveryAddress: input.deliveryAddress.trim(),
      province: input.province,
      district: input.district,
      notes: input.notes?.trim(),
      shippingMethodId: input.shippingMethodId,
      shippingMethodName: shipMethod?.name.en || 'Delivery',
      couponCode: appliedCoupon?.code,
      subtotal,
      shippingFee,
      discountAmount,
      total,
      status: 'Pending',
      paymentMethod: input.paymentMethod,
      paymentStatus, // Never marked Paid on upload!
      receiptImageData: input.receiptImageData,
      receiptUploadedAt: input.receiptImageData ? now : undefined,
      idempotencyKey: input.idempotencyKey,
      items: orderItems,
      history: [
        {
          id: `h-${Date.now()}`,
          fromStatus: 'Created',
          toStatus: 'Pending',
          changedBy: 'Guest Checkout',
          note:
            input.paymentMethod === 'qr'
              ? 'Order placed with QR receipt pending owner verification'
              : input.paymentMethod === 'admin_link'
                ? 'Order created with shareable items link for Admin confirmation'
                : 'Direct purchase (COD) order placed (Unpaid)',
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    orderIdempotencyRef.current.set(input.idempotencyKey, newOrder);
    setOrders((prev) => [newOrder, ...prev]);

    setCustomers((prev) => {
      const existing = prev.find((c) => c.shopId === input.shopId && c.phone === newOrder.customerPhone);
      if (existing) {
        return prev.map((c) =>
          c.id === existing.id
            ? {...c, ordersCount: c.ordersCount + 1, totalSpent: c.totalSpent + total, lastOrderAt: now}
            : c,
        );
      }
      return [
        {
          id: `cust-${Date.now()}`,
          shopId: input.shopId,
          name: newOrder.customerName,
          phone: newOrder.customerPhone,
          province: newOrder.province,
          district: newOrder.district,
          address: newOrder.deliveryAddress,
          ordersCount: 1,
          totalSpent: total,
          lastOrderAt: now,
        },
        ...prev,
      ];
    });

    // Deduplicated notification + ready-to-send Telegram payment link & item summary
    const eventKey = `new_order:${newOrder.id}`;
    const paymentLinkUrl = shop
      ? buildOrderShareUrl(shop.slug, newOrder.orderNumber, newOrder.trackingToken, {pay: true})
      : '';
    const telegramMessage = shop
      ? buildCustomerPaymentTelegramMessage(shop, newOrder, paymentLinkUrl)
      : '';
    const telegramHref = shop
      ? buildCustomerTelegramSendHref(newOrder.customerTelegram, paymentLinkUrl, telegramMessage)
      : '';

    setNotifications((prev) => {
      if (prev.some((n) => n.eventKey === eventKey)) return prev;
      const itemsToAdd: NotificationItem[] = [
        {
          id: `notif-${Date.now()}`,
          shopId: input.shopId,
          channel: 'in_app',
          type: 'new_order',
          title: {km: `ការបញ្ជាទិញថ្មី ${orderNumber}`, en: `New Order ${orderNumber}`},
          message: {
            km: `អតិថិជន ${newOrder.customerName} បានបញ្ជាទិញទឹកប្រាក់ $${total.toFixed(2)}`,
            en: `${newOrder.customerName} placed an order for $${total.toFixed(2)}`,
          },
          read: false,
          eventKey,
          orderId: newOrder.id,
          createdAt: now,
        },
      ];
      if (shop && shop.autoSendTelegramOrderSummary !== false) {
        itemsToAdd.unshift({
          id: `notif-tg-${Date.now()}`,
          shopId: input.shopId,
          channel: 'telegram',
          type: 'new_order',
          title: {
            km: `ផ្ញើ Link បង់ប្រាក់តាម Telegram · ${orderNumber}`,
            en: `Send Telegram Payment Link · ${orderNumber}`,
          },
          message: {
            km: `បញ្ជីទំនិញ និង Link បង់ប្រាក់ផ្ទាល់សម្រាប់ ${newOrder.customerName} រួចរាល់`,
            en: `Direct payment link & item summary ready for ${newOrder.customerName}`,
          },
          read: false,
          eventKey: `tg_dispatch:${newOrder.id}`,
          orderId: newOrder.id,
          actionUrl: telegramHref,
          actionPayload: telegramMessage,
          createdAt: now,
        });
      }
      return [...itemsToAdd, ...prev];
    });

    await clearCart();
    return {ok: true, order: newOrder};
  };

  const transitionOrderStatus = (orderId: string, toStatus: OrderStatus, note = '') => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return {ok: false, error: 'Order not found.'};
    const allowed = VALID_ORDER_TRANSITIONS[order.status] || [];
    if (!allowed.includes(toStatus)) {
      return {ok: false, error: `Invalid transition from ${order.status} to ${toStatus}.`};
    }

    // Explicit cancellation / refund stock restoration
    if (toStatus === 'Cancelled' || toStatus === 'Refunded') {
      for (const item of order.items) {
        adjustStock({
          shopId: order.shopId,
          productId: item.productId,
          variantId: item.variantId,
          delta: item.quantity,
          movementType: toStatus === 'Cancelled' ? 'cancel_restore' : 'refund_restore',
          reference: order.orderNumber,
        });
      }
    }

    const now = new Date().toISOString();
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: toStatus,
              paymentStatus: toStatus === 'Refunded' ? 'Refunded' : o.paymentStatus,
              updatedAt: now,
              history: [
                ...o.history,
                {
                  id: `h-${Date.now()}`,
                  fromStatus: o.status,
                  toStatus,
                  changedBy: `${currentProfile.firstName} ${currentProfile.lastName || ''}`.trim(),
                  note: note || `Status updated to ${toStatus}`,
                  createdAt: now,
                },
              ],
            }
          : o,
      ),
    );
    pushToast('success', `Order ${order.orderNumber} updated to ${toStatus}.`);
    return {ok: true};
  };

  const verifyOrderPayment = (
    orderId: string,
    decision: 'approved' | 'rejected' | 'cod_collected',
    note = '',
  ) => {
    const now = new Date().toISOString();
    const verifier = `${currentProfile.firstName} ${currentProfile.lastName || ''}`.trim();
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const nextPayStatus: Order['paymentStatus'] =
          decision === 'rejected' ? 'Rejected' : 'Paid';
        const nextStatus: OrderStatus =
          decision === 'approved' && o.status === 'Pending' ? 'Confirmed' : o.status;
        return {
          ...o,
          status: nextStatus,
          paymentStatus: nextPayStatus,
          verifiedBy: verifier,
          verifiedAt: now,
          verificationNote: note,
          updatedAt: now,
          history: [
            ...o.history,
            {
              id: `h-${Date.now()}`,
              fromStatus: o.status,
              toStatus: nextStatus,
              changedBy: verifier,
              note:
                decision === 'approved'
                  ? `Payment Approved${note ? `: ${note}` : ''}`
                  : decision === 'rejected'
                    ? `Payment Rejected${note ? `: ${note}` : ''}`
                    : `Direct / COD Payment Collected${note ? `: ${note}` : ''}`,
              createdAt: now,
            },
          ],
        };
      }),
    );
    pushToast('success', 'Payment verification recorded.');
  };

  const markOrderTelegramSent = (orderId: string, customerTelegram?: string) => {
    const now = new Date().toISOString();
    const sender = `${currentProfile.firstName} ${currentProfile.lastName || ''}`.trim();
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              customerTelegram: customerTelegram?.trim() || o.customerTelegram,
              telegramDispatchAt: now,
              updatedAt: now,
              history: [
                ...o.history,
                {
                  id: `h-${Date.now()}`,
                  fromStatus: o.status,
                  toStatus: o.status,
                  changedBy: sender,
                  note: `Sent direct payment link & item summary via Telegram${customerTelegram ? ` (${customerTelegram})` : ''}`,
                  createdAt: now,
                },
              ],
            }
          : o,
      ),
    );
    setNotifications((prev) =>
      prev.map((n) => (n.orderId === orderId && n.channel === 'telegram' ? {...n, read: true} : n)),
    );
    pushToast('success', 'Telegram payment link & item summary dispatched.');
  };

  const uploadOrderReceipt = (orderId: string, receiptImageData: string) => {
    const now = new Date().toISOString();
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              paymentMethod: 'qr',
              paymentStatus: 'Pending Verification',
              receiptImageData,
              receiptUploadedAt: now,
              updatedAt: now,
              history: [
                ...o.history,
                {
                  id: `h-${Date.now()}`,
                  fromStatus: o.status,
                  toStatus: o.status,
                  changedBy: 'Customer Payment Link',
                  note: 'Customer uploaded QR payment receipt via direct payment link',
                  createdAt: now,
                },
              ],
            }
          : o,
      ),
    );
    pushToast('success', 'Receipt uploaded! Pending shop owner verification.');
  };

  const trackOrderPublic: AppContextValue['trackOrderPublic'] = (shopSlug, orderNumber, phoneOrToken) => {
    const now = Date.now();
    trackingHitsRef.current.timestamps = trackingHitsRef.current.timestamps.filter((t) => now - t < 60_000);
    if (trackingHitsRef.current.timestamps.length >= 15) {
      return {ok: false, error: 'Rate limit exceeded. Please wait a moment before tracking again.'};
    }
    trackingHitsRef.current.timestamps.push(now);

    const shop = shops.find((s) => s.slug === shopSlug);
    if (!shop) return {ok: false, error: 'Shop not found.'};

    const match = orders.find(
      (o) =>
        o.shopId === shop.id &&
        o.orderNumber.toLowerCase() === orderNumber.trim().toLowerCase() &&
        (o.customerPhone.replace(/\s+/g, '') === phoneOrToken.replace(/\s+/g, '') ||
          o.trackingToken.toLowerCase() === phoneOrToken.trim().toLowerCase()),
    );

    if (!match) {
      return {ok: false, error: 'No matching order found. Check order number and phone or tracking token.'};
    }

    return {
      ok: true,
      summary: {
        orderNumber: match.orderNumber,
        shopName: shop.name,
        status: match.status,
        paymentStatus: match.paymentStatus,
        createdAt: match.createdAt,
        itemsSummary: match.items.map((i) => `${i.quantity}x ${i.productName.en}`).join(', '),
        total: match.total,
        currency: shop.currency,
        exchangeRate: shop.exchangeRate,
      },
    };
  };

  const submitSubscriptionPayment = (shopId: string, planId: string, receiptPreview: string) => {
    const shop = shops.find((s) => s.id === shopId);
    const plan = plans.find((p) => p.id === planId);
    if (!shop || !plan) return;
    const sub = subscriptions.find((s) => s.shopId === shopId);
    const pp: PlatformPayment = {
      id: `pp-${Date.now()}`,
      shopId,
      shopName: shop.name.en,
      subscriptionId: sub?.id || `sub-${shopId}`,
      planName: `${plan.name.en} ($${plan.priceMonthly}/mo)`,
      amount: plan.priceMonthly,
      status: 'Pending Verification',
      receiptPreview,
      submittedAt: new Date().toISOString(),
    };
    setPlatformPayments((prev) => [pp, ...prev]);
    pushToast('info', 'Subscription receipt submitted for Super Admin review.');
  };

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

    const syncServerAuditLogs = useCallback(
      async (token: string) => {
        try {
          const res = await fetch('/api/admin/audit-logs', {
            headers: {Authorization: `Bearer ${token}`},
          });
          if (!res.ok) return;
          const data = (await res.json()) as {logs?: AdminLog[]};
          if (Array.isArray(data.logs)) {
            mergeAdminAuditLogs(data.logs);
          }
        } catch {
          // Offline or server unavailable; local log cache remains intact
        }
      },
      [mergeAdminAuditLogs],
    );

    const refreshAdminBootstrapStatus = useCallback(async () => {
      try {
        const token = adminBearerTokenRef.current;
        const res = await fetch('/api/admin/bootstrap/status', {
          headers: token ? {Authorization: `Bearer ${token}`} : undefined,
        });
        if (!res.ok) return null;
        const status = (await res.json()) as AdminBootstrapStatus;
        setAdminBootstrapStatus(status);
        if (!status.verified && token) {
          adminBearerTokenRef.current = null;
          setAdminBearerToken(null);
          setAdminSessionExpiresAt(null);
        }
        return status;
      } catch {
        return null;
      }
    }, []);

    const recordAdminAudit: AppContextValue['recordAdminAudit'] = useCallback(
      async (entry) => {
        const tempId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const actorName =
          `${currentProfile.firstName} ${currentProfile.lastName || ''}`.trim() || 'Super Admin';
        const clientLog: AdminLog = {
          id: tempId,
          actorName,
          action: entry.action,
          targetType: entry.targetType,
          targetId: entry.targetId,
          details: entry.details,
          severity: entry.severity || 'info',
          source: 'client',
          createdAt: new Date().toISOString(),
        };
        setAdminLogs((prev) => [clientLog, ...prev]);

        const token = adminBearerTokenRef.current;
        if (!token) return;

        try {
          const res = await fetch('/api/admin/audit-logs', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              action: entry.action,
              targetType: entry.targetType,
              targetId: entry.targetId,
              details: entry.details,
              severity: entry.severity || 'info',
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {entry?: AdminLog};
            if (data.entry) {
              setAdminLogs((prev) => prev.map((l) => (l.id === tempId ? data.entry! : l)));
            }
          }
        } catch {
          // Keep client audit log entry if request fails transiently
        }
      },
      [currentProfile.firstName, currentProfile.lastName],
    );

    const claimAdminBootstrap: AppContextValue['claimAdminBootstrap'] = async (passcode, actorName) => {
      const adminProf = profiles.find((p) => p.role === 'super_admin');
      const resolvedActor = actorName?.trim() || adminProf?.firstName || 'Vannak Admin';
      try {
        const res = await fetch('/api/admin/bootstrap/claim', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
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
        adminBearerTokenRef.current = data.token;
        setAdminBearerToken(data.token);
        setAdminSessionExpiresAt(data.expiresAt || null);
        if (adminProf) {
          setCurrentProfileId(adminProf.id);
        }
        if (data.auditEntry) {
          mergeAdminAuditLogs([data.auditEntry]);
        }
        await refreshAdminBootstrapStatus();
        await syncServerAuditLogs(data.token);
        pushToast('success', 'Super Admin bootstrap passcode claimed and verified.');
        return {ok: true};
      } catch {
        return {ok: false, error: 'Unable to reach verification server.'};
      }
    };

    const verifyAdminBootstrap: AppContextValue['verifyAdminBootstrap'] = async (passcode) => {
      const adminProf = profiles.find((p) => p.role === 'super_admin');
      const resolvedActor = adminProf?.firstName || 'Vannak Admin';
      try {
        const res = await fetch('/api/admin/auth/verify', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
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
          if (data.auditEntry) {
            mergeAdminAuditLogs([data.auditEntry]);
          }
          return {ok: false, error: data.error || 'Invalid Super Admin bootstrap credentials.'};
        }
        adminBearerTokenRef.current = data.token;
        setAdminBearerToken(data.token);
        setAdminSessionExpiresAt(data.expiresAt || null);
        if (adminProf) {
          setCurrentProfileId(adminProf.id);
        }
        if (data.auditEntry) {
          mergeAdminAuditLogs([data.auditEntry]);
        }
        await refreshAdminBootstrapStatus();
        await syncServerAuditLogs(data.token);
        pushToast('success', 'Super Admin session verified.');
        return {ok: true};
      } catch {
        return {ok: false, error: 'Unable to reach verification server.'};
      }
    };

    const lockAdminConsole = async (returnToHub = true) => {
      const token = adminBearerTokenRef.current;
      if (token) {
        try {
          const res = await fetch('/api/admin/auth/logout', {
            method: 'POST',
            headers: {Authorization: `Bearer ${token}`},
          });
          if (res.ok) {
            const data = (await res.json()) as {auditEntry?: AdminLog};
            if (data.auditEntry) {
              mergeAdminAuditLogs([data.auditEntry]);
            }
          }
        } catch {
          // Proceed with local lock even if network request fails
        }
      }
      adminBearerTokenRef.current = null;
      setAdminBearerToken(null);
      setAdminSessionExpiresAt(null);
      const firstOwner = profiles.find((p) => p.role === 'shop_owner');
      if (firstOwner) {
        setCurrentProfileId(firstOwner.id);
      }
      await refreshAdminBootstrapStatus();
      if (returnToHub) {
        setWorkspace('hub');
      }
      pushToast('info', 'Super Admin session locked.');
    };

    const reviewPlatformPayment = (paymentId: string, decision: 'Paid' | 'Rejected', note = '') => {
    if (!adminBearerTokenRef.current || currentProfile.role !== 'super_admin') {
      pushToast('error', 'Super Admin verification required.');
      return;
    }
    const reviewer = `${currentProfile.firstName} ${currentProfile.lastName || ''}`.trim();
    const now = new Date().toISOString();
    const target = platformPayments.find((p) => p.id === paymentId);
    if (!target) return;

    setPlatformPayments((prev) =>
      prev.map((p) =>
        p.id === paymentId
          ? {...p, status: decision, reviewedBy: reviewer, reviewedAt: now, note}
          : p,
      ),
    );

    if (decision === 'Paid') {
      const matchedPlan = plans.find((pl) => target.planName.includes(pl.name.en));
      if (matchedPlan) {
        setSubscriptions((prev) =>
          prev.map((s) =>
            s.shopId === target.shopId
              ? {
                  ...s,
                  planId: matchedPlan.id,
                  status: 'active',
                  startsAt: now,
                  endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
                }
              : s,
          ),
        );
      }
    }

    void recordAdminAudit({
      action: decision === 'Paid' ? 'APPROVE_PLATFORM_PAYMENT' : 'REJECT_PLATFORM_PAYMENT',
      targetType: 'platform_payment',
      targetId: paymentId,
      details: `${decision} $${target.amount.toFixed(2)} for ${target.shopName}${note ? ` (${note})` : ''}`,
      severity: decision === 'Paid' ? 'info' : 'warning',
    });
    pushToast('success', `Platform payment marked ${decision}.`);
  };

  const toggleShopStatusAdmin = (shopId: string, status: Shop['status']) => {
    if (!adminBearerTokenRef.current || currentProfile.role !== 'super_admin') {
      pushToast('error', 'Super Admin verification required.');
      return;
    }
    setShops((prev) => prev.map((s) => (s.id === shopId ? {...s, status} : s)));
    void recordAdminAudit({
      action: `SET_SHOP_STATUS_${status.toUpperCase()}`,
      targetType: 'shop',
      targetId: shopId,
      details: `Updated shop status to ${status} (business data preserved)`,
      severity: status === 'suspended' ? 'warning' : 'info',
    });
    pushToast('info', `Shop status set to ${status}.`);
  };

  const updateShopAdmin = (shopId: string, patch: Partial<Shop>) => {
    if (!adminBearerTokenRef.current || currentProfile.role !== 'super_admin') {
      return {ok: false, error: 'Super Admin verification required.'};
    }
    const res = updateShop(shopId, patch);
    if (res.ok) {
      void recordAdminAudit({
        action: 'ADMIN_EDIT_SHOP',
        targetType: 'shop',
        targetId: shopId,
        details: `Super Admin updated shop details (${patch.slug || shopId})`,
        severity: 'warning',
      });
    }
    return res;
  };

  const addSupportTicket = (shopId: string, subject: string, message: string) => {
    const shop = shops.find((s) => s.id === shopId);
    setTickets((prev) => [
      {
        id: `tkt-${Date.now()}`,
        shopId,
        shopName: shop?.name.en || 'Shop',
        subject,
        message,
        status: 'open',
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    pushToast('success', 'Support ticket submitted.');
  };

  const resolveTicketAdmin = (ticketId: string, reply: string) => {
    if (!adminBearerTokenRef.current || currentProfile.role !== 'super_admin') {
      pushToast('error', 'Super Admin verification required.');
      return;
    }
    const target = tickets.find((t) => t.id === ticketId);
    setTickets((prev) =>
      prev.map((t) => (t.id === ticketId ? {...t, status: 'resolved', reply} : t)),
    );
    void recordAdminAudit({
      action: 'RESOLVE_SUPPORT_TICKET',
      targetType: 'support_ticket',
      targetId: ticketId,
      details: `Resolved ticket "${target?.subject || ticketId}" for ${target?.shopName || 'shop'}`,
      severity: 'info',
    });
    pushToast('success', 'Support ticket resolved.');
  };

  const markNotificationRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? {...n, read: true} : n)));
  };

  const simulateServerVersionBump = (productId: string) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? {...p, version: p.version + 1, regularPrice: p.regularPrice + 0.5} : p)),
    );
    pushToast('info', 'Simulated remote server edit (+1 version, +$0.50 price) for conflict testing.');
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
        currentProfile,
        switchProfile,
        registerTelegramUser,
        autoContinueWithTelegram,
        isOnline,
        simulatedOffline,
        setSimulatedOffline,
        syncOutbox,
        lastSyncedAt,
        isSyncing,
        triggerSyncNow,
        resolveSyncConflict,
        shopTypes,
        setShopTypes,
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
        createShopFromWizard,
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
        submitGuestOrder,
        transitionOrderStatus,
        verifyOrderPayment,
        markOrderTelegramSent,
        uploadOrderReceipt,
        trackOrderPublic,
        submitSubscriptionPayment,
        reviewPlatformPayment,
        toggleShopStatusAdmin,
        updateShopAdmin,
        addSupportTicket,
        resolveTicketAdmin,
        markNotificationRead,
        simulateServerVersionBump,
        adminVerified: Boolean(adminBearerToken && currentProfile.role === 'super_admin'),
        adminSessionExpiresAt,
        adminBootstrapStatus,
        refreshAdminBootstrapStatus,
        claimAdminBootstrap,
        verifyAdminBootstrap,
        lockAdminConsole,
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
