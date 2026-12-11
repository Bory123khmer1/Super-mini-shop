import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coffee,
  Copy,
  ExternalLink,
  Gem,
  HeartPulse,
  Home,
  KeyRound,
  Laptop,
  QrCode,
  Settings,
  ShieldAlert,
  Shirt,
  ShoppingBasket,
  Sparkles,
  Store,
  UserCheck,
  Footprints,
} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {LanguageToggle} from '../../components/common/UIPrimitives';
import {useTranslation} from '../../i18n';
import {useApp} from '../../stores/AppContext';
import type {Shop, ShopTypeSlug} from '../../types';

interface PulledTelegramUser {
  id: string;
  username?: string;
  firstName: string;
  lastName?: string;
  initData?: string;
}

const SHOP_TYPE_ICONS: Record<ShopTypeSlug, React.ReactNode> = {
  coffee: <Coffee className="h-5 w-5" />,
  clothing: <Shirt className="h-5 w-5" />,
  shoes: <Footprints className="h-5 w-5" />,
  cosmetics: <Sparkles className="h-5 w-5" />,
  grocery: <ShoppingBasket className="h-5 w-5" />,
  electronics: <Laptop className="h-5 w-5" />,
  jewelry: <Gem className="h-5 w-5" />,
  pharmacy: <HeartPulse className="h-5 w-5" />,
  home_supplies: <Home className="h-5 w-5" />,
};

function readTelegramContextFromBrowser(): PulledTelegramUser | null {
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

  if (tgWebApp) {
    tgWebApp.ready?.();
    tgWebApp.expand?.();
  }

  const unsafeUser = tgWebApp?.initDataUnsafe?.user;
  if (unsafeUser?.id) {
    const idStr = String(unsafeUser.id);
    return {
      id: idStr,
      username: unsafeUser.username || `tg_${idStr}`,
      firstName: unsafeUser.first_name || unsafeUser.username || `Merchant`,
      lastName: unsafeUser.last_name,
      initData: tgWebApp?.initData || undefined,
    };
  }

  // Fallback: check URL hash/search for tgWebAppData or direct Telegram params
  try {
    const searchParams = new URLSearchParams(window.location.search);
    const hashRaw = window.location.hash.includes('?')
      ? window.location.hash.split('?')[1]
      : '';
    const hashParams = new URLSearchParams(hashRaw);
    const rawInitData =
      tgWebApp?.initData ||
      searchParams.get('tgWebAppData') ||
      hashParams.get('tgWebAppData') ||
      '';

    if (rawInitData) {
      const initParams = new URLSearchParams(rawInitData);
      const userJson = initParams.get('user');
      if (userJson) {
        const parsed = JSON.parse(userJson) as {
          id?: number | string;
          username?: string;
          first_name?: string;
          last_name?: string;
        };
        if (parsed.id) {
          const idStr = String(parsed.id);
          return {
            id: idStr,
            username: parsed.username || `tg_${idStr}`,
            firstName: parsed.first_name || parsed.username || 'Merchant',
            lastName: parsed.last_name,
            initData: rawInitData,
          };
        }
      }
    }

    const directId = searchParams.get('tg_id') || hashParams.get('tg_id');
    const directUser = searchParams.get('tg_username') || hashParams.get('tg_username');
    const directName = searchParams.get('tg_name') || hashParams.get('tg_name');
    if (directId) {
      const cleanUser = (directUser || `tg_${directId}`).replace(/^@/, '');
      return {
        id: directId,
        username: cleanUser,
        firstName: directName || cleanUser,
      };
    }
  } catch {
    // Ignore malformed URL params
  }

  return null;
}

