import type {
  AnalysisResult,
  ElementPreview,
  RenderedPaletteMeta,
  RenderedColorSample,
  ToolModule,
} from '../../shared/types'
import { setActive } from '../registry'
import {
  contrastRatio,
  contrastRatioWithAlpha,
  contrastRatioWithAlphaDetails,
  findBestColorPairMatch,
  buildMatchConfidence,
  wcagLevel,
  getComputedColors,
  getColorAlpha,
  isLargeText,
} from '../../core/color/contrast'
import { serializeElement } from '../../core/dom/utils'
import {
  isCaptureVisibleTabResult,
  sendCommandToBackground,
  sendEventToUI,
} from '../../shared/messages'
import {
  hydrateRuntimeLocaleFromStorage,
  setRuntimeLocale,
  tRuntime,
  type AppLocale,
} from '../../shared/i18n/runtime'

const HIGHLIGHT_STYLE_ID = 'a11y-contrast-highlight'
const CURSOR_STYLE_ID = 'a11y-contrast-cursor'
const TEXT_MASK_STYLE_ID = 'a11y-contrast-text-mask'
const TEXT_MASK_ATTR = 'data-a11y-contrast-text-mask-root'
const TEXT_MASK_NODE_ATTR = 'data-a11y-contrast-text-mask-node'
const INTERACTIVE_MASK_STYLE_ID = 'a11y-contrast-interactive-mask'
const INTERACTIVE_MASK_ATTR = 'data-a11y-contrast-interactive-mask-root'
const FOCUS_PATH_OVERLAY_ID = 'a11y-focus-path-overlay'
const PREVIEW_PADDING_PX = 12
const EXTRACTION_INSET_CSS_PX = 0
const PREVIEW_MAX_WIDTH = 520
const PREVIEW_MAX_HEIGHT = 320
const PRE_QUANT_STEP = 8
const MAX_COLOR_SAMPLES = 14000
const MAX_ADAPTIVE_COLORS = 8
const TARGET_ERROR = 0.025
const MIN_ERROR_IMPROVEMENT = 0.003
const SIMPLE_ERROR_TOLERANCE = 0.006
const MIN_MEANINGFUL_IMPROVEMENT = 0.008
const MAX_MINOR_COLOR_SHARE = 12
const TEXT_MASK_DIFF_THRESHOLD = 14
const DEFAULT_HIGHLIGHT_COLOR = '##5c5c5c'
const DEFAULT_DIRECT_TEXT_ONLY = true
let isContrastInspectorActive = false
let highlightColor = DEFAULT_HIGHLIGHT_COLOR
let directTextOnly = DEFAULT_DIRECT_TEXT_ONLY

interface CapturedPreviewData {
  preview?: ElementPreview
  analysisPreview?: ElementPreview
  maskedAnalysisPreview?: ElementPreview
  renderedPalette?: RenderedPaletteMeta
  localMatchCandidates?: string[]
  textSampling?: TextSamplingMeta
}

interface TextSamplingMeta {
  directTextOnly: boolean
  hasAnyText: boolean
  hasDirectText: boolean
  usedTextMaskCapture: boolean
}

interface PalettePoint {
  r: number
  g: number
  b: number
  count: number
}

interface ClusterModel {
  centers: Array<{ r: number; g: number; b: number }>
  assignments: number[]
  rmse: number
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

function hasVisibleText(value: string | null | undefined): boolean {
  return Boolean((value ?? '').replace(/\s+/g, '').length > 0)
}

function hasAnyTextContent(el: HTMLElement): boolean {
  return hasVisibleText(el.innerText || el.textContent)
}

function collectDirectTextNodes(root: HTMLElement): Text[] {
  const directTextNodes: Text[] = []

  for (const node of [...root.childNodes]) {
    if (node.nodeType !== Node.TEXT_NODE) continue
    const textNode = node as Text
    if (!hasVisibleText(textNode.nodeValue)) continue
    directTextNodes.push(textNode)
  }

  return directTextNodes
}

function hasDirectTextContent(el: HTMLElement): boolean {
  return collectDirectTextNodes(el).length > 0
}

function getTextSamplingMeta(el: HTMLElement): TextSamplingMeta {
  const hasAnyText = hasAnyTextContent(el)
  const hasDirectText = hasDirectTextContent(el)

  return {
    directTextOnly,
    hasAnyText,
    hasDirectText,
    usedTextMaskCapture: false,
  }
}

function waitForPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve())
    })
  })
}

