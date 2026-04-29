export default defineBackground(() => {
  const devPlaygroundUrl = 'http://localhost:3000/dev-playground.html'
  const isFirefox = import.meta.env.BROWSER === 'firefox'

  async function captureVisibleTabForSender(sender: chrome.runtime.MessageSender): Promise<{ dataUrl?: string }> {
    try {
      let windowId: number | undefined

      if (typeof sender.tab?.windowId === 'number') {
        windowId = sender.tab.windowId
      } else if (typeof sender.tab?.id === 'number') {
        const senderTab = await browser.tabs.get(sender.tab.id).catch(() => null)
        if (typeof senderTab?.windowId === 'number') {
          windowId = senderTab.windowId
        }
      }

      const captureOptions: { format: 'png' } = {
        format: 'png',
      }

      const imageDataUrl = typeof windowId === 'number'
        ? await browser.tabs.captureVisibleTab(windowId, captureOptions)
        : await browser.tabs.captureVisibleTab(captureOptions)

      return { dataUrl: imageDataUrl }
    }
    catch {
      return {}
    }
  }

  async function openDevPlaygroundOnce(): Promise<void> {
    if (!import.meta.env.DEV) return

    const existingTabs = await browser.tabs.query({ url: `${devPlaygroundUrl}*` })
    if (existingTabs.length > 0) return

    await browser.tabs.create({ url: devPlaygroundUrl })
  }

  openDevPlaygroundOnce().catch((error) => {
    console.warn('[aide-a11y] Impossible d\'ouvrir la page de test dev', error)
  })

  // Si l'API side panel est disponible, en faire le comportement par défaut au clic.
  // En son absence, le popup reste le fallback naturel (manifest/entrypoint popup).
  if (
    typeof chrome !== 'undefined' &&
    chrome.sidePanel &&
    chrome.action
  ) {
    chrome.action.setPopup({ popup: '' })
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch((error) => {
        console.warn('[aide-a11y] Impossible de configurer le side panel par defaut', error)
      })
  }

  // Firefox: desactiver le popup pour liberer le clic toolbar.
  if (isFirefox && browser.browserAction?.setPopup) {
    try {
      browser.browserAction.setPopup({ popup: '' })
    }
    catch (error) {
      console.warn('[aide-a11y] Impossible de desactiver le popup Firefox', error)
    }
  }

  // Firefox: l'API peut etre exposee sous sidebarAction (historique)
  // ou sidePanel (nouvelle API). On gere les deux.
  type FirefoxCompatBrowser = typeof browser & {
    sidebarAction?: {
      open?: (details?: { windowId?: number }) => Promise<void> | void
      close?: (details?: { windowId?: number }) => Promise<void> | void
      isOpen?: (details?: { windowId?: number }) => Promise<boolean> | boolean
      toggle?: (details?: { windowId?: number }) => Promise<void> | void
    }
    sidePanel?: {
      setPanelBehavior?: (details: { openPanelOnActionClick: boolean }) => Promise<void> | void
    }
  }

  const firefoxBrowser = browser as FirefoxCompatBrowser
  if (isFirefox && firefoxBrowser.sidePanel?.setPanelBehavior && browser.action) {
    try {
      firefoxBrowser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
    }
    catch (error) {
      console.warn('[aide-a11y] Impossible de configurer sidePanel Firefox', error)
    }
  }

  if (firefoxBrowser.sidebarAction?.open) {
    const sidebarOpenByWindow = new Map<number, boolean>()

    const toggleSidebar = async (windowId?: number): Promise<void> => {
      const details = typeof windowId === 'number' ? { windowId } : undefined

      try {
        if (firefoxBrowser.sidebarAction?.toggle) {
          await firefoxBrowser.sidebarAction.toggle(details)
          return
        }

        if (firefoxBrowser.sidebarAction?.isOpen) {
          const isOpen = await firefoxBrowser.sidebarAction.isOpen(details)
          if (isOpen && firefoxBrowser.sidebarAction.close) {
            await firefoxBrowser.sidebarAction.close(details)
            return
          }

          await firefoxBrowser.sidebarAction.open?.(details)
          return
        }

        if (
          typeof windowId === 'number' &&
          firefoxBrowser.sidebarAction?.close
        ) {
          const currentlyOpen = sidebarOpenByWindow.get(windowId) ?? false
          if (currentlyOpen) {
            await firefoxBrowser.sidebarAction.close(details)
          }
          else {
            await firefoxBrowser.sidebarAction.open?.(details)
          }
          sidebarOpenByWindow.set(windowId, !currentlyOpen)
          return
        }

        await firefoxBrowser.sidebarAction?.open?.(details)
      }
      catch (error) {
        console.warn('[aide-a11y] Impossible de basculer le panneau lateral Firefox', error)
      }
    }

    if (browser.browserAction?.onClicked) {
      browser.browserAction.onClicked.addListener((tab) => {
        void toggleSidebar(tab.windowId)
      })
    }

    if (browser.action?.onClicked) {
      browser.action.onClicked.addListener((tab) => {
        void toggleSidebar(tab.windowId)
      })
    }

    browser.windows?.onRemoved?.addListener((windowId) => {
      sidebarOpenByWindow.delete(windowId)
    })
  }

  // Relayer les messages du content script vers l'UI (side panel / popup)
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === 'CAPTURE_VISIBLE_TAB' && sender.tab) {
      void captureVisibleTabForSender(sender)
        .then((payload) => {
          sendResponse(payload)
        })
        .catch(() => {
          sendResponse({})
        })
      return true
    }

    // Messages provenant du content script → broadcast à toutes les vues
    if (sender.tab) {
      browser.runtime.sendMessage(message).catch(() => {
        // L'UI n'est peut-être pas ouverte, on ignore silencieusement
      })
    }
  })
});
