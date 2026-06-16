import type { SerializedElement } from '../../shared/types'
import { serializeElement, isInViewport, hasFocusIndicator } from '../dom/utils'
import { sendEventToUI } from '../../shared/messages'

export interface FocusRecord {
  sequence: number
  element: SerializedElement
  timestamp: number
  isVisible: boolean
  isInViewport: boolean
  inputSource: FocusInputSource
  keyboardTrapLikely?: boolean
  pageHasFocus?: boolean
}

export type FocusInputSource = 'tab' | 'pointer' | 'keyboard-other' | 'programmatic'

export type FocusRecordListener = (record: FocusRecord) => void

let sequence = 0
let active = false
const history: FocusRecord[] = []
const listeners = new Set<FocusRecordListener>()
const TRAP_DETECTION_WINDOW = 5
const INPUT_SOURCE_WINDOW_MS = 700
let lastInputSource: Exclude<FocusInputSource, 'programmatic'> | null = null
let lastInputAt = 0

function markInputSource(source: Exclude<FocusInputSource, 'programmatic'>): void {
  lastInputSource = source
  lastInputAt = Date.now()
}

function inferInputSource(): FocusInputSource {
  if (!lastInputSource) return 'programmatic'
  if (Date.now() - lastInputAt > INPUT_SOURCE_WINDOW_MS) return 'programmatic'
  return lastInputSource
}

function onKeyDown(event: KeyboardEvent): void {
  if (!active) return
  if (event.key === 'Tab') {
    markInputSource('tab')
    return
  }
  markInputSource('keyboard-other')
}

function onPointerDown(): void {
  if (!active) return
  markInputSource('pointer')
}

function onFocusIn(event: FocusEvent): void {
  if (!active || !(event.target instanceof Element)) return

  const el = event.target
  const record: FocusRecord = {
    sequence: ++sequence,
    element: serializeElement(el),
    timestamp: Date.now(),
    isVisible: hasFocusIndicator(el),
    isInViewport: isInViewport(el),
    inputSource: inferInputSource(),
    pageHasFocus: document.hasFocus(),
  }

  history.push(record)
  record.keyboardTrapLikely = detectKeyboardTrap()

  for (const listener of listeners) {
    listener(record)
  }

  // Transmettre l'événement à l'UI
  sendEventToUI({
    type: 'FOCUS_EVENT_RECORDED',
    sequence: record.sequence,
    element: record.element,
    timestamp: record.timestamp,
    isVisible: record.isVisible,
    isInViewport: record.isInViewport,
    inputSource: record.inputSource,
    keyboardTrapLikely: record.keyboardTrapLikely,
    pageHasFocus: record.pageHasFocus,
  }).catch(() => {
    // L'UI n'est peut-être pas ouverte — on ignore silencieusement
  })
}

/**
 * Détecte un retour ou une boucle clavier possible.
 */
export function detectKeyboardTrap(): boolean {
  const current = history[history.length - 1]
  if (!current) return false
  if (current.inputSource !== 'tab' && current.inputSource !== 'keyboard-other') {
    return false
  }

  const previous = history.slice(0, -1)
  if (previous.some((record) => record.element.selector === current.element.selector)) {
    return true
  }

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
  lastInputSource = null
  lastInputAt = 0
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
  document.addEventListener('keydown', onKeyDown, true)
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('mousedown', onPointerDown, true)
  document.addEventListener('touchstart', onPointerDown, true)
}

export function stopTracking(): void {
  active = false
  document.removeEventListener('focusin', onFocusIn, true)
  document.removeEventListener('keydown', onKeyDown, true)
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('mousedown', onPointerDown, true)
  document.removeEventListener('touchstart', onPointerDown, true)
}
