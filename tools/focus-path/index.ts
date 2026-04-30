import type { AuditTool } from '../../shared/types'
import { setActive } from '../registry'
import { sendToUI } from '../../shared/messages'
import {
  startTracking,
  stopTracking,
  clearHistory,
  onFocusRecord,
  detectKeyboardTrap,
} from '../../core/focus/tracker'

// ─── Overlay DOM ─────────────────────────────────────────────────────────────

const OVERLAY_ID = 'a11y-focus-path-overlay'
const MARKER_CLASS = 'a11y-focus-marker'
let unsubscribeFocusRecord: (() => void) | null = null
let isFocusPathActive = false
let refreshMarkersRafId: number | null = null
let viewportListenersAttached = false
let layoutObserver: MutationObserver | null = null

interface MarkerEntry {
  sequence: number
  selector: string
  marker: HTMLDivElement
  target: HTMLElement | null
}

const markerEntries: MarkerEntry[] = []

const INTERACTIVE_SELECTOR = [
  'a[href]:not([tabindex="-1"])',
  'button:not([disabled]):not([tabindex="-1"])',
  'input:not([disabled]):not([type="hidden"]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '[contenteditable="true"]:not([tabindex="-1"])',
  '[role="button"]:not([aria-disabled="true"]):not([tabindex="-1"])',
  '[role="link"]:not([aria-disabled="true"]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])',
].join(',')

function getOrCreateOverlay(): HTMLElement {
  let overlay = document.getElementById(OVERLAY_ID)
  if (!overlay) {
    overlay = document.createElement('div')
    overlay.id = OVERLAY_ID
    overlay.setAttribute('aria-hidden', 'true')
    overlay.setAttribute('role', 'presentation')
    const style = document.createElement('style')
    style.textContent = `
      #${OVERLAY_ID} {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 2147483647;
        overflow: hidden;
      }
      .${MARKER_CLASS} {
        position: absolute;
        display: flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        border-radius: 50%;
        background: #005fcc;
        color: #fff;
        font: bold 11px/1 system-ui, sans-serif;
        border: 2px solid #fff;
        box-shadow: 0 1px 4px rgba(0,0,0,.5);
        transition: opacity .3s;
      }
      .${MARKER_CLASS}[data-warn] {
        background: #d4380d;
      }
    `
    document.head.appendChild(style)
    document.body.appendChild(overlay)
  }
  return overlay
}

function resolveMarkerTarget(selector: string): HTMLElement | null {
  try {
    const found = document.querySelector(selector)
    return found instanceof HTMLElement ? found : null
  } catch {
    return null
  }
}

function positionMarker(marker: HTMLDivElement, target: HTMLElement | null): void {
  if (!target || !document.contains(target)) {
    marker.style.display = 'none'
    return
  }

  const rect = target.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) {
    marker.style.display = 'none'
    return
  }

  marker.style.display = 'flex'
  marker.style.top = `${rect.top - 11}px`
  marker.style.left = `${rect.left + rect.width - 11}px`
}

function refreshMarkerPositions(): void {
  for (const entry of markerEntries) {
    if (!entry.target || !document.contains(entry.target)) {
      entry.target = resolveMarkerTarget(entry.selector)
    }

    positionMarker(entry.marker, entry.target)
  }
}

function scheduleMarkerRefresh(): void {
  if (!isFocusPathActive) return
  if (refreshMarkersRafId !== null) return

  refreshMarkersRafId = window.requestAnimationFrame(() => {
    refreshMarkersRafId = null
    refreshMarkerPositions()
  })
}

function onViewportChanged(): void {
  scheduleMarkerRefresh()
}

function attachViewportListeners(): void {
  if (viewportListenersAttached) return
  viewportListenersAttached = true

  window.addEventListener('scroll', onViewportChanged, true)
  window.addEventListener('resize', onViewportChanged)

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', onViewportChanged)
    window.visualViewport.addEventListener('scroll', onViewportChanged)
  }

  layoutObserver = new MutationObserver(() => {
    scheduleMarkerRefresh()
  })

  if (document.body) {
    layoutObserver.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden', 'aria-hidden'],
    })
  }
}

function detachViewportListeners(): void {
  if (!viewportListenersAttached) return
  viewportListenersAttached = false

  window.removeEventListener('scroll', onViewportChanged, true)
  window.removeEventListener('resize', onViewportChanged)

  if (window.visualViewport) {
    window.visualViewport.removeEventListener('resize', onViewportChanged)
    window.visualViewport.removeEventListener('scroll', onViewportChanged)
  }

  layoutObserver?.disconnect()
  layoutObserver = null
}