function hideFocusPathOverlayForCapture(): () => void {
  const overlay = document.getElementById(FOCUS_PATH_OVERLAY_ID) as HTMLElement | null
  if (!overlay) return () => {}

  const previousDisplay = overlay.style.display
  overlay.style.display = 'none'

  return () => {
    if (previousDisplay) {
      overlay.style.display = previousDisplay
      return
    }
    overlay.style.removeProperty('display')
  }
}

function applyTextMask(root: HTMLElement): () => void {
  document.getElementById(TEXT_MASK_STYLE_ID)?.remove()
  const wrappedNodes: Array<{ span: HTMLSpanElement; text: string }> = []
  const mode = directTextOnly ? 'direct' : 'all'

  root.setAttribute(TEXT_MASK_ATTR, mode)

  if (mode === 'direct') {
    const directTextNodes = collectDirectTextNodes(root)

    for (const textNode of directTextNodes) {
      const span = document.createElement('span')
      span.setAttribute(TEXT_MASK_NODE_ATTR, 'true')
      span.textContent = textNode.nodeValue ?? ''
      textNode.replaceWith(span)
      wrappedNodes.push({ span, text: textNode.nodeValue ?? '' })
    }
  }

  const style = document.createElement('style')
  style.id = TEXT_MASK_STYLE_ID
  style.textContent = `
    [${TEXT_MASK_ATTR}='all'],
    [${TEXT_MASK_ATTR}='all'] * {
      color: transparent !important;
      -webkit-text-fill-color: transparent !important;
      text-shadow: none !important;
      caret-color: transparent !important;
    }

    [${TEXT_MASK_ATTR}='direct'] [${TEXT_MASK_NODE_ATTR}] {
      color: transparent !important;
      -webkit-text-fill-color: transparent !important;
      text-shadow: none !important;
      caret-color: transparent !important;
    }
  `
  document.head.appendChild(style)

  return () => {
    for (const { span, text } of wrappedNodes) {
      span.replaceWith(document.createTextNode(text))
    }
    root.removeAttribute(TEXT_MASK_ATTR)
    style.remove()
  }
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

function applyInteractiveMask(root: HTMLElement): () => void {
  document.getElementById(INTERACTIVE_MASK_STYLE_ID)?.remove()
  root.setAttribute(INTERACTIVE_MASK_ATTR, 'true')

  const style = document.createElement('style')
  style.id = INTERACTIVE_MASK_STYLE_ID
  style.textContent = `
    [${INTERACTIVE_MASK_ATTR}] :is(
      button,
      input,
      select,
      textarea,
      summary,
      [role="button"],
      [role="link"],
      [role="switch"],
      [role="checkbox"],
      [role="radio"],
      [role="slider"],
      [role="spinbutton"],
      [role="combobox"],
      [role="listbox"]
    ) {
      background: transparent !important;
      background-image: none !important;
      border-color: transparent !important;
      box-shadow: none !important;
      text-shadow: none !important;
      outline: none !important;
      -webkit-appearance: none !important;
      appearance: none !important;
      accent-color: transparent !important;
    }

    [${INTERACTIVE_MASK_ATTR}] :is(input, textarea, select)::placeholder {
      color: transparent !important;
    }

    [${INTERACTIVE_MASK_ATTR}] :is(input[type="range"], progress, meter) {
      color: transparent !important;
    }
  `
  document.head.appendChild(style)

  return () => {
    root.removeAttribute(INTERACTIVE_MASK_ATTR)
    style.remove()
  }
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

async function captureVisibleTabImage(): Promise<HTMLImageElement | null> {
  const response = await sendCommandToBackground({
    type: 'CAPTURE_VISIBLE_TAB',
  }).catch(() => null)

  if (!isCaptureVisibleTabResult(response) || !response.dataUrl) return null
  return loadImage(response.dataUrl).catch(() => null)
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
  return Math.max(0, Math.min(255, Math.round(channel / PRE_QUANT_STEP) * PRE_QUANT_STEP))
}

function toHex(channel: number): string {
  return channel.toString(16).padStart(2, '0')
}

function addPalettePoint(
  buckets: Map<string, PalettePoint>,
  r: number,
  g: number,
  b: number,
): void {
  const qr = quantizeChannel(r)
  const qg = quantizeChannel(g)
  const qb = quantizeChannel(b)
  const key = `${qr}-${qg}-${qb}`
  const current = buckets.get(key)

  if (current) {
    current.count += 1
    return
  }

  buckets.set(key, { r: qr, g: qg, b: qb, count: 1 })
}

function extractPalettePoints(canvas: HTMLCanvasElement): PalettePoint[] {
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return []

  const { width, height } = canvas
  if (width <= 0 || height <= 0) return []

  const imageData = context.getImageData(0, 0, width, height)
  const totalPixels = width * height
  const samplingStep = Math.max(1, Math.ceil(Math.sqrt(totalPixels / MAX_COLOR_SAMPLES)))
  const buckets = new Map<string, PalettePoint>()

  for (let y = 0; y < height; y += samplingStep) {
    for (let x = 0; x < width; x += samplingStep) {
      const i = (y * width + x) * 4
      const alpha = imageData.data[i + 3]
      if (alpha < 10) continue

      addPalettePoint(
        buckets,
        imageData.data[i],
        imageData.data[i + 1],
        imageData.data[i + 2],
      )
    }
  }

  return [...buckets.values()]
}

function squaredDistance(
  a: { r: number; g: number; b: number },
  b: { r: number; g: number; b: number },
): number {
  const dr = a.r - b.r
  const dg = a.g - b.g
  const db = a.b - b.b
  return dr * dr + dg * dg + db * db
}

function initialCenters(points: PalettePoint[], k: number): Array<{ r: number; g: number; b: number }> {
  const sorted = [...points].sort((a, b) => b.count - a.count)
  const centers: Array<{ r: number; g: number; b: number }> = []

  for (const point of sorted) {
    if (centers.length === 0) {
      centers.push({ r: point.r, g: point.g, b: point.b })
    } else {
      const isFarEnough = centers.every((center) => squaredDistance(center, point) > 144)
      if (isFarEnough) {
        centers.push({ r: point.r, g: point.g, b: point.b })
      }
    }
    if (centers.length >= k) break
  }

  while (centers.length < k) {
    const fallback = sorted[centers.length % sorted.length]
    centers.push({ r: fallback.r, g: fallback.g, b: fallback.b })
  }

  return centers
}

function weightedKMeans(points: PalettePoint[], k: number): ClusterModel {
  const maxIterations = 14
  const centers = initialCenters(points, k)
  const assignments = new Array<number>(points.length).fill(0)

  for (let iteration = 0; iteration < maxIterations; iteration += 1) {
    let hasChanged = false

    for (let i = 0; i < points.length; i += 1) {
      const point = points[i]
      let bestCluster = 0
      let bestDistance = Number.POSITIVE_INFINITY

      for (let c = 0; c < centers.length; c += 1) {
        const distance = squaredDistance(point, centers[c])
        if (distance < bestDistance) {
          bestDistance = distance
          bestCluster = c
        }
      }

      if (assignments[i] !== bestCluster) {
        hasChanged = true
        assignments[i] = bestCluster
      }
    }

    const sums = centers.map(() => ({ r: 0, g: 0, b: 0, w: 0 }))

    for (let i = 0; i < points.length; i += 1) {
      const point = points[i]
      const target = sums[assignments[i]]
      target.r += point.r * point.count
      target.g += point.g * point.count
      target.b += point.b * point.count
      target.w += point.count
    }

    for (let c = 0; c < centers.length; c += 1) {
      const sum = sums[c]
      if (sum.w === 0) continue
      centers[c] = {
        r: sum.r / sum.w,
        g: sum.g / sum.w,
        b: sum.b / sum.w,
      }
    }

    if (!hasChanged) break
  }

  let weightedDistance = 0
  let totalWeight = 0

  for (let i = 0; i < points.length; i += 1) {
    const point = points[i]
    const center = centers[assignments[i]]
    weightedDistance += squaredDistance(point, center) * point.count
    totalWeight += point.count
  }

  const rmse = totalWeight > 0
    ? Math.sqrt(weightedDistance / totalWeight) / Math.sqrt(3 * 255 * 255)
    : 0

  return { centers, assignments, rmse }
}

function samplesFromModel(points: PalettePoint[], model: ClusterModel): RenderedColorSample[] {
  const weights = new Array<number>(model.centers.length).fill(0)
  let total = 0

  for (let i = 0; i < points.length; i += 1) {
    const cluster = model.assignments[i]
    weights[cluster] += points[i].count
    total += points[i].count
  }

  if (total === 0) return []

  return model.centers
    .map((center, index) => {
      const r = Math.round(center.r)
      const g = Math.round(center.g)
      const b = Math.round(center.b)
      return {
        rgb: `rgb(${r}, ${g}, ${b})`,
        hex: `#${toHex(r)}${toHex(g)}${toHex(b)}`,
        percentage: (weights[index] / total) * 100,
      }
    })
    .filter((sample) => sample.percentage >= 0.35)
    .sort((a, b) => b.percentage - a.percentage)
}

function buildRenderedPalette(points: PalettePoint[]): RenderedPaletteMeta | undefined {
  if (points.length === 0) return undefined

  const twoColorModel = weightedKMeans(points, 2)
  const simplified = samplesFromModel(points, twoColorModel)

  let selectedModel = twoColorModel
  let selectedCount = 2
  let previousRmse = twoColorModel.rmse

  for (let k = 3; k <= Math.min(MAX_ADAPTIVE_COLORS, points.length); k += 1) {
    if (selectedModel.rmse <= TARGET_ERROR) break

    const model = weightedKMeans(points, k)
    const improvement = previousRmse - model.rmse
    selectedModel = model
    selectedCount = k

    if (model.rmse <= TARGET_ERROR || improvement <= MIN_ERROR_IMPROVEMENT) {
      break
    }

    previousRmse = model.rmse
  }

  const adaptiveCandidate = samplesFromModel(points, selectedModel)
  const twoColorImprovement = twoColorModel.rmse - selectedModel.rmse
  const minorColorShare = adaptiveCandidate
    .slice(2)
    .reduce((sum, sample) => sum + sample.percentage, 0)

  const shouldKeepSimplified =
    selectedCount > 2 &&
    twoColorModel.rmse <= TARGET_ERROR + SIMPLE_ERROR_TOLERANCE &&
    (twoColorImprovement < MIN_MEANINGFUL_IMPROVEMENT || minorColorShare <= MAX_MINOR_COLOR_SHARE)

  const adaptive = shouldKeepSimplified ? simplified : adaptiveCandidate
  const normalizedError = shouldKeepSimplified ? twoColorModel.rmse : selectedModel.rmse
  const finalSelectedCount = shouldKeepSimplified ? 2 : selectedCount
  const complexity = finalSelectedCount <= 2 || normalizedError <= TARGET_ERROR
    ? 'simple'
    : 'complex'

  return {
    simplified,
    adaptive,
    selectedCount: finalSelectedCount,
    complexity,
    normalizedError: Number(normalizedError.toFixed(4)),
    debug: {
      twoColorError: Number(twoColorModel.rmse.toFixed(4)),
      selectedError: Number(selectedModel.rmse.toFixed(4)),
      improvement: Number(twoColorImprovement.toFixed(4)),
      minorColorShare: Number(minorColorShare.toFixed(2)),
      forcedSimplified: shouldKeepSimplified,
    },
  }
}

function parseRgbSample(sample: RenderedColorSample): { r: number; g: number; b: number } {
  const match = sample.rgb.match(/rgb\((\d+), (\d+), (\d+)\)/)
  if (!match) return { r: 0, g: 0, b: 0 }
  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
  }
}

function rgbToCss(rgb: { r: number; g: number; b: number }): string {
  return `rgb(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)})`
}

function collectLocalMatchCandidates(
  sourceCanvas: HTMLCanvasElement,
  maskedCanvas: HTMLCanvasElement,
): string[] {
  if (
    sourceCanvas.width !== maskedCanvas.width ||
    sourceCanvas.height !== maskedCanvas.height
  ) {
    return []
  }

  const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true })
  const maskedContext = maskedCanvas.getContext('2d', { willReadFrequently: true })
  if (!sourceContext || !maskedContext) return []

  const { width, height } = sourceCanvas
  const sourceData = sourceContext.getImageData(0, 0, width, height).data
  const maskedData = maskedContext.getImageData(0, 0, width, height).data
  const totalPixels = width * height
  const samplingStep = Math.max(1, Math.ceil(Math.sqrt(totalPixels / MAX_COLOR_SAMPLES)))
  const thresholdSq = TEXT_MASK_DIFF_THRESHOLD * TEXT_MASK_DIFF_THRESHOLD * 3

  let bgR = 0
  let bgG = 0
  let bgB = 0
  let bgCount = 0
  let fgR = 0
  let fgG = 0
  let fgB = 0
  let fgCount = 0

  for (let y = 0; y < height; y += samplingStep) {
    for (let x = 0; x < width; x += samplingStep) {
      const i = (y * width + x) * 4
      if (maskedData[i + 3] < 10) continue

      bgR += maskedData[i]
      bgG += maskedData[i + 1]
      bgB += maskedData[i + 2]
      bgCount += 1

      const diff =
        (sourceData[i] - maskedData[i]) * (sourceData[i] - maskedData[i]) +
        (sourceData[i + 1] - maskedData[i + 1]) * (sourceData[i + 1] - maskedData[i + 1]) +
        (sourceData[i + 2] - maskedData[i + 2]) * (sourceData[i + 2] - maskedData[i + 2])

      if (diff < thresholdSq) continue

      fgR += sourceData[i]
      fgG += sourceData[i + 1]
      fgB += sourceData[i + 2]
      fgCount += 1
    }
  }

  if (bgCount === 0 || fgCount === 0) return []

  return [
    rgbToCss({ r: fgR / fgCount, g: fgG / fgCount, b: fgB / fgCount }),
    rgbToCss({ r: bgR / bgCount, g: bgG / bgCount, b: bgB / bgCount }),
  ]
}

