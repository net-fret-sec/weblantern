import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { focusPathTool } from './index'
import { sendEventToUI } from '../../shared/messages'

vi.mock('../../shared/messages', () => ({
  sendEventToUI: vi.fn().mockResolvedValue(undefined),
}))

const sendEventToUIMock = vi.mocked(sendEventToUI)

const OVERLAY_SELECTOR = '#a11y-focus-path-overlay'
const MARKER_SELECTOR = `${OVERLAY_SELECTOR} .a11y-focus-marker`

let originalRAF: typeof requestAnimationFrame
let originalCancelRAF: typeof cancelAnimationFrame

function defineRect(element: Element, rect: Partial<DOMRect>): void {
  const top = rect.top ?? 0
  const left = rect.left ?? 0
  const width = rect.width ?? 100
  const height = rect.height ?? 30
  const plain = {
    top,
    left,
    width,
    height,
    right: rect.right ?? left + width,
    bottom: rect.bottom ?? top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  } as DOMRect

  element.getBoundingClientRect = vi.fn(() => plain)
}

function tabTo(element: HTMLElement): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
  element.focus()
}

async function refreshOverlay(): Promise<void> {
  window.dispatchEvent(new Event('resize'))
  await Promise.resolve()
}

function visibleMarkers(): HTMLDivElement[] {
  return Array.from(document.querySelectorAll<HTMLDivElement>(MARKER_SELECTOR))
    .filter((marker) => marker.style.display !== 'none')
    .sort((a, b) => {
      return Number(a.dataset.visualIndex ?? 0) - Number(b.dataset.visualIndex ?? 0)
    })
}

function visibleMarkerLabels(): string[] {
  return visibleMarkers().map((marker) => {
    return marker.querySelector('.a11y-focus-marker-seq')?.textContent ?? ''
  })
}

function arrowCount(): number {
  return document.querySelectorAll(`${OVERLAY_SELECTOR} svg line`).length
}

describe('focusPathTool overlay grouping', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
    document.body.innerHTML = ''
    sendEventToUIMock.mockClear()

    originalRAF = window.requestAnimationFrame
    originalCancelRAF = window.cancelAnimationFrame
    window.requestAnimationFrame = ((callback: FrameRequestCallback) => {
      queueMicrotask(() => callback(performance.now()))
      return 1
    }) as typeof requestAnimationFrame
    window.cancelAnimationFrame = (() => undefined) as typeof cancelAnimationFrame
  })

  afterEach(async () => {
    await focusPathTool.cleanup()
    window.requestAnimationFrame = originalRAF
    window.cancelAnimationFrame = originalCancelRAF
    document.head.innerHTML = ''
    document.body.innerHTML = ''
    sendEventToUIMock.mockClear()
  })

  it('regroupe dynamiquement les pastilles d un menu masque sans grouper le journal brut', async () => {
    const trigger = document.createElement('button')
    trigger.id = 'services'
    trigger.setAttribute('aria-controls', 'services-menu')
    trigger.textContent = 'Services'

    const menu = document.createElement('nav')
    menu.id = 'services-menu'

    const links = ['web', 'commerce', 'accessibility'].map((id, index) => {
      const link = document.createElement('a')
      link.id = id
      link.href = `#${id}`
      link.textContent = id
      defineRect(link, { top: 80 + index * 40, left: 210, width: 180, height: 30 })
      return link
    })

    const after = document.createElement('a')
    after.id = 'after-menu'
    after.href = '#after'
    after.textContent = 'After menu'

    menu.append(...links)
    document.body.append(trigger, menu, after)

    defineRect(trigger, { top: 20, left: 180, width: 120, height: 40 })
    defineRect(menu, { top: 70, left: 190, width: 220, height: 160 })
    defineRect(after, { top: 280, left: 180, width: 160, height: 30 })

    await focusPathTool.enable()
    for (const link of links) {
      tabTo(link)
    }
    tabTo(after)
    await refreshOverlay()

    expect(visibleMarkerLabels()).toEqual(['1', '2', '3', '4', '5'])
    expect(document.querySelector(`${MARKER_SELECTOR}[data-group]`)).toBeNull()
    expect(arrowCount()).toBe(4)

    menu.style.display = 'none'
    await refreshOverlay()

    expect(visibleMarkerLabels()).toEqual(['1', '2-4', '5'])
    expect(document.querySelector(`${MARKER_SELECTOR}[data-group][data-range="2-4"]`)).not.toBeNull()
    expect(arrowCount()).toBe(2)

    menu.style.display = ''
    await refreshOverlay()

    expect(visibleMarkerLabels()).toEqual(['1', '2', '3', '4', '5'])
    expect(document.querySelector(`${MARKER_SELECTOR}[data-group]`)).toBeNull()
    expect(arrowCount()).toBe(4)

    const rawFocusEvents = sendEventToUIMock.mock.calls
      .map(([event]) => event)
      .filter((event) => event.type === 'FOCUS_EVENT_RECORDED')
    expect(rawFocusEvents).toHaveLength(5)
    expect(rawFocusEvents.map((event) => event.sequence)).toEqual([1, 2, 3, 4, 5])
  })

  it('regroupe les elements hors viewport en bas selon la position horizontale du prochain element', async () => {
    const first = document.createElement('button')
    first.id = 'first'
    first.textContent = 'First'

    const offscreenLinks = ['offscreen-a', 'offscreen-b'].map((id, index) => {
      const link = document.createElement('a')
      link.id = id
      link.href = `#${id}`
      link.textContent = id
      defineRect(link, { top: 900 + index * 40, left: 240, width: 180, height: 30 })
      return link
    })

    const next = document.createElement('a')
    next.id = 'next'
    next.href = '#next'
    next.textContent = 'Next'

    document.body.append(first, ...offscreenLinks, next)

    defineRect(first, { top: 20, left: 120, width: 120, height: 36 })
    defineRect(next, { top: 220, left: 420, width: 160, height: 30 })

    await focusPathTool.enable()
    for (const link of offscreenLinks) {
      tabTo(link)
    }
    tabTo(next)
    await refreshOverlay()

    expect(visibleMarkerLabels()).toEqual(['1', '2-3', '4'])

    const group = document.querySelector<HTMLDivElement>(
      `${MARKER_SELECTOR}[data-group][data-group-kind="offscreen"][data-range="2-3"]`,
    )
    expect(group).not.toBeNull()
    expect(group?.querySelector('[data-icon="viewport"]')).not.toBeNull()
    expect(group?.querySelector('[data-icon="invisible"]')).toBeNull()
    expect(Number.parseFloat(group?.style.top ?? '0')).toBeGreaterThan(window.innerHeight - 40)
    expect(Number.parseFloat(group?.style.left ?? '0')).toBeGreaterThan(500)
    expect(arrowCount()).toBe(2)
  })
})
