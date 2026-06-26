import type { FocusVisibilityAnalysis, ToolModule } from '../../shared/types'
import { setActive } from '../registry'
import { sendEventToUI } from '../../shared/messages'
import {
  hydrateRuntimeLocaleFromStorage,
  setRuntimeLocale,
  tRuntime,
  type AppLocale,
} from '../../shared/i18n/runtime'
import {
  startTracking,
  stopTracking,
  clearHistory,
  onFocusRecord,
  detectKeyboardTrap,
} from '../../core/focus/tracker'
import type { FocusInputSource } from '../../core/focus/tracker'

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
  lastRect: DOMRectLike | null
  stackOffset: number
  stackDepth: number
  inputSource: FocusVisualSource
  warningState: MarkerWarningState
}

interface MarkerWarningState {
  invisible: boolean
  outOfViewport: boolean
  keyboardTrap: boolean
}

interface ArrowEntry {
  fromMarker: HTMLDivElement
  toMarker: HTMLDivElement
  line: SVGLineElement
  inputSource: FocusVisualSource
}

type FocusVisualSource = 'tab' | 'pointer' | 'other'

interface DOMRectLike {
  top: number
  left: number
  width: number
  height: number
  bottom: number
  right: number
}

interface VisualNode {
  marker: HTMLDivElement
  inputSource: FocusVisualSource
}

type MarkerGroupKind = 'hidden' | 'offscreen'

interface MarkerRenderState {
  kind: 'visible' | MarkerGroupKind
  rect: DOMRectLike | null
}

const markerEntries: MarkerEntry[] = []
const arrowEntries: ArrowEntry[] = []
const groupMarkers = new Map<string, HTMLDivElement>()
let svgOverlay: SVGSVGElement | null = null
let arrowMarkerPath: SVGPathElement | null = null
let currentColor = '#005fcc'
let showKeyboardTabInFocusMarkers = false

const SVG_NS = 'http://www.w3.org/2000/svg'
const ARROW_MARKER_ID = 'a11y-fp-arrow'
const CSS_VAR_COLOR = '--a11y-fp-color'
const STACK_STEP_PX = 3
const STACK_MAX_OFFSET_PX = 12
const STACK_OPACITY_STEP = 0.08
const STACK_MIN_OPACITY = 0.72
const STACK_SCALE_STEP = 0.03
const STACK_MIN_SCALE = 0.9

