import { wcagLuminance, formatHex, parse, converter } from 'culori'

type Rgba = {
  r: number
  g: number
  b: number
  a: number
}

const toRgb = converter('rgb')

function clamp01(value: number): number {
  if (value < 0) return 0
  if (value > 1) return 1
  return value
}

function parseRgba(color: string): Rgba | null {
  const parsed = parse(color)
  if (!parsed) return null

  const rgb = toRgb(parsed)
  if (!rgb) return null

  return {
    r: clamp01(rgb.r),
    g: clamp01(rgb.g),
    b: clamp01(rgb.b),
    a: clamp01(typeof rgb.alpha === 'number' ? rgb.alpha : 1),
  }
}

function compositeSourceOver(source: Rgba, destination: Rgba): Rgba {
  const outAlpha = source.a + destination.a * (1 - source.a)
  if (outAlpha <= 0) return { r: 0, g: 0, b: 0, a: 0 }

  return {
    r: (source.r * source.a + destination.r * destination.a * (1 - source.a)) / outAlpha,
    g: (source.g * source.a + destination.g * destination.a * (1 - source.a)) / outAlpha,
    b: (source.b * source.a + destination.b * destination.a * (1 - source.a)) / outAlpha,
    a: outAlpha,
  }
}

function toOpaqueRgb(color: Rgba): { mode: 'rgb'; r: number; g: number; b: number } {
  return {
    mode: 'rgb',
    r: clamp01(color.r),
    g: clamp01(color.g),
    b: clamp01(color.b),
  }
}

function contrastRatioFromRgba(foreground: Rgba, background: Rgba): number {
  const L1 = wcagLuminance(toOpaqueRgb(foreground))
  const L2 = wcagLuminance(toOpaqueRgb(background))
  const lighter = Math.max(L1, L2)
  const darker = Math.min(L1, L2)
  return (lighter + 0.05) / (darker + 0.05)
}

