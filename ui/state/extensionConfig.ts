import { reactive, watch } from "vue"
import type { IntensityAdjustableSimPreset, VisualSimIntensityByPreset } from "../../tools/visual-sim/index"
import { i18n } from "../../shared/i18n"

export type ExtensionInterfaceLanguage = "auto" | "fr" | "en" | "es" | "de"
export type ExtensionPanelDensity = "compact" | "comfortable" | "large"

export interface ExtensionConfigState {
  language: ExtensionInterfaceLanguage
  highlightColor: string
  showKeyboardTabInFocusMarkers: boolean
  visualSimIntensityByPreset: VisualSimIntensityByPreset
  density: ExtensionPanelDensity
  autosave: boolean
  cloudSync: boolean
  statusMessage: string
}

interface PersistedExtensionConfig {
  language: ExtensionInterfaceLanguage
  highlightColor: string
  showKeyboardTabInFocusMarkers: boolean
  visualSimIntensityByPreset: VisualSimIntensityByPreset
  density: ExtensionPanelDensity
  autosave: boolean
  cloudSync: boolean
}

const DEFAULT_VISUAL_SIM_INTENSITY_BY_PRESET: VisualSimIntensityByPreset = {
  grayscale: 0.7,
  "low-contrast": 0.55,
  blur: 0.45,
  "tunnel-vision-mouse": 0.6,
  "peripheral-blur-mouse": 0.55,
  glare: 0.5,
  floaters: 0.5,
}

export interface ExportedExtensionConfig {
  schema: "weblantern-config"
  version: 1
  generatedAt: string
  config: PersistedExtensionConfig
}

export const EXTENSION_CONFIG_STORAGE_KEY = "weblantern.uiConfig.v1"
export const LEGACY_EXTENSION_CONFIG_STORAGE_KEY = "a11yBuddy.uiConfig.v1"

const initialConfigState: ExtensionConfigState = {
  language: "auto",
  highlightColor: "#ffbf47",
  showKeyboardTabInFocusMarkers: false,
  visualSimIntensityByPreset: { ...DEFAULT_VISUAL_SIM_INTENSITY_BY_PRESET },
  density: "comfortable",
  autosave: true,
  cloudSync: false,
  statusMessage: i18n.global.t("extensionConfig.status.noLocalSaveYet"),
}

const extensionConfigState = reactive<ExtensionConfigState>({
  ...initialConfigState,
})

let hydrated = false
let hydrationPromise: Promise<void> | null = null
let persistTimer: ReturnType<typeof setTimeout> | null = null

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isAllowedLanguage(value: unknown): value is ExtensionInterfaceLanguage {
  return value === "auto" || value === "fr" || value === "en" || value === "es" || value === "de"
}

function isAllowedDensity(value: unknown): value is ExtensionPanelDensity {
  return value === "compact" || value === "comfortable" || value === "large"
}

function normalizeHighlightColor(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!/^#[0-9a-fA-F]{6}$/.test(trimmed)) return null
  return trimmed.toLowerCase()
}

function setStatus(message: string): void {
  extensionConfigState.statusMessage = message
}

function t(key: string, params?: Record<string, unknown>): string {
  return params ? i18n.global.t(key, params) : i18n.global.t(key)
}

function normalizeVisualSimIntensityByPreset(value: unknown): VisualSimIntensityByPreset {
  const normalized: VisualSimIntensityByPreset = { ...DEFAULT_VISUAL_SIM_INTENSITY_BY_PRESET }
  if (!isObject(value)) return normalized

  for (const preset of Object.keys(DEFAULT_VISUAL_SIM_INTENSITY_BY_PRESET) as IntensityAdjustableSimPreset[]) {
    const raw = value[preset]
    if (typeof raw === "number" && Number.isFinite(raw)) {
      normalized[preset] = Math.max(0, Math.min(1, raw))
    }
  }

  return normalized
}

function toPersistedConfig(): PersistedExtensionConfig {
  return {
    language: extensionConfigState.language,
    highlightColor: extensionConfigState.highlightColor,
    showKeyboardTabInFocusMarkers: extensionConfigState.showKeyboardTabInFocusMarkers,
    visualSimIntensityByPreset: { ...extensionConfigState.visualSimIntensityByPreset },
    density: extensionConfigState.density,
    autosave: extensionConfigState.autosave,
    cloudSync: extensionConfigState.cloudSync,
  }
}

function applyPersistedConfig(config: PersistedExtensionConfig): void {
  extensionConfigState.language = config.language
  extensionConfigState.highlightColor = config.highlightColor
  extensionConfigState.showKeyboardTabInFocusMarkers = config.showKeyboardTabInFocusMarkers
  extensionConfigState.visualSimIntensityByPreset = { ...config.visualSimIntensityByPreset }
  extensionConfigState.density = config.density
  extensionConfigState.autosave = config.autosave
  extensionConfigState.cloudSync = config.cloudSync
}

