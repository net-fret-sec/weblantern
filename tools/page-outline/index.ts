import type { ToolModule } from '../../shared/types'
import { collectPageOutline } from '../../core/dom/pageOutline'
import { sendEventToUI } from '../../shared/messages'
import { setActive } from '../registry'
import {
  hydrateRuntimeLocaleFromStorage,
  setRuntimeLocale,
  tRuntime,
  type AppLocale,
} from '../../shared/i18n/runtime'

let active = false

async function publishSnapshot(): Promise<void> {
  await sendEventToUI({
    type: 'PAGE_OUTLINE_SNAPSHOT_READY',
    snapshot: collectPageOutline(),
  }).catch(() => {
    // L'UI n'est peut-être pas ouverte.
  })
}

export const pageOutlineTool: ToolModule = {
  id: 'page-outline',
  label: tRuntime('tools.pageOutline.label'),
  description: tRuntime('tools.pageOutline.description'),

  async enable(): Promise<void> {
    await hydrateRuntimeLocaleFromStorage()
    active = true
    setActive('page-outline', true)
    await publishSnapshot()
  },

  async disable(): Promise<void> {
    active = false
    setActive('page-outline', false)
  },

  async cleanup(): Promise<void> {
    active = false
    setActive('page-outline', false)
  },

  async configure(options: unknown): Promise<void> {
    if (typeof options === 'object' && options !== null) {
      const uiLocale = (options as Record<string, unknown>).uiLocale
      if (uiLocale === 'fr' || uiLocale === 'en') {
        setRuntimeLocale(uiLocale as AppLocale)
      }
    }

    if (active) {
      await publishSnapshot()
    }
  },
}