function focusVisibilityNeedsAttention(visibility: FocusVisibilityAnalysis): boolean {
  return (
    visibility.status === 'low-contrast' ||
    visibility.status === 'not-detected' ||
    visibility.status === 'unknown'
  )
}
const MARKER_VIEWPORT_MARGIN_PX = 6
const GROUP_MARKER_OFFSET_PX = 10
const OFFSCREEN_GROUP_BOTTOM_OFFSET_PX = 10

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
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 22px;
        padding: 0 8px;
        gap: 4px;
        border-radius: 999px;
        background: var(${CSS_VAR_COLOR}, #005fcc);
        color: #fff;
        font: bold 11px/1 system-ui, sans-serif;
        border: 2px solid #fff;
        box-shadow: 0 1px 4px rgba(0,0,0,.5);
        transition: opacity .3s;
        white-space: nowrap;
      }
      .${MARKER_CLASS}[data-warn] {
        background: #d4380d;
      }
      .${MARKER_CLASS}[data-source="pointer"] {
        background: #334155;
      }
      .${MARKER_CLASS}[data-source="other"] {
        background: #4b5563;
      }
      .${MARKER_CLASS}[data-source="pointer"][data-warn],
      .${MARKER_CLASS}[data-source="other"][data-warn] {
        background: #d4380d;
      }
      .${MARKER_CLASS}[data-group] {
        background: #d4380d;
        outline: 2px solid rgba(255,255,255,.7);
        outline-offset: 1px;
      }
      .${MARKER_CLASS}-seq {
        letter-spacing: .1px;
      }
      .${MARKER_CLASS}-icons {
        display: inline-flex;
        align-items: center;
        gap: 3px;
      }
      .${MARKER_CLASS}-icon {
        width: 11px;
        height: 11px;
        display: inline-block;
      }
    `
    document.head.appendChild(style)
    document.body.appendChild(overlay)
    overlay.style.setProperty(CSS_VAR_COLOR, currentColor)
  }
  return overlay
}

function getOrCreateSvgOverlay(overlay: HTMLElement): SVGSVGElement {
  if (svgOverlay && overlay.contains(svgOverlay)) return svgOverlay

  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:visible'

  const defs = document.createElementNS(SVG_NS, 'defs')

  const arrowMarker = document.createElementNS(SVG_NS, 'marker')
  arrowMarker.setAttribute('id', ARROW_MARKER_ID)
  arrowMarker.setAttribute('markerWidth', '7')
  arrowMarker.setAttribute('markerHeight', '7')
  arrowMarker.setAttribute('refX', '5')
  arrowMarker.setAttribute('refY', '3.5')
  arrowMarker.setAttribute('orient', 'auto')
  const arrowPath = document.createElementNS(SVG_NS, 'path')
  arrowPath.setAttribute('d', 'M0,0.5 L0,6.5 L7,3.5 z')
  arrowPath.setAttribute('fill', currentColor)
  arrowMarkerPath = arrowPath
  arrowMarker.appendChild(arrowPath)
  defs.appendChild(arrowMarker)
  svg.appendChild(defs)

  overlay.insertBefore(svg, overlay.firstChild)
  svgOverlay = svg
  return svg
}

/** Retourne le centre viewport d'une pastille à partir de sa position CSS. */
function markerCenter(marker: HTMLDivElement): { x: number; y: number } {
  return {
    x: parseFloat(marker.style.left) + marker.offsetWidth / 2,
    y: parseFloat(marker.style.top) + marker.offsetHeight / 2,
  }
}

/** Raccourcit un segment de (x1,y1) vers (x2,y2) de `d` pixels à chaque extrémité. */
function shortenSegment(
  x1: number, y1: number, x2: number, y2: number, d: number
): [number, number, number, number] {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.sqrt(dx * dx + dy * dy)
  if (len < d * 2 + 1) return [x1, y1, x2, y2] // trop court, on laisse
  const ux = dx / len
  const uy = dy / len
  return [x1 + ux * d, y1 + uy * d, x2 - ux * d, y2 - uy * d]
}

function updateArrow(entry: ArrowEntry): void {
  if (
    entry.fromMarker.style.display === 'none' ||
    entry.toMarker.style.display === 'none'
  ) {
    entry.line.setAttribute('visibility', 'hidden')
    return
  }

  const fc = markerCenter(entry.fromMarker)
  const tc = markerCenter(entry.toMarker)
  const [x1, y1, x2, y2] = shortenSegment(fc.x, fc.y, tc.x, tc.y, 13)

  entry.line.setAttribute('x1', String(x1))
  entry.line.setAttribute('y1', String(y1))
  entry.line.setAttribute('x2', String(x2))
  entry.line.setAttribute('y2', String(y2))
  entry.line.setAttribute('visibility', 'visible')
}

function normalizeVisualSource(inputSource: FocusInputSource): FocusVisualSource {
  if (inputSource === 'tab') return 'tab'
  if (inputSource === 'pointer') return 'pointer'
  if (inputSource === 'programmatic') return 'other'
  return 'tab'
}

function applyArrowStyle(line: SVGLineElement, source: FocusVisualSource): void {
  if (source === 'pointer') {
    line.setAttribute('stroke', '#475569')
    line.setAttribute('stroke-width', '2.2')
    line.setAttribute('stroke-dasharray', '5 3')
    return
  }

  if (source === 'other') {
    line.setAttribute('stroke', '#6b7280')
    line.setAttribute('stroke-width', '2')
    line.setAttribute('stroke-dasharray', '2 3')
    return
  }

  line.setAttribute('stroke', currentColor)
  line.setAttribute('stroke-width', '2')
  line.removeAttribute('stroke-dasharray')
}

function clearArrows(): void {
  for (const entry of arrowEntries) {
    entry.line.remove()
  }
  arrowEntries.length = 0
}

function addArrow(fromNode: VisualNode, toNode: VisualNode): void {
  const overlay = getOrCreateOverlay()
  const svg = getOrCreateSvgOverlay(overlay)

  const line = document.createElementNS(SVG_NS, 'line')
  applyArrowStyle(line, toNode.inputSource)
  line.setAttribute('marker-end', `url(#${ARROW_MARKER_ID})`)
  svg.appendChild(line)

  const entry: ArrowEntry = {
    fromMarker: fromNode.marker,
    toMarker: toNode.marker,
    line,
    inputSource: toNode.inputSource,
  }
  arrowEntries.push(entry)
  updateArrow(entry)
}

