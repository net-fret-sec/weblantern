import { wcagLuminance, formatHex, parse } from 'culori'

/**
 * Calcule le ratio de contraste WCAG 2.1 entre deux couleurs CSS.
 * Retourne null si l'une des couleurs n'est pas parsable.
 */
export function contrastRatio(
  foreground: string,
  background: string,
): number | null {
  const fg = parse(foreground)
  const bg = parse(background)
  if (!fg || !bg) return null

  const L1 = wcagLuminance(fg)
  const L2 = wcagLuminance(bg)
  const lighter = Math.max(L1, L2)
  const darker = Math.min(L1, L2)

  return (lighter + 0.05) / (darker + 0.05)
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
  backgroundIsTransparent: boolean
} {
  const styles = window.getComputedStyle(el)
  const foreground = styles.color

  let current: Element | null = el
  let background: string | null = null

  while (current) {
    const bg = window.getComputedStyle(current).backgroundColor
    // rgba(0,0,0,0) ou transparent
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
      background = bg
      break
    }
    current = current.parentElement
  }

  return {
    foreground,
    background,
    backgroundIsTransparent: background === null,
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
