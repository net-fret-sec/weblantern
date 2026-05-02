import type { UIToContentCommandType } from './commands'
import type { ToolState } from '../types'

export interface CommandAcceptedResult {
  type: 'COMMAND_ACCEPTED'
  commandType: UIToContentCommandType
}

export interface ToolStateSnapshotResult {
  type: 'TOOL_STATE_SNAPSHOT'
  states: ToolState[]
}

export interface CaptureVisibleTabResult {
  type: 'CAPTURE_VISIBLE_TAB_RESULT'
  dataUrl?: string
}

export type ContentCommandResult = CommandAcceptedResult | ToolStateSnapshotResult

export type BackgroundCommandResult = CaptureVisibleTabResult