function resolveMarkerTarget(selector: string): HTMLElement | null {
  try {
    const found = document.querySelector(selector)
    return found instanceof HTMLElement ? found : null
  } catch {
    return null
  }
}

function rectToPlain(rect: DOMRect): DOMRectLike {
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
    bottom: rect.bottom,
    right: rect.right,
  }
}

function isClippingOverflow(value: string): boolean {
  return value === 'hidden' || value === 'clip' || value === 'auto' || value === 'scroll'
}

function rectsIntersect(a: DOMRectLike, b: DOMRectLike): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

function isRectInViewport(rect: DOMRectLike): boolean {
  return (
    rect.top < window.innerHeight &&
    rect.bottom > 0 &&
    rect.left < window.innerWidth &&
    rect.right > 0
  )
}

function isTargetRepresentable(target: HTMLElement | null): target is HTMLElement {
  if (!target || !document.contains(target)) {
    return false
  }

  const rect = target.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) {
    return false
  }

  let current: HTMLElement | null = target
  while (current && current !== document.documentElement) {
    if (current.hidden || current.inert || current.getAttribute('aria-hidden') === 'true') {
      return false
    }

    const style = window.getComputedStyle(current)
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false
    }

    const clipsX = isClippingOverflow(style.overflowX)
    const clipsY = isClippingOverflow(style.overflowY)
    if (clipsX || clipsY) {
      const ancestorRect = current.getBoundingClientRect()
      if (ancestorRect.width <= 0 || ancestorRect.height <= 0) {
        return false
      }

      if (!rectsIntersect(rectToPlain(rect), rectToPlain(ancestorRect))) {
        return false
      }
    }

    current = current.parentElement
  }

  return true
}

function getMarkerRenderState(entry: MarkerEntry): MarkerRenderState {
  if (!entry.target || !document.contains(entry.target)) {
    entry.target = resolveMarkerTarget(entry.selector)
  }

  if (!isTargetRepresentable(entry.target)) {
    return { kind: 'hidden', rect: null }
  }

  const rect = rectToPlain(entry.target.getBoundingClientRect())
  entry.lastRect = rect
  return {
    kind: isRectInViewport(rect) ? 'visible' : 'offscreen',
    rect,
  }
}

function positionMarkerFromRect(
  marker: HTMLDivElement,
  rect: DOMRectLike | null,
  stackOffset = 0,
): boolean {
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    marker.style.display = 'none'
    return false
  }

  marker.style.display = 'flex'
  const markerWidth = marker.offsetWidth || 22
  const markerHeight = marker.offsetHeight || 22
  const minLeft = MARKER_VIEWPORT_MARGIN_PX
  const minTop = MARKER_VIEWPORT_MARGIN_PX
  const maxLeft = Math.max(minLeft, window.innerWidth - markerWidth - MARKER_VIEWPORT_MARGIN_PX)
  const maxTop = Math.max(minTop, window.innerHeight - markerHeight - MARKER_VIEWPORT_MARGIN_PX)
  const desiredTop = rect.top - markerHeight / 2 + stackOffset
  const desiredLeft = rect.left + rect.width - markerWidth / 2 + stackOffset

  marker.style.top = `${Math.min(maxTop, Math.max(minTop, desiredTop))}px`
  marker.style.left = `${Math.min(maxLeft, Math.max(minLeft, desiredLeft))}px`
  return true
}