function addMarker(sequence: number, selector: string, warn = false): void {
  const overlay = getOrCreateOverlay()
  const marker = document.createElement('div')
  marker.className = MARKER_CLASS
  marker.textContent = String(sequence)
  if (warn) marker.setAttribute('data-warn', '')

  const activeTarget = document.activeElement
  const fallbackTarget = resolveMarkerTarget(selector)
  const target = activeTarget instanceof HTMLElement ? activeTarget : fallbackTarget

  const entry: MarkerEntry = {
    sequence,
    selector,
    marker,
    target,
  }

  markerEntries.push(entry)
  positionMarker(marker, target)
  overlay.appendChild(marker)
}

function clearOverlay(): void {
  markerEntries.length = 0
  if (refreshMarkersRafId !== null) {
    window.cancelAnimationFrame(refreshMarkersRafId)
    refreshMarkersRafId = null
  }
  document.getElementById(OVERLAY_ID)?.remove()
}

function isEligibleInteractive(el: HTMLElement): boolean {
  if (el.closest('[aria-hidden="true"], [inert]')) return false

  const style = window.getComputedStyle(el)
  if (style.visibility === 'hidden' || style.display === 'none') return false

  const rect = el.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

function getMainContentRoot(): ParentNode {
  return (
    document.querySelector<HTMLElement>('main, [role="main"], article') ??
    document.body
  )
}

function getInteractiveCandidates(): HTMLElement[] {
  const root = getMainContentRoot()
  return Array.from(root.querySelectorAll<HTMLElement>(INTERACTIVE_SELECTOR))
    .filter((el) => isEligibleInteractive(el))
}

function focusFirstInteractiveInContent(): boolean {
  const candidates = getInteractiveCandidates()

  const first = candidates.find((el) => isEligibleInteractive(el))
  if (!first) return false

  first.focus()
  if (typeof first.scrollIntoView === 'function') {
    first.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  return document.activeElement === first
}

function scheduleFocusHandoff(attempt = 0): void {
  // Tente de sortir le focus de l'UI extension puis de le poser dans la page.
  window.focus()
  const focused = focusFirstInteractiveInContent()
  if (focused || attempt >= 5) return
  window.setTimeout(() => scheduleFocusHandoff(attempt + 1), 80)
}

export function requestFocusPathHandoff(): void {
  scheduleFocusHandoff(0)
}

function removeEscapeListener(): void {
  document.removeEventListener('keydown', onEscapeKeyDown, true)
}

async function deactivateFocusPath(notifyUI = false): Promise<void> {
  if (!isFocusPathActive) return

  isFocusPathActive = false
  unsubscribeFocusRecord?.()
  unsubscribeFocusRecord = null
  setActive('focus-path', false)
  stopTracking()
  detachViewportListeners()
  clearOverlay()
  removeEscapeListener()

  if (notifyUI) {
    await sendToUI({ type: 'FOCUS_TRACKING_STOPPED' }).catch(() => {
      // L'UI n'est peut-être pas ouverte.
    })
  }
}

function onEscapeKeyDown(event: KeyboardEvent): void {
  if (!isFocusPathActive) return
  if (event.key !== 'Escape') return

  event.preventDefault()
  event.stopPropagation()
  void deactivateFocusPath(true)
}

// ─── Outil ───────────────────────────────────────────────────────────────────

export const focusPathTool: AuditTool = {
  id: 'focus-path',
  label: 'Parcours du focus',
  description:
    "Enregistre et visualise le chemin de l'indicateur de focus lors de la navigation au clavier. Détecte les focus invisibles, hors-viewport et les pièges clavier.",

  async activate(): Promise<void> {
    unsubscribeFocusRecord?.()
    unsubscribeFocusRecord = null
    isFocusPathActive = true
    setActive('focus-path', true)
    clearHistory()
    clearOverlay()
    getOrCreateOverlay()
    attachViewportListeners()

    unsubscribeFocusRecord = onFocusRecord((record) => {
      const warn = !record.isVisible || !record.isInViewport || detectKeyboardTrap()
      addMarker(record.sequence, record.element.selector, warn)
      scheduleMarkerRefresh()
    })

    startTracking()
    document.addEventListener('keydown', onEscapeKeyDown, true)
    requestFocusPathHandoff()
  },

  async deactivate(): Promise<void> {
    await deactivateFocusPath(false)
  },
}
