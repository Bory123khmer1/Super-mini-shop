import React, {useEffect, useMemo, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Bot,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  Menu,
  Pencil,
  QrCode,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Store,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AreaLineChart,
  RadialRingGauge,
} from '../../components/common/SoftUIWidgets';
import {LanguageToggle, StatusLabel} from '../../components/common/UIPrimitives';
import {useTranslation} from '../../i18n';
import {readValidatedImageFile, sanitizeSafeImageSrc} from '../../lib/sanitize';
import {useApp} from '../../stores/AppContext';
import type {AdminLog, Currency, Shop, ShopTypeSlug} from '../../types';

type AdminTab =
  | 'overview'
  | 'users'
  | 'shops'
  | 'shopTypes'
  | 'plans'
  | 'subscriptions'
  | 'platformPayments'
  | 'telegramSettings'
  | 'reports'
  | 'tickets'
  | 'systemSettings'
  | 'adminLogs';

export const SuperAdminView: React.FC = () => {
  const {t, pick, formatDate} = useTranslation();
  const {
    currentProfile,
    setWorkspace,
    setActiveStoreSlug,
    profiles,
    shops,
    shopTypes,
    plans,
    setPlans,
    subscriptions,
    platformPayments,
    tickets,
    adminLogs,
    systemSettings,
    toggleShopStatusAdmin,
    updateShopAdmin,
    savePlanAdmin,
    reviewPlatformPayment,
    manageSubscriptionAdmin,
    resolveTicketAdmin,
    saveSystemSettingsAdmin,
    adminVerified,
    adminSessionExpiresAt,
    adminBootstrapStatus,
    refreshAdminBootstrapStatus,
    claimAdminBootstrap,
    verifyAdminBootstrap,
    lockAdminConsole,
    recordAdminAudit,
    pushToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [ticketReply, setTicketReply] = useState<Record<string, string>>({});
  const [botUsername, setBotUsername] = useState(systemSettings.botUsername);
  const [superAdminTelegramChatId, setSuperAdminTelegramChatId] = useState(
    systemSettings.superAdminTelegramChatId || '',
  );
  const [superAdminTelegramHandle, setSuperAdminTelegramHandle] = useState(
    systemSettings.superAdminTelegramHandle || '',
  );
  const [defaultRate, setDefaultRate] = useState(systemSettings.defaultExchangeRate);
  const [rateLimitPerMin, setRateLimitPerMin] = useState(systemSettings.rateLimitPerMin);
  const [freeTrialDays, setFreeTrialDays] = useState(systemSettings.freeTrialDays || 14);
  const [platformQrBankName, setPlatformQrBankName] = useState(
    systemSettings.platformQrBankName || 'ABA / Bakong KHQR',
  );
  const [platformQrAccountName, setPlatformQrAccountName] = useState(
    systemSettings.platformQrAccountName || 'SUPER MINI SHOP PLATFORM',
  );
  const [platformQrAccountNumber, setPlatformQrAccountNumber] = useState(
    systemSettings.platformQrAccountNumber || '',
  );
  const [platformQrImageUrl, setPlatformQrImageUrl] = useState(
    systemSettings.platformQrImageUrl || '',
  );
  const [savingAction, setSavingAction] = useState<string | null>(null);
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);
  const [editingShop, setEditingShop] = useState<Shop | null>(null);
  const [editForm, setEditForm] = useState({
    nameKm: '',
    nameEn: '',
    descKm: '',
    descEn: '',
    slug: '',
    shopTypeSlug: 'coffee' as ShopTypeSlug,
    currency: 'USD' as Currency,
    exchangeRate: 4100,
    phone: '',
    telegramHandle: '',
    adminOrderLink: '',
    address: '',
  });

  // Desktop filtering & search states across tabs
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'shop_owner' | 'super_admin'>('all');
  const [shopSearch, setShopSearch] = useState('');
  const [shopStatusFilter, setShopStatusFilter] = useState<'all' | 'active' | 'suspended' | 'disabled'>('all');
  const [subSearch, setSubSearch] = useState('');
  const [subFilter, setSubFilter] = useState<'all' | 'active' | 'expired' | 'trial'>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'Pending Verification' | 'Paid' | 'Rejected'>('all');
  const [paymentSearch, setPaymentSearch] = useState('');
  const [ticketFilter, setTicketFilter] = useState<'all' | 'open' | 'resolved'>('all');

  // Bootstrap verification modal state
  const [statusLoading, setStatusLoading] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [actorNameInput, setActorNameInput] = useState('Super Admin');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Audit log filter state
  const [auditSeverityFilter, setAuditSeverityFilter] = useState<'all' | 'info' | 'warning' | 'critical'>('all');
  const [auditSearch, setAuditSearch] = useState('');

  useEffect(() => {
    setBotUsername(systemSettings.botUsername);
    setSuperAdminTelegramChatId(systemSettings.superAdminTelegramChatId || '');
    setSuperAdminTelegramHandle(systemSettings.superAdminTelegramHandle || '');
    setDefaultRate(systemSettings.defaultExchangeRate);
    setRateLimitPerMin(systemSettings.rateLimitPerMin);
    setFreeTrialDays(systemSettings.freeTrialDays || 14);
    setPlatformQrBankName(systemSettings.platformQrBankName || 'ABA / Bakong KHQR');
    setPlatformQrAccountName(systemSettings.platformQrAccountName || 'SUPER MINI SHOP PLATFORM');
    setPlatformQrAccountNumber(systemSettings.platformQrAccountNumber || '');
    setPlatformQrImageUrl(systemSettings.platformQrImageUrl || '');
  }, [systemSettings]);

  useEffect(() => {
    let active = true;
    setStatusLoading(true);
    void refreshAdminBootstrapStatus().finally(() => {
      if (active) setStatusLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refreshAdminBootstrapStatus]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return profiles.filter((p) => {
      if (userRoleFilter !== 'all' && p.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        p.username.toLowerCase().includes(q) ||
        p.firstName.toLowerCase().includes(q) ||
        (p.lastName || '').toLowerCase().includes(q) ||
        p.telegramUserId.toLowerCase().includes(q) ||
        (p.phone || '').toLowerCase().includes(q)
      );
    });
  }, [profiles, userSearch, userRoleFilter]);

  const filteredShops = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    return shops.filter((s) => {
      if (shopStatusFilter !== 'all' && s.status !== shopStatusFilter) return false;
      if (!q) return true;
      return (
        s.name.en.toLowerCase().includes(q) ||
        s.name.km.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        s.telegramHandle.toLowerCase().includes(q)
      );
    });
  }, [shops, shopSearch, shopStatusFilter]);

  const filteredSubscriptions = useMemo(() => {
    const q = subSearch.trim().toLowerCase();
    return subscriptions.filter((sub) => {
      const shop = shops.find((s) => s.id === sub.shopId);
      const endsMs = Date.parse(sub.endsAt);
      const isExpired = sub.status === 'expired' || (Number.isFinite(endsMs) && endsMs <= Date.now());
      if (subFilter === 'active' && (sub.status !== 'active' || isExpired)) return false;
      if (subFilter === 'expired' && !isExpired) return false;
      if (subFilter === 'trial' && !sub.isTrial) return false;
      if (!q) return true;
      return (
        (shop?.name.en || '').toLowerCase().includes(q) ||
        (shop?.name.km || '').toLowerCase().includes(q) ||
        (shop?.slug || '').toLowerCase().includes(q) ||
        sub.shopId.toLowerCase().includes(q)
      );
    });
  }, [subscriptions, shops, subSearch, subFilter]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return platformPayments.filter((pp) => {
      if (paymentFilter !== 'all' && pp.status !== paymentFilter) return false;
      if (!q) return true;
      return (
        pp.shopName.toLowerCase().includes(q) ||
        pp.planName.toLowerCase().includes(q) ||
        (pp.note || '').toLowerCase().includes(q)
      );
    });
  }, [platformPayments, paymentFilter, paymentSearch]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((tkt) => {
      if (ticketFilter === 'open') return tkt.status !== 'resolved';
      if (ticketFilter === 'resolved') return tkt.status === 'resolved';
      return true;
    });
  }, [tickets, ticketFilter]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return adminLogs.filter((log) => {
      const sev = log.severity || 'info';
      if (auditSeverityFilter !== 'all' && sev !== auditSeverityFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.targetType.toLowerCase().includes(q) ||
        log.targetId.toLowerCase().includes(q)
      );
    });
  }, [adminLogs, auditSeverityFilter, auditSearch]);

  const openEditShop = (s: Shop) => {
    setEditingShop(s);
    setEditForm({
      nameKm: s.name.km,
      nameEn: s.name.en,
      descKm: s.description.km,
      descEn: s.description.en,
      slug: s.slug,
      shopTypeSlug: s.shopTypeSlug,
      currency: s.currency,
      exchangeRate: s.exchangeRate,
      phone: s.phone,
      telegramHandle: s.telegramHandle,
      adminOrderLink: s.adminOrderLink || '',
      address: s.address,
    });
  };

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmed = passcode.trim();
    if (!trimmed) {
      setAuthError('Please enter your Super Admin bootstrap passcode.');
      return;
    }

    if (adminBootstrapStatus?.requiresInitialClaim) {
      if (trimmed.length < 8) {
        setAuthError('Bootstrap passcode must be at least 8 characters.');
        return;
      }
      if (trimmed !== confirmPasscode.trim()) {
        setAuthError('Passcode confirmation does not match.');
        return;
      }
      setAuthSubmitting(true);
      const res = await claimAdminBootstrap(trimmed, actorNameInput);
      setAuthSubmitting(false);
      if (!res.ok) {
        setAuthError(res.error || 'Could not claim bootstrap credentials.');
        return;
      }
      setPasscode('');
      setConfirmPasscode('');
      return;
    }

    setAuthSubmitting(true);
    const res = await verifyAdminBootstrap(trimmed);
    setAuthSubmitting(false);
    if (!res.ok) {
      setAuthError(res.error || 'Invalid Super Admin bootstrap credentials.');
      return;
    }
    setPasscode('');
  };

  const handleExportAuditLogs = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        exportedBy: currentProfile ? `${currentProfile.firstName} ${currentProfile.lastName || ''}`.trim() : 'Super Admin',
        totalEntries: filteredAuditLogs.length,
        logs: filteredAuditLogs,
      },
      null,
      2,
    );
    const blob = new Blob([payload], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `super-admin-audit-logs-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    void recordAdminAudit({
      action: 'EXPORT_ADMIN_AUDIT_LOGS',
      targetType: 'audit_log',
      targetId: `count:${filteredAuditLogs.length}`,
      details: `Exported ${filteredAuditLogs.length} immutable audit log entries as JSON`,
      severity: 'info',
    });
    pushToast('success', 'Audit logs exported as JSON.');
  };

  if (!adminVerified) {
    const isInitialClaim = Boolean(adminBootstrapStatus?.requiresInitialClaim);
    const modeLabel =
      adminBootstrapStatus?.mode === 'env_key'
        ? 'Environment Secret Key Required'
        : adminBootstrapStatus?.mode === 'claimed'
          ? `Claimed Passcode (${adminBootstrapStatus.claimedBy || 'Admin'})`
          : 'First-Run Bootstrap Setup';

    return (
      <div className="min-h-screen bg-[#f4f6fc] text-[#1e2547] flex flex-col">
        <header className="border-b border-[#e3e7f8] bg-white px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => {
                window.location.hash = '';
                setWorkspace('hub');
              }}
              className="text-sm font-semibold text-[#6c7496] hover:text-[#544ee8] transition-colors whitespace-nowrap shrink-0"
            >
              ← {t('nav.hub')}
            </button>
            <span className="text-[#d6dcf5]" aria-hidden="true">/</span>
            <span className="text-sm font-bold text-[#1e2547] whitespace-nowrap">
              SUPER MINI SHOP · Super Admin
            </span>
          </div>
          <LanguageToggle />
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bootstrap-modal-title"
            className="w-full max-w-4xl overflow-hidden rounded-2xl border border-[#e3e7f8] bg-white shadow-[0_18px_42px_-16px_rgba(30,37,71,0.12)] grid grid-cols-1 lg:grid-cols-12"
          >
            <div className="lg:col-span-5 bg-[#1e2547] text-white p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-indigo-200">
                  <KeyRound className="h-5 w-5" />
                </div>
                <h2 className="text-xl font-bold tracking-tight text-white">
                  Platform Governance Console
                </h2>
                <p className="text-sm text-indigo-100/80 leading-relaxed">
                  Verify server bootstrap credentials to manage tenant storefronts, subscription approvals, KHQR billing settings, and audit records.
                </p>
              </div>
              <div className="border-t border-white/10 pt-5 space-y-2.5 text-xs text-indigo-100/80">
                <div className="flex items-center justify-between">
                  <span>Registered Shops</span>
                  <span className="font-mono font-semibold tabular-nums text-white">{shops.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Verification Mode</span>
                  <span className="font-semibold text-white">{adminBootstrapStatus?.mode || 'bootstrap'}</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 p-8 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 id="bootstrap-modal-title" className="text-xl font-bold text-[#1e2547]">
                    {isInitialClaim ? 'First-Run Super Admin Setup' : 'Super Admin Verification'}
                  </h1>
                  <p className="mt-1 text-xs text-[#6c7496]">
                    {isInitialClaim
                      ? 'Claim one-time server bootstrap credentials to unlock platform governance.'
                      : 'Enter your server bootstrap passcode to unlock the desktop admin console.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    window.location.hash = '';
                    setWorkspace('hub');
                  }}
                  aria-label="Return to Hub"
                  className="rounded-lg border border-[#e3e7f8] p-2 text-[#6c7496] hover:bg-[#f4f6fc] hover:text-[#1e2547]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {statusLoading ? (
                <div className="rounded-xl border border-[#e3e7f8] bg-[#f8f9fd] p-4 text-xs font-medium text-[#6c7496]">
                  Checking server bootstrap credential state...
                </div>
              ) : (
                <form onSubmit={handleBootstrapSubmit} className="space-y-4 text-xs">
                  <div className="flex items-center justify-between rounded-xl border border-[#e3e7f8] bg-[#f8f9fd] px-4 py-2.5">
                    <span className="font-semibold text-[#4b5378]">Verification Mode</span>
                    <span className="font-mono font-semibold text-[#544ee8]">{modeLabel}</span>
                  </div>

                  {isInitialClaim && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-900 leading-relaxed">
                      No <code className="font-mono font-bold">ADMIN_BOOTSTRAP_KEY</code> secret is set on this server. Create a strong passcode (8+ chars) to claim Super Admin access once. Setting <code className="font-mono font-bold">ADMIN_BOOTSTRAP_KEY</code> in server secrets overrides this automatically.
                    </div>
                  )}

                  {isInitialClaim && (
                    <div>
                      <label className="block font-semibold text-[#4b5378]">Admin Display Name</label>
                      <input
                        type="text"
                        value={actorNameInput}
                        onChange={(e) => setActorNameInput(e.target.value)}
                        required
                        maxLength={80}
                        className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-white px-3.5 py-2.5 text-sm text-[#1e2547] focus:border-[#544ee8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#544ee8]/25"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-[#4b5378]">
                      {isInitialClaim ? 'Create Bootstrap Passcode' : 'Bootstrap Passcode'}
                    </label>
                    <div className="relative mt-1.5">
                      <input
                        type={showPasscode ? 'text' : 'password'}
                        value={passcode}
                        onChange={(e) => {
                          setPasscode(e.target.value);
                          if (authError) setAuthError(null);
                        }}
                        autoFocus
                        required
                        placeholder={isInitialClaim ? 'Minimum 8 characters' : 'Enter Super Admin bootstrap key'}
                        className="w-full rounded-lg border border-[#dce1f5] bg-white pl-3.5 pr-10 py-2.5 text-sm text-[#1e2547] focus:border-[#544ee8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#544ee8]/25"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasscode((v) => !v)}
                        aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7880a0] hover:text-[#544ee8]"
                      >
                        {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {isInitialClaim && (
                    <div>
                      <label className="block font-semibold text-[#4b5378]">Confirm Passcode</label>
                      <input
                        type={showPasscode ? 'text' : 'password'}
                        value={confirmPasscode}
                        onChange={(e) => {
                          setConfirmPasscode(e.target.value);
                          if (authError) setAuthError(null);
                        }}
                        required
                        placeholder="Re-enter bootstrap passcode"
                        className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-white px-3.5 py-2.5 text-sm text-[#1e2547] focus:border-[#544ee8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#544ee8]/25"
                      />
                    </div>
                  )}

                  {authError && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                      <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{authError}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        window.location.hash = '';
                        setWorkspace('hub');
                      }}
                      className="rounded-lg border border-[#dce1f5] bg-white px-4 py-2.5 text-xs font-semibold text-[#4b5378] hover:bg-[#f4f6fc] whitespace-nowrap shrink-0"
                    >
                      Return to Hub
                    </button>
                    <button
                      type="submit"
                      disabled={authSubmitting}
                      className="soft-btn-primary flex-1 rounded-lg px-5 py-2.5 text-xs font-bold disabled:opacity-50 whitespace-nowrap"
                    >
                      {authSubmitting
                        ? 'Verifying...'
                        : isInitialClaim
                          ? 'Claim & Unlock Console'
                          : 'Verify & Unlock Console'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  const platformRevenue = platformPayments
    .filter((p) => p.status === 'Paid')
    .reduce((s, p) => s + p.amount, 0);
  const pendingPayments = platformPayments.filter((p) => p.status === 'Pending Verification');
  const openTickets = tickets.filter((tkt) => tkt.status !== 'resolved');
  const activeShopsCount = shops.filter((s) => s.status === 'active').length;
  const suspendedShopsCount = shops.filter((s) => s.status === 'suspended').length;
  const activeRatio = shops.length ? Math.round((activeShopsCount / shops.length) * 100) : 100;

  const navGroups: {
    groupLabel: string;
    items: {
      id: AdminTab;
      label: string;
      icon: React.ComponentType<{className?: string}>;
      count?: number;
      highlight?: boolean;
    }[];
  }[] = [
    {
      groupLabel: 'Platform',
      items: [
        {id: 'overview', label: t('adminNav.overview'), icon: LayoutDashboard},
        {id: 'reports', label: t('adminNav.reports'), icon: BarChart3},
      ],
    },
    {
      groupLabel: 'Tenants & Catalog',
      items: [
        {id: 'shops', label: t('adminNav.shops'), icon: Store, count: shops.length},
        {id: 'users', label: t('adminNav.users'), icon: Users, count: profiles.length},
        {id: 'shopTypes', label: t('adminNav.shopTypes'), icon: Layers, count: shopTypes.length},
      ],
    },
    {
      groupLabel: 'Billing & Subscriptions',
      items: [
        {
          id: 'platformPayments',
          label: t('adminNav.platformPayments'),
          icon: ShieldCheck,
          count: pendingPayments.length,
          highlight: pendingPayments.length > 0,
        },
        {id: 'subscriptions', label: t('adminNav.subscriptions'), icon: Activity, count: subscriptions.length},
        {id: 'plans', label: t('adminNav.plans'), icon: CreditCard},
      ],
    },
    {
      groupLabel: 'Configuration & Audit',
      items: [
        {id: 'systemSettings', label: t('adminNav.systemSettings'), icon: Settings},
        {id: 'telegramSettings', label: t('adminNav.telegramSettings'), icon: Bot},
        {
          id: 'tickets',
          label: t('adminNav.tickets'),
          icon: LifeBuoy,
          count: openTickets.length,
          highlight: openTickets.length > 0,
        },
        {id: 'adminLogs', label: t('adminNav.adminLogs'), icon: FileText},
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const currentTabLabel = allNavItems.find((item) => item.id === activeTab)?.label || t('adminNav.overview');

  const renderSeverityLabel = (severity: AdminLog['severity'] = 'info') => {
    if (severity === 'critical') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 whitespace-nowrap">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          Critical
        </span>
      );
    }
    if (severity === 'warning') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Warning
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#544ee8] whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        Info
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#f4f6fc] text-[#1e2547] flex">
      {/* Desktop Persistent Sidebar (256px) */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-[#e3e7f8] bg-white sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-[#e3e7f8] flex flex-col justify-center">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="text-left text-sm font-extrabold tracking-tight text-[#1e2547] hover:text-[#544ee8] transition-colors whitespace-nowrap"
          >
            SUPER MINI SHOP
          </button>
          <span className="text-[11px] font-medium text-[#7880a0] whitespace-nowrap">
            Super Admin Console
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {navGroups.map((group) => (
            <div key={group.groupLabel}>
              <div className="px-3 mb-1.5 text-[11px] font-semibold text-[#8d95b5]">
                {group.groupLabel}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#eef0ff] text-[#544ee8]'
                          : 'text-[#4b5378] hover:bg-[#f4f6fc] hover:text-[#1e2547]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#544ee8]' : 'text-[#7880a0]'}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums shrink-0 ${
                            item.highlight ? 'font-bold text-amber-700' : 'text-[#8d95b5]'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-[#e3e7f8] p-4 space-y-3 bg-[#f8f9fd]">
          <div className="text-xs">
            <div className="font-semibold text-[#1e2547] truncate">
              {currentProfile?.firstName || 'Super Admin'}
            </div>
            <div className="mt-0.5 text-[11px] text-[#7880a0] tabular-nums">
              Verified session
              {adminSessionExpiresAt
                ? ` · until ${new Date(adminSessionExpiresAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              window.location.hash = '';
              setWorkspace('hub');
            }}
            className="w-full rounded-lg border border-[#dce1f5] bg-white px-3 py-2 text-xs font-semibold text-[#4b5378] hover:bg-[#eef0ff] hover:text-[#544ee8] transition-colors text-left"
          >
            ← {t('nav.hub')}
          </button>
        </div>
      </aside>

      {/* Mobile/Tablet Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#1e2547]/40 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white h-full flex flex-col border-r border-[#e3e7f8]">
            <div className="h-16 px-4 border-b border-[#e3e7f8] flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#1e2547]">Super Admin</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded-lg p-1.5 text-[#6c7496] hover:bg-[#f4f6fc]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-4">
              {navGroups.map((group) => (
                <div key={group.groupLabel}>
                  <div className="px-3 mb-1 text-[11px] font-semibold text-[#8d95b5]">{group.groupLabel}</div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileNavOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold ${
                          active ? 'bg-[#eef0ff] text-[#544ee8]' : 'text-[#4b5378]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-4 w-4" />
                          <span>{item.label}</span>
                        </span>
                        {typeof item.count === 'number' && item.count > 0 && (
                          <span className="font-mono text-[11px] tabular-nums text-[#8d95b5]">{item.count}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Desktop Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on Left, Concise Actions on Right */}
        <header className="sticky top-0 z-30 h-16 border-b border-[#e3e7f8] bg-white/95 backdrop-blur-md px-4 lg:px-8 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="lg:hidden rounded-lg border border-[#dce1f5] p-2 text-[#4b5378] hover:bg-[#f4f6fc]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <button
                type="button"
                onClick={() => {
                  window.location.hash = '';
                  setWorkspace('hub');
                }}
                className="font-medium text-[#7880a0] hover:text-[#544ee8] whitespace-nowrap shrink-0 lg:hidden"
              >
                {t('nav.hub')}
              </button>
              <span className="text-[#c7cdf0] lg:hidden" aria-hidden="true">/</span>
              <span className="font-medium text-[#7880a0] whitespace-nowrap shrink-0 hidden sm:inline">
                Super Admin
              </span>
              <span className="text-[#c7cdf0] hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-bold text-[#1e2547] truncate">{currentTabLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <LanguageToggle />
            <button
              type="button"
              onClick={() => void lockAdminConsole(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce1f5] bg-white px-4 py-2 text-xs font-semibold text-[#1e2547] hover:bg-[#f4f6fc] hover:text-[#544ee8] transition-colors whitespace-nowrap shrink-0"
            >
              <Lock className="h-3.5 w-3.5" /> Lock Session
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 lg:px-8 py-6 w-full max-w-[1440px] mx-auto space-y-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 4-Column Desktop KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5">
                  <div className="text-xs font-medium text-[#7880a0]">Platform Revenue</div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">
                    ${platformRevenue.toFixed(2)}
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-[#7880a0] tabular-nums">
                    <span>{platformPayments.filter((p) => p.status === 'Paid').length} paid invoices</span>
                    <span aria-hidden="true">·</span>
                    <span>USD</span>
                  </div>
                </div>

                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-medium text-[#7880a0]">Tenant Storefronts</div>
                    <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">
                      {activeShopsCount} <span className="text-base font-medium text-[#7880a0]">/ {shops.length}</span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="text-[#7880a0] tabular-nums">
                      {suspendedShopsCount} suspended
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('shops')}
                      className="font-semibold text-[#544ee8] hover:underline whitespace-nowrap shrink-0"
                    >
                      Manage Shops →
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-medium text-[#7880a0]">Pending Payment Receipts</div>
                    <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">
                      {pendingPayments.length}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className={pendingPayments.length > 0 ? 'font-semibold text-amber-700' : 'text-[#7880a0]'}>
                      {pendingPayments.length > 0 ? 'Requires verification' : 'Queue clear'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('platformPayments')}
                      className="font-semibold text-[#544ee8] hover:underline whitespace-nowrap shrink-0"
                    >
                      Review →
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-medium text-[#7880a0]">Registered Accounts & Support</div>
                    <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">
                      {profiles.length}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="text-[#7880a0] tabular-nums">{openTickets.length} open tickets</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('tickets')}
                      className="font-semibold text-[#544ee8] hover:underline whitespace-nowrap shrink-0"
                    >
                      Tickets →
                    </button>
                  </div>
                </div>
              </div>

              {/* Main 12-Column Analytics & Action Queue */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
                <div className="xl:col-span-8 flex flex-col">
                  <div className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex-1 flex flex-col justify-between">
                    <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                      <div>
                        <h2 className="text-sm font-bold text-[#1e2547]">Subscription Revenue Trend</h2>
                        <p className="text-xs text-[#7880a0]">
                          Platform subscription collections isolated from merchant storefront sales
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('reports')}
                        className="text-xs font-semibold text-[#544ee8] hover:underline whitespace-nowrap shrink-0"
                      >
                        Full Report →
                      </button>
                    </div>
                    <AreaLineChart
                      headlineValue={`$${platformRevenue.toFixed(2)}`}
                      points={[
                        {label: 'W1', value: 19},
                        {label: 'W2', value: 29},
                        {label: 'W3', value: 24},
                        {label: 'W4', value: 49},
                        {label: 'W5', value: Math.max(20, Math.round(platformRevenue))},
                      ]}
                    />
                  </div>
                </div>

                <div className="xl:col-span-4 flex flex-col gap-5">
                  <RadialRingGauge
                    title="Tenant Health"
                    subtitle="Active Storefronts"
                    centerPrimary={`${activeShopsCount}/${shops.length}`}
                    centerSecondary={`${activeRatio}% live`}
                    percent={activeRatio}
                  />

                  <div className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex-1">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-bold text-[#1e2547]">Action Queue</h3>
                      <span className="text-xs text-[#7880a0] tabular-nums">
                        {pendingPayments.length + openTickets.length} pending
                      </span>
                    </div>
                    {pendingPayments.length === 0 && openTickets.length === 0 ? (
                      <p className="text-xs text-[#7880a0] py-4">
                        All subscription receipts and support tickets have been reviewed.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#eef0ff] text-xs">
                        {pendingPayments.slice(0, 3).map((pp) => (
                          <div key={pp.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-[#1e2547] truncate">{pp.shopName}</div>
                              <div className="text-[#7880a0] tabular-nums">
                                Receipt · ${pp.amount.toFixed(2)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('platformPayments')}
                              className="rounded-lg border border-[#dce1f5] px-2.5 py-1 font-semibold text-[#544ee8] hover:bg-[#eef0ff] whitespace-nowrap shrink-0"
                            >
                              Inspect
                            </button>
                          </div>
                        ))}
                        {openTickets.slice(0, 2).map((tkt) => (
                          <div key={tkt.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-[#1e2547] truncate">{tkt.subject}</div>
                              <div className="text-[#7880a0] truncate">{tkt.shopName} · Open Ticket</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('tickets')}
                              className="rounded-lg border border-[#dce1f5] px-2.5 py-1 font-semibold text-[#544ee8] hover:bg-[#eef0ff] whitespace-nowrap shrink-0"
                            >
                              Reply
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Recent Audited Activities Table */}
              <div className="rounded-xl border border-[#e3e7f8] bg-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#e3e7f8] px-5 py-3.5">
                  <h2 className="text-sm font-bold text-[#1e2547]">Recent Audited Activities</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('adminLogs')}
                    className="text-xs font-semibold text-[#544ee8] hover:underline whitespace-nowrap shrink-0"
                  >
                    View all ({adminLogs.length}) →
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-2.5 font-semibold">Severity</th>
                        <th className="px-5 py-2.5 font-semibold">Action</th>
                        <th className="px-5 py-2.5 font-semibold">Details</th>
                        <th className="px-5 py-2.5 font-semibold">Actor</th>
                        <th className="px-5 py-2.5 font-semibold text-right">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef0ff]">
                      {adminLogs.slice(0, 8).map((log) => (
                        <tr key={log.id} className="hover:bg-[#f8f9fd]">
                          <td className="px-5 py-3">{renderSeverityLabel(log.severity)}</td>
                          <td className="px-5 py-3 font-mono font-semibold text-[#1e2547] whitespace-nowrap">
                            {log.action}
                          </td>
                          <td className="px-5 py-3 text-[#4b5378] max-w-md truncate">{log.details}</td>
                          <td className="px-5 py-3 text-[#6c7496] whitespace-nowrap">{log.actorName}</td>
                          <td className="px-5 py-3 text-right text-[#7880a0] tabular-nums whitespace-nowrap">
                            {formatDate(log.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="rounded-xl border border-[#e3e7f8] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e7f8] px-5 py-4">
                <div>
                  <h2 className="text-sm font-bold text-[#1e2547]">
                    Verified Accounts ({filteredUsers.length})
                  </h2>
                  <p className="text-xs text-[#7880a0]">
                    Super Admin and Shop Owner accounts registered via Telegram Mini App or onboarding wizard
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 rounded-lg bg-[#f4f6fc] p-1 text-xs">
                    {(['all', 'shop_owner', 'super_admin'] as const).map((roleKey) => (
                      <button
                        key={roleKey}
                        type="button"
                        onClick={() => setUserRoleFilter(roleKey)}
                        className={`rounded-md px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                          userRoleFilter === roleKey
                            ? 'bg-white text-[#1e2547] shadow-xs'
                            : 'text-[#6c7496] hover:text-[#1e2547]'
                        }`}
                      >
                        {roleKey === 'all' ? 'All Roles' : roleKey === 'shop_owner' ? 'Shop Owners' : 'Super Admins'}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-64">
                    <Search className="h-3.5 w-3.5 text-[#7880a0] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search name, @username, ID..."
                      className="w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] pl-8 pr-3 py-1.5 text-xs text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#7880a0]">
                  No accounts match the selected filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Telegram ID</th>
                        <th className="px-5 py-3 font-semibold">Username</th>
                        <th className="px-5 py-3 font-semibold">Display Name</th>
                        <th className="px-5 py-3 font-semibold">Phone</th>
                        <th className="px-5 py-3 font-semibold">Linked Shop</th>
                        <th className="px-5 py-3 font-semibold">Role</th>
                        <th className="px-5 py-3 font-semibold text-right">Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef0ff]">
                      {filteredUsers.map((p) => {
                        const ownedShop = shops.find((s) => s.ownerId === p.id);
                        return (
                          <tr key={p.id} className="hover:bg-[#f8f9fd]">
                            <td className="px-5 py-3 font-mono tabular-nums text-[#6c7496]">{p.telegramUserId}</td>
                            <td className="px-5 py-3 text-[#544ee8] font-semibold">@{p.username}</td>
                            <td className="px-5 py-3 font-semibold text-[#1e2547]">
                              {p.firstName} {p.lastName || ''}
                            </td>
                            <td className="px-5 py-3 tabular-nums text-[#6c7496]">{p.phone || '—'}</td>
                            <td className="px-5 py-3">
                              {ownedShop ? (
                                <button
                                  type="button"
                                  onClick={() => openEditShop(ownedShop)}
                                  className="font-semibold text-[#544ee8] hover:underline"
                                >
                                  {pick(ownedShop.name)}
                                </button>
                              ) : (
                                <span className="text-[#8d95b5]">—</span>
                              )}
                            </td>
                            <td className="px-5 py-3 font-medium text-[#4b5378]">
                              {p.role === 'super_admin' ? 'Super Admin' : 'Shop Owner'}
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums text-[#7880a0]">
                              {formatDate(p.createdAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'shops' && (
            <div className="rounded-xl border border-[#e3e7f8] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e7f8] px-5 py-4">
                <div>
                  <h2 className="text-sm font-bold text-[#1e2547]">
                    All Tenant Shops ({filteredShops.length})
                  </h2>
                  <p className="text-xs text-[#7880a0]">
                    Edit store details, open public storefronts, or suspend/reactivate tenant access
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 rounded-lg bg-[#f4f6fc] p-1 text-xs">
                    {(['all', 'active', 'suspended', 'disabled'] as const).map((statusKey) => (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => setShopStatusFilter(statusKey)}
                        className={`rounded-md px-3 py-1.5 font-semibold capitalize transition-colors whitespace-nowrap ${
                          shopStatusFilter === statusKey
                            ? 'bg-white text-[#1e2547] shadow-xs'
                            : 'text-[#6c7496] hover:text-[#1e2547]'
                        }`}
                      >
                        {statusKey}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-64">
                    <Search className="h-3.5 w-3.5 text-[#7880a0] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={shopSearch}
                      onChange={(e) => setShopSearch(e.target.value)}
                      placeholder="Search shop, /slug, phone..."
                      className="w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] pl-8 pr-3 py-1.5 text-xs text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {filteredShops.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#7880a0]">
                  No shops match your search or status filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Shop Name</th>
                        <th className="px-5 py-3 font-semibold">Slug</th>
                        <th className="px-5 py-3 font-semibold">Type</th>
                        <th className="px-5 py-3 font-semibold">Currency / Rate</th>
                        <th className="px-5 py-3 font-semibold">Status</th>
                        <th className="px-5 py-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef0ff]">
                      {filteredShops.map((s) => (
                        <tr key={s.id} className="hover:bg-[#f8f9fd]">
                          <td className="px-5 py-3">
                            <div className="font-semibold text-[#1e2547]">{pick(s.name)}</div>
                            <div className="text-[11px] text-[#7880a0]">{s.phone || s.telegramHandle}</div>
                          </td>
                          <td className="px-5 py-3 font-mono text-[#544ee8]">/shop/{s.slug}</td>
                          <td className="px-5 py-3 text-[#6c7496] capitalize">{s.shopTypeSlug.replace('_', ' ')}</td>
                          <td className="px-5 py-3 tabular-nums text-[#4b5378]">
                            {s.currency} · {s.exchangeRate.toLocaleString()} ៛
                          </td>
                          <td className="px-5 py-3">
                            <StatusLabel
                              tone={s.status === 'active' ? 'emerald' : 'red'}
                              label={
                                s.disabledReason === 'subscription_expired'
                                  ? 'Expired (Closed)'
                                  : s.status === 'active'
                                    ? 'Active'
                                    : s.status
                              }
                            />
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveStoreSlug(s.slug);
                                  window.location.hash = `#/shop/${s.slug}`;
                                  setWorkspace('storefront');
                                }}
                                title="Open public storefront"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#dce1f5] bg-white px-2.5 py-1.5 font-semibold text-[#4b5378] hover:bg-[#f4f6fc] hover:text-[#1e2547] whitespace-nowrap"
                              >
                                <ArrowUpRight className="h-3.5 w-3.5" /> Visit
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditShop(s)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#dce1f5] bg-white px-3 py-1.5 font-semibold text-[#544ee8] hover:bg-[#eef0ff] whitespace-nowrap"
                              >
                                <Pencil className="h-3 w-3" /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void toggleShopStatusAdmin(s.id, s.status === 'active' ? 'suspended' : 'active')
                                }
                                className={`rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap ${
                                  s.status === 'active'
                                    ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                    : 'soft-btn-primary'
                                }`}
                              >
                                {s.status === 'active' ? 'Suspend' : 'Activate'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'shopTypes' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {shopTypes.map((st) => {
                const count = shops.filter((s) => s.shopTypeSlug === st.slug).length;
                return (
                  <div
                    key={st.id}
                    className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex flex-col justify-between space-y-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-sm font-bold text-[#1e2547]">{pick(st.name)}</h3>
                        <span className="text-xs font-mono tabular-nums text-[#544ee8] shrink-0">
                          {count} {count === 1 ? 'shop' : 'shops'}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#6c7496] leading-relaxed">{pick(st.description)}</p>
                    </div>
                    <div className="border-t border-[#eef0ff] pt-3 space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#7880a0]">Configured Variant Attributes</div>
                      <div className="divide-y divide-[#f4f6fc] text-xs">
                        {st.attributeSchema.map((f) => (
                          <div key={f.key} className="py-1.5 flex items-center justify-between gap-2">
                            <span className="font-medium text-[#1e2547]">{pick(f.label)}</span>
                            <span className="font-mono text-[11px] text-[#7880a0]">
                              {f.key} · {f.type}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'plans' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {plans.map((pl, idx) => {
                const subCount = subscriptions.filter((sub) => sub.planId === pl.id && sub.status === 'active').length;
                return (
                  <div
                    key={pl.id}
                    className="rounded-xl border border-[#e3e7f8] bg-white p-6 flex flex-col justify-between space-y-5"
                  >
                    <div className="space-y-2 border-b border-[#eef0ff] pb-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-[#1e2547]">{pick(pl.name)}</h3>
                        <span className="font-mono text-xs text-[#544ee8] tabular-nums">
                          {subCount} active
                        </span>
                      </div>
                      <div className="text-xs text-[#7880a0] font-mono">
                        Code: {pl.code} · {pl.productLimit} products max
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#4b5378]">Monthly Price (USD)</label>
                        <input
                          type="number"
                          value={pl.priceMonthly}
                          onChange={(e) => {
                            const next = [...plans];
                            next[idx] = {...pl, priceMonthly: Number(e.target.value)};
                            setPlans(next);
                          }}
                          className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-sm tabular-nums text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#4b5378]">Product Limit</label>
                        <input
                          type="number"
                          value={pl.productLimit}
                          onChange={(e) => {
                            const next = [...plans];
                            next[idx] = {...pl, productLimit: Number(e.target.value)};
                            setPlans(next);
                          }}
                          className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-sm tabular-nums text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={savingAction === pl.id}
                      onClick={async () => {
                        setSavingAction(pl.id);
                        const res = await savePlanAdmin(pl.id, {
                          priceMonthly: Number(pl.priceMonthly),
                          productLimit: Number(pl.productLimit),
                        });
                        setSavingAction(null);
                        if (!res.ok) {
                          pushToast('error', res.error || 'Could not save plan.');
                        }
                      }}
                      className="soft-btn-primary w-full rounded-lg py-2.5 text-xs font-semibold disabled:opacity-50"
                    >
                      {savingAction === pl.id ? 'Saving...' : 'Save Plan Config'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'subscriptions' && (
            <div className="rounded-xl border border-[#e3e7f8] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e7f8] px-5 py-4">
                <div>
                  <h2 className="text-sm font-bold text-[#1e2547]">
                    Shop Subscriptions & Auto-Close Status ({filteredSubscriptions.length})
                  </h2>
                  <p className="text-xs text-[#7880a0]">
                    Expired trials/subscriptions automatically close the shop storefront until renewed.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 rounded-lg bg-[#f4f6fc] p-1 text-xs">
                    {(['all', 'active', 'trial', 'expired'] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSubFilter(key)}
                        className={`rounded-md px-3 py-1.5 font-semibold capitalize transition-colors whitespace-nowrap ${
                          subFilter === key
                            ? 'bg-white text-[#1e2547] shadow-xs'
                            : 'text-[#6c7496] hover:text-[#1e2547]'
                        }`}
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-60">
                    <Search className="h-3.5 w-3.5 text-[#7880a0] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={subSearch}
                      onChange={(e) => setSubSearch(e.target.value)}
                      placeholder="Filter shop name..."
                      className="w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] pl-8 pr-3 py-1.5 text-xs text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {filteredSubscriptions.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#7880a0]">
                  No subscriptions match the selected filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Shop</th>
                        <th className="px-5 py-3 font-semibold">Shop Status</th>
                        <th className="px-5 py-3 font-semibold">Plan</th>
                        <th className="px-5 py-3 font-semibold">Sub Status</th>
                        <th className="px-5 py-3 font-semibold">Ends / Days Left</th>
                        <th className="px-5 py-3 font-semibold text-right">Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef0ff]">
                      {filteredSubscriptions.map((sub) => {
                        const s = shops.find((x) => x.id === sub.shopId);
                        const p = plans.find((x) => x.id === sub.planId);
                        const endsMs = Date.parse(sub.endsAt);
                        const daysLeft = Number.isFinite(endsMs)
                          ? Math.max(0, Math.ceil((endsMs - Date.now()) / 86_400_000))
                          : 0;
                        const isExpired = sub.status === 'expired' || daysLeft <= 0;
                        return (
                          <tr key={sub.id} className="hover:bg-[#f8f9fd]">
                            <td className="px-5 py-3 font-semibold text-[#1e2547]">{s ? pick(s.name) : sub.shopId}</td>
                            <td className="px-5 py-3">
                              <StatusLabel
                                tone={s?.status === 'active' ? 'emerald' : 'red'}
                                label={
                                  s?.disabledReason === 'subscription_expired'
                                    ? 'Auto-Closed'
                                    : s?.status || 'unknown'
                                }
                              />
                            </td>
                            <td className="px-5 py-3 text-[#4b5378]">
                              {p ? pick(p.name) : sub.planId}
                              {sub.isTrial ? ' · Trial' : ''}
                            </td>
                            <td className="px-5 py-3">
                              <StatusLabel
                                tone={sub.status === 'active' ? 'emerald' : sub.status === 'expired' ? 'red' : 'amber'}
                                label={sub.status}
                              />
                            </td>
                            <td className="px-5 py-3 text-[#7880a0] tabular-nums">
                              {formatDate(sub.endsAt)} ·{' '}
                              <strong className={isExpired ? 'text-rose-600' : 'text-[#544ee8]'}>
                                {daysLeft}d left
                              </strong>
                            </td>
                            <td className="px-5 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={savingAction === `act-${sub.shopId}`}
                                  onClick={async () => {
                                    setSavingAction(`act-${sub.shopId}`);
                                    await manageSubscriptionAdmin(sub.shopId, 'activate_30d');
                                    setSavingAction(null);
                                  }}
                                  className="soft-btn-primary rounded-lg px-3 py-1.5 font-semibold disabled:opacity-50 whitespace-nowrap"
                                >
                                  +30d & Open
                                </button>
                                <button
                                  type="button"
                                  disabled={savingAction === `exp-${sub.shopId}`}
                                  onClick={async () => {
                                    setSavingAction(`exp-${sub.shopId}`);
                                    await manageSubscriptionAdmin(sub.shopId, 'expire_now');
                                    setSavingAction(null);
                                  }}
                                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 whitespace-nowrap"
                                >
                                  Expire & Close
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'platformPayments' && (
            <div className="rounded-xl border border-[#e3e7f8] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e7f8] px-5 py-4">
                <div>
                  <h2 className="text-sm font-bold text-[#1e2547]">
                    Platform Subscription Payment Receipts ({filteredPayments.length})
                  </h2>
                  <p className="text-xs text-[#7880a0]">
                    Approving a receipt automatically extends the shop by +30 days, reopens auto-closed shops, and notifies the owner via Telegram Bot.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 rounded-lg bg-[#f4f6fc] p-1 text-xs">
                    {(['all', 'Pending Verification', 'Paid', 'Rejected'] as const).map((statusKey) => (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => setPaymentFilter(statusKey)}
                        className={`rounded-md px-3 py-1.5 font-semibold transition-colors whitespace-nowrap ${
                          paymentFilter === statusKey
                            ? 'bg-white text-[#1e2547] shadow-xs'
                            : 'text-[#6c7496] hover:text-[#1e2547]'
                        }`}
                      >
                        {statusKey === 'all' ? 'All' : statusKey === 'Pending Verification' ? 'Pending' : statusKey}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-56">
                    <Search className="h-3.5 w-3.5 text-[#7880a0] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={paymentSearch}
                      onChange={(e) => setPaymentSearch(e.target.value)}
                      placeholder="Search shop or plan..."
                      className="w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] pl-8 pr-3 py-1.5 text-xs text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {filteredPayments.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#7880a0]">
                  No platform subscription payments match the current filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Receipt</th>
                        <th className="px-5 py-3 font-semibold">Shop</th>
                        <th className="px-5 py-3 font-semibold">Plan</th>
                        <th className="px-5 py-3 font-semibold">Submitted</th>
                        <th className="px-5 py-3 font-semibold text-right">Amount</th>
                        <th className="px-5 py-3 font-semibold">Status</th>
                        <th className="px-5 py-3 font-semibold text-right">Review</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef0ff]">
                      {filteredPayments.map((pp) => {
                        const safeReceipt = sanitizeSafeImageSrc(pp.receiptPreview);
                        return (
                          <tr key={pp.id} className="hover:bg-[#f8f9fd]">
                            <td className="px-5 py-3">
                              {safeReceipt ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewReceiptUrl(safeReceipt)}
                                  className="h-12 w-12 overflow-hidden rounded-lg border border-[#dce1f5] bg-[#f8f9fd] hover:border-[#544ee8]"
                                  title="Click to inspect uploaded receipt"
                                >
                                  <img
                                    src={safeReceipt}
                                    alt={`Receipt ${pp.shopName}`}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                </button>
                              ) : (
                                <span className="text-[#8d95b5]">No image</span>
                              )}
                            </td>
                            <td className="px-5 py-3">
                              <div className="font-semibold text-[#1e2547]">{pp.shopName}</div>
                              {pp.note && <div className="text-[11px] text-[#7880a0] mt-0.5">{pp.note}</div>}
                            </td>
                            <td className="px-5 py-3 text-[#4b5378]">
                              {pp.planName}
                              {pp.telegramNotified ? ' · Bot Alert Sent' : ''}
                            </td>
                            <td className="px-5 py-3 tabular-nums text-[#7880a0] whitespace-nowrap">
                              {formatDate(pp.submittedAt)}
                            </td>
                            <td className="px-5 py-3 text-right font-bold tabular-nums text-sm text-[#1e2547]">
                              ${pp.amount.toFixed(2)}
                            </td>
                            <td className="px-5 py-3">
                              <StatusLabel
                                tone={pp.status === 'Paid' ? 'emerald' : pp.status === 'Rejected' ? 'red' : 'amber'}
                                label={pp.status}
                              />
                            </td>
                            <td className="px-5 py-3 text-right">
                              {pp.status === 'Pending Verification' ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void reviewPlatformPayment(pp.id, 'Paid')}
                                    className="soft-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve (+30d & Open)
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void reviewPlatformPayment(pp.id, 'Rejected')}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap"
                                  >
                                    <XCircle className="h-3.5 w-3.5" /> Reject
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[#8d95b5]">
                                  {pp.reviewedBy ? `Reviewed by ${pp.reviewedBy}` : 'Completed'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'telegramSettings' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-7 rounded-xl border border-[#e3e7f8] bg-white p-6 space-y-5 text-sm">
                <div className="border-b border-[#eef0ff] pb-4">
                  <h2 className="text-base font-bold text-[#1e2547]">Telegram Bot & Super Admin Alert Settings</h2>
                  <p className="mt-1 text-xs text-[#7880a0]">
                    Configure bot identity and where subscription receipt alerts are dispatched.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4b5378]">Public Bot Username</label>
                  <input
                    value={botUsername}
                    onChange={(e) => setBotUsername(e.target.value)}
                    placeholder="@SuperMiniShopBot"
                    className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3.5 py-2.5 text-sm text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4b5378]">
                    Super Admin Telegram Chat ID (Auto-receives Subscription Receipts via Bot)
                  </label>
                  <input
                    value={superAdminTelegramChatId}
                    onChange={(e) => setSuperAdminTelegramChatId(e.target.value)}
                    placeholder="e.g. 123456789 (send /start to your bot first)"
                    className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3.5 py-2.5 font-mono text-sm text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                  />
                  <p className="mt-1.5 text-xs text-[#7880a0]">
                    When a shop owner uploads a subscription receipt, the backend automatically sends the receipt photo & details to this Chat ID using server-side <code className="font-mono">TELEGRAM_BOT_TOKEN</code>.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#4b5378]">
                    Super Admin Telegram @Handle (Fallback Direct Contact)
                  </label>
                  <input
                    value={superAdminTelegramHandle}
                    onChange={(e) => setSuperAdminTelegramHandle(e.target.value)}
                    placeholder="@SuperMiniShopAdmin"
                    className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3.5 py-2.5 text-sm text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    disabled={savingAction === 'telegram'}
                    onClick={async () => {
                      setSavingAction('telegram');
                      const res = await saveSystemSettingsAdmin({
                        botUsername: botUsername.trim() || '@SuperMiniShopBot',
                        superAdminTelegramChatId: superAdminTelegramChatId.trim(),
                        superAdminTelegramHandle: superAdminTelegramHandle.trim(),
                      });
                      setSavingAction(null);
                      if (!res.ok) {
                        pushToast('error', res.error || 'Could not update Telegram settings.');
                      }
                    }}
                    className="soft-btn-primary rounded-lg px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
                  >
                    {savingAction === 'telegram' ? 'Saving...' : 'Save Telegram Config'}
                  </button>
                </div>
              </div>

              <div className="xl:col-span-5 rounded-xl border border-[#e3e7f8] bg-white p-6 space-y-4 text-xs">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#eef0ff] text-[#544ee8]">
                    <Bot className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#1e2547]">Alert Routing & Security</h3>
                    <p className="text-[#7880a0]">Server-side token isolation</p>
                  </div>
                </div>
                <div className="divide-y divide-[#eef0ff] pt-2">
                  <div className="py-2.5 flex justify-between gap-2">
                    <span className="text-[#7880a0]">Active Bot Handle</span>
                    <span className="font-mono font-semibold text-[#1e2547]">{botUsername || '@SuperMiniShopBot'}</span>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <span className="text-[#7880a0]">Alert Chat ID</span>
                    <span className="font-mono font-semibold text-[#1e2547]">
                      {superAdminTelegramChatId || 'Not configured'}
                    </span>
                  </div>
                  <div className="py-2.5 flex justify-between gap-2">
                    <span className="text-[#7880a0]">Fallback Contact</span>
                    <span className="font-mono font-semibold text-[#544ee8]">
                      {superAdminTelegramHandle || 'Not set'}
                    </span>
                  </div>
                </div>
                <p className="text-[#6c7496] leading-relaxed">
                  <code className="font-mono">TELEGRAM_BOT_TOKEN</code> and <code className="font-mono">TELEGRAM_WEBHOOK_SECRET</code> remain strictly server-side environment secrets and are never exposed to the browser.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5">
                  <div className="text-xs font-medium text-[#7880a0]">Platform Subscription Revenue</div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">
                    ${platformRevenue.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5">
                  <div className="text-xs font-medium text-[#7880a0]">Registered Merchants</div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">{shops.length}</div>
                </div>
                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5">
                  <div className="text-xs font-medium text-[#7880a0]">Paid Subscriptions</div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-[#544ee8]">
                    {platformPayments.filter((p) => p.status === 'Paid').length}
                  </div>
                </div>
                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5">
                  <div className="text-xs font-medium text-[#7880a0]">Audited Admin Events</div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">{adminLogs.length}</div>
                </div>
              </div>

              <div className="rounded-xl border border-[#e3e7f8] bg-white overflow-hidden">
                <div className="border-b border-[#e3e7f8] px-5 py-4 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-[#1e2547]">Plan Distribution & Revenue Summary</h2>
                    <p className="text-xs text-[#7880a0]">
                      Platform subscription revenue (${platformRevenue.toFixed(2)}) is strictly isolated from tenant customer order volume.
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Plan</th>
                        <th className="px-5 py-3 font-semibold text-right">Monthly Price</th>
                        <th className="px-5 py-3 font-semibold text-right">Product Limit</th>
                        <th className="px-5 py-3 font-semibold text-right">Active Shops</th>
                        <th className="px-5 py-3 font-semibold text-right">Trials</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef0ff]">
                      {plans.map((pl) => {
                        const planSubs = subscriptions.filter((sub) => sub.planId === pl.id);
                        const activeCount = planSubs.filter((sub) => sub.status === 'active').length;
                        const trialCount = planSubs.filter((sub) => sub.isTrial).length;
                        return (
                          <tr key={pl.id} className="hover:bg-[#f8f9fd]">
                            <td className="px-5 py-3 font-semibold text-[#1e2547]">{pick(pl.name)}</td>
                            <td className="px-5 py-3 text-right tabular-nums text-[#4b5378]">
                              ${pl.priceMonthly.toFixed(2)}
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums text-[#4b5378]">{pl.productLimit}</td>
                            <td className="px-5 py-3 text-right tabular-nums font-semibold text-[#1e2547]">
                              {activeCount}
                            </td>
                            <td className="px-5 py-3 text-right tabular-nums text-[#7880a0]">{trialCount}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'tickets' && (
            <div className="rounded-xl border border-[#e3e7f8] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e7f8] px-5 py-4">
                <div>
                  <h2 className="text-sm font-bold text-[#1e2547]">Support Tickets ({filteredTickets.length})</h2>
                  <p className="text-xs text-[#7880a0]">Merchant inquiries and resolution log</p>
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-[#f4f6fc] p-1 text-xs">
                  {(['all', 'open', 'resolved'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTicketFilter(key)}
                      className={`rounded-md px-3 py-1.5 font-semibold capitalize transition-colors ${
                        ticketFilter === key
                          ? 'bg-white text-[#1e2547] shadow-xs'
                          : 'text-[#6c7496] hover:text-[#1e2547]'
                      }`}
                    >
                      {key}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTickets.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#7880a0]">
                  No support tickets match the selected status.
                </div>
              ) : (
                <div className="divide-y divide-[#eef0ff]">
                  {filteredTickets.map((tkt) => (
                    <div key={tkt.id} className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center text-xs">
                      <div className="lg:col-span-6 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-[#1e2547]">{tkt.subject}</span>
                          <span aria-hidden="true" className="text-[#c7cdf0]">·</span>
                          <span className="font-medium text-[#544ee8]">{tkt.shopName}</span>
                        </div>
                        <p className="text-[#6c7496] leading-relaxed">{tkt.message}</p>
                      </div>
                      <div className="lg:col-span-2">
                        <StatusLabel
                          tone={tkt.status === 'resolved' ? 'emerald' : 'amber'}
                          label={tkt.status === 'resolved' ? 'Resolved' : 'Open'}
                        />
                      </div>
                      <div className="lg:col-span-4">
                        {tkt.status !== 'resolved' ? (
                          <div className="flex gap-2">
                            <input
                              value={ticketReply[tkt.id] || ''}
                              onChange={(e) => setTicketReply({...ticketReply, [tkt.id]: e.target.value})}
                              placeholder="Write support response..."
                              className="flex-1 rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void resolveTicketAdmin(tkt.id, ticketReply[tkt.id] || 'Resolved by support.')}
                              className="soft-btn-primary rounded-lg px-4 py-2 font-semibold whitespace-nowrap shrink-0"
                            >
                              Resolve
                            </button>
                          </div>
                        ) : (
                          <div className="rounded-lg border border-[#eef0ff] bg-[#f8f9fd] px-3 py-2 text-[#4b5378]">
                            Reply: {tkt.reply}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'systemSettings' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-7 rounded-xl border border-[#e3e7f8] bg-white p-6 space-y-6 text-sm">
                <div className="border-b border-[#eef0ff] pb-4">
                  <h2 className="text-base font-bold text-[#1e2547]">Global Platform & Subscription QR Settings</h2>
                  <p className="mt-1 text-xs text-[#7880a0]">
                    Configure the free trial duration and your Super Admin KHQR / Bank QR shown to shop owners on the Subscription page.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">New Shop Free Trial (Days)</label>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={freeTrialDays}
                      onChange={(e) => setFreeTrialDays(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2.5 tabular-nums text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Default Rate (KHR / USD)</label>
                    <input
                      type="number"
                      value={defaultRate}
                      onChange={(e) => setDefaultRate(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2.5 tabular-nums text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Tracking Rate Limit (/min)</label>
                    <input
                      type="number"
                      value={rateLimitPerMin}
                      onChange={(e) => setRateLimitPerMin(Number(e.target.value))}
                      className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2.5 tabular-nums text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="border-t border-[#eef0ff] pt-5 space-y-4">
                  <h3 className="text-xs font-bold text-[#1e2547]">
                    Super Admin Subscription Payment QR (Shown to Shop Owners)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">Bank / KHQR Name</label>
                      <input
                        value={platformQrBankName}
                        onChange={(e) => setPlatformQrBankName(e.target.value)}
                        placeholder="ABA / Bakong KHQR"
                        className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-xs text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">Account Holder Name</label>
                      <input
                        value={platformQrAccountName}
                        onChange={(e) => setPlatformQrAccountName(e.target.value)}
                        placeholder="SUPER MINI SHOP"
                        className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-xs text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">Account Number</label>
                      <input
                        value={platformQrAccountNumber}
                        onChange={(e) => setPlatformQrAccountNumber(e.target.value)}
                        placeholder="000 123 456"
                        className="mt-1.5 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 font-mono text-xs text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#e3e7f8] bg-[#f8f9fd] p-4">
                    <div className="flex-1 min-w-[220px] space-y-2 text-xs">
                      <div className="font-bold text-[#1e2547]">Upload Real Super Admin KHQR / Bank QR Image</div>
                      <p className="text-[#7880a0]">
                        Upload your ABA / ACLEDA / Bakong KHQR image (PNG, JPG, or WebP · max 2MB). Shop owners will scan this QR and upload their receipt directly below it.
                      </p>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#dce1f5] bg-white px-4 py-2 font-semibold text-[#544ee8] hover:bg-[#eef0ff]">
                        <Upload className="h-3.5 w-3.5" />
                        Upload Platform QR Image
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const res = await readValidatedImageFile(file);
                            if (!res.ok) {
                              pushToast('error', res.error);
                            } else {
                              setPlatformQrImageUrl(res.dataUrl);
                            }
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={savingAction === 'settings'}
                  onClick={async () => {
                    setSavingAction('settings');
                    const res = await saveSystemSettingsAdmin({
                      defaultExchangeRate: Number(defaultRate) || 4100,
                      rateLimitPerMin: Number(rateLimitPerMin) || 20,
                      freeTrialDays: Math.min(90, Math.max(1, Number(freeTrialDays) || 14)),
                      platformQrBankName: platformQrBankName.trim(),
                      platformQrAccountName: platformQrAccountName.trim(),
                      platformQrAccountNumber: platformQrAccountNumber.trim(),
                      platformQrImageUrl: platformQrImageUrl.trim(),
                    });
                    setSavingAction(null);
                    if (!res.ok) {
                      pushToast('error', res.error || 'Could not update system settings.');
                    }
                  }}
                  className="soft-btn-primary rounded-lg px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
                >
                  {savingAction === 'settings' ? 'Saving...' : 'Save Platform & QR Settings'}
                </button>
              </div>

              {/* Desktop Live Preview Panel */}
              <div className="xl:col-span-5 rounded-xl border border-[#e3e7f8] bg-white p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eef0ff] text-[#544ee8]">
                    <QrCode className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#1e2547]">Merchant Subscription QR Preview</h3>
                    <p className="text-xs text-[#7880a0]">How shop owners see your payment details</p>
                  </div>
                </div>

                <div className="rounded-xl border border-[#e3e7f8] bg-[#f8f9fd] p-5 flex flex-col items-center text-center space-y-3">
                  {sanitizeSafeImageSrc(platformQrImageUrl) ? (
                    <img
                      src={sanitizeSafeImageSrc(platformQrImageUrl) || ''}
                      alt="Platform Payment QR Preview"
                      referrerPolicy="no-referrer"
                      className="h-44 w-44 rounded-lg border border-[#e3e7f8] bg-white object-contain p-2"
                    />
                  ) : (
                    <div className="flex h-44 w-44 items-center justify-center rounded-lg border border-dashed border-[#cfd6f3] bg-white text-xs text-[#7880a0]">
                      No QR uploaded
                    </div>
                  )}
                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-[#1e2547]">{platformQrBankName || 'ABA / Bakong KHQR'}</div>
                    <div className="text-[#4b5378]">{platformQrAccountName || 'SUPER MINI SHOP PLATFORM'}</div>
                    {platformQrAccountNumber && (
                      <div className="font-mono text-[#544ee8]">{platformQrAccountNumber}</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'adminLogs' && (
            <div className="rounded-xl border border-[#e3e7f8] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e7f8] px-5 py-4">
                <div>
                  <h2 className="text-sm font-bold text-[#1e2547]">
                    Immutable Admin Audit Logs ({filteredAuditLogs.length})
                  </h2>
                  <p className="text-xs text-[#7880a0]">
                    Server-verified append-only log of Super Admin authentication and platform changes
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportAuditLogs}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce1f5] bg-white px-4 py-2 text-xs font-semibold text-[#1e2547] hover:bg-[#f4f6fc] hover:text-[#544ee8] whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" /> Export Audit JSON
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e3e7f8] bg-[#f8f9fd] px-5 py-3 text-xs">
                <div className="flex items-center gap-1 rounded-lg bg-white border border-[#e3e7f8] p-1">
                  {(['all', 'info', 'warning', 'critical'] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setAuditSeverityFilter(sev)}
                      className={`rounded-md px-3 py-1 font-semibold capitalize transition-colors ${
                        auditSeverityFilter === sev
                          ? 'bg-[#544ee8] text-white'
                          : 'text-[#6c7496] hover:text-[#1e2547]'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
                <div className="relative min-w-[260px] flex-1 max-w-sm">
                  <Search className="h-3.5 w-3.5 text-[#7880a0] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter action, actor, or target..."
                    className="w-full rounded-lg border border-[#dce1f5] bg-white pl-8 pr-3 py-1.5 text-xs text-[#1e2547] focus:border-[#544ee8] focus:outline-none"
                  />
                </div>
              </div>

              {filteredAuditLogs.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#7880a0]">
                  No audit log entries match the selected severity or search query.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Severity</th>
                        <th className="px-5 py-3 font-semibold">Source</th>
                        <th className="px-5 py-3 font-semibold">Action</th>
                        <th className="px-5 py-3 font-semibold">Details</th>
                        <th className="px-5 py-3 font-semibold">Actor / Target</th>
                        <th className="px-5 py-3 font-semibold text-right">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef0ff]">
                      {filteredAuditLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-[#f8f9fd]">
                          <td className="px-5 py-3">{renderSeverityLabel(log.severity)}</td>
                          <td className="px-5 py-3 font-mono text-[#6c7496]">{log.source || 'client'}</td>
                          <td className="px-5 py-3 font-mono font-semibold text-[#1e2547] whitespace-nowrap">
                            {log.action}
                          </td>
                          <td className="px-5 py-3 text-[#4b5378] max-w-md">{log.details}</td>
                          <td className="px-5 py-3 text-[#7880a0]">
                            {log.actorName} · {log.targetType}/{log.targetId}
                          </td>
                          <td className="px-5 py-3 text-right text-[#7880a0] tabular-nums whitespace-nowrap">
                            {formatDate(log.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {editingShop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/45 backdrop-blur-xs p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingAction('editShop');
              const res = await updateShopAdmin(editingShop.id, {
                name: {km: editForm.nameKm.trim(), en: editForm.nameEn.trim()},
                description: {km: editForm.descKm.trim(), en: editForm.descEn.trim()},
                slug: editForm.slug,
                shopTypeSlug: editForm.shopTypeSlug,
                currency: editForm.currency,
                exchangeRate: Number(editForm.exchangeRate) || 4100,
                phone: editForm.phone.trim(),
                telegramHandle: editForm.telegramHandle.trim(),
                adminOrderLink: editForm.adminOrderLink.trim() || undefined,
                address: editForm.address.trim(),
              });
              setSavingAction(null);
              if (!res.ok) {
                pushToast('error', res.error || 'Could not update shop.');
                return;
              }
              setEditingShop(null);
            }}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#e3e7f8] bg-white p-6 space-y-4 text-xs shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#eef0ff] pb-3">
              <h3 className="text-base font-bold text-[#1e2547]">
                Edit Shop · {pick(editingShop.name)}
              </h3>
              <button
                type="button"
                onClick={() => setEditingShop(null)}
                className="rounded-lg border border-[#e3e7f8] p-1.5 text-[#6c7496] hover:bg-[#f4f6fc]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#4b5378]">Shop Name (Khmer)</label>
                <input
                  value={editForm.nameKm}
                  onChange={(e) => setEditForm({...editForm, nameKm: e.target.value})}
                  required
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-sm text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Shop Name (English)</label>
                <input
                  value={editForm.nameEn}
                  onChange={(e) => setEditForm({...editForm, nameEn: e.target.value})}
                  required
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-sm text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[#4b5378]">Public Slug</label>
                <input
                  value={editForm.slug}
                  onChange={(e) => setEditForm({...editForm, slug: e.target.value})}
                  required
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 font-mono text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Shop Type</label>
                <select
                  value={editForm.shopTypeSlug}
                  onChange={(e) => setEditForm({...editForm, shopTypeSlug: e.target.value as ShopTypeSlug})}
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                >
                  {shopTypes.map((st) => (
                    <option key={st.id} value={st.slug}>
                      {pick(st.name)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Currency</label>
                <select
                  value={editForm.currency}
                  onChange={(e) => setEditForm({...editForm, currency: e.target.value as Currency})}
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                >
                  <option value="USD">USD</option>
                  <option value="KHR">KHR</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#4b5378]">Description (Khmer)</label>
                <textarea
                  rows={2}
                  value={editForm.descKm}
                  onChange={(e) => setEditForm({...editForm, descKm: e.target.value})}
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Description (English)</label>
                <textarea
                  rows={2}
                  value={editForm.descEn}
                  onChange={(e) => setEditForm({...editForm, descEn: e.target.value})}
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[#4b5378]">Phone</label>
                <input
                  value={editForm.phone}
                  onChange={(e) => setEditForm({...editForm, phone: e.target.value})}
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Telegram</label>
                <input
                  value={editForm.telegramHandle}
                  onChange={(e) => setEditForm({...editForm, telegramHandle: e.target.value})}
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Exchange Rate (KHR)</label>
                <input
                  type="number"
                  value={editForm.exchangeRate}
                  onChange={(e) => setEditForm({...editForm, exchangeRate: Number(e.target.value) || 4100})}
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 tabular-nums text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#4b5378]">Admin Order Link</label>
                <input
                  value={editForm.adminOrderLink}
                  onChange={(e) => setEditForm({...editForm, adminOrderLink: e.target.value})}
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 font-mono text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Address</label>
                <input
                  value={editForm.address}
                  onChange={(e) => setEditForm({...editForm, address: e.target.value})}
                  className="mt-1 w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#eef0ff]">
              <button
                type="button"
                onClick={() => setEditingShop(null)}
                className="rounded-lg border border-[#dce1f5] bg-white px-4 py-2 font-semibold text-[#4b5378] hover:bg-[#f4f6fc]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAction === 'editShop'}
                className="soft-btn-primary rounded-lg px-5 py-2 font-bold disabled:opacity-50"
              >
                {savingAction === 'editShop' ? 'Saving...' : 'Save Shop Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {previewReceiptUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/55 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#e3e7f8] bg-white p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#1e2547]">Subscription Payment Receipt</span>
              <button
                type="button"
                onClick={() => setPreviewReceiptUrl(null)}
                className="rounded-lg border border-[#e3e7f8] p-1.5 text-[#6c7496] hover:bg-[#f4f6fc]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-xl border border-[#e3e7f8] bg-[#f8f9fd] p-3 flex justify-center">
              <img
                src={previewReceiptUrl}
                alt="Subscription payment receipt"
                referrerPolicy="no-referrer"
                className="max-h-[70vh] rounded-lg object-contain bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