function positionMarkerAtViewportBottom(
  marker: HTMLDivElement,
  horizontalAnchorRect: DOMRectLike | null,
): boolean {
  if (!horizontalAnchorRect) {
    marker.style.display = 'none'
    return false
  }

  marker.style.display = 'flex'
  const markerWidth = marker.offsetWidth || 22
  const markerHeight = marker.offsetHeight || 22
  const minLeft = MARKER_VIEWPORT_MARGIN_PX
  const maxLeft = Math.max(minLeft, window.innerWidth - markerWidth - MARKER_VIEWPORT_MARGIN_PX)
  const desiredLeft = horizontalAnchorRect.left + horizontalAnchorRect.width - markerWidth / 2
  const top = Math.max(
    MARKER_VIEWPORT_MARGIN_PX,
    window.innerHeight - markerHeight - OFFSCREEN_GROUP_BOTTOM_OFFSET_PX,
  )

  marker.style.top = `${top}px`
  marker.style.left = `${Math.min(maxLeft, Math.max(minLeft, desiredLeft))}px`
  return true
}

function positionMarker(marker: HTMLDivElement, target: HTMLElement | null, stackOffset = 0): DOMRectLike | null {
  if (!isTargetRepresentable(target)) {
    marker.style.display = 'none'
    return null
  }

  const rect = rectToPlain(target.getBoundingClientRect())
  positionMarkerFromRect(marker, rect, stackOffset)
  return rect
}

function markerRect(marker: HTMLDivElement): DOMRectLike | null {
  if (marker.style.display === 'none') return null

  const left = parseFloat(marker.style.left)
  const top = parseFloat(marker.style.top)
  if (!Number.isFinite(left) || !Number.isFinite(top)) return null

  const width = marker.offsetWidth || 22
  const height = marker.offsetHeight || 22
  return {
    top,
    left,
    width,
    height,
    right: left + width,
    bottom: top + height,
  }
}

function groupId(entries: MarkerEntry[], kind: MarkerGroupKind): string {
  const first = entries[0]
  const last = entries[entries.length - 1]
  return `${kind}:${first.sequence}-${last.sequence}`
}

function groupLabel(entries: MarkerEntry[]): string {
  const first = entries[0]
  const last = entries[entries.length - 1]
  return first.sequence === last.sequence ? String(first.sequence) : `${first.sequence}-${last.sequence}`
}

function groupRange(entries: MarkerEntry[]): string {
  const first = entries[0]
  const last = entries[entries.length - 1]
  return `${first.sequence}-${last.sequence}`
}

function groupWarningState(entries: MarkerEntry[], kind: MarkerGroupKind): MarkerWarningState {
  return {
    invisible: kind === 'hidden',
    outOfViewport: kind === 'offscreen' || entries.some((entry) => entry.warningState.outOfViewport),
    keyboardTrap: entries.some((entry) => entry.warningState.keyboardTrap),
  }
}

function getOrCreateGroupMarker(entries: MarkerEntry[], kind: MarkerGroupKind): HTMLDivElement {
  const id = groupId(entries, kind)
  let marker = groupMarkers.get(id)

  if (!marker) {
    const overlay = getOrCreateOverlay()
    marker = document.createElement('div')
    marker.className = MARKER_CLASS
    marker.dataset.group = 'true'
    marker.dataset.groupKind = kind
    marker.dataset.range = groupRange(entries)
    marker.style.transformOrigin = 'center center'
    overlay.appendChild(marker)
    groupMarkers.set(id, marker)
  }

  const warningState = groupWarningState(entries, kind)
  const inputSource = entries[0].inputSource
  marker.dataset.groupKind = kind
  marker.dataset.range = groupRange(entries)
  marker.dataset.source = inputSource
  applyMarkerWarningState(marker, warningState)
  buildMarkerContent(marker, groupLabel(entries), warningState, inputSource)
  return marker
}

function resolveControlledAnchor(entries: MarkerEntry[]): HTMLElement | null {
  for (const entry of entries) {
    let current = entry.target
    while (current && current !== document.body && current !== document.documentElement) {
      if (current.id) {
        const controlledId = current.id
        const anchor = Array.from(document.querySelectorAll<HTMLElement>('[aria-controls]'))
          .find((candidate) => {
            return candidate.getAttribute('aria-controls')?.split(/\s+/).includes(controlledId)
          })
        if (anchor && isTargetRepresentable(anchor)) return anchor
      }
      current = current.parentElement
    }
  }

  return null
}

function resolveGroupAnchor(
  entries: MarkerEntry[],
  previousVisibleNode: VisualNode | null,
): { target: HTMLElement | null; rect: DOMRectLike | null } {
  const controlledAnchor = resolveControlledAnchor(entries)
  if (controlledAnchor) {
    return { target: controlledAnchor, rect: null }
  }

  if (previousVisibleNode) {
    return { target: null, rect: markerRect(previousVisibleNode.marker) }
  }

  return { target: null, rect: entries[0].lastRect }
}

function resolveNextRepresentableRect(startIndex: number): DOMRectLike | null {
  for (let index = startIndex; index < markerEntries.length; index += 1) {
    const entry = markerEntries[index]
    if (!entry.target || !document.contains(entry.target)) {
      entry.target = resolveMarkerTarget(entry.selector)
    }

    if (!isTargetRepresentable(entry.target)) continue

    const rect = rectToPlain(entry.target.getBoundingClientRect())
    entry.lastRect = rect
    return rect
  }

  return null
}

function resolveOffscreenGroupAnchorRect(
  nextIndex: number,
  previousVisibleNode: VisualNode | null,
  entries: MarkerEntry[],
): DOMRectLike | null {
  return (
    resolveNextRepresentableRect(nextIndex) ??
    (previousVisibleNode ? markerRect(previousVisibleNode.marker) : null) ??
    entries[0].lastRect
  )
}

function hideUnusedGroupMarkers(usedGroupIds: Set<string>): void {
  for (const [id, marker] of groupMarkers) {
    if (usedGroupIds.has(id)) continue

    marker.remove()
    groupMarkers.delete(id)
  }
}

function rebuildArrows(visualNodes: VisualNode[]): void {
  clearArrows()

  for (let index = 1; index < visualNodes.length; index += 1) {
    addArrow(visualNodes[index - 1], visualNodes[index])
  }
}

function refreshMarkerPositions(): void {
  const visualNodes: VisualNode[] = []
  const usedGroupIds = new Set<string>()
  let previousVisibleNode: VisualNode | null = null
  let index = 0

  while (index < markerEntries.length) {
    const entry = markerEntries[index]
    const state = getMarkerRenderState(entry)

    if (state.kind === 'visible') {
      positionMarkerFromRect(entry.marker, state.rect, entry.stackOffset)

      const node: VisualNode = {
        marker: entry.marker,
        inputSource: entry.inputSource,
      }
      visualNodes.push(node)
      previousVisibleNode = node
      index += 1
      continue
    }

    const groupKind = state.kind
    const groupedEntries: MarkerEntry[] = []
    while (index < markerEntries.length) {
      const groupedEntry = markerEntries[index]
      const groupedState = getMarkerRenderState(groupedEntry)
      if (groupedState.kind !== groupKind) break

      groupedEntry.marker.style.display = 'none'
      groupedEntries.push(groupedEntry)
      index += 1
    }

    if (groupedEntries.length === 0) continue

    const id = groupId(groupedEntries, groupKind)
    const marker = getOrCreateGroupMarker(groupedEntries, groupKind)
    usedGroupIds.add(id)

    const positioned = groupKind === 'offscreen'
      ? positionMarkerAtViewportBottom(
          marker,
          resolveOffscreenGroupAnchorRect(index, previousVisibleNode, groupedEntries),
        )
      : (() => {
          const anchor = resolveGroupAnchor(groupedEntries, previousVisibleNode)
          return anchor.target
            ? Boolean(positionMarker(marker, anchor.target, GROUP_MARKER_OFFSET_PX))
            : positionMarkerFromRect(marker, anchor.rect, GROUP_MARKER_OFFSET_PX)
        })()

    if (!positioned) continue

    const node: VisualNode = {
      marker,
      inputSource: groupedEntries[0].inputSource,
    }
    visualNodes.push(node)
    previousVisibleNode = node
  }

  hideUnusedGroupMarkers(usedGroupIds)
  visualNodes.forEach((node, visualIndex) => {
    node.marker.dataset.visualIndex = String(visualIndex)
  })
  rebuildArrows(visualNodes)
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

function createWarningIcon(name: string, title: string, pathD: string): HTMLSpanElement {
  const icon = document.createElement('span')
  icon.className = `${MARKER_CLASS}-icon`
  icon.title = title
  icon.setAttribute('aria-label', title)

  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 12 12')
  svg.setAttribute('width', '11')
  svg.setAttribute('height', '11')
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-hidden', 'true')

  const path = document.createElementNS(SVG_NS, 'path')
  path.setAttribute('d', pathD)
  path.setAttribute('fill', 'currentColor')

  svg.appendChild(path)
  icon.appendChild(svg)
  icon.dataset.icon = name
  return icon
}

function buildMarkerContent(
  marker: HTMLDivElement,
  sequence: number | string,
  warningState: MarkerWarningState,
  inputSource: FocusVisualSource,
): void {
  marker.textContent = ''

  const sequenceSpan = document.createElement('span')
  sequenceSpan.className = `${MARKER_CLASS}-seq`
  sequenceSpan.textContent = String(sequence)
  marker.appendChild(sequenceSpan)

  const icons = document.createElement('span')
  icons.className = `${MARKER_CLASS}-icons`

  if (inputSource === 'pointer') {
    // Cursor pointer.
    icons.appendChild(
      createWarningIcon(
        'pointer',
        tRuntime('tools.focusPath.pointerTriggered'),
        'M1,1 L8.2,7 L5.7,7.2 L7.5,11 L5.9,11.7 L4,7.7 L2.4,9.4 Z',
      ),
    )
  } else if (inputSource === 'tab' && showKeyboardTabInFocusMarkers) {
    // Tab arrow (right with bar).
    icons.appendChild(
      createWarningIcon(
        'tab',
        tRuntime('tools.focusPath.tabTriggered'),
        'M1,2 L1,10 L2.4,10 L2.4,7.2 L7.6,7.2 L6.1,8.8 L7.1,9.8 L10.3,6.6 L7.1,3.4 L6.1,4.4 L7.6,6 L2.4,6 L2.4,2 Z M11,2 L11,10 L9.8,10 L9.8,2 Z',
      ),
    )
  }

  if (warningState.invisible) {
    // Eye with slash.
    icons.appendChild(
      createWarningIcon(
        'invisible',
        tRuntime('tools.focusPath.focusInvisible'),
        'M1,6 C2.2,3.7 4,2.5 6,2.5 C8,2.5 9.8,3.7 11,6 C9.8,8.3 8,9.5 6,9.5 C4,9.5 2.2,8.3 1,6 Z M6,4.2 A1.8,1.8 0 1 0 6,7.8 A1.8,1.8 0 1 0 6,4.2 Z M1.2,1.2 L10.8,10.8 L9.9,11.7 L0.3,2.1 Z',
      ),
    )
  }

  if (warningState.outOfViewport) {
    // Four outward arrows.
    icons.appendChild(
      createWarningIcon(
        'viewport',
        tRuntime('tools.focusPath.outOfViewport'),
        'M1,5 L1,1 L5,1 L3.7,2.3 L5,3.6 L3.6,5 L2.3,3.7 Z M11,5 L11,1 L7,1 L8.3,2.3 L7,3.6 L8.4,5 L9.7,3.7 Z M1,7 L1,11 L5,11 L3.7,9.7 L5,8.4 L3.6,7 L2.3,8.3 Z M11,7 L11,11 L7,11 L8.3,9.7 L7,8.4 L8.4,7 L9.7,8.3 Z',
      ),
    )
  }

  if (warningState.keyboardTrap) {
    // Circular loop arrow.
    icons.appendChild(
      createWarningIcon(
        'trap',
        tRuntime('tools.focusPath.keyboardTrapLikely'),
        'M6,1.2 A4.8,4.8 0 1 0 10.6,7.2 L10.6,5.2 L12,6.6 L10.6,8 L10.6,6.6 A3.6,3.6 0 1 1 6,2.4 Z',
      ),
    )
  }

  if (icons.childElementCount > 0) {
    marker.appendChild(icons)
  }
}

function applyMarkerWarningState(marker: HTMLDivElement, warningState: MarkerWarningState): void {
  const warn = warningState.invisible || warningState.outOfViewport || warningState.keyboardTrap
  if (warn) {
    marker.setAttribute('data-warn', '')
  } else {
    marker.removeAttribute('data-warn')
  }
}

function refreshMarkerContentForConfig(): void {
  for (const entry of markerEntries) {
    applyMarkerWarningState(entry.marker, entry.warningState)
    buildMarkerContent(entry.marker, entry.sequence, entry.warningState, entry.inputSource)
  }
  for (const marker of groupMarkers.values()) {
    const range = marker.dataset.range
    if (!range) continue
    const kind = marker.dataset.groupKind === 'offscreen' ? 'offscreen' : 'hidden'

    const [start, end] = range.split('-').map((value) => Number.parseInt(value, 10))
    const entries = markerEntries.filter((entry) => {
      return Number.isFinite(start) &&
        Number.isFinite(end) &&
        entry.sequence >= start &&
        entry.sequence <= end
    })
    if (entries.length === 0) continue

    const warningState = groupWarningState(entries, kind)
    applyMarkerWarningState(marker, warningState)
    buildMarkerContent(marker, groupLabel(entries), warningState, entries[0].inputSource)
  }
  scheduleMarkerRefresh()
}

function addMarker(
  sequence: number,
  selector: string,
  inputSource: FocusVisualSource,
  warningState: MarkerWarningState = {
    invisible: false,
    outOfViewport: false,
    keyboardTrap: false,
  },
): void {
  const overlay = getOrCreateOverlay()
  const marker = document.createElement('div')
  marker.className = MARKER_CLASS
  marker.dataset.sequence = String(sequence)
  applyMarkerWarningState(marker, warningState)
  marker.dataset.source = inputSource
  buildMarkerContent(marker, sequence, warningState, inputSource)

  const activeTarget = document.activeElement
  const fallbackTarget = resolveMarkerTarget(selector)
  const target = activeTarget instanceof HTMLElement ? activeTarget : fallbackTarget
  const previousOnSameTarget = markerEntries.reduce((count, entry) => {
    return entry.selector === selector ? count + 1 : count
  }, 0)
  const stackDepth = previousOnSameTarget
  const stackOffset = Math.min(previousOnSameTarget * STACK_STEP_PX, STACK_MAX_OFFSET_PX)
  const opacity = Math.max(STACK_MIN_OPACITY, 1 - stackDepth * STACK_OPACITY_STEP)
  const scale = Math.max(STACK_MIN_SCALE, 1 - stackDepth * STACK_SCALE_STEP)
  marker.style.opacity = String(opacity)
  marker.style.transform = `scale(${scale})`
  marker.style.transformOrigin = 'center center'

  const entry: MarkerEntry = {
    sequence,
    selector,
    marker,
    target,
    lastRect: null,
    stackOffset,
    stackDepth,
    inputSource,
    warningState,
  }

  overlay.appendChild(marker)
  const rect = positionMarker(marker, target, stackOffset)
  if (rect) entry.lastRect = rect
  markerEntries.push(entry)
  refreshMarkerPositions()
}

function applyColor(color: string): void {
  currentColor = color

  const overlay = document.getElementById(OVERLAY_ID)
  overlay?.style.setProperty(CSS_VAR_COLOR, color)

  if (arrowMarkerPath) arrowMarkerPath.setAttribute('fill', color)

  for (const entry of arrowEntries) {
    applyArrowStyle(entry.line, entry.inputSource)
  }
}

function clearOverlay(): void {
  markerEntries.length = 0
  arrowEntries.length = 0
  groupMarkers.clear()
  svgOverlay = null
  arrowMarkerPath = null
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

  window.focus()
  first.focus({ preventScroll: true })
  if (typeof first.scrollIntoView === 'function') {
    first.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  return document.activeElement === first && document.hasFocus()
}

function scheduleFocusHandoff(attempt = 0): void {
  // Tente de sortir le focus de l'UI extension puis de le poser dans la page.
  window.focus()
  const focused = focusFirstInteractiveInContent()
  if (focused || attempt >= 10) return
  window.setTimeout(() => scheduleFocusHandoff(attempt + 1), 90)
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
    await sendEventToUI({ type: 'TOOL_STOPPED', toolId: 'focus-path' }).catch(() => {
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

export const focusPathTool: ToolModule = {
  id: 'focus-path',
  label: tRuntime('tools.focusPath.label'),
  description: tRuntime('tools.focusPath.description'),

  async enable(): Promise<void> {
    await hydrateRuntimeLocaleFromStorage()
    unsubscribeFocusRecord?.()
    unsubscribeFocusRecord = null
    isFocusPathActive = true
    setActive('focus-path', true)
    clearHistory()
    clearOverlay()
    getOrCreateOverlay()
    attachViewportListeners()

    unsubscribeFocusRecord = onFocusRecord((record) => {
      const inputSource = normalizeVisualSource(record.inputSource)
      const warningState: MarkerWarningState = {
        invisible: focusVisibilityNeedsAttention(record.focusVisibility),
        outOfViewport: !record.isInViewport,
        keyboardTrap: record.keyboardTrapLikely ?? detectKeyboardTrap(),
      }
      const existing = markerEntries.find((entry) => entry.sequence === record.sequence)
      if (existing) {
        existing.warningState = warningState
        applyMarkerWarningState(existing.marker, warningState)
        buildMarkerContent(existing.marker, record.sequence, warningState, inputSource)
        scheduleMarkerRefresh()
        return
      }
      addMarker(record.sequence, record.element.selector, inputSource, warningState)
      scheduleMarkerRefresh()
    })

    startTracking()
    document.addEventListener('keydown', onEscapeKeyDown, true)
    requestFocusPathHandoff()
  },

  async disable(): Promise<void> {
    await deactivateFocusPath(false)
  },

  async cleanup(): Promise<void> {
    await deactivateFocusPath(false)
  },

  async configure(options: unknown): Promise<void> {
    if (typeof options !== 'object' || options === null) return

    const uiLocale = (options as Record<string, unknown>).uiLocale
    if (uiLocale === 'fr' || uiLocale === 'en') {
      setRuntimeLocale(uiLocale as AppLocale)
    }

    if (
      'highlightColor' in options &&
      typeof (options as Record<string, unknown>).highlightColor === 'string'
    ) {
      applyColor((options as Record<string, unknown>).highlightColor as string)
    }

    if (
      'showKeyboardTabInFocusMarkers' in options &&
      typeof (options as Record<string, unknown>).showKeyboardTabInFocusMarkers === 'boolean'
    ) {
      showKeyboardTabInFocusMarkers =
        (options as Record<string, unknown>).showKeyboardTabInFocusMarkers as boolean
      refreshMarkerContentForConfig()
    }
  },

  exportResult(): null {
    return null
  },
}
