import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FolderTree,
  HelpCircle,
  Image,
  KeyRound,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Package,
  Plus,
  QrCode,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Store,
  TicketPercent,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {SyncBar} from '../../components/common/SyncBar';
import {EmptyState, LanguageToggle, StatusLabel} from '../../components/common/UIPrimitives';
import {useTranslation} from '../../i18n';
import {
  buildCustomerPaymentTelegramMessage,
  buildCustomerTelegramSendHref,
  buildOrderShareUrl,
} from '../../lib/orderLink';
import {sanitizeSafeHref} from '../../lib/sanitize';
import {useApp} from '../../stores/AppContext';
import {
  OwnerCategoriesModule,
  OwnerCustomersModule,
  OwnerInventoryModule,
  OwnerMarketingModule,
  OwnerReportsAndLinkModule,
  OwnerShippingModule,
} from './OwnerOperationsModules';
import {OwnerOrdersModule, OwnerPaymentsModule} from './OwnerOrdersPaymentsModule';
import {OwnerProductsModule} from './OwnerProductsModule';

type OwnerTab =
  | 'dashboard'
  | 'myShop'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'payments'
  | 'shipping'
  | 'coupons'
  | 'banners'
  | 'reports'
  | 'shopLink'
  | 'subscription'
  | 'settings'
  | 'support';

