import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Copy,
  ExternalLink,
  QrCode,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {LanguageToggle} from '../../components/common/UIPrimitives';
import {useTranslation} from '../../i18n';
import {useApp} from '../../stores/AppContext';
import type {Currency, Locale, Shop, ShopTypeSlug} from '../../types';

const WIZARD_STEPS = [
  'Shop Type',
  'Shop Name (km/en)',
  'Logo',
  'Banner',
  'Language',
  'Currency',
  'Contact Info',
  'Unique Slug',
  'Preview',
  'Publish',
];

export const TelegramWizardView: React.FC = () => {
  const {pick} = useTranslation();
  const {
    setWorkspace,
    setOwnerInitialTab,
    setActiveStoreSlug,
    shopTypes,
    shops,
    currentProfile,
    currentOwnerShop,
    registerTelegramUser,
    autoContinueWithTelegram,
    createShopFromWizard,
    pushToast,
  } = useApp();

  // Telegram Bot / Mini App state
  const [tgVerified, setTgVerified] = useState(
    () => Boolean(currentOwnerShop && currentProfile.id !== 'prof-owner-1'),
  );
  const [showCustomTgForm, setShowCustomTgForm] = useState(false);
  const [tgFirstName, setTgFirstName] = useState('Sokhom');
  const [tgLastName, setTgLastName] = useState('Chea');
  const [tgUsername, setTgUsername] = useState('sokhom_market');
  const [tgIdInput, setTgIdInput] = useState(() => String(Math.floor(500000000 + Math.random() * 99999999)));
  const [tgPhone, setTgPhone] = useState('015 772 819');

  // 10-Step Shop Wizard State (optional fallback if user picks custom setup)
  const [step, setStep] = useState(1);
  const [shopTypeSlug, setShopTypeSlug] = useState<ShopTypeSlug>('coffee');
  const [nameKm, setNameKm] = useState('ហាងសុខុម');
  const [nameEn, setNameEn] = useState('Sokhom Corner');
  const [descKm, setDescKm] = useState('ទំនិញគុណភាពល្អ និងដឹកជញ្ជូនរហ័ស');
  const [descEn, setDescEn] = useState('Quality everyday essentials with fast local delivery.');
  const [logoText, setLogoText] = useState('SC');
  const [bannerUrl, setBannerUrl] = useState('/src/assets/images/shop_banner_coffee_1796879853773.jpg');
  const [defaultLanguage, setDefaultLanguage] = useState<Locale>('km');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [exchangeRate, setExchangeRate] = useState(4100);
  const [phone, setPhone] = useState('015 772 819');
  const [telegramHandle, setTelegramHandle] = useState('@sokhom_market');
  const [adminOrderLink, setAdminOrderLink] = useState('https://t.me/sokhom_market');
  const [address, setAddress] = useState('Street 19, Daun Penh, Phnom Penh');
  const [slug, setSlug] = useState('sokhom-corner');
  const [createdShop, setCreatedShop] = useState<Shop | null>(
    () => (currentOwnerShop && currentProfile.id !== 'prof-owner-1' ? currentOwnerShop : null),
  );
  const [wizardError, setWizardError] = useState<string | null>(null);

  const autoBootRanRef = useRef(false);

  // If opened inside real Telegram Mini App, Continue with Telegram & auto-create shop automatically
  useEffect(() => {
    if (autoBootRanRef.current) return;
    const tgUser = (
      window as Window & {
        Telegram?: {WebApp?: {initDataUnsafe?: {user?: {id?: number | string}}}};
      }
    ).Telegram?.WebApp?.initDataUnsafe?.user;
    if (tgUser?.id) {
      autoBootRanRef.current = true;
      const res = autoContinueWithTelegram();
      setCreatedShop(res.shop);
      setTgVerified(true);
    }
  }, [autoContinueWithTelegram]);

  const normalizedSlug = useMemo(
    () => slug.toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, ''),
    [slug],
  );

  const slugTaken = useMemo(
    () => shops.some((s) => s.slug === normalizedSlug),
    [shops, normalizedSlug],
  );

  const handleAutoContinue = (useCustomFields = false) => {
    const res = autoContinueWithTelegram(
      useCustomFields
        ? {
            telegramUserId: tgIdInput,
            username: tgUsername,
            firstName: tgFirstName,
            lastName: tgLastName,
            phone: tgPhone,
            shopTypeSlug,
          }
        : undefined,
    );
    setCreatedShop(res.shop);
    setTgVerified(true);
  };

  const handleManualWizardStart = (e: React.FormEvent) => {
    e.preventDefault();
    const res = registerTelegramUser({
      telegramUserId: tgIdInput.trim(),
      username: tgUsername.trim(),
      firstName: tgFirstName.trim(),
      lastName: tgLastName.trim(),
      phone: tgPhone.trim(),
    });
    setTgVerified(true);
    if (res.existingShop) {
      setCreatedShop(res.existingShop);
      pushToast('info', `Welcome back! Loaded your existing shop (${res.existingShop.name.en}).`);
    } else {
      pushToast('success', 'Telegram connected. Customize your shop details below.');
    }
  };

  const handlePublish = () => {
    setWizardError(null);
    if (!nameKm.trim() || !nameEn.trim()) {
      setWizardError('Both Khmer and English shop names are required.');
      return;
    }
    if (!normalizedSlug || slugTaken) {
      setWizardError('Please provide a unique shop slug.');
      return;
    }
    const result = createShopFromWizard({
      shopTypeSlug,
      slug: normalizedSlug,
      name: {km: nameKm.trim(), en: nameEn.trim()},
      description: {km: descKm.trim(), en: descEn.trim()},
      logoText: logoText.trim().slice(0, 3).toUpperCase() || 'SM',
      bannerUrl: bannerUrl.trim() || undefined,
      defaultLanguage,
      currency,
      exchangeRate,
      status: 'active',
      phone: phone.trim(),
      telegramHandle: telegramHandle.trim(),
      address: address.trim(),
      paymentQrAccountName: `${tgFirstName} ${tgLastName}`.toUpperCase(),
      paymentQrBankName: 'ABA / Bakong KHQR',
      paymentQrPayload: `KHQR:${normalizedSlug}:${phone}`,
      adminOrderLink: adminOrderLink.trim() || `https://t.me/${tgUsername.trim().replace(/^@/, '')}`,
      codEnabled: true,
      adminLinkEnabled: true,
      qrEnabled: true,
      autoSendTelegramOrderSummary: true,
    });
    if (!result.ok) {
      setWizardError(result.error || 'Could not create shop.');
      return;
    }
    setCreatedShop(result.shop || null);
  };

  const activeCreatedShop = createdShop || (tgVerified ? currentOwnerShop : null);
  const storefrontUrl = `${window.location.origin}/#/shop/${activeCreatedShop?.slug || normalizedSlug}`;

  const downloadQrSvg = () => {
    const svg = document.getElementById('wizard-shop-qr');
    if (!svg) return;
    const blob = new Blob([svg.outerHTML], {type: 'image/svg+xml'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeCreatedShop?.slug || 'shop'}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#eceffd] text-[#1e2547]">
      <header className="sticky top-0 z-30 bg-[#eceffd]/90 backdrop-blur-md px-4 sm:px-6 pt-3 pb-2">
        <div className="soft-card-sm mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={() => setWorkspace('hub')}
            className="inline-flex min-h-[38px] items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#7880a0] hover:text-[#544ee8] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            Home
          </button>
          <span className="text-xs sm:text-sm font-bold tracking-tight text-[#1e2547] truncate">
            Continue with Telegram · Auto Shop Setup
          </span>
          <LanguageToggle />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 sm:px-6 py-6 sm:py-8">
        {!tgVerified ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 items-start">
            {/* Instant 1-Click Telegram Bot Launcher */}
            <div className="soft-card p-5 sm:p-6 space-y-5">
              <div className="flex items-center gap-3 border-b border-[#eef0ff] pb-4">
                <div className="soft-icon-tile-solid flex h-11 w-11 items-center justify-center">
                  <Bot className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#1e2547]">SUPER MINI SHOP</h2>
                  <p className="text-xs text-[#7880a0]">One Account · One Shop · Auto Setup</p>
                </div>
              </div>

              <div className="rounded-2xl bg-[#f4f6ff] p-4 text-sm text-[#1e2547] space-y-2">
                <p className="font-bold text-[#1e2547]">
                  សួស្តី! បន្តជាមួយ Telegram ដើម្បីបង្កើតហាងស្វ័យប្រវត្តិ
                </p>
                <p className="text-xs text-[#7880a0] leading-relaxed">
                  ចុចតែម្តង ប្រព័ន្ធនឹងភ្ជាប់គណនី Telegram និងបង្កើតហាងរួចរាល់ភ្លាមៗ។ បន្ទាប់មកអ្នកអាចចូលទៅកែប្រែឈ្មោះ ប្រភេទហាង QR និងទំនិញតាមក្រោយក្នុងមុខងារ Admin។
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleAutoContinue(false)}
                className="soft-btn-primary w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full py-3 px-5 text-sm font-bold"
              >
                <Sparkles className="h-4 w-4" />
                Continue with Telegram (បង្កើតហាង Auto)
              </button>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleAutoContinue(false)}
                  className="rounded-xl bg-[#f4f6ff] hover:bg-[#eef0ff] py-2.5 text-center font-semibold text-[#544ee8] transition-colors"
                >
                  Open SUPER MINI SHOP
                </button>
                <button
                  type="button"
                  onClick={() => handleAutoContinue(false)}
                  className="rounded-xl bg-[#f4f6ff] hover:bg-[#eef0ff] py-2.5 text-center font-semibold text-[#544ee8] transition-colors"
                >
                  Create My Shop
                </button>
              </div>
            </div>

            {/* Optional Custom Telegram Profile / Step-by-Step Mode */}
            <div className="soft-card p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h1 className="text-lg font-bold text-[#1e2547]">Instant Auto-Setup</h1>
                  <p className="mt-1 text-xs text-[#7880a0]">
                    1 Telegram User = 1 Shop. Everything is editable later in Shop Admin & Super Admin.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCustomTgForm((v) => !v)}
                  className="soft-btn-secondary inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold shrink-0"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  {showCustomTgForm ? 'Hide Options' : 'Customize Info'}
                </button>
              </div>

              {!showCustomTgForm ? (
                <div className="rounded-2xl bg-[#f7f8ff] p-4 space-y-2.5 text-xs text-[#4b5378]">
                  <div className="font-bold text-[#1e2547]">អ្វីដែលបង្កើតដោយស្វ័យប្រវត្តិ (Auto-Created):</div>
                  <ul className="space-y-1.5 list-disc pl-4">
                    <li>ភ្ជាប់គណនី Telegram ស្វ័យប្រវត្តិ (Auto Telegram Profile)</li>
                    <li>បង្កើតតំណភ្ជាប់ហាងផ្ទាល់ខ្លួន (/shop/...) និង QR Code</li>
                    <li>បើកមុខងារបង់ប្រាក់ ទិញផ្ទាល់, ផ្ញើ Link ទៅ Admin និង KHQR</li>
                    <li>ចូលកែប្រែព័ត៌មានហាង ប្រភេទហាង និងទំនិញតាមក្រោយក្នុង Admin</li>
                  </ul>
                  <button
                    type="button"
                    onClick={() => handleAutoContinue(false)}
                    className="soft-btn-primary mt-2 w-full rounded-full py-2.5 text-xs font-bold"
                  >
                    បង្កើតហាង Auto ឥឡូវនេះ →
                  </button>
                </div>
              ) : (
                <form
                  id="tg-auth-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAutoContinue(true);
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">Telegram User ID</label>
                      <input
                        value={tgIdInput}
                        onChange={(e) => setTgIdInput(e.target.value)}
                        required
                        className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm font-mono tabular-nums text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">Username</label>
                      <input
                        value={tgUsername}
                        onChange={(e) => setTgUsername(e.target.value)}
                        required
                        className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">First Name</label>
                      <input
                        value={tgFirstName}
                        onChange={(e) => setTgFirstName(e.target.value)}
                        required
                        className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">Last Name (optional)</label>
                      <input
                        value={tgLastName}
                        onChange={(e) => setTgLastName(e.target.value)}
                        className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">Phone (optional)</label>
                      <input
                        value={tgPhone}
                        onChange={(e) => setTgPhone(e.target.value)}
                        className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">Shop Type</label>
                      <select
                        value={shopTypeSlug}
                        onChange={(e) => setShopTypeSlug(e.target.value as ShopTypeSlug)}
                        className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                      >
                        {shopTypes.map((st) => (
                          <option key={st.id} value={st.slug}>
                            {pick(st.name)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="soft-btn-primary w-full rounded-full py-2.5 text-xs font-bold"
                  >
                    Continue with Telegram & Auto-Create Shop
                  </button>
                  <button
                    type="button"
                    onClick={handleManualWizardStart}
                    className="soft-btn-secondary w-full rounded-full py-2 text-xs font-semibold"
                  >
                    Or Open 10-Step Custom Wizard
                  </button>
                </form>
              )}
            </div>
          </div>
        ) : activeCreatedShop ? (
          <div className="soft-card mx-auto max-w-2xl p-8 text-center">
            <div className="soft-icon-tile mx-auto flex h-12 w-12 items-center justify-center">
              <CheckCircle2 className="h-7 w-7 text-[#544ee8]" />
            </div>
            <h2 className="mt-3 text-xl font-bold text-[#1e2547]">
              {pick(activeCreatedShop.name)} is Live!
            </h2>
            <p className="mt-1 text-sm text-[#7880a0]">
              Telegram @{currentProfile.username} connected & shop auto-created. Edit all shop info anytime in Admin.
            </p>

            <div className="mt-6 flex justify-center">
              <div className="soft-card-sm bg-white p-4">
                <QRCodeSVG
                  id="wizard-shop-qr"
                  value={storefrontUrl}
                  size={160}
                  bgColor="#FFFFFF"
                  fgColor="#1E2547"
                />
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-xs font-mono text-[#544ee8] break-all">
              {storefrontUrl}
            </div>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <button
                type="button"
                onClick={() => {
                  setOwnerInitialTab('myShop');
                  setWorkspace('owner');
                }}
                className="soft-btn-primary col-span-2 sm:col-span-3 inline-flex items-center justify-center gap-2 rounded-full py-3 font-bold"
              >
                <Settings className="h-4 w-4" /> កែប្រែព័ត៌មានហាងនៅ Admin (Edit Shop in Admin)
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveStoreSlug(activeCreatedShop.slug);
                  setWorkspace('storefront');
                }}
                className="soft-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2.5 font-semibold"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open My Shop
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(storefrontUrl);
                  pushToast('success', 'Shop link copied to clipboard.');
                }}
                className="soft-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2.5 font-semibold"
              >
                <Copy className="h-3.5 w-3.5" /> Copy Shop Link
              </button>
              <button
                type="button"
                onClick={downloadQrSvg}
                className="soft-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2.5 font-semibold"
              >
                <QrCode className="h-3.5 w-3.5" /> Download QR
              </button>
            </div>

            <div className="mt-4 pt-3 border-t border-[#eef0ff]">
              <button
                type="button"
                onClick={() => {
                  setCreatedShop(null);
                  setTgVerified(false);
                  setTgIdInput(String(Math.floor(500000000 + Math.random() * 99999999)));
                }}
                className="text-xs font-semibold text-[#7880a0] hover:text-[#544ee8]"
              >
                + Connect another Telegram account
              </button>
            </div>
          </div>
        ) : (
          /* 10-Step Guided Shop Setup Wizard */
          <div className="soft-card p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eef0ff] pb-4">
              <div>
                <p className="text-xs font-bold text-[#544ee8] tabular-nums">
                  Step {step} of 10 · {WIZARD_STEPS[step - 1]}
                </p>
                <h1 className="mt-1 text-xl font-bold text-[#1e2547]">Guided Shop Creation Wizard</h1>
              </div>
              <div className="flex gap-1.5">
                {WIZARD_STEPS.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-2 w-5 rounded-full transition-colors ${
                      idx + 1 <= step ? 'bg-[#5b5fef]' : 'bg-[#e4e7fa]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {wizardError && (
              <div className="mt-4 flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                {wizardError}
              </div>
            )}

            <div className="mt-6 min-h-[260px]">
              {step === 1 && (
                <div>
                  <h2 className="text-sm font-bold text-[#1e2547]">1. Choose Shop Type (9 Configurable Verticals)</h2>
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {shopTypes.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setShopTypeSlug(st.slug)}
                        className={`rounded-2xl p-4 text-left transition-all ${
                          shopTypeSlug === st.slug
                            ? 'bg-[#eef0ff] ring-2 ring-[#5b5fef]'
                            : 'bg-[#f7f8ff] hover:bg-[#eef0ff]/70'
                        }`}
                      >
                        <div className="text-sm font-bold text-[#1e2547]">{pick(st.name)}</div>
                        <div className="mt-1 text-xs text-[#7880a0]">{pick(st.description)}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="max-w-lg space-y-4">
                  <h2 className="text-sm font-bold text-[#1e2547]">2. Enter Shop Name & Description (Khmer & English)</h2>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Shop Name (Khmer)</label>
                    <input value={nameKm} onChange={(e) => setNameKm(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Shop Name (English)</label>
                    <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Description (Khmer)</label>
                    <textarea rows={2} value={descKm} onChange={(e) => setDescKm(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Description (English)</label>
                    <textarea rows={2} value={descEn} onChange={(e) => setDescEn(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="max-w-md space-y-4">
                  <h2 className="text-sm font-bold text-[#1e2547]">3. Shop Monogram / Logo</h2>
                  <div className="flex items-center gap-4">
                    <div className="soft-icon-tile-solid flex h-16 w-16 items-center justify-center text-xl font-bold">
                      {logoText.toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-[#4b5378]">Monogram Letters (2–3 chars)</label>
                      <input
                        maxLength={3}
                        value={logoText}
                        onChange={(e) => setLogoText(e.target.value.toUpperCase())}
                        className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm font-mono uppercase text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                      />
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="max-w-lg space-y-4">
                  <h2 className="text-sm font-bold text-[#1e2547]">4. Storefront Banner (Optional)</h2>
                  <select
                    value={bannerUrl}
                    onChange={(e) => setBannerUrl(e.target.value)}
                    className="w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                  >
                    <option value="/src/assets/images/shop_banner_coffee_1796879853773.jpg">Minimalist Cafe Bar Banner</option>
                    <option value="/src/assets/images/product_linen_shirt_1796879855323.jpg">Organic Linen Studio Banner</option>
                    <option value="/src/assets/images/product_skincare_serum_1796879852812.jpg">Botanical Skincare Banner</option>
                    <option value="">No Banner (Clean Minimal Header)</option>
                  </select>
                </div>
              )}

              {step === 5 && (
                <div className="max-w-md space-y-3">
                  <h2 className="text-sm font-bold text-[#1e2547]">5. Choose Default Storefront Language</h2>
                  <div className="grid grid-cols-2 gap-3">
                    {(['km', 'en'] as Locale[]).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setDefaultLanguage(lang)}
                        className={`rounded-2xl p-4 text-left transition-all ${
                          defaultLanguage === lang ? 'bg-[#eef0ff] ring-2 ring-[#5b5fef]' : 'bg-[#f7f8ff]'
                        }`}
                      >
                        <div className="font-bold text-[#1e2547]">{lang === 'km' ? 'ភាសាខ្មែរ (Khmer)' : 'English'}</div>
                        <div className="mt-1 text-xs text-[#7880a0]">Visitors can still toggle anytime</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {step === 6 && (
                <div className="max-w-md space-y-4">
                  <h2 className="text-sm font-bold text-[#1e2547]">6. Choose Primary Currency & Dual Display Rate</h2>
                  <div className="grid grid-cols-2 gap-3">
                    {(['USD', 'KHR'] as Currency[]).map((cur) => (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => setCurrency(cur)}
                        className={`rounded-2xl p-4 text-left transition-all ${
                          currency === cur ? 'bg-[#eef0ff] ring-2 ring-[#5b5fef]' : 'bg-[#f7f8ff]'
                        }`}
                      >
                        <div className="font-bold text-[#1e2547]">{cur}</div>
                        <div className="mt-1 text-xs text-[#7880a0]">Shows dual USD / KHR</div>
                      </button>
                    ))}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Exchange Rate (KHR per 1 USD)</label>
                    <input
                      type="number"
                      value={exchangeRate}
                      onChange={(e) => setExchangeRate(Number(e.target.value) || 4100)}
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm tabular-nums text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                    />
                  </div>
                </div>
              )}

              {step === 7 && (
                <div className="max-w-lg space-y-4">
                  <h2 className="text-sm font-bold text-[#1e2547]">7. Configure Contact Information</h2>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Phone Number</label>
                    <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Telegram Handle</label>
                    <input value={telegramHandle} onChange={(e) => setTelegramHandle(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Admin Order Link (for receiving order links)</label>
                    <input value={adminOrderLink} onChange={(e) => setAdminOrderLink(e.target.value)} placeholder="https://t.me/your_admin_username" className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm font-mono text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378]">Address</label>
                    <input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                  </div>
                </div>
              )}

              {step === 8 && (
                <div className="max-w-lg space-y-3">
                  <h2 className="text-sm font-bold text-[#1e2547]">8. Generate & Verify Unique Shop Slug</h2>
                  <div className="flex items-center rounded-xl bg-[#f4f6ff] overflow-hidden focus-within:ring-2 focus-within:ring-[#5b5fef]/30">
                    <span className="bg-[#eef0ff] px-3 py-2.5 text-xs font-mono font-semibold text-[#544ee8]">
                      /shop/
                    </span>
                    <input
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      className="flex-1 bg-transparent px-3 py-2 text-sm font-mono text-[#1e2547] focus:outline-none"
                    />
                  </div>
                  <p className={`text-xs font-semibold ${slugTaken || !normalizedSlug ? 'text-rose-600' : 'text-[#544ee8]'}`}>
                    {!normalizedSlug
                      ? 'Slug cannot be empty.'
                      : slugTaken
                        ? `Slug "${normalizedSlug}" is already taken.`
                        : `Available: /shop/${normalizedSlug}`}
                  </p>
                </div>
              )}

              {step === 9 && (
                <div className="rounded-2xl bg-[#f7f8ff] p-5 space-y-3">
                  <h2 className="text-sm font-bold text-[#1e2547]">9. Storefront Preview</h2>
                  <div className="flex items-center gap-4">
                    <div className="soft-icon-tile-solid flex h-12 w-12 items-center justify-center text-sm font-bold">
                      {logoText}
                    </div>
                    <div>
                      <div className="text-base font-bold text-[#1e2547]">{nameKm} / {nameEn}</div>
                      <div className="text-xs text-[#7880a0]">
                        {shopTypeSlug} · {currency} (1 USD = {exchangeRate} KHR) · /shop/{normalizedSlug}
                      </div>
                    </div>
                  </div>
                  <p className="text-sm text-[#4b5378]">{descEn}</p>
                </div>
              )}

              {step === 10 && (
                <div className="max-w-lg space-y-4">
                  <h2 className="text-sm font-bold text-[#1e2547]">10. Ready to Publish Your Shop</h2>
                  <p className="text-sm text-[#7880a0]">
                    Publishing activates your public storefront URL, creates your Free Starter subscription, and links your Telegram owner account.
                  </p>
                  <button
                    type="button"
                    onClick={handlePublish}
                    className="soft-btn-primary rounded-full px-6 py-3 text-sm font-semibold"
                  >
                    Publish Shop Now
                  </button>
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-[#eef0ff] pt-4">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-40"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
              {step < 10 && (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(10, s + 1))}
                  className="soft-btn-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold"
                >
                  Next <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
