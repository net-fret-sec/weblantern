import { registry } from '../tools/registry'
import { tools } from '../tools'
import {
  isUIToContentCommand,
  type CommandAcceptedResult,
  type RuntimeErrorMessage,
  type ToolStateSnapshotResult,
  type UIToContentCommand,
} from '../shared/messages'
import type { ToolId } from '../shared/types'
import { requestFocusPathHandoff } from '../tools/focus-path/index'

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
      return { type: 'COMMAND_ACCEPTED', commandType: 'TOOL_STOP' }

    case 'TOOL_UPDATE':
      await registry.configure(message.toolId as ToolId, message.options)
      return { type: 'COMMAND_ACCEPTED', commandType: 'TOOL_UPDATE' }

    case 'TOOL_GET_STATE':
      return { type: 'TOOL_STATE_SNAPSHOT', states: registry.getStates() }

    case 'FOCUS_HANDOFF_REQUEST':
      requestFocusPathHandoff()
      return { type: 'COMMAND_ACCEPTED', commandType: 'FOCUS_HANDOFF_REQUEST' }
  }
}
