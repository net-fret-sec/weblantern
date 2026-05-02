import type { ContentToBackgroundCommand, UIToContentCommand } from './commands'
import type { ContentToUIEvent } from './events'

export * from './commands'
export * from './events'
export * from './results'
export * from './errors'
export * from './guards'

export async function sendCommandToContent(
  tabId: number,
  command: UIToContentCommand,
): Promise<unknown> {
  return browser.tabs.sendMessage(tabId, command)
}

export async function sendEventToUI(event: ContentToUIEvent): Promise<void> {
  await browser.runtime.sendMessage(event)
}

export async function sendCommandToBackground(
  command: ContentToBackgroundCommand,
): Promise<unknown> {
  return browser.runtime.sendMessage(command)
}
