import type { Lang } from '../types';

export const LANG_STORAGE_KEY = 'dentalisfolio_lang';
export const THEME_STORAGE_KEY = 'dentalisfolio_theme';
const LEGACY_LANG_KEY = 'dentfolio_lang';
const LEGACY_THEME_KEY = 'dentfolio_theme';

export function readStoredLang(): Lang {
  if (typeof window === 'undefined') return 'ar';
  try {
    const value =
      window.localStorage.getItem(LANG_STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_LANG_KEY);
    return value === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

export function persistLang(lang: Lang): void {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore
  }
}

export function readInitialDark(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const stored =
      window.localStorage.getItem(THEME_STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_THEME_KEY);
    if (stored === 'dark') return true;
    if (stored === 'light') return false;
  } catch {
    // ignore
  }
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

export function persistDark(dark: boolean): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light');
  } catch {
    // ignore
  }
}
