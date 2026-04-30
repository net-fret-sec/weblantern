import { reactive, watch } from "vue"
import type { IntensityAdjustableSimPreset, VisualSimIntensityByPreset } from "../../tools/visual-sim/index"

export type MockInterfaceLanguage = "auto" | "fr" | "en" | "es" | "de"
export type MockPanelDensity = "compact" | "comfortable" | "large"

export interface ExtensionConfigMockState {
  language: MockInterfaceLanguage
  highlightColor: string
  showKeyboardTabInFocusMarkers: boolean
  visualSimIntensityByPreset: VisualSimIntensityByPreset
  density: MockPanelDensity
  autosave: boolean
  cloudSync: boolean
  statusMessage: string
}

interface PersistedExtensionConfig {
  language: MockInterfaceLanguage
  highlightColor: string
  showKeyboardTabInFocusMarkers: boolean
  visualSimIntensityByPreset: VisualSimIntensityByPreset
  density: MockPanelDensity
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
  schema: "a11y-buddy-config"
  version: 1
  generatedAt: string
  config: PersistedExtensionConfig
}

const STORAGE_KEY = "a11yBuddy.uiConfig.v1"

const initialConfigState: ExtensionConfigMockState = {
  language: "auto",
  highlightColor: "#ffbf47",
  showKeyboardTabInFocusMarkers: false,
  visualSimIntensityByPreset: { ...DEFAULT_VISUAL_SIM_INTENSITY_BY_PRESET },
  density: "comfortable",
  autosave: true,
  cloudSync: false,
  statusMessage: "Aucune sauvegarde locale pour le moment.",
}

const mockConfigState = reactive<ExtensionConfigMockState>({
  ...initialConfigState,
})

let hydrated = false
let hydrationPromise: Promise<void> | null = null
let persistTimer: ReturnType<typeof setTimeout> | null = null

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isAllowedLanguage(value: unknown): value is MockInterfaceLanguage {
  return value === "auto" || value === "fr" || value === "en" || value === "es" || value === "de"
}

function isAllowedDensity(value: unknown): value is MockPanelDensity {
  return value === "compact" || value === "comfortable" || value === "large"
}

function normalizeHighlightColor(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!/^#[0-9a-fA-F]{6}$/.test(trimmed)) return null
  return trimmed.toLowerCase()
}

function setStatus(message: string): void {
  mockConfigState.statusMessage = message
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
    language: mockConfigState.language,
    highlightColor: mockConfigState.highlightColor,
    showKeyboardTabInFocusMarkers: mockConfigState.showKeyboardTabInFocusMarkers,
    visualSimIntensityByPreset: { ...mockConfigState.visualSimIntensityByPreset },
    density: mockConfigState.density,
    autosave: mockConfigState.autosave,
    cloudSync: mockConfigState.cloudSync,
  }
}

function applyPersistedConfig(config: PersistedExtensionConfig): void {
  mockConfigState.language = config.language
  mockConfigState.highlightColor = config.highlightColor
  mockConfigState.showKeyboardTabInFocusMarkers = config.showKeyboardTabInFocusMarkers
  mockConfigState.visualSimIntensityByPreset = { ...config.visualSimIntensityByPreset }
  mockConfigState.density = config.density
  mockConfigState.autosave = config.autosave
  mockConfigState.cloudSync = config.cloudSync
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
  await browser.storage.local.set({ [STORAGE_KEY]: config })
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
    void persistNow("Configuration locale sauvegardee.").catch(() => {
      setStatus("Erreur lors de la sauvegarde locale.")
    })
  }, 180)
}

export async function hydrateMockConfig(): Promise<void> {
  if (hydrated) return
  if (hydrationPromise) return hydrationPromise

  hydrationPromise = (async () => {
    try {
      const payload = await browser.storage.local.get(STORAGE_KEY)
      const parsed = parsePersistedConfig(payload?.[STORAGE_KEY])

      if (parsed) {
        applyPersistedConfig(parsed)
        setStatus("Configuration locale chargee.")
      }
    } catch {
      setStatus("Impossible de lire la configuration locale.")
    } finally {
      hydrated = true
    }
  })()

  await hydrationPromise
  hydrationPromise = null
}

export function buildConfigExportPayload(): ExportedExtensionConfig {
  return {
    schema: "a11y-buddy-config",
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
    throw new Error("Le fichier n'est pas un JSON valide.")
  }

  const candidate = isObject(raw) && "config" in raw ? (raw as Record<string, unknown>).config : raw
  const parsed = parsePersistedConfig(candidate)

  if (!parsed) {
    throw new Error("Le schema du fichier est invalide pour cette version.")
  }

  applyPersistedConfig(parsed)
  await persistNow("Configuration importee et sauvegardee localement.")
}

function markExportDone(fileName: string): void {
  setStatus(`Fichier exporte: ${fileName}`)
}

function resetMockConfig(): void {
  applyPersistedConfig({
    language: initialConfigState.language,
    highlightColor: initialConfigState.highlightColor,
    showKeyboardTabInFocusMarkers: initialConfigState.showKeyboardTabInFocusMarkers,
    visualSimIntensityByPreset: { ...initialConfigState.visualSimIntensityByPreset },
    density: initialConfigState.density,
    autosave: initialConfigState.autosave,
    cloudSync: initialConfigState.cloudSync,
  })
  void persistNow("Configuration reinitialisee et sauvegardee localement.").catch(() => {
    setStatus("Configuration reinitialisee, mais la sauvegarde locale a echoue.")
  })
}

watch(
  () => `${mockConfigState.language}|${mockConfigState.highlightColor}|${mockConfigState.showKeyboardTabInFocusMarkers}|${JSON.stringify(mockConfigState.visualSimIntensityByPreset)}|${mockConfigState.density}|${mockConfigState.autosave}|${mockConfigState.cloudSync}`,
  () => {
    schedulePersist()
  },
)

export function useExtensionConfigMock() {
  return {
    mockConfigState,
    hydrateMockConfig,
    resetMockConfig,
    buildConfigExportPayload,
    importConfigFromJsonString,
    markExportDone,
  }
}
