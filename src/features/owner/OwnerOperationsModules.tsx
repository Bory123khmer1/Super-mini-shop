import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Plus,
  Printer,
  QrCode,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {EmptyState, StatusLabel} from '../../components/common/UIPrimitives';
import {useTranslation} from '../../i18n';
import {normalizeAdminLink} from '../../lib/orderLink';
import {readValidatedImageFile, sanitizeSafeHref, sanitizeSafeImageSrc} from '../../lib/sanitize';
import {useApp} from '../../stores/AppContext';
import type {Locale, Shop, ShopTypeSlug, StockMovement} from '../../types';

export const OwnerCategoriesModule: React.FC<{shop: Shop}> = ({shop}) => {
  const {pick} = useTranslation();
  const {categories, saveCategory, deleteCategory} = useApp();
  const [nameKm, setNameKm] = useState('');
  const [nameEn, setNameEn] = useState('');
  const shopCategories = categories.filter((c) => c.shopId === shop.id);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameKm.trim() || !nameEn.trim()) return;
    saveCategory({
      id: `cat-${Date.now()}`,
      shopId: shop.id,
      name: {km: nameKm.trim(), en: nameEn.trim()},
      sortOrder: shopCategories.length + 1,
      active: true,
    });
    setNameKm('');
    setNameEn('');
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-[#1e2547]">Categories</h2>
      <form onSubmit={handleAdd} className="soft-card grid grid-cols-1 sm:grid-cols-3 gap-3 p-4">
        <input value={nameKm} onChange={(e) => setNameKm(e.target.value)} placeholder="Category Name (Khmer)" className="rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" required />
        <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Category Name (English)" className="rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" required />
        <button type="submit" className="soft-btn-primary inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold">
          <Plus className="h-3.5 w-3.5" /> Add Category
        </button>
      </form>
      <div className="soft-card divide-y divide-[#eef0ff]">
        {shopCategories.map((c) => (
          <div key={c.id} className="flex items-center justify-between px-4 py-3.5 text-sm">
            <div>
              <span className="font-bold text-[#1e2547]">{pick(c.name)}</span>
              <span className="ml-2 text-xs text-[#8d95b5]">({c.name.km} / {c.name.en})</span>
            </div>
            <button type="button" onClick={() => deleteCategory(c.id)} className="text-[#8d95b5] hover:text-rose-600">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export const OwnerInventoryModule: React.FC<{shop: Shop}> = ({shop}) => {
  const {pick, formatDate} = useTranslation();
  const {products, stockMovements, adjustStock, isOnline, pushToast} = useApp();
  const [selectedProdId, setSelectedProdId] = useState('');
  const [delta, setDelta] = useState(5);
  const [reason, setReason] = useState('Restock batch');

  const shopProducts = useMemo(() => products.filter((p) => p.shopId === shop.id), [products, shop.id]);
  const shopMovements = useMemo(
    () => stockMovements.filter((m) => m.shopId === shop.id),
    [stockMovements, shop.id],
  );

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedProdId || shopProducts[0]?.id;
    if (!targetId) return;
    const mType: StockMovement['movementType'] = delta >= 0 ? 'adjustment_in' : 'adjustment_out';
    const res = await adjustStock({
      shopId: shop.id,
      productId: targetId,
      delta,
      movementType: mType,
      reference: reason || 'Manual Adjustment',
    });
    if (!res.ok) pushToast('error', res.error || 'Adjustment blocked.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#1e2547]">Inventory & Stock Movements</h2>
        <p className="text-xs text-[#7880a0]">
          Server-authoritative stock ledger · Prevents accidental negative inventory · Requires online connection
        </p>
      </div>

      <form onSubmit={handleAdjust} className="soft-card grid grid-cols-1 sm:grid-cols-4 gap-3 p-4">
        <select
          value={selectedProdId || shopProducts[0]?.id || ''}
          onChange={(e) => setSelectedProdId(e.target.value)}
          className="rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
        >
          {shopProducts.map((p) => (
            <option key={p.id} value={p.id}>
              {pick(p.name)} (Stock: {p.stock})
            </option>
          ))}
        </select>
        <input
          type="number"
          value={delta}
          onChange={(e) => setDelta(Number(e.target.value))}
          placeholder="Qty (+ / -)"
          className="rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm tabular-nums text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
        />
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Reference / Note"
          className="rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
        />
        <button
          type="submit"
          disabled={!isOnline}
          className="soft-btn-primary rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-40"
        >
          Apply Stock Change
        </button>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="soft-card overflow-hidden">
          <div className="border-b border-[#eef0ff] px-5 py-3.5 text-sm font-bold text-[#1e2547]">
            Current Stock & Alerts
          </div>
          <div className="divide-y divide-[#eef0ff]">
            {shopProducts.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-5 py-3.5 text-sm">
                <div>
                  <div className="font-bold text-[#1e2547]">{pick(p.name)}</div>
                  <div className="text-xs text-[#7880a0]">SKU: {p.sku} · Alert ≤ {p.lowStockThreshold}</div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="font-bold text-[#1e2547]">{p.stock} units</div>
                  <StatusLabel
                    tone={p.stock === 0 ? 'red' : p.stock <= p.lowStockThreshold ? 'amber' : 'emerald'}
                    label={p.stock === 0 ? 'Out of Stock' : p.stock <= p.lowStockThreshold ? 'Low Stock' : 'Healthy'}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="soft-card overflow-hidden">
          <div className="border-b border-[#eef0ff] px-5 py-3.5 text-sm font-bold text-[#1e2547]">
            Stock Movement Audit Ledger
          </div>
          <div className="divide-y divide-[#eef0ff] max-h-96 overflow-y-auto">
            {shopMovements.map((m) => (
              <div key={m.id} className="flex items-center justify-between px-5 py-3.5 text-xs">
                <div>
                  <div className="font-bold text-[#1e2547]">{m.productName}</div>
                  <div className="text-[#7880a0]">
                    {m.movementType} · Ref: {m.reference} · By {m.createdBy}
                  </div>
                  <div className="text-[#8d95b5]">{formatDate(m.createdAt)}</div>
                </div>
                <span className={`font-mono font-bold tabular-nums ${m.quantity >= 0 ? 'text-[#544ee8]' : 'text-rose-600'}`}>
                  {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const OwnerCustomersModule: React.FC<{shop: Shop}> = ({shop}) => {
  const app = useApp();
  const i18n = useTranslation();
  const list = app.customers.filter((c) => c.shopId === shop.id);

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-[#1e2547]">Customers</h2>
      {list.length === 0 ? (
        <EmptyState title="No customers yet" description="Customers who place guest orders appear here automatically." />
      ) : (
        <div className="soft-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#eef0ff] bg-[#f7f8ff] text-xs font-bold text-[#7880a0]">
              <tr>
                <th className="p-3.5">Customer</th>
                <th className="p-3.5">Phone</th>
                <th className="p-3.5">Area</th>
                <th className="p-3.5 text-right">Orders</th>
                <th className="p-3.5 text-right">Total Spent</th>
                <th className="p-3.5">Last Order</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef0ff]">
              {list.map((c) => (
                <tr key={c.id} className="hover:bg-[#f7f8ff]/80">
                  <td className="p-3.5 font-bold text-[#1e2547]">{c.name}</td>
                  <td className="p-3.5 font-mono text-xs text-[#7880a0]">{c.phone}</td>
                  <td className="p-3.5 text-xs text-[#7880a0]">{c.district}, {c.province}</td>
                  <td className="p-3.5 text-right tabular-nums font-semibold text-[#1e2547]">{c.ordersCount}</td>
                  <td className="p-3.5 text-right font-bold tabular-nums text-[#544ee8]">
                    {i18n.formatDualPrice(c.totalSpent, shop.currency, shop.exchangeRate).primary}
                  </td>
                  <td className="p-3.5 text-xs text-[#7880a0]">{i18n.formatDate(c.lastOrderAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const OwnerShippingModule: React.FC<{shop: Shop}> = ({shop}) => {
  const {shippingMethods, deliveryZones, saveDeliveryZone} = useApp();
  const {pick} = useTranslation();
  const [province, setProvince] = useState('Phnom Penh');
  const [district, setDistrict] = useState('');
  const [fee, setFee] = useState(1.5);

  const methods = shippingMethods.filter((m) => m.shopId === shop.id);
  const zones = deliveryZones.filter((z) => z.shopId === shop.id);

  const addZone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!district.trim()) return;
    saveDeliveryZone({
      id: `dz-${Date.now()}`,
      shopId: shop.id,
      province,
      district: district.trim(),
      fee,
      estimatedTime: 'Same day',
      active: true,
    });
    setDistrict('');
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-[#1e2547]">Shipping Methods & Delivery Zones</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="soft-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#1e2547]">Active Shipping Methods</h3>
          {methods.map((m) => (
            <div key={m.id} className="flex items-center justify-between rounded-2xl bg-[#f4f6ff] p-3.5 text-xs">
              <div>
                <div className="font-bold text-[#1e2547]">{pick(m.name)}</div>
                <div className="text-[#7880a0]">{m.notes}</div>
              </div>
              <span className="font-mono font-bold tabular-nums text-[#544ee8]">${m.baseFee.toFixed(2)}</span>
            </div>
          ))}
        </div>

        <div className="soft-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#1e2547]">Delivery Zones</h3>
          <form onSubmit={addZone} className="grid grid-cols-3 gap-2">
            <input value={province} onChange={(e) => setProvince(e.target.value)} placeholder="Province" className="rounded-xl bg-[#f4f6ff] px-2.5 py-2 text-xs text-[#1e2547] focus:outline-none" />
            <input value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="District" className="rounded-xl bg-[#f4f6ff] px-2.5 py-2 text-xs text-[#1e2547] focus:outline-none" />
            <div className="flex gap-1.5">
              <input type="number" step="0.25" value={fee} onChange={(e) => setFee(Number(e.target.value))} className="w-16 rounded-xl bg-[#f4f6ff] px-2 py-2 text-xs tabular-nums text-[#1e2547] focus:outline-none" />
              <button type="submit" className="soft-btn-primary flex-1 rounded-full px-3 py-1.5 text-xs font-semibold">Add</button>
            </div>
          </form>
          <div className="divide-y divide-[#eef0ff] text-xs">
            {zones.map((z) => (
              <div key={z.id} className="flex items-center justify-between py-2.5">
                <span className="text-[#4b5378]">{z.district}, {z.province} · {z.estimatedTime}</span>
                <span className="font-mono font-bold tabular-nums text-[#1e2547]">${z.fee.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const OwnerMarketingModule: React.FC<{shop: Shop; mode: 'coupons' | 'banners'}> = ({shop, mode}) => {
  const {coupons, banners, saveCoupon, saveBanner} = useApp();
  const {pick} = useTranslation();
  const [code, setCode] = useState('');
  const [val, setVal] = useState(10);
  const [type, setType] = useState<'percentage' | 'fixed'>('percentage');

  const [bannerTitle, setBannerTitle] = useState('');

  if (mode === 'coupons') {
    const list = coupons.filter((c) => c.shopId === shop.id);
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-[#1e2547]">Coupons & Discount Codes</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!code.trim()) return;
            saveCoupon({
              id: `cp-${Date.now()}`,
              shopId: shop.id,
              code: code.trim().toUpperCase(),
              discountType: type,
              discountValue: val,
              minOrderAmount: 5,
              maxUses: 100,
              usedCount: 0,
              expiresAt: '2027-12-31T23:59:59Z',
              active: true,
            });
            setCode('');
          }}
          className="soft-card grid grid-cols-1 sm:grid-cols-4 gap-3 p-4"
        >
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="COUPON CODE" className="rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm font-mono uppercase text-[#1e2547] focus:outline-none" />
          <select value={type} onChange={(e) => setType(e.target.value as 'percentage' | 'fixed')} className="rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none">
            <option value="percentage">Percentage (%)</option>
            <option value="fixed">Fixed USD ($)</option>
          </select>
          <input type="number" value={val} onChange={(e) => setVal(Number(e.target.value))} className="rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm tabular-nums text-[#1e2547] focus:outline-none" />
          <button type="submit" className="soft-btn-primary rounded-full px-4 py-2 text-xs font-semibold">Create Coupon</button>
        </form>
        <div className="soft-card divide-y divide-[#eef0ff]">
          {list.map((c) => (
            <div key={c.id} className="flex items-center justify-between p-4 text-sm">
              <div>
                <span className="font-mono font-bold text-[#1e2547]">{c.code}</span>
                <span className="ml-3 text-xs text-[#7880a0]">
                  {c.discountType === 'percentage' ? `${c.discountValue}% off` : `$${c.discountValue} off`} · Min ${c.minOrderAmount}
                </span>
              </div>
              <span className="text-xs font-semibold tabular-nums text-[#544ee8]">{c.usedCount} / {c.maxUses} used</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const shopBanners = banners.filter((b) => b.shopId === shop.id);
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-[#1e2547]">Promotional Banners</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!bannerTitle.trim()) return;
          saveBanner({
            id: `ban-${Date.now()}`,
            shopId: shop.id,
            title: {km: bannerTitle.trim(), en: bannerTitle.trim()},
            subtitle: {km: 'ប្រូម៉ូសិនពិសេសប្រចាំសប្តាហ៍', en: 'Limited seasonal shop promotion'},
            imageUrl: '/src/assets/images/shop_banner_coffee_1796879853773.jpg',
            ctaLabel: {km: 'ទិញឥឡូវ', en: 'Shop Now'},
            active: true,
            sortOrder: shopBanners.length + 1,
          });
          setBannerTitle('');
        }}
        className="soft-card flex gap-3 p-4"
      >
        <input value={bannerTitle} onChange={(e) => setBannerTitle(e.target.value)} placeholder="New banner headline..." className="flex-1 rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none" />
        <button type="submit" className="soft-btn-primary rounded-full px-5 py-2 text-xs font-semibold">Add Banner</button>
      </form>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {shopBanners.map((b) => (
          <div key={b.id} className="soft-card p-5">
            <div className="text-sm font-bold text-[#1e2547]">{pick(b.title)}</div>
            <div className="mt-1 text-xs text-[#7880a0]">{pick(b.subtitle)}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const OwnerReportsAndLinkModule: React.FC<{
  shop: Shop;
  section: 'reports' | 'shopLink' | 'subscription' | 'settings' | 'myShop' | 'support';
}> = ({shop, section}) => {
  const {
    orders,
    products,
    shopTypes,
    plans,
    subscriptions,
    platformPayments,
    tickets,
    systemSettings,
    updateShop,
    changeOwnerPassword,
    ownerRecoveryCode,
    submitSubscriptionPayment,
    addSupportTicket,
    setActiveStoreSlug,
    setWorkspace,
    pushToast,
  } = useApp();
  const {locale, pick, formatDualPrice, formatDate} = useTranslation();
  const isKm = locale === 'km';

  const [shopTypeSlug, setShopTypeSlug] = useState<ShopTypeSlug>(shop.shopTypeSlug);
  const [nameKm, setNameKm] = useState(shop.name.km);
  const [nameEn, setNameEn] = useState(shop.name.en);
  const [descKm, setDescKm] = useState(shop.description.km);
  const [descEn, setDescEn] = useState(shop.description.en);
  const [logoText, setLogoText] = useState(shop.logoText);
  const [bannerUrl, setBannerUrl] = useState(shop.bannerUrl || '');
  const [defaultLanguage, setDefaultLanguage] = useState<Locale>(shop.defaultLanguage);
  const [phone, setPhone] = useState(shop.phone);
  const [telegramHandle, setTelegramHandle] = useState(shop.telegramHandle);
  const [address, setAddress] = useState(shop.address);
  const [slugInput, setSlugInput] = useState(shop.slug);
  const [bankName, setBankName] = useState(shop.paymentQrBankName);
  const [accName, setAccName] = useState(shop.paymentQrAccountName);
  const [qrImageUrl, setQrImageUrl] = useState(shop.paymentQrImageUrl || '');
  const [adminOrderLink, setAdminOrderLink] = useState(
    shop.adminOrderLink || (shop.telegramHandle ? `https://t.me/${shop.telegramHandle.replace(/^@/, '')}` : ''),
  );
  const [codEnabled, setCodEnabled] = useState(shop.codEnabled);
  const [adminLinkEnabled, setAdminLinkEnabled] = useState(shop.adminLinkEnabled !== false);
  const [qrEnabled, setQrEnabled] = useState(shop.qrEnabled);
  const [autoSendTelegramOrderSummary, setAutoSendTelegramOrderSummary] = useState(
    shop.autoSendTelegramOrderSummary !== false,
  );
  const [rate, setRate] = useState(shop.exchangeRate);
  const [ticketSubj, setTicketSubj] = useState('');
  const [ticketMsg, setTicketMsg] = useState('');

  // Subscription upgrade receipt state
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    () => plans.find((p) => p.priceMonthly > 0)?.id || plans[0]?.id || 'plan-pro',
  );
  const [subReceiptData, setSubReceiptData] = useState('');
  const [subReceiptFileName, setSubReceiptFileName] = useState('');
  const [subTransferNote, setSubTransferNote] = useState('');
  const [submittingSub, setSubmittingSub] = useState(false);
  const [lastSubResult, setLastSubResult] = useState<{
    telegramNotified?: boolean;
    telegramFallbackUrl?: string;
    planName?: string;
  } | null>(null);

  // Owner Passcode Rotation state
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmNewPass, setConfirmNewPass] = useState('');
  const [passUpdating, setPassUpdating] = useState(false);

  // Telegram Mini App & Storefront QR Poster Generator state
  const [qrLinkTarget, setQrLinkTarget] = useState<'telegram' | 'web'>('telegram');
  const [miniAppShortName, setMiniAppShortName] = useState('');
  const [posterHeadline, setPosterHeadline] = useState(() => pick(shop.name));
  const [posterCallout, setPosterCallout] = useState(
    'ស្កេន QR ដើម្បីទិញទំនិញក្នុង Telegram · Scan to Shop Instantly',
  );
  const [posterAccent, setPosterAccent] = useState('#544ee8');
  const [posterQrSize, setPosterQrSize] = useState(200);
  const [posterShowContact, setPosterShowContact] = useState(true);

  useEffect(() => {
    setShopTypeSlug(shop.shopTypeSlug);
    setNameKm(shop.name.km);
    setNameEn(shop.name.en);
    setDescKm(shop.description.km);
    setDescEn(shop.description.en);
    setLogoText(shop.logoText);
    setBannerUrl(shop.bannerUrl || '');
    setDefaultLanguage(shop.defaultLanguage);
    setPhone(shop.phone);
    setTelegramHandle(shop.telegramHandle);
    setAddress(shop.address);
    setSlugInput(shop.slug);
    setBankName(shop.paymentQrBankName);
    setAccName(shop.paymentQrAccountName);
    setQrImageUrl(shop.paymentQrImageUrl || '');
    setAdminOrderLink(
      shop.adminOrderLink || (shop.telegramHandle ? `https://t.me/${shop.telegramHandle.replace(/^@/, '')}` : ''),
    );
    setCodEnabled(shop.codEnabled);
    setAdminLinkEnabled(shop.adminLinkEnabled !== false);
    setQrEnabled(shop.qrEnabled);
    setAutoSendTelegramOrderSummary(shop.autoSendTelegramOrderSummary !== false);
    setRate(shop.exchangeRate);
  }, [shop]);

  const handleQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await readValidatedImageFile(file);
    if (!res.ok) {
      pushToast('error', res.error);
    } else {
      setQrImageUrl(res.dataUrl);
    }
    e.target.value = '';
  };

  const shopOrders = useMemo(() => orders.filter((o) => o.shopId === shop.id), [orders, shop.id]);
  const shopProducts = useMemo(() => products.filter((p) => p.shopId === shop.id), [products, shop.id]);
  const totalRevenue = shopOrders.filter((o) => o.status !== 'Cancelled').reduce((s, o) => s + o.total, 0);
  const storefrontUrl = `${window.location.origin}/#/shop/${encodeURIComponent(shop.slug)}`;
  const cleanBotHandle =
    (systemSettings.botUsername || '@SuperMiniShopBot')
      .trim()
      .replace(/^https?:\/\/t\.me\//i, '')
      .replace(/^@/, '')
      .replace(/[^a-zA-Z0-9_]/g, '') || 'SuperMiniShopBot';
  const cleanShortApp = miniAppShortName.trim().replace(/[^a-zA-Z0-9_]/g, '');
  const telegramMiniAppUrl = cleanShortApp
    ? `https://t.me/${cleanBotHandle}/${cleanShortApp}?startapp=shop_${encodeURIComponent(shop.slug)}`
    : `https://t.me/${cleanBotHandle}?startapp=shop_${encodeURIComponent(shop.slug)}`;
  const activeShareUrl = qrLinkTarget === 'telegram' ? telegramMiniAppUrl : storefrontUrl;

  if (section === 'reports') {
    const byStatus = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map((st) => ({
      status: st,
      count: shopOrders.filter((o) => o.status === st).length,
    }));
    const paidSum = shopOrders.filter((o) => o.paymentStatus === 'Paid').reduce((s, o) => s + o.total, 0);
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-[#1e2547]">Shop Reports & Analytics</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="soft-card p-5">
            <div className="text-xs font-semibold text-[#7880a0]">Gross Order Volume</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[#1e2547]">
              {formatDualPrice(totalRevenue, shop.currency, shop.exchangeRate).primary}
            </div>
          </div>
          <div className="soft-card p-5">
            <div className="text-xs font-semibold text-[#7880a0]">Verified Paid Revenue</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-[#544ee8]">
              {formatDualPrice(paidSum, shop.currency, shop.exchangeRate).primary}
            </div>
          </div>
          <div className="soft-card p-5">
            <div className="text-xs font-semibold text-[#7880a0]">Low Stock Items</div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-amber-600">
              {shopProducts.filter((p) => p.stock <= p.lowStockThreshold).length}
            </div>
          </div>
        </div>

        <div className="soft-card p-5">
          <h3 className="text-sm font-bold text-[#1e2547] mb-3">Orders by Status</h3>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            {byStatus.map((row) => (
              <div key={row.status} className="rounded-2xl bg-[#f4f6ff] p-3 text-center">
                <div className="text-xs font-semibold text-[#7880a0]">{row.status}</div>
                <div className="mt-1 text-lg font-bold tabular-nums text-[#1e2547]">{row.count}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (section === 'shopLink') {
    const shareMessage = `${pick(shop.name)}\n${posterCallout}\n${activeShareUrl}`;
    const telegramShareHref = sanitizeSafeHref(
      `https://t.me/share/url?url=${encodeURIComponent(activeShareUrl)}&text=${encodeURIComponent(`${pick(shop.name)} — ${posterCallout}`)}`,
    );

    const downloadPosterPng = async () => {
      const svgEl = document.getElementById('owner-shop-qr');
      if (!svgEl) return;
      const svgMarkup = new XMLSerializer().serializeToString(svgEl);
      const svgBlob = new Blob([svgMarkup], {type: 'image/svg+xml;charset=utf-8'});
      const svgObjectUrl = URL.createObjectURL(svgBlob);

      try {
        const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new window.Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = svgObjectUrl;
        });

        const canvas = document.createElement('canvas');
        canvas.width = 900;
        canvas.height = 1180;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Soft lavender background
        ctx.fillStyle = '#eceffd';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // White rounded card
        const cardX = 64;
        const cardY = 64;
        const cardW = canvas.width - 128;
        const cardH = canvas.height - 128;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(cardX, cardY, cardW, cardH, 42);
        ctx.fill();

        // Top accent bar
        ctx.fillStyle = posterAccent;
        ctx.beginPath();
        ctx.roundRect(cardX, cardY, cardW, 180, [42, 42, 0, 0]);
        ctx.fill();

        // Badge label
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.roundRect(canvas.width / 2 - 140, cardY + 26, 280, 38, 19);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          qrLinkTarget === 'telegram' ? 'TELEGRAM MINI APP SHOP' : 'DIRECT WEB STOREFRONT',
          canvas.width / 2,
          cardY + 52,
        );

        // Shop headline
        ctx.font = 'bold 40px sans-serif';
        ctx.fillText((posterHeadline || pick(shop.name)).slice(0, 32), canvas.width / 2, cardY + 124);

        // Callout
        ctx.fillStyle = '#4b5378';
        ctx.font = '600 24px sans-serif';
        ctx.fillText(posterCallout.slice(0, 52), canvas.width / 2, cardY + 245);

        // QR Frame & QR SVG Image
        const qrBoxSize = 480;
        const qrBoxX = (canvas.width - qrBoxSize) / 2;
        const qrBoxY = cardY + 295;
        ctx.fillStyle = '#f7f8ff';
        ctx.beginPath();
        ctx.roundRect(qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 32);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(qrBoxX + 28, qrBoxY + 28, qrBoxSize - 56, qrBoxSize - 56, 20);
        ctx.fill();
        ctx.drawImage(qrImg, qrBoxX + 44, qrBoxY + 44, qrBoxSize - 88, qrBoxSize - 88);

        // Link pill
        ctx.fillStyle = '#f4f6ff';
        ctx.beginPath();
        ctx.roundRect(cardX + 48, qrBoxY + qrBoxSize + 36, cardW - 96, 68, 18);
        ctx.fill();
        ctx.fillStyle = posterAccent;
        ctx.font = 'bold 20px monospace';
        const shortDisplay =
          activeShareUrl.length > 52 ? `${activeShareUrl.slice(0, 49)}...` : activeShareUrl;
        ctx.fillText(shortDisplay, canvas.width / 2, qrBoxY + qrBoxSize + 77);

        // Contact footer
        if (posterShowContact) {
          ctx.fillStyle = '#7880a0';
          ctx.font = '600 22px sans-serif';
          ctx.fillText(
            `${shop.telegramHandle || ''}  ·  ${shop.phone || ''}`.trim(),
            canvas.width / 2,
            cardY + cardH - 52,
          );
        }

        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `${shop.slug}-${qrLinkTarget}-qr-poster.png`;
        link.click();
        pushToast('success', 'High-resolution QR poster PNG downloaded.');
      } finally {
        URL.revokeObjectURL(svgObjectUrl);
      }
    };

    const downloadQrSvg = () => {
      const svg = document.getElementById('owner-shop-qr');
      if (!svg) return;
      const blob = new Blob([svg.outerHTML], {type: 'image/svg+xml'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${shop.slug}-${qrLinkTarget}-qr.svg`;
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-[#1e2547]">
              Telegram Mini App & Shop QR Sharing Generator
            </h2>
            <p className="text-xs text-[#7880a0]">
              Generate, customize, print, or share your direct Telegram Mini App shop QR poster.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="soft-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <Printer className="h-3.5 w-3.5" /> Print Poster
            </button>
            <button
              type="button"
              onClick={() => void downloadPosterPng()}
              className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" /> Download PNG Poster
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Panel */}
          <div className="no-print lg:col-span-6 soft-card p-5 sm:p-6 space-y-5 text-xs">
            {/* Link Target Switch */}
            <div className="space-y-2">
              <div className="font-bold text-[#1e2547]">QR Destination Link</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setQrLinkTarget('telegram')}
                  className={`flex items-center gap-2.5 rounded-2xl p-3 text-left transition-all ${
                    qrLinkTarget === 'telegram'
                      ? 'bg-[#eef0ff] ring-2 ring-[#544ee8]'
                      : 'bg-[#f7f8ff] hover:bg-[#eef0ff]/60'
                  }`}
                >
                  <span className="soft-icon-tile-solid p-2 shrink-0">
                    <Smartphone className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="font-bold text-[#1e2547]">Telegram Mini App</div>
                    <div className="text-[11px] text-[#7880a0]">Direct startapp shop link</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setQrLinkTarget('web')}
                  className={`flex items-center gap-2.5 rounded-2xl p-3 text-left transition-all ${
                    qrLinkTarget === 'web'
                      ? 'bg-[#eef0ff] ring-2 ring-[#544ee8]'
                      : 'bg-[#f7f8ff] hover:bg-[#eef0ff]/60'
                  }`}
                >
                  <span className="soft-icon-tile p-2 shrink-0">
                    <Store className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="font-bold text-[#1e2547]">Direct Web Shop</div>
                    <div className="text-[11px] text-[#7880a0]">Browser storefront URL</div>
                  </div>
                </button>
              </div>
            </div>

            {qrLinkTarget === 'telegram' && (
              <div className="rounded-2xl bg-[#f7f8ff] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#1e2547]">Telegram Bot Configuration</span>
                  <span className="font-mono font-semibold text-[#544ee8]">@{cleanBotHandle}</span>
                </div>
                <div>
                  <label className="block font-semibold text-[#4b5378]">
                    Mini App Short Name (optional — BotFather /newapp)
                  </label>
                  <input
                    value={miniAppShortName}
                    onChange={(e) => setMiniAppShortName(e.target.value)}
                    placeholder="Leave blank for main bot (?startapp=...) or enter e.g. shop"
                    className="mt-1 w-full rounded-xl bg-white px-3 py-2 font-mono text-xs text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                  />
                </div>
              </div>
            )}

            {/* Active Share URL + Actions */}
            <div className="space-y-2">
              <label className="block font-bold text-[#1e2547]">Generated Direct Shop Link</label>
              <div className="rounded-xl bg-[#f4f6ff] p-3 font-mono text-[11px] text-[#544ee8] break-all">
                {activeShareUrl}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeShareUrl);
                    pushToast('success', 'Direct shop link copied to clipboard.');
                  }}
                  className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-semibold"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy Link
                </button>
                {telegramShareHref !== '#' && (
                  <a
                    href={telegramShareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      navigator.clipboard?.writeText(shareMessage);
                      pushToast('success', 'Opening Telegram share dialog.');
                    }}
                    className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-semibold"
                  >
                    <Send className="h-3.5 w-3.5 text-[#544ee8]" /> Share on Telegram
                  </a>
                )}
                <button
                  type="button"
                  onClick={downloadQrSvg}
                  className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-semibold"
                >
                  <QrCode className="h-3.5 w-3.5" /> Save SVG
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.location.hash = `#/shop/${encodeURIComponent(shop.slug)}`;
                    setActiveStoreSlug(shop.slug);
                    setWorkspace('storefront');
                  }}
                  className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 font-semibold"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Preview Shop
                </button>
              </div>
            </div>

            {/* Poster Customization */}
            <div className="space-y-3 border-t border-[#eef0ff] pt-4">
              <div className="font-bold text-[#1e2547] flex items-center gap-1.5">
                <Share2 className="h-3.5 w-3.5 text-[#544ee8]" /> Customize Printable QR Poster
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Poster Shop Title</label>
                <input
                  value={posterHeadline}
                  onChange={(e) => setPosterHeadline(e.target.value)}
                  maxLength={60}
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4b5378]">Scan Instruction / Callout</label>
                <input
                  value={posterCallout}
                  onChange={(e) => setPosterCallout(e.target.value)}
                  maxLength={90}
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-xs text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div>
                  <label className="block font-semibold text-[#4b5378] mb-1.5">Theme Color</label>
                  <div className="flex items-center gap-2">
                    {['#544ee8', '#1e2547', '#0f766e', '#b91c1c'].map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setPosterAccent(hex)}
                        aria-label={`Select theme ${hex}`}
                        className={`h-7 w-7 rounded-full transition-transform ${
                          posterAccent === hex ? 'ring-2 ring-offset-2 ring-[#544ee8] scale-110' : ''
                        }`}
                        style={{backgroundColor: hex}}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-[#4b5378] mb-1">
                    QR Code Size ({posterQrSize}px)
                  </label>
                  <input
                    type="range"
                    min={160}
                    max={240}
                    step={10}
                    value={posterQrSize}
                    onChange={(e) => setPosterQrSize(Number(e.target.value))}
                    className="soft-slider w-full"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={posterShowContact}
                  onChange={(e) => setPosterShowContact(e.target.checked)}
                  className="accent-[#544ee8]"
                />
                <span className="font-semibold text-[#4b5378]">
                  Show Telegram handle & phone on printed card
                </span>
              </label>
            </div>
          </div>

          {/* Printable QR Poster Preview */}
          <div className="lg:col-span-6 flex justify-center">
            <div className="printable-qr-poster soft-card w-full max-w-md overflow-hidden bg-white text-center">
              <div className="px-6 py-6 text-white" style={{backgroundColor: posterAccent}}>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[10px] font-bold uppercase tracking-wider">
                  <Smartphone className="h-3 w-3" />
                  {qrLinkTarget === 'telegram' ? 'Telegram Mini App Shop' : 'Official Online Shop'}
                </div>
                <h3 className="mt-3 text-xl font-bold tracking-tight">
                  {posterHeadline || pick(shop.name)}
                </h3>
                <p className="mt-1 text-xs opacity-90">
                  /{shop.slug} · {shop.currency}
                </p>
              </div>

              <div className="p-6 sm:p-7 space-y-5">
                <p className="text-xs sm:text-sm font-semibold text-[#4b5378] leading-relaxed">
                  {posterCallout}
                </p>

                <div className="inline-flex rounded-3xl bg-[#f4f6ff] p-4">
                  <div className="rounded-2xl bg-white p-3 shadow-xs">
                    <QRCodeSVG
                      id="owner-shop-qr"
                      value={activeShareUrl}
                      size={posterQrSize}
                      bgColor="#FFFFFF"
                      fgColor="#1E2547"
                      level="M"
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-[#f4f6ff] px-3 py-2 font-mono text-[11px] font-semibold break-all" style={{color: posterAccent}}>
                  {activeShareUrl}
                </div>

                {posterShowContact && (
                  <div className="border-t border-[#eef0ff] pt-3 text-xs font-medium text-[#7880a0] flex flex-wrap items-center justify-center gap-3">
                    {shop.telegramHandle && <span>Telegram: {shop.telegramHandle}</span>}
                    {shop.phone && <span>Tel: {shop.phone}</span>}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'subscription') {
    const sub = subscriptions.find((s) => s.shopId === shop.id);
    const currentPlan = plans.find((p) => p.id === sub?.planId) || plans[0];
    const paidPlans = plans.filter((p) => p.priceMonthly > 0);
    const activeSelectedPlan =
      paidPlans.find((p) => p.id === selectedPlanId) || paidPlans[0] || currentPlan;
    const history = platformPayments.filter((pp) => pp.shopId === shop.id);
    const safeSubReceipt = sanitizeSafeImageSrc(subReceiptData);
    const safePlatformQr = sanitizeSafeImageSrc(systemSettings.platformQrImageUrl);
    const endsMs = sub ? Date.parse(sub.endsAt) : NaN;
    const daysLeft = Number.isFinite(endsMs)
      ? Math.max(0, Math.ceil((endsMs - Date.now()) / 86_400_000))
      : 0;
    const isExpired =
      shop.disabledReason === 'subscription_expired' ||
      sub?.status === 'expired' ||
      (Number.isFinite(endsMs) && endsMs <= Date.now());
    const isShopClosed = shop.status !== 'active';
    const isTrial = Boolean(sub?.isTrial || currentPlan?.priceMonthly === 0);
    const trialDays = systemSettings.freeTrialDays || 14;
    const selectedPlanDual = activeSelectedPlan
      ? formatDualPrice(activeSelectedPlan.priceMonthly, 'USD', systemSettings.defaultExchangeRate || shop.exchangeRate)
      : {primary: '$0.00', secondary: '0 ៛'};
    const fallbackTgHref = sanitizeSafeHref(lastSubResult?.telegramFallbackUrl);

    return (
      <div className="space-y-6">
        {/* Header & Shop Auto-Close / 14-Day Trial Status */}
        <div className="soft-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-extrabold text-[#1e2547]">
                  {isKm ? 'គម្រោងសេវា & បង់ប្រាក់ទៅ Super Admin' : 'Platform Subscription & QR Payment'}
                </h2>
                <StatusLabel
                  tone={isShopClosed ? 'red' : isTrial ? 'amber' : 'emerald'}
                  label={
                    isShopClosed
                      ? isKm
                        ? 'ហាងបានបិទដោយស្វ័យប្រវត្តិ'
                        : 'Auto-Closed'
                      : isTrial
                        ? isKm
                          ? `សាកល្បងឥតគិតថ្លៃ ${trialDays} ថ្ងៃ`
                          : `${trialDays}-Day Free Trial`
                        : isKm
                          ? 'កំពុងដំណើរការ'
                          : 'Active Paid Plan'
                  }
                />
              </div>
              <p className="text-xs text-[#6c7496]">
                {isKm
                  ? `គណនីហាងថ្មីទទួលបានសាកល្បងឥតគិតថ្លៃ ${trialDays} ថ្ងៃ។ ពេលគម្រោងសេវាផុតកំណត់ ហាងនឹងត្រូវបិទដោយស្វ័យប្រវត្តិ ហើយបើកដំណើរការវិញភ្លាមៗពេល Super Admin អនុម័តការបង់ប្រាក់។`
                  : `New shops receive a ${trialDays}-day free trial. When your trial or plan expires, your storefront auto-closes and reopens immediately once Super Admin approves your payment.`}
              </p>
            </div>
            <div className="rounded-2xl bg-[#f4f6ff] px-4 py-3 text-right tabular-nums shrink-0">
              <div className="text-[11px] font-semibold text-[#6c7496]">
                {isKm ? 'គម្រោងបច្ចុប្បន្ន' : 'Current Plan'}
              </div>
              <div className="text-sm font-bold text-[#1e2547]">
                {currentPlan ? pick(currentPlan.name) : '—'}
              </div>
              <div className={`mt-0.5 inline-flex items-center gap-1 text-xs font-bold ${isExpired ? 'text-rose-600' : 'text-[#544ee8]'}`}>
                <Clock className="h-3.5 w-3.5" />
                {isExpired
                  ? isKm
                    ? 'ផុតកំណត់ហើយ (០ ថ្ងៃ)'
                    : 'Expired (0 days left)'
                  : isKm
                    ? `នៅសល់ ${daysLeft} ថ្ងៃ · ដល់ ${sub ? formatDate(sub.endsAt) : '—'}`
                    : `${daysLeft} days left · Ends ${sub ? formatDate(sub.endsAt) : '—'}`}
              </div>
            </div>
          </div>

          {isShopClosed && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-900">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
              <span>
                {isKm
                  ? 'ហាងសាធារណៈរបស់អ្នកកំពុងបិទមិនឱ្យអតិថិជនបញ្ជាទិញបានទេ។ សូមជ្រើសរើសគម្រោង ស្កេន QR ខាងក្រោម រួចបង្ហោះវិក្កយបត្រដើម្បីបើកហាងឡើងវិញ។'
                  : 'Your public storefront is currently closed to new orders. Select a plan, scan the QR below, and upload your payment receipt to reopen your shop.'}
              </span>
            </div>
          )}
        </div>

        {/* Step 1: Select Subscription Plan */}
        <div className="space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-[#6c7496]">
            {isKm ? 'ជំហានទី ១ · ជ្រើសរើសគម្រោងសេវា' : 'Step 1 · Choose Subscription Plan'}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {plans.map((pl) => {
              const isFree = pl.priceMonthly <= 0;
              const isSelected = !isFree && activeSelectedPlan?.id === pl.id;
              const isCurrent = pl.id === currentPlan?.id && !isExpired;
              const planDual = formatDualPrice(
                pl.priceMonthly,
                'USD',
                systemSettings.defaultExchangeRate || shop.exchangeRate,
              );
              return (
                <button
                  key={pl.id}
                  type="button"
                  disabled={isFree}
                  onClick={() => {
                    if (!isFree) setSelectedPlanId(pl.id);
                  }}
                  className={`soft-card p-5 text-left flex flex-col justify-between transition-all ${
                    isSelected
                      ? 'ring-2 ring-[#544ee8] bg-[#f8f9ff]'
                      : isFree
                        ? 'opacity-80 cursor-default'
                        : 'hover:-translate-y-0.5'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#1e2547]">{pick(pl.name)}</span>
                      {isSelected && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#544ee8]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {isKm ? 'បានជ្រើស' : 'Selected'}
                        </span>
                      )}
                      {!isSelected && isCurrent && (
                        <span className="text-[11px] font-semibold text-emerald-700">
                          {isKm ? 'កំពុងប្រើ' : 'Current'}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 text-2xl font-extrabold tabular-nums text-[#544ee8]">
                      {isFree ? (
                        <>
                          $0
                          <span className="text-xs font-semibold text-[#7880a0]">
                            {' '}
                            / {trialDays} {isKm ? 'ថ្ងៃ' : 'days'}
                          </span>
                        </>
                      ) : (
                        <>
                          {planDual.primary}
                          <span className="text-xs font-normal text-[#7880a0]">
                            /{isKm ? 'ខែ' : 'mo'}
                          </span>
                        </>
                      )}
                    </div>
                    {!isFree && (
                      <div className="text-[11px] font-medium text-[#7880a0] tabular-nums">
                        ≈ {planDual.secondary} · +30 {isKm ? 'ថ្ងៃ' : 'days'}
                      </div>
                    )}
                    <p className="mt-2.5 text-xs text-[#4b5378] leading-relaxed">{pick(pl.description)}</p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#eef0ff] flex items-center justify-between text-xs">
                    <span className="text-[#7880a0] tabular-nums">
                      {isKm ? `ដាក់ទំនិញបាន ${pl.productLimit} មុខ` : `Up to ${pl.productLimit} products`}
                    </span>
                    {!isFree && (
                      <span className="font-bold text-[#544ee8]">
                        {isSelected ? (isKm ? 'ជ្រើសរួច' : 'Selected') : isKm ? 'ជ្រើសគម្រោង →' : 'Select →'}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Platform QR Image ON TOP + Upload Receipt DIRECTLY BELOW */}
        {activeSelectedPlan && activeSelectedPlan.priceMonthly > 0 && (
          <div className="soft-card p-5 sm:p-6 max-w-2xl mx-auto space-y-6">
            <div className="text-center space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-[#544ee8]">
                {isKm ? 'ជំហានទី ២ · ស្កេន QR បង់ប្រាក់ទៅ Super Admin' : 'Step 2 · Scan Platform QR to Pay Super Admin'}
              </div>
              <h3 className="text-lg font-extrabold text-[#1e2547]">
                {pick(activeSelectedPlan.name)} —{' '}
                <span className="text-[#544ee8] tabular-nums">
                  {selectedPlanDual.primary} ({selectedPlanDual.secondary})
                </span>
              </h3>
              <p className="text-xs text-[#6c7496]">
                {isKm
                  ? 'ស្កេនរូប QR ខាងក្រោមដើម្បីផ្ទេរប្រាក់ រួចបង្ហោះរូបវិក្កយបត្រនៅផ្នែកខាងក្រោម QR នេះ។ ប្រព័ន្ធនឹងផ្ញើសារប្រាប់ Super Admin តាម Bot ភ្លាមៗ!'
                  : 'Scan the QR code below to transfer payment, then upload your receipt right underneath. Our Telegram Bot notifies Super Admin immediately.'}
              </p>
            </div>

            {/* Super Admin Payment QR Box */}
            <div className="rounded-3xl bg-[#f4f6ff] p-5 flex flex-col items-center text-center space-y-3">
              {safePlatformQr ? (
                <div className="rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-[#dfe3fb]">
                  <img
                    src={safePlatformQr}
                    alt="Super Admin Platform Payment QR"
                    className="h-60 w-60 sm:h-64 sm:w-64 object-contain rounded-xl"
                  />
                </div>
              ) : (
                <div className="flex h-52 w-52 flex-col items-center justify-center rounded-2xl bg-white text-xs text-[#7880a0] p-4 ring-1 ring-[#dfe3fb]">
                  <QrCode className="h-10 w-10 text-[#544ee8] mb-2" />
                  {isKm
                    ? 'Super Admin មិនទាន់បង្ហោះរូប QR នៅឡើយទេ'
                    : 'Super Admin has not uploaded a QR code yet'}
                </div>
              )}

              <div className="space-y-0.5 text-xs">
                <div className="text-sm font-extrabold text-[#1e2547]">
                  {systemSettings.platformQrBankName || 'ABA / Bakong KHQR'}
                </div>
                <div className="font-semibold text-[#4b5378]">
                  {systemSettings.platformQrAccountName || 'SUPER MINI SHOP PLATFORM'}
                </div>
                {systemSettings.platformQrAccountNumber && (
                  <div className="font-mono font-bold text-[#544ee8] pt-0.5">
                    {systemSettings.platformQrAccountNumber}
                  </div>
                )}
              </div>
            </div>

            {/* Directly Underneath QR: Upload Receipt & Notify Super Admin via Bot */}
            <div className="border-t border-[#eef0ff] pt-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#1e2547]">
                    {isKm ? 'បង្ហោះវិក្កយបត្របង់ប្រាក់ (Upload Receipt)' : 'Upload Payment Receipt'}
                  </div>
                  <p className="text-[#7880a0]">
                    {isKm
                      ? 'រូបភាពវិក្កយបត្រ PNG, JPG ឬ WebP (ទំហំអតិបរមា 2MB)'
                      : 'Upload transfer screenshot (PNG, JPG, or WebP · max 2MB)'}
                  </p>
                </div>
                <label className="soft-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2.5 font-semibold">
                  <Upload className="h-3.5 w-3.5 text-[#544ee8]" />
                  {safeSubReceipt
                    ? isKm
                      ? 'ប្ដូររូបវិក្កយបត្រ'
                      : 'Replace Receipt'
                    : isKm
                      ? 'ជ្រើសរូបវិក្កយបត្រ'
                      : 'Choose Receipt Image'}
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
                        setSubReceiptData(res.dataUrl);
                        setSubReceiptFileName(file.name);
                      }
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {safeSubReceipt && (
                <div className="flex items-center gap-3.5 rounded-2xl bg-[#f4f6ff] p-3">
                  <img
                    src={safeSubReceipt}
                    alt="Subscription receipt preview"
                    className="h-20 w-20 rounded-xl object-cover bg-white ring-1 ring-[#dfe3fb]"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-[#1e2547] truncate">
                      {subReceiptFileName || (isKm ? 'បានភ្ជាប់វិក្កយបត្រ' : 'Receipt attached')}
                    </div>
                    <div className="mt-0.5 text-[#544ee8] font-medium">
                      {isKm ? 'រួចរាល់សម្រាប់ផ្ញើជូន Super Admin' : 'Ready to submit to Super Admin'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSubReceiptData('');
                      setSubReceiptFileName('');
                    }}
                    className="text-rose-600 font-bold px-2 py-1"
                  >
                    {isKm ? 'លុប' : 'Remove'}
                  </button>
                </div>
              )}

              <div>
                <label className="block font-semibold text-[#4b5378]">
                  {isKm ? 'កំណត់ចំណាំ ឬលេខប្រតិបត្តិការ (ស្រេចចិត្ត)' : 'Transfer Note / Reference (Optional)'}
                </label>
                <input
                  value={subTransferNote}
                  onChange={(e) => setSubTransferNote(e.target.value)}
                  maxLength={240}
                  placeholder={isKm ? 'ឧ. ABA ឈ្មោះគណនី ឬលេខ Ref...' : 'e.g. ABA account name or ref number...'}
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#544ee8]/30"
                />
              </div>

              <button
                type="button"
                disabled={submittingSub || !safeSubReceipt}
                onClick={async () => {
                  if (!safeSubReceipt) {
                    pushToast(
                      'error',
                      isKm
                        ? 'សូមបង្ហោះរូបវិក្កយបត្របង់ប្រាក់ជាមុនសិន។'
                        : 'Please upload your payment receipt image first.',
                    );
                    return;
                  }
                  setSubmittingSub(true);
                  const res = await submitSubscriptionPayment(
                    shop.id,
                    activeSelectedPlan.id,
                    safeSubReceipt,
                    subTransferNote.trim() || undefined,
                  );
                  setSubmittingSub(false);
                  if (res.ok) {
                    setLastSubResult({
                      telegramNotified: res.telegramNotified,
                      telegramFallbackUrl: res.telegramFallbackUrl,
                      planName: pick(activeSelectedPlan.name),
                    });
                    setSubReceiptData('');
                    setSubReceiptFileName('');
                    setSubTransferNote('');
                  }
                }}
                className="soft-btn-primary w-full inline-flex items-center justify-center gap-2 rounded-full py-3 text-xs font-bold disabled:opacity-45"
              >
                <Send className="h-4 w-4" />
                {submittingSub
                  ? isKm
                    ? 'កំពុងផ្ញើវិក្កយបត្រ & ជូនដំណឹង Bot...'
                    : 'Submitting & Notifying Bot...'
                  : isKm
                    ? `ផ្ញើវិក្កយបត្រ (${selectedPlanDual.primary}) & ជូនដំណឹង Super Admin តាម Bot`
                    : `Submit Receipt (${selectedPlanDual.primary}) & Notify Super Admin`}
              </button>

              {lastSubResult && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2.5 text-emerald-900">
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" />
                    <div>
                      <div className="font-bold">
                        {isKm
                          ? `បានផ្ញើវិក្កយបត្រគម្រោង ${lastSubResult.planName || ''} រួចរាល់!`
                          : `Receipt submitted for ${lastSubResult.planName || 'plan'}!`}
                      </div>
                      <p className="mt-0.5 text-emerald-800">
                        {lastSubResult.telegramNotified
                          ? isKm
                            ? 'ប្រព័ន្ធបានផ្ញើសារ + រូបវិក្កយបត្រទៅ Super Admin តាម Telegram Bot ដោយស្វ័យប្រវត្តិរួចហើយ។ ពេលអនុម័ត ហាងនឹងបើកដំណើរការវិញភ្លាមៗ។'
                            : 'Telegram Bot automatically sent your receipt & shop details to Super Admin. Your shop will activate automatically upon approval.'
                          : isKm
                            ? 'វិក្កយបត្រត្រូវបានរក្សាទុកក្នុងប្រព័ន្ធ Super Admin រួចហើយ។ អ្នកក៏អាចចុចប៊ូតុងខាងក្រោមដើម្បីផ្ញើសារប្រាប់ Super Admin តាម Telegram ផ្ទាល់ផងដែរ។'
                            : 'Your receipt is queued in the Super Admin console. You can also notify Super Admin directly on Telegram below.'}
                      </p>
                    </div>
                  </div>
                  {fallbackTgHref && (
                    <a
                      href={fallbackTgHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800"
                    >
                      <Send className="h-3 w-3" />
                      {isKm ? 'ផ្ញើសារប្រាប់ Super Admin តាម Telegram' : 'Message Super Admin on Telegram'}
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 3: Payment History */}
        <div className="soft-card p-5">
          <h3 className="text-sm font-bold text-[#1e2547] mb-3">
            {isKm ? 'ប្រវត្តិការបង់ប្រាក់គម្រោងសេវា' : 'Subscription Payment History'}
          </h3>
          {history.length === 0 ? (
            <p className="text-xs text-[#7880a0]">
              {isKm ? 'មិនទាន់មានប្រវត្តិការផ្ញើវិក្កយបត្រនៅឡើយទេ។' : 'No subscription receipts submitted yet.'}
            </p>
          ) : (
            <div className="divide-y divide-[#eef0ff] text-xs">
              {history.map((h) => {
                const thumb = sanitizeSafeImageSrc(h.receiptPreview);
                return (
                  <div key={h.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {thumb && (
                        <img
                          src={thumb}
                          alt="Receipt"
                          className="h-11 w-11 rounded-xl object-cover bg-[#f4f6ff] ring-1 ring-[#dfe3fb] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-[#1e2547] truncate">
                          {h.planName} · <span className="tabular-nums text-[#544ee8]">${h.amount.toFixed(2)}</span>
                        </div>
                        <div className="text-[11px] text-[#7880a0]">
                          {formatDate(h.submittedAt)}
                          {h.telegramNotified ? (isKm ? ' · បានជូនដំណឹង Bot' : ' · Bot Alert Sent') : ''}
                          {h.note ? ` · ${h.note}` : ''}
                        </div>
                      </div>
                    </div>
                    <StatusLabel
                      tone={h.status === 'Paid' ? 'emerald' : h.status === 'Rejected' ? 'red' : 'amber'}
                      label={h.status}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (section === 'support') {
    const shopTickets = tickets.filter((t) => t.shopId === shop.id);
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold text-[#1e2547]">Help & Support Tickets</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!ticketSubj.trim() || !ticketMsg.trim()) return;
            addSupportTicket(shop.id, ticketSubj, ticketMsg);
            setTicketSubj('');
            setTicketMsg('');
          }}
          className="soft-card max-w-xl p-5 space-y-3"
        >
          <input value={ticketSubj} onChange={(e) => setTicketSubj(e.target.value)} placeholder="Subject" className="w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none" required />
          <textarea rows={3} value={ticketMsg} onChange={(e) => setTicketMsg(e.target.value)} placeholder="Describe your issue..." className="w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none" required />
          <button type="submit" className="soft-btn-primary rounded-full px-5 py-2.5 text-xs font-semibold">Submit Ticket</button>
        </form>
        <div className="space-y-3">
          {shopTickets.map((t) => (
            <div key={t.id} className="soft-card p-4 text-sm">
              <div className="flex justify-between">
                <span className="font-bold text-[#1e2547]">{t.subject}</span>
                <span className="text-xs font-semibold text-[#544ee8] capitalize">{t.status}</span>
              </div>
              <p className="mt-1 text-xs text-[#7880a0]">{t.message}</p>
              {t.reply && <p className="mt-2 rounded-xl bg-[#f4f6ff] p-2.5 text-xs text-[#4b5378]">Reply: {t.reply}</p>}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // myShop or settings
  const safeQrPreview = sanitizeSafeImageSrc(qrImageUrl);

  return (
    <div className="max-w-2xl space-y-6">
      <h2 className="text-xl font-bold text-[#1e2547]">
        {section === 'myShop' ? 'My Shop Profile & Status' : 'Shop Currency, Admin Link & Payment QR Settings'}
      </h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const res = await updateShop(shop.id, {
            shopTypeSlug,
            name: {km: nameKm, en: nameEn},
            description: {km: descKm, en: descEn},
            logoText: logoText.trim().slice(0, 3).toUpperCase() || shop.logoText,
            bannerUrl: bannerUrl.trim() || undefined,
            defaultLanguage,
            phone: phone.trim(),
            telegramHandle: telegramHandle.trim(),
            address: address.trim(),
            slug: slugInput,
            paymentQrBankName: bankName,
            paymentQrAccountName: accName,
            paymentQrImageUrl: qrImageUrl || undefined,
            adminOrderLink: adminOrderLink.trim() ? normalizeAdminLink(adminOrderLink) : undefined,
            codEnabled,
            adminLinkEnabled,
            qrEnabled,
            autoSendTelegramOrderSummary,
            exchangeRate: rate,
          });
          if (!res.ok && res.error) pushToast('error', res.error);
        }}
        className="soft-card p-6 space-y-5 text-sm"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Shop Type</label>
            <select
              value={shopTypeSlug}
              onChange={(e) => setShopTypeSlug(e.target.value as ShopTypeSlug)}
              className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
            >
              {shopTypes.map((st) => (
                <option key={st.id} value={st.slug}>
                  {pick(st.name)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Default Storefront Language</label>
            <select
              value={defaultLanguage}
              onChange={(e) => setDefaultLanguage(e.target.value as Locale)}
              className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
            >
              <option value="km">ភាសាខ្មែរ (Khmer)</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Shop Name (Khmer)</label>
            <input value={nameKm} onChange={(e) => setNameKm(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Shop Name (English)</label>
            <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Description (Khmer)</label>
            <textarea rows={2} value={descKm} onChange={(e) => setDescKm(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-xs text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Description (English)</label>
            <textarea rows={2} value={descEn} onChange={(e) => setDescEn(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-xs text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Logo Monogram</label>
            <input maxLength={3} value={logoText} onChange={(e) => setLogoText(e.target.value.toUpperCase())} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 font-mono uppercase text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#4b5378]">Storefront Banner Image URL</label>
            <div className="mt-1 flex gap-2">
              <input value={bannerUrl} onChange={(e) => setBannerUrl(e.target.value)} placeholder="/src/assets/images/..." className="flex-1 rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-xs text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
              <label className="soft-btn-secondary inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold shrink-0">
                <Upload className="h-3.5 w-3.5" />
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
                      setBannerUrl(res.dataUrl);
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Phone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Telegram Handle</label>
            <input value={telegramHandle} onChange={(e) => setTelegramHandle(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Address</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#4b5378]">Unique Public Slug</label>
          <input value={slugInput} onChange={(e) => setSlugInput(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 font-mono text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Primary Currency</label>
            <select
              value={shop.currency}
              onChange={(e) => void updateShop(shop.id, {currency: e.target.value as Shop['currency']})}
              className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
            >
              <option value="USD">USD (Dual with KHR)</option>
              <option value="KHR">KHR (Dual with USD)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">KHR per 1 USD</label>
            <input type="number" value={rate} onChange={(e) => setRate(Number(e.target.value) || 4100)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 tabular-nums text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
          </div>
        </div>

        {/* Payment Methods & Admin Order Link */}
        <div className="rounded-2xl bg-[#f7f8ff] p-4 space-y-3">
          <div className="text-xs font-bold text-[#1e2547]">Checkout Payment Methods</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <label className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 cursor-pointer">
              <input type="checkbox" checked={codEnabled} onChange={(e) => setCodEnabled(e.target.checked)} className="accent-[#5b5fef]" />
              <span className="font-semibold text-[#1e2547]">ទិញផ្ទាល់ (Direct / COD)</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 cursor-pointer">
              <input type="checkbox" checked={adminLinkEnabled} onChange={(e) => setAdminLinkEnabled(e.target.checked)} className="accent-[#5b5fef]" />
              <span className="font-semibold text-[#1e2547]">ផ្ញើ Link ទៅ Admin</span>
            </label>
            <label className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 cursor-pointer">
              <input type="checkbox" checked={qrEnabled} onChange={(e) => setQrEnabled(e.target.checked)} className="accent-[#5b5fef]" />
              <span className="font-semibold text-[#1e2547]">QR Payment</span>
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">
              Admin Link for Orders (Telegram / Messenger / WhatsApp URL)
            </label>
            <input
              value={adminOrderLink}
              onChange={(e) => setAdminOrderLink(e.target.value)}
              placeholder="https://t.me/your_admin_username"
              className="mt-1 w-full rounded-xl bg-white px-3 py-2.5 text-xs font-mono text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
            />
            <p className="mt-1 text-[11px] text-[#7880a0]">
              Customers choosing "ផ្ញើ Link ទៅ Admin" get a live Order Items link to send directly to this URL.
            </p>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl bg-white px-3.5 py-3 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={autoSendTelegramOrderSummary}
              onChange={(e) => setAutoSendTelegramOrderSummary(e.target.checked)}
              className="mt-0.5 accent-[#5b5fef]"
            />
            <div>
              <div className="font-semibold text-[#1e2547]">
                Prepare instant Telegram direct payment link & item summary on new orders
              </div>
              <div className="text-[11px] text-[#7880a0]">
                Automatically generates a ready-to-send customer Telegram message with item breakdown and direct QR payment link whenever an order is created.
              </div>
            </div>
          </label>
        </div>

        {/* QR Payment Info & Admin QR Image Upload */}
        <div className="rounded-2xl bg-[#f7f8ff] p-4 space-y-3">
          <div className="text-xs font-bold text-[#1e2547]">QR Payment Image & Bank Details</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4b5378]">QR Bank / Wallet</label>
              <input value={bankName} onChange={(e) => setBankName(e.target.value)} className="mt-1 w-full rounded-xl bg-white px-3 py-2.5 text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4b5378]">QR Account Holder</label>
              <input value={accName} onChange={(e) => setAccName(e.target.value)} className="mt-1 w-full rounded-xl bg-white px-3 py-2.5 text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4b5378] mb-1.5">
              Upload Admin QR Image (KHQR / Bank QR Photo)
            </label>
            <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl bg-white p-3.5">
              <div className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-[#f4f6ff] flex items-center justify-center">
                {safeQrPreview ? (
                  <img src={safeQrPreview} alt="Shop QR" className="h-full w-full object-contain" />
                ) : (
                  <QrCode className="h-8 w-8 text-[#8d95b5]" />
                )}
              </div>
              <div className="flex-1 space-y-2 text-xs text-center sm:text-left">
                <p className="text-[#7880a0]">
                  Upload your ABA, Wing, ACLEDA, or Bakong KHQR image (PNG, JPG, WebP · max 2MB). Customers will scan this image during QR checkout and upload their receipt image.
                </p>
                <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                  <label className="soft-btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold">
                    <Upload className="h-3.5 w-3.5" />
                    {safeQrPreview ? 'Replace QR Image' : 'Upload QR Image'}
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleQrImageUpload} className="hidden" />
                  </label>
                  {safeQrPreview && (
                    <button
                      type="button"
                      onClick={() => setQrImageUrl('')}
                      className="soft-btn-secondary rounded-full px-3.5 py-1.5 text-xs font-semibold text-rose-600"
                    >
                      Remove Image
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => void updateShop(shop.id, {status: shop.status === 'active' ? 'disabled' : 'active'})}
            className="soft-btn-secondary rounded-full px-4 py-2 text-xs font-semibold"
          >
            {shop.status === 'active' ? 'Disable Storefront' : 'Enable Storefront'}
          </button>
          <button type="submit" className="soft-btn-primary rounded-full px-5 py-2.5 text-xs font-semibold">
            Save Changes
          </button>
        </div>
      </form>

      {/* Owner Access Passcode Security */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (newPass.trim().length < 6) {
            pushToast('error', 'New passcode must be at least 6 characters.');
            return;
          }
          if (newPass.trim() !== confirmNewPass.trim()) {
            pushToast('error', 'New passcode confirmation does not match.');
            return;
          }
          setPassUpdating(true);
          const res = await changeOwnerPassword(currentPass.trim(), newPass.trim());
          setPassUpdating(false);
          if (!res.ok) {
            pushToast('error', res.error || 'Could not update passcode.');
            return;
          }
          setCurrentPass('');
          setNewPass('');
          setConfirmNewPass('');
        }}
        className="soft-card p-6 space-y-4 text-xs"
      >
        <div className="flex items-center gap-2.5">
          <div className="soft-icon-tile p-2">
            <KeyRound className="h-4 w-4 text-[#544ee8]" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#1e2547]">Owner Access Passcode</h3>
            <p className="text-[#7880a0]">
              Update the scrypt-encrypted passcode used to sign into this Shop Owner Dashboard.
            </p>
          </div>
        </div>

        {ownerRecoveryCode && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-amber-900">
            Active temporary recovery code: <code className="font-mono font-bold">{ownerRecoveryCode}</code> — paste it as your current passcode to replace it with your own memorable passcode.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-[#4b5378]">Current Passcode</label>
            <input
              type="password"
              value={currentPass}
              onChange={(e) => setCurrentPass(e.target.value)}
              required
              className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#4b5378]">New Passcode (6+ chars)</label>
            <input
              type="password"
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              required
              className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#4b5378]">Confirm New</label>
            <input
              type="password"
              value={confirmNewPass}
              onChange={(e) => setConfirmNewPass(e.target.value)}
              required
              className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={passUpdating}
            className="soft-btn-secondary rounded-full px-5 py-2 text-xs font-semibold disabled:opacity-50"
          >
            {passUpdating ? 'Updating...' : 'Update Access Passcode'}
          </button>
        </div>
      </form>
    </div>
  );
};
