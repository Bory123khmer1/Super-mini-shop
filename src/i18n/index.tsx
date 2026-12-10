import React, {createContext, useContext, useEffect, useState} from 'react';
import en from './en.json';
import km from './km.json';
import type {BilingualText, Currency, Locale} from '../types';

const dictionaries: Record<Locale, typeof en> = {
  km,
  en,
};

const STORAGE_LANG_KEY = 'sms_ui_locale';

interface I18nContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  t: (path: string) => string;
  pick: (text: BilingualText | undefined | null) => string;
  formatDualPrice: (
    usdAmount: number,
    primaryCurrency?: Currency,
    exchangeRate?: number,
  ) => {primary: string; secondary: string};
  formatDate: (iso: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [locale, setLocaleState] = useState<Locale>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LANG_KEY);
      return saved === 'en' || saved === 'km' ? saved : 'km';
    } catch {
      return 'km';
    }
  });

  useEffect(() => {
    document.documentElement.lang = locale;
    try {
      localStorage.setItem(STORAGE_LANG_KEY, locale);
    } catch {
      // ignore storage failure
    }
  }, [locale]);

  const setLocale = (loc: Locale) => setLocaleState(loc);

  const t = (path: string): string => {
    const parts = path.split('.');
    let cursor: unknown = dictionaries[locale];
    for (const part of parts) {
      if (cursor && typeof cursor === 'object' && part in cursor) {
        cursor = (cursor as Record<string, unknown>)[part];
      } else {
        cursor = undefined;
        break;
      }
    }
    if (typeof cursor === 'string') return cursor;

    // Fallback to English
    let fallback: unknown = dictionaries.en;
    for (const part of parts) {
      if (fallback && typeof fallback === 'object' && part in fallback) {
        fallback = (fallback as Record<string, unknown>)[part];
      } else {
        return path;
      }
    }
    return typeof fallback === 'string' ? fallback : path;
  };

  const pick = (text: BilingualText | undefined | null): string => {
    if (!text) return '';
    return text[locale] || text.en || text.km || '';
  };

  const formatDualPrice = (
    usdAmount: number,
    primaryCurrency: Currency = 'USD',
    exchangeRate = 4100,
  ) => {
    const usdStr = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(usdAmount);

    const khrValue = Math.round((usdAmount * exchangeRate) / 100) * 100;
    const khrStr = `${new Intl.NumberFormat('en-US').format(khrValue)} ៛`;

    return primaryCurrency === 'KHR'
      ? {primary: khrStr, secondary: usdStr}
      : {primary: usdStr, secondary: khrStr};
  };

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(locale === 'km' ? 'km-KH' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  return (
    <I18nContext.Provider
      value={{locale, setLocale, t, pick, formatDualPrice, formatDate}}
    >
      {children}
    </I18nContext.Provider>
  );
};

export function useTranslation() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useTranslation must be used within I18nProvider');
  return ctx;
}
