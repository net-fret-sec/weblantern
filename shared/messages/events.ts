import type {
  AccessibleNameInspection,
  AnalysisResult,
  FocusVisibilityAnalysis,
  PageOutlineSnapshot,
  SerializedElement,
  ToolId,
} from '../types'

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
  focusVisibility: FocusVisibilityAnalysis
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

export interface AuditElementPickedEvent {
  type: 'AUDIT_ELEMENT_PICKED'
  element: SerializedElement
}

export interface AuditElementPickCancelledEvent {
  type: 'AUDIT_ELEMENT_PICK_CANCELLED'
}

export interface PageOutlineSnapshotEvent {
  type: 'PAGE_OUTLINE_SNAPSHOT_READY'
  snapshot: PageOutlineSnapshot
}

export interface AccessibleNameInspectedEvent {
  type: 'ACCESSIBLE_NAME_INSPECTED'
  inspection: AccessibleNameInspection
}

export type ContentToUIEvent =
  | ToolResultReadyEvent
  | FocusEventRecordedEvent
  | ToolStoppedEvent
  | AuditElementPickedEvent
  | AuditElementPickCancelledEvent
  | PageOutlineSnapshotEvent
  | AccessibleNameInspectedEvent
