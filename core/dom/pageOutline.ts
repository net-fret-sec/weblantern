import type { PageOutlineItem, PageOutlineSnapshot } from '../../shared/types'
import { getCssSelector } from './utils'

let itemSequence = 0

function nextId(prefix: string): string {
  itemSequence += 1
  return `${prefix}-${itemSequence}`
}

function normalizeText(value: string | null | undefined, fallback: string): string {
  const normalized = value?.replace(/\s+/g, ' ').trim()
  return normalized || fallback
}

function textFromIds(ids: string | null): string {
  if (!ids) return ''
  return ids
    .split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function elementLabel(el: Element, fallback: string): string {
  return normalizeText(
    textFromIds(el.getAttribute('aria-labelledby')) ||
      el.getAttribute('aria-label') ||
      el.getAttribute('title') ||
      el.textContent?.slice(0, 120),
    fallback,
  )
}

function nameSource(el: Element): PageOutlineItem['nameSource'] {
  if (el.getAttribute('aria-labelledby')) return 'aria-labelledby'
  if (el.getAttribute('aria-label')) return 'aria-label'
  if (el.getAttribute('title')) return 'title'
  if (el.textContent?.trim()) return 'content'
  return 'none'
}

function isInSectioningContent(el: Element): boolean {
  return Boolean(el.parentElement?.closest('article, aside, main, nav, section'))
}

function nativeLandmarkRole(el: Element): string | undefined {
  const tagName = el.tagName.toLowerCase()
  if (tagName === 'main') return 'main'
  if (tagName === 'nav') return 'navigation'
  if (tagName === 'aside') return 'complementary'
  if (tagName === 'header') return isInSectioningContent(el) ? 'header' : 'banner'
  if (tagName === 'footer') return isInSectioningContent(el) ? 'footer' : 'contentinfo'
  return undefined
}

function semanticSource(el: Element): PageOutlineItem['semanticSource'] {
  return el.getAttribute('role') ? 'role' : 'native'
}

function landmarkMeta(el: Element): Partial<PageOutlineItem> {
  return {
    semanticRole: el.getAttribute('role') ?? nativeLandmarkRole(el),
    semanticSource: semanticSource(el),
  }
}

function regionMeta(el: Element): Partial<PageOutlineItem> {
  return {
    semanticRole: el.getAttribute('role') ?? el.tagName.toLowerCase(),
    semanticSource: semanticSource(el),
  }
}

function itemFromElement(
  el: Element,
  kind: PageOutlineItem['kind'],
  fallback: string,
  extra: Partial<PageOutlineItem> = {},
): PageOutlineItem {
  return {
    id: nextId(kind),
    kind,
    label: elementLabel(el, fallback),
    selector: getCssSelector(el),
    tagName: el.tagName.toLowerCase(),
    nameSource: nameSource(el),
    role: el.getAttribute('role') ?? undefined,
    ...extra,
  }
}

export function collectHeadingTree(root: ParentNode = document): PageOutlineItem[] {
  const headings = Array.from(root.querySelectorAll('h1,h2,h3,h4,h5,h6'))
  const tree: PageOutlineItem[] = []
  const stack: PageOutlineItem[] = []
  let previousLevel = 0

  for (const heading of headings) {
    const level = Number(heading.tagName.slice(1))
    const headingLevelIssue =
      level > previousLevel + 1
        ? {
            type: 'skipped-level' as const,
            fromLevel: previousLevel,
            toLevel: level,
            expectedLevel: previousLevel + 1,
          }
        : undefined
    const item = itemFromElement(heading, 'heading', `${heading.tagName} sans texte`, {
      level,
      headingLevelIssue,
      children: [],
    })

    while (stack.length > 0 && (stack[stack.length - 1].level ?? 0) >= level) {
      stack.pop()
    }

    const parent = stack[stack.length - 1]
    if (parent) {
      parent.children?.push(item)
    } else {
      tree.push(item)
    }

    stack.push(item)
    previousLevel = level
  }

  return tree
}

export function collectPageOutline(): PageOutlineSnapshot {
  itemSequence = 0

  const landmarkSelector = [
    'main',
    'nav',
    'header',
    'footer',
    'aside',
    '[role="banner"]',
    '[role="navigation"]',
    '[role="main"]',
    '[role="contentinfo"]',
    '[role="complementary"]',
    '[role="search"]',
  ].join(',')

  const regionSelector = [
    '[role="region"]',
    'section[aria-label]',
    'section[aria-labelledby]',
    'article[aria-label]',
    'article[aria-labelledby]',
  ].join(',')

  const hiddenCandidates = Array.from(
    document.querySelectorAll<HTMLElement>('[hidden], [aria-hidden="true"], [inert]'),
  )
    .slice(0, 40)
    .map((el) => {
      const hiddenReason = el.hasAttribute('hidden')
        ? 'hidden'
        : el.getAttribute('aria-hidden') === 'true'
          ? 'aria-hidden'
          : 'inert'
      return itemFromElement(el, 'hidden', `${el.tagName.toLowerCase()} masque`, {
        hiddenReason,
      })
    })

  return {
    url: window.location.href,
    title: document.title,
    capturedAt: new Date().toISOString(),
    headings: collectHeadingTree(document),
    landmarks: Array.from(document.querySelectorAll(landmarkSelector)).map((el) =>
      itemFromElement(el, 'landmark', el.tagName.toLowerCase(), landmarkMeta(el)),
    ),
    forms: Array.from(document.querySelectorAll('form, [role="form"]')).map((el) =>
      itemFromElement(el, 'form', el.tagName.toLowerCase()),
    ),
    regions: Array.from(document.querySelectorAll(regionSelector)).map((el) =>
      itemFromElement(el, 'region', el.tagName.toLowerCase(), regionMeta(el)),
    ),
    dialogs: Array.from(document.querySelectorAll('dialog, [role="dialog"], [role="alertdialog"]')).map((el) =>
      itemFromElement(el, 'dialog', el.tagName.toLowerCase()),
    ),
    iframes: Array.from(document.querySelectorAll('iframe')).map((el) =>
      itemFromElement(el, 'iframe', el.getAttribute('src') || 'iframe'),
    ),
    hiddenZones: hiddenCandidates,
  }
}
