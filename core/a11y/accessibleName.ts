import type {
  AccessibleNameInspection,
  AccessibleNameSource,
  SerializedElement,
} from '../../shared/types'
import { serializeElement } from '../dom/utils'

function textFromIds(ids: string): string {
  return ids
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function visibleText(el: Element): string {
  const text = el.textContent?.replace(/\s+/g, ' ').trim() ?? ''
  return text.slice(0, 180)
}

function labelTextForControl(el: Element): string {
  if (!(el instanceof HTMLElement)) return ''

  if ('labels' in el) {
    const labels = (el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).labels
    const text = Array.from(labels ?? [])
      .map((label) => label.textContent?.trim() ?? '')
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()

    if (text) return text
  }

  if (!el.id) return ''

  const escapedId = typeof CSS !== 'undefined' && CSS.escape
    ? CSS.escape(el.id)
    : el.id.replace(/"/g, '\\"')
  const label = document.querySelector(`label[for="${escapedId}"]`)
  return label?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

function pushSource(
  sources: AccessibleNameSource[],
  source: string,
  value: string | null | undefined,
): void {
  const normalized = value?.replace(/\s+/g, ' ').trim()
  if (!normalized) return
  sources.push({ source, value: normalized })
}

export function inferAccessibleRole(el: Element): string {
  const explicitRole = el.getAttribute('role')?.trim()
  if (explicitRole) return explicitRole

  const tagName = el.tagName.toLowerCase()
  if (tagName === 'a' && el.hasAttribute('href')) return 'link'
  if (tagName === 'button') return 'button'
  if (tagName === 'select') return 'combobox'
  if (tagName === 'textarea') return 'textbox'
  if (tagName === 'img') return 'img'
  if (tagName === 'iframe') return 'iframe'
  if (tagName === 'dialog') return 'dialog'
  if (/^h[1-6]$/.test(tagName)) return 'heading'

  if (tagName === 'input') {
    const type = (el.getAttribute('type') || 'text').toLowerCase()
    if (type === 'button' || type === 'submit' || type === 'reset') return 'button'
    if (type === 'checkbox') return 'checkbox'
    if (type === 'radio') return 'radio'
    if (type === 'range') return 'slider'
    if (type === 'search') return 'searchbox'
    return 'textbox'
  }

  return tagName
}

export function getAccessibleNameSources(el: Element): AccessibleNameSource[] {
  const sources: AccessibleNameSource[] = []

  pushSource(sources, 'aria-labelledby', textFromIds(el.getAttribute('aria-labelledby') ?? ''))
  pushSource(sources, 'aria-label', el.getAttribute('aria-label'))
  pushSource(sources, 'label', labelTextForControl(el))

  if (el instanceof HTMLImageElement) {
    pushSource(sources, 'alt', el.getAttribute('alt'))
  }

  if (el instanceof HTMLInputElement) {
    const type = (el.getAttribute('type') || 'text').toLowerCase()
    if (type === 'button' || type === 'submit' || type === 'reset') {
      pushSource(sources, 'value', el.value)
    }
  }

  pushSource(sources, 'text', visibleText(el))
  pushSource(sources, 'title', el.getAttribute('title'))

  return sources
}

export function getAccessibleDescriptionSources(el: Element): AccessibleNameSource[] {
  const sources: AccessibleNameSource[] = []
  pushSource(sources, 'aria-describedby', textFromIds(el.getAttribute('aria-describedby') ?? ''))
  pushSource(sources, 'aria-description', el.getAttribute('aria-description'))

  const title = el.getAttribute('title')
  const nameUsesTitle = getAccessibleNameSources(el)[0]?.source === 'title'
  if (!nameUsesTitle) {
    pushSource(sources, 'title', title)
  }

  return sources
}

export function inspectAccessibleName(el: Element): AccessibleNameInspection {
  const nameSources = getAccessibleNameSources(el)
  const descriptionSources = getAccessibleDescriptionSources(el)
  const firstName = nameSources[0]?.value ?? ''
  const firstDescription = descriptionSources[0]?.value ?? ''

  return {
    element: serializeElement(el) as SerializedElement,
    role: inferAccessibleRole(el),
    name: firstName,
    description: firstDescription,
    nameSources,
    descriptionSources,
  }
}
