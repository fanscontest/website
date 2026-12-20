import * as en from './en.json'
import * as de from './de.json'
import * as fr from './fr.json'
import * as sw from './sw.json'
import * as zhCN from './zh-CN.json'
import * as es from './es.json'
import * as hi from './hi.json'
import * as ar from './ar.json'
import * as ptBR from './pt-BR.json'
import * as id from './id.json'
import * as ru from './ru.json'
import * as ja from './ja.json'
import * as tr from './tr.json'
import * as ko from './ko.json'
import * as vi from './vi.json'

export default {
  en,
  de,
  fr,
  sw,
  'zh-CN': zhCN,
  es,
  hi,
  ar,
  'pt-BR': ptBR,
  id,
  ru,
  ja,
  tr,
  ko,
  vi,
}

// Language metadata
export const LANGUAGE_METADATA = {
  en: { nativeName: 'English', code: 'en', rtl: false },
  de: { nativeName: 'Deutsch', code: 'de', rtl: false },
  fr: { nativeName: 'Français', code: 'fr', rtl: false },
  sw: { nativeName: 'Kiswahili', code: 'sw', rtl: false },
  'zh-CN': { nativeName: '简体中文', code: 'zh-CN', rtl: false },
  es: { nativeName: 'Español', code: 'es', rtl: false },
  hi: { nativeName: 'हिन्दी', code: 'hi', rtl: false },
  ar: { nativeName: 'العربية', code: 'ar', rtl: true },
  'pt-BR': { nativeName: 'Português (Brasil)', code: 'pt-BR', rtl: false },
  id: { nativeName: 'Bahasa Indonesia', code: 'id', rtl: false },
  ru: { nativeName: 'Русский', code: 'ru', rtl: false },
  ja: { nativeName: '日本語', code: 'ja', rtl: false },
  tr: { nativeName: 'Türkçe', code: 'tr', rtl: false },
  ko: { nativeName: '한국어', code: 'ko', rtl: false },
  vi: { nativeName: 'Tiếng Việt', code: 'vi', rtl: false },
}

// Supported locale codes
export const SUPPORTED_LOCALES = Object.keys(LANGUAGE_METADATA)

// Helper to get language native name
export const getLanguageNativeName = (code) => {
  return LANGUAGE_METADATA[code]?.nativeName || code
}

// Helper to check if locale is RTL
export const isRTL = (locale) => {
  return LANGUAGE_METADATA[locale]?.rtl === true
}

// Helper to normalize locale code
export const normalizeLocaleCode = (locale) => {
  if (!locale) return 'en'
  const normalized = locale.toLowerCase()
  // Map common variations to supported codes
  const localeMap = {
    'zh': 'zh-CN',
    'zh-hans': 'zh-CN',
    'pt': 'pt-BR',
    'pt-br': 'pt-BR',
  }
  return localeMap[normalized] || normalized
}
