import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { Language } from '../lib/schema'
import en from './en.json'
import ro from './ro.json'
import fr from './fr.json'

export const UI_LANG_KEY = 'pocketschool-ui-lang'
const supported: Language[] = ['en', 'ro', 'fr']

function initialLanguage(): Language {
  try {
    const saved = globalThis.localStorage?.getItem(UI_LANG_KEY)
    if (saved && supported.includes(saved as Language)) return saved as Language
  } catch { /* storage unavailable */ }
  return 'en'
}

export function setUiLanguage(lang: Language) {
  void i18n.changeLanguage(lang)
  if (typeof document !== 'undefined') document.documentElement.lang = lang
  try { globalThis.localStorage?.setItem(UI_LANG_KEY, lang) } catch { /* ignore */ }
}

const initial = initialLanguage()
if (typeof document !== 'undefined') document.documentElement.lang = initial

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ro: { translation: ro }, fr: { translation: fr } },
  lng: initial,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

export default i18n
