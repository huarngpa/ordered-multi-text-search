const searchWindowIdsByTabId = new Map();

async function openSearchWindowForTab(tabId) {
  const existingWindowId = searchWindowIdsByTabId.get(tabId);

  if (existingWindowId) {
    try {
      await browser.windows.update(existingWindowId, { focused: true });
      return;
    } catch (error) {
      searchWindowIdsByTabId.delete(tabId);
    }
  }

  const popupUrl = browser.runtime.getURL(
    "popup/popup.html?tabId=" + encodeURIComponent(String(tabId)) + "&standalone=1"
  );

  const createdWindow = await browser.windows.create({
    url: popupUrl,
    type: "popup",
    width: 440,
    height: 760
  });

  searchWindowIdsByTabId.set(tabId, createdWindow.id);
}

browser.runtime.onMessage.addListener((message, sender) => {
  if (message && message.type === "open-search-window" && sender.tab && sender.tab.id) {
    return openSearchWindowForTab(sender.tab.id);
  }

  return undefined;
});

browser.windows.onRemoved.addListener((windowId) => {
  for (const [tabId, trackedWindowId] of searchWindowIdsByTabId.entries()) {
    if (trackedWindowId === windowId) {
      searchWindowIdsByTabId.delete(tabId);
    }
  }
});
