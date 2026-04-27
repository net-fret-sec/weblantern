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

/**
 * Génère un sélecteur CSS simple mais unique pour un élément.
 */
export function getCssSelector(el: Element): string {
  if (el.id) return `#${CSS.escape(el.id)}`

  const parts: string[] = []
  let current: Element | null = el

  while (current && current !== document.documentElement) {
    let part = current.tagName.toLowerCase()
    if (current.id) {
      parts.unshift(`#${CSS.escape(current.id)}`)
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
