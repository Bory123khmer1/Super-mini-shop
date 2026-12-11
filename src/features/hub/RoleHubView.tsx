import React from 'react';
import {AlertTriangle, ArrowRight, Bot, ShieldCheck, ShoppingBag, Store} from 'lucide-react';
import {LanguageToggle, SafeImage} from '../../components/common/UIPrimitives';
import {PWAInstallButton} from '../../components/common/PWAInstallButton';
import {useTranslation} from '../../i18n';
import {useApp} from '../../stores/AppContext';

export const RoleHubView: React.FC = () => {
  const {t, pick} = useTranslation();
  const {
    shops,
    products,
    bootstrapLoading,
    backendUnavailable,
    backendErrorStatus,
    backendErrorHint,
    refreshPublicBootstrap,
    setWorkspace,
    setActiveStoreSlug,
    shopTypes,
  } = useApp();

  const activeShops = shops.filter((s) => s.status === 'active');
  const defaultStoreSlug = activeShops[0]?.slug || shops[0]?.slug || '';

  const launchStorefront = (slug: string) => {
    if (!slug) return;
    window.location.hash = `#/shop/${encodeURIComponent(slug)}`;
    setActiveStoreSlug(slug);
    setWorkspace('storefront');
  };

  const launchOwner = () => {
    window.location.hash = '#/owner';
    setWorkspace('owner');
  };

  const launchAdmin = () => {
    window.location.hash = '#/admin';
    setWorkspace('admin');
  };

  const launchAutoTelegramShop = () => {
    window.location.hash = '#/onboarding';
    setWorkspace('onboarding');
  };

  return (
    <div className="min-h-screen bg-[#eceffd] text-[#1e2547]">
      {/* Floating Top Bar */}
      <header className="sticky top-0 z-30 bg-[#eceffd]/90 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-3 pb-2">
          <div className="soft-card-sm flex items-center justify-between gap-4 px-4 sm:px-6 py-3">
            <button
              type="button"
              onClick={() => {
                window.location.hash = '';
                setWorkspace('hub');
              }}
              className="text-base sm:text-lg font-bold tracking-tight text-[#1e2547] whitespace-nowrap shrink-0"
            >
              SUPER MINI SHOP
            </button>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#6c7496]">
              {defaultStoreSlug && (
                <button
                  type="button"
                  onClick={() => launchStorefront(defaultStoreSlug)}
                  className="hover:text-[#544ee8] transition-colors whitespace-nowrap shrink-0"
                >
                  {t('hub.roleStorefront')}
                </button>
              )}
              <button
                type="button"
                onClick={launchOwner}
                className="hover:text-[#544ee8] transition-colors whitespace-nowrap shrink-0"
              >
                {t('hub.roleOwner')}
              </button>
              <button
                type="button"
                onClick={launchAdmin}
                className="hover:text-[#544ee8] transition-colors whitespace-nowrap shrink-0"
              >
                {t('hub.roleAdmin')}
              </button>
              <button
                type="button"
                onClick={launchAutoTelegramShop}
                className="hover:text-[#544ee8] transition-colors whitespace-nowrap shrink-0"
              >
                {t('hub.roleTelegram')}
              </button>
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={launchAutoTelegramShop}
                className="soft-btn-primary min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {t('hub.openWorkspace')}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Utility Strip */}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 py-2 text-xs text-[#7880a0]">
        <span className="font-medium truncate">{t('app.tagline')}</span>
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <LanguageToggle />
        </div>
      </div>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6 sm:py-10 space-y-10 sm:space-y-12">
        {backendUnavailable && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 max-w-3xl">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  Backend API Server Not Running on This URL ({backendErrorStatus ? `HTTP ${backendErrorStatus}` : '404 / 405'})
                </p>
                <p className="mt-0.5">
                  {backendErrorHint || (
                    <>
                      តំណភ្ជាប់នេះបើកតែ Static Frontend ប៉ុណ្ណោះ (គ្មាន Backend API)។ សូមបើកតាម Vercel URL, AI Studio Dev Preview ឬ Cloud Run ដើម្បីឱ្យ Telegram Mini App និង <code className="font-mono">/api/*</code> ដំណើរការ 100%។
                    </>
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void refreshPublicBootstrap()}
              className="rounded-full bg-white px-3.5 py-1.5 font-semibold text-amber-900 shadow-xs hover:bg-amber-100"
            >
              Retry
            </button>
          </div>
        )}

        <section className="max-w-3xl">
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#1e2547]">
            {t('hub.title')}
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-[#6c7496] leading-relaxed">
            {t('hub.subtitle')}
          </p>
        </section>

        {/* Role Portal Cards (Only Owner, Super Admin, Telegram Bot Auto-Setup + Live Storefront if available) */}
        <section
          className={`grid grid-cols-1 gap-5 ${
            defaultStoreSlug ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'
          }`}
        >
          {defaultStoreSlug && (
            <button
              type="button"
              onClick={() => launchStorefront(defaultStoreSlug)}
              className="soft-card group flex min-h-[44px] flex-col justify-between p-5 sm:p-6 text-left hover:-translate-y-0.5 transition-all"
            >
              <div>
                <div className="soft-icon-tile-solid flex h-11 w-11 items-center justify-center">
                  <ShoppingBag className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-base font-bold text-[#1e2547]">{t('hub.roleStorefront')}</h2>
                <p className="mt-1.5 text-sm text-[#7880a0] leading-relaxed">{t('hub.roleStorefrontDesc')}</p>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#544ee8] group-hover:translate-x-0.5 transition-transform">
                {t('hub.visitShop')} <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={launchOwner}
            className="soft-card group flex min-h-[44px] flex-col justify-between p-5 sm:p-6 text-left hover:-translate-y-0.5 transition-all"
          >
            <div>
              <div className="soft-icon-tile flex h-11 w-11 items-center justify-center">
                <Store className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-bold text-[#1e2547]">{t('hub.roleOwner')}</h2>
              <p className="mt-1.5 text-sm text-[#7880a0] leading-relaxed">{t('hub.roleOwnerDesc')}</p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#544ee8] group-hover:translate-x-0.5 transition-transform">
              {t('nav.dashboard')} <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={launchAdmin}
            className="soft-card group flex min-h-[44px] flex-col justify-between p-5 sm:p-6 text-left hover:-translate-y-0.5 transition-all"
          >
            <div>
              <div className="soft-icon-tile flex h-11 w-11 items-center justify-center">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-bold text-[#1e2547]">{t('hub.roleAdmin')}</h2>
              <p className="mt-1.5 text-sm text-[#7880a0] leading-relaxed">{t('hub.roleAdminDesc')}</p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#544ee8] group-hover:translate-x-0.5 transition-transform">
              {t('adminNav.overview')} <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={launchAutoTelegramShop}
            className="soft-card group flex min-h-[44px] flex-col justify-between p-5 sm:p-6 text-left hover:-translate-y-0.5 transition-all"
          >
            <div>
              <div className="soft-icon-tile flex h-11 w-11 items-center justify-center">
                <Bot className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-bold text-[#1e2547]">{t('hub.roleTelegram')}</h2>
              <p className="mt-1.5 text-sm text-[#7880a0] leading-relaxed">{t('hub.roleTelegramDesc')}</p>
            </div>
            <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#544ee8] group-hover:translate-x-0.5 transition-transform">
              {t('hub.openWorkspace')} <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </section>

        {/* Active Public Storefronts Directory */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
            <h2 className="text-lg sm:text-xl font-bold text-[#1e2547]">{t('hub.activeShopsTitle')}</h2>
            <span className="text-xs font-semibold text-[#7880a0] tabular-nums">
              {activeShops.length} shops
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {bootstrapLoading && shops.length === 0 ? (
              <div className="soft-card col-span-full p-8 text-center text-sm text-[#7880a0]">
                Loading live storefronts from server...
              </div>
            ) : shops.length === 0 ? (
              <div className="soft-card col-span-full p-8 text-center space-y-4">
                <p className="text-sm font-semibold text-[#1e2547]">
                  No live shops created yet.
                </p>
                <p className="text-xs text-[#7880a0]">
                  Launch your first shop automatically using your Telegram ID & Telegram account.
                </p>
                <button
                  type="button"
                  onClick={launchAutoTelegramShop}
                  className="soft-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold"
                >
                  <Bot className="h-4 w-4" />
                  {t('hub.openWorkspace')}
                </button>
              </div>
            ) : (
              shops.map((shop) => {
                const typeCfg = shopTypes.find((st) => st.slug === shop.shopTypeSlug);
                const shopProductCount = products.filter(
                  (p) => p.shopId === shop.id && p.status === 'active',
                ).length;
                return (
                  <div
                    key={shop.id}
                    className="soft-card flex flex-col overflow-hidden"
                  >
                    <div className="aspect-video w-full bg-[#eef0ff] overflow-hidden">
                      <SafeImage src={shop.bannerUrl} alt={pick(shop.name)} fallbackLabel={pick(shop.name)} />
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <div className="flex items-center gap-2 text-xs text-[#7880a0]">
                          <span>{typeCfg ? pick(typeCfg.name) : shop.shopTypeSlug}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{shop.currency}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{shopProductCount} items</span>
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-[#1e2547]">{pick(shop.name)}</h3>
                        <p className="mt-1 text-sm text-[#6c7496] line-clamp-2">{pick(shop.description)}</p>
                      </div>

                      <div className="mt-5 flex items-center justify-between pt-3 border-t border-[#eef0ff]">
                        <span className="font-mono text-xs text-[#7880a0]">/shop/{shop.slug}</span>
                        <button
                          type="button"
                          disabled={shop.status !== 'active'}
                          onClick={() => launchStorefront(shop.slug)}
                          className="soft-btn-primary min-h-[40px] rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
                        >
                          {shop.status === 'active' ? t('hub.visitShop') : shop.status}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
