import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  QrCode,
  Settings,
  ShieldAlert,
  Sparkles,
  Store,
  UserCheck,
} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {LanguageToggle} from '../../components/common/UIPrimitives';
import {useTranslation} from '../../i18n';
import {useApp} from '../../stores/AppContext';
import type {Shop, ShopTypeSlug} from '../../types';

export const TelegramWizardView: React.FC = () => {
  const {pick} = useTranslation();
  const {
    setWorkspace,
    setOwnerInitialTab,
    setActiveStoreSlug,
    shopTypes,
    currentProfile,
    currentOwnerShop,
    ownerVerified,
    ownerRecoveryCode,
    clearOwnerRecoveryCode,
    authenticateTelegramWebApp,
    autoContinueWithTelegram,
    pushToast,
  } = useApp();

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tgIdInput, setTgIdInput] = useState('');
  const [tgUsername, setTgUsername] = useState('');
  const [tgFirstName, setTgFirstName] = useState('');
  const [tgPhone, setTgPhone] = useState('');
  const [tgPasscode, setTgPasscode] = useState('');
  const [shopTypeSlug, setShopTypeSlug] = useState<ShopTypeSlug>('coffee');
  const [createdShop, setCreatedShop] = useState<Shop | null>(
    () => (ownerVerified && currentOwnerShop ? currentOwnerShop : null),
  );

  const autoBootRanRef = useRef(false);

  useEffect(() => {
    if (ownerVerified && currentOwnerShop) {
      setCreatedShop(currentOwnerShop);
    }
  }, [ownerVerified, currentOwnerShop]);

  // Inside Telegram Mini App: auto-authenticate / auto-create ONCE via Telegram ID & account with no login/logout buttons.
  useEffect(() => {
    if (autoBootRanRef.current || (ownerVerified && currentOwnerShop)) return;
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

    if (tgWebApp?.initData) {
      autoBootRanRef.current = true;
      tgWebApp.ready?.();
      tgWebApp.expand?.();
      setSubmitting(true);
      void authenticateTelegramWebApp(tgWebApp.initData)
        .then((res) => {
          if (res.ok && res.shop) {
            setCreatedShop(res.shop);
          } else if (res.error) {
            setErrorMsg(res.error);
          }
        })
        .finally(() => setSubmitting(false));
      return;
    }

    const tgUser = tgWebApp?.initDataUnsafe?.user;
    if (tgUser?.id && tgUser?.username) {
      autoBootRanRef.current = true;
      tgWebApp?.ready?.();
      tgWebApp?.expand?.();
      setSubmitting(true);
      void autoContinueWithTelegram({
        telegramUserId: String(tgUser.id),
        username: tgUser.username,
        firstName: tgUser.first_name || tgUser.username,
        lastName: tgUser.last_name,
      })
        .then((res) => {
          if (res.ok && res.shop) {
            setCreatedShop(res.shop);
          } else if (res.error) {
            setErrorMsg(res.error);
          }
        })
        .finally(() => setSubmitting(false));
    }
  }, [authenticateTelegramWebApp, autoContinueWithTelegram, ownerVerified, currentOwnerShop]);

  const handleOneTimeAutoConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);

    const cleanId = tgIdInput.trim();
    const cleanUser = tgUsername.trim().replace(/^@/, '');
    if (!cleanId || !cleanUser) {
      setErrorMsg('សូមបញ្ចូល Telegram ID និងគណនី Telegram (@username) របស់អ្នក។');
      return;
    }
    if (tgPasscode.trim() && tgPasscode.trim().length < 6) {
      setErrorMsg('Passcode must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await autoContinueWithTelegram({
        telegramUserId: cleanId,
        username: cleanUser,
        firstName: tgFirstName.trim() || cleanUser,
        phone: tgPhone.trim() || undefined,
        passcode: tgPasscode.trim() || undefined,
        shopTypeSlug,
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
            onClick={() => setWorkspace('hub')}
            className="inline-flex min-h-[38px] items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#7880a0] hover:text-[#544ee8] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            Home
          </button>
          <span className="text-xs sm:text-sm font-bold tracking-tight text-[#1e2547] truncate">
            Telegram Bot · One-Time Auto Setup
          </span>
          <LanguageToggle />
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 sm:px-6 py-6 sm:py-10">
        {!activeCreatedShop ? (
          <div className="soft-card mx-auto max-w-xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center gap-3 border-b border-[#eef0ff] pb-4">
              <div className="soft-icon-tile-solid flex h-12 w-12 items-center justify-center shrink-0">
                <Bot className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-[#1e2547]">
                  Continue with Telegram (Auto 1-Time)
                </h1>
                <p className="text-xs text-[#7880a0]">
                  គ្មានការ Log In / Log Out ក្នុង Bot · ប្រើបានតែម្តងគត់តាម Telegram ID និងគណនី Telegram
                </p>
              </div>
            </div>

            {submitting ? (
              <div className="rounded-2xl bg-[#f4f6ff] p-5 text-center text-sm font-semibold text-[#544ee8]">
                កំពុងភ្ជាប់គណនី Telegram និងបង្កើតហាងស្វ័យប្រវត្តិ...
              </div>
            ) : (
              <form onSubmit={handleOneTimeAutoConnect} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#4b5378]">
                      Telegram User ID *
                    </label>
                    <input
                      value={tgIdInput}
                      onChange={(e) => {
                        setTgIdInput(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="e.g. 581920341"
                      required
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm font-mono tabular-nums text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#4b5378]">
                      Telegram Account (@username) *
                    </label>
                    <input
                      value={tgUsername}
                      onChange={(e) => {
                        setTgUsername(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="@your_telegram"
                      required
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#4b5378]">
                      Owner Name (optional)
                    </label>
                    <input
                      value={tgFirstName}
                      onChange={(e) => setTgFirstName(e.target.value)}
                      placeholder="Your shop owner name"
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#4b5378]">
                      Shop Type
                    </label>
                    <select
                      value={shopTypeSlug}
                      onChange={(e) => setShopTypeSlug(e.target.value as ShopTypeSlug)}
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                    >
                      {shopTypes.map((st) => (
                        <option key={st.id} value={st.slug}>
                          {pick(st.name)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#4b5378]">
                      Phone (optional)
                    </label>
                    <input
                      value={tgPhone}
                      onChange={(e) => setTgPhone(e.target.value)}
                      placeholder="012 345 678"
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#4b5378]">
                      Owner Web Passcode (optional)
                    </label>
                    <input
                      type="password"
                      value={tgPasscode}
                      onChange={(e) => setTgPasscode(e.target.value)}
                      placeholder="Min 6 chars (or auto)"
                      className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3.5 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <div className="flex items-start gap-2 rounded-2xl bg-rose-50 border border-rose-200 p-3 text-rose-800">
                    <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="soft-btn-primary w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full py-3 px-5 text-sm font-bold disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  Continue with Telegram · បង្កើតហាងស្វ័យប្រវត្តិ (ម្តងគត់)
                </button>
              </form>
            )}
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