export const TelegramWizardView: React.FC = () => {
  const {pick} = useTranslation();
  const {
    setWorkspace,
    setOwnerInitialTab,
    setActiveStoreSlug,
    shopTypes,
    bootstrapLoading,
    backendUnavailable,
    backendErrorStatus,
    backendErrorHint,
    refreshPublicBootstrap,
    currentProfile,
    currentOwnerShop,
    ownerVerified,
    ownerRecoveryCode,
    clearOwnerRecoveryCode,
    authenticateTelegramWebApp,
    autoContinueWithTelegram,
    pushToast,
  } = useApp();

  const activeShopTypes = useMemo(() => shopTypes.filter((st) => st.active), [shopTypes]);
  const [selectedShopType, setSelectedShopType] = useState<ShopTypeSlug>(
    () => activeShopTypes[0]?.slug || 'coffee',
  );
  const [pulledTgUser, setPulledTgUser] = useState<PulledTelegramUser | null>(() =>
    readTelegramContextFromBrowser(),
  );
  const [checkingTelegram, setCheckingTelegram] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fallback inputs shown immediately if user opened the bot page outside Telegram without WebApp user context
  const [fallbackTgId, setFallbackTgId] = useState('');
  const [fallbackTgUsername, setFallbackTgUsername] = useState('');

  const [createdShop, setCreatedShop] = useState<Shop | null>(
    () => (ownerVerified && currentOwnerShop ? currentOwnerShop : null),
  );
  const autoCheckRanRef = useRef(false);

  useEffect(() => {
    if (activeShopTypes.length > 0 && !activeShopTypes.some((st) => st.slug === selectedShopType)) {
      setSelectedShopType(activeShopTypes[0].slug);
    }
  }, [activeShopTypes, selectedShopType]);

  useEffect(() => {
    if (ownerVerified && currentOwnerShop) {
      setCreatedShop(currentOwnerShop);
    }
  }, [ownerVerified, currentOwnerShop]);

  // Auto-pull Telegram data on entry (including delayed WebApp hydration) & auto-resume if already bound.
  useEffect(() => {
    if (ownerVerified && currentOwnerShop) return;

    const tgWebApp = (
      window as Window & {
        Telegram?: {WebApp?: {ready?: () => void; expand?: () => void}};
      }
    ).Telegram?.WebApp;
    tgWebApp?.ready?.();
    tgWebApp?.expand?.();

    const maybeRunAutoCheck = (initData?: string) => {
      if (!initData || autoCheckRanRef.current) return;
      autoCheckRanRef.current = true;
      setCheckingTelegram(true);
      void authenticateTelegramWebApp(initData, {checkOnly: true})
        .then((res) => {
          if (res.ok && res.alreadyBound && res.shop) {
            setCreatedShop(res.shop);
          } else if (res.ok && res.user) {
            setPulledTgUser({
              id: res.user.id,
              username: res.user.username || `tg_${res.user.id}`,
              firstName: res.user.firstName,
              lastName: res.user.lastName,
              initData,
            });
          } else if (!res.ok && res.error && res.code !== 'TELEGRAM_BOT_TOKEN_MISSING') {
            setErrorMsg(res.error);
          }
        })
        .finally(() => setCheckingTelegram(false));
    };

    const syncDetected = () => {
      const detected = readTelegramContextFromBrowser();
      if (detected) {
        setPulledTgUser((prev) => {
          if (!prev) return detected;
          return !prev.initData && detected.initData ? detected : prev;
        });
        maybeRunAutoCheck(detected.initData);
      }
      return detected;
    };

    syncDetected();
    const timers = [
      window.setTimeout(syncDetected, 200),
      window.setTimeout(syncDetected, 650),
      window.setTimeout(syncDetected, 1300),
    ];

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [authenticateTelegramWebApp, ownerVerified, currentOwnerShop]);

  const handleConfirmShopType = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    const effectiveTgId = (pulledTgUser?.id || fallbackTgId).trim();
    const cleanFallbackUser = fallbackTgUsername.trim().replace(/^@/, '');
    const effectiveTgUser =
      (pulledTgUser?.username || cleanFallbackUser || (effectiveTgId ? `tg_${effectiveTgId}` : ''))
        .replace(/^@/, '');

    if (!effectiveTgId) {
      setErrorMsg('សូមបញ្ចូល Telegram User ID ដើម្បីទាញទិន្នន័យ (ឬបើកតាម Telegram Bot ផ្ទាល់)។');
      return;
    }

    setSubmitting(true);
    try {
      const res = await autoContinueWithTelegram({
        initData: pulledTgUser?.initData,
        telegramUserId: effectiveTgId,
        username: effectiveTgUser,
        firstName: pulledTgUser?.firstName || cleanFallbackUser || `Merchant ${effectiveTgId.slice(-4)}`,
        lastName: pulledTgUser?.lastName,
        shopTypeSlug: selectedShopType,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not auto-create shop.');
        return;
      }
      if (res.shop) {
        setCreatedShop(res.shop);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeCreatedShop = createdShop || (ownerVerified ? currentOwnerShop : null);
  const selectedTypeConfig = activeShopTypes.find((st) => st.slug === selectedShopType);
  const storefrontUrl = activeCreatedShop
    ? `${window.location.origin}/#/shop/${activeCreatedShop.slug}`
    : '';

  const downloadQrSvg = () => {
    const svg = document.getElementById('wizard-shop-qr');
    if (!svg || !activeCreatedShop) return;
    const blob = new Blob([svg.outerHTML], {type: 'image/svg+xml'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeCreatedShop.slug}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#eceffd] text-[#1e2547]">
      <header className="sticky top-0 z-30 bg-[#eceffd]/90 backdrop-blur-md px-4 sm:px-6 pt-3 pb-2">
        <div className="soft-card-sm mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={() => {
              window.location.hash = '';
              setWorkspace('hub');
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#7880a0] hover:text-[#544ee8] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            Home
          </button>
          <span className="text-xs sm:text-sm font-bold tracking-tight text-[#1e2547] truncate">
            {activeCreatedShop ? pick(activeCreatedShop.name) : 'រើសប្រភេទហាង · Choose Shop Type'}
          </span>
          <LanguageToggle />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 sm:px-6 py-6 sm:py-8">
        {checkingTelegram ? (
          <div className="soft-card mx-auto max-w-xl p-8 text-center text-sm font-semibold text-[#544ee8]">
            កំពុងទាញទិន្នន័យ Telegram ដោយស្វ័យប្រវត្តិ...
          </div>
        ) : !activeCreatedShop ? (
          <div className="soft-card mx-auto max-w-3xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#eef0ff] pb-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#1e2547]">
                  រើសប្រភេទហាង ១ គត់ (Choose 1 Shop Type)
                </h1>
                <p className="mt-1 text-xs text-[#7880a0]">
                  ទាញទិន្នន័យ Telegram និងទិន្នន័យហាងដោយស្វ័យប្រវត្តិ · ប្រើបានតែម្តងគត់ (1 Telegram ID = 1 Shop)
                </p>
              </div>
              {pulledTgUser ? (
                <div className="rounded-2xl bg-[#f4f6ff] px-3.5 py-2 text-xs">
                  <div className="font-bold text-[#1e2547] flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5 text-[#544ee8]" />
                    {pulledTgUser.firstName} {pulledTgUser.lastName || ''}
                  </div>
                  <div className="font-mono text-[#544ee8]">
                    @{pulledTgUser.username} · ID {pulledTgUser.id}
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#f4f6ff] px-3.5 py-2 text-[11px] font-medium text-[#7880a0]">
                  Auto-pull ready inside Telegram Bot
                </div>
              )}
            </div>

            {/* Backend API unavailable diagnostic */}
            {backendUnavailable && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-2">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" />
                  Backend API Server Not Active on This URL ({backendErrorStatus ? `HTTP ${backendErrorStatus}` : '404 / 405'})
                </div>
                <p>
                  {backendErrorHint || (
                    <>
                      តំណភ្ជាប់នេះកំពុងបើកជា Static Preview ដោយគ្មាន Backend API (<code className="font-mono">/api/*</code> មិនទាន់ដំណើរការ)។ សូមបើកតាម Vercel URL, AI Studio Dev Preview ឬ Cloud Run ដើម្បីឱ្យ Telegram Mini App ដំណើរការ 100%។
                    </>
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => void refreshPublicBootstrap()}
                  className="inline-flex items-center rounded-full bg-white px-3 py-1.5 font-semibold text-amber-900 shadow-xs hover:bg-amber-100"
                >
                  Retry Connection
                </button>
              </div>
            )}

            {/* Single-Choice Shop Type Grid */}
            {!bootstrapLoading && activeShopTypes.length === 0 && !backendUnavailable && (
              <div className="rounded-2xl bg-[#f4f6ff] p-4 text-xs text-[#7880a0] text-center">
                No active shop types found. Please check server status or refresh.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {activeShopTypes.map((st) => {
                const isSelected = selectedShopType === st.slug;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setSelectedShopType(st.slug);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className={`rounded-2xl p-4 text-left transition-all ${
                      isSelected
                        ? 'bg-[#eef0ff] ring-2 ring-[#544ee8] shadow-sm'
                        : 'bg-[#f7f8ff] hover:bg-[#eef0ff]/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                          isSelected ? 'bg-[#544ee8] text-white' : 'bg-white text-[#544ee8]'
                        }`}
                      >
                        {SHOP_TYPE_ICONS[st.slug] || <Store className="h-5 w-5" />}
                      </span>
                      {isSelected && <CheckCircle2 className="h-5 w-5 text-[#544ee8]" />}
                    </div>
                    <div className="mt-3 text-sm font-bold text-[#1e2547]">{pick(st.name)}</div>
                    <p className="mt-1 text-xs text-[#7880a0] line-clamp-2">{pick(st.description)}</p>
                  </button>
                );
              })}
            </div>

            {/* Preview of auto-pulled Shop Type data */}
            {selectedTypeConfig && (
              <div className="rounded-2xl bg-[#f4f6ff] p-4 text-xs flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-[#4b5378]">ទិន្នន័យទាញ Auto សម្រាប់ហាង៖ </span>
                  <span className="font-semibold text-[#1e2547]">{pick(selectedTypeConfig.name)}</span>
                  <div className="mt-1 text-[#7880a0]">
                    ទិន្នន័យផលិតផល៖{' '}
                    {selectedTypeConfig.attributeSchema.map((a) => pick(a.label)).join(' · ')}
                  </div>
                </div>
                <span className="rounded-full bg-white px-3 py-1 font-semibold text-[#544ee8]">
                  KHQR · Delivery · Category Auto
                </span>
              </div>
            )}

            {/* Browser-only fallback inputs shown immediately if opened outside Telegram Mini App */}
            {!pulledTgUser && !backendUnavailable && (
              <div className="rounded-2xl bg-[#f7f8ff] border border-[#e0e4fb] p-4 space-y-3 text-xs">
                <p className="font-semibold text-[#4b5378]">
                  បើកពី Web Browser ក្រៅ Telegram — សូមបញ្ចូល Telegram ID របស់អ្នកដើម្បីភ្ជាប់បង្កើតហាងតែម្តងគត់ (បើបើកតាម Telegram Bot នឹងទាញ Auto)៖
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#4b5378]">Telegram User ID *</label>
                    <input
                      value={fallbackTgId}
                      onChange={(e) => {
                        setFallbackTgId(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="e.g. 581920341"
                      className="mt-1 w-full rounded-xl bg-white px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#4b5378]">Telegram @username (Optional)</label>
                    <input
                      value={fallbackTgUsername}
                      onChange={(e) => {
                        setFallbackTgUsername(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="@your_telegram"
                      className="mt-1 w-full rounded-xl bg-white px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                    />
                  </div>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800 space-y-2">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
                {errorMsg.includes('can only be used once') && (
                  <button
                    type="button"
                    onClick={() => {
                      window.location.hash = '#/owner';
                      setWorkspace('owner');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 font-bold text-[#544ee8] shadow-xs hover:bg-[#eef0ff]"
                  >
                    <Settings className="h-3.5 w-3.5" /> ចូលផ្ទាំង Admin ម្ចាស់ហាង (Shop Owner Sign In)
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={submitting || backendUnavailable || activeShopTypes.length === 0}
              onClick={() => void handleConfirmShopType()}
              className="soft-btn-primary w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full py-3 px-6 text-sm font-bold disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {submitting
                ? 'កំពុងទាញទិន្នន័យ និងបង្កើតហាងស្វ័យប្រវត្តិ...'
                : 'បង្កើតហាងឥឡូវនេះ · ទាញ Data ស្វ័យប្រវត្តិ'}
            </button>
          </div>
        ) : (
          /* Connected Bot View: ONLY Shop + Owner Profile + Admin Entry (Zero Login/Logout, Zero Demo) */
          <div className="mx-auto max-w-2xl space-y-5">
            <div className="soft-card p-6 sm:p-8 text-center">
              <div className="soft-icon-tile mx-auto flex h-12 w-12 items-center justify-center">
                <CheckCircle2 className="h-7 w-7 text-[#544ee8]" />
              </div>
              <h2 className="mt-3 text-xl font-bold text-[#1e2547]">
                {pick(activeCreatedShop.name)}
              </h2>
              <p className="mt-1 text-xs text-[#7880a0]">
                1 Telegram ID = 1 Shop · កែប្រែព័ត៌មានហាង ទំនិញ និង QR នៅក្នុងផ្ទាំង Admin
              </p>

              {/* Owner Profile Card */}
              {currentProfile && (
                <div className="mt-5 rounded-2xl bg-[#f4f6ff] p-4 text-left text-xs flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="soft-icon-tile-solid flex h-10 w-10 items-center justify-center shrink-0">
                      <UserCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-bold text-sm text-[#1e2547]">
                        {currentProfile.firstName} {currentProfile.lastName || ''}
                      </div>
                      <div className="font-mono text-[#544ee8]">
                        @{currentProfile.username} · Telegram ID: {currentProfile.telegramUserId}
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-white px-3 py-1 font-bold text-[#4b5378] uppercase">
                    Shop Owner
                  </span>
                </div>
              )}

              {/* One-Time Recovery Passcode if auto-generated for web Owner Admin sign-in */}
              {ownerRecoveryCode && currentProfile && (
                <div className="mt-4 rounded-2xl bg-amber-50 border border-amber-200 p-4 text-left text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-amber-900">
                      <KeyRound className="h-4 w-4" /> Owner Admin Passcode (Save This Once)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(ownerRecoveryCode);
                        pushToast('success', 'Owner passcode copied.');
                      }}
                      className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900"
                    >
                      Copy Code
                    </button>
                  </div>
                  <div className="rounded-xl bg-white px-3 py-2 font-mono text-sm font-bold tracking-wider text-[#1e2547] select-all">
                    {ownerRecoveryCode}
                  </div>
                  <p className="text-[11px] text-amber-800">
                    Use <strong>@{currentProfile.username}</strong> and this code when signing into Owner Admin outside Telegram.
                  </p>
                </div>
              )}

              {/* Storefront QR & Link */}
              <div className="mt-6 flex justify-center">
                <div className="soft-card-sm bg-white p-4">
                  <QRCodeSVG
                    id="wizard-shop-qr"
                    value={storefrontUrl}
                    size={150}
                    bgColor="#FFFFFF"
                    fgColor="#1E2547"
                  />
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-xs font-mono text-[#544ee8] break-all">
                {storefrontUrl}
              </div>

              {/* Direct Actions: Shop Admin, Profile/Settings, Open Storefront */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    clearOwnerRecoveryCode();
                    setOwnerInitialTab('dashboard');
                    window.location.hash = '#/owner';
                    setWorkspace('owner');
                  }}
                  className="soft-btn-primary inline-flex items-center justify-center gap-2 rounded-full py-3 font-bold"
                >
                  <Settings className="h-4 w-4" /> ចូលផ្ទាំង Admin ហាង (Shop Admin)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearOwnerRecoveryCode();
                    setOwnerInitialTab('myShop');
                    window.location.hash = '#/owner';
                    setWorkspace('owner');
                  }}
                  className="soft-btn-secondary inline-flex items-center justify-center gap-2 rounded-full py-3 font-bold"
                >
                  <Store className="h-4 w-4" /> កែប្រែហាង & Profile (Edit Shop)
                </button>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setActiveStoreSlug(activeCreatedShop.slug);
                    window.location.hash = `#/shop/${activeCreatedShop.slug}`;
                    setWorkspace('storefront');
                  }}
                  className="soft-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2.5 font-semibold"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open Shop
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(storefrontUrl);
                    pushToast('success', 'Shop link copied to clipboard.');
                  }}
                  className="soft-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2.5 font-semibold"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy Link
                </button>
                <button
                  type="button"
                  onClick={downloadQrSvg}
                  className="soft-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2.5 font-semibold"
                >
                  <QrCode className="h-3.5 w-3.5" /> Save QR
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
