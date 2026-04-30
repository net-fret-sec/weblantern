import { registry } from '../tools/registry'
import { focusPathTool } from '../tools/focus-path/index'
import { visualSimTool } from '../tools/visual-sim/index'
import { typographyTool } from '../tools/typography/index'
import { contrastInspectorTool } from '../tools/contrast-inspector/index'
import type { ContentMessage } from '../shared/messages'
import type { ToolId } from '../shared/types'
import { requestFocusPathHandoff } from '../tools/focus-path/index'

export default defineContentScript({
  matches: ['<all_urls>'],

  main() {
    // Enregistrer tous les outils
    registry.register(focusPathTool)
    registry.register(visualSimTool)
    registry.register(typographyTool)
    registry.register(contrastInspectorTool)

    // Écouter les messages de l'UI
    browser.runtime.onMessage.addListener(
      (message: ContentMessage, _sender, sendResponse) => {
        handleMessage(message).then(sendResponse).catch(console.error)
        return true // réponse asynchrone
      },
    )
  },
})

async function handleMessage(message: ContentMessage): Promise<unknown> {
  switch (message.type) {
    case 'ACTIVATE_TOOL':
      await registry.activate(message.toolId as ToolId)
      return { ok: true }

    case 'DEACTIVATE_TOOL':
      await registry.deactivate(message.toolId as ToolId)
      return { ok: true }

    case 'UPDATE_TOOL':
      await registry.update(message.toolId as ToolId, message.options)
      return { ok: true }

    case 'GET_TOOL_STATES':
      return { type: 'TOOL_STATES', states: registry.getStates() }

    case 'REQUEST_PAGE_FOCUS':
      if (message.toolId === 'focus-path') {
        requestFocusPathHandoff()
      }
      return { ok: true }

    default:
      return { ok: false, error: 'Unknown message type' }
  }
}
