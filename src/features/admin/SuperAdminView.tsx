import React, {useEffect, useMemo, useState} from 'react';
import {
  Activity,
  AlertTriangle,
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
  Pencil,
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
  SparklineCard,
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
      <div className="min-h-screen bg-[#eceffd] text-[#1e2547] flex flex-col">
        <header className="px-4 lg:px-6 pt-3 pb-2">
          <div className="soft-card-sm mx-auto max-w-4xl flex items-center justify-between px-4 py-2.5">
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
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bootstrap-modal-title"
            className="soft-card w-full max-w-md p-6 sm:p-7 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="soft-icon-tile-solid flex h-11 w-11 shrink-0 items-center justify-center">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h1 id="bootstrap-modal-title" className="text-lg font-bold text-[#1e2547]">
                    {isInitialClaim
                      ? 'First-Run Super Admin Setup'
                      : 'Super Admin Verification'}
                  </h1>
                  <p className="text-xs text-[#6c7496]">
                    {isInitialClaim
                      ? 'Claim one-time server bootstrap credentials to unlock platform governance.'
                      : 'Verify server bootstrap credentials to open the Super Admin Console.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  window.location.hash = '';
                  setWorkspace('hub');
                }}
                aria-label="Return to Hub"
                className="soft-icon-tile p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {statusLoading ? (
              <div className="rounded-2xl bg-[#f4f6ff] p-4 text-xs font-medium text-[#6c7496]">
                Checking server bootstrap credential state...
              </div>
            ) : (
              <form onSubmit={handleBootstrapSubmit} className="space-y-4 text-xs">
                <div className="flex items-center justify-between rounded-2xl bg-[#f4f6ff] px-3.5 py-2.5">
                  <span className="font-semibold text-[#4b5378]">Verification Mode</span>
                  <span className="font-mono font-bold text-[#544ee8]">{modeLabel}</span>
                </div>

                {isInitialClaim && (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-amber-900 leading-relaxed">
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
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#544ee8]/30"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-semibold text-[#4b5378]">
                    {isInitialClaim ? 'Create Bootstrap Passcode' : 'Bootstrap Passcode'}
                  </label>
                  <div className="relative mt-1">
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
                      className="w-full rounded-xl bg-[#f4f6ff] pl-3.5 pr-10 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#544ee8]/30"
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

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      window.location.hash = '';
                      setWorkspace('hub');
                    }}
                    className="soft-btn-secondary rounded-full px-4 py-2.5 text-xs font-semibold"
                  >
                    Return to Hub
                  </button>
                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="soft-btn-primary flex-1 rounded-full px-5 py-2.5 text-xs font-bold disabled:opacity-50"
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
        </main>
      </div>
    );
  }

  const navItems: {id: AdminTab; label: string; icon: React.ComponentType<{className?: string}>}[] = [
    {id: 'overview', label: t('adminNav.overview'), icon: LayoutDashboard},
    {id: 'users', label: t('adminNav.users'), icon: Users},
    {id: 'shops', label: t('adminNav.shops'), icon: Store},
    {id: 'shopTypes', label: t('adminNav.shopTypes'), icon: Layers},
    {id: 'plans', label: t('adminNav.plans'), icon: CreditCard},
    {id: 'subscriptions', label: t('adminNav.subscriptions'), icon: Activity},
    {id: 'platformPayments', label: t('adminNav.platformPayments'), icon: ShieldCheck},
    {id: 'telegramSettings', label: t('adminNav.telegramSettings'), icon: Bot},
    {id: 'reports', label: t('adminNav.reports'), icon: BarChart3},
    {id: 'tickets', label: t('adminNav.tickets'), icon: LifeBuoy},
    {id: 'systemSettings', label: t('adminNav.systemSettings'), icon: Settings},
    {id: 'adminLogs', label: t('adminNav.adminLogs'), icon: FileText},
  ];

  const platformRevenue = platformPayments
    .filter((p) => p.status === 'Paid')
    .reduce((s, p) => s + p.amount, 0);
  const pendingPayments = platformPayments.filter((p) => p.status === 'Pending Verification');
  const activeShopsCount = shops.filter((s) => s.status === 'active').length;
  const activeRatio = shops.length ? Math.round((activeShopsCount / shops.length) * 100) : 100;

  const renderSeverityBadge = (severity: AdminLog['severity'] = 'info') => {
    if (severity === 'critical') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-700">
          <ShieldAlert className="h-3 w-3" /> Critical
        </span>
      );
    }
    if (severity === 'warning') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
          <AlertTriangle className="h-3 w-3" /> Warning
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#eef0ff] px-2 py-0.5 text-[10px] font-bold uppercase text-[#544ee8]">
        Info
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#eceffd] text-[#1e2547] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#eceffd]/90 backdrop-blur-md px-4 lg:px-6 pt-3 pb-2">
        <div className="soft-card-sm flex items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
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
            <span className="text-[#c7cdf0]">/</span>
            <span className="text-sm font-bold text-[#1e2547] truncate">
              SUPER MINI SHOP · Super Admin Console
            </span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Verified · {currentProfile?.firstName || 'Super Admin'}
              {adminSessionExpiresAt ? ` (until ${new Date(adminSessionExpiresAt).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})})` : ''}
            </span>
            <button
              type="button"
              onClick={() => void lockAdminConsole(true)}
              className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold"
            >
              <Lock className="h-3.5 w-3.5" /> Lock Session
            </button>
            <LanguageToggle />
          </div>
        </div>
      </header>

      <div className="flex flex-1 px-4 lg:px-6 gap-5 pt-2 pb-10">
        <aside className="soft-card w-56 shrink-0 p-3 space-y-1 hidden md:block h-fit sticky top-20">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                  active ? 'soft-btn-primary' : 'text-[#6c7496] hover:bg-[#eef0ff] hover:text-[#544ee8]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </aside>

        <main className="flex-1 max-w-6xl space-y-6 min-w-0">
          {/* Mobile Tab Strip */}
          <div className="flex md:hidden overflow-x-auto gap-1.5 pb-2">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${
                  activeTab === item.id ? 'soft-btn-primary' : 'soft-card-sm text-[#4b5378]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {activeTab === 'overview' && (
            <div className="space-y-6">
              <h1 className="text-2xl font-bold text-[#1e2547]">Platform Overview</h1>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-5">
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
                <div className="lg:col-span-4 grid grid-cols-2 gap-4">
                  <SparklineCard
                    title="Total Users"
                    value={String(profiles.length)}
                    subValue="Verified accounts"
                    points={[2, 3, 4, 4, 5, profiles.length]}
                    idSuffix="adm-users"
                  />
                  <SparklineCard
                    title="Pending Receipts"
                    value={String(pendingPayments.length)}
                    subValue="Awaiting review"
                    points={[1, 3, 2, 2, 1, pendingPayments.length]}
                    idSuffix="adm-pending"
                  />
                  <div className="soft-card-sm col-span-2 p-4 flex items-center justify-between">
                    <div>
                      <div className="text-[11px] font-semibold text-[#7880a0] uppercase">Active / Suspended Shops</div>
                      <div className="mt-1 text-xl font-bold tabular-nums text-[#1e2547]">
                        {activeShopsCount} / <span className="text-rose-600">{shops.filter((s) => s.status === 'suspended').length}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('shops')}
                      className="soft-btn-secondary rounded-full px-3.5 py-1.5 text-xs font-semibold"
                    >
                      Manage
                    </button>
                  </div>
                </div>
                <div className="lg:col-span-3">
                  <RadialRingGauge
                    title="Tenant Health"
                    subtitle="Active Shops"
                    centerPrimary={`${activeShopsCount}/${shops.length}`}
                    centerSecondary={`${activeRatio}% live`}
                    percent={activeRatio}
                  />
                </div>
              </div>

              <div className="soft-card p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-bold text-[#1e2547]">Recent Audited Activities</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('adminLogs')}
                    className="text-xs font-semibold text-[#544ee8] hover:underline"
                  >
                    View all ({adminLogs.length})
                  </button>
                </div>
                <div className="divide-y divide-[#eef0ff] text-xs">
                  {adminLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {renderSeverityBadge(log.severity)}
                        <span className="font-mono font-bold text-[#1e2547]">{log.action}</span>
                        <span className="text-[#4b5378]">{log.details}</span>
                      </div>
                      <span className="text-[#8d95b5]">{formatDate(log.createdAt)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'users' && (
            <div className="soft-card overflow-hidden">
              <div className="border-b border-[#eef0ff] px-5 py-3.5 text-sm font-bold text-[#1e2547]">
                Verified Accounts (Super Admin & Shop Owners Only)
              </div>
              {profiles.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#7880a0]">
                  No shop owner accounts created yet.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f7f8ff] text-[#7880a0] border-b border-[#eef0ff]">
                    <tr>
                      <th className="p-3.5">Telegram ID</th>
                      <th className="p-3.5">Username</th>
                      <th className="p-3.5">Name</th>
                      <th className="p-3.5">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef0ff]">
                    {profiles.map((p) => (
                      <tr key={p.id} className="hover:bg-[#f7f8ff]/80">
                        <td className="p-3.5 font-mono text-[#7880a0]">{p.telegramUserId}</td>
                        <td className="p-3.5 text-[#544ee8] font-semibold">@{p.username}</td>
                        <td className="p-3.5 font-bold text-[#1e2547]">{p.firstName} {p.lastName}</td>
                        <td className="p-3.5 uppercase font-bold text-[#4b5378]">{p.role}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'shops' && (
            <div className="soft-card overflow-hidden">
              <div className="border-b border-[#eef0ff] px-5 py-3.5 text-sm font-bold text-[#1e2547]">All Tenant Shops</div>
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f7f8ff] text-[#7880a0] border-b border-[#eef0ff]">
                  <tr>
                    <th className="p-3.5">Shop</th>
                    <th className="p-3.5">Slug</th>
                    <th className="p-3.5">Type</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef0ff]">
                  {shops.map((s) => (
                    <tr key={s.id} className="hover:bg-[#f7f8ff]/80">
                      <td className="p-3.5 font-bold text-[#1e2547]">{pick(s.name)}</td>
                      <td className="p-3.5 font-mono text-[#544ee8]">/shop/{s.slug}</td>
                      <td className="p-3.5 text-[#7880a0]">{s.shopTypeSlug}</td>
                      <td className="p-3.5">
                        <StatusLabel
                          tone={s.status === 'active' ? 'emerald' : 'red'}
                          label={s.status}
                        />
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditShop(s)}
                            className="soft-btn-primary inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 font-semibold"
                          >
                            <Pencil className="h-3 w-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void toggleShopStatusAdmin(s.id, s.status === 'active' ? 'suspended' : 'active')
                            }
                            className="soft-btn-secondary rounded-full px-3.5 py-1.5 font-semibold"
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

          {activeTab === 'shopTypes' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {shopTypes.map((st) => (
                <div key={st.id} className="soft-card p-5 space-y-2">
                  <div className="text-sm font-bold text-[#1e2547]">{pick(st.name)}</div>
                  <div className="text-xs text-[#7880a0]">{pick(st.description)}</div>
                  <div className="pt-2 border-t border-[#eef0ff] text-[11px] font-mono text-[#544ee8]">
                    Attributes: {st.attributeSchema.map((f) => f.key).join(', ')}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'plans' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {plans.map((pl, idx) => (
                <div key={pl.id} className="soft-card p-5 space-y-3">
                  <div className="text-sm font-bold text-[#1e2547]">{pick(pl.name)}</div>
                  <div>
                    <label className="block text-xs font-semibold text-[#7880a0]">Monthly Price (USD)</label>
                    <input
                      type="number"
                      value={pl.priceMonthly}
                      onChange={(e) => {
                        const next = [...plans];
                        next[idx] = {...pl, priceMonthly: Number(e.target.value)};
                        setPlans(next);
                      }}
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm tabular-nums text-[#1e2547] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#7880a0]">Product Limit</label>
                    <input
                      type="number"
                      value={pl.productLimit}
                      onChange={(e) => {
                        const next = [...plans];
                        next[idx] = {...pl, productLimit: Number(e.target.value)};
                        setPlans(next);
                      }}
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm tabular-nums text-[#1e2547] focus:outline-none"
                    />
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
                    className="soft-btn-primary w-full rounded-full py-2.5 text-xs font-semibold disabled:opacity-50"
                  >
                    {savingAction === pl.id ? 'Saving...' : 'Save Plan Config'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'subscriptions' && (
            <div className="soft-card overflow-hidden">
              <div className="border-b border-[#eef0ff] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#1e2547]">Shop Subscriptions & Auto-Close Status</div>
                  <div className="text-[11px] text-[#7880a0]">
                    Expired trials/subscriptions automatically close the shop storefront until renewed.
                  </div>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#f7f8ff] text-[#7880a0] border-b border-[#eef0ff]">
                    <tr>
                      <th className="p-3.5">Shop</th>
                      <th className="p-3.5">Shop Status</th>
                      <th className="p-3.5">Plan</th>
                      <th className="p-3.5">Sub Status</th>
                      <th className="p-3.5">Ends / Days Left</th>
                      <th className="p-3.5 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef0ff]">
                    {subscriptions.map((sub) => {
                      const s = shops.find((x) => x.id === sub.shopId);
                      const p = plans.find((x) => x.id === sub.planId);
                      const endsMs = Date.parse(sub.endsAt);
                      const daysLeft = Number.isFinite(endsMs)
                        ? Math.max(0, Math.ceil((endsMs - Date.now()) / 86_400_000))
                        : 0;
                      const isExpired = sub.status === 'expired' || daysLeft <= 0;
                      return (
                        <tr key={sub.id} className="hover:bg-[#f7f8ff]/80">
                          <td className="p-3.5 font-bold text-[#1e2547]">{s ? pick(s.name) : sub.shopId}</td>
                          <td className="p-3.5">
                            <StatusLabel
                              tone={s?.status === 'active' ? 'emerald' : 'red'}
                              label={
                                s?.disabledReason === 'subscription_expired'
                                  ? 'Auto-Closed'
                                  : s?.status || 'unknown'
                              }
                            />
                          </td>
                          <td className="p-3.5 text-[#4b5378]">
                            {p ? pick(p.name) : sub.planId}
                            {sub.isTrial ? ' (Trial)' : ''}
                          </td>
                          <td className="p-3.5">
                            <StatusLabel
                              tone={sub.status === 'active' ? 'emerald' : sub.status === 'expired' ? 'red' : 'amber'}
                              label={sub.status}
                            />
                          </td>
                          <td className="p-3.5 text-[#7880a0] tabular-nums">
                            {formatDate(sub.endsAt)} ·{' '}
                            <strong className={isExpired ? 'text-rose-600' : 'text-[#544ee8]'}>
                              {daysLeft}d left
                            </strong>
                          </td>
                          <td className="p-3.5 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={savingAction === `act-${sub.shopId}`}
                                onClick={async () => {
                                  setSavingAction(`act-${sub.shopId}`);
                                  await manageSubscriptionAdmin(sub.shopId, 'activate_30d');
                                  setSavingAction(null);
                                }}
                                className="soft-btn-primary rounded-full px-3 py-1 font-semibold disabled:opacity-50"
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
                                className="rounded-full bg-rose-50 px-3 py-1 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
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
            </div>
          )}

          {activeTab === 'platformPayments' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#1e2547]">Platform Subscription Payment Receipts</h2>
                <p className="text-xs text-[#7880a0]">
                  Approving a receipt automatically extends the shop by +30 days, reopens auto-closed shops, and notifies the owner via Telegram Bot.
                </p>
              </div>
              {platformPayments.length === 0 ? (
                <div className="soft-card p-6 text-center text-xs text-[#7880a0]">
                  No platform subscription payments submitted yet.
                </div>
              ) : (
                platformPayments.map((pp) => {
                  const safeReceipt = sanitizeSafeImageSrc(pp.receiptPreview);
                  return (
                    <div key={pp.id} className="soft-card flex flex-wrap items-center justify-between gap-4 p-4 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        {safeReceipt && (
                          <button
                            type="button"
                            onClick={() => setPreviewReceiptUrl(safeReceipt)}
                            className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#f4f6ff] ring-1 ring-[#dfe3fb] hover:ring-[#544ee8]"
                            title="Click to inspect uploaded receipt"
                          >
                            <img src={safeReceipt} alt={`Receipt ${pp.shopName}`} className="h-full w-full object-cover" />
                          </button>
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#1e2547] truncate">{pp.shopName}</div>
                          <div className="text-[#7880a0]">
                            {pp.planName} · Submitted {formatDate(pp.submittedAt)}
                            {pp.telegramNotified ? ' · Bot Alert Sent' : ''}
                          </div>
                          {pp.note && <div className="mt-0.5 text-[#4b5378]">Note: {pp.note}</div>}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-bold tabular-nums text-sm text-[#1e2547]">${pp.amount.toFixed(2)}</span>
                        <StatusLabel
                          tone={pp.status === 'Paid' ? 'emerald' : pp.status === 'Rejected' ? 'red' : 'amber'}
                          label={pp.status}
                        />
                        {pp.status === 'Pending Verification' && (
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void reviewPlatformPayment(pp.id, 'Paid')}
                              className="soft-btn-primary inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 font-semibold"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Approve (+30d & Open)
                            </button>
                            <button
                              type="button"
                              onClick={() => void reviewPlatformPayment(pp.id, 'Rejected')}
                              className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <XCircle className="h-3.5 w-3.5" /> Reject
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'telegramSettings' && (
            <div className="soft-card max-w-xl p-6 space-y-4 text-sm">
              <h2 className="font-bold text-[#1e2547]">Telegram Bot & Super Admin Alert Settings</h2>
              <div>
                <label className="block text-xs font-semibold text-[#4b5378]">Public Bot Username</label>
                <input
                  value={botUsername}
                  onChange={(e) => setBotUsername(e.target.value)}
                  placeholder="@SuperMiniShopBot"
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-[#1e2547] focus:outline-none"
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
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 font-mono text-[#1e2547] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[#7880a0]">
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
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-[#1e2547] focus:outline-none"
                />
              </div>
              <p className="text-xs text-[#7880a0]">
                <code className="font-mono">TELEGRAM_BOT_TOKEN</code> and <code className="font-mono">TELEGRAM_WEBHOOK_SECRET</code> remain strictly server-side environment secrets and are never exposed to the browser.
              </p>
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
                className="soft-btn-primary rounded-full px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
              >
                {savingAction === 'telegram' ? 'Saving...' : 'Save Telegram Config'}
              </button>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="soft-card p-6 space-y-4 text-sm">
              <h2 className="font-bold text-[#1e2547]">System Reports</h2>
              <p className="text-xs text-[#7880a0]">
                Platform subscription revenue (${platformRevenue.toFixed(2)}) is strictly isolated from tenant customer order volume.
              </p>
              <div className="grid grid-cols-3 gap-4 pt-2">
                <div className="rounded-2xl bg-[#f4f6ff] p-4">
                  <div className="text-xs text-[#7880a0]">Registered Merchants</div>
                  <div className="mt-1 text-xl font-bold tabular-nums text-[#1e2547]">{shops.length}</div>
                </div>
                <div className="rounded-2xl bg-[#f4f6ff] p-4">
                  <div className="text-xs text-[#7880a0]">Paid Subscriptions</div>
                  <div className="mt-1 text-xl font-bold tabular-nums text-[#544ee8]">
                    {platformPayments.filter((p) => p.status === 'Paid').length}
                  </div>
                </div>
                <div className="rounded-2xl bg-[#f4f6ff] p-4">
                  <div className="text-xs text-[#7880a0]">Audited Admin Events</div>
                  <div className="mt-1 text-xl font-bold tabular-nums text-[#1e2547]">{adminLogs.length}</div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'tickets' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#1e2547]">Support Tickets</h2>
              {tickets.map((tkt) => (
                <div key={tkt.id} className="soft-card p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="font-bold text-[#1e2547]">{tkt.subject} ({tkt.shopName})</span>
                    <span className="font-bold text-[#544ee8] uppercase">{tkt.status}</span>
                  </div>
                  <p className="text-[#7880a0]">{tkt.message}</p>
                  {tkt.status !== 'resolved' ? (
                    <div className="flex gap-2 pt-2">
                      <input
                        value={ticketReply[tkt.id] || ''}
                        onChange={(e) => setTicketReply({...ticketReply, [tkt.id]: e.target.value})}
                        placeholder="Write support response..."
                        className="flex-1 rounded-xl bg-[#f4f6ff] px-3 py-2 text-[#1e2547] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void resolveTicketAdmin(tkt.id, ticketReply[tkt.id] || 'Resolved by support.')}
                        className="soft-btn-primary rounded-full px-4 py-1.5 font-semibold"
                      >
                        Resolve
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#f4f6ff] p-2.5 text-[#4b5378]">Reply: {tkt.reply}</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {activeTab === 'systemSettings' && (
            <div className="soft-card max-w-2xl p-6 space-y-5 text-sm">
              <div>
                <h2 className="font-bold text-[#1e2547]">Global Platform & Subscription QR Settings</h2>
                <p className="text-xs text-[#7880a0]">
                  Configure the 14-day free trial length and your Super Admin KHQR / Bank QR shown to shop owners on the Subscription page.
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
                    className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 tabular-nums text-[#1e2547] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4b5378]">Default Rate (KHR / USD)</label>
                  <input
                    type="number"
                    value={defaultRate}
                    onChange={(e) => setDefaultRate(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 tabular-nums text-[#1e2547] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4b5378]">Tracking Rate Limit (/min)</label>
                  <input
                    type="number"
                    value={rateLimitPerMin}
                    onChange={(e) => setRateLimitPerMin(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 tabular-nums text-[#1e2547] focus:outline-none"
                  />
                </div>
              </div>

              <div className="border-t border-[#eef0ff] pt-4 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#544ee8]">
                  Super Admin Subscription Payment QR (Shown to Shop Owners)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Bank / KHQR Name</label>
                    <input
                      value={platformQrBankName}
                      onChange={(e) => setPlatformQrBankName(e.target.value)}
                      placeholder="ABA / Bakong KHQR"
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-xs text-[#1e2547] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Account Holder Name</label>
                    <input
                      value={platformQrAccountName}
                      onChange={(e) => setPlatformQrAccountName(e.target.value)}
                      placeholder="SUPER MINI SHOP"
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-xs text-[#1e2547] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Account Number</label>
                    <input
                      value={platformQrAccountNumber}
                      onChange={(e) => setPlatformQrAccountNumber(e.target.value)}
                      placeholder="000 123 456"
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 font-mono text-xs text-[#1e2547] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-[#f4f6ff] p-4">
                  {sanitizeSafeImageSrc(platformQrImageUrl) ? (
                    <img
                      src={sanitizeSafeImageSrc(platformQrImageUrl) || ''}
                      alt="Platform Payment QR Preview"
                      className="h-28 w-28 rounded-xl bg-white object-contain p-1.5 ring-1 ring-[#dfe3fb]"
                    />
                  ) : (
                    <div className="flex h-28 w-28 items-center justify-center rounded-xl bg-white text-[11px] text-[#7880a0]">
                      No QR uploaded
                    </div>
                  )}
                  <div className="flex-1 min-w-[200px] space-y-2 text-xs">
                    <div className="font-bold text-[#1e2547]">Upload Real Super Admin KHQR / Bank QR Image</div>
                    <p className="text-[#7880a0]">
                      Upload your ABA / ACLEDA / Bakong KHQR image (PNG, JPG, or WebP · max 2MB). Shop owners will scan this QR and upload their receipt directly below it.
                    </p>
                    <label className="soft-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 font-semibold">
                      <Upload className="h-3.5 w-3.5 text-[#544ee8]" />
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
                className="soft-btn-primary rounded-full px-5 py-2.5 text-xs font-semibold disabled:opacity-50"
              >
                {savingAction === 'settings' ? 'Saving...' : 'Save Platform & QR Settings'}
              </button>
            </div>
          )}

          {activeTab === 'adminLogs' && (
            <div className="soft-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef0ff] px-5 py-3.5">
                <div>
                  <div className="text-sm font-bold text-[#1e2547]">Immutable Admin Audit Logs</div>
                  <div className="text-[11px] text-[#7880a0]">
                    Server-verified append-only log of Super Admin authentication and platform changes
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportAuditLogs}
                  className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                >
                  <Download className="h-3.5 w-3.5" /> Export Audit JSON
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eef0ff] bg-[#f7f8ff] px-5 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'info', 'warning', 'critical'] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setAuditSeverityFilter(sev)}
                      className={`rounded-full px-3 py-1 font-semibold capitalize transition-all ${
                        auditSeverityFilter === sev
                          ? 'soft-btn-primary'
                          : 'bg-white text-[#6c7496] hover:text-[#544ee8]'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
                <div className="relative min-w-[220px] flex-1 max-w-xs">
                  <Search className="h-3.5 w-3.5 text-[#7880a0] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter action, actor, or target..."
                    className="w-full rounded-full bg-white pl-8 pr-3 py-1.5 text-xs text-[#1e2547] focus:outline-none"
                  />
                </div>
              </div>

              <div className="divide-y divide-[#eef0ff] text-xs">
                {filteredAuditLogs.length === 0 ? (
                  <div className="p-6 text-center text-[#7880a0]">
                    No audit log entries match the selected severity or search query.
                  </div>
                ) : (
                  filteredAuditLogs.map((log) => (
                    <div key={log.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {renderSeverityBadge(log.severity)}
                          <span className="rounded-full bg-[#f4f6ff] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#6c7496]">
                            {log.source || 'client'}
                          </span>
                          <span className="font-mono font-bold text-[#1e2547]">{log.action}</span>
                        </div>
                        <div className="text-[#4b5378]">{log.details}</div>
                        <div className="text-[#8d95b5]">
                          Actor: {log.actorName} · Target: {log.targetType}/{log.targetId}
                        </div>
                      </div>
                      <span className="text-[#8d95b5] whitespace-nowrap">{formatDate(log.createdAt)}</span>
                    </div>
                  ))
                )}
              </div>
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
            className="soft-card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#eef0ff] pb-3">
              <h3 className="text-base font-bold text-[#1e2547]">
                Edit Shop · {pick(editingShop.name)}
              </h3>
              <button type="button" onClick={() => setEditingShop(null)} className="soft-icon-tile p-1.5">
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
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Shop Name (English)</label>
                <input
                  value={editForm.nameEn}
                  onChange={(e) => setEditForm({...editForm, nameEn: e.target.value})}
                  required
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none"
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
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 font-mono text-[#1e2547] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Shop Type</label>
                <select
                  value={editForm.shopTypeSlug}
                  onChange={(e) => setEditForm({...editForm, shopTypeSlug: e.target.value as ShopTypeSlug})}
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-[#1e2547] focus:outline-none"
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
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-[#1e2547] focus:outline-none"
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
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-[#1e2547] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Description (English)</label>
                <textarea
                  rows={2}
                  value={editForm.descEn}
                  onChange={(e) => setEditForm({...editForm, descEn: e.target.value})}
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-[#1e2547] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[#4b5378]">Phone</label>
                <input
                  value={editForm.phone}
                  onChange={(e) => setEditForm({...editForm, phone: e.target.value})}
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-[#1e2547] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Telegram</label>
                <input
                  value={editForm.telegramHandle}
                  onChange={(e) => setEditForm({...editForm, telegramHandle: e.target.value})}
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-[#1e2547] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Exchange Rate (KHR)</label>
                <input
                  type="number"
                  value={editForm.exchangeRate}
                  onChange={(e) => setEditForm({...editForm, exchangeRate: Number(e.target.value) || 4100})}
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 tabular-nums text-[#1e2547] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#4b5378]">Admin Order Link</label>
                <input
                  value={editForm.adminOrderLink}
                  onChange={(e) => setEditForm({...editForm, adminOrderLink: e.target.value})}
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 font-mono text-[#1e2547] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Address</label>
                <input
                  value={editForm.address}
                  onChange={(e) => setEditForm({...editForm, address: e.target.value})}
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-[#1e2547] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingShop(null)}
                className="soft-btn-secondary rounded-full px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAction === 'editShop'}
                className="soft-btn-primary rounded-full px-5 py-2 font-bold disabled:opacity-50"
              >
                {savingAction === 'editShop' ? 'Saving...' : 'Save Shop Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {previewReceiptUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/55 backdrop-blur-xs p-4">
          <div className="soft-card w-full max-w-md p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#1e2547]">Subscription Payment Receipt</span>
              <button type="button" onClick={() => setPreviewReceiptUrl(null)} className="soft-icon-tile p-1.5">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-2xl bg-[#f4f6ff] p-3 flex justify-center">
              <img src={previewReceiptUrl} alt="Subscription payment receipt" className="max-h-96 rounded-xl object-contain bg-white" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
