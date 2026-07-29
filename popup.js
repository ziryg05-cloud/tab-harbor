/* Tab Harbor — popup: preview the current window's tabs grouped, then stash. */

const $ = (sel) => document.querySelector(sel);
const SESSIONS_KEY = "sessions";

function eligible(tab) {
  return tab.url && /^https?:\/\//.test(tab.url) && !tab.pinned;
}

function toCore(tab) {
  return {
    id: tab.id,
    url: tab.url,
    title: tab.title || tab.url,
    favIconUrl: tab.favIconUrl || "",
    windowId: tab.windowId,
    index: tab.index,
    openerTabId: tab.openerTabId,
    groupId: tab.groupId
  };
}

function favList(tabs) {
  const max = 6;
  const shown = tabs.slice(0, max);
  const wrap = document.createElement("div");
  wrap.className = "favrow";
  shown.forEach((t) => {
    const img = document.createElement("img");
    img.src = t.favIconUrl || "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg'/>";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => { img.style.visibility = "hidden"; };
    wrap.appendChild(img);
  });
  if (tabs.length > max) {
    const more = document.createElement("span");
    more.className = "more";
    more.textContent = "+" + (tabs.length - max);
    wrap.appendChild(more);
  }
  return wrap;
}

let CURRENT = { tabs: [], groups: [] };

function render() {
  const { tabs, groups } = CURRENT;
  $("#summary").textContent = "当前 " + tabs.length + " 个标签页";
  const host = $("#groups");
  host.innerHTML = "";

  if (!tabs.length) {
    const div = document.createElement("div");
    div.className = "empty";
    div.textContent = "这个窗口没有可收纳的普通标签页。";
    host.appendChild(div);
    $("#stash").disabled = true;
    return;
  }

  groups.forEach((g) => {
    const card = document.createElement("div");
    card.className = "group-card" + (g.isOther ? " other" : "");
    const top = document.createElement("div");
    top.className = "top";
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = g.name;
    const pill = document.createElement("span");
    pill.className = "count-pill";
    pill.textContent = g.tabs.length;
    top.appendChild(name);
    top.appendChild(pill);
    card.appendChild(top);
    card.appendChild(favList(g.tabs));
    host.appendChild(card);
  });
}

async function load() {
  const tabs = (await chrome.tabs.query({ currentWindow: true })).filter(eligible);
  const core = tabs.map(toCore);
  CURRENT = { tabs: core, groups: TabHarborCore.categorize(core) };
  render();
}

async function stashAll() {
  const { tabs, groups } = CURRENT;
  if (!tabs.length) return;
  $("#stash").disabled = true;
  $("#stash").textContent = "正在收纳…";

  const now = Date.now();
  const store = await chrome.storage.local.get(SESSIONS_KEY);
  const existing = store[SESSIONS_KEY] || [];
  // De-dupe: don't stash a page that's already sitting in the harbor.
  const known = new Set();
  existing.forEach((s) => (s.tabs || []).forEach((t) => known.add(t.url)));

  const fresh = [];
  groups.forEach((g, idx) => {
    const tabs = g.tabs.filter((t) => !known.has(t.url));
    tabs.forEach((t) => known.add(t.url)); // also de-dupe within this same stash
    if (!tabs.length) return; // whole group already stored -> skip it
    fresh.push({
      id: "s" + now + "_" + idx,
      name: g.name,
      autoName: g.autoName,
      isOther: !!g.isOther,
      stashedAt: now,
      tabs: tabs.map((t) => ({ url: t.url, title: t.title, favIconUrl: t.favIconUrl }))
    });
  });
  if (fresh.length) {
    await chrome.storage.local.set({ [SESSIONS_KEY]: fresh.concat(existing) });
  }

  // Reuse the single stash page (refresh it) instead of opening a new one each time.
  await openOrFocusStash(true);
  const ids = tabs.map((t) => t.id);
  try { await chrome.tabs.remove(ids); } catch (e) { /* some tabs may already be gone */ }
  window.close();
}

// Find any open stash-page tabs (ignoring #hash / ?query).
async function findStashTabs() {
  const url = chrome.runtime.getURL("stash.html");
  const all = await chrome.tabs.query({});
  return all.filter((t) => t.url && t.url.split("#")[0].split("?")[0] === url);
}

// Focus the existing stash page (optionally reload) or open one; never piles up duplicates.
async function openOrFocusStash(reload) {
  const stashTabs = await findStashTabs();
  if (stashTabs.length) {
    const keep = stashTabs[0];
    const dupes = stashTabs.slice(1).map((t) => t.id);
    if (dupes.length) { try { await chrome.tabs.remove(dupes); } catch (e) {} }
    try { await chrome.tabs.update(keep.id, { active: true }); } catch (e) {}
    try { await chrome.windows.update(keep.windowId, { focused: true }); } catch (e) {}
    if (reload) { try { await chrome.tabs.reload(keep.id); } catch (e) {} }
    return keep.id;
  }
  const created = await chrome.tabs.create({ url: chrome.runtime.getURL("stash.html") });
  return created.id;
}

document.addEventListener("DOMContentLoaded", () => {
  $("#stash").addEventListener("click", stashAll);
  $("#open-stash").addEventListener("click", async (e) => {
    e.preventDefault();
    await openOrFocusStash(false);
    window.close();
  });
  load();
});
