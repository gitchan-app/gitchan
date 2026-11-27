import { initReactI18next } from 'react-i18next';

import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import enTranslation from './locales/en/translation.json';
import jaTranslation from './locales/ja/translation.json';
import koTranslation from './locales/ko/translation.json';

export const SUPPORTED_LANGUAGES = {
  system: 'system',
  en: 'en',
  ko: 'ko',
  ja: 'ja',
} as const;

export type Language = keyof typeof SUPPORTED_LANGUAGES;

export const DEFAULT_LANGUAGE: Language = 'system';

const resources = {
  en: { translation: enTranslation },
  ko: { translation: koTranslation },
  ja: { translation: jaTranslation },
};

export const LANGUAGE_STORAGE_KEY = 'gitchan-language';

/**
 * Tests must never depend on the host machine's locale, otherwise snapshots
 * rendered on a Korean or Japanese machine differ from CI. Passing an explicit
 * `lng` makes i18next skip language detection entirely.
 */
const isTestEnvironment = process.env.NODE_ENV === 'test';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    ...(isTestEnvironment ? { lng: 'en' } : {}),
    debug: process.env.NODE_ENV === 'development',
    interpolation: {
      escapeValue: false,
    },
    detection: {
      order: ['localStorage', 'navigator'],
      /**
       * Never cache the *detected* language. Writing it on first launch would
       * pin the app to whatever the OS reported, so the language selector would
       * show "Korean" instead of "System" and the app would stop following OS
       * language changes. `changeLanguage()` below is the only writer.
       */
      caches: [],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
    },
  });

export function changeLanguage(language: Language): void {
  if (language === 'system') {
    const systemLanguage = navigator.language.split('-')[0];
    const supportedLang = Object.keys(resources).includes(systemLanguage)
      ? systemLanguage
      : 'en';
    i18n.changeLanguage(supportedLang);
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
  } else {
    i18n.changeLanguage(language);
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  }
}

export function getCurrentLanguage(): Language {
  const storedLanguage = localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (storedLanguage && storedLanguage in SUPPORTED_LANGUAGES) {
    return storedLanguage as Language;
  }
  return 'system';
}

export default i18n;
