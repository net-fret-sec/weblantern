import { registry } from '../tools/registry'
import { tools } from '../tools'
import {
  isUIToContentCommand,
  sendEventToUI,
  type CommandAcceptedResult,
  type RuntimeErrorMessage,
  type ToolStateSnapshotResult,
  type UIToContentCommand,
} from '../shared/messages'
import type { ToolId } from '../shared/types'
import { requestFocusPathHandoff } from '../tools/focus-path/index'
import { serializeElement } from '../core/dom/utils'

const PICKER_STYLE_ID = 'weblantern-journal-picker-style'
const PICKER_TARGET_CLASS = 'weblantern-journal-picker-target'
const PAGE_OUTLINE_HIGHLIGHT_STYLE_ID = 'weblantern-page-outline-highlight-style'
const PAGE_OUTLINE_HIGHLIGHT_CLASS = 'weblantern-page-outline-highlight'
const DEFAULT_PAGE_OUTLINE_HIGHLIGHT_COLOR = '#ffbf47'
let pickerTarget: Element | null = null
let pageOutlineHighlightedElement: Element | null = null

function ensurePickerStyle(): void {
  if (document.getElementById(PICKER_STYLE_ID)) return
  const style = document.createElement('style')
  style.id = PICKER_STYLE_ID
  style.textContent = `
    .${PICKER_TARGET_CLASS} {
      outline: 3px solid #ffbf47 !important;
      outline-offset: 2px !important;
      cursor: crosshair !important;
    }
  `
  document.head.appendChild(style)
}

function clearPickerTarget(): void {
  pickerTarget?.classList.remove(PICKER_TARGET_CLASS)
  pickerTarget = null
}

function stopAuditElementPicker(): void {
  document.removeEventListener('pointerover', onAuditPickerPointerOver, true)
  document.removeEventListener('click', onAuditPickerClick, true)
  document.removeEventListener('keydown', onAuditPickerKeydown, true)
  clearPickerTarget()
  document.getElementById(PICKER_STYLE_ID)?.remove()
}

function onAuditPickerPointerOver(event: PointerEvent): void {
  const target = event.target
  if (!(target instanceof Element)) return
  clearPickerTarget()
  pickerTarget = target
  target.classList.add(PICKER_TARGET_CLASS)
}

function onAuditPickerClick(event: MouseEvent): void {
  const target = event.target
  if (!(target instanceof Element)) return

  event.preventDefault()
  event.stopPropagation()
  stopAuditElementPicker()

  void sendEventToUI({
    type: 'AUDIT_ELEMENT_PICKED',
    element: serializeElement(target),
  }).catch(() => {
    // L'UI n'est peut-être pas ouverte.
  })
}

function onAuditPickerKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return

  event.preventDefault()
  event.stopPropagation()
  stopAuditElementPicker()
  void sendEventToUI({ type: 'AUDIT_ELEMENT_PICK_CANCELLED' }).catch(() => {
    // L'UI n'est peut-être pas ouverte.
  })
}

function startAuditElementPicker(): void {
  stopAuditElementPicker()
  ensurePickerStyle()
  document.addEventListener('pointerover', onAuditPickerPointerOver, true)
  document.addEventListener('click', onAuditPickerClick, true)
  document.addEventListener('keydown', onAuditPickerKeydown, true)
}

function normalizeHighlightColor(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!/^#[0-9a-fA-F]{6}$/.test(trimmed)) return null
  return trimmed.toLowerCase()
}

function hexToRgba(hex: string, alpha: number): string {
  const red = Number.parseInt(hex.slice(1, 3), 16)
  const green = Number.parseInt(hex.slice(3, 5), 16)
  const blue = Number.parseInt(hex.slice(5, 7), 16)
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`
}

function setPageOutlineHighlightStyle(color: string): void {
  document.getElementById(PAGE_OUTLINE_HIGHLIGHT_STYLE_ID)?.remove()
  const style = document.createElement('style')
  style.id = PAGE_OUTLINE_HIGHLIGHT_STYLE_ID
  style.textContent = `
    .${PAGE_OUTLINE_HIGHLIGHT_CLASS} {
      outline: 3px solid ${color} !important;
      outline-offset: 3px !important;
      box-shadow: 0 0 0 6px ${hexToRgba(color, 0.28)} !important;
    }
  `
  document.head.appendChild(style)
}

function clearPageOutlineHighlight(): void {
  pageOutlineHighlightedElement?.classList.remove(PAGE_OUTLINE_HIGHLIGHT_CLASS)
  pageOutlineHighlightedElement = null
}

function highlightPageOutlineElement(selector?: string, highlightColor?: string): void {
  clearPageOutlineHighlight()

  if (!selector) {
    document.getElementById(PAGE_OUTLINE_HIGHLIGHT_STYLE_ID)?.remove()
    return
  }

  const color = normalizeHighlightColor(highlightColor) ?? DEFAULT_PAGE_OUTLINE_HIGHLIGHT_COLOR

  let target: Element | null = null
  try {
    target = document.querySelector(selector)
  } catch {
    target = null
  }

  if (!target) return
  setPageOutlineHighlightStyle(color)
  pageOutlineHighlightedElement = target
  target.classList.add(PAGE_OUTLINE_HIGHLIGHT_CLASS)
}

export default defineContentScript({
  matches: ['<all_urls>'],

  main() {
    registry.registerAll(tools)

    browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
      if (!isUIToContentCommand(message)) {
        sendResponse({
          type: 'RUNTIME_ERROR',
          code: 'INVALID_MESSAGE',
          message: 'Message runtime invalide',
        } satisfies RuntimeErrorMessage)
        return false
      }

      handleMessage(message)
        .then(sendResponse)
        .catch((error) => {
          const runtimeError: RuntimeErrorMessage = {
            type: 'RUNTIME_ERROR',
            code: 'UNKNOWN_COMMAND',
            message: error instanceof Error ? error.message : 'Erreur inconnue',
          }
          sendResponse(runtimeError)
        })

      return true
    })
  },
})

async function handleMessage(
  message: UIToContentCommand,
): Promise<CommandAcceptedResult | ToolStateSnapshotResult> {
  switch (message.type) {
    case 'TOOL_START':
      await registry.start(message.toolId as ToolId)
      return { type: 'COMMAND_ACCEPTED', commandType: 'TOOL_START' }

    case 'TOOL_STOP':
      await registry.stop(message.toolId as ToolId)
      if (message.toolId === 'page-outline') {
        highlightPageOutlineElement()
      }
      return { type: 'COMMAND_ACCEPTED', commandType: 'TOOL_STOP' }

    case 'TOOL_UPDATE':
      await registry.configure(message.toolId as ToolId, message.options)
      return { type: 'COMMAND_ACCEPTED', commandType: 'TOOL_UPDATE' }

    case 'TOOL_GET_STATE':
      return { type: 'TOOL_STATE_SNAPSHOT', states: registry.getStates() }

    case 'FOCUS_HANDOFF_REQUEST':
      requestFocusPathHandoff()
      return { type: 'COMMAND_ACCEPTED', commandType: 'FOCUS_HANDOFF_REQUEST' }

    case 'AUDIT_ELEMENT_PICK_START':
      startAuditElementPicker()
      return { type: 'COMMAND_ACCEPTED', commandType: 'AUDIT_ELEMENT_PICK_START' }

    case 'PAGE_OUTLINE_HIGHLIGHT':
      highlightPageOutlineElement(message.selector, message.highlightColor)
      return { type: 'COMMAND_ACCEPTED', commandType: 'PAGE_OUTLINE_HIGHLIGHT' }
  }
}
