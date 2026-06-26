import type {
  ContrastAnalysisResult,
  ElementPreview,
  FocusVisibilityAnalysis,
  RenderedColorSample,
  RenderedPaletteMeta,
} from '../../shared/types'
import {
  contrastRatio,
  contrastRatioWithAlphaDetails,
  getColorAlpha,
  getComputedColors,
  isLargeText,
  wcagLevel,
} from '../color/contrast'

const TEXT_MASK_STYLE_ID = 'a11y-rendered-contrast-text-mask'
const TEXT_MASK_ATTR = 'data-a11y-rendered-contrast-text-mask-root'
const TEXT_MASK_NODE_ATTR = 'data-a11y-rendered-contrast-text-mask-node'
const INTERACTIVE_MASK_STYLE_ID = 'a11y-rendered-contrast-interactive-mask'
const INTERACTIVE_MASK_ATTR = 'data-a11y-rendered-contrast-interactive-mask-root'
const FOCUS_MASK_STYLE_ID = 'a11y-rendered-contrast-focus-mask'
const FOCUS_MASK_ATTR = 'data-a11y-rendered-contrast-focus-mask-root'
const FOCUS_PATH_OVERLAY_ID = 'a11y-focus-path-overlay'

const PREVIEW_PADDING_PX = 12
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
const FOCUS_DIFF_THRESHOLD = 18
const MIN_TEXT_MASK_COVERAGE = 0.4
const MIN_FOCUS_DIFF_COVERAGE = 0.18
const FOCUS_VISIBLE_RATIO = 3
const FOCUS_MOTION_SETTLE_EXTRA_MS = 40
const FOCUS_MOTION_SETTLE_MAX_MS = 450

export interface PixelGrid {
  width: number
  height: number
  data: Uint8ClampedArray | number[]
}

export interface RenderCapture {
  preview?: ElementPreview
  analysisPreview?: ElementPreview
  maskedPreview?: ElementPreview
  sourceCanvas?: HTMLCanvasElement
  maskedCanvas?: HTMLCanvasElement
  palette?: RenderedPaletteMeta
}

export interface StaticContrastOptions {
  captureVisibleTab?: () => Promise<HTMLImageElement | null>
  directTextOnly?: boolean
}

export interface FocusContrastOptions {
  captureVisibleTab?: () => Promise<HTMLImageElement | null>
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

interface SegmentedPair {
  foreground: string
  background: string
  ratio: number
  coverage: number
  confidence: ContrastAnalysisResult['confidence']
  palette?: RenderedPaletteMeta
  debug?: Record<string, unknown>
}

/**
 * Moteur commun rendu d'abord.
 *
 * Flux KISS:
 * 1. lire le DOM pour obtenir les intentions CSS et un fallback;
 * 2. capturer les pixels visibles quand le navigateur le permet;
 * 3. isoler texte/fond ou focus/environnement par difference de pixels;
 * 4. utiliser le rendu comme autorite quand la segmentation est fiable.
 *
 * Limites assumees: seule la partie visible de l'onglet est analysee; les
 * captures de focus utilisent un etat non-focus proxy construit par styles
 * neutralises, pas un replay complet de la navigation clavier.
 */

function hasVisibleText(value: string | null | undefined): boolean {
  return Boolean((value ?? '').replace(/\s+/g, '').length > 0)
}

function collectDirectTextNodes(root: HTMLElement): Text[] {
  return [...root.childNodes].filter((node): node is Text => {
    return node.nodeType === Node.TEXT_NODE && hasVisibleText(node.nodeValue)
  })
}

function hasTextForMask(root: HTMLElement, directTextOnly: boolean): boolean {
  if (directTextOnly) return collectDirectTextNodes(root).length > 0
  return hasVisibleText(root.innerText || root.textContent)
}

function waitForPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve())
    })
  })
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function parseCssTime(value: string): number {
  const trimmed = value.trim()
  if (!trimmed) return 0
  const numeric = Number.parseFloat(trimmed)
  if (!Number.isFinite(numeric)) return 0
  return trimmed.endsWith('ms') ? numeric : numeric * 1000
}

function timeList(value: string): number[] {
  return value.split(',').map(parseCssTime)
}

