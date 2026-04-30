// Protocole de messages entre content script et UI (popup / side panel)

import type { ToolId, ToolState, AnalysisResult } from './types'

// ─── Messages UI → Content ───────────────────────────────────────────────────

export interface ActivateToolMessage {
  type: 'ACTIVATE_TOOL'
  toolId: ToolId
}

export interface DeactivateToolMessage {
  type: 'DEACTIVATE_TOOL'
  toolId: ToolId
}

export interface UpdateToolMessage {
  type: 'UPDATE_TOOL'
  toolId: ToolId
  options: Record<string, unknown>
}

export interface GetToolStatesMessage {
  type: 'GET_TOOL_STATES'
}

export interface RequestPageFocusMessage {
  type: 'REQUEST_PAGE_FOCUS'
  toolId: ToolId
}

// ─── Messages Content → UI ───────────────────────────────────────────────────

export interface ToolStatesResponse {
  type: 'TOOL_STATES'
  states: ToolState[]
}

export interface ToolResultMessage {
  type: 'TOOL_RESULT'
  toolId: ToolId
  results: AnalysisResult[]
}

export interface FocusEventMessage {
  type: 'FOCUS_EVENT'
  sequence: number
  element: import('./types').SerializedElement
  timestamp: number
  isVisible: boolean
  isInViewport: boolean
}

export interface FocusTrackingStoppedMessage {
  type: 'FOCUS_TRACKING_STOPPED'
}

export interface ContrastInspectorStoppedMessage {
  type: 'CONTRAST_INSPECTOR_STOPPED'
}

export interface VisualSimStoppedMessage {
  type: 'VISUAL_SIM_STOPPED'
}

// ─── Union types ─────────────────────────────────────────────────────────────

export type ContentMessage =
  | ActivateToolMessage
  | DeactivateToolMessage
  | UpdateToolMessage
  | GetToolStatesMessage
  | RequestPageFocusMessage

export type UIMessage =
  | ToolStatesResponse
  | ToolResultMessage
  | FocusEventMessage
  | FocusTrackingStoppedMessage
  | ContrastInspectorStoppedMessage
  | VisualSimStoppedMessage

// ─── Helper d'envoi typé ─────────────────────────────────────────────────────

export async function sendToContent<T extends ContentMessage>(
  tabId: number,
  message: T,
): Promise<void> {
  await browser.tabs.sendMessage(tabId, message)
}

export async function sendToUI<T extends UIMessage>(message: T): Promise<void> {
  await browser.runtime.sendMessage(message)
}
