import type {
  AuditTool,
  AnalysisResult,
  ElementPreview,
  RenderedColorSample,
} from '../../shared/types'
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
const PREVIEW_PADDING_PX = 12
const PREVIEW_MAX_WIDTH = 520
const PREVIEW_MAX_HEIGHT = 320
const COLOR_BIN_SIZE = 16
const MAX_RENDERED_COLORS = 8
const MAX_COLOR_SAMPLES = 12000

interface CaptureVisibleTabResponse {
  dataUrl?: string
}

interface CapturedPreviewData {
  preview?: ElementPreview
  renderedColors: RenderedColorSample[]
}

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

function toSafeInt(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.round(value))
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'))
    image.src = dataUrl
  })
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

function getHiQualityContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const context = canvas.getContext('2d')
  if (!context) return null
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  return context
}

function quantizeChannel(channel: number): number {
  return Math.max(0, Math.min(255, Math.round(channel / COLOR_BIN_SIZE) * COLOR_BIN_SIZE))
}

function toHex(channel: number): string {
  return channel.toString(16).padStart(2, '0')
}

function extractRenderedColors(canvas: HTMLCanvasElement): RenderedColorSample[] {
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return []

  const { width, height } = canvas
  if (width <= 0 || height <= 0) return []

  const imageData = context.getImageData(0, 0, width, height)
  const totalPixels = width * height
  const samplingStep = Math.max(1, Math.ceil(Math.sqrt(totalPixels / MAX_COLOR_SAMPLES)))
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>()
  let sampledCount = 0

  for (let y = 0; y < height; y += samplingStep) {
    for (let x = 0; x < width; x += samplingStep) {
      const i = (y * width + x) * 4
      const alpha = imageData.data[i + 3]
      if (alpha < 10) continue

      const r = quantizeChannel(imageData.data[i])
      const g = quantizeChannel(imageData.data[i + 1])
      const b = quantizeChannel(imageData.data[i + 2])
      const key = `${r}-${g}-${b}`
      const current = buckets.get(key)

      if (current) {
        current.count += 1
      } else {
        buckets.set(key, { r, g, b, count: 1 })
      }

      sampledCount += 1
    }
  }

  if (sampledCount === 0 || buckets.size === 0) return []

  return [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_RENDERED_COLORS)
    .map((entry) => {
      const hex = `#${toHex(entry.r)}${toHex(entry.g)}${toHex(entry.b)}`
      return {
        rgb: `rgb(${entry.r}, ${entry.g}, ${entry.b})`,
        hex,
        percentage: (entry.count / sampledCount) * 100,
      }
    })
}

function cropImageToCanvas(
  image: HTMLImageElement,
  srcX: number,
  srcY: number,
  srcWidth: number,
  srcHeight: number,
): HTMLCanvasElement | undefined {
  const cropped = createCanvas(srcWidth, srcHeight)
  const context = getHiQualityContext(cropped)
  if (!context) return undefined

  context.drawImage(
    image,
    srcX,
    srcY,
    srcWidth,
    srcHeight,
    0,
    0,
    cropped.width,
    cropped.height,
  )

  return cropped
}

function drawDownscaledCrop(
  sourceCanvas: HTMLCanvasElement,
  outputWidth: number,
  outputHeight: number,
): HTMLCanvasElement | undefined {
  let currentCanvas = sourceCanvas

  // Downscale progressif pour limiter l'aliasing quand la reduction est importante.
  while (
    currentCanvas.width / 2 >= outputWidth &&
    currentCanvas.height / 2 >= outputHeight
  ) {
    const nextCanvas = createCanvas(
      Math.max(outputWidth, Math.floor(currentCanvas.width / 2)),
      Math.max(outputHeight, Math.floor(currentCanvas.height / 2)),
    )
    const nextContext = getHiQualityContext(nextCanvas)
    if (!nextContext) return undefined

    nextContext.drawImage(
      currentCanvas,
      0,
      0,
      currentCanvas.width,
      currentCanvas.height,
      0,
      0,
      nextCanvas.width,
      nextCanvas.height,
    )
    currentCanvas = nextCanvas
  }

  if (currentCanvas.width === outputWidth && currentCanvas.height === outputHeight) {
    return currentCanvas
  }

  const finalCanvas = createCanvas(outputWidth, outputHeight)
  const finalContext = getHiQualityContext(finalCanvas)
  if (!finalContext) return undefined

  finalContext.drawImage(
    currentCanvas,
    0,
    0,
    currentCanvas.width,
    currentCanvas.height,
    0,
    0,
    finalCanvas.width,
    finalCanvas.height,
  )

  return finalCanvas
}

async function captureElementPreview(el: Element): Promise<CapturedPreviewData> {
  if (!(el instanceof HTMLElement)) return { renderedColors: [] }

  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) {
    return { renderedColors: [] }
  }

  const screenshot = (await browser.runtime.sendMessage({
    type: 'CAPTURE_VISIBLE_TAB',
  }).catch(() => null)) as CaptureVisibleTabResponse | null

  if (!screenshot?.dataUrl) return { renderedColors: [] }

  const image = await loadImage(screenshot.dataUrl).catch(() => null)
  if (!image) return { renderedColors: [] }

  const dpr = Math.max(1, window.devicePixelRatio || 1)
  const padding = PREVIEW_PADDING_PX * dpr
  const sx = toSafeInt(rect.left * dpr - padding)
  const sy = toSafeInt(rect.top * dpr - padding)
  const sw = toSafeInt(rect.width * dpr + padding * 2)
  const sh = toSafeInt(rect.height * dpr + padding * 2)

  const srcX = Math.min(Math.max(0, sx), image.naturalWidth)
  const srcY = Math.min(Math.max(0, sy), image.naturalHeight)
  const srcWidth = Math.max(0, Math.min(sw, image.naturalWidth - srcX))
  const srcHeight = Math.max(0, Math.min(sh, image.naturalHeight - srcY))

  if (srcWidth === 0 || srcHeight === 0) return { renderedColors: [] }

  const sourceCanvas = cropImageToCanvas(
    image,
    srcX,
    srcY,
    srcWidth,
    srcHeight,
  )
  if (!sourceCanvas) return { renderedColors: [] }

  const renderedColors = extractRenderedColors(sourceCanvas)

  const scale = Math.min(
    1,
    PREVIEW_MAX_WIDTH / srcWidth,
    PREVIEW_MAX_HEIGHT / srcHeight,
  )
  const outputWidth = Math.max(1, Math.round(srcWidth * scale))
  const outputHeight = Math.max(1, Math.round(srcHeight * scale))

  const canvas = drawDownscaledCrop(
    sourceCanvas,
    outputWidth,
    outputHeight,
  )
  if (!canvas) return { renderedColors }

  return {
    preview: {
      dataUrl: canvas.toDataURL('image/png'),
      width: outputWidth,
      height: outputHeight,
    },
    renderedColors,
  }
}

async function inspectElement(el: Element): Promise<void> {
  const { preview, renderedColors } = await captureElementPreview(el)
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
      preview,
      renderedColors,
    })
  } else if (!background) {
    results.push({
      type: 'unknown',
      message: "Couleur d'arrière-plan non détectable.",
      element: serializeElement(el),
      preview,
      renderedColors,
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
        preview,
        renderedColors,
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
        preview,
        renderedColors,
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