function paletteCandidates(meta: RenderedPaletteMeta | undefined): string[] {
  if (!meta) return []

  const primary = meta.complexity === 'complex' ? meta.adaptive : meta.simplified
  const selected = (primary.length > 0 ? primary : meta.adaptive)
    .map((sample) => sample.rgb)

  return [...new Set(selected)]
}

function buildMaskedTextPalette(
  sourceCanvas: HTMLCanvasElement,
  maskedCanvas: HTMLCanvasElement,
): RenderedPaletteMeta | undefined {
  if (
    sourceCanvas.width !== maskedCanvas.width ||
    sourceCanvas.height !== maskedCanvas.height
  ) {
    return undefined
  }

  const sourceContext = sourceCanvas.getContext('2d', { willReadFrequently: true })
  const maskedContext = maskedCanvas.getContext('2d', { willReadFrequently: true })
  if (!sourceContext || !maskedContext) return undefined

  const { width, height } = sourceCanvas
  const sourceData = sourceContext.getImageData(0, 0, width, height).data
  const maskedData = maskedContext.getImageData(0, 0, width, height).data
  const totalPixels = width * height
  const samplingStep = Math.max(1, Math.ceil(Math.sqrt(totalPixels / MAX_COLOR_SAMPLES)))
  const foregroundBuckets = new Map<string, PalettePoint>()
  const backgroundBuckets = new Map<string, PalettePoint>()
  let sampledCount = 0
  let changedCount = 0
  const thresholdSq = TEXT_MASK_DIFF_THRESHOLD * TEXT_MASK_DIFF_THRESHOLD * 3

  for (let y = 0; y < height; y += samplingStep) {
    for (let x = 0; x < width; x += samplingStep) {
      const i = (y * width + x) * 4
      if (maskedData[i + 3] < 10) continue

      sampledCount += 1
      addPalettePoint(
        backgroundBuckets,
        maskedData[i],
        maskedData[i + 1],
        maskedData[i + 2],
      )

      const diff =
        (sourceData[i] - maskedData[i]) * (sourceData[i] - maskedData[i]) +
        (sourceData[i + 1] - maskedData[i + 1]) * (sourceData[i + 1] - maskedData[i + 1]) +
        (sourceData[i + 2] - maskedData[i + 2]) * (sourceData[i + 2] - maskedData[i + 2])

      if (diff < thresholdSq) continue

      changedCount += 1
      addPalettePoint(
        foregroundBuckets,
        sourceData[i],
        sourceData[i + 1],
        sourceData[i + 2],
      )
    }
  }

  if (sampledCount === 0 || changedCount === 0) return undefined

  const maskCoverage = (changedCount / sampledCount) * 100
  if (maskCoverage < 0.4) return undefined

  const backgroundPalette = buildRenderedPalette([...backgroundBuckets.values()])
  const foregroundPalette = buildRenderedPalette([...foregroundBuckets.values()])
  if (!backgroundPalette || !foregroundPalette) return undefined

  const backgroundPrimary = backgroundPalette.simplified[0] ?? backgroundPalette.adaptive[0]
  if (!backgroundPrimary) return undefined

  const backgroundRgb = parseRgbSample(backgroundPrimary)
  const foregroundPrimary = [...foregroundPalette.adaptive, ...foregroundPalette.simplified]
    .sort((a, b) => {
      const aDistance = squaredDistance(parseRgbSample(a), backgroundRgb)
      const bDistance = squaredDistance(parseRgbSample(b), backgroundRgb)
      return bDistance - aDistance
    })[0]

  if (!foregroundPrimary) return undefined

  const textShare = (changedCount / sampledCount) * 100
  const backgroundShare = Math.max(0, 100 - textShare)
  const simplified = [
    { ...backgroundPrimary, percentage: Number(backgroundShare.toFixed(1)) },
    { ...foregroundPrimary, percentage: Number(textShare.toFixed(1)) },
  ].sort((a, b) => b.percentage - a.percentage)

  const adaptiveBackground = backgroundPalette.adaptive.length > 0
    ? backgroundPalette.adaptive
    : backgroundPalette.simplified
  const adaptive = [
    ...adaptiveBackground.map((sample) => ({
      ...sample,
      percentage: Number(((sample.percentage / 100) * backgroundShare).toFixed(1)),
    })),
    { ...foregroundPrimary, percentage: Number(textShare.toFixed(1)) },
  ].filter((sample) => sample.percentage >= 0.35)

  return {
    simplified,
    adaptive,
    selectedCount: adaptive.length,
    complexity: adaptive.length <= 2 ? 'simple' : 'complex',
    normalizedError: Number(backgroundPalette.normalizedError.toFixed(4)),
    debug: {
      twoColorError: Number(backgroundPalette.debug?.twoColorError?.toFixed(4) ?? backgroundPalette.normalizedError.toFixed(4)),
      selectedError: Number(backgroundPalette.debug?.selectedError?.toFixed(4) ?? backgroundPalette.normalizedError.toFixed(4)),
      improvement: Number(backgroundPalette.debug?.improvement?.toFixed(4) ?? 0),
      minorColorShare: Number(backgroundPalette.debug?.minorColorShare?.toFixed(2) ?? 0),
      forcedSimplified: adaptive.length <= 2,
      usedTextMask: true,
      maskCoverage: Number(maskCoverage.toFixed(2)),
    },
  }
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

function canvasToPreview(
  sourceCanvas: HTMLCanvasElement,
  maxWidth: number,
  maxHeight: number,
): ElementPreview | undefined {
  const scale = Math.min(
    1,
    maxWidth / sourceCanvas.width,
    maxHeight / sourceCanvas.height,
  )
  const outputWidth = Math.max(1, Math.round(sourceCanvas.width * scale))
  const outputHeight = Math.max(1, Math.round(sourceCanvas.height * scale))

  const renderedCanvas = drawDownscaledCrop(sourceCanvas, outputWidth, outputHeight)
  if (!renderedCanvas) return undefined

  return {
    dataUrl: renderedCanvas.toDataURL('image/png'),
    width: outputWidth,
    height: outputHeight,
  }
}

async function captureElementPreview(el: Element): Promise<CapturedPreviewData> {
  if (!(el instanceof HTMLElement)) return {}

  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) {
    return {}
  }

  const textSampling = getTextSamplingMeta(el)

  const cleanupInteractiveMask = applyInteractiveMask(el)
  await waitForPaint()

  try {
    const image = await captureVisibleTabImage()
    if (!image) return {}

    let maskedImage: HTMLImageElement | null = null
    const canUseTextMaskCapture = directTextOnly
      ? textSampling.hasDirectText
      : textSampling.hasAnyText

    if (canUseTextMaskCapture) {
      const cleanup = applyTextMask(el)
      try {
        await waitForPaint()
        maskedImage = await captureVisibleTabImage()
        if (maskedImage) {
          textSampling.usedTextMaskCapture = true
        }
      } finally {
        cleanup()
        await waitForPaint()
      }
    }

    const dpr = Math.max(1, window.devicePixelRatio || 1)
    const padding = PREVIEW_PADDING_PX * dpr
    const inset = EXTRACTION_INSET_CSS_PX * dpr

    const previewSx = toSafeInt(rect.left * dpr - padding)
    const previewSy = toSafeInt(rect.top * dpr - padding)
    const previewSw = toSafeInt(rect.width * dpr + padding * 2)
    const previewSh = toSafeInt(rect.height * dpr + padding * 2)

    const previewSrcX = Math.min(Math.max(0, previewSx), image.naturalWidth)
    const previewSrcY = Math.min(Math.max(0, previewSy), image.naturalHeight)
    const previewSrcWidth = Math.max(0, Math.min(previewSw, image.naturalWidth - previewSrcX))
    const previewSrcHeight = Math.max(0, Math.min(previewSh, image.naturalHeight - previewSrcY))

    const extractSx = toSafeInt(rect.left * dpr + inset)
    const extractSy = toSafeInt(rect.top * dpr + inset)
    const extractSw = toSafeInt(Math.max(1, rect.width * dpr - inset * 2))
    const extractSh = toSafeInt(Math.max(1, rect.height * dpr - inset * 2))

    const extractSrcX = Math.min(Math.max(0, extractSx), image.naturalWidth)
    const extractSrcY = Math.min(Math.max(0, extractSy), image.naturalHeight)
    const extractSrcWidth = Math.max(0, Math.min(extractSw, image.naturalWidth - extractSrcX))
    const extractSrcHeight = Math.max(0, Math.min(extractSh, image.naturalHeight - extractSrcY))

    if (extractSrcWidth === 0 || extractSrcHeight === 0) return {}

    const extractCanvas = cropImageToCanvas(
      image,
      extractSrcX,
      extractSrcY,
      extractSrcWidth,
      extractSrcHeight,
    )
    if (!extractCanvas) return {}

    const analysisPreview = canvasToPreview(
      extractCanvas,
      PREVIEW_MAX_WIDTH,
      PREVIEW_MAX_HEIGHT,
    )

    const palettePoints = extractPalettePoints(extractCanvas)
    let maskedAnalysisPreview: ElementPreview | undefined
    let renderedPalette: RenderedPaletteMeta | undefined
    let localMatchCandidates: string[] | undefined

    if (maskedImage) {
      const maskedExtractCanvas = cropImageToCanvas(
        maskedImage,
        extractSrcX,
        extractSrcY,
        extractSrcWidth,
        extractSrcHeight,
      )

      if (maskedExtractCanvas) {
        maskedAnalysisPreview = canvasToPreview(
          maskedExtractCanvas,
          PREVIEW_MAX_WIDTH,
          PREVIEW_MAX_HEIGHT,
        )
        renderedPalette = buildMaskedTextPalette(extractCanvas, maskedExtractCanvas)
        const localCandidates = collectLocalMatchCandidates(
          extractCanvas,
          maskedExtractCanvas,
        )
        if (localCandidates.length >= 2) {
          localMatchCandidates = localCandidates
        }
      }
    }

    if (!renderedPalette) {
      renderedPalette = buildRenderedPalette(palettePoints)
    }

    if (previewSrcWidth === 0 || previewSrcHeight === 0) {
      return {
        analysisPreview,
        maskedAnalysisPreview,
        renderedPalette,
        localMatchCandidates,
        textSampling,
      }
    }

    const previewSourceCanvas = cropImageToCanvas(
      image,
      previewSrcX,
      previewSrcY,
      previewSrcWidth,
      previewSrcHeight,
    )

    if (!previewSourceCanvas) {
      return {
        analysisPreview,
        maskedAnalysisPreview,
        renderedPalette,
        localMatchCandidates,
        textSampling,
      }
    }

    const preview = canvasToPreview(
      previewSourceCanvas,
      PREVIEW_MAX_WIDTH,
      PREVIEW_MAX_HEIGHT,
    )

    return {
      preview,
      analysisPreview,
      maskedAnalysisPreview,
      renderedPalette,
      localMatchCandidates,
      textSampling,
    }
  } finally {
    cleanupInteractiveMask()
    await waitForPaint()
  }
}

