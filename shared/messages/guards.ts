import type {
  AuditElementPickStartCommand,
  CaptureVisibleTabCommand,
  FocusHandoffCommand,
  PageOutlineHighlightCommand,
  RuntimeCommand,
  ToolGetStateCommand,
  ToolStartCommand,
  ToolStopCommand,
  ToolUpdateCommand,
  UIToContentCommand,
} from './commands'
import type { ContentToUIEvent } from './events'
import type {
  BackgroundCommandResult,
  CaptureVisibleTabResult,
  CommandAcceptedResult,
  ContentCommandResult,
  ToolStateSnapshotResult,
} from './results'
import type { RuntimeErrorMessage } from './errors'
import type { ToolId } from '../types'

const TOOL_IDS: ToolId[] = [
  'focus-path',
  'visual-sim',
  'typography',
  'contrast-inspector',
  'page-outline',
  'accessible-name-explorer',
]

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function hasType(value: unknown): value is Record<string, unknown> & { type: string } {
  return isObject(value) && typeof value.type === 'string'
}

function isToolId(value: unknown): value is ToolId {
  return typeof value === 'string' && TOOL_IDS.includes(value as ToolId)
}

function isFocusVisibility(value: unknown): boolean {
  if (!isObject(value)) return false
  return (
    (
      value.status === 'visible' ||
      value.status === 'low-contrast' ||
      value.status === 'not-detected' ||
      value.status === 'not-analyzed' ||
      value.status === 'unknown'
    ) &&
    (!('ratio' in value) || typeof value.ratio === 'number') &&
    (!('source' in value) || value.source === 'rendered' || value.source === 'dom-fallback') &&
    (!('reason' in value) || typeof value.reason === 'string') &&
    (!('foreground' in value) || typeof value.foreground === 'string') &&
    (!('background' in value) || typeof value.background === 'string') &&
    (!('confidence' in value) ||
      value.confidence === 'low' ||
      value.confidence === 'medium' ||
      value.confidence === 'high') &&
    (!('coverage' in value) || typeof value.coverage === 'number')
  )
}

export function isToolStartCommand(value: unknown): value is ToolStartCommand {
  return hasType(value) && value.type === 'TOOL_START' && isToolId(value.toolId)
}

export function isToolStopCommand(value: unknown): value is ToolStopCommand {
  return hasType(value) && value.type === 'TOOL_STOP' && isToolId(value.toolId)
}

export function isToolUpdateCommand(value: unknown): value is ToolUpdateCommand {
  return (
    hasType(value) &&
    value.type === 'TOOL_UPDATE' &&
    isToolId(value.toolId) &&
    isObject(value.options)
  )
}

export function isToolGetStateCommand(value: unknown): value is ToolGetStateCommand {
  return hasType(value) && value.type === 'TOOL_GET_STATE'
}

export function isFocusHandoffCommand(value: unknown): value is FocusHandoffCommand {
  return (
    hasType(value) &&
    value.type === 'FOCUS_HANDOFF_REQUEST' &&
    value.toolId === 'focus-path'
  )
}

export function isCaptureVisibleTabCommand(
  value: unknown,
): value is CaptureVisibleTabCommand {
  return hasType(value) && value.type === 'CAPTURE_VISIBLE_TAB'
}

export function isAuditElementPickStartCommand(
  value: unknown,
): value is AuditElementPickStartCommand {
  return hasType(value) && value.type === 'AUDIT_ELEMENT_PICK_START'
}

export function isPageOutlineHighlightCommand(
  value: unknown,
): value is PageOutlineHighlightCommand {
  return (
    hasType(value) &&
    value.type === 'PAGE_OUTLINE_HIGHLIGHT' &&
    (!('selector' in value) || typeof value.selector === 'string') &&
    (!('highlightColor' in value) || typeof value.highlightColor === 'string')
  )
}

