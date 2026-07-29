/*
 * Tab Harbor — background service worker.
 *
 * Its only job in v1 is to quietly record, for tabs opened AFTER install,
 * when they were created and what opened them. openerTabId is already on the
 * Tab object at query time, so grouping works without this; this just keeps a
 * soft timestamp signal available for future "time-cluster" grouping.
 *
 * Everything stays in chrome.storage.local. Nothing leaves the machine.
 */

const META_KEY = "tabMeta";

async function recordTab(tab) {
  if (!tab || tab.id == null) return;
  try {
    const store = await chrome.storage.local.get(META_KEY);
    const meta = store[META_KEY] || {};
    meta[tab.id] = {
      createdAt: Date.now(),
      openerTabId: tab.openerTabId != null ? tab.openerTabId : null
    };
    await chrome.storage.local.set({ [META_KEY]: meta });
  } catch (e) {
    // Storage is best-effort; grouping does not depend on it.
  }
}

chrome.tabs.onCreated.addListener(recordTab);

// Forget metadata for tabs that close, so the map doesn't grow forever.
chrome.tabs.onRemoved.addListener(async (tabId) => {
  try {
    const store = await chrome.storage.local.get(META_KEY);
    const meta = store[META_KEY] || {};
    if (meta[tabId]) {
      delete meta[tabId];
      await chrome.storage.local.set({ [META_KEY]: meta });
    }
  } catch (e) {
    /* ignore */
  }
});