function parsePersistedConfig(raw: unknown): PersistedExtensionConfig | null {
  if (!isObject(raw)) return null

  const language = isAllowedLanguage(raw.language) ? raw.language : null
  const highlightColor = normalizeHighlightColor(raw.highlightColor)
  const showKeyboardTabInFocusMarkers =
    typeof raw.showKeyboardTabInFocusMarkers === "boolean"
      ? raw.showKeyboardTabInFocusMarkers
      : null
  const visualSimIntensityByPreset = normalizeVisualSimIntensityByPreset(raw.visualSimIntensityByPreset)
  const density = isAllowedDensity(raw.density) ? raw.density : null
  const autosave = typeof raw.autosave === "boolean" ? raw.autosave : null
  const cloudSync = typeof raw.cloudSync === "boolean" ? raw.cloudSync : null

  if (
    !language ||
    !highlightColor ||
    showKeyboardTabInFocusMarkers == null ||
    !density ||
    autosave == null ||
    cloudSync == null
  ) {
    return null
  }

  return {
    language,
    highlightColor,
    showKeyboardTabInFocusMarkers,
    visualSimIntensityByPreset,
    density,
    autosave,
    cloudSync,
  }
}

async function persistNow(message?: string): Promise<void> {
  const config = toPersistedConfig()
  await browser.storage.local.set({ [EXTENSION_CONFIG_STORAGE_KEY]: config })
  if (message) {
    setStatus(message)
  }
}

function schedulePersist(): void {
  if (!hydrated) return

  if (persistTimer) {
    clearTimeout(persistTimer)
  }

  persistTimer = setTimeout(() => {
    void persistNow(t("extensionConfig.status.savedLocally")).catch(() => {
      setStatus(t("extensionConfig.status.saveError"))
    })
  }, 180)
}

export async function hydrateExtensionConfig(): Promise<void> {
  if (hydrated) return
  if (hydrationPromise) return hydrationPromise

  hydrationPromise = (async () => {
    try {
      const payload = await browser.storage.local.get([
        EXTENSION_CONFIG_STORAGE_KEY,
        LEGACY_EXTENSION_CONFIG_STORAGE_KEY,
      ])
      const rawConfig =
        payload?.[EXTENSION_CONFIG_STORAGE_KEY] ?? payload?.[LEGACY_EXTENSION_CONFIG_STORAGE_KEY]
      const parsed = parsePersistedConfig(rawConfig)

      if (parsed) {
        applyPersistedConfig(parsed)
        setStatus(t("extensionConfig.status.loadedLocally"))
      }
    } catch {
      setStatus(t("extensionConfig.status.readError"))
    } finally {
      hydrated = true
    }
  })()

  await hydrationPromise
  hydrationPromise = null
}

export function buildConfigExportPayload(): ExportedExtensionConfig {
  return {
    schema: "weblantern-config",
    version: 1,
    generatedAt: new Date().toISOString(),
    config: toPersistedConfig(),
  }
}

export async function importConfigFromJsonString(content: string): Promise<void> {
  let raw: unknown

  try {
    raw = JSON.parse(content)
  } catch {
    throw new Error(t("extensionConfig.errors.invalidJson"))
  }

  const candidate = isObject(raw) && "config" in raw ? (raw as Record<string, unknown>).config : raw
  const parsed = parsePersistedConfig(candidate)

  if (!parsed) {
    throw new Error(t("extensionConfig.errors.invalidSchema"))
  }

  applyPersistedConfig(parsed)
  await persistNow(t("extensionConfig.status.importedAndSaved"))
}

function markExportDone(fileName: string): void {
  setStatus(t("extensionConfig.status.fileExported", { fileName }))
}

function resetExtensionConfig(): void {
  applyPersistedConfig({
    language: initialConfigState.language,
    highlightColor: initialConfigState.highlightColor,
    showKeyboardTabInFocusMarkers: initialConfigState.showKeyboardTabInFocusMarkers,
    visualSimIntensityByPreset: { ...initialConfigState.visualSimIntensityByPreset },
    density: initialConfigState.density,
    autosave: initialConfigState.autosave,
    cloudSync: initialConfigState.cloudSync,
  })
  void persistNow(t("extensionConfig.status.resetAndSaved")).catch(() => {
    setStatus(t("extensionConfig.status.resetButSaveFailed"))
  })
}

watch(
  () => `${extensionConfigState.language}|${extensionConfigState.highlightColor}|${extensionConfigState.showKeyboardTabInFocusMarkers}|${JSON.stringify(extensionConfigState.visualSimIntensityByPreset)}|${extensionConfigState.density}|${extensionConfigState.autosave}|${extensionConfigState.cloudSync}`,
  () => {
    schedulePersist()
  },
)

export function useExtensionConfig() {
  return {
    extensionConfigState,
    hydrateExtensionConfig,
    resetExtensionConfig,
    buildConfigExportPayload,
    importConfigFromJsonString,
    markExportDone,
  }
}
