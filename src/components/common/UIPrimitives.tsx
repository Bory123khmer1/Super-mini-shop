import React, {useState} from 'react';
import {AlertCircle, CheckCircle2, Info, Package, X} from 'lucide-react';
import {sanitizeSafeImageSrc} from '../../lib/sanitize';
import {useApp} from '../../stores/AppContext';
import {useTranslation} from '../../i18n';

export const SafeImage: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}> = ({src, alt, className = 'w-full h-full object-cover', fallbackLabel}) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeSafeImageSrc(src);

  if (!safeSrc || failed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#f4f6ff] text-[#7880a0] p-4 text-center">
        <Package className="h-7 w-7 text-[#9aa2c6] mb-2" />
        <span className="text-xs font-medium text-[#646d91] line-clamp-2">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

export const LanguageToggle: React.FC = () => {
  const {locale, setLocale} = useTranslation();
  return (
    <div className="inline-flex items-center rounded-xl bg-[#eef0ff] p-1">
      <button
        type="button"
        onClick={() => setLocale('km')}
        className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
          locale === 'km'
            ? 'bg-white text-[#544ee8] shadow-sm'
            : 'text-[#6c7496] hover:text-[#1e2547]'
        }`}
      >
        ខ្មែរ
      </button>
      <button
        type="button"
        onClick={() => setLocale('en')}
        className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 ${
          locale === 'en'
            ? 'bg-white text-[#544ee8] shadow-sm'
            : 'text-[#6c7496] hover:text-[#1e2547]'
        }`}
      >
        EN
      </button>
    </div>
  );
};

export const StatusLabel: React.FC<{
  tone: 'emerald' | 'amber' | 'red' | 'slate';
  label: string;
}> = ({tone, label}) => {
  const styles: Record<typeof tone, string> = {
    emerald: 'text-[#4f46e5]',
    amber: 'text-amber-600',
    red: 'text-rose-600',
    slate: 'text-[#7880a0]',
  };
  return <span className={`text-xs font-semibold ${styles[tone]}`}>{label}</span>;
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({title, description, actionLabel, onAction}) => (
  <div className="soft-card flex flex-col items-center justify-center py-14 px-6 text-center">
    <div className="soft-icon-tile flex h-12 w-12 items-center justify-center mb-3">
      <Package className="h-6 w-6" />
    </div>
    <h3 className="text-base font-semibold text-[#1e2547]">{title}</h3>
    <p className="mt-1.5 max-w-md text-sm text-[#7880a0]">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="soft-btn-primary mt-5 rounded-full px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ToastContainer: React.FC = () => {
  const {toasts, dismissToast} = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="soft-card-sm pointer-events-auto flex items-start gap-3 p-3.5"
        >
          {toast.type === 'success' && <CheckCircle2 className="h-4 w-4 text-[#544ee8] shrink-0 mt-0.5" />}
          {toast.type === 'error' && <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />}
          {toast.type === 'info' && <Info className="h-4 w-4 text-[#5b5fef] shrink-0 mt-0.5" />}
          <p className="text-sm text-[#1e2547] flex-1">{toast.message}</p>
          <button
            type="button"
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss notification"
            className="text-[#8d95b5] hover:text-[#1e2547]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
};
