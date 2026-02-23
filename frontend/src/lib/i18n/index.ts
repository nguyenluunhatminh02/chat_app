import { create } from 'zustand';
import { en } from './locales/en';
import { vi } from './locales/vi';
import { ja } from './locales/ja';
import { ko } from './locales/ko';
import { zh } from './locales/zh';
import type { TranslationKeys } from './types';

export type Locale = 'en' | 'vi' | 'ja' | 'ko' | 'zh';

export const localeNames: Record<Locale, string> = {
  en: 'English',
  vi: 'Tiếng Việt',
  ja: '日本語',
  ko: '한국어',
  zh: '中文',
};

export const localeFlags: Record<Locale, string> = {
  en: '🇺🇸',
  vi: '🇻🇳',
  ja: '🇯🇵',
  ko: '🇰🇷',
  zh: '🇨🇳',
};

const translations: Record<Locale, TranslationKeys> = { en, vi, ja, ko, zh };

interface I18nState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, params?: Record<string, string | number>) => string;
}

function getNestedValue(obj: Record<string, unknown>, path: string): string {
  const keys = path.split('.');
  let current: unknown = obj;
  for (const key of keys) {
    if (current && typeof current === 'object' && key in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[key];
    } else {
      return path; // Return key as fallback
    }
  }
  return typeof current === 'string' ? current : path;
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    return params[key] !== undefined ? String(params[key]) : `{{${key}}}`;
  });
}

function getStoredLocale(): Locale {
  try {
    const stored = localStorage.getItem('app-locale');
    if (stored && stored in translations) return stored as Locale;
  } catch { /* ignore */ }
  // Auto-detect from browser
  const browserLang = navigator.language?.split('-')[0];
  if (browserLang && browserLang in translations) return browserLang as Locale;
  return 'en';
}

export const useI18n = create<I18nState>((set, get) => ({
  locale: getStoredLocale(),
  setLocale: (locale: Locale) => {
    localStorage.setItem('app-locale', locale);
    document.documentElement.lang = locale;
    set({ locale });
  },
  t: (key: string, params?: Record<string, string | number>) => {
    const { locale } = get();
    const dict = translations[locale] || translations.en;
    const value = getNestedValue(dict as unknown as Record<string, unknown>, key);
    return interpolate(value, params);
  },
}));

// Shorthand helper
export function t(key: string, params?: Record<string, string | number>): string {
  return useI18n.getState().t(key, params);
}
