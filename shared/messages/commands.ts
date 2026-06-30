import type { ToolId } from '../types'

export interface ToolStartCommand {
  type: 'TOOL_START'
  toolId: ToolId
}

export interface ToolStopCommand {
  type: 'TOOL_STOP'
  toolId: ToolId
}

export interface ToolUpdateCommand {
  type: 'TOOL_UPDATE'
  toolId: ToolId
  options: Record<string, unknown>
}

export interface ToolGetStateCommand {
  type: 'TOOL_GET_STATE'
}

export interface FocusHandoffCommand {
  type: 'FOCUS_HANDOFF_REQUEST'
  toolId: 'focus-path'
}

export interface CaptureVisibleTabCommand {
  type: 'CAPTURE_VISIBLE_TAB'
}

export interface AuditElementPickStartCommand {
  type: 'AUDIT_ELEMENT_PICK_START'
}

export interface PageOutlineHighlightCommand {
  type: 'PAGE_OUTLINE_HIGHLIGHT'
  selector?: string
  highlightColor?: string
}

export type UIToContentCommand =
  | ToolStartCommand
  | ToolStopCommand
  | ToolUpdateCommand
  | ToolGetStateCommand
  | FocusHandoffCommand
  | AuditElementPickStartCommand
  | PageOutlineHighlightCommand

export type ContentToBackgroundCommand = CaptureVisibleTabCommand

export type RuntimeCommand = UIToContentCommand | ContentToBackgroundCommand

export type UIToContentCommandType = UIToContentCommand['type']
