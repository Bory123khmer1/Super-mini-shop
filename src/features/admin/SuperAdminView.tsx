import React, {useEffect, useMemo, useState} from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Bot,
  CheckCircle2,
  CreditCard,
  Database,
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
  RefreshCw,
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
import {LanguageToggle, StatusLabel} from '../../components/common/UIPrimitives';
import {useTranslation} from '../../i18n';
import {readValidatedImageFile, sanitizeSafeImageSrc} from '../../lib/sanitize';
import {useApp} from '../../stores/AppContext';
import type {AdminLog, Currency, PlatformPayment, Shop, ShopTypeSlug} from '../../types';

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

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerCsvDownload(filename: string, headers: string[], rows: Array<Array<string | number | undefined | null>>): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const SuperAdminView: React.FC = () => {
  const {locale, t, pick, formatDate} = useTranslation();
  const bi = (km: string, en: string) => (locale === 'km' ? km : en);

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
    storageStatus,
    refreshStorageStatus,
    syncAllDataToSupabase,
    telegramAdminStatus,
    refreshTelegramAdminStatus,
    registerTelegramWebhookAdmin,
    sendTelegramTestAdmin,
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
  const [inspectingPayment, setInspectingPayment] = useState<PlatformPayment | null>(null);
  const [reviewNote, setReviewNote] = useState('');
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
  const [auditShowLimit, setAuditShowLimit] = useState(50);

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

  useEffect(() => {
    if (adminVerified && activeTab === 'telegramSettings') {
      void refreshTelegramAdminStatus();
    }
  }, [adminVerified, activeTab, refreshTelegramAdminStatus]);

  // Escape key closes active modal or mobile drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (inspectingPayment) {
        setInspectingPayment(null);
        setReviewNote('');
      } else if (editingShop) {
        setEditingShop(null);
      } else if (mobileNavOpen) {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectingPayment, editingShop, mobileNavOpen]);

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

  // Real chart points derived from actual platformPayments records
  const revenueChartSeries = useMemo(() => {
    const paid = [...platformPayments]
      .filter((p) => p.status === 'Paid')
      .sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt));

    if (paid.length === 0) {
      return [
        {label: 'T-3', value: 0},
        {label: 'T-2', value: 0},
        {label: 'T-1', value: 0},
        {label: bi('បច្ចុប្បន្ន', 'Now'), value: 0},
      ];
    }

    const byDay = new Map<string, number>();
    for (const item of paid) {
      const d = new Date(item.submittedAt);
      const label = Number.isNaN(d.getTime())
        ? item.submittedAt.slice(0, 10)
        : d.toLocaleDateString(locale === 'km' ? 'km-KH' : 'en-US', {month: 'short', day: 'numeric'});
      byDay.set(label, (byDay.get(label) || 0) + item.amount);
    }

    let running = 0;
    const entries = Array.from(byDay.entries()).map(([label, amount]) => {
      running += amount;
      return {label, value: Math.round(running * 100) / 100};
    });

    if (entries.length === 1) {
      return [{label: bi('ចាប់ផ្តើម', 'Start'), value: 0}, entries[0]];
    }
    return entries.slice(-8);
  }, [platformPayments, locale]);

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

  const openPaymentModal = (pp: PlatformPayment) => {
    setInspectingPayment(pp);
    setReviewNote(pp.note || '');
  };

  const handleReviewPaymentAction = async (
    paymentId: string,
    decision: 'Paid' | 'Rejected',
    note = '',
  ) => {
    setSavingAction(`pay-${paymentId}`);
    await reviewPlatformPayment(paymentId, decision, note.trim());
    setSavingAction(null);
    if (inspectingPayment?.id === paymentId) {
      setInspectingPayment(null);
      setReviewNote('');
    }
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
    pushToast('success', bi('បាននាំចេញកំណត់ហេតុ Admin ជា JSON រួចរាល់។', 'Audit logs exported as JSON.'));
  };

  const handleExportShopsCsv = () => {
    triggerCsvDownload(
      `shops-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Name (EN)', 'Name (KM)', 'Slug', 'Type', 'Currency', 'Exchange Rate', 'Status', 'Phone', 'Telegram'],
      filteredShops.map((s) => [
        s.id,
        s.name.en,
        s.name.km,
        s.slug,
        s.shopTypeSlug,
        s.currency,
        s.exchangeRate,
        s.disabledReason === 'subscription_expired' ? 'expired' : s.status,
        s.phone,
        s.telegramHandle,
      ]),
    );
    pushToast('success', bi('បានទាញយកបញ្ជីហាងជា CSV។', 'Shops list exported as CSV.'));
  };

  const handleExportPaymentsCsv = () => {
    triggerCsvDownload(
      `platform-payments-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Shop', 'Plan', 'Amount (USD)', 'Status', 'Submitted At', 'Reviewed By', 'Note'],
      filteredPayments.map((pp) => [
        pp.id,
        pp.shopName,
        pp.planName,
        pp.amount.toFixed(2),
        pp.status,
        pp.submittedAt,
        pp.reviewedBy || '',
        pp.note || '',
      ]),
    );
    pushToast('success', bi('បានទាញយកប្រវត្តិទូទាត់ជា CSV។', 'Platform payments exported as CSV.'));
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
              className="text-sm font-semibold text-[#6c7496] hover:text-[#544ee8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                  {bi('ផ្ទាំងគ្រប់គ្រងប្រព័ន្ធកណ្តាល', 'Platform Governance Console')}
                </h2>
                <p className="text-sm text-indigo-100/80 leading-relaxed">
                  {bi(
                    'ផ្ទៀងផ្ទាត់លេខសម្ងាត់ម៉ាស៊ីនមេដើម្បីគ្រប់គ្រងហាង អនុម័តការបង់ប្រាក់ KHQR ការកំណត់ Telegram និងកំណត់ហេតុសវនកម្ម។',
                    'Verify server bootstrap credentials to manage tenant storefronts, subscription approvals, KHQR billing settings, and audit records.',
                  )}
                </p>
              </div>
              <div className="border-t border-white/10 pt-5 space-y-2.5 text-xs text-indigo-100/80">
                <div className="flex items-center justify-between">
                  <span>{bi('ហាងបានចុះឈ្មោះ', 'Registered Shops')}</span>
                  <span className="font-mono font-semibold tabular-nums text-white">{shops.length}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>{bi('របៀបផ្ទៀងផ្ទាត់', 'Verification Mode')}</span>
                  <span className="font-semibold text-white">{adminBootstrapStatus?.mode || 'bootstrap'}</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 p-8 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h1 id="bootstrap-modal-title" className="text-xl font-bold text-[#1e2547]">
                    {isInitialClaim
                      ? bi('ដំឡើងគណនី Super Admin ដំបូង', 'First-Run Super Admin Setup')
                      : bi('ផ្ទៀងផ្ទាត់ Super Admin', 'Super Admin Verification')}
                  </h1>
                  <p className="mt-1 text-xs text-[#6c7496]">
                    {isInitialClaim
                      ? bi(
                          'កំណត់លេខសម្ងាត់bootstrap តែម្តងដើម្បីដោះសោផ្ទាំងគ្រប់គ្រងប្រព័ន្ធ។',
                          'Claim one-time server bootstrap credentials to unlock platform governance.',
                        )
                      : bi(
                          'បញ្ចូលលេខសម្ងាត់ bootstrap ដើម្បីចូលផ្ទាំង Super Admin សម្រាប់កុំព្យូទ័រ។',
                          'Enter your server bootstrap passcode to unlock the desktop admin console.',
                        )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    window.location.hash = '';
                    setWorkspace('hub');
                  }}
                  aria-label="Return to Hub"
                  className="rounded-lg border border-[#e3e7f8] p-2 text-[#6c7496] hover:bg-[#f4f6fc] hover:text-[#1e2547] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {statusLoading ? (
                <div className="rounded-xl border border-[#e3e7f8] bg-[#f8f9fd] p-4 text-xs font-medium text-[#6c7496]">
                  {bi('កំពុងពិនិត្យស្ថានភាពម៉ាស៊ីនមេ...', 'Checking server bootstrap credential state...')}
                </div>
              ) : (
                <form onSubmit={handleBootstrapSubmit} className="space-y-4 text-xs">
                  <div className="flex items-center justify-between rounded-xl border border-[#e3e7f8] bg-[#f8f9fd] px-4 py-2.5">
                    <span className="font-semibold text-[#4b5378]">{bi('របៀបផ្ទៀងផ្ទាត់', 'Verification Mode')}</span>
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
                      {isInitialClaim
                        ? bi('បង្កើតលេខសម្ងាត់ Bootstrap', 'Create Bootstrap Passcode')
                        : bi('លេខសម្ងាត់ Bootstrap', 'Bootstrap Passcode')}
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
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7880a0] hover:text-[#544ee8] cursor-pointer"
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
                      className="rounded-lg border border-[#dce1f5] bg-white px-4 py-2.5 text-xs font-semibold text-[#4b5378] hover:bg-[#f4f6fc] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {bi('ត្រឡប់ទៅមជ្ឈមណ្ឌល', 'Return to Hub')}
                    </button>
                    <button
                      type="submit"
                      disabled={authSubmitting}
                      className="soft-btn-primary flex-1 rounded-lg px-5 py-2.5 text-xs font-bold disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      {authSubmitting
                        ? bi('កំពុងផ្ទៀងផ្ទាត់...', 'Verifying...')
                        : isInitialClaim
                          ? bi('បញ្ជាក់ និងបើកផ្ទាំងគ្រប់គ្រង', 'Claim & Unlock Console')
                          : bi('ផ្ទៀងផ្ទាត់ និងបើកផ្ទាំងគ្រប់គ្រង', 'Verify & Unlock Console')}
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

  const paidPayments = platformPayments.filter((p) => p.status === 'Paid');
  const rejectedPayments = platformPayments.filter((p) => p.status === 'Rejected');
  const platformRevenue = paidPayments.reduce((s, p) => s + p.amount, 0);
  const pendingPayments = platformPayments.filter((p) => p.status === 'Pending Verification');
  const pendingRevenue = pendingPayments.reduce((s, p) => s + p.amount, 0);
  const openTickets = tickets.filter((tkt) => tkt.status !== 'resolved');
  const activeShopsCount = shops.filter((s) => s.status === 'active').length;
  const expiredClosedShopsCount = shops.filter((s) => s.disabledReason === 'subscription_expired').length;
  const suspendedShopsCount = shops.filter((s) => s.status === 'suspended').length;
  const activeRatio = shops.length ? Math.round((activeShopsCount / shops.length) * 100) : 100;

  // Chart SVG calculations (zero nested soft-card, clean inline SVG)
  const chartW = 540;
  const chartH = 190;
  const chartMax = Math.max(...revenueChartSeries.map((p) => p.value), 10);
  const chartCoords = revenueChartSeries.map((p, idx) => ({
    x: 28 + (idx / Math.max(revenueChartSeries.length - 1, 1)) * (chartW - 56),
    y: 22 + (1 - p.value / chartMax) * (chartH - 52),
    ...p,
  }));
  const chartLinePath = chartCoords.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[i - 1];
    const cx = (prev.x + pt.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
  }, '');
  const chartAreaPath =
    chartCoords.length > 0
      ? `${chartLinePath} L ${chartCoords[chartCoords.length - 1].x} ${chartH - 22} L ${chartCoords[0].x} ${chartH - 22} Z`
      : '';

  // Ring gauge calculations (single-elevation inline SVG)
  const ringR = 44;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC - (activeRatio / 100) * ringC;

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
      groupLabel: bi('វេទិកា', 'Platform'),
      items: [
        {id: 'overview', label: t('adminNav.overview'), icon: LayoutDashboard},
        {id: 'reports', label: t('adminNav.reports'), icon: BarChart3},
      ],
    },
    {
      groupLabel: bi('ហាង និងគណនី', 'Tenants & Catalog'),
      items: [
        {id: 'shops', label: t('adminNav.shops'), icon: Store, count: shops.length},
        {id: 'users', label: t('adminNav.users'), icon: Users, count: profiles.length},
        {id: 'shopTypes', label: t('adminNav.shopTypes'), icon: Layers, count: shopTypes.length},
      ],
    },
    {
      groupLabel: bi('ការទូទាត់ និងកញ្ចប់សេវា', 'Billing & Subscriptions'),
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
      groupLabel: bi('ការកំណត់ និងសវនកម្ម', 'Configuration & Audit'),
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
            className="text-left text-sm font-extrabold tracking-tight text-[#1e2547] hover:text-[#544ee8] transition-colors whitespace-nowrap cursor-pointer"
          >
            SUPER MINI SHOP
          </button>
          <span className="text-[11px] font-medium text-[#7880a0] whitespace-nowrap">
            {bi('ផ្ទាំងគ្រប់គ្រង Super Admin', 'Super Admin Console')}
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
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#544ee8]/30 ${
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
              {bi('បានផ្ទៀងផ្ទាត់', 'Verified session')}
              {adminSessionExpiresAt
                ? ` · ${bi('ដល់ម៉ោង', 'until')} ${new Date(adminSessionExpiresAt).toLocaleTimeString([], {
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
            className="w-full rounded-lg border border-[#dce1f5] bg-white px-3 py-2 text-xs font-semibold text-[#4b5378] hover:bg-[#eef0ff] hover:text-[#544ee8] transition-colors text-left cursor-pointer"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce1f5] bg-white px-4 py-2 text-xs font-semibold text-[#1e2547] hover:bg-[#f4f6fc] hover:text-[#544ee8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" /> {bi('ចាក់សោសម័យ', 'Lock Session')}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 lg:px-8 py-6 w-full max-w-[1440px] mx-auto space-y-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* 4-Column Desktop KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-medium text-[#7880a0]">
                      {bi('ចំណូលវេទិកាសរុប', 'Platform Revenue')}
                    </div>
                    <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">
                      ${platformRevenue.toFixed(2)}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2 text-xs text-[#7880a0] tabular-nums">
                    <span>{paidPayments.length} {bi('វិក្កយបត្របានទូទាត់', 'paid invoices')}</span>
                    <span aria-hidden="true">·</span>
                    <span>USD</span>
                  </div>
                </div>

                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-medium text-[#7880a0]">
                      {bi('ហាងសរុប / កំពុងដំណើរការ', 'Tenant Storefronts')}
                    </div>
                    <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">
                      {activeShopsCount} <span className="text-base font-medium text-[#7880a0]">/ {shops.length}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-[#7880a0] tabular-nums">
                      {suspendedShopsCount + expiredClosedShopsCount} {bi('បានផ្អាក ឬបិទ', 'inactive')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('shops')}
                      className="font-semibold text-[#544ee8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {bi('គ្រប់គ្រងហាង →', 'Manage Shops →')}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-medium text-[#7880a0]">
                      {bi('វិក្កយបត្ររង់ចាំត្រួតពិនិត្យ', 'Pending Payment Receipts')}
                    </div>
                    <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">
                      {pendingPayments.length}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className={`tabular-nums ${pendingPayments.length > 0 ? 'font-semibold text-amber-700' : 'text-[#7880a0]'}`}>
                      {pendingPayments.length > 0
                        ? `$${pendingRevenue.toFixed(2)} ${bi('រង់ចាំអនុម័ត', 'pending')}`
                        : bi('គ្មានវិក្កយបត្ររង់ចាំ', 'Queue clear')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('platformPayments')}
                      className="font-semibold text-[#544ee8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {bi('ត្រួតពិនិត្យ →', 'Review →')}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-medium text-[#7880a0]">
                      {bi('គណនីបានចុះឈ្មោះ និងជំនួយ', 'Registered Accounts & Support')}
                    </div>
                    <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">
                      {profiles.length}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-[#7880a0] tabular-nums">
                      {openTickets.length} {bi('សំណើកំពុងបើក', 'open tickets')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('tickets')}
                      className="font-semibold text-[#544ee8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {bi('សំណើជំនួយ →', 'Tickets →')}
                    </button>
                  </div>
                </div>
              </div>

              {/* Main 12-Column Analytics & Action Queue (Single-Elevation, Zero Nested Cards) */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
                <div className="xl:col-span-8 rounded-xl border border-[#e3e7f8] bg-white p-6 flex flex-col justify-between">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="text-sm font-bold text-[#1e2547]">
                        {bi('ចំណូលប្រចាំវេទិកាសរុប', 'Cumulative Subscription Revenue')}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#7880a0]">
                        {bi(
                          'គណនាដោយផ្ទាល់ពីវិក្កយបត្រគម្រោងសេវាដែលបានអនុម័ត (បំបែកដាច់ពីការលក់របស់ហាង)',
                          'Computed from approved subscription invoices (strictly isolated from tenant storefront sales)',
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right tabular-nums">
                        <div className="text-lg font-bold text-[#1e2547]">${platformRevenue.toFixed(2)}</div>
                        <div className="text-[11px] text-[#7880a0]">
                          {paidPayments.length} Paid · {rejectedPayments.length} Rejected
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('reports')}
                        className="rounded-lg border border-[#dce1f5] px-3 py-1.5 text-xs font-semibold text-[#544ee8] hover:bg-[#eef0ff] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {bi('របាយការណ៍ →', 'Full Report →')}
                      </button>
                    </div>
                  </div>

                  <div className="mt-5">
                    <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-48">
                      <defs>
                        <linearGradient id="admin-rev-grad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#544ee8" stopOpacity="0.22" />
                          <stop offset="100%" stopColor="#544ee8" stopOpacity="0.01" />
                        </linearGradient>
                      </defs>
                      {[0.25, 0.5, 0.75, 1].map((ratio) => {
                        const yPos = 22 + (1 - ratio) * (chartH - 52);
                        return (
                          <line
                            key={ratio}
                            x1={24}
                            y1={yPos}
                            x2={chartW - 24}
                            y2={yPos}
                            stroke="#eef0ff"
                            strokeWidth="1"
                          />
                        );
                      })}
                      <path d={chartAreaPath} fill="url(#admin-rev-grad)" />
                      <path d={chartLinePath} fill="none" stroke="#544ee8" strokeWidth="2.5" strokeLinecap="round" />
                      {chartCoords.map((pt, i) => (
                        <g key={i}>
                          <circle
                            cx={pt.x}
                            cy={pt.y}
                            r="4"
                            fill="#ffffff"
                            stroke="#544ee8"
                            strokeWidth="2.2"
                          />
                          <text
                            x={pt.x}
                            y={chartH - 5}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#7880a0"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {pt.label}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>

                  <div className="mt-3 pt-4 border-t border-[#eef0ff] grid grid-cols-3 gap-4 text-xs">
                    <div>
                      <div className="text-[#7880a0]">{bi('វិក្កយបត្របានអនុម័ត', 'Approved Invoices')}</div>
                      <div className="mt-1 font-bold tabular-nums text-[#1e2547]">{paidPayments.length}</div>
                    </div>
                    <div>
                      <div className="text-[#7880a0]">{bi('តម្លៃកំពុងរង់ចាំ', 'Pending Amount')}</div>
                      <div className="mt-1 font-bold tabular-nums text-amber-700">${pendingRevenue.toFixed(2)}</div>
                    </div>
                    <div>
                      <div className="text-[#7880a0]">{bi('អត្រាប្តូរប្រាក់លំនាំដើម', 'Default Rate')}</div>
                      <div className="mt-1 font-bold tabular-nums text-[#1e2547]">
                        {systemSettings.defaultExchangeRate.toLocaleString()} ៛/$
                      </div>
                    </div>
                  </div>
                </div>

                <div className="xl:col-span-4 flex flex-col gap-5">
                  {/* Single-Elevation Tenant Health Card */}
                  <div className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex items-center gap-5">
                    <div className="relative h-28 w-28 shrink-0 flex items-center justify-center">
                      <svg viewBox="0 0 120 120" className="h-full w-full">
                        <circle cx="60" cy="60" r={ringR} fill="none" stroke="#eef0ff" strokeWidth="10" />
                        <circle
                          cx="60"
                          cy="60"
                          r={ringR}
                          fill="none"
                          stroke="#544ee8"
                          strokeWidth="10"
                          strokeLinecap="round"
                          strokeDasharray={ringC}
                          strokeDashoffset={ringOffset}
                          transform="rotate(-90 60 60)"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-sm font-bold tabular-nums text-[#1e2547]">{activeRatio}%</span>
                        <span className="text-[10px] text-[#7880a0]">{bi('ដំណើរការ', 'Live')}</span>
                      </div>
                    </div>
                    <div className="flex-1 min-w-0 space-y-2 text-xs">
                      <div className="font-bold text-sm text-[#1e2547]">{bi('សុខភាពហាងទាំងអស់', 'Tenant Health')}</div>
                      <div className="flex justify-between">
                        <span className="text-[#4b5378]">{bi('បើកដំណើរការ', 'Active')}</span>
                        <span className="font-bold tabular-nums text-[#544ee8]">{activeShopsCount}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#4b5378]">{bi('ផុតកំណត់សេវា', 'Expired')}</span>
                        <span className="font-bold tabular-nums text-amber-700">{expiredClosedShopsCount}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#4b5378]">{bi('បានផ្អាក', 'Suspended')}</span>
                        <span className="font-bold tabular-nums text-rose-600">{suspendedShopsCount}</span>
                      </div>
                    </div>
                  </div>

                  {/* Action Queue */}
                  <div className="rounded-xl border border-[#e3e7f8] bg-white p-5 flex-1">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-bold text-[#1e2547]">
                        {bi('ការងាររង់ចាំអនុម័ត', 'Action Queue')}
                      </h3>
                      <span className="text-xs text-[#7880a0] tabular-nums">
                        {pendingPayments.length + openTickets.length} {bi('កិច្ចការ', 'pending')}
                      </span>
                    </div>
                    {pendingPayments.length === 0 && openTickets.length === 0 ? (
                      <p className="text-xs text-[#7880a0] py-4">
                        {bi(
                          'វិក្កយបត្រ និងសំណើជំនួយទាំងអស់ត្រូវបានដោះស្រាយរួចរាល់។',
                          'All subscription receipts and support tickets have been reviewed.',
                        )}
                      </p>
                    ) : (
                      <div className="divide-y divide-[#eef0ff] text-xs">
                        {pendingPayments.slice(0, 3).map((pp) => (
                          <div key={pp.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-[#1e2547] truncate">{pp.shopName}</div>
                              <div className="text-[#7880a0] tabular-nums">
                                {pp.planName} · ${pp.amount.toFixed(2)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => openPaymentModal(pp)}
                              className="rounded-lg border border-[#dce1f5] px-2.5 py-1 font-semibold text-[#544ee8] hover:bg-[#eef0ff] whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {bi('ពិនិត្យ', 'Inspect')}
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
                              className="rounded-lg border border-[#dce1f5] px-2.5 py-1 font-semibold text-[#544ee8] hover:bg-[#eef0ff] whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {bi('ឆ្លើយតប', 'Reply')}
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
                  <h2 className="text-sm font-bold text-[#1e2547]">
                    {bi('សកម្មភាពសវនកម្មថ្មីៗ', 'Recent Audited Activities')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('adminLogs')}
                    className="text-xs font-semibold text-[#544ee8] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {bi('មើលទាំងអស់', 'View all')} ({adminLogs.length}) →
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-2.5 font-semibold">{bi('កម្រិត', 'Severity')}</th>
                        <th className="px-5 py-2.5 font-semibold">{bi('សកម្មភាព', 'Action')}</th>
                        <th className="px-5 py-2.5 font-semibold">{bi('ព័ត៌មានលម្អិត', 'Details')}</th>
                        <th className="px-5 py-2.5 font-semibold">{bi('អ្នកអនុវត្ត', 'Actor')}</th>
                        <th className="px-5 py-2.5 font-semibold text-right">{bi('ពេលវេលា', 'Timestamp')}</th>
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
                    {bi('គណនីបានផ្ទៀងផ្ទាត់', 'Verified Accounts')} ({filteredUsers.length})
                  </h2>
                  <p className="text-xs text-[#7880a0]">
                    {bi(
                      'គណនី Super Admin និងម្ចាស់ហាងដែលបានចុះឈ្មោះតាម Telegram',
                      'Super Admin and Shop Owner accounts registered via Telegram Mini App or onboarding wizard',
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 rounded-lg bg-[#f4f6fc] p-1 text-xs">
                    {(['all', 'shop_owner', 'super_admin'] as const).map((roleKey) => (
                      <button
                        key={roleKey}
                        type="button"
                        onClick={() => setUserRoleFilter(roleKey)}
                        className={`rounded-md px-3 py-1.5 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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
                <div className="p-10 text-center space-y-3 text-xs text-[#7880a0]">
                  <p>{bi('មិនមានគណនីត្រូវនឹងការស្វែងរកទេ។', 'No accounts match the selected filter.')}</p>
                  {(userSearch || userRoleFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setUserSearch('');
                        setUserRoleFilter('all');
                      }}
                      className="rounded-lg border border-[#dce1f5] bg-white px-3.5 py-1.5 font-semibold text-[#544ee8] hover:bg-[#eef0ff]"
                    >
                      {bi('លុបការត្រង', 'Reset Filters')}
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-3 font-semibold">Telegram ID</th>
                        <th className="px-5 py-3 font-semibold">Username</th>
                        <th className="px-5 py-3 font-semibold">{bi('ឈ្មោះ', 'Display Name')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('ទូរស័ព្ទ', 'Phone')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('ហាងភ្ជាប់', 'Linked Shop')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('តួនាទី', 'Role')}</th>
                        <th className="px-5 py-3 font-semibold text-right">{bi('ថ្ងៃចុះឈ្មោះ', 'Created')}</th>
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
                                  className="font-semibold text-[#544ee8] hover:underline cursor-pointer"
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
                    {bi('ហាងទាំងអស់នៅក្នុងប្រព័ន្ធ', 'All Tenant Shops')} ({filteredShops.length})
                  </h2>
                  <p className="text-xs text-[#7880a0]">
                    {bi(
                      'កែប្រែព័ត៌មានហាង បើកមើលហាងសាធារណៈ ឬផ្អាកដំណើរការហាង',
                      'Edit store details, open public storefronts, or suspend/reactivate tenant access',
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 rounded-lg bg-[#f4f6fc] p-1 text-xs">
                    {(['all', 'active', 'suspended', 'disabled'] as const).map((statusKey) => (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => setShopStatusFilter(statusKey)}
                        className={`rounded-md px-3 py-1.5 font-semibold capitalize transition-colors whitespace-nowrap cursor-pointer ${
                          shopStatusFilter === statusKey
                            ? 'bg-white text-[#1e2547] shadow-xs'
                            : 'text-[#6c7496] hover:text-[#1e2547]'
                        }`}
                      >
                        {statusKey}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-60">
                    <Search className="h-3.5 w-3.5 text-[#7880a0] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={shopSearch}
                      onChange={(e) => setShopSearch(e.target.value)}
                      placeholder="Search shop, /slug, phone..."
                      className="w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] pl-8 pr-3 py-1.5 text-xs text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleExportShopsCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce1f5] bg-white px-3 py-1.5 text-xs font-semibold text-[#1e2547] hover:bg-[#f4f6fc] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </div>
              </div>

              {filteredShops.length === 0 ? (
                <div className="p-10 text-center space-y-3 text-xs text-[#7880a0]">
                  <p>{bi('មិនមានហាងត្រូវនឹងការស្វែងរកទេ។', 'No shops match your search or status filter.')}</p>
                  {(shopSearch || shopStatusFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setShopSearch('');
                        setShopStatusFilter('all');
                      }}
                      className="rounded-lg border border-[#dce1f5] bg-white px-3.5 py-1.5 font-semibold text-[#544ee8] hover:bg-[#eef0ff]"
                    >
                      {bi('លុបការត្រង', 'Reset Filters')}
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-3 font-semibold">{bi('ឈ្មោះហាង', 'Shop Name')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('ម្ចាស់ហាង', 'Owner')}</th>
                        <th className="px-5 py-3 font-semibold">Slug</th>
                        <th className="px-5 py-3 font-semibold">{bi('ប្រភេទ / រូបិយប័ណ្ណ', 'Type & Currency')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('ស្ថានភាព', 'Status')}</th>
                        <th className="px-5 py-3 font-semibold text-right">{bi('សកម្មភាព', 'Actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef0ff]">
                      {filteredShops.map((s) => {
                        const owner = profiles.find((p) => p.id === s.ownerId);
                        const shopSub = subscriptions.find((sub) => sub.shopId === s.id);
                        const shopPlan = plans.find((pl) => pl.id === shopSub?.planId);
                        return (
                          <tr key={s.id} className="hover:bg-[#f8f9fd]">
                            <td className="px-5 py-3">
                              <div className="font-semibold text-[#1e2547]">{pick(s.name)}</div>
                              <div className="text-[11px] text-[#7880a0]">{s.phone || s.telegramHandle}</div>
                            </td>
                            <td className="px-5 py-3">
                              {owner ? (
                                <div>
                                  <div className="font-medium text-[#1e2547]">
                                    {owner.firstName} {owner.lastName || ''}
                                  </div>
                                  <div className="font-mono text-[11px] text-[#544ee8]">@{owner.username}</div>
                                </div>
                              ) : (
                                <span className="text-[#8d95b5]">—</span>
                              )}
                            </td>
                            <td className="px-5 py-3 font-mono text-[#544ee8]">/shop/{s.slug}</td>
                            <td className="px-5 py-3 tabular-nums text-[#4b5378]">
                              <div className="capitalize">{s.shopTypeSlug.replace('_', ' ')}</div>
                              <div className="text-[11px] text-[#7880a0]">
                                {s.currency} · {s.exchangeRate.toLocaleString()} ៛
                                {shopPlan ? ` · ${pick(shopPlan.name)}` : ''}
                              </div>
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
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#dce1f5] bg-white px-2.5 py-1.5 font-semibold text-[#4b5378] hover:bg-[#f4f6fc] hover:text-[#1e2547] whitespace-nowrap cursor-pointer"
                                >
                                  <ArrowUpRight className="h-3.5 w-3.5" /> Visit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditShop(s)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#dce1f5] bg-white px-3 py-1.5 font-semibold text-[#544ee8] hover:bg-[#eef0ff] whitespace-nowrap cursor-pointer"
                                >
                                  <Pencil className="h-3 w-3" /> Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={savingAction === `status-${s.id}`}
                                  onClick={async () => {
                                    setSavingAction(`status-${s.id}`);
                                    await toggleShopStatusAdmin(
                                      s.id,
                                      s.status === 'active' ? 'suspended' : 'active',
                                    );
                                    setSavingAction(null);
                                  }}
                                  className={`rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer ${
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
                        );
                      })}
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
                      <div className="text-[11px] font-semibold text-[#7880a0]">
                        {bi('លក្ខណៈផលិតផលលំនាំដើម', 'Configured Variant Attributes')}
                      </div>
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
                        <label className="block text-xs font-semibold text-[#4b5378]">
                          {bi('តម្លៃប្រចាំខែ (USD)', 'Monthly Price (USD)')}
                        </label>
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
                        <label className="block text-xs font-semibold text-[#4b5378]">
                          {bi('ចំនួនទំនិញអតិបរមា', 'Product Limit')}
                        </label>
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
                      className="soft-btn-primary w-full rounded-lg py-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {savingAction === pl.id ? 'Saving...' : bi('រក្សាទុកការកំណត់កញ្ចប់', 'Save Plan Config')}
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
                    {bi('ការជាវសេវា និងការបិទហាងស្វ័យប្រវត្តិ', 'Shop Subscriptions & Auto-Close Status')} ({filteredSubscriptions.length})
                  </h2>
                  <p className="text-xs text-[#7880a0]">
                    {bi(
                      'ហាងដែលផុតកំណត់សាកល្បង ឬកញ្ចប់សេវានឹងត្រូវបិទដោយស្វ័យប្រវត្តិរហូតដល់បន្តសុពលភាព។',
                      'Expired trials/subscriptions automatically close the shop storefront until renewed.',
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 rounded-lg bg-[#f4f6fc] p-1 text-xs">
                    {(['all', 'active', 'trial', 'expired'] as const).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSubFilter(key)}
                        className={`rounded-md px-3 py-1.5 font-semibold capitalize transition-colors whitespace-nowrap cursor-pointer ${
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
                <div className="p-10 text-center space-y-3 text-xs text-[#7880a0]">
                  <p>{bi('មិនមានការជាវសេវាត្រូវនឹងការត្រងទេ។', 'No subscriptions match the selected filter.')}</p>
                  {(subSearch || subFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSubSearch('');
                        setSubFilter('all');
                      }}
                      className="rounded-lg border border-[#dce1f5] bg-white px-3.5 py-1.5 font-semibold text-[#544ee8] hover:bg-[#eef0ff]"
                    >
                      {bi('លុបការត្រង', 'Reset Filters')}
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-3 font-semibold">{bi('ហាង', 'Shop')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('ស្ថានភាពហាង', 'Shop Status')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('គម្រោង', 'Plan')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('ស្ថានភាពកញ្ចប់', 'Sub Status')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('ផុតកំណត់ / នៅសល់', 'Ends / Days Left')}</th>
                        <th className="px-5 py-3 font-semibold text-right">{bi('បញ្ជា', 'Controls')}</th>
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
                                  className="soft-btn-primary rounded-lg px-3 py-1.5 font-semibold disabled:opacity-50 whitespace-nowrap cursor-pointer"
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
                                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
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
                    {bi('វិក្កយបត្របង់ប្រាក់សេវាវេទិកា', 'Platform Subscription Payment Receipts')} ({filteredPayments.length})
                  </h2>
                  <p className="text-xs text-[#7880a0]">
                    {bi(
                      'ការអនុម័តនឹងបន្ថែម +៣០ ថ្ងៃ បើកដំណើរការហាងឡើងវិញ និងផ្ញើដំណឹងតាម Telegram Bot ដោយស្វ័យប្រវត្តិ។',
                      'Approving a receipt automatically extends the shop by +30 days, reopens auto-closed shops, and notifies the owner via Telegram Bot.',
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 rounded-lg bg-[#f4f6fc] p-1 text-xs">
                    {(['all', 'Pending Verification', 'Paid', 'Rejected'] as const).map((statusKey) => (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => setPaymentFilter(statusKey)}
                        className={`rounded-md px-3 py-1.5 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          paymentFilter === statusKey
                            ? 'bg-white text-[#1e2547] shadow-xs'
                            : 'text-[#6c7496] hover:text-[#1e2547]'
                        }`}
                      >
                        {statusKey === 'all' ? 'All' : statusKey === 'Pending Verification' ? 'Pending' : statusKey}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-52">
                    <Search className="h-3.5 w-3.5 text-[#7880a0] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={paymentSearch}
                      onChange={(e) => setPaymentSearch(e.target.value)}
                      placeholder="Search shop or plan..."
                      className="w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] pl-8 pr-3 py-1.5 text-xs text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleExportPaymentsCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce1f5] bg-white px-3 py-1.5 text-xs font-semibold text-[#1e2547] hover:bg-[#f4f6fc] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </div>
              </div>

              {filteredPayments.length === 0 ? (
                <div className="p-10 text-center space-y-3 text-xs text-[#7880a0]">
                  <p>{bi('មិនមានប្រវត្តិបង់ប្រាក់ត្រូវនឹងការត្រងទេ។', 'No platform subscription payments match the current filter.')}</p>
                  {(paymentSearch || paymentFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentSearch('');
                        setPaymentFilter('all');
                      }}
                      className="rounded-lg border border-[#dce1f5] bg-white px-3.5 py-1.5 font-semibold text-[#544ee8] hover:bg-[#eef0ff]"
                    >
                      {bi('លុបការត្រង', 'Reset Filters')}
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-3 font-semibold">{bi('វិក្កយបត្រ', 'Receipt')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('ហាង', 'Shop')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('គម្រោង', 'Plan')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('កាលបរិច្ឆេទ', 'Submitted')}</th>
                        <th className="px-5 py-3 font-semibold text-right">{bi('ទឹកប្រាក់', 'Amount')}</th>
                        <th className="px-5 py-3 font-semibold">{bi('ស្ថានភាព', 'Status')}</th>
                        <th className="px-5 py-3 font-semibold text-right">{bi('ការត្រួតពិនិត្យ', 'Review')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef0ff]">
                      {filteredPayments.map((pp) => {
                        const safeReceipt = sanitizeSafeImageSrc(pp.receiptPreview);
                        const isSaving = savingAction === `pay-${pp.id}`;
                        return (
                          <tr key={pp.id} className="hover:bg-[#f8f9fd]">
                            <td className="px-5 py-3">
                              {safeReceipt ? (
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(pp)}
                                  className="h-12 w-12 overflow-hidden rounded-lg border border-[#dce1f5] bg-[#f8f9fd] hover:border-[#544ee8] cursor-pointer"
                                  title="Click to inspect receipt and review"
                                >
                                  <img
                                    src={safeReceipt}
                                    alt={`Receipt ${pp.shopName}`}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(pp)}
                                  className="text-[#544ee8] hover:underline cursor-pointer"
                                >
                                  Details
                                </button>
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
                                    disabled={isSaving}
                                    onClick={() => void handleReviewPaymentAction(pp.id, 'Paid')}
                                    className="soft-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" /> Approve (+30d)
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => openPaymentModal(pp)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 whitespace-nowrap disabled:opacity-50 cursor-pointer"
                                  >
                                    <XCircle className="h-3.5 w-3.5" /> Reject
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal(pp)}
                                  className="text-[#7880a0] hover:text-[#544ee8] hover:underline cursor-pointer"
                                >
                                  {pp.reviewedBy ? `Reviewed by ${pp.reviewedBy}` : 'View'}
                                </button>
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
                  <h2 className="text-base font-bold text-[#1e2547]">
                    {bi('ការកំណត់ Telegram Bot និងការជូនដំណឹង Admin', 'Telegram Bot & Super Admin Alert Settings')}
                  </h2>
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
                    className="soft-btn-primary rounded-lg px-5 py-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {savingAction === 'telegram' ? 'Saving...' : bi('រក្សាទុកការកំណត់ Telegram', 'Save Telegram Config')}
                  </button>
                </div>
              </div>

              <div className="xl:col-span-5 space-y-4 text-xs">
                <div className="rounded-xl border border-[#e3e7f8] bg-white p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#eef0ff] text-[#544ee8]">
                        <Bot className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-[#1e2547]">Alert Routing & Security</h3>
                        <p className="text-[#7880a0]">Server-side token isolation</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void refreshTelegramAdminStatus()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#dce1f5] px-2.5 py-1.5 font-semibold text-[#4b5378] hover:border-[#544ee8] hover:text-[#544ee8] cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Check
                    </button>
                  </div>

                  <div className="divide-y divide-[#eef0ff] pt-1">
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-[#7880a0]">Active Bot Handle</span>
                      <span className="font-mono font-semibold text-[#1e2547]">
                        {telegramAdminStatus?.botInfo?.username
                          ? `@${telegramAdminStatus.botInfo.username}`
                          : botUsername || '@SuperMiniShopBot'}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-[#7880a0]">Server Bot Token</span>
                      <span
                        className={`font-semibold ${
                          telegramAdminStatus?.botTokenConfigured
                            ? telegramAdminStatus.botTokenFormatOk
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {telegramAdminStatus
                          ? telegramAdminStatus.botTokenConfigured
                            ? telegramAdminStatus.botTokenFormatOk
                              ? 'Configured (Valid Format)'
                              : 'Configured (Check Token Format)'
                            : 'Missing TELEGRAM_BOT_TOKEN'
                          : 'Checking...'}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-[#7880a0]">Telegram Bot API</span>
                      <span
                        className={`font-semibold ${
                          telegramAdminStatus?.botApiReachable ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {telegramAdminStatus
                          ? telegramAdminStatus.botApiReachable
                            ? 'Connected (getMe OK)'
                            : telegramAdminStatus.botApiError || 'Not connected'
                          : 'Checking...'}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-[#7880a0]">Webhook Secret</span>
                      <span className="font-semibold text-[#1e2547]">
                        {telegramAdminStatus?.webhookSecretConfigured ? 'Configured' : 'Optional / Not set'}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-[#7880a0]">Active Webhook URL</span>
                      <span className="font-mono text-right text-[#1e2547] break-all max-w-[240px]">
                        {telegramAdminStatus?.webhookInfo?.url || 'Not registered yet'}
                      </span>
                    </div>
                    <div className="py-2 flex justify-between gap-2">
                      <span className="text-[#7880a0]">Alert Chat ID</span>
                      <span className="font-mono font-semibold text-[#1e2547]">
                        {superAdminTelegramChatId || 'Not configured'}
                      </span>
                    </div>
                  </div>

                  {telegramAdminStatus?.webhookInfo?.lastErrorMessage && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800">
                      <div className="font-bold">Last Telegram Webhook Error:</div>
                      <div className="mt-0.5 font-mono break-all">
                        {telegramAdminStatus.webhookInfo.lastErrorMessage}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={savingAction === 'tg_webhook' || !telegramAdminStatus?.botTokenConfigured}
                      onClick={async () => {
                        setSavingAction('tg_webhook');
                        await registerTelegramWebhookAdmin();
                        setSavingAction(null);
                      }}
                      className="soft-btn-primary rounded-lg px-4 py-2 font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {savingAction === 'tg_webhook'
                        ? 'Registering...'
                        : bi('ភ្ជាប់ Webhook & Commands ស្វ័យប្រវត្តិ', 'Register Webhook & Commands')}
                    </button>
                    <button
                      type="button"
                      disabled={savingAction === 'tg_test' || !telegramAdminStatus?.botTokenConfigured}
                      onClick={async () => {
                        setSavingAction('tg_test');
                        await sendTelegramTestAdmin();
                        setSavingAction(null);
                      }}
                      className="rounded-lg border border-[#dce1f5] bg-white px-4 py-2 font-semibold text-[#1e2547] hover:border-[#544ee8] hover:text-[#544ee8] disabled:opacity-50 cursor-pointer"
                    >
                      {savingAction === 'tg_test'
                        ? 'Sending...'
                        : bi('សាកល្បងផ្ញើសារ Bot', 'Send Test Alert')}
                    </button>
                  </div>

                  <p className="text-[#6c7496] leading-relaxed">
                    <code className="font-mono">TELEGRAM_BOT_TOKEN</code> and <code className="font-mono">TELEGRAM_WEBHOOK_SECRET</code> remain strictly server-side environment secrets and are never exposed to the browser.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5">
                  <div className="text-xs font-medium text-[#7880a0]">
                    {bi('ចំណូលវេទិកាសរុប', 'Platform Subscription Revenue')}
                  </div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">
                    ${platformRevenue.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5">
                  <div className="text-xs font-medium text-[#7880a0]">
                    {bi('ម្ចាស់ហាងបានចុះឈ្មោះ', 'Registered Merchants')}
                  </div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">{shops.length}</div>
                </div>
                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5">
                  <div className="text-xs font-medium text-[#7880a0]">
                    {bi('ការជាវដែលបានទូទាត់', 'Paid Subscriptions')}
                  </div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-[#544ee8]">
                    {paidPayments.length}
                  </div>
                </div>
                <div className="rounded-xl border border-[#e3e7f8] bg-white p-5">
                  <div className="text-xs font-medium text-[#7880a0]">
                    {bi('កំណត់ហេតុសវនកម្ម', 'Audited Admin Events')}
                  </div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-[#1e2547]">{adminLogs.length}</div>
                </div>
              </div>

              <div className="rounded-xl border border-[#e3e7f8] bg-white overflow-hidden">
                <div className="border-b border-[#e3e7f8] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-[#1e2547]">
                      {bi('សង្ខេបតាមគម្រោងសេវា', 'Plan Distribution & Revenue Summary')}
                    </h2>
                    <p className="text-xs text-[#7880a0]">
                      Platform subscription revenue (${platformRevenue.toFixed(2)}) is strictly isolated from tenant customer order volume.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportPaymentsCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce1f5] bg-white px-3.5 py-2 text-xs font-semibold text-[#1e2547] hover:bg-[#f4f6fc] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> {bi('នាំចេញរបាយការណ៍ទូទាត់ CSV', 'Export Payments CSV')}
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f8f9fd] text-[#7880a0] border-b border-[#e3e7f8]">
                      <tr>
                        <th className="px-5 py-3 font-semibold">{bi('គម្រោង', 'Plan')}</th>
                        <th className="px-5 py-3 font-semibold text-right">{bi('តម្លៃ/ខែ', 'Monthly Price')}</th>
                        <th className="px-5 py-3 font-semibold text-right">{bi('កម្រិតទំនិញ', 'Product Limit')}</th>
                        <th className="px-5 py-3 font-semibold text-right">{bi('ហាងសកម្ម', 'Active Shops')}</th>
                        <th className="px-5 py-3 font-semibold text-right">{bi('សាកល្បង', 'Trials')}</th>
                        <th className="px-5 py-3 font-semibold text-right">{bi('ចំណូលប្រមូលបាន', 'Collected')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#eef0ff]">
                      {plans.map((pl) => {
                        const planSubs = subscriptions.filter((sub) => sub.planId === pl.id);
                        const activeCount = planSubs.filter((sub) => sub.status === 'active').length;
                        const trialCount = planSubs.filter((sub) => sub.isTrial).length;
                        const collected = paidPayments
                          .filter((pp) => pp.planId === pl.id || pp.planName.includes(pl.name.en))
                          .reduce((sum, pp) => sum + pp.amount, 0);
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
                            <td className="px-5 py-3 text-right tabular-nums font-semibold text-[#544ee8]">
                              ${collected.toFixed(2)}
                            </td>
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
                  <h2 className="text-sm font-bold text-[#1e2547]">
                    {bi('សំណើជំនួយពីម្ចាស់ហាង', 'Support Tickets')} ({filteredTickets.length})
                  </h2>
                  <p className="text-xs text-[#7880a0]">Merchant inquiries and resolution log</p>
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-[#f4f6fc] p-1 text-xs">
                  {(['all', 'open', 'resolved'] as const).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTicketFilter(key)}
                      className={`rounded-md px-3 py-1.5 font-semibold capitalize transition-colors cursor-pointer ${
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
                <div className="p-10 text-center space-y-3 text-xs text-[#7880a0]">
                  <p>{bi('មិនមានសំណើជំនួយត្រូវនឹងការត្រងទេ។', 'No support tickets match the selected status.')}</p>
                  {ticketFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setTicketFilter('all')}
                      className="rounded-lg border border-[#dce1f5] bg-white px-3.5 py-1.5 font-semibold text-[#544ee8] hover:bg-[#eef0ff]"
                    >
                      {bi('បង្ហាញទាំងអស់', 'Show All Tickets')}
                    </button>
                  )}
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
                              className="soft-btn-primary rounded-lg px-4 py-2 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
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
                  <h2 className="text-base font-bold text-[#1e2547]">
                    {bi('ការកំណត់វេទិកា និង QR បង់ប្រាក់សេវា', 'Global Platform & Subscription QR Settings')}
                  </h2>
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
                  className="soft-btn-primary rounded-lg px-5 py-2.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {savingAction === 'settings' ? 'Saving...' : bi('រក្សាទុកការកំណត់ប្រព័ន្ធ និង QR', 'Save Platform & QR Settings')}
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

              {/* Supabase Database & Relational Sync Status Card */}
              <div className="xl:col-span-12 rounded-xl border border-[#e3e7f8] bg-white p-6 space-y-5 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#eef0ff] pb-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#eef0ff] text-[#544ee8]">
                      <Database className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#1e2547]">
                        {bi('ការរក្សាទុកទិន្នន័យលើ Supabase PostgreSQL', 'Supabase PostgreSQL Storage & Sync')}
                      </h3>
                      <p className="mt-1 text-xs text-[#7880a0]">
                        {bi(
                          'ទិន្នន័យទាំង ២១ ផ្នែកត្រូវបានរក្សាទុកជា Collection (006) និងជា Table ឯកទេស ១៩ (007) ដោយស្វ័យប្រវត្តិ។',
                          'All 21 platform collections automatically mirror into sms_state_collections (006) and 19 dedicated sms_* relational tables (007).',
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingAction === 'refresh-storage' || savingAction === 'sync-supabase'}
                      onClick={async () => {
                        setSavingAction('refresh-storage');
                        const diag = await refreshStorageStatus();
                        setSavingAction(null);
                        if (diag) {
                          pushToast('info', bi('បានធ្វើបច្ចុប្បន្នភាពស្ថានភាព Supabase។', 'Supabase storage status refreshed.'));
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce1f5] bg-white px-3.5 py-2 text-xs font-semibold text-[#1e2547] hover:bg-[#f4f6fc] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${savingAction === 'refresh-storage' ? 'animate-spin' : ''}`} />
                      {bi('ពិនិត្យស្ថានភាព', 'Refresh Status')}
                    </button>
                    <button
                      type="button"
                      disabled={savingAction === 'sync-supabase'}
                      onClick={async () => {
                        setSavingAction('sync-supabase');
                        await syncAllDataToSupabase();
                        setSavingAction(null);
                      }}
                      className="soft-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <Database className="h-3.5 w-3.5" />
                      {savingAction === 'sync-supabase'
                        ? bi('កំពុងធ្វើសមកាលកម្ម...', 'Syncing...')
                        : bi('Sync ទិន្នន័យទាំងអស់ទៅ Supabase', 'Sync All Data to Supabase')}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-lg border border-[#e3e7f8] bg-[#f8f9fd] p-3.5">
                    <div className="text-[#7880a0]">{bi('ប្រព័ន្ធផ្ទុកទិន្នន័យ (Supabase Only)', 'Database Storage Engine')}</div>
                    <div className="mt-1 font-bold text-[#1e2547]">
                      {storageStatus?.supabaseConnected
                        ? bi('Supabase PostgreSQL · បានភ្ជាប់', 'Supabase PostgreSQL · Connected')
                        : storageStatus?.supabaseConfigured
                          ? bi('Supabase PostgreSQL · រង់ចាំ Table', 'Supabase PostgreSQL · Setup Pending')
                          : bi('Supabase PostgreSQL · មិនទាន់កំណត់ Env', 'Supabase PostgreSQL · Awaiting Env')}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#e3e7f8] bg-[#f8f9fd] p-3.5">
                    <div className="text-[#7880a0]">{bi('ការកំណត់ Server Env Vars', 'Server Env Configured')}</div>
                    <div className="mt-1 font-bold text-[#1e2547]">
                      {storageStatus?.supabaseConfigured
                        ? bi('បានកំណត់ (SUPABASE_URL + SERVICE_ROLE)', 'Configured')
                        : bi('មិនទាន់កំណត់នៅលើ Server', 'Not Configured')}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#e3e7f8] bg-[#f8f9fd] p-3.5">
                    <div className="text-[#7880a0]">{bi('តារាង Relational (007)', 'Relational Tables (007)')}</div>
                    <div className="mt-1 font-bold text-[#1e2547]">
                      {storageStatus?.relationalTablesActive
                        ? bi('សកម្ម (19 sms_* tables)', 'Active (19 sms_* tables)')
                        : storageStatus?.supabaseConnected
                          ? bi('រង់ចាំ Run SQL 007', 'Pending 007 SQL')
                          : bi('មិនទាន់ភ្ជាប់', 'Standby')}
                    </div>
                  </div>
                  <div className="rounded-lg border border-[#e3e7f8] bg-[#f8f9fd] p-3.5">
                    <div className="text-[#7880a0]">{bi('Sync ចុងក្រោយ', 'Last Supabase Sync')}</div>
                    <div className="mt-1 font-bold text-[#1e2547] tabular-nums">
                      {storageStatus?.lastSupabaseSyncAt ? formatDate(storageStatus.lastSupabaseSyncAt) : '—'}
                    </div>
                  </div>
                </div>

                {(storageStatus?.error || storageStatus?.lastError) && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                    {storageStatus.error || storageStatus.lastError}
                  </div>
                )}

                <div>
                  <div className="mb-2.5 text-xs font-semibold text-[#4b5378]">
                    {bi('ចំនួនទិន្នន័យសរុបក្នុងប្រព័ន្ធ (Synced Collections)', 'Live Record Counts')}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs">
                    {[
                      {key: 'shops', label: bi('ហាង', 'Shops')},
                      {key: 'profiles', label: bi('ម្ចាស់ហាង', 'Profiles')},
                      {key: 'categories', label: bi('ប្រភេទ', 'Categories')},
                      {key: 'products', label: bi('ទំនិញ', 'Products')},
                      {key: 'orders', label: bi('ការកម្ម៉ង់', 'Orders')},
                      {key: 'customers', label: bi('អតិថិជន', 'Customers')},
                      {key: 'subscriptions', label: bi('កញ្ចប់សេវា', 'Subscriptions')},
                      {key: 'adminLogs', label: bi('កំណត់ហេតុ', 'Audit Logs')},
                    ].map((item) => (
                      <div key={item.key} className="rounded-lg border border-[#eef0ff] bg-[#fcfcff] px-3 py-2.5">
                        <div className="text-[11px] text-[#7880a0]">{item.label}</div>
                        <div className="mt-0.5 text-sm font-bold tabular-nums text-[#1e2547]">
                          {storageStatus?.counts?.[item.key] ?? 0}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-[#e3e7f8] bg-[#f8f9fd] px-4 py-3 text-xs text-[#4b5378]">
                  {bi(
                    'ចំណាំសុវត្ថិភាព៖ សូមកំណត់ SUPABASE_URL និង SUPABASE_SERVICE_ROLE_KEY នៅក្នុង Server Environment Variables ហើយដំណើរការឯកសារ supabase/migrations/006_app_backend_store.sql និង 007_relational_sync_tables.sql នៅក្នុង Supabase SQL Editor។',
                    'Security note: Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your server environment variables and run supabase/migrations/006_app_backend_store.sql + 007_relational_sync_tables.sql in the Supabase SQL Editor.',
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'adminLogs' && (
            <div className="rounded-xl border border-[#e3e7f8] bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e3e7f8] px-5 py-4">
                <div>
                  <h2 className="text-sm font-bold text-[#1e2547]">
                    {bi('កំណត់ហេតុសវនកម្ម Admin', 'Immutable Admin Audit Logs')} ({filteredAuditLogs.length})
                  </h2>
                  <p className="text-xs text-[#7880a0]">
                    Server-verified append-only log of Super Admin authentication and platform changes
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportAuditLogs}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#dce1f5] bg-white px-4 py-2 text-xs font-semibold text-[#1e2547] hover:bg-[#f4f6fc] hover:text-[#544ee8] whitespace-nowrap shrink-0 cursor-pointer"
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
                      className={`rounded-md px-3 py-1 font-semibold capitalize transition-colors cursor-pointer ${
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
                <div className="p-10 text-center space-y-3 text-xs text-[#7880a0]">
                  <p>No audit log entries match the selected severity or search query.</p>
                  {(auditSearch || auditSeverityFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuditSearch('');
                        setAuditSeverityFilter('all');
                      }}
                      className="rounded-lg border border-[#dce1f5] bg-white px-3.5 py-1.5 font-semibold text-[#544ee8] hover:bg-[#eef0ff]"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                <>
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
                        {filteredAuditLogs.slice(0, auditShowLimit).map((log) => (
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
                  {filteredAuditLogs.length > auditShowLimit && (
                    <div className="border-t border-[#eef0ff] bg-[#f8f9fd] px-5 py-3 flex items-center justify-between text-xs text-[#7880a0]">
                      <span className="tabular-nums">
                        Showing {Math.min(auditShowLimit, filteredAuditLogs.length)} of {filteredAuditLogs.length} entries
                      </span>
                      <button
                        type="button"
                        onClick={() => setAuditShowLimit((n) => n + 50)}
                        className="font-semibold text-[#544ee8] hover:underline cursor-pointer"
                      >
                        Load 50 more →
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </main>
      </div>

      {editingShop && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/45 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingShop(null);
          }}
        >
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
                className="rounded-lg border border-[#e3e7f8] p-1.5 text-[#6c7496] hover:bg-[#f4f6fc] cursor-pointer"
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
                className="rounded-lg border border-[#dce1f5] bg-white px-4 py-2 font-semibold text-[#4b5378] hover:bg-[#f4f6fc] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingAction === 'editShop'}
                className="soft-btn-primary rounded-lg px-5 py-2 font-bold disabled:opacity-50 cursor-pointer"
              >
                {savingAction === 'editShop' ? 'Saving...' : 'Save Shop Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Desktop 2-Column Receipt Inspection & Approval Modal */}
      {inspectingPayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/55 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setInspectingPayment(null);
              setReviewNote('');
            }
          }}
        >
          <div className="w-full max-w-3xl rounded-2xl border border-[#e3e7f8] bg-white overflow-hidden shadow-xl">
            <div className="flex items-center justify-between border-b border-[#e3e7f8] px-6 py-4">
              <div>
                <h3 className="text-sm font-bold text-[#1e2547]">
                  {bi('ត្រួតពិនិត្យវិក្កយបត្របង់ប្រាក់', 'Subscription Payment Inspection')}
                </h3>
                <p className="text-xs text-[#7880a0] tabular-nums">
                  {inspectingPayment.shopName} · {inspectingPayment.planName} · ${inspectingPayment.amount.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setInspectingPayment(null);
                  setReviewNote('');
                }}
                className="rounded-lg border border-[#e3e7f8] p-1.5 text-[#6c7496] hover:bg-[#f4f6fc] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12">
              <div className="md:col-span-7 bg-[#f8f9fd] p-5 flex items-center justify-center border-b md:border-b-0 md:border-r border-[#e3e7f8]">
                {sanitizeSafeImageSrc(inspectingPayment.receiptPreview) ? (
                  <img
                    src={sanitizeSafeImageSrc(inspectingPayment.receiptPreview) || ''}
                    alt={`Receipt ${inspectingPayment.shopName}`}
                    referrerPolicy="no-referrer"
                    className="max-h-[65vh] rounded-lg border border-[#e3e7f8] object-contain bg-white"
                  />
                ) : (
                  <div className="py-16 text-xs text-[#7880a0]">No receipt image attached.</div>
                )}
              </div>

              <div className="md:col-span-5 p-6 flex flex-col justify-between space-y-5 text-xs">
                <div className="space-y-3">
                  <div className="flex justify-between py-1.5 border-b border-[#eef0ff]">
                    <span className="text-[#7880a0]">Shop</span>
                    <span className="font-semibold text-[#1e2547]">{inspectingPayment.shopName}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#eef0ff]">
                    <span className="text-[#7880a0]">Plan</span>
                    <span className="font-semibold text-[#1e2547]">{inspectingPayment.planName}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#eef0ff]">
                    <span className="text-[#7880a0]">Amount</span>
                    <span className="font-bold tabular-nums text-sm text-[#1e2547]">
                      ${inspectingPayment.amount.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#eef0ff]">
                    <span className="text-[#7880a0]">Submitted</span>
                    <span className="tabular-nums text-[#4b5378]">{formatDate(inspectingPayment.submittedAt)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b border-[#eef0ff]">
                    <span className="text-[#7880a0]">Status</span>
                    <StatusLabel
                      tone={
                        inspectingPayment.status === 'Paid'
                          ? 'emerald'
                          : inspectingPayment.status === 'Rejected'
                            ? 'red'
                            : 'amber'
                      }
                      label={inspectingPayment.status}
                    />
                  </div>

                  {inspectingPayment.status === 'Pending Verification' ? (
                    <div className="pt-2 space-y-2">
                      <label className="block font-semibold text-[#4b5378]">
                        {bi('កំណត់ចំណាំ / មូលហេតុបដិសេធ (ជាជម្រើស)', 'Review Note / Rejection Reason (Optional)')}
                      </label>
                      <textarea
                        rows={2}
                        value={reviewNote}
                        onChange={(e) => setReviewNote(e.target.value)}
                        placeholder="e.g. Unclear receipt or amount mismatch"
                        className="w-full rounded-lg border border-[#dce1f5] bg-[#f8f9fd] px-3 py-2 text-xs text-[#1e2547] focus:border-[#544ee8] focus:bg-white focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {['Unclear receipt', 'Wrong amount', 'Wrong account'].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setReviewNote(preset)}
                            className="rounded-md border border-[#e3e7f8] bg-[#f8f9fd] px-2 py-1 text-[11px] text-[#4b5378] hover:border-[#544ee8] hover:text-[#544ee8] cursor-pointer"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    inspectingPayment.note && (
                      <div className="rounded-lg border border-[#eef0ff] bg-[#f8f9fd] p-3 text-[#4b5378]">
                        Note: {inspectingPayment.note}
                      </div>
                    )
                  )}
                </div>

                {inspectingPayment.status === 'Pending Verification' && (
                  <div className="flex gap-2 pt-3 border-t border-[#eef0ff]">
                    <button
                      type="button"
                      disabled={savingAction === `pay-${inspectingPayment.id}`}
                      onClick={() =>
                        void handleReviewPaymentAction(inspectingPayment.id, 'Rejected', reviewNote)
                      }
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                    <button
                      type="button"
                      disabled={savingAction === `pay-${inspectingPayment.id}`}
                      onClick={() =>
                        void handleReviewPaymentAction(inspectingPayment.id, 'Paid', reviewNote)
                      }
                      className="soft-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Approve (+30d)
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
