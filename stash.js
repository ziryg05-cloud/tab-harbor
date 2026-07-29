/* Tab Harbor — stash page.
 * Organized by category (site). Same category merges across all stashes.
 * Each link shows when it was saved, at the end of its row. */

const $ = (sel) => document.querySelector(sel);
const SESSIONS_KEY = "sessions";

let SESSIONS = [];          // raw storage (one entry per stash group)
let CATS = [];              // derived category view
let QUERY = "";
const COLLAPSED = new Set(); // category names the user has collapsed (default: all open)

async function getSessions() {
  const store = await chrome.storage.local.get(SESSIONS_KEY);
  return store[SESSIONS_KEY] || [];
}
async function saveSessions(list) {
  SESSIONS = list;
  await chrome.storage.local.set({ [SESSIONS_KEY]: list });
}

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return ""; }
}

function formatWhen(ts) {
  if (!ts) return "";
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return min + " 分钟前";
  const hr = Math.round(min / 60);
  if (hr < 24) return hr + " 小时前";
  const day = Math.round(hr / 24);
  if (day < 30) return day + " 天前";
  return new Date(ts).toLocaleDateString();
}

const BLANK_FAV = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg'/>";
function favImg(src) {
  const img = document.createElement("img");
  img.src = src || BLANK_FAV;
  img.referrerPolicy = "no-referrer";
  img.onerror = () => { img.src = BLANK_FAV; };
  return img;
}

// Flatten all sessions -> de-dupe by URL (keep newest) -> group by category.
function buildCategories(sessions) {
  const byUrl = new Map();
  sessions.forEach((s) => (s.tabs || []).forEach((t) => {
    const at = s.stashedAt || 0;
    const prev = byUrl.get(t.url);
    if (!prev || at > prev.stashedAt) {
      byUrl.set(t.url, { url: t.url, title: t.title, favIconUrl: t.favIconUrl, stashedAt: at });
    }
  }));
  const cats = new Map();
  byUrl.forEach((t) => {
    const name = TabHarborCore.categoryOf(t.url);
    if (!cats.has(name)) cats.set(name, []);
    cats.get(name).push(t);
  });
  const out = [];
  cats.forEach((tabs, name) => {
    tabs.sort((a, b) => b.stashedAt - a.stashedAt);
    out.push({ name: name, tabs: tabs, isOther: name === "其它" });
  });
  out.sort((a, b) =>
    (a.isOther ? 1 : 0) - (b.isOther ? 1 : 0) ||
    b.tabs.length - a.tabs.length ||
    a.name.localeCompare(b.name));
  return out;
}

function filterCats(cats, query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return cats;
  const out = [];
  cats.forEach((c) => {
    if (c.name.toLowerCase().includes(q)) { out.push(c); return; }
    const tabs = c.tabs.filter((t) =>
      (t.title || "").toLowerCase().includes(q) ||
      (t.url || "").toLowerCase().includes(q));
    if (tabs.length) out.push(Object.assign({}, c, { tabs: tabs }));
  });
  return out;
}

// --- mutations: all operate by URL against the raw sessions ---
async function removeUrls(urls) {
  const set = new Set(urls);
  const next = SESSIONS
    .map((s) => Object.assign({}, s, { tabs: (s.tabs || []).filter((t) => !set.has(t.url)) }))
    .filter((s) => s.tabs.length);
  await saveSessions(next);
  rebuild();
}

function openTab(url) { chrome.tabs.create({ url }); }

async function restoreCategory(tabs) {
  const urls = tabs.map((t) => t.url).filter(Boolean);
  if (urls.length) {
    try { await chrome.windows.create({ url: urls }); }
    catch (e) { urls.forEach((u) => chrome.tabs.create({ url: u })); }
  }
  await removeUrls(urls);
}

// --- render ---
function categoryNode(c) {
  const el = document.createElement("div");
  el.className = "session" + (c.isOther ? " other" : "") + (COLLAPSED.has(c.name) ? "" : " open");

  const head = document.createElement("div");
  head.className = "head";

  const twist = document.createElement("span");
  twist.className = "twist";
  twist.textContent = "▶";

  const name = document.createElement("div");
  name.className = "name";
  name.textContent = c.name;

  const pill = document.createElement("span");
  pill.className = "count-pill";
  pill.textContent = c.tabs.length;

  const spacer = document.createElement("span");
  spacer.style.flex = "1";

  const restore = document.createElement("button");
  restore.className = "btn-ghost";
  restore.textContent = "恢复整组";
  restore.addEventListener("click", (e) => { e.stopPropagation(); restoreCategory(c.tabs); });

  const del = document.createElement("button");
  del.className = "btn-ghost danger";
  del.textContent = "删除";
  del.addEventListener("click", (e) => { e.stopPropagation(); removeUrls(c.tabs.map((t) => t.url)); });

  head.appendChild(twist);
  head.appendChild(name);
  head.appendChild(pill);
  head.appendChild(spacer);
  head.appendChild(restore);
  head.appendChild(del);
  head.addEventListener("click", () => {
    if (COLLAPSED.has(c.name)) COLLAPSED.delete(c.name); else COLLAPSED.add(c.name);
    render();
  });

  const wrap = document.createElement("div");
  wrap.className = "tabs";
  c.tabs.forEach((t) => {
    const row = document.createElement("div");
    row.className = "tab-row";
    const title = document.createElement("span");
    title.className = "t-title t-open";
    title.textContent = t.title || t.url;
    title.title = t.url;
    title.addEventListener("click", () => openTab(t.url));
    const host = document.createElement("span");
    host.className = "t-host";
    host.textContent = hostOf(t.url);
    const when = document.createElement("span");
    when.className = "t-when";
    when.textContent = formatWhen(t.stashedAt);
    const x = document.createElement("button");
    x.className = "x";
    x.textContent = "✕";
    x.title = "从港湾移除";
    x.addEventListener("click", () => removeUrls([t.url]));
    row.appendChild(favImg(t.favIconUrl));
    row.appendChild(title);
    row.appendChild(host);
    row.appendChild(when);
    row.appendChild(x);
    wrap.appendChild(row);
  });

  el.appendChild(head);
  el.appendChild(wrap);
  return el;
}

function render() {
  const list = $("#list");
  list.innerHTML = "";
  if (!CATS.length) {
    const e = document.createElement("div");
    e.className = "empty";
    e.textContent = "还没有收纳任何标签页。点扩展图标，把当前窗口一键收纳进来吧。";
    list.appendChild(e);
    return;
  }
  const view = filterCats(CATS, QUERY);
  if (!view.length) {
    const e = document.createElement("div");
    e.className = "empty";
    e.textContent = "没有匹配「" + QUERY + "」的标签页。";
    list.appendChild(e);
    return;
  }
  view.forEach((c) => list.appendChild(categoryNode(c)));
}

function rebuild() {
  CATS = buildCategories(SESSIONS);
  render();
}

// Stay live if a new stash happens while the page is open.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes[SESSIONS_KEY]) return;
  SESSIONS = changes[SESSIONS_KEY].newValue || [];
  rebuild();
});

async function init() {
  SESSIONS = await getSessions();
  rebuild();
  $("#q").addEventListener("input", (e) => { QUERY = e.target.value; render(); });
}

document.addEventListener("DOMContentLoaded", init);