function rgbaToCss(color: Rgba): string {
  const r = Math.round(clamp01(color.r) * 255)
  const g = Math.round(clamp01(color.g) * 255)
  const b = Math.round(clamp01(color.b) * 255)
  const a = clamp01(color.a)

  if (a >= 0.999) {
    return `rgb(${r}, ${g}, ${b})`
  }

  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`
}

function perceptualDistance(a: Rgba, b: Rgba): number {
  const dr = a.r - b.r
  const dg = a.g - b.g
  const db = a.b - b.b
  const rgbDistance = Math.sqrt((dr * dr + dg * dg + db * db) / 3)

  const l1 = wcagLuminance(toOpaqueRgb(a))
  const l2 = wcagLuminance(toOpaqueRgb(b))
  const luminanceDistance = Math.abs(l1 - l2)

  return clamp01(rgbDistance * 0.8 + luminanceDistance * 0.2)
}

function collectParsedColors(colors: string[]): Array<{ raw: string; rgba: Rgba }> {
  const parsed: Array<{ raw: string; rgba: Rgba }> = []
  for (const color of colors) {
    const rgba = parseRgba(color)
    if (!rgba) continue
    parsed.push({ raw: color, rgba })
  }
  return parsed
}

export interface EffectiveContrastColors {
  foreground: string
  background: string
}

export interface ContrastRatioWithAlphaDetails {
  ratio: number
  effectiveColors: EffectiveContrastColors
}

export interface ColorPairMatchResult {
  foreground: string
  background: string
  ratio: number
  distance: number
}

export interface MatchConfidenceResult {
  score: number
  label: 'faible' | 'moyenne' | 'elevee'
  ratioDelta: number
}

export function getEffectiveColorsWithAlpha(
  foreground: string,
  backgroundLayers: string[],
  fallbackBackground = 'rgb(255, 255, 255)',
): EffectiveContrastColors | null {
  const details = contrastRatioWithAlphaDetails(
    foreground,
    backgroundLayers,
    fallbackBackground,
  )

  if (!details) return null
  return details.effectiveColors
}

export function contrastRatioWithAlphaDetails(
  foreground: string,
  backgroundLayers: string[],
  fallbackBackground = 'rgb(255, 255, 255)',
): ContrastRatioWithAlphaDetails | null {
  const fg = parseRgba(foreground)
  const fallback = parseRgba(fallbackBackground)
  if (!fg || !fallback) return null

  let effectiveBackground = fallback

  for (let i = backgroundLayers.length - 1; i >= 0; i -= 1) {
    const layer = parseRgba(backgroundLayers[i])
    if (!layer) return null
    effectiveBackground = compositeSourceOver(layer, effectiveBackground)
  }

  const effectiveText = compositeSourceOver(fg, effectiveBackground)

  return {
    ratio: contrastRatioFromRgba(effectiveText, effectiveBackground),
    effectiveColors: {
      foreground: rgbaToCss(effectiveText),
      background: rgbaToCss(effectiveBackground),
    },
  }
}

export function findBestColorPairMatch(
  expectedForeground: string,
  expectedBackground: string,
  candidates: string[],
): ColorPairMatchResult | null {
  const expectedFg = parseRgba(expectedForeground)
  const expectedBg = parseRgba(expectedBackground)
  if (!expectedFg || !expectedBg) return null

  const parsedCandidates = collectParsedColors(candidates)
  if (parsedCandidates.length < 2) return null

  let best: ColorPairMatchResult | null = null
  let bestScore = Number.POSITIVE_INFINITY

  for (let i = 0; i < parsedCandidates.length; i += 1) {
    for (let j = 0; j < parsedCandidates.length; j += 1) {
      if (i === j) continue

      const fg = parsedCandidates[i]
      const bg = parsedCandidates[j]
      const fgDistance = perceptualDistance(expectedFg, fg.rgba)
      const bgDistance = perceptualDistance(expectedBg, bg.rgba)
      const contrast = contrastRatioFromRgba(fg.rgba, bg.rgba)
      const normalizedContrast = clamp01((contrast - 1) / 20)

      // Preferer les paires les plus contrastees en cas d'ambiguite.
      const score = fgDistance + bgDistance - normalizedContrast * 0.12
      if (score >= bestScore) continue

      bestScore = score
      best = {
        foreground: fg.raw,
        background: bg.raw,
        ratio: contrast,
        distance: clamp01((fgDistance + bgDistance) / 2),
      }
    }
  }

  return best
}

export function buildMatchConfidence(
  distance: number,
  expectedRatio: number,
  matchedRatio: number,
): MatchConfidenceResult {
  const ratioDelta = Math.abs(expectedRatio - matchedRatio)
  const ratioPenalty = clamp01(ratioDelta / 4)
  const score = clamp01(1 - (distance * 0.7 + ratioPenalty * 0.3))

  let label: 'faible' | 'moyenne' | 'elevee' = 'faible'
  if (score >= 0.8) label = 'elevee'
  else if (score >= 0.55) label = 'moyenne'

  return {
    score,
    label,
    ratioDelta,
  }
}

export function getColorAlpha(color: string): number {
  const rgba = parseRgba(color)
  if (!rgba) return 1
  return rgba.a
}

export function contrastRatioWithAlpha(
  foreground: string,
  backgroundLayers: string[],
  fallbackBackground = 'rgb(255, 255, 255)',
): number | null {
  return contrastRatioWithAlphaDetails(
    foreground,
    backgroundLayers,
    fallbackBackground,
  )?.ratio ?? null
}

/**
 * Calcule le ratio de contraste WCAG 2.1 entre deux couleurs CSS.
 * Retourne null si l'une des couleurs n'est pas parsable.
 */
export function contrastRatio(
  foreground: string,
  background: string,
): number | null {
  const fg = parseRgba(foreground)
  const bg = parseRgba(background)
  if (!fg || !bg) return null
  return contrastRatioFromRgba(fg, bg)
}

export type WCAGLevel = 'AAA' | 'AA' | 'AA-Large' | 'Fail'

/**
 * Évalue le niveau WCAG 2.1 pour un ratio donné.
 * isLargeText : texte ≥ 18pt (24px) ou ≥ 14pt (18.67px) en gras.
 */
export function wcagLevel(ratio: number, isLargeText = false): WCAGLevel {
  if (ratio >= 7) return 'AAA'
  if (ratio >= 4.5) return 'AA'
  if (isLargeText && ratio >= 3) return 'AA-Large'
  return 'Fail'
}

/**
 * Normalise une couleur CSS en hexadécimal.
 * Retourne null si non parsable.
 */
export function normalizeColor(color: string): string | null {
  const parsed = parse(color)
  if (!parsed) return null
  return formatHex(parsed) ?? null
}

/**
 * Extrait les couleurs de premier plan et d'arrière-plan calculées d'un élément.
 * Remonte l'arbre DOM si le fond est transparent.
 */
export function getComputedColors(el: Element): {
  foreground: string
  background: string | null
  backgroundLayers: string[]
  backgroundIsTransparent: boolean
} {
  const styles = window.getComputedStyle(el)
  const foreground = styles.color

  let current: Element | null = el
  const backgroundLayers: string[] = []

  while (current) {
    const bg = window.getComputedStyle(current).backgroundColor
    // rgba(0,0,0,0) ou transparent
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
      backgroundLayers.push(bg)

      // Un fond opaque coupe visuellement les couches plus hautes.
      if (getColorAlpha(bg) >= 1) break
    }
    current = current.parentElement
  }

  const background = backgroundLayers[0] ?? null

  return {
    foreground,
    background,
    backgroundLayers,
    backgroundIsTransparent: backgroundLayers.length === 0,
  }
}

/**
 * Détermine si un texte est "grand" au sens WCAG 2.1
 * (≥ 18.67px en gras, ou ≥ 24px en normal).
 */
export function isLargeText(el: Element): boolean {
  const styles = window.getComputedStyle(el)
  const fontSize = parseFloat(styles.fontSize)
  const fontWeight = styles.fontWeight
  const isBold =
    fontWeight === 'bold' || fontWeight === 'bolder' || parseInt(fontWeight) >= 700

  if (isBold && fontSize >= 18.67) return true
  if (fontSize >= 24) return true
  return false
}