export function isUIToContentCommand(value: unknown): value is UIToContentCommand {
  return (
    isToolStartCommand(value) ||
    isToolStopCommand(value) ||
    isToolUpdateCommand(value) ||
    isToolGetStateCommand(value) ||
    isFocusHandoffCommand(value) ||
    isAuditElementPickStartCommand(value) ||
    isPageOutlineHighlightCommand(value)
  )
}

export function isRuntimeCommand(value: unknown): value is RuntimeCommand {
  return isUIToContentCommand(value) || isCaptureVisibleTabCommand(value)
}

export function isCommandAcceptedResult(value: unknown): value is CommandAcceptedResult {
  return (
    hasType(value) &&
    value.type === 'COMMAND_ACCEPTED' &&
    typeof value.commandType === 'string'
  )
}

export function isToolStateSnapshotResult(
  value: unknown,
): value is ToolStateSnapshotResult {
  return hasType(value) && value.type === 'TOOL_STATE_SNAPSHOT' && Array.isArray(value.states)
}

export function isCaptureVisibleTabResult(
  value: unknown,
): value is CaptureVisibleTabResult {
  return (
    hasType(value) &&
    value.type === 'CAPTURE_VISIBLE_TAB_RESULT' &&
    (!('dataUrl' in value) || typeof value.dataUrl === 'string')
  )
}

export function isContentCommandResult(value: unknown): value is ContentCommandResult {
  return isCommandAcceptedResult(value) || isToolStateSnapshotResult(value)
}

export function isBackgroundCommandResult(value: unknown): value is BackgroundCommandResult {
  return isCaptureVisibleTabResult(value)
}

export function isRuntimeErrorMessage(value: unknown): value is RuntimeErrorMessage {
  return (
    hasType(value) &&
    value.type === 'RUNTIME_ERROR' &&
    typeof value.code === 'string' &&
    typeof value.message === 'string'
  )
}

export function isContentToUIEvent(value: unknown): value is ContentToUIEvent {
  if (!hasType(value)) return false

  if (value.type === 'TOOL_STOPPED') {
    return isToolId(value.toolId)
  }

  if (value.type === 'TOOL_RESULT_READY') {
    return isToolId(value.toolId) && Array.isArray(value.results)
  }

  if (value.type === 'FOCUS_EVENT_RECORDED') {
    return (
      typeof value.sequence === 'number' &&
      isObject(value.element) &&
      typeof value.timestamp === 'number' &&
      isFocusVisibility(value.focusVisibility) &&
      typeof value.isInViewport === 'boolean' &&
      (!('inputSource' in value) ||
        value.inputSource === 'tab' ||
        value.inputSource === 'pointer' ||
        value.inputSource === 'keyboard-other' ||
        value.inputSource === 'programmatic') &&
      (!('keyboardDirection' in value) ||
        value.keyboardDirection === 'forward' ||
        value.keyboardDirection === 'backward') &&
      (!('focusSignal' in value) ||
        value.focusSignal === 'keyboard-return' ||
        value.focusSignal === 'keyboard-loop' ||
        value.focusSignal === 'pointer' ||
        value.focusSignal === 'programmatic') &&
      (!('keyboardTrapLikely' in value) || typeof value.keyboardTrapLikely === 'boolean') &&
      (!('pageHasFocus' in value) || typeof value.pageHasFocus === 'boolean')
    )
  }

  if (value.type === 'AUDIT_ELEMENT_PICKED') {
    return isObject(value.element) && typeof value.element.selector === 'string'
  }

  if (value.type === 'AUDIT_ELEMENT_PICK_CANCELLED') {
    return true
  }

  if (value.type === 'PAGE_OUTLINE_SNAPSHOT_READY') {
    return isObject(value.snapshot) && typeof value.snapshot.capturedAt === 'string'
  }

  if (value.type === 'ACCESSIBLE_NAME_INSPECTED') {
    return isObject(value.inspection) && isObject(value.inspection.element)
  }

  return false
}
