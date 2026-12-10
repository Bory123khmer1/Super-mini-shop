import React, {useEffect} from 'react';
import {ToastContainer} from './components/common/UIPrimitives';
import {SuperAdminView} from './features/admin/SuperAdminView';
import {RoleHubView} from './features/hub/RoleHubView';
import {TelegramWizardView} from './features/onboarding/TelegramWizardView';
import {OwnerDashboardView} from './features/owner/OwnerDashboardView';
import {PublicStorefrontView} from './features/storefront/PublicStorefrontView';
import {I18nProvider} from './i18n';
import {AppProvider, useApp} from './stores/AppContext';

const AppShell: React.FC = () => {
  const {workspace, setWorkspace, setActiveStoreSlug, setSharedOrderRef} = useApp();

  // Support clean hash-based deep links (#/shop/<slug>, #/shop/<slug>/order/<orderNumber>?token=..., #/owner, #/admin, #/onboarding)
  // and Telegram Mini App direct shop startapp links (?tgWebAppStartParam=shop_<slug> or WebApp.initDataUnsafe.start_param).
  useEffect(() => {
    const syncFromLocation = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#/shop/')) {
        const [pathPart, queryPart] = hash.replace('#/shop/', '').split('?');
        const parts = pathPart.split('/');
        const slug = decodeURIComponent(parts[0] || '');
        if (slug) {
          setActiveStoreSlug(slug);
          setWorkspace('storefront');
          if (parts[1] === 'order' && parts[2]) {
            const params = new URLSearchParams(queryPart || '');
            setSharedOrderRef({
              shopSlug: slug,
              orderNumber: decodeURIComponent(parts[2]),
              token: params.get('token') || undefined,
              pay: params.get('pay') === '1',
            });
          } else {
            setSharedOrderRef(null);
          }
          return;
        }
      } else if (hash === '#/owner') {
        setSharedOrderRef(null);
        setWorkspace('owner');
        return;
      } else if (hash === '#/admin') {
        setSharedOrderRef(null);
        setWorkspace('admin');
        return;
      } else if (hash === '#/onboarding') {
        setSharedOrderRef(null);
        setWorkspace('onboarding');
        return;
      }

      // Check Telegram Mini App start_param or query param (?tgWebAppStartParam=shop_<slug> / ?startapp=shop_<slug> / ?shop=<slug>)
      const searchParams = new URLSearchParams(window.location.search);
      const tgStartParam =
        (
          window as Window & {
            Telegram?: {
              WebApp?: {
                initDataUnsafe?: {
                  start_param?: string;
                };
              };
            };
          }
        ).Telegram?.WebApp?.initDataUnsafe?.start_param ||
        searchParams.get('tgWebAppStartParam') ||
        searchParams.get('startapp') ||
        '';
      const directShopQuery = searchParams.get('shop') || '';
      const resolvedSlug = tgStartParam.startsWith('shop_')
        ? tgStartParam.slice('shop_'.length)
        : directShopQuery;

      if (resolvedSlug) {
        setSharedOrderRef(null);
        setActiveStoreSlug(resolvedSlug);
        setWorkspace('storefront');
        return;
      }

      // If opened inside Telegram Bot Mini App at root (without shop deep-link or hash route),
      // jump straight to 1-choice Shop Type setup / auto-pulled owner shop view.
      const tgApp = (
        window as Window & {
          Telegram?: {
            WebApp?: {
              initData?: string;
              initDataUnsafe?: {
                user?: {id?: number | string};
              };
            };
          };
        }
      ).Telegram?.WebApp;
      if (!hash && (tgApp?.initData || tgApp?.initDataUnsafe?.user?.id || searchParams.get('tgWebAppData'))) {
        setSharedOrderRef(null);
        setWorkspace('onboarding');
      }
    };
    syncFromLocation();
    window.addEventListener('hashchange', syncFromLocation);
    return () => window.removeEventListener('hashchange', syncFromLocation);
  }, [setActiveStoreSlug, setSharedOrderRef, setWorkspace]);

  return (
    <>
      {workspace === 'hub' && <RoleHubView />}
      {workspace === 'onboarding' && <TelegramWizardView />}
      {workspace === 'owner' && <OwnerDashboardView />}
      {workspace === 'storefront' && <PublicStorefrontView />}
      {workspace === 'admin' && <SuperAdminView />}
      <ToastContainer />
    </>
  );
};

export default function App() {
  return (
    <I18nProvider>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </I18nProvider>
  );
}
