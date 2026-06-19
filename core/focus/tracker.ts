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
  keyboardDirection?: KeyboardDirection
  focusSignal?: FocusSignal
  keyboardTrapLikely?: boolean
  pageHasFocus?: boolean
}

export type FocusInputSource = 'tab' | 'pointer' | 'keyboard-other' | 'programmatic'
export type KeyboardDirection = 'forward' | 'backward'
export type FocusSignal =
  | 'keyboard-return'
  | 'keyboard-loop'
  | 'pointer'
  | 'programmatic'

export type FocusRecordListener = (record: FocusRecord) => void

let sequence = 0
let active = false
const history: FocusRecord[] = []
const listeners = new Set<FocusRecordListener>()
const TRAP_DETECTION_WINDOW = 5
const INPUT_SOURCE_WINDOW_MS = 700
let lastInputSource: Exclude<FocusInputSource, 'programmatic'> | null = null
let lastInputAt = 0
let lastKeyboardDirection: KeyboardDirection | null = null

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
    lastKeyboardDirection = event.shiftKey ? 'backward' : 'forward'
    markInputSource('tab')
    return
  }
  lastKeyboardDirection = null
  markInputSource('keyboard-other')
}

function onPointerDown(): void {
  if (!active) return
  lastKeyboardDirection = null
  markInputSource('pointer')
}

function inferKeyboardDirection(source: FocusInputSource): KeyboardDirection | undefined {
  if (source !== 'tab') return undefined
  if (!lastKeyboardDirection) return undefined
  return lastKeyboardDirection
}

function isKeyboardInputSource(source: FocusInputSource): boolean {
  return source === 'tab' || source === 'keyboard-other'
}

function keyboardRecordsSinceLastNonKeyboardInput(): FocusRecord[] {
  let lastNonKeyboardIndex = -1
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (!isKeyboardInputSource(history[index].inputSource)) {
      lastNonKeyboardIndex = index
      break
    }
  }
  return history.slice(lastNonKeyboardIndex + 1).filter(
    (record) => isKeyboardInputSource(record.inputSource),
  )
}

function hasLoopPatternWithSameDirection(records: FocusRecord[]): boolean {
  if (records.length < 4) return false
  const recent = records.slice(-4)
  if (recent.some((record) => record.keyboardDirection === undefined)) return false

  const [a, b, c, d] = recent
  return (
    a.element.selector === c.element.selector &&
    b.element.selector === d.element.selector &&
    a.element.selector !== b.element.selector &&
    a.keyboardDirection === b.keyboardDirection &&
    b.keyboardDirection === c.keyboardDirection &&
    c.keyboardDirection === d.keyboardDirection
  )
}

function hasRepeatedElementWithoutProgress(records: FocusRecord[]): boolean {
  if (records.length < TRAP_DETECTION_WINDOW) return false
  const recent = records.slice(-TRAP_DETECTION_WINDOW)
  const current = recent[recent.length - 1]
  if (!current) return false

  const repeatCount = recent.filter(
    (record) => record.element.selector === current.element.selector,
  ).length
  return repeatCount >= 3
}

function inferFocusSignal(): FocusSignal | undefined {
  const current = history[history.length - 1]
  if (!current) return undefined

  if (current.inputSource === 'pointer') return 'pointer'
  if (current.inputSource === 'programmatic') return 'programmatic'
  if (!isKeyboardInputSource(current.inputSource)) return undefined

  const keyboardRecords = keyboardRecordsSinceLastNonKeyboardInput()
  if (hasLoopPatternWithSameDirection(keyboardRecords)) {
    return 'keyboard-loop'
  }
  if (hasRepeatedElementWithoutProgress(keyboardRecords)) {
    return 'keyboard-loop'
  }

  const previous = keyboardRecords.slice(-TRAP_DETECTION_WINDOW - 1, -1)
  const hasVisited = previous.some(
    (record) => record.element.selector === current.element.selector,
  )
  if (hasVisited) {
    return 'keyboard-return'
  }

  return undefined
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
  record.keyboardDirection = inferKeyboardDirection(record.inputSource)

  history.push(record)
  record.focusSignal = inferFocusSignal()
  record.keyboardTrapLikely =
    record.focusSignal === 'keyboard-return' || record.focusSignal === 'keyboard-loop'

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
    keyboardDirection: record.keyboardDirection,
    focusSignal: record.focusSignal,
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
  return current.focusSignal === 'keyboard-return' || current.focusSignal === 'keyboard-loop'
}

export function getHistory(): FocusRecord[] {
  return [...history]
}

export function clearHistory(): void {
  history.length = 0
  sequence = 0
  lastInputSource = null
  lastInputAt = 0
  lastKeyboardDirection = null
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
