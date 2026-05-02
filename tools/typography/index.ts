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

export type TypographyFontFamily = 'default' | 'atkinson' | 'lexend'

export interface TypographyOptions {
  textScalePercent?: number
  maxWidthCh?: number
  fontFamily?: TypographyFontFamily
  lineHeight?: number
  letterSpacingEm?: number
  wordSpacingEm?: number
  paragraphSpacingEm?: number
  noJustify?: boolean
  paused?: boolean
  analyzeOverflowsNow?: boolean
  startElementPick?: boolean
}

type TypographyRuntimeOptions = Required<
  Omit<TypographyOptions, 'analyzeOverflowsNow' | 'startElementPick'>
>

const TYPO_STYLE_ID = 'a11y-typo-dynamic'
const TYPO_CURSOR_STYLE_ID = 'a11y-typo-cursor'
const TYPO_PICK_HIGHLIGHT_STYLE_ID = 'a11y-typo-pick-highlight'
const TYPO_PICK_HIGHLIGHT_CLASS = 'a11y-typo-picked-element'
const FONT_LINK_ID = 'a11y-typo-font-import'

const FONT_FAMILY_CSS: Record<TypographyFontFamily, string | null> = {
  default: null,
  atkinson: '"Atkinson Hyperlegible", "Arial", system-ui, sans-serif',
  lexend: '"Lexend", "Arial", system-ui, sans-serif',
}

const FONT_HREF: Partial<Record<TypographyFontFamily, string>> = {
  atkinson:
    'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&display=swap',
  lexend: 'https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;700&display=swap',
}

const DEFAULT_OPTIONS: TypographyRuntimeOptions = {
  textScalePercent: 100,
  maxWidthCh: 65,
  fontFamily: 'default',
  lineHeight: 1.5,
  letterSpacingEm: 0.12,
  wordSpacingEm: 0.16,
  paragraphSpacingEm: 2,
  noJustify: false,
  paused: false,
}

function clampNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  step?: number,
): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback
  const clamped = Math.max(min, Math.min(max, value))
  if (typeof step === 'number' && step > 0) {
    const units = Math.round(clamped / step)
    return units * step
  }
  return clamped
}

