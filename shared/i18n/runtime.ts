import en from './locales/en.json'
import fr from './locales/fr.json'

export type AppLocale = 'fr' | 'en'
export type PreferredInterfaceLanguage = 'auto' | 'fr' | 'en' | 'es' | 'de'

const STORAGE_KEY = 'weblantern.uiConfig.v1'
const LEGACY_STORAGE_KEY = 'a11yBuddy.uiConfig.v1'

const catalogs: Record<AppLocale, Record<string, unknown>> = {
  fr,
  en,
}

let runtimeLocale: AppLocale = detectBrowserLocale()

export function detectBrowserLocale(): AppLocale {
  const userLocale = typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : 'fr'
  return userLocale.startsWith('fr') ? 'fr' : 'en'
}

export function resolveLocaleFromPreference(preference: PreferredInterfaceLanguage): AppLocale {
  if (preference === 'fr') return 'fr'
  if (preference === 'en') return 'en'
  return detectBrowserLocale()
}

export function setRuntimeLocale(locale: AppLocale): void {
  runtimeLocale = locale
}

export function getRuntimeLocale(): AppLocale {
  return runtimeLocale
}

export async function hydrateRuntimeLocaleFromStorage(): Promise<AppLocale> {
  if (typeof browser === 'undefined' || !browser.storage?.local) {
    return runtimeLocale
  }

  try {
    const payload = await browser.storage.local.get([STORAGE_KEY, LEGACY_STORAGE_KEY])
    const raw = payload?.[STORAGE_KEY] ?? payload?.[LEGACY_STORAGE_KEY]
    const language =
      typeof raw === 'object' &&
      raw !== null &&
      'language' in raw &&
      typeof (raw as { language?: unknown }).language === 'string'
        ? ((raw as { language: PreferredInterfaceLanguage }).language ?? 'auto')
        : 'auto'

    runtimeLocale = resolveLocaleFromPreference(language)
  } catch {
    runtimeLocale = detectBrowserLocale()
  }

  return runtimeLocale
}

function readPath(obj: Record<string, unknown>, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, part) => {
    if (typeof acc !== 'object' || acc == null) return undefined
    return (acc as Record<string, unknown>)[part]
  }, obj)
}

function interpolate(template: string, params?: Record<string, unknown>): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => {
    const value = params[key]
    return value == null ? `{${key}}` : String(value)
  })
}

export function tRuntime(
  key: string,
  params?: Record<string, unknown>,
  locale: AppLocale = runtimeLocale,
): string {
  const localized = readPath(catalogs[locale], key)
  if (typeof localized === 'string') return interpolate(localized, params)

  const fallback = readPath(catalogs.en, key)
  if (typeof fallback === 'string') return interpolate(fallback, params)

  return key
}
