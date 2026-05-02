import type { AnalysisResult, ToolModule } from '../../shared/types'
import { setActive } from '../registry'
import { findOverflowingElements, serializeElement } from '../../core/dom/utils'
import { sendEventToUI } from '../../shared/messages'
import {
  hydrateRuntimeLocaleFromStorage,
  setRuntimeLocale,
  tRuntime,
  type AppLocale,
} from '../../shared/i18n/runtime'

// ─── Presets typographiques ───────────────────────────────────────────────────

export type TypoPreset =
  | 'wcag-spacing'
  | 'readable-font'
  | 'enlarged-text'
  | 'limited-width'
  | 'no-justify'

const PRESET_STYLES: Record<TypoPreset, string> = {
  'wcag-spacing': `
    * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
    p { margin-bottom: 2em !important; }
  `,
  'readable-font': `
    * { font-family: "Atkinson Hyperlegible", "Arial", system-ui, sans-serif !important; }
  `,
  'enlarged-text': `
    html { font-size: 125% !important; }
  `,
  'limited-width': `
    p, li, dt, dd, blockquote { max-width: 65ch !important; }
  `,
  'no-justify': `
    * { text-align: left !important; }
    [dir="rtl"] * { text-align: right !important; }
  `,
}

const STYLE_ID_PREFIX = 'a11y-typo-'

// ─── Atkinson Hyperlegible via Google Fonts ───────────────────────────────────

const FONT_STYLE_ID = 'a11y-typo-font-import'

function injectFont(): void {
  if (document.getElementById(FONT_STYLE_ID)) return
  const link = document.createElement('link')
  link.id = FONT_STYLE_ID
  link.rel = 'stylesheet'
  link.href =
    'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&display=swap'
  document.head.appendChild(link)
}

function applyPreset(preset: TypoPreset): void {
  if (document.getElementById(STYLE_ID_PREFIX + preset)) return

  if (preset === 'readable-font') injectFont()

  const style = document.createElement('style')
  style.id = STYLE_ID_PREFIX + preset
  style.textContent = PRESET_STYLES[preset]
  document.head.appendChild(style)
}

function removePreset(preset: TypoPreset): void {
  document.getElementById(STYLE_ID_PREFIX + preset)?.remove()
}

function removeAllPresets(): void {
  for (const preset of Object.keys(PRESET_STYLES) as TypoPreset[]) {
    removePreset(preset)
  }
}

// ─── Analyse des débordements ─────────────────────────────────────────────────

async function reportOverflows(): Promise<void> {
  const overflowing = findOverflowingElements(document.body)
  const results: AnalysisResult[] = overflowing.map((el) => ({
    type: 'warning',
    message: tRuntime('tools.typography.overflowDetected'),
    element: serializeElement(el),
  }))

  if (results.length === 0) {
    results.push({
      type: 'info',
      message: tRuntime('tools.typography.noOverflowDetected'),
    })
  }

  await sendEventToUI({
    type: 'TOOL_RESULT_READY',
    toolId: 'typography',
    results,
  }).catch(() => {})
}

// ─── Outil ───────────────────────────────────────────────────────────────────

export interface TypographyOptions {
  presets: TypoPreset[]
  analyzeOverflows?: boolean
}

const activePresets = new Set<TypoPreset>()

export const typographyTool: ToolModule = {
  id: 'typography',
  label: tRuntime('tools.typography.label'),
  description: tRuntime('tools.typography.description'),

  async enable(): Promise<void> {
    await hydrateRuntimeLocaleFromStorage()
    setActive('typography', true)
  },

  async disable(): Promise<void> {
    setActive('typography', false)
    removeAllPresets()
    activePresets.clear()
  },

  async cleanup(): Promise<void> {
    setActive('typography', false)
    removeAllPresets()
    activePresets.clear()
  },

  async configure(options: unknown): Promise<void> {
    const raw = options as TypographyOptions & { uiLocale?: AppLocale }
    if (raw.uiLocale === 'fr' || raw.uiLocale === 'en') {
      setRuntimeLocale(raw.uiLocale)
    }

    const { presets = [], analyzeOverflows } = raw
    // Activer les nouveaux presets
    for (const preset of presets) {
      if (!activePresets.has(preset)) {
        applyPreset(preset)
        activePresets.add(preset)
      }
    }
    // Désactiver les presets retirés
    for (const preset of activePresets) {
      if (!presets.includes(preset)) {
        removePreset(preset)
        activePresets.delete(preset)
      }
    }
    if (analyzeOverflows) {
      await reportOverflows()
    }
  },

  getSnapshot(): Record<string, unknown> {
    return {
      presets: [...activePresets],
    }
  },

  exportResult(): null {
    return null
  },
}
