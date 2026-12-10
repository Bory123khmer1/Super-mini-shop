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

  // Support clean hash-based deep links like #/shop/bory-coffee, #/shop/bory-coffee/order/BC-2026-1042?token=..., #/owner, #/admin, #/onboarding
  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash;
      if (hash.startsWith('#/shop/')) {
        const [pathPart, queryPart] = hash.replace('#/shop/', '').split('?');
        const parts = pathPart.split('/');
        const slug = parts[0];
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
        }
      } else if (hash === '#/owner') {
        setSharedOrderRef(null);
        setWorkspace('owner');
      } else if (hash === '#/admin') {
        setSharedOrderRef(null);
        setWorkspace('admin');
      } else if (hash === '#/onboarding') {
        setSharedOrderRef(null);
        setWorkspace('onboarding');
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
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