async function inspectElement(el: Element): Promise<void> {
  removeHighlight()
  const restoreFocusPathOverlay = hideFocusPathOverlayForCapture()
  let preview: ElementPreview | undefined
  let analysisPreview: ElementPreview | undefined
  let maskedAnalysisPreview: ElementPreview | undefined
  let renderedPalette: RenderedPaletteMeta | undefined
  let localMatchCandidates: string[] | undefined
  let textSampling: TextSamplingMeta | undefined

  try {
    ;({
      preview,
      analysisPreview,
      maskedAnalysisPreview,
      renderedPalette,
      localMatchCandidates,
      textSampling,
    } = await captureElementPreview(el))
  } finally {
    restoreFocusPathOverlay()
  }

  highlightElement(el)

  const { foreground, background, backgroundLayers, backgroundIsTransparent } =
    getComputedColors(el)

  const results: AnalysisResult[] = []
  const textSamplingNote =
    textSampling && !textSampling.usedTextMaskCapture
      ? textSampling.directTextOnly
        ? textSampling.hasAnyText
          ? tRuntime('tools.contrastInspector.noteNoDirectText')
          : tRuntime('tools.contrastInspector.noteNoText')
        : tRuntime('tools.contrastInspector.noteNoText')
      : undefined

  const withTextSamplingNote = (message: string): string => {
    if (!textSamplingNote) return message
    return `${message} ${textSamplingNote}`
  }

  if (backgroundIsTransparent) {
    results.push({
      type: 'unknown',
      message: withTextSamplingNote(
        tRuntime('tools.contrastInspector.transparentBackground'),
      ),
      element: serializeElement(el),
      preview,
      analysisPreview,
      maskedAnalysisPreview,
      renderedPalette,
    })
  } else if (!background) {
    results.push({
      type: 'unknown',
      message: withTextSamplingNote(tRuntime('tools.contrastInspector.backgroundUndetectable')),
      element: serializeElement(el),
      preview,
      analysisPreview,
      maskedAnalysisPreview,
      renderedPalette,
    })
  } else {
    const rawRatio = contrastRatio(foreground, background)
    const alphaDetails = contrastRatioWithAlphaDetails(foreground, backgroundLayers)
    const renderedRatio = alphaDetails?.ratio ?? contrastRatioWithAlpha(foreground, backgroundLayers)
    const ratio = renderedRatio ?? rawRatio

    if (ratio === null) {
      results.push({
        type: 'unknown',
        message: withTextSamplingNote(
          tRuntime('tools.contrastInspector.unparsableColors', {
            foreground,
            background,
          }),
        ),
        element: serializeElement(el),
        preview,
        analysisPreview,
        maskedAnalysisPreview,
        renderedPalette,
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
      const expectedColors = alphaDetails?.effectiveColors
      const declaredColors = {
        foreground,
        backgroundLayers,
      }

      const paletteMatch = expectedColors
        ? findBestColorPairMatch(
            expectedColors.foreground,
            expectedColors.background,
            paletteCandidates(renderedPalette),
          )
        : null

      const localMatch =
        expectedColors && localMatchCandidates && localMatchCandidates.length >= 2
          ? findBestColorPairMatch(
              expectedColors.foreground,
              expectedColors.background,
              localMatchCandidates,
            )
          : null

      let matchConfidence: {
        score: number
        label: 'faible' | 'moyenne' | 'elevee'
        ratioDelta?: number
      } | undefined

      const bestMatch = [paletteMatch, localMatch]
        .filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== null)
        .sort((a, b) => a.distance - b.distance)[0]

      if (bestMatch) {
        const confidence = buildMatchConfidence(
          bestMatch.distance,
          ratio,
          bestMatch.ratio,
        )

        const transparencyPenalty = hasAnyTransparency ? 0.08 : 0
        const score = Math.max(0, Math.min(1, confidence.score - transparencyPenalty))
        const label = score >= 0.8 ? 'elevee' : score >= 0.55 ? 'moyenne' : 'faible'

        matchConfidence = {
          score,
          label,
          ratioDelta: confidence.ratioDelta,
        }
      }

      results.push({
        type: level === 'Fail' ? 'error' : 'info',
        message: withTextSamplingNote(
          usesEstimatedRenderedRatio
            ? tRuntime('tools.contrastInspector.estimatedRatioMessage', {
                ratio: ratioStr,
                level,
                foreground,
                background,
                raw: rawRatioStr ? ` (${tRuntime('tools.contrastInspector.rawLabel')}: ${rawRatioStr}:1)` : '',
              })
            : tRuntime('tools.contrastInspector.ratioMessage', {
                ratio: ratioStr,
                level,
                foreground,
                background,
              }),
        ),
        contrast: {
          ratio,
          ratioRaw: rawRatio ?? undefined,
          foreground,
          background,
          isLargeText: large,
          foregroundAlpha,
          backgroundAlpha,
          usesAlphaCompositing: usesEstimatedRenderedRatio,
          declaredColors,
          expectedColors,
          matchedColors: {
            palette: paletteMatch
              ? {
                  foreground: paletteMatch.foreground,
                  background: paletteMatch.background,
                  ratio: paletteMatch.ratio,
                  distance: paletteMatch.distance,
                }
              : undefined,
            local: localMatch
              ? {
                  foreground: localMatch.foreground,
                  background: localMatch.background,
                  ratio: localMatch.ratio,
                  distance: localMatch.distance,
                }
              : undefined,
          },
          matchConfidence,
        },
        element: serializeElement(el),
        preview,
        analysisPreview,
        maskedAnalysisPreview,
        renderedPalette,
      })
    }
  }

  await sendEventToUI({
    type: 'TOOL_RESULT_READY',
    toolId: 'contrast-inspector',
    results,
  }).catch(() => {})
}

// ─── Outil ───────────────────────────────────────────────────────────────────

function onClick(event: MouseEvent): void {
  if (!isContrastInspectorActive) return
  if (!(event.target instanceof Element)) return
  event.preventDefault()
  event.stopPropagation()
  inspectElement(event.target)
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
    await sendEventToUI({ type: 'TOOL_STOPPED', toolId: 'contrast-inspector' }).catch(() => {
      // L'UI n'est peut-être pas ouverte.
    })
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
      if (currentTarget instanceof Element) {
        highlightElement(currentTarget)
      }
    }

    const nextDirectTextOnly = normalizeDirectTextOnly(raw.directTextOnly)
    if (nextDirectTextOnly !== null) {
      directTextOnly = nextDirectTextOnly
    }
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