function pairedMaxDuration(durationValue: string, delayValue: string): number {
  const durations = timeList(durationValue)
  const delays = timeList(delayValue)
  const count = Math.max(durations.length, delays.length)
  let max = 0

  for (let index = 0; index < count; index += 1) {
    const duration = durations[index % Math.max(1, durations.length)] ?? 0
    const delay = delays[index % Math.max(1, delays.length)] ?? 0
    max = Math.max(max, duration + delay)
  }

  return max
}

function styleMotionDuration(styles: CSSStyleDeclaration): number {
  return Math.max(
    pairedMaxDuration(styles.transitionDuration, styles.transitionDelay),
    pairedMaxDuration(styles.animationDuration, styles.animationDelay),
  )
}

function pseudoStyle(el: Element, pseudo: string): CSSStyleDeclaration | null {
  try {
    return window.getComputedStyle(el, pseudo)
  } catch {
    return null
  }
}

export function focusMotionSettleDelayMs(el: Element): number {
  const styleTargets = [
    window.getComputedStyle(el),
    pseudoStyle(el, '::before'),
    pseudoStyle(el, '::after'),
  ].filter((styles): styles is CSSStyleDeclaration => styles !== null)

  const rawDelay = Math.max(0, ...styleTargets.map(styleMotionDuration))
  if (rawDelay <= 0) return 0
  return Math.min(FOCUS_MOTION_SETTLE_MAX_MS, rawDelay + FOCUS_MOTION_SETTLE_EXTRA_MS)
}

async function waitForFocusMotionToSettle(el: Element): Promise<boolean> {
  const delay = focusMotionSettleDelayMs(el)
  if (delay > 0) await wait(delay)
  await waitForPaint()
  return delay > 0
}

export function hideFocusPathOverlayForCapture(): () => void {
  const overlay = document.getElementById(FOCUS_PATH_OVERLAY_ID) as HTMLElement | null
  if (!overlay) return () => {}

  const previousDisplay = overlay.style.display
  overlay.style.display = 'none'

  return () => {
    if (previousDisplay) overlay.style.display = previousDisplay
    else overlay.style.removeProperty('display')
  }
}

