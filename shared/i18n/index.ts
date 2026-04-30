import { createI18n } from 'vue-i18n'
import en from './locales/en.json'
import fr from './locales/fr.json'
import {
  detectBrowserLocale,
  hydrateRuntimeLocaleFromStorage,
  resolveLocaleFromPreference,
  setRuntimeLocale,
  type AppLocale,
  type PreferredInterfaceLanguage,
} from './runtime'

const messages = {
  fr,
  en,
}

export const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale: detectBrowserLocale(),
  fallbackLocale: 'en',
  messages,
})

export function applyInterfaceLanguage(preference: PreferredInterfaceLanguage): AppLocale {
  const locale = resolveLocaleFromPreference(preference)
  i18n.global.locale.value = locale
  setRuntimeLocale(locale)
  return locale
}

export async function applyInterfaceLanguageFromStorage(): Promise<AppLocale> {
  const locale = await hydrateRuntimeLocaleFromStorage()
  i18n.global.locale.value = locale
  return locale
}