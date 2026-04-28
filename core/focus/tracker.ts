import type { SerializedElement } from '../../shared/types'
import { serializeElement, isInViewport, hasFocusIndicator } from '../dom/utils'
import { sendToUI } from '../../shared/messages'

export interface FocusRecord {
  sequence: number
  element: SerializedElement
  timestamp: number
  isVisible: boolean
  isInViewport: boolean
}

export type FocusRecordListener = (record: FocusRecord) => void

let sequence = 0
let active = false
const history: FocusRecord[] = []
const listeners = new Set<FocusRecordListener>()
const TRAP_DETECTION_WINDOW = 5

function onFocusIn(event: FocusEvent): void {
  if (!active || !(event.target instanceof Element)) return

  const el = event.target
  const record: FocusRecord = {
    sequence: ++sequence,
    element: serializeElement(el),
    timestamp: Date.now(),
    isVisible: hasFocusIndicator(el),
    isInViewport: isInViewport(el),
  }

  history.push(record)

  for (const listener of listeners) {
    listener(record)
  }

  // Transmettre l'événement à l'UI
  sendToUI({
    type: 'FOCUS_EVENT',
    sequence: record.sequence,
    element: record.element,
    timestamp: record.timestamp,
    isVisible: record.isVisible,
    isInViewport: record.isInViewport,
  }).catch(() => {
    // L'UI n'est peut-être pas ouverte — on ignore silencieusement
  })
}

/**
 * Détecte un piège clavier probable : les N derniers focus pointent
 * vers les mêmes 2 éléments ou moins.
 */
export function detectKeyboardTrap(): boolean {
  if (history.length < TRAP_DETECTION_WINDOW) return false
  const recent = history.slice(-TRAP_DETECTION_WINDOW)
  const selectors = new Set(recent.map((r) => r.element.selector))
  return selectors.size <= 2
}

export function getHistory(): FocusRecord[] {
  return [...history]
}

export function clearHistory(): void {
  history.length = 0
  sequence = 0
}

export function onFocusRecord(listener: FocusRecordListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function startTracking(): void {
  if (active) return
  active = true
  document.addEventListener('focusin', onFocusIn, true)
}

export function stopTracking(): void {
  active = false
  document.removeEventListener('focusin', onFocusIn, true)
}
