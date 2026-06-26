import type { AnalysisResult, ToolModule } from '../../shared/types'
import { setActive } from '../registry'
import { serializeElement } from '../../core/dom/utils'
import {
  analyzeStaticContrast,
  hideFocusPathOverlayForCapture,
} from '../../core/contrast/renderedContrast'
import { captureVisibleTabImage } from '../../shared/capture'
import { sendEventToUI } from '../../shared/messages'
import {
  hydrateRuntimeLocaleFromStorage,
  setRuntimeLocale,
  tRuntime,
  type AppLocale,
} from '../../shared/i18n/runtime'

const HIGHLIGHT_STYLE_ID = 'a11y-contrast-highlight'
const CURSOR_STYLE_ID = 'a11y-contrast-cursor'
const DEFAULT_HIGHLIGHT_COLOR = '#5c5c5c'
const DEFAULT_DIRECT_TEXT_ONLY = true

let isContrastInspectorActive = false
let highlightColor = DEFAULT_HIGHLIGHT_COLOR
let directTextOnly = DEFAULT_DIRECT_TEXT_ONLY

function setCursorStyle(): void {
  if (document.getElementById(CURSOR_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = CURSOR_STYLE_ID
  style.textContent = `body * { cursor: crosshair !important; }`
  document.head.appendChild(style)
}

function removeCursorStyle(): void {
  document.getElementById(CURSOR_STYLE_ID)?.remove()
}

function highlightElement(el: Element): void {
  document.getElementById(HIGHLIGHT_STYLE_ID)?.remove()
  const style = document.createElement('style')
  style.id = HIGHLIGHT_STYLE_ID
  style.textContent = `
    .a11y-contrast-target {
      outline: 3px solid ${highlightColor} !important;
      outline-offset: 2px !important;
    }
  `
  document.head.appendChild(style)
  document.querySelectorAll('.a11y-contrast-target').forEach((e) =>
    e.classList.remove('a11y-contrast-target'),
  )
  el.classList.add('a11y-contrast-target')
}

function removeHighlight(): void {
  document.querySelectorAll('.a11y-contrast-target').forEach((e) =>
    e.classList.remove('a11y-contrast-target'),
  )
  document.getElementById(HIGHLIGHT_STYLE_ID)?.remove()
}

function normalizeHighlightColor(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!/^#[0-9a-fA-F]{6}$/.test(trimmed)) return null
  return trimmed.toLowerCase()
}

function normalizeDirectTextOnly(value: unknown): boolean | null {
  if (typeof value !== 'boolean') return null
  return value
}

function contrastMessage(result: AnalysisResult): string {
  const contrast = result.contrast
  if (!contrast || typeof contrast.ratio !== 'number') {
    return tRuntime('tools.contrastInspector.unknownRenderedContrast')
  }

  const source = contrast.source === 'rendered'
    ? tRuntime('tools.contrastInspector.sourceRendered')
    : tRuntime('tools.contrastInspector.sourceDomFallback')

  return tRuntime('tools.contrastInspector.ratioMessage', {
    ratio: contrast.ratio.toFixed(2),
    level: contrast.level ?? 'n/a',
    foreground: contrast.foreground,
    background: contrast.background,
    source,
  })
}

async function inspectElement(el: Element): Promise<void> {
  removeHighlight()
  const restoreFocusPathOverlay = hideFocusPathOverlayForCapture()

  let result: Awaited<ReturnType<typeof analyzeStaticContrast>>
  try {
    result = await analyzeStaticContrast(el, {
      captureVisibleTab: captureVisibleTabImage,
      directTextOnly,
    })
  } finally {
    restoreFocusPathOverlay()
  }

  highlightElement(el)

  const level = result.contrast.level
  const analysisResult: AnalysisResult = {
    type: level === 'Fail'
      ? 'error'
      : result.contrast.source === 'unknown'
        ? 'unknown'
        : 'info',
    message: contrastMessage({
      type: 'info',
      message: '',
      contrast: result.contrast,
    }),
    contrast: result.contrast,
    element: serializeElement(el),
    preview: result.capture.preview,
    analysisPreview: result.capture.analysisPreview,
    maskedPreview: result.capture.maskedPreview,
    renderedPalette: result.capture.palette,
  }

  await sendEventToUI({
    type: 'TOOL_RESULT_READY',
    toolId: 'contrast-inspector',
    results: [analysisResult],
  }).catch(() => {})
}

function onClick(event: MouseEvent): void {
  if (!isContrastInspectorActive) return
  if (!(event.target instanceof Element)) return
  event.preventDefault()
  event.stopPropagation()
  void inspectElement(event.target)
}

function removeEscapeListener(): void {
  document.removeEventListener('keydown', onEscapeKeyDown, true)
}

async function deactivateContrastInspector(notifyUI = false): Promise<void> {
  if (!isContrastInspectorActive) return

  isContrastInspectorActive = false
  setActive('contrast-inspector', false)
  removeCursorStyle()
  removeHighlight()
  document.removeEventListener('click', onClick, true)
  removeEscapeListener()

  if (notifyUI) {
    await sendEventToUI({ type: 'TOOL_STOPPED', toolId: 'contrast-inspector' }).catch(() => {})
  }
}

function onEscapeKeyDown(event: KeyboardEvent): void {
  if (!isContrastInspectorActive) return
  if (event.key !== 'Escape') return

  event.preventDefault()
  event.stopPropagation()
  void deactivateContrastInspector(true)
}

export const contrastInspectorTool: ToolModule = {
  id: 'contrast-inspector',
  label: tRuntime('tools.contrastInspector.label'),
  description: tRuntime('tools.contrastInspector.description'),

  async enable(): Promise<void> {
    await hydrateRuntimeLocaleFromStorage()
    await deactivateContrastInspector(false)
    isContrastInspectorActive = true
    setActive('contrast-inspector', true)
    setCursorStyle()
    document.addEventListener('click', onClick, true)
    document.addEventListener('keydown', onEscapeKeyDown, true)
  },

  async disable(): Promise<void> {
    await deactivateContrastInspector(false)
  },

  async cleanup(): Promise<void> {
    await deactivateContrastInspector(false)
  },

  async configure(options: unknown): Promise<void> {
    if (typeof options !== 'object' || options === null) return
    const raw = options as Record<string, unknown>

    if (raw.uiLocale === 'fr' || raw.uiLocale === 'en') {
      setRuntimeLocale(raw.uiLocale as AppLocale)
    }

    const nextHighlightColor = normalizeHighlightColor(raw.highlightColor)
    if (nextHighlightColor) {
      highlightColor = nextHighlightColor
      const currentTarget = document.querySelector('.a11y-contrast-target')
      if (currentTarget instanceof Element) highlightElement(currentTarget)
    }

    const nextDirectTextOnly = normalizeDirectTextOnly(raw.directTextOnly)
    if (nextDirectTextOnly !== null) directTextOnly = nextDirectTextOnly
  },

  getSnapshot(): Record<string, unknown> {
    return {
      highlightColor,
      directTextOnly,
    }
  },

  exportResult(): null {
    return null
  },
}
