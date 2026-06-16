import type { AnalysisResult, SerializedElement, ToolId } from '../types'

export interface ToolResultReadyEvent {
  type: 'TOOL_RESULT_READY'
  toolId: ToolId
  results: AnalysisResult[]
}

export interface FocusEventRecordedEvent {
  type: 'FOCUS_EVENT_RECORDED'
  sequence: number
  element: SerializedElement
  timestamp: number
  isVisible: boolean
  isInViewport: boolean
  inputSource?: 'tab' | 'pointer' | 'keyboard-other' | 'programmatic'
  keyboardDirection?: 'forward' | 'backward'
  focusSignal?: 'keyboard-return' | 'keyboard-loop' | 'pointer' | 'programmatic'
  keyboardTrapLikely?: boolean
  pageHasFocus?: boolean
}

export interface ToolStoppedEvent {
  type: 'TOOL_STOPPED'
  toolId: ToolId
}

export type ContentToUIEvent =
  | ToolResultReadyEvent
  | FocusEventRecordedEvent
  | ToolStoppedEvent