function normalizeFontFamily(value: unknown): TypographyFontFamily {
  return value === 'atkinson' || value === 'lexend' || value === 'default'
    ? value
    : DEFAULT_OPTIONS.fontFamily
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function normalizeRuntimeOptions(raw: TypographyOptions): TypographyRuntimeOptions {
  return {
    textScalePercent: clampNumber(raw.textScalePercent, DEFAULT_OPTIONS.textScalePercent, 100, 200, 25),
    maxWidthCh: clampNumber(raw.maxWidthCh, DEFAULT_OPTIONS.maxWidthCh, 45, 85, 5),
    fontFamily: normalizeFontFamily(raw.fontFamily),
    lineHeight: clampNumber(raw.lineHeight, DEFAULT_OPTIONS.lineHeight, 1.2, 2.2, 0.05),
    letterSpacingEm: clampNumber(raw.letterSpacingEm, DEFAULT_OPTIONS.letterSpacingEm, 0, 0.25, 0.01),
    wordSpacingEm: clampNumber(raw.wordSpacingEm, DEFAULT_OPTIONS.wordSpacingEm, 0, 0.5, 0.01),
    paragraphSpacingEm: clampNumber(raw.paragraphSpacingEm, DEFAULT_OPTIONS.paragraphSpacingEm, 0, 3, 0.1),
    noJustify: normalizeBoolean(raw.noJustify, DEFAULT_OPTIONS.noJustify),
    paused: normalizeBoolean(raw.paused, DEFAULT_OPTIONS.paused),
  }
}

function formatNumber(value: number, digits = 2): string {
  return Number(value.toFixed(digits)).toString()
}

function ensureFontLink(fontFamily: TypographyFontFamily): void {
  const href = FONT_HREF[fontFamily]
  if (!href) {
    document.getElementById(FONT_LINK_ID)?.remove()
    return
  }

  const existing = document.getElementById(FONT_LINK_ID) as HTMLLinkElement | null
  if (existing) {
    if (existing.href === href) return
    existing.href = href
    return
  }

  const link = document.createElement('link')
  link.id = FONT_LINK_ID
  link.rel = 'stylesheet'
  link.href = href
  document.head.appendChild(link)
}

function removeDynamicStyle(): void {
  document.getElementById(TYPO_STYLE_ID)?.remove()
}

function applyDynamicStyle(options: TypographyRuntimeOptions): void {
  if (options.paused) {
    removeDynamicStyle()
    return
  }

  const fontCss = FONT_FAMILY_CSS[options.fontFamily]
  ensureFontLink(options.fontFamily)

  const styleContent = `
    html { font-size: ${formatNumber(options.textScalePercent, 0)}% !important; }
    * {
      line-height: ${formatNumber(options.lineHeight)} !important;
      letter-spacing: ${formatNumber(options.letterSpacingEm)}em !important;
      word-spacing: ${formatNumber(options.wordSpacingEm)}em !important;
      ${fontCss ? `font-family: ${fontCss} !important;` : ''}
    }
    p, li, dt, dd, blockquote {
      max-width: ${formatNumber(options.maxWidthCh, 0)}ch !important;
      margin-bottom: ${formatNumber(options.paragraphSpacingEm)}em !important;
    }
    ${
      options.noJustify
        ? `
    * { text-align: left !important; }
    [dir="rtl"] * { text-align: right !important; }
    `
        : ''
    }
  `

  const existing = document.getElementById(TYPO_STYLE_ID)
  if (existing) {
    existing.textContent = styleContent
    return
  }

  const style = document.createElement('style')
  style.id = TYPO_STYLE_ID
  style.textContent = styleContent
  document.head.appendChild(style)
}

function setPickCursor(): void {
  if (document.getElementById(TYPO_CURSOR_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = TYPO_CURSOR_STYLE_ID
  style.textContent = 'body * { cursor: crosshair !important; }'
  document.head.appendChild(style)
}

function clearPickCursor(): void {
  document.getElementById(TYPO_CURSOR_STYLE_ID)?.remove()
}

function highlightPickedElement(element: Element): void {
  document.getElementById(TYPO_PICK_HIGHLIGHT_STYLE_ID)?.remove()
  const style = document.createElement('style')
  style.id = TYPO_PICK_HIGHLIGHT_STYLE_ID
  style.textContent = `
    .${TYPO_PICK_HIGHLIGHT_CLASS} {
      outline: 3px solid #2f80ed !important;
      outline-offset: 2px !important;
    }
  `
  document.head.appendChild(style)
  document.querySelectorAll(`.${TYPO_PICK_HIGHLIGHT_CLASS}`).forEach((node) => {
    node.classList.remove(TYPO_PICK_HIGHLIGHT_CLASS)
  })
  element.classList.add(TYPO_PICK_HIGHLIGHT_CLASS)
}

function clearPickHighlight(): void {
  document.querySelectorAll(`.${TYPO_PICK_HIGHLIGHT_CLASS}`).forEach((node) => {
    node.classList.remove(TYPO_PICK_HIGHLIGHT_CLASS)
  })
  document.getElementById(TYPO_PICK_HIGHLIGHT_STYLE_ID)?.remove()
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

let currentOptions: TypographyRuntimeOptions = { ...DEFAULT_OPTIONS }
let isPickModeActive = false

function stopElementPickMode(): void {
  isPickModeActive = false
  document.removeEventListener('click', onPickClick, true)
  document.removeEventListener('keydown', onPickKeyDown, true)
  clearPickCursor()
}

async function emitPickedElementResult(element: Element): Promise<void> {
  await sendEventToUI({
    type: 'TOOL_RESULT_READY',
    toolId: 'typography',
    results: [
      {
        type: 'info',
        message: tRuntime('tools.typography.elementPicked'),
        element: serializeElement(element),
      },
    ],
  }).catch(() => {})
}

function onPickKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  event.preventDefault()
  event.stopPropagation()
  stopElementPickMode()
}

function onPickClick(event: MouseEvent): void {
  event.preventDefault()
  event.stopPropagation()
  const target = event.target
  if (!(target instanceof Element)) return
  highlightPickedElement(target)
  stopElementPickMode()
  void emitPickedElementResult(target)
}

function startElementPickMode(): void {
  if (isPickModeActive) return
  isPickModeActive = true
  setPickCursor()
  document.addEventListener('click', onPickClick, true)
  document.addEventListener('keydown', onPickKeyDown, true)
}

function clearTypographyStyles(): void {
  removeDynamicStyle()
  document.getElementById(FONT_LINK_ID)?.remove()
  clearPickHighlight()
}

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
    stopElementPickMode()
    clearTypographyStyles()
  },

  async cleanup(): Promise<void> {
    setActive('typography', false)
    stopElementPickMode()
    clearTypographyStyles()
    currentOptions = { ...DEFAULT_OPTIONS }
  },

  async configure(options: unknown): Promise<void> {
    const raw = options as TypographyOptions & { uiLocale?: AppLocale }
    if (raw.uiLocale === 'fr' || raw.uiLocale === 'en') {
      setRuntimeLocale(raw.uiLocale)
    }

    currentOptions = normalizeRuntimeOptions({
      ...currentOptions,
      ...raw,
    })
    applyDynamicStyle(currentOptions)

    if (raw.startElementPick === true) {
      startElementPickMode()
    }

    if (raw.analyzeOverflowsNow === true) {
      await reportOverflows()
    }
  },

  getSnapshot(): Record<string, unknown> {
    return {
      ...currentOptions,
    }
  },

  exportResult(): null {
    return null
  },
}