export const OwnerDashboardView: React.FC = () => {
  const {locale, t, pick, formatDualPrice, formatDate} = useTranslation();
  const isKm = locale === 'km';
  const {
    setWorkspace,
    ownerInitialTab,
    setOwnerInitialTab,
    setActiveStoreSlug,
    currentOwnerShop,
    currentProfile,
    ownerVerified,
    loginShopOwner,
    authenticateTelegramWebApp,
    logoutShopOwner,
    products,
    orders,
    subscriptions,
    plans,
    platformPayments,
    notifications,
    markNotificationRead,
    markOrderTelegramSent,
    pushToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<OwnerTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  // Shop Owner Sign-In state
  const [loginUsername, setLoginUsername] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [tgWebAppInitData, setTgWebAppInitData] = useState<string>(() => {
    const tg = (
      window as Window & {
        Telegram?: {WebApp?: {initData?: string}};
      }
    ).Telegram?.WebApp;
    return tg?.initData || '';
  });
  const autoTgLoginTriedRef = React.useRef(false);

  useEffect(() => {
    const tg = (
      window as Window & {
        Telegram?: {WebApp?: {ready?: () => void; expand?: () => void; initData?: string}};
      }
    ).Telegram?.WebApp;
    tg?.ready?.();
    tg?.expand?.();

    const syncInitData = () => {
      const current = (
        window as Window & {
          Telegram?: {WebApp?: {initData?: string}};
        }
      ).Telegram?.WebApp?.initData;
      if (current) {
        setTgWebAppInitData(current);
      }
      return current || '';
    };

    const immediate = syncInitData();
    if (immediate) return;
    const timers = [
      window.setTimeout(syncInitData, 200),
      window.setTimeout(syncInitData, 650),
    ];
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, []);

  useEffect(() => {
    if (ownerVerified && currentOwnerShop) return;
    if (!tgWebAppInitData || autoTgLoginTriedRef.current) return;
    autoTgLoginTriedRef.current = true;
    setAuthLoading(true);
    void authenticateTelegramWebApp(tgWebAppInitData, {checkOnly: true})
      .then((res) => {
        if (!res.ok && res.code !== 'TELEGRAM_BOT_TOKEN_MISSING' && res.error) {
          setAuthError(res.error);
        }
      })
      .finally(() => setAuthLoading(false));
  }, [tgWebAppInitData, ownerVerified, currentOwnerShop, authenticateTelegramWebApp]);

  useEffect(() => {
    if (ownerInitialTab) {
      setActiveTab(ownerInitialTab as OwnerTab);
      setOwnerInitialTab(null);
    }
  }, [ownerInitialTab, setOwnerInitialTab]);

  const navItems: {id: OwnerTab; label: string; icon: React.ComponentType<{className?: string}>}[] = [
    {id: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard},
    {id: 'myShop', label: t('nav.myShop'), icon: Store},
    {id: 'products', label: t('nav.products'), icon: Package},
    {id: 'categories', label: t('nav.categories'), icon: FolderTree},
    {id: 'inventory', label: t('nav.inventory'), icon: Boxes},
    {id: 'orders', label: t('nav.orders'), icon: ShoppingCart},
    {id: 'customers', label: t('nav.customers'), icon: Users},
    {id: 'payments', label: t('nav.payments'), icon: CreditCard},
    {id: 'shipping', label: t('nav.shipping'), icon: Truck},
    {id: 'coupons', label: t('nav.coupons'), icon: TicketPercent},
    {id: 'banners', label: t('nav.banners'), icon: Image},
    {id: 'reports', label: t('nav.reports'), icon: BarChart3},
    {id: 'shopLink', label: t('nav.shopLink'), icon: Link2},
    {id: 'subscription', label: t('nav.subscription'), icon: Sparkles},
    {id: 'settings', label: t('nav.settings'), icon: Settings},
    {id: 'support', label: t('nav.support'), icon: HelpCircle},
  ];

  const shopOrders = useMemo(
    () => (currentOwnerShop ? orders.filter((o) => o.shopId === currentOwnerShop.id) : []),
    [orders, currentOwnerShop],
  );
  const shopProducts = useMemo(
    () => (currentOwnerShop ? products.filter((p) => p.shopId === currentOwnerShop.id) : []),
    [products, currentOwnerShop],
  );
  const shopNotifications = useMemo(
    () => (currentOwnerShop ? notifications.filter((n) => n.shopId === currentOwnerShop.id) : []),
    [notifications, currentOwnerShop],
  );
  const unreadCount = shopNotifications.filter((n) => !n.read).length;

  const topProducts = useMemo(() => {
    const tally = new Map<string, {name: string; qty: number; rev: number}>();
    for (const o of shopOrders) {
      if (o.status === 'Cancelled') continue;
      for (const item of o.items) {
        const cur = tally.get(item.productId) || {name: pick(item.productName), qty: 0, rev: 0};
        cur.qty += item.quantity;
        cur.rev += item.total;
        tally.set(item.productId, cur);
      }
    }
    return Array.from(tally.values()).sort((a, b) => b.rev - a.rev).slice(0, 5);
  }, [shopOrders, pick]);

  const handleOwnerAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmedPass = passcodeInput.trim();
    if (!trimmedPass) {
      setAuthError('Please enter your owner access passcode.');
      return;
    }
    if (!loginUsername.trim()) {
      setAuthError('Please enter your Telegram @username or ID.');
      return;
    }
    setAuthLoading(true);
    const res = await loginShopOwner(loginUsername.trim(), trimmedPass);
    setAuthLoading(false);
    if (!res.ok) {
      setAuthError(res.error || 'Invalid credentials.');
      return;
    }
    setPasscodeInput('');
  };

  if (!ownerVerified || !currentOwnerShop) {
    return (
      <div className="min-h-screen bg-[#eceffd] text-[#1e2547] flex flex-col">
        <header className="px-4 lg:px-6 pt-3 pb-2">
          <div className="soft-card-sm mx-auto max-w-5xl flex items-center justify-between px-4 py-2.5">
            <button
              type="button"
              onClick={() => {
                window.location.hash = '';
                setWorkspace('hub');
              }}
              className="text-xs font-semibold text-[#7880a0] hover:text-[#544ee8]"
            >
              ← {t('nav.hub')}
            </button>
            <LanguageToggle />
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4">
          <div className="mx-auto grid w-full max-w-4xl grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 soft-card p-6 sm:p-7 space-y-5">
              <div className="flex items-center gap-3">
                <div className="soft-icon-tile-solid flex h-11 w-11 shrink-0 items-center justify-center">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="text-lg font-bold text-[#1e2547]">Shop Owner Sign-In</h1>
                  <p className="text-xs text-[#6c7496]">
                    Verified Shop Owner account required · Strictly isolated to your own shop
                  </p>
                </div>
              </div>

              {tgWebAppInitData && (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={async () => {
                    setAuthLoading(true);
                    const res = await authenticateTelegramWebApp(tgWebAppInitData);
                    setAuthLoading(false);
                    if (!res.ok) setAuthError(res.error || 'Telegram authentication failed.');
                  }}
                  className="soft-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-full py-2.5 text-xs font-bold"
                >
                  <Send className="h-3.5 w-3.5" /> Sign in with Telegram Mini App
                </button>
              )}

              <form onSubmit={handleOwnerAuthSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-[#4b5378]">Telegram @username or User ID</label>
                  <input
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="@your_telegram_username"
                    required
                    className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#544ee8]/30"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-[#4b5378]">
                    Access Passcode
                  </label>
                  <input
                    type="password"
                    value={passcodeInput}
                    onChange={(e) => {
                      setPasscodeInput(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    placeholder="Enter shop owner passcode"
                    required
                    className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#544ee8]/30"
                  />
                </div>

                {authError && (
                  <div className="flex items-start gap-2 rounded-2xl bg-rose-50 border border-rose-200 p-3 text-rose-800">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{authError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading}
                  className="soft-btn-primary w-full rounded-full py-3 text-xs font-bold disabled:opacity-50"
                >
                  {authLoading ? 'Verifying...' : 'Sign In to Owner Dashboard'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-5 soft-card p-6 space-y-4">
              <div className="soft-icon-tile flex h-11 w-11 items-center justify-center">
                <Sparkles className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#1e2547]">New Merchant? Telegram Bot Auto-Setup</h2>
              <p className="text-xs text-[#7880a0] leading-relaxed">
                1 Telegram ID = 1 Shop. Connect once via Telegram Bot to auto-create your shop, then customize everything in Admin.
              </p>
              <button
                type="button"
                onClick={() => setWorkspace('onboarding')}
                className="soft-btn-primary w-full rounded-full py-2.5 text-xs font-bold"
              >
                Open Telegram Bot Setup →
              </button>
              {ownerVerified && !currentOwnerShop && (
                <EmptyState
                  title="No shop linked yet"
                  description="Create your storefront to unlock the Owner Dashboard."
                  actionLabel="Launch Wizard"
                  onAction={() => setWorkspace('onboarding')}
                />
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  const validOrders = shopOrders.filter((o) => o.status !== 'Cancelled');
  const paidSales = shopOrders.filter((o) => o.paymentStatus === 'Paid').reduce((s, o) => s + o.total, 0);
  const pendingVerificationOrders = shopOrders.filter((o) => o.paymentStatus === 'Pending Verification');
  const pendingPaymentAmount = shopOrders
    .filter((o) => o.paymentStatus === 'Pending Verification' || o.paymentStatus === 'Unpaid')
    .reduce((s, o) => s + o.total, 0);
  const pendingOrdersCount = shopOrders.filter((o) => o.status === 'Pending').length;
  const lowStockCount = shopProducts.filter((p) => p.stock <= p.lowStockThreshold).length;

  const shopSub = subscriptions.find((s) => s.shopId === currentOwnerShop.id);
  const currentPlan = plans.find((p) => p.id === shopSub?.planId) || plans[0];
  const hasPendingSubReceipt = platformPayments.some(
    (pp) => pp.shopId === currentOwnerShop.id && pp.status === 'Pending Verification',
  );
  const endsMs = shopSub ? Date.parse(shopSub.endsAt) : NaN;
  const daysRemaining = Number.isFinite(endsMs)
    ? Math.max(0, Math.ceil((endsMs - Date.now()) / 86_400_000))
    : 0;
  const isShopClosedByExpiry =
    currentOwnerShop.disabledReason === 'subscription_expired' ||
    shopSub?.status === 'expired' ||
    (Number.isFinite(endsMs) && endsMs <= Date.now());
  const isShopClosed = currentOwnerShop.status !== 'active';
  const isTrialPlan = Boolean(shopSub?.isTrial || currentPlan?.priceMonthly === 0);
  const paidDual = formatDualPrice(paidSales, currentOwnerShop.currency, currentOwnerShop.exchangeRate);
  const pendingDual = formatDualPrice(pendingPaymentAmount, currentOwnerShop.currency, currentOwnerShop.exchangeRate);

  return (
    <div className="min-h-screen bg-[#eceffd] text-[#1e2547] flex flex-col">
      <SyncBar />

      {/* Floating Header */}
      <header className="no-print sticky top-0 z-30 bg-[#eceffd]/90 backdrop-blur-md px-4 lg:px-6 pt-3 pb-2">
        <div className="soft-card-sm flex items-center justify-between gap-4 px-4 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden soft-icon-tile p-2"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.hash = '';
                setWorkspace('hub');
              }}
              className="text-xs font-semibold text-[#7880a0] hover:text-[#544ee8] whitespace-nowrap shrink-0"
            >
              ← {t('nav.hub')}
            </button>
            <span aria-hidden="true" className="text-[#c7cdf0]">/</span>
            <span className="text-sm font-bold text-[#1e2547] truncate">
              {pick(currentOwnerShop.name)}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              @{currentProfile?.username || 'owner'}
            </span>
            <button
              type="button"
              onClick={() => void logoutShopOwner(true)}
              className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
              title="Sign out of owner session"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative soft-icon-tile p-2"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#544ee8] text-[10px] font-bold text-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
              {showNotifications && (
                <div className="soft-card absolute right-0 mt-2 w-80 p-3 z-40">
                  <div className="text-xs font-bold text-[#1e2547] pb-2 border-b border-[#eef0ff]">
                    Notifications ({shopNotifications.length})
                  </div>
                  <div className="mt-2 max-h-72 overflow-y-auto space-y-2">
                    {shopNotifications.map((n) => (
                      <div
                        key={n.id}
                        className={`w-full rounded-xl p-2.5 text-left text-xs ${
                          n.read ? 'bg-white text-[#7880a0]' : 'bg-[#eef0ff] text-[#1e2547]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => markNotificationRead(n.id)}
                          className="w-full text-left"
                        >
                          <div className="font-semibold">{pick(n.title)}</div>
                          <div className="mt-0.5">{pick(n.message)}</div>
                        </button>
                        {n.actionUrl && (() => {
                          const safeActionUrl = sanitizeSafeHref(n.actionUrl);
                          if (!safeActionUrl) return null;
                          return (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <a
                                href={safeActionUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => {
                                  if (n.actionPayload) navigator.clipboard?.writeText(n.actionPayload);
                                  if (n.orderId) void markOrderTelegramSent(n.orderId);
                                  else void markNotificationRead(n.id);
                                }}
                                className="soft-btn-primary inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                              >
                                <Send className="h-3 w-3" /> Send via Telegram
                              </a>
                              {n.actionPayload && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(n.actionPayload || '');
                                    pushToast('success', 'Payment link & item summary copied.');
                                  }}
                                  className="soft-btn-secondary inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  <Copy className="h-3 w-3" /> Copy
                                </button>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <LanguageToggle />

            <button
              type="button"
              onClick={() => {
                setActiveStoreSlug(currentOwnerShop.slug);
                window.location.hash = `#/shop/${currentOwnerShop.slug}`;
                setWorkspace('storefront');
              }}
              className="hidden sm:inline-flex soft-btn-primary items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Storefront
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 px-4 lg:px-6 gap-5 pt-2">
        {/* Soft White Sidebar */}
        <aside
          className={`no-print ${
            mobileMenuOpen ? 'fixed inset-y-0 left-0 z-40 block w-64 m-2' : 'hidden'
          } lg:block lg:w-56 shrink-0 soft-card p-3 overflow-y-auto h-fit lg:sticky lg:top-20`}
        >
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                    active
                      ? 'soft-btn-primary'
                      : 'text-[#6c7496] hover:bg-[#eef0ff] hover:text-[#544ee8]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Content Viewport */}
        <main className="flex-1 pb-24 lg:pb-10 max-w-6xl min-w-0 space-y-5">
          {/* Top Subscription & Auto-Close Status Banner */}
          {isShopClosed ? (
            <div className="soft-card bg-rose-50/95 border border-rose-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-rose-900">
                    {isShopClosedByExpiry
                      ? isKm
                        ? 'ហាងរបស់អ្នកត្រូវបានបិទដោយស្វ័យប្រវត្តិ (គម្រោងសេវាផុតកំណត់)'
                        : 'Your shop is auto-closed (Subscription Expired)'
                      : isKm
                        ? 'ហាងរបស់អ្នកត្រូវបានផ្អាកបណ្ដោះអាសន្ន'
                        : 'Your shop is temporarily paused'}
                  </div>
                  <p className="mt-0.5 text-xs text-rose-800/90 leading-relaxed">
                    {hasPendingSubReceipt
                      ? isKm
                        ? 'យើងបានទទួលវិក្កយបត្ររបស់អ្នក និងបានជូនដំណឹង Super Admin តាម Bot រួចហើយ។ ហាងនឹងបើកដំណើរការវិញដោយស្វ័យប្រវត្តិភ្លាមៗពេលអនុម័ត។'
                        : 'Your receipt is submitted and Super Admin has been notified via Telegram Bot. Your shop will reopen automatically once approved.'
                      : isKm
                        ? 'សូមស្កេន QR បង់ប្រាក់ និងបង្ហោះវិក្កយបត្រ ដើម្បីបើកដំណើរការហាងរបស់អ្នកឡើងវិញដោយស្វ័យប្រវត្តិ។'
                        : 'Scan the platform QR, pay, and upload your receipt to reopen your shop automatically.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('subscription')}
                className="soft-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {isKm ? 'បន្តគម្រោង / បង់ប្រាក់ឥឡូវ' : 'Renew & Reopen Shop'}
              </button>
            </div>
          ) : (
            activeTab === 'dashboard' && (
              <div className="soft-card-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#4b5378]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    {isKm ? 'ហាងកំពុងបើកដំណើរការ' : 'Shop Live'}
                  </span>
                  <span className="text-[#c7cdf0]">·</span>
                  <span>
                    {isKm ? 'គម្រោង៖ ' : 'Plan: '}
                    <strong className="text-[#1e2547]">
                      {currentPlan ? pick(currentPlan.name) : isTrialPlan ? '14-Day Free Trial' : 'Active'}
                    </strong>
                  </span>
                  <span className="text-[#c7cdf0]">·</span>
                  <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${daysRemaining <= 3 ? 'text-amber-700' : 'text-[#544ee8]'}`}>
                    <Clock className="h-3.5 w-3.5" />
                    {isKm ? `នៅសល់ ${daysRemaining} ថ្ងៃ` : `${daysRemaining} days left`}
                    {shopSub ? ` (${formatDate(shopSub.endsAt)})` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('subscription')}
                  className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#544ee8]" />
                  {isKm ? 'មើលគម្រោង & បង់ប្រាក់ QR' : 'Subscription & QR Pay'}
                </button>
              </div>
            )
          )}

          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Clear Bilingual Page Heading & Primary Actions */}
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                  <h1 className="text-2xl font-extrabold tracking-tight text-[#1e2547] truncate">
                    {pick(currentOwnerShop.name)}
                  </h1>
                  <p className="mt-1 text-xs text-[#6c7496]">
                    {isKm
                      ? `ទិដ្ឋភាពសង្ខេបហាង · តំណហាង /shop/${currentOwnerShop.slug} · អត្រាប្ដូរប្រាក់ 1 USD = ${currentOwnerShop.exchangeRate.toLocaleString()} ៛`
                      : `Shop Overview · /shop/${currentOwnerShop.slug} · Exchange Rate 1 USD = ${currentOwnerShop.exchangeRate.toLocaleString()} ៛`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('products')}
                    className="soft-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-bold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isKm ? 'បន្ថែមទំនិញថ្មី' : 'Add Product'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('shopLink')}
                    className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold"
                  >
                    <QrCode className="h-3.5 w-3.5 text-[#544ee8]" />
                    {isKm ? 'QR និងតំណហាង' : 'Shop QR & Link'}
                  </button>
                </div>
              </div>

              {/* 4-Column Clean KPI Strip (Real Data Only, Tabular Numerals) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className="soft-card p-5 text-left transition-transform hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#6c7496]">
                      {isKm ? 'ការបញ្ជាទិញសរុប' : 'Total Orders'}
                    </span>
                    <ShoppingCart className="h-4 w-4 text-[#544ee8]" />
                  </div>
                  <div className="mt-2.5 text-2xl font-extrabold tabular-nums text-[#1e2547]">
                    {validOrders.length}
                  </div>
                  <div className="mt-1 text-xs text-[#7880a0] tabular-nums">
                    {pendingOrdersCount > 0
                      ? isKm
                        ? `${pendingOrdersCount} កំពុងរង់ចាំបញ្ជាក់`
                        : `${pendingOrdersCount} pending confirmation`
                      : isKm
                        ? 'គ្មានការបញ្ជាទិញកំពុងរង់ចាំ'
                        : 'All orders up to date'}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('reports')}
                  className="soft-card p-5 text-left transition-transform hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#6c7496]">
                      {isKm ? 'ចំណូលបានទូទាត់' : 'Paid Revenue'}
                    </span>
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="mt-2.5 text-2xl font-extrabold tabular-nums text-[#1e2547]">
                    {paidDual.primary}
                  </div>
                  <div className="mt-1 text-xs text-[#7880a0] tabular-nums">{paidDual.secondary}</div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('payments')}
                  className="soft-card p-5 text-left transition-transform hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#6c7496]">
                      {isKm ? 'រង់ចាំផ្ទៀងផ្ទាត់ប្រាក់' : 'Pending Payments'}
                    </span>
                    <CreditCard className="h-4 w-4 text-amber-600" />
                  </div>
                  <div className="mt-2.5 text-2xl font-extrabold tabular-nums text-[#1e2547]">
                    {pendingDual.primary}
                  </div>
                  <div className="mt-1 text-xs text-amber-700 font-medium tabular-nums">
                    {isKm
                      ? `${pendingVerificationOrders.length} វិក្កយបត្រ QR រង់ចាំពិនិត្យ`
                      : `${pendingVerificationOrders.length} QR receipts to verify`}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('inventory')}
                  className="soft-card p-5 text-left transition-transform hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#6c7496]">
                      {isKm ? 'ទំនិញ និងស្តុក' : 'Products & Stock'}
                    </span>
                    <Package className="h-4 w-4 text-[#544ee8]" />
                  </div>
                  <div className="mt-2.5 text-2xl font-extrabold tabular-nums text-[#1e2547]">
                    {shopProducts.length}
                  </div>
                  <div className={`mt-1 text-xs tabular-nums ${lowStockCount > 0 ? 'text-amber-700 font-medium' : 'text-[#7880a0]'}`}>
                    {lowStockCount > 0
                      ? isKm
                        ? `${lowStockCount} មុខជិតអស់ស្តុក`
                        : `${lowStockCount} low stock items`
                      : isKm
                        ? 'ស្តុកទំនិញគ្រប់គ្រាន់'
                        : 'Stock levels healthy'}
                  </div>
                </button>
              </div>

              {/* 2-Column Balanced Workspace: Recent Orders + Quick Actions & Top Products */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left 8 cols: Recent Orders */}
                <div className="lg:col-span-8 soft-card p-5">
                  <div className="flex items-center justify-between pb-3 border-b border-[#eef0ff]">
                    <div>
                      <h2 className="text-sm font-bold text-[#1e2547]">
                        {isKm ? 'ការបញ្ជាទិញថ្មីៗ' : 'Recent Orders'}
                      </h2>
                      <p className="text-[11px] text-[#7880a0]">
                        {isKm
                          ? 'តាមដានស្ថានភាពបញ្ជាទិញ និងផ្ញើតំណបង់ប្រាក់ទៅអតិថិជន'
                          : 'Track order status and send direct payment links to customers'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="text-xs font-semibold text-[#544ee8] hover:underline whitespace-nowrap"
                    >
                      {isKm ? 'មើលទាំងអស់ →' : 'View all →'}
                    </button>
                  </div>

                  {shopOrders.length === 0 ? (
                    <div className="py-10 text-center space-y-3">
                      <p className="text-xs text-[#7880a0]">
                        {isKm
                          ? 'មិនទាន់មានការបញ្ជាទិញនៅឡើយទេ។ ចែករំលែក QR ឬតំណហាងរបស់អ្នកដើម្បីចាប់ផ្ដើមលក់!'
                          : 'No orders yet. Share your shop QR or link to start receiving orders.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('shopLink')}
                        className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                      >
                        <QrCode className="h-3.5 w-3.5 text-[#544ee8]" />
                        {isKm ? 'យកតំណហាង & QR' : 'Get Shop Link & QR'}
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#eef0ff] text-xs">
                      {shopOrders.slice(0, 6).map((o) => {
                        const payUrl = buildOrderShareUrl(
                          currentOwnerShop.slug,
                          o.orderNumber,
                          o.trackingToken,
                          {pay: true},
                        );
                        const tgMsg = buildCustomerPaymentTelegramMessage(currentOwnerShop, o, payUrl);
                        const tgHref = sanitizeSafeHref(buildCustomerTelegramSendHref(o.customerTelegram, payUrl, tgMsg));
                        const orderDual = formatDualPrice(o.total, currentOwnerShop.currency, currentOwnerShop.exchangeRate);
                        return (
                          <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-[#1e2547]">{o.orderNumber}</span>
                                <span className="font-semibold text-[#4b5378] truncate">{o.customerName}</span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#7880a0] tabular-nums">
                                {formatDate(o.createdAt)} · {o.items.length} {isKm ? 'មុខ' : 'items'} · {o.paymentMethod}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                              {tgHref && (
                                <a
                                  href={tgHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(tgMsg);
                                    void markOrderTelegramSent(o.id);
                                  }}
                                  className="soft-btn-secondary inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  <Send className="h-3 w-3 text-[#544ee8]" />
                                  <span>{isKm ? 'ផ្ញើ Telegram' : 'Send TG'}</span>
                                </a>
                              )}
                              <StatusLabel
                                tone={
                                  o.status === 'Delivered'
                                    ? 'emerald'
                                    : o.status === 'Cancelled'
                                      ? 'red'
                                      : 'amber'
                                }
                                label={o.status}
                              />
                              <div className="text-right min-w-[74px]">
                                <div className="font-bold text-[#1e2547]">{orderDual.primary}</div>
                                <div className="text-[10px] text-[#7880a0]">{o.paymentStatus}</div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Right 4 cols: Quick Actions + Top Selling Products */}
                <div className="lg:col-span-4 space-y-5">
                  <div className="soft-card p-5">
                    <h2 className="text-sm font-bold text-[#1e2547] mb-3">
                      {isKm ? 'សកម្មភាពរហ័ស' : 'Quick Actions'}
                    </h2>
                    <div className="divide-y divide-[#f1f3fd] text-xs">
                      {[
                        {
                          title: isKm ? 'គ្រប់គ្រងទំនិញ និងតម្លៃ' : 'Manage Products & Prices',
                          sub: isKm ? `${shopProducts.length} មុខទំនិញ` : `${shopProducts.length} active products`,
                          tab: 'products' as OwnerTab,
                        },
                        {
                          title: isKm ? 'ពិនិត្យវិក្កយបត្រ QR អតិថិជន' : 'Verify Customer QR Receipts',
                          sub: isKm
                            ? `${pendingVerificationOrders.length} រង់ចាំអនុម័ត`
                            : `${pendingVerificationOrders.length} awaiting review`,
                          tab: 'payments' as OwnerTab,
                        },
                        {
                          title: isKm ? 'បន្តគម្រោង & បង់ប្រាក់ QR ទៅ Admin' : 'Subscription & Platform QR Pay',
                          sub: isKm
                            ? `នៅសល់ ${daysRemaining} ថ្ងៃ · ${currentPlan ? pick(currentPlan.name) : ''}`
                            : `${daysRemaining} days left · ${currentPlan ? pick(currentPlan.name) : ''}`,
                          tab: 'subscription' as OwnerTab,
                        },
                        {
                          title: isKm ? 'កែព័ត៌មានហាង & QR ទទួលប្រាក់' : 'Edit Shop Profile & Your Bank QR',
                          sub: currentOwnerShop.paymentQrBankName,
                          tab: 'settings' as OwnerTab,
                        },
                      ].map((item) => (
                        <button
                          key={item.tab}
                          type="button"
                          onClick={() => setActiveTab(item.tab)}
                          className="flex w-full items-center justify-between gap-2 py-3 text-left hover:text-[#544ee8] transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#1e2547] truncate">{item.title}</div>
                            <div className="mt-0.5 text-[11px] text-[#7880a0] truncate">{item.sub}</div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#7880a0]" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="soft-card p-5">
                    <h2 className="text-sm font-bold text-[#1e2547] mb-3">
                      {isKm ? 'ទំនិញលក់ដាច់បំផុត' : 'Top Selling Products'}
                    </h2>
                    {topProducts.length === 0 ? (
                      <p className="text-xs text-[#7880a0]">
                        {isKm
                          ? 'ទិន្នន័យនឹងបង្ហាញនៅពេលមានអតិថិជនបញ្ជាទិញ។'
                          : 'Sales breakdown appears once orders are placed.'}
                      </p>
                    ) : (
                      <div className="space-y-3 text-xs">
                        {topProducts.map((tp) => (
                          <div key={tp.name} className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#1e2547] truncate">{tp.name}</span>
                            <span className="tabular-nums font-bold text-[#544ee8] shrink-0">
                              {tp.qty} {isKm ? 'ដង' : 'sold'} · ${tp.rev.toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'products' && <OwnerProductsModule shop={currentOwnerShop} />}
          {activeTab === 'categories' && <OwnerCategoriesModule shop={currentOwnerShop} />}
          {activeTab === 'inventory' && <OwnerInventoryModule shop={currentOwnerShop} />}
          {activeTab === 'orders' && <OwnerOrdersModule shop={currentOwnerShop} />}
          {activeTab === 'customers' && <OwnerCustomersModule shop={currentOwnerShop} />}
          {activeTab === 'payments' && <OwnerPaymentsModule shop={currentOwnerShop} />}
          {activeTab === 'shipping' && <OwnerShippingModule shop={currentOwnerShop} />}
          {activeTab === 'coupons' && <OwnerMarketingModule shop={currentOwnerShop} mode="coupons" />}
          {activeTab === 'banners' && <OwnerMarketingModule shop={currentOwnerShop} mode="banners" />}
          {(activeTab === 'reports' ||
            activeTab === 'shopLink' ||
            activeTab === 'subscription' ||
            activeTab === 'settings' ||
            activeTab === 'myShop' ||
            activeTab === 'support') && (
            <OwnerReportsAndLinkModule shop={currentOwnerShop} section={activeTab} />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="no-print fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md shadow-[0_-8px_24px_-8px_rgba(79,70,229,0.16)] lg:hidden">
        <div className="grid grid-cols-5 items-center h-16">
          {(
            [
              {id: 'dashboard', label: t('nav.dashboard'), icon: LayoutDashboard},
              {id: 'products', label: t('nav.products'), icon: Package},
              {id: 'orders', label: t('nav.orders'), icon: ShoppingCart},
              {id: 'payments', label: t('nav.payments'), icon: CreditCard},
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 ${
                  active ? 'text-[#544ee8] font-bold' : 'text-[#7880a0]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] truncate max-w-[64px]">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 text-[#7880a0]"
          >
            <Menu className="h-5 w-5" />
            <span className="text-[10px]">Menu</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
