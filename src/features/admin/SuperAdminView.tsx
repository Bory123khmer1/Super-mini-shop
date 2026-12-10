import React, {useState} from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  CheckCircle2,
  CreditCard,
  FileText,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Pencil,
  Settings,
  ShieldCheck,
  Store,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AreaLineChart,
  RadialRingGauge,
  SparklineCard,
} from '../../components/common/SoftUIWidgets';
import {EmptyState, LanguageToggle, StatusLabel} from '../../components/common/UIPrimitives';
import {useTranslation} from '../../i18n';
import {useApp} from '../../stores/AppContext';
import type {Currency, Shop, ShopTypeSlug} from '../../types';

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
    toggleShopStatusAdmin,
    updateShopAdmin,
    reviewPlatformPayment,
    resolveTicketAdmin,
    pushToast,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [ticketReply, setTicketReply] = useState<Record<string, string>>({});
  const [botUsername, setBotUsername] = useState('@SuperMiniShopBot');
  const [defaultRate, setDefaultRate] = useState(4100);
  const [rateLimitPerMin, setRateLimitPerMin] = useState(20);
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

  if (currentProfile.role !== 'super_admin') {
    return (
      <div className="min-h-screen bg-[#eceffd] p-8">
        <div className="mx-auto max-w-md">
          <EmptyState
            title="403 — Super Admin Authorization Required"
            description="Super Admin privileges can only be granted by a trusted server-side process."
            actionLabel="Return to Workspace Hub"
            onAction={() => setWorkspace('hub')}
          />
        </div>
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

  return (
    <div className="min-h-screen bg-[#eceffd] text-[#1e2547] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#eceffd]/90 backdrop-blur-md px-4 lg:px-6 pt-3 pb-2">
        <div className="soft-card-sm flex items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setWorkspace('hub')}
              className="text-xs font-semibold text-[#7880a0] hover:text-[#544ee8]"
            >
              ← {t('nav.hub')}
            </button>
            <span className="text-[#c7cdf0]">/</span>
            <span className="text-sm font-bold text-[#1e2547]">SUPER MINI SHOP · Super Admin Console</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs font-medium text-[#7880a0]">Signed in as {currentProfile.firstName}</span>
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
                <h2 className="text-sm font-bold text-[#1e2547] mb-3">Recent Audited Activities</h2>
                <div className="divide-y divide-[#eef0ff] text-xs">
                  {adminLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <span className="font-mono font-bold text-[#1e2547]">{log.action}</span>
                        <span className="ml-2 text-[#4b5378]">{log.details}</span>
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
              <div className="border-b border-[#eef0ff] px-5 py-3.5 text-sm font-bold text-[#1e2547]">Platform Users</div>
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
                              toggleShopStatusAdmin(s.id, s.status === 'active' ? 'suspended' : 'active')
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
                    onClick={() => pushToast('success', `Saved configurable plan "${pl.name.en}".`)}
                    className="soft-btn-primary w-full rounded-full py-2.5 text-xs font-semibold"
                  >
                    Save Plan Config
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'subscriptions' && (
            <div className="soft-card overflow-hidden">
              <div className="border-b border-[#eef0ff] px-5 py-3.5 text-sm font-bold text-[#1e2547]">Shop Subscriptions</div>
              <table className="w-full text-left text-xs">
                <thead className="bg-[#f7f8ff] text-[#7880a0] border-b border-[#eef0ff]">
                  <tr>
                    <th className="p-3.5">Shop</th>
                    <th className="p-3.5">Plan</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Ends At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eef0ff]">
                  {subscriptions.map((sub) => {
                    const s = shops.find((x) => x.id === sub.shopId);
                    const p = plans.find((x) => x.id === sub.planId);
                    return (
                      <tr key={sub.id} className="hover:bg-[#f7f8ff]/80">
                        <td className="p-3.5 font-bold text-[#1e2547]">{s ? pick(s.name) : sub.shopId}</td>
                        <td className="p-3.5 text-[#4b5378]">{p ? pick(p.name) : sub.planId}</td>
                        <td className="p-3.5 font-bold text-[#544ee8]">{sub.status}</td>
                        <td className="p-3.5 text-[#7880a0]">{formatDate(sub.endsAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'platformPayments' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-[#1e2547]">Platform Subscription Payment Receipts</h2>
              {platformPayments.map((pp) => (
                <div key={pp.id} className="soft-card flex flex-wrap items-center justify-between gap-4 p-4 text-xs">
                  <div>
                    <div className="text-sm font-bold text-[#1e2547]">{pp.shopName}</div>
                    <div className="text-[#7880a0]">
                      {pp.planName} · Submitted {formatDate(pp.submittedAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold tabular-nums text-sm text-[#1e2547]">${pp.amount.toFixed(2)}</span>
                    <StatusLabel
                      tone={pp.status === 'Paid' ? 'emerald' : pp.status === 'Rejected' ? 'red' : 'amber'}
                      label={pp.status}
                    />
                    {pp.status === 'Pending Verification' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => reviewPlatformPayment(pp.id, 'Paid')}
                          className="soft-btn-primary inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-semibold"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewPlatformPayment(pp.id, 'Rejected')}
                          className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'telegramSettings' && (
            <div className="soft-card max-w-lg p-6 space-y-4 text-sm">
              <h2 className="font-bold text-[#1e2547]">Telegram Bot Integration Settings</h2>
              <div>
                <label className="block text-xs font-semibold text-[#4b5378]">Public Bot Username</label>
                <input value={botUsername} onChange={(e) => setBotUsername(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-[#1e2547] focus:outline-none" />
              </div>
              <p className="text-xs text-[#7880a0]">
                TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET are stored strictly as server-side Edge Function secrets and are never exposed in the frontend bundle.
              </p>
              <button
                type="button"
                onClick={() => pushToast('success', 'Telegram public bot handle updated.')}
                className="soft-btn-primary rounded-full px-5 py-2.5 text-xs font-semibold"
              >
                Save Telegram Config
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
                        onClick={() => resolveTicketAdmin(tkt.id, ticketReply[tkt.id] || 'Resolved by support.')}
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
            <div className="soft-card max-w-lg p-6 space-y-4 text-sm">
              <h2 className="font-bold text-[#1e2547]">Global Platform Settings</h2>
              <div>
                <label className="block text-xs font-semibold text-[#4b5378]">Default Exchange Rate (KHR per USD)</label>
                <input type="number" value={defaultRate} onChange={(e) => setDefaultRate(Number(e.target.value))} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 tabular-nums text-[#1e2547] focus:outline-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4b5378]">Order Tracking Rate Limit (req/min)</label>
                <input type="number" value={rateLimitPerMin} onChange={(e) => setRateLimitPerMin(Number(e.target.value))} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 tabular-nums text-[#1e2547] focus:outline-none" />
              </div>
              <button
                type="button"
                onClick={() => pushToast('success', 'Global system settings updated.')}
                className="soft-btn-primary rounded-full px-5 py-2.5 text-xs font-semibold"
              >
                Save System Settings
              </button>
            </div>
          )}

          {activeTab === 'adminLogs' && (
            <div className="soft-card overflow-hidden">
              <div className="border-b border-[#eef0ff] px-5 py-3.5 text-sm font-bold text-[#1e2547]">Immutable Admin Audit Logs</div>
              <div className="divide-y divide-[#eef0ff] text-xs">
                {adminLogs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between p-4">
                    <div>
                      <span className="font-mono font-bold text-[#1e2547]">{log.action}</span>
                      <span className="ml-2 text-[#4b5378]">{log.details}</span>
                      <div className="text-[#8d95b5]">Actor: {log.actorName} · Target: {log.targetType}/{log.targetId}</div>
                    </div>
                    <span className="text-[#8d95b5]">{formatDate(log.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {editingShop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/45 backdrop-blur-xs p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = updateShopAdmin(editingShop.id, {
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
              <button type="submit" className="soft-btn-primary rounded-full px-5 py-2 font-bold">
                Save Shop Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
