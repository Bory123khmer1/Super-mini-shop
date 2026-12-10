import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  Boxes,
  ChevronRight,
  Copy,
  CreditCard,
  DollarSign,
  ExternalLink,
  FolderTree,
  HelpCircle,
  Home,
  Image,
  KeyRound,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Menu,
  Package,
  Search,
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
import {
  AreaLineChart,
  GradientShopCard,
  RadialRingGauge,
  SoftSlider,
  SparklineCard,
} from '../../components/common/SoftUIWidgets';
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
  const {t, pick, formatDualPrice, formatDate} = useTranslation();
  const {
    setWorkspace,
    ownerInitialTab,
    setOwnerInitialTab,
    setActiveStoreSlug,
    currentOwnerShop,
    currentProfile,
    ownerVerified,
    ownerDirectory,
    loginShopOwner,
    claimStarterShopOwner,
    authenticateTelegramWebApp,
    logoutShopOwner,
    products,
    orders,
    notifications,
    markNotificationRead,
    markOrderTelegramSent,
    pushToast,
    updateShop,
  } = useApp();

  const [activeTab, setActiveTab] = useState<OwnerTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  // Owner Sign-In / First-Time Starter Claim state
  const [authMode, setAuthMode] = useState<'login' | 'claim'>('login');
  const [loginUsername, setLoginUsername] = useState('');
  const [claimShopId, setClaimShopId] = useState('');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const tgWebAppInitData = useMemo(() => {
    const tg = (
      window as Window & {
        Telegram?: {WebApp?: {initData?: string}};
      }
    ).Telegram?.WebApp;
    return tg?.initData || '';
  }, []);

  useEffect(() => {
    if (ownerInitialTab) {
      setActiveTab(ownerInitialTab as OwnerTab);
      setOwnerInitialTab(null);
    }
  }, [ownerInitialTab, setOwnerInitialTab]);

  useEffect(() => {
    if (!loginUsername && ownerDirectory.length > 0) {
      const firstUnclaimed = ownerDirectory.find((d) => !d.hasPassword);
      if (firstUnclaimed) {
        setAuthMode('claim');
        setClaimShopId(firstUnclaimed.shopId);
        setLoginUsername(firstUnclaimed.username);
      } else {
        setLoginUsername(ownerDirectory[0].username);
        setClaimShopId(ownerDirectory[0].shopId);
      }
    }
  }, [ownerDirectory, loginUsername]);

  // Interactive sliders in dashboard overview
  const [goalTarget, setGoalTarget] = useState(500);
  const [lowStockThresholdSlider, setLowStockThresholdSlider] = useState(8);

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
    if (authMode === 'claim') {
      if (trimmedPass.length < 6) {
        setAuthError('Passcode must be at least 6 characters.');
        return;
      }
      if (trimmedPass !== confirmPasscodeInput.trim()) {
        setAuthError('Passcode confirmation does not match.');
        return;
      }
      if (!claimShopId) {
        setAuthError('Please choose a shop to claim.');
        return;
      }
      setAuthLoading(true);
      const res = await claimStarterShopOwner(claimShopId, trimmedPass);
      setAuthLoading(false);
      if (!res.ok) {
        setAuthError(res.error || 'Could not claim shop.');
        return;
      }
      setPasscodeInput('');
      setConfirmPasscodeInput('');
      return;
    }

    if (!loginUsername.trim()) {
      setAuthError('Please enter your merchant @username.');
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
    const selectedClaimEntry = ownerDirectory.find((d) => d.shopId === claimShopId);
    return (
      <div className="min-h-screen bg-[#eceffd] text-[#1e2547] flex flex-col">
        <header className="px-4 lg:px-6 pt-3 pb-2">
          <div className="soft-card-sm mx-auto max-w-5xl flex items-center justify-between px-4 py-2.5">
            <button
              type="button"
              onClick={() => setWorkspace('hub')}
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
                    Verified bearer session required · Strictly isolated to your own shop records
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

              {ownerDirectory.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#7880a0]">
                    Select Merchant Account
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ownerDirectory.map((acc) => {
                      const active =
                        (authMode === 'claim' && claimShopId === acc.shopId) ||
                        (authMode === 'login' && loginUsername === acc.username);
                      return (
                        <button
                          key={acc.shopId}
                          type="button"
                          onClick={() => {
                            setAuthError(null);
                            setPasscodeInput('');
                            setConfirmPasscodeInput('');
                            if (!acc.hasPassword) {
                              setAuthMode('claim');
                              setClaimShopId(acc.shopId);
                              setLoginUsername(acc.username);
                            } else {
                              setAuthMode('login');
                              setClaimShopId(acc.shopId);
                              setLoginUsername(acc.username);
                            }
                          }}
                          className={`rounded-2xl p-3 text-left text-xs transition-all ${
                            active
                              ? 'bg-[#eef0ff] ring-2 ring-[#5b5fef]'
                              : 'bg-[#f4f6ff] hover:bg-[#eef0ff]/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#1e2547] truncate">{pick(acc.shopName)}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                                acc.hasPassword
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {acc.hasPassword ? 'Protected' : 'Claim Passcode'}
                            </span>
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-[#544ee8]">@{acc.username}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex gap-2 border-b border-[#eef0ff] pb-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError(null);
                  }}
                  className={`rounded-full px-4 py-1.5 font-semibold ${
                    authMode === 'login' ? 'soft-btn-primary' : 'soft-btn-secondary'
                  }`}
                >
                  Sign In (@username + Passcode)
                </button>
                {ownerDirectory.some((d) => !d.hasPassword) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('claim');
                      setAuthError(null);
                    }}
                    className={`rounded-full px-4 py-1.5 font-semibold ${
                      authMode === 'claim' ? 'soft-btn-primary' : 'soft-btn-secondary'
                    }`}
                  >
                    First-Time Claim
                  </button>
                )}
              </div>

              <form onSubmit={handleOwnerAuthSubmit} className="space-y-3 text-xs">
                {authMode === 'login' ? (
                  <div>
                    <label className="block font-semibold text-[#4b5378]">Telegram Username</label>
                    <input
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder="@bory_shop"
                      required
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#544ee8]/30"
                    />
                  </div>
                ) : (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-amber-900">
                    Set an access passcode for{' '}
                    <strong>{selectedClaimEntry ? pick(selectedClaimEntry.shopName) : 'this shop'}</strong> (@
                    {selectedClaimEntry?.username || loginUsername}). Once claimed, future logins require this passcode.
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-[#4b5378]">
                    {authMode === 'claim' ? 'Create Access Passcode (min 6 chars)' : 'Access Passcode / Recovery Code'}
                  </label>
                  <input
                    type="password"
                    value={passcodeInput}
                    onChange={(e) => {
                      setPasscodeInput(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    placeholder={authMode === 'claim' ? 'Minimum 6 characters' : 'Enter shop owner passcode'}
                    required
                    className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#544ee8]/30"
                  />
                </div>

                {authMode === 'claim' && (
                  <div>
                    <label className="block font-semibold text-[#4b5378]">Confirm Access Passcode</label>
                    <input
                      type="password"
                      value={confirmPasscodeInput}
                      onChange={(e) => {
                        setConfirmPasscodeInput(e.target.value);
                        if (authError) setAuthError(null);
                      }}
                      placeholder="Re-enter passcode"
                      required
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#544ee8]/30"
                    />
                  </div>
                )}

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
                  {authLoading
                    ? 'Verifying...'
                    : authMode === 'claim'
                      ? 'Claim Passcode & Open Dashboard'
                      : 'Sign In to Owner Dashboard'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-5 soft-card p-6 space-y-4">
              <div className="soft-icon-tile flex h-11 w-11 items-center justify-center">
                <Sparkles className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-[#1e2547]">New Merchant? Auto-Create Shop</h2>
              <p className="text-xs text-[#7880a0] leading-relaxed">
                Launch a brand-new persistent storefront with 1-click Telegram setup or our 10-step wizard, complete with your own KHQR payment upload and isolated inventory ledger.
              </p>
              <button
                type="button"
                onClick={() => setWorkspace('onboarding')}
                className="soft-btn-primary w-full rounded-full py-2.5 text-xs font-bold"
              >
                Continue with Telegram · Auto Setup →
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

  const totalSales = shopOrders.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + o.total, 0);
  const paidSales = shopOrders.filter((o) => o.paymentStatus === 'Paid').reduce((s, o) => s + o.total, 0);
  const pendingSales = shopOrders
    .filter((o) => o.paymentStatus === 'Pending Verification' || o.paymentStatus === 'Unpaid')
    .reduce((s, o) => s + o.total, 0);
  const goalPct = Math.min(100, Math.round((totalSales / Math.max(goalTarget, 1)) * 100));
  const fulfillmentPct = shopOrders.length
    ? Math.round((shopOrders.filter((o) => o.status !== 'Pending').length / shopOrders.length) * 100)
    : 0;

  return (
    <div className="min-h-screen bg-[#eceffd] text-[#1e2547] flex flex-col">
      <SyncBar />

      {/* Floating Header */}
      <header className="sticky top-0 z-30 bg-[#eceffd]/90 backdrop-blur-md px-4 lg:px-6 pt-3 pb-2">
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
              onClick={() => setWorkspace('hub')}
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
              @{currentProfile.username}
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
          className={`${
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
        <main className="flex-1 pb-24 lg:pb-10 max-w-6xl min-w-0">
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Row 1: Reference-Styled Bento Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Column: Area Chart + Quick Action Icon Tiles + Accordion Menu */}
                <div className="lg:col-span-4 space-y-5">
                  <AreaLineChart
                    headlineValue={formatDualPrice(totalSales, currentOwnerShop.currency, currentOwnerShop.exchangeRate).primary}
                    points={[
                      {label: 'Mon', value: 18},
                      {label: 'Tue', value: 26},
                      {label: 'Wed', value: 22},
                      {label: 'Thu', value: 34},
                      {label: 'Fri', value: 29},
                      {label: 'Sat', value: 42},
                      {label: 'Sun', value: Math.max(15, Math.round(totalSales))},
                    ]}
                  />

                  <div className="grid grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      className="soft-card-sm flex flex-col items-center justify-center py-4 gap-1.5 hover:-translate-y-0.5 transition-transform"
                    >
                      <span className="soft-icon-tile p-2.5">
                        <Lock className="h-4 w-4" />
                      </span>
                      <span className="text-[11px] font-semibold text-[#7880a0]">Security</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('payments')}
                      className="soft-card-sm flex flex-col items-center justify-center py-4 gap-1.5 hover:-translate-y-0.5 transition-transform"
                    >
                      <span className="soft-icon-tile p-2.5">
                        <DollarSign className="h-4 w-4" />
                      </span>
                      <span className="text-[11px] font-semibold text-[#7880a0]">Payments</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reports')}
                      className="soft-card-sm flex flex-col items-center justify-center py-4 gap-1.5 hover:-translate-y-0.5 transition-transform"
                    >
                      <span className="soft-icon-tile p-2.5">
                        <BarChart3 className="h-4 w-4" />
                      </span>
                      <span className="text-[11px] font-semibold text-[#7880a0]">Reports</span>
                    </button>
                  </div>

                  {/* Accordion Navigation Card */}
                  <div className="soft-card p-3 divide-y divide-[#f1f3fd]">
                    {[
                      {title: 'Shop Data', sub: `/shop/${currentOwnerShop.slug}`, tab: 'myShop' as OwnerTab},
                      {title: 'Inventory Rules', sub: `${shopProducts.length} active SKUs`, tab: 'inventory' as OwnerTab},
                      {title: 'Shipping Zones', sub: 'Delivery & pickup fees', tab: 'shipping' as OwnerTab},
                      {title: 'Payment Statements', sub: `${shopOrders.length} total orders`, tab: 'orders' as OwnerTab},
                    ].map((row) => (
                      <button
                        key={row.title}
                        type="button"
                        onClick={() => setActiveTab(row.tab)}
                        className="flex w-full items-center justify-between py-3 px-2 rounded-xl hover:bg-[#f7f8ff] transition-colors text-left"
                      >
                        <div>
                          <div className="text-xs text-[#7880a0]">{row.title}</div>
                          <div className="text-sm font-bold text-[#1e2547]">{row.sub}</div>
                        </div>
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#5b5fef] text-white shadow-sm">
                          <ChevronRight className="h-4 w-4" />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Center Column: Sparklines + Gradient Shop Card + Interactive Sliders */}
                <div className="lg:col-span-5 space-y-5">
                  <div className="grid grid-cols-2 gap-4">
                    <SparklineCard
                      title="Sales / Week"
                      value={formatDualPrice(totalSales, currentOwnerShop.currency, currentOwnerShop.exchangeRate).primary}
                      subValue={formatDualPrice(totalSales, currentOwnerShop.currency, currentOwnerShop.exchangeRate).secondary}
                      points={[12, 19, 15, 28, 22, 34]}
                      idSuffix="week"
                    />
                    <SparklineCard
                      title="Avg Order"
                      value={formatDualPrice(
                        shopOrders.length ? totalSales / shopOrders.length : 0,
                        currentOwnerShop.currency,
                        currentOwnerShop.exchangeRate,
                      ).primary}
                      subValue={`${shopOrders.length} orders`}
                      points={[16, 14, 24, 20, 29, 27]}
                      idSuffix="month"
                    />
                  </div>

                  {/* Floating Vertical Quick Rail + Gradient Shop Card */}
                  <div className="flex gap-3 items-stretch">
                    <div className="hidden sm:flex soft-card-sm flex-col items-center justify-between py-4 px-2 gap-3">
                      <button type="button" onClick={() => setActiveTab('dashboard')} className="soft-icon-tile p-2" aria-label="Home">
                        <Home className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => setActiveTab('reports')} className="soft-icon-tile p-2" aria-label="Analytics">
                        <BarChart3 className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => setActiveTab('orders')} className="soft-icon-tile p-2" aria-label="Orders">
                        <Bell className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => setActiveTab('products')} className="soft-icon-tile p-2" aria-label="Search Products">
                        <Search className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex-1">
                      <GradientShopCard
                        title={currentOwnerShop.paymentQrBankName}
                        codeText={`/${currentOwnerShop.slug}`}
                        holderName={currentOwnerShop.paymentQrAccountName}
                        rightLabel={currentOwnerShop.currency}
                        rightSubLabel={`1 USD = ${currentOwnerShop.exchangeRate} ៛`}
                      />
                    </div>
                  </div>

                  {/* Interactive Shop Limit Sliders Card */}
                  <div className="soft-card p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <SoftSlider
                        label="Monthly Sales Goal"
                        valueLabel={`$${goalTarget}`}
                        min={100}
                        max={2000}
                        step={50}
                        value={goalTarget}
                        onChange={setGoalTarget}
                      />
                      <SoftSlider
                        label="Low Stock Alert"
                        valueLabel={`${lowStockThresholdSlider} pcs`}
                        min={1}
                        max={50}
                        value={lowStockThresholdSlider}
                        onChange={setLowStockThresholdSlider}
                      />
                    </div>
                    <div className="flex items-center justify-between pt-2">
                      <span className="text-xs text-[#7880a0]">
                        Exchange Rate: <strong className="text-[#1e2547] tabular-nums">{currentOwnerShop.exchangeRate} KHR</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateShop(currentOwnerShop.id, {
                            exchangeRate: currentOwnerShop.exchangeRate === 4100 ? 4050 : 4100,
                          })
                        }
                        className="soft-btn-secondary rounded-full px-4 py-1.5 text-xs font-semibold"
                      >
                        Toggle 4050/4100 ៛
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right Column: Verified Income / Pending + Balance Card + Donut Ring */}
                <div className="lg:col-span-3 space-y-5">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="soft-card-sm p-3.5 flex items-center gap-2.5">
                      <span className="soft-icon-tile p-2">
                        <ArrowUpRight className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] text-[#7880a0]">Paid</div>
                        <div className="text-xs font-bold tabular-nums text-[#1e2547] truncate">
                          ${paidSales.toFixed(0)}
                        </div>
                      </div>
                    </div>
                    <div className="soft-card-sm p-3.5 flex items-center gap-2.5">
                      <span className="soft-icon-tile-solid p-2">
                        <ArrowDownLeft className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] text-[#7880a0]">Pending</div>
                        <div className="text-xs font-bold tabular-nums text-[#1e2547] truncate">
                          ${pendingSales.toFixed(0)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card Balance Equivalent */}
                  <div className="soft-card p-5 text-center relative">
                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      aria-label="Shop settings"
                      className="absolute right-4 top-4 text-[#7880a0] hover:text-[#544ee8]"
                    >
                      <Settings className="h-4 w-4" />
                    </button>
                    <div className="text-xs font-medium text-[#7880a0]">Verified Shop Balance</div>
                    <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#1e2547]">
                      {formatDualPrice(paidSales, currentOwnerShop.currency, currentOwnerShop.exchangeRate).primary}
                    </div>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex-1 h-3 rounded-full bg-[#e4e7fa] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#6d6af8] to-[#4e47e5]"
                          style={{width: `${fulfillmentPct}%`}}
                        />
                      </div>
                      <span className="text-xs font-bold tabular-nums text-[#1e2547]">{fulfillmentPct}%</span>
                    </div>
                    <div className="mt-1 text-[10px] text-[#8d95b5] text-left">Orders processed</div>
                  </div>

                  <RadialRingGauge
                    title="Monthly Sales Goal"
                    subtitle="Target Progress"
                    centerPrimary={`$${totalSales.toFixed(0)}`}
                    centerSecondary={`of $${goalTarget}`}
                    percent={goalPct}
                  />
                </div>
              </div>

              {/* Row 2: Recent Orders & Top Products */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 soft-card p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-sm font-bold text-[#1e2547]">Recent Orders</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className="text-xs font-semibold text-[#544ee8] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  {shopOrders.length === 0 ? (
                    <p className="text-xs text-[#7880a0]">No orders yet.</p>
                  ) : (
                    <div className="divide-y divide-[#eef0ff] text-xs">
                      {shopOrders.slice(0, 5).map((o) => {
                        const payUrl = buildOrderShareUrl(
                          currentOwnerShop.slug,
                          o.orderNumber,
                          o.trackingToken,
                          {pay: true},
                        );
                        const tgMsg = buildCustomerPaymentTelegramMessage(currentOwnerShop, o, payUrl);
                        const tgHref = sanitizeSafeHref(buildCustomerTelegramSendHref(o.customerTelegram, payUrl, tgMsg));
                        return (
                          <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                            <div>
                              <span className="font-mono font-bold text-[#1e2547]">{o.orderNumber}</span>
                              <span className="ml-2 text-[#7880a0]">{o.customerName} · {formatDate(o.createdAt)}</span>
                            </div>
                            <div className="flex items-center gap-2.5 tabular-nums">
                              {tgHref && (
                                <a
                                  href={tgHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(tgMsg);
                                    void markOrderTelegramSent(o.id);
                                  }}
                                  title="Send direct payment link & item summary via Telegram"
                                  className="soft-btn-secondary inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  <Send className="h-3 w-3 text-[#544ee8]" />
                                  <span>{o.telegramDispatchAt ? 'Resend TG' : 'Telegram Link'}</span>
                                </a>
                              )}
                              <StatusLabel tone={o.status === 'Delivered' ? 'emerald' : 'amber'} label={o.status} />
                              <span className="font-bold text-[#1e2547]">
                                {formatDualPrice(o.total, currentOwnerShop.currency, currentOwnerShop.exchangeRate).primary}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="soft-card p-5">
                  <h2 className="text-sm font-bold text-[#1e2547] mb-4">Top Selling Products</h2>
                  {topProducts.length === 0 ? (
                    <p className="text-xs text-[#7880a0]">Sales breakdown populates once orders are placed.</p>
                  ) : (
                    <div className="space-y-3 text-xs">
                      {topProducts.map((tp) => (
                        <div key={tp.name} className="flex items-center justify-between">
                          <span className="font-semibold text-[#1e2547] truncate pr-2">{tp.name}</span>
                          <span className="tabular-nums font-bold text-[#544ee8] shrink-0">
                            {tp.qty} sold · ${tp.rev.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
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
      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md shadow-[0_-8px_24px_-8px_rgba(79,70,229,0.16)] lg:hidden">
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
