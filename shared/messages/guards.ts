import type {
  CaptureVisibleTabCommand,
  FocusHandoffCommand,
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

export function isUIToContentCommand(value: unknown): value is UIToContentCommand {
  return (
    isToolStartCommand(value) ||
    isToolStopCommand(value) ||
    isToolUpdateCommand(value) ||
    isToolGetStateCommand(value) ||
    isFocusHandoffCommand(value)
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
      typeof value.isVisible === 'boolean' &&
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

  return false
}
