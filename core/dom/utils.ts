import type { SerializedElement, DOMRectLike } from '../../shared/types'

/**
 * Sérialise un élément DOM pour transmission via message.
 */
export function serializeElement(el: Element): SerializedElement {
  const rect = el.getBoundingClientRect()
  const styles = window.getComputedStyle(el)

  return {
    tagName: el.tagName.toLowerCase(),
    id: el.id || undefined,
    classList: [...el.classList],
    role: el.getAttribute('role') || el.tagName.toLowerCase() || undefined,
    ariaLabel:
      el.getAttribute('aria-label') ||
      el.getAttribute('aria-labelledby') ||
      undefined,
    textContent: el.textContent?.trim().slice(0, 80) || undefined,
    rect: rectToPlain(rect),
    selector: getCssSelector(el),
  }
}

export function rectToPlain(rect: DOMRect): DOMRectLike {
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
    bottom: rect.bottom,
    right: rect.right,
  }
}

function escapeCssIdentifier(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value)
  }

  return value.replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`)
}

/**
 * Génère un sélecteur CSS simple mais unique pour un élément.
 */
export function getCssSelector(el: Element): string {
  if (el.id) return `#${escapeCssIdentifier(el.id)}`

  const parts: string[] = []
  let current: Element | null = el

  while (current && current !== document.documentElement) {
    let part = current.tagName.toLowerCase()
    if (current.id) {
      parts.unshift(`#${escapeCssIdentifier(current.id)}`)
      break
    }
    const siblings = current.parentElement
      ? [...current.parentElement.children].filter(
          (c) => c.tagName === current!.tagName,
        )
      : []
    if (siblings.length > 1) {
      const index = siblings.indexOf(current) + 1
      part += `:nth-of-type(${index})`
    }
    parts.unshift(part)
    current = current.parentElement
  }

  return parts.join(' > ')
}

/**
 * Vérifie si un élément est visible dans le viewport.
 */
export function isInViewport(el: Element): boolean {
  const rect = el.getBoundingClientRect()
  return (
    rect.top < window.innerHeight &&
    rect.bottom > 0 &&
    rect.left < window.innerWidth &&
    rect.right > 0
  )
}

/**
 * Vérifie si un élément est visuellement visible (pas display:none, visibility:hidden,
 * opacity:0, ou dimensions nulles).
 */
export function isVisuallyVisible(el: Element): boolean {
  const styles = window.getComputedStyle(el)
  if (styles.display === 'none') return false
  if (styles.visibility === 'hidden') return false
  if (styles.opacity === '0') return false
  const rect = el.getBoundingClientRect()
  if (rect.width === 0 && rect.height === 0) return false
  return true
}

function isTransparentColor(value: string): boolean {
  const normalized = value.trim().toLowerCase()
  return (
    normalized === '' ||
    normalized === 'transparent' ||
    normalized === 'rgba(0, 0, 0, 0)' ||
    /rgba\([^)]*,\s*0(?:\.0+)?\)$/.test(normalized)
  )
}

function cssNumber(value: string): number {
  const parsed = parseFloat(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function hasVisibleBorder(styles: CSSStyleDeclaration, side: 'Top' | 'Right' | 'Bottom' | 'Left'): boolean {
  const borderStyle = styles[`border${side}Style` as keyof CSSStyleDeclaration]
  const borderWidth = styles[`border${side}Width` as keyof CSSStyleDeclaration]
  const borderColor = styles[`border${side}Color` as keyof CSSStyleDeclaration]

  return (
    typeof borderStyle === 'string' &&
    typeof borderWidth === 'string' &&
    typeof borderColor === 'string' &&
    borderStyle !== 'none' &&
    borderStyle !== 'hidden' &&
    cssNumber(borderWidth) > 0 &&
    !isTransparentColor(borderColor)
  )
}

function focusedSurfaceDiffers(
  focused: CSSStyleDeclaration,
  unfocused: CSSStyleDeclaration,
): boolean {
  if (
    focused.backgroundColor !== unfocused.backgroundColor &&
    !isTransparentColor(focused.backgroundColor)
  ) {
    return true
  }

  if (focused.color !== unfocused.color && !isTransparentColor(focused.color)) {
    return true
  }

  if (focused.filter !== unfocused.filter && focused.filter !== 'none') {
    return true
  }

  for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
    if (!hasVisibleBorder(focused, side)) continue

    const borderStyle = `border${side}Style` as keyof CSSStyleDeclaration
    const borderWidth = `border${side}Width` as keyof CSSStyleDeclaration
    const borderColor = `border${side}Color` as keyof CSSStyleDeclaration

    if (
      focused[borderStyle] !== unfocused[borderStyle] ||
      focused[borderWidth] !== unfocused[borderWidth] ||
      focused[borderColor] !== unfocused[borderColor]
    ) {
      return true
    }
  }

  return false
}

function hasWholeControlFocusIndicator(el: Element, focusedStyles: CSSStyleDeclaration): boolean {
  if (!(el instanceof HTMLElement)) return false
  if (!el.matches(':focus, :focus-visible')) return false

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
    const unfocusedStyles = window.getComputedStyle(clone)
    return focusedSurfaceDiffers(focusedStyles, unfocusedStyles)
  } finally {
    clone.remove()
  }
}

/**
 * Vérifie si l'indicateur de focus est visible sur un élément.
 * Heuristique : outline non nul, ou box-shadow de focus, ou border change.
 */
export function hasFocusIndicator(el: Element): boolean {
  const styles = window.getComputedStyle(el)
  const outlineWidth = parseFloat(styles.outlineWidth)
  const outlineStyle = styles.outlineStyle

  if (outlineWidth > 0 && outlineStyle !== 'none') return true

  // Vérifier box-shadow (souvent utilisé comme alternative à outline)
  const boxShadow = styles.boxShadow
  if (boxShadow && boxShadow !== 'none') return true

  if (hasWholeControlFocusIndicator(el, styles)) return true

  return false
}

/**
 * Détecte les éléments avec débordement de contenu (overflow tronqué).
 */
export function findOverflowingElements(root: Element = document.body): Element[] {
  const results: Element[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT)

  let node: Node | null = walker.currentNode
  while (node) {
    const el = node as Element
    const styles = window.getComputedStyle(el)
    const overflow = styles.overflow + styles.overflowX + styles.overflowY

    if (overflow.includes('hidden') || overflow.includes('clip')) {
      if (el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight) {
        results.push(el)
      }
    }
    node = walker.nextNode()
  }

  return results
}
