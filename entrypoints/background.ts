export default defineBackground(() => {
  // Ouvrir le side panel au clic sur l'icône de l'extension (Chrome MV3)
  if (
    typeof chrome !== 'undefined' &&
    chrome.sidePanel &&
    chrome.action
  ) {
    chrome.action.onClicked.addListener((tab) => {
      if (tab.id != null) {
        chrome.sidePanel.open({ tabId: tab.id }).catch(console.error)
      }
    })
  }

  // Relayer les messages du content script vers l'UI (side panel / popup)
  browser.runtime.onMessage.addListener((message, sender) => {
    // Messages provenant du content script → broadcast à toutes les vues
    if (sender.tab) {
      browser.runtime.sendMessage(message).catch(() => {
        // L'UI n'est peut-être pas ouverte, on ignore silencieusement
      })
    }
  })
});
