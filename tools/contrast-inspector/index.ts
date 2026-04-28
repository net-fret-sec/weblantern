import type { AuditTool, AnalysisResult } from '../../shared/types'
import { setActive } from '../registry'
import {
  contrastRatio,
  contrastRatioWithAlpha,
  wcagLevel,
  getComputedColors,
  getColorAlpha,
  isLargeText,
} from '../../core/color/contrast'
import { serializeElement } from '../../core/dom/utils'
import { sendToUI } from '../../shared/messages'

const HIGHLIGHT_STYLE_ID = 'a11y-contrast-highlight'
const CURSOR_STYLE_ID = 'a11y-contrast-cursor'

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
      outline: 3px solid #f5a623 !important;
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

async function inspectElement(el: Element): Promise<void> {
  highlightElement(el)

  const { foreground, background, backgroundLayers, backgroundIsTransparent } =
    getComputedColors(el)

  const results: AnalysisResult[] = []

  if (backgroundIsTransparent) {
    results.push({
      type: 'unknown',
      message:
        "Arrière-plan transparent jusqu'à la racine — impossible de calculer le contraste automatiquement (fond peut être une image ou un canvas).",
      element: serializeElement(el),
    })
  } else if (!background) {
    results.push({
      type: 'unknown',
      message: "Couleur d'arrière-plan non détectable.",
      element: serializeElement(el),
    })
  } else {
    const rawRatio = contrastRatio(foreground, background)
    const renderedRatio = contrastRatioWithAlpha(foreground, backgroundLayers)
    const ratio = renderedRatio ?? rawRatio

    if (ratio === null) {
      results.push({
        type: 'unknown',
        message: `Couleur non parsable — premier plan: "${foreground}", arrière-plan: "${background}".`,
        element: serializeElement(el),
      })
    } else {
      const large = isLargeText(el)
      const level = wcagLevel(ratio, large)
      const ratioStr = ratio.toFixed(2)
      const rawRatioStr = rawRatio?.toFixed(2)
      const foregroundAlpha = getColorAlpha(foreground)
      const backgroundAlpha = getColorAlpha(background)
      const hasAnyTransparency =
        foregroundAlpha < 1 || backgroundLayers.some((layer) => getColorAlpha(layer) < 1)
      const usesEstimatedRenderedRatio = renderedRatio !== null && hasAnyTransparency

      results.push({
        type: level === 'Fail' ? 'error' : 'info',
        message: usesEstimatedRenderedRatio
          ? `Ratio rendu estimé: ${ratioStr}:1 — Niveau: ${level} — Couleur: ${foreground} sur ${background}` +
            (rawRatioStr ? ` (brut: ${rawRatioStr}:1)` : '')
          : `Ratio: ${ratioStr}:1 — Niveau: ${level} — Couleur: ${foreground} sur ${background}`,
        contrast: {
          ratio,
          ratioRaw: rawRatio ?? undefined,
          foreground,
          background,
          isLargeText: large,
          foregroundAlpha,
          backgroundAlpha,
          usesAlphaCompositing: usesEstimatedRenderedRatio,
        },
        element: serializeElement(el),
      })
    }
  }

  await sendToUI({
    type: 'TOOL_RESULT',
    toolId: 'contrast-inspector',
    results,
  }).catch(() => {})
}

// ─── Outil ───────────────────────────────────────────────────────────────────

function onClick(event: MouseEvent): void {
  if (!(event.target instanceof Element)) return
  event.preventDefault()
  event.stopPropagation()
  inspectElement(event.target)
}

export const contrastInspectorTool: AuditTool = {
  id: 'contrast-inspector',
  label: 'Inspecteur de contraste',
  description:
    "Cliquez sur un élément pour analyser son contraste texte/fond. Utilise les couleurs calculées (CSS computed styles). Ne gère pas les images de fond ou les canvas.",

  async activate(): Promise<void> {
    setActive('contrast-inspector', true)
    setCursorStyle()
    document.addEventListener('click', onClick, true)
  },

  async deactivate(): Promise<void> {
    setActive('contrast-inspector', false)
    removeCursorStyle()
    removeHighlight()
    document.removeEventListener('click', onClick, true)
  },
}