function applyTextMask(root: HTMLElement, directTextOnly: boolean): () => void {
  document.getElementById(TEXT_MASK_STYLE_ID)?.remove()
  const wrappedNodes: Array<{ span: HTMLSpanElement; text: string }> = []
  const mode = directTextOnly ? 'direct' : 'all'

  root.setAttribute(TEXT_MASK_ATTR, mode)

  if (mode === 'direct') {
    for (const textNode of collectDirectTextNodes(root)) {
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
  `
  document.head.appendChild(style)

  return () => {
    root.removeAttribute(INTERACTIVE_MASK_ATTR)
    style.remove()
  }
}

function cssNumber(value: string): number {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function getUnfocusedStyleSnapshot(el: HTMLElement): Partial<CSSStyleDeclaration> | null {
  const parent = el.parentElement ?? document.body
  const clone = el.cloneNode(false) as HTMLElement
  const rect = el.getBoundingClientRect()

  clone.setAttribute('aria-hidden', 'true')
  clone.setAttribute('tabindex', '-1')
  clone.style.setProperty('position', 'fixed', 'important')
  clone.style.setProperty('left', '-10000px', 'important')
  clone.style.setProperty('top', '-10000px', 'important')
  clone.style.setProperty('width', `${Math.max(1, rect.width)}px`, 'important')
  clone.style.setProperty('height', `${Math.max(1, rect.height)}px`, 'important')
  clone.style.setProperty('pointer-events', 'none', 'important')

  try {
    parent.appendChild(clone)
    const styles = window.getComputedStyle(clone)
    return {
      backgroundColor: styles.backgroundColor,
      color: styles.color,
      filter: styles.filter,
      borderTopColor: styles.borderTopColor,
      borderRightColor: styles.borderRightColor,
      borderBottomColor: styles.borderBottomColor,
      borderLeftColor: styles.borderLeftColor,
      borderTopStyle: styles.borderTopStyle,
      borderRightStyle: styles.borderRightStyle,
      borderBottomStyle: styles.borderBottomStyle,
      borderLeftStyle: styles.borderLeftStyle,
      borderTopWidth: styles.borderTopWidth,
      borderRightWidth: styles.borderRightWidth,
      borderBottomWidth: styles.borderBottomWidth,
      borderLeftWidth: styles.borderLeftWidth,
    }
  } finally {
    clone.remove()
  }
}

function applyFocusMask(root: HTMLElement, unfocused: Partial<CSSStyleDeclaration> | null): () => void {
  document.getElementById(FOCUS_MASK_STYLE_ID)?.remove()
  root.setAttribute(FOCUS_MASK_ATTR, 'true')

  const previous = {
    backgroundColor: root.style.backgroundColor,
    color: root.style.color,
    filter: root.style.filter,
    boxShadow: root.style.boxShadow,
    outline: root.style.outline,
    borderTopColor: root.style.borderTopColor,
    borderRightColor: root.style.borderRightColor,
    borderBottomColor: root.style.borderBottomColor,
    borderLeftColor: root.style.borderLeftColor,
    borderTopStyle: root.style.borderTopStyle,
    borderRightStyle: root.style.borderRightStyle,
    borderBottomStyle: root.style.borderBottomStyle,
    borderLeftStyle: root.style.borderLeftStyle,
    borderTopWidth: root.style.borderTopWidth,
    borderRightWidth: root.style.borderRightWidth,
    borderBottomWidth: root.style.borderBottomWidth,
    borderLeftWidth: root.style.borderLeftWidth,
    transition: root.style.transition,
    animation: root.style.animation,
  }

  const style = document.createElement('style')
  style.id = FOCUS_MASK_STYLE_ID
  style.textContent = `
    [${FOCUS_MASK_ATTR}],
    [${FOCUS_MASK_ATTR}] * {
      transition-duration: 0s !important;
      transition-delay: 0s !important;
      animation: none !important;
    }

    [${FOCUS_MASK_ATTR}] {
      outline: none !important;
      box-shadow: none !important;
    }
  `
  document.head.appendChild(style)

  root.style.setProperty('transition', 'none', 'important')
  root.style.setProperty('animation', 'none', 'important')
  root.style.setProperty('outline', 'none', 'important')
  root.style.setProperty('box-shadow', 'none', 'important')

  if (unfocused) {
    const stylePairs: Array<[keyof CSSStyleDeclaration, string]> = [
      ['backgroundColor', 'background-color'],
      ['color', 'color'],
      ['filter', 'filter'],
      ['borderTopColor', 'border-top-color'],
      ['borderRightColor', 'border-right-color'],
      ['borderBottomColor', 'border-bottom-color'],
      ['borderLeftColor', 'border-left-color'],
      ['borderTopStyle', 'border-top-style'],
      ['borderRightStyle', 'border-right-style'],
      ['borderBottomStyle', 'border-bottom-style'],
      ['borderLeftStyle', 'border-left-style'],
      ['borderTopWidth', 'border-top-width'],
      ['borderRightWidth', 'border-right-width'],
      ['borderBottomWidth', 'border-bottom-width'],
      ['borderLeftWidth', 'border-left-width'],
    ]

    for (const [key, cssName] of stylePairs) {
      const value = unfocused[key]
      if (typeof value === 'string' && value.length > 0) {
        root.style.setProperty(cssName, value, 'important')
      }
    }
  }

  return () => {
    Object.assign(root.style, previous)
    root.removeAttribute(FOCUS_MASK_ATTR)
    style.remove()
  }
}

function toSafeInt(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.round(value))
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

  context.drawImage(image, srcX, srcY, srcWidth, srcHeight, 0, 0, cropped.width, cropped.height)
  return cropped
}

function drawDownscaledCrop(
  sourceCanvas: HTMLCanvasElement,
  outputWidth: number,
  outputHeight: number,
): HTMLCanvasElement | undefined {
  const finalCanvas = createCanvas(outputWidth, outputHeight)
  const finalContext = getHiQualityContext(finalCanvas)
  if (!finalContext) return undefined

  finalContext.drawImage(sourceCanvas, 0, 0, sourceCanvas.width, sourceCanvas.height, 0, 0, finalCanvas.width, finalCanvas.height)
  return finalCanvas
}

function canvasToPreview(
  sourceCanvas: HTMLCanvasElement,
  maxWidth = PREVIEW_MAX_WIDTH,
  maxHeight = PREVIEW_MAX_HEIGHT,
): ElementPreview | undefined {
  const scale = Math.min(1, maxWidth / sourceCanvas.width, maxHeight / sourceCanvas.height)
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

function canvasToPixelGrid(canvas: HTMLCanvasElement): PixelGrid | null {
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  return {
    width: canvas.width,
    height: canvas.height,
    data: context.getImageData(0, 0, canvas.width, canvas.height).data,
  }
}

function quantizeChannel(channel: number): number {
  return Math.max(0, Math.min(255, Math.round(channel / PRE_QUANT_STEP) * PRE_QUANT_STEP))
}

function toHex(channel: number): string {
  return channel.toString(16).padStart(2, '0')
}

function rgbToCss(rgb: { r: number; g: number; b: number }): string {
  return `rgb(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)})`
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
  if (current) current.count += 1
  else buckets.set(key, { r: qr, g: qg, b: qb, count: 1 })
}

function extractPalettePoints(grid: PixelGrid): PalettePoint[] {
  const totalPixels = grid.width * grid.height
  const samplingStep = Math.max(1, Math.ceil(Math.sqrt(totalPixels / MAX_COLOR_SAMPLES)))
  const buckets = new Map<string, PalettePoint>()

  for (let y = 0; y < grid.height; y += samplingStep) {
    for (let x = 0; x < grid.width; x += samplingStep) {
      const i = (y * grid.width + x) * 4
      if (grid.data[i + 3] < 10) continue
      addPalettePoint(buckets, grid.data[i], grid.data[i + 1], grid.data[i + 2])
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
    if (centers.length === 0 || centers.every((center) => squaredDistance(center, point) > 144)) {
      centers.push({ r: point.r, g: point.g, b: point.b })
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
  const centers = initialCenters(points, k)
  const assignments = new Array<number>(points.length).fill(0)

  for (let iteration = 0; iteration < 14; iteration += 1) {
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
      if (sum.w > 0) centers[c] = { r: sum.r / sum.w, g: sum.g / sum.w, b: sum.b / sum.w }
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
    weights[model.assignments[i]] += points[i].count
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

export function buildRenderedPaletteFromPixels(grid: PixelGrid): RenderedPaletteMeta | undefined {
  const points = extractPalettePoints(grid)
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
    if (model.rmse <= TARGET_ERROR || improvement <= MIN_ERROR_IMPROVEMENT) break
    previousRmse = model.rmse
  }

  const adaptiveCandidate = samplesFromModel(points, selectedModel)
  const twoColorImprovement = twoColorModel.rmse - selectedModel.rmse
  const minorColorShare = adaptiveCandidate.slice(2).reduce((sum, sample) => sum + sample.percentage, 0)
  const shouldKeepSimplified =
    selectedCount > 2 &&
    twoColorModel.rmse <= TARGET_ERROR + SIMPLE_ERROR_TOLERANCE &&
    (twoColorImprovement < MIN_MEANINGFUL_IMPROVEMENT || minorColorShare <= MAX_MINOR_COLOR_SHARE)
  const adaptive = shouldKeepSimplified ? simplified : adaptiveCandidate
  const normalizedError = shouldKeepSimplified ? twoColorModel.rmse : selectedModel.rmse
  const finalSelectedCount = shouldKeepSimplified ? 2 : selectedCount

  return {
    simplified,
    adaptive,
    selectedCount: finalSelectedCount,
    complexity: finalSelectedCount <= 2 || normalizedError <= TARGET_ERROR ? 'simple' : 'complex',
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

function averageRgb(sum: { r: number; g: number; b: number; count: number }): string {
  return rgbToCss({
    r: sum.r / Math.max(1, sum.count),
    g: sum.g / Math.max(1, sum.count),
    b: sum.b / Math.max(1, sum.count),
  })
}

function confidenceFromCoverage(coverage: number): ContrastAnalysisResult['confidence'] {
  if (coverage >= 1.6) return 'high'
  if (coverage >= 0.6) return 'medium'
  return 'low'
}

export function analyzeTextPixels(source: PixelGrid, masked: PixelGrid): SegmentedPair | null {
  if (source.width !== masked.width || source.height !== masked.height) return null

  const totalPixels = source.width * source.height
  const samplingStep = Math.max(1, Math.ceil(Math.sqrt(totalPixels / MAX_COLOR_SAMPLES)))
  const thresholdSq = TEXT_MASK_DIFF_THRESHOLD * TEXT_MASK_DIFF_THRESHOLD * 3
  const foreground = { r: 0, g: 0, b: 0, count: 0 }
  const background = { r: 0, g: 0, b: 0, count: 0 }
  let sampledCount = 0
  let changedCount = 0

  for (let y = 0; y < source.height; y += samplingStep) {
    for (let x = 0; x < source.width; x += samplingStep) {
      const i = (y * source.width + x) * 4
      if (masked.data[i + 3] < 10) continue

      sampledCount += 1
      background.r += masked.data[i]
      background.g += masked.data[i + 1]
      background.b += masked.data[i + 2]
      background.count += 1

      const diff =
        (source.data[i] - masked.data[i]) * (source.data[i] - masked.data[i]) +
        (source.data[i + 1] - masked.data[i + 1]) * (source.data[i + 1] - masked.data[i + 1]) +
        (source.data[i + 2] - masked.data[i + 2]) * (source.data[i + 2] - masked.data[i + 2])
      if (diff < thresholdSq) continue

      changedCount += 1
      foreground.r += source.data[i]
      foreground.g += source.data[i + 1]
      foreground.b += source.data[i + 2]
      foreground.count += 1
    }
  }

  if (sampledCount === 0 || changedCount === 0) return null
  const coverage = (changedCount / sampledCount) * 100
  if (coverage < MIN_TEXT_MASK_COVERAGE) return null

  const fg = averageRgb(foreground)
  const bg = averageRgb(background)
  const ratio = contrastRatio(fg, bg)
  if (ratio === null) return null

  return {
    foreground: fg,
    background: bg,
    ratio,
    coverage,
    confidence: confidenceFromCoverage(coverage),
    palette: buildRenderedPaletteFromPixels(masked),
    debug: { maskCoverage: Number(coverage.toFixed(2)), usedTextMask: true },
  }
}

export function analyzeFocusPixels(focused: PixelGrid, unfocused: PixelGrid): FocusVisibilityAnalysis {
  if (focused.width !== unfocused.width || focused.height !== unfocused.height) {
    return { status: 'unknown', source: 'rendered', reason: 'capture-size-mismatch' }
  }

  const totalPixels = focused.width * focused.height
  const samplingStep = Math.max(1, Math.ceil(Math.sqrt(totalPixels / MAX_COLOR_SAMPLES)))
  const thresholdSq = FOCUS_DIFF_THRESHOLD * FOCUS_DIFF_THRESHOLD * 3
  const indicator = { r: 0, g: 0, b: 0, count: 0 }
  const adjacent = { r: 0, g: 0, b: 0, count: 0 }
  let sampledCount = 0
  let changedCount = 0

  for (let y = 0; y < focused.height; y += samplingStep) {
    for (let x = 0; x < focused.width; x += samplingStep) {
      const i = (y * focused.width + x) * 4
      if (focused.data[i + 3] < 10 || unfocused.data[i + 3] < 10) continue
      sampledCount += 1

      const diff =
        (focused.data[i] - unfocused.data[i]) * (focused.data[i] - unfocused.data[i]) +
        (focused.data[i + 1] - unfocused.data[i + 1]) * (focused.data[i + 1] - unfocused.data[i + 1]) +
        (focused.data[i + 2] - unfocused.data[i + 2]) * (focused.data[i + 2] - unfocused.data[i + 2])
      if (diff < thresholdSq) continue

      changedCount += 1
      indicator.r += focused.data[i]
      indicator.g += focused.data[i + 1]
      indicator.b += focused.data[i + 2]
      indicator.count += 1
      adjacent.r += unfocused.data[i]
      adjacent.g += unfocused.data[i + 1]
      adjacent.b += unfocused.data[i + 2]
      adjacent.count += 1
    }
  }

  if (sampledCount === 0) return { status: 'unknown', source: 'rendered', reason: 'empty-capture' }

  const coverage = (changedCount / sampledCount) * 100
  if (coverage < MIN_FOCUS_DIFF_COVERAGE) {
    return { status: 'not-detected', source: 'rendered', reason: 'no-rendered-change' }
  }

  const indicatorColor = averageRgb(indicator)
  const adjacentColor = averageRgb(adjacent)
  const ratio = contrastRatio(indicatorColor, adjacentColor)
  if (ratio === null) return { status: 'unknown', source: 'rendered', reason: 'unparseable-rendered-colors' }

  return {
    status: ratio >= FOCUS_VISIBLE_RATIO ? 'visible' : 'low-contrast',
    ratio,
    source: 'rendered',
    foreground: indicatorColor,
    background: adjacentColor,
    confidence: confidenceFromCoverage(coverage),
    reason: ratio >= FOCUS_VISIBLE_RATIO ? 'rendered-focus-change' : 'rendered-focus-low-contrast',
    coverage: Number(coverage.toFixed(2)),
  }
}

function domFallbackContrast(el: Element): ContrastAnalysisResult {
  const { foreground, background, backgroundLayers, backgroundIsTransparent } = getComputedColors(el)
  if (backgroundIsTransparent || !background) {
    return {
      source: 'unknown',
      confidence: 'low',
      foreground,
      background: background ?? 'transparent',
      isLargeText: isLargeText(el),
      foregroundAlpha: getColorAlpha(foreground),
      backgroundAlpha: background ? getColorAlpha(background) : 0,
      declaredColors: { foreground, backgroundLayers },
      notes: ['background-undetectable'],
    }
  }

  const rawRatio = contrastRatio(foreground, background)
  const alphaDetails = contrastRatioWithAlphaDetails(foreground, backgroundLayers)
  const ratio = alphaDetails?.ratio ?? rawRatio
  const large = isLargeText(el)

  return {
    source: ratio === null ? 'unknown' : 'dom-fallback',
    ratio: ratio ?? undefined,
    ratioRaw: rawRatio ?? undefined,
    level: ratio === null ? undefined : wcagLevel(ratio, large),
    confidence: ratio === null ? 'low' : 'medium',
    foreground: alphaDetails?.effectiveColors.foreground ?? foreground,
    background: alphaDetails?.effectiveColors.background ?? background,
    isLargeText: large,
    foregroundAlpha: getColorAlpha(foreground),
    backgroundAlpha: getColorAlpha(background),
    usesAlphaCompositing: Boolean(alphaDetails),
    declaredColors: { foreground, backgroundLayers },
    expectedColors: alphaDetails?.effectiveColors,
    notes: ['dom-fallback'],
  }
}

export function analyzeFocusDomFallback(el: Element): FocusVisibilityAnalysis {
  const styles = window.getComputedStyle(el)
  const outlineWidth = cssNumber(styles.outlineWidth)
  if (outlineWidth > 0 && styles.outlineStyle !== 'none') {
    const background = getComputedColors(el).background ?? 'rgb(255, 255, 255)'
    const ratio = contrastRatio(styles.outlineColor, background)
    if (ratio !== null) {
      return {
        status: ratio >= FOCUS_VISIBLE_RATIO ? 'visible' : 'low-contrast',
        ratio,
        source: 'dom-fallback',
        foreground: styles.outlineColor,
        background,
        confidence: 'medium',
        reason: 'outline-style',
      }
    }
    return { status: 'visible', source: 'dom-fallback', confidence: 'low', reason: 'outline-style' }
  }

  if (styles.boxShadow && styles.boxShadow !== 'none') {
    return { status: 'visible', source: 'dom-fallback', confidence: 'low', reason: 'box-shadow-style' }
  }

  const unfocused = getUnfocusedStyleSnapshot(el as HTMLElement)
  if (unfocused && (
    styles.backgroundColor !== unfocused.backgroundColor ||
    styles.color !== unfocused.color ||
    styles.filter !== unfocused.filter ||
    styles.borderTopColor !== unfocused.borderTopColor ||
    styles.borderRightColor !== unfocused.borderRightColor ||
    styles.borderBottomColor !== unfocused.borderBottomColor ||
    styles.borderLeftColor !== unfocused.borderLeftColor
  )) {
    return { status: 'visible', source: 'dom-fallback', confidence: 'low', reason: 'computed-style-change' }
  }

  return { status: 'not-detected', source: 'dom-fallback', reason: 'no-focus-style-detected' }
}

export async function captureElementRender(
  el: Element,
  options: StaticContrastOptions = {},
): Promise<RenderCapture> {
  if (!(el instanceof HTMLElement) || !options.captureVisibleTab) return {}

  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return {}

  const directTextOnly = options.directTextOnly ?? true
  const cleanupInteractiveMask = applyInteractiveMask(el)
  await waitForPaint()

  try {
    const image = await options.captureVisibleTab()
    if (!image) return {}

    let maskedImage: HTMLImageElement | null = null
    if (hasTextForMask(el, directTextOnly)) {
      const cleanupTextMask = applyTextMask(el, directTextOnly)
      try {
        await waitForPaint()
        maskedImage = await options.captureVisibleTab()
      } finally {
        cleanupTextMask()
        await waitForPaint()
      }
    }

    const dpr = Math.max(1, window.devicePixelRatio || 1)
    const padding = PREVIEW_PADDING_PX * dpr
    const previewSx = toSafeInt(rect.left * dpr - padding)
    const previewSy = toSafeInt(rect.top * dpr - padding)
    const previewSw = toSafeInt(rect.width * dpr + padding * 2)
    const previewSh = toSafeInt(rect.height * dpr + padding * 2)
    const extractSx = toSafeInt(rect.left * dpr)
    const extractSy = toSafeInt(rect.top * dpr)
    const extractSw = toSafeInt(Math.max(1, rect.width * dpr))
    const extractSh = toSafeInt(Math.max(1, rect.height * dpr))

    const previewSrcX = Math.min(Math.max(0, previewSx), image.naturalWidth)
    const previewSrcY = Math.min(Math.max(0, previewSy), image.naturalHeight)
    const previewSrcWidth = Math.max(0, Math.min(previewSw, image.naturalWidth - previewSrcX))
    const previewSrcHeight = Math.max(0, Math.min(previewSh, image.naturalHeight - previewSrcY))
    const extractSrcX = Math.min(Math.max(0, extractSx), image.naturalWidth)
    const extractSrcY = Math.min(Math.max(0, extractSy), image.naturalHeight)
    const extractSrcWidth = Math.max(0, Math.min(extractSw, image.naturalWidth - extractSrcX))
    const extractSrcHeight = Math.max(0, Math.min(extractSh, image.naturalHeight - extractSrcY))

    if (extractSrcWidth === 0 || extractSrcHeight === 0) return {}

    const sourceCanvas = cropImageToCanvas(image, extractSrcX, extractSrcY, extractSrcWidth, extractSrcHeight)
    if (!sourceCanvas) return {}

    const sourceGrid = canvasToPixelGrid(sourceCanvas)
    const previewCanvas = previewSrcWidth > 0 && previewSrcHeight > 0
      ? cropImageToCanvas(image, previewSrcX, previewSrcY, previewSrcWidth, previewSrcHeight)
      : undefined

    let maskedCanvas: HTMLCanvasElement | undefined
    if (maskedImage) {
      maskedCanvas = cropImageToCanvas(maskedImage, extractSrcX, extractSrcY, extractSrcWidth, extractSrcHeight)
    }

    const maskedGrid = maskedCanvas ? canvasToPixelGrid(maskedCanvas) : null
    return {
      preview: previewCanvas ? canvasToPreview(previewCanvas) : undefined,
      analysisPreview: canvasToPreview(sourceCanvas),
      maskedPreview: maskedCanvas ? canvasToPreview(maskedCanvas) : undefined,
      sourceCanvas,
      maskedCanvas,
      palette: sourceGrid ? buildRenderedPaletteFromPixels(maskedGrid ?? sourceGrid) : undefined,
    }
  } finally {
    cleanupInteractiveMask()
    await waitForPaint()
  }
}

export async function analyzeStaticContrast(
  el: Element,
  options: StaticContrastOptions = {},
): Promise<{
  contrast: ContrastAnalysisResult
  capture: RenderCapture
}> {
  const fallback = domFallbackContrast(el)
  const capture = await captureElementRender(el, options)
  const sourceGrid = capture.sourceCanvas ? canvasToPixelGrid(capture.sourceCanvas) : null
  const maskedGrid = capture.maskedCanvas ? canvasToPixelGrid(capture.maskedCanvas) : null
  const segmented = sourceGrid && maskedGrid ? analyzeTextPixels(sourceGrid, maskedGrid) : null

  if (!segmented) {
    return {
      contrast: {
        ...fallback,
        notes: [...(fallback.notes ?? []), sourceGrid ? 'rendered-segmentation-unavailable' : 'rendered-capture-unavailable'],
      },
      capture,
    }
  }

  const large = isLargeText(el)
  return {
    contrast: {
      source: 'rendered',
      ratio: segmented.ratio,
      level: wcagLevel(segmented.ratio, large),
      confidence: segmented.confidence,
      foreground: segmented.foreground,
      background: segmented.background,
      isLargeText: large,
      foregroundAlpha: 1,
      backgroundAlpha: 1,
      renderedCoverage: Number(segmented.coverage.toFixed(2)),
      declaredColors: fallback.declaredColors,
      expectedColors: fallback.expectedColors,
      notes: ['rendered-text-mask'],
      debug: segmented.debug,
    },
    capture: {
      ...capture,
      palette: segmented.palette ?? capture.palette,
    },
  }
}

export async function analyzeFocusContrast(
  el: Element,
  options: FocusContrastOptions = {},
): Promise<FocusVisibilityAnalysis> {
  if (!(el instanceof HTMLElement)) return { status: 'unknown', reason: 'not-html-element' }
  const fallback = analyzeFocusDomFallback(el)
  if (!options.captureVisibleTab) return fallback

  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return { ...fallback, reason: 'empty-rect' }

  const waitedForMotion = await waitForFocusMotionToSettle(el)
  if (document.activeElement !== el) {
    return { ...fallback, reason: 'focus-changed-before-capture' }
  }

  const focusedImage = await options.captureVisibleTab()
  if (!focusedImage) return fallback

  const unfocusedSnapshot = getUnfocusedStyleSnapshot(el)
  const cleanupFocusMask = applyFocusMask(el, unfocusedSnapshot)
  await waitForPaint()

  try {
    const unfocusedImage = await options.captureVisibleTab()
    if (!unfocusedImage) return fallback

    const dpr = Math.max(1, window.devicePixelRatio || 1)
    const padding = Math.max(6, PREVIEW_PADDING_PX) * dpr
    const srcX = Math.min(Math.max(0, toSafeInt(rect.left * dpr - padding)), focusedImage.naturalWidth)
    const srcY = Math.min(Math.max(0, toSafeInt(rect.top * dpr - padding)), focusedImage.naturalHeight)
    const srcWidth = Math.max(0, Math.min(toSafeInt(rect.width * dpr + padding * 2), focusedImage.naturalWidth - srcX))
    const srcHeight = Math.max(0, Math.min(toSafeInt(rect.height * dpr + padding * 2), focusedImage.naturalHeight - srcY))
    if (srcWidth === 0 || srcHeight === 0) return fallback

    const focusedCanvas = cropImageToCanvas(focusedImage, srcX, srcY, srcWidth, srcHeight)
    const unfocusedCanvas = cropImageToCanvas(unfocusedImage, srcX, srcY, srcWidth, srcHeight)
    const focusedGrid = focusedCanvas ? canvasToPixelGrid(focusedCanvas) : null
    const unfocusedGrid = unfocusedCanvas ? canvasToPixelGrid(unfocusedCanvas) : null
    if (!focusedGrid || !unfocusedGrid) return fallback

    const rendered = analyzeFocusPixels(focusedGrid, unfocusedGrid)
    if (rendered.status === 'unknown') return { ...fallback, reason: rendered.reason ?? fallback.reason }
    if (!waitedForMotion) return rendered
    return {
      ...rendered,
      reason: rendered.reason ? `${rendered.reason};motion-settled` : 'motion-settled',
    }
  } finally {
    cleanupFocusMask()
    await waitForPaint()
  }
}
