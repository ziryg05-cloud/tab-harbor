/* Node test for the heuristics. Run: node test-core.js */
const C = require("./core.js");

const TABS = [
  { id: 1, openerTabId: null, groupId: -1, url: "https://www.google.com/search?q=tokyo+5+day+itinerary", title: "tokyo 5 day itinerary - Google Search" },
  { id: 2, openerTabId: 1, groupId: -1, url: "https://www.japan-guide.com/e/e2164.html", title: "Tokyo Travel Guide - japan-guide.com" },
  { id: 3, openerTabId: 1, groupId: -1, url: "https://www.tripadvisor.com/Tourism-Tokyo.html", title: "15 Best Things to Do in Tokyo (2026) - Tripadvisor" },
  { id: 4, openerTabId: 1, groupId: -1, url: "https://www.google.com/maps/place/Tokyo", title: "Tokyo - Google Maps" },

  { id: 10, openerTabId: null, groupId: -1, url: "https://www.google.com/search?q=react+useState+not+updating", title: "react useState not updating - Google Search" },
  { id: 11, openerTabId: 10, groupId: -1, url: "https://stackoverflow.com/questions/54069253", title: "reactjs - useState set method not reflecting change immediately - Stack Overflow" },
  { id: 12, openerTabId: 10, groupId: -1, url: "https://github.com/facebook/react/issues/14066", title: "Bug: setState in useEffect loops · Issue #14066 · facebook/react" },
  { id: 13, openerTabId: 10, groupId: -1, url: "https://react.dev/reference/react/useState", title: "useState - React" },

  { id: 20, openerTabId: null, groupId: 7, url: "https://www.nytimes.com/wirecutter/reviews/best-standing-desks/", title: "The 4 Best Standing Desks of 2026 - Wirecutter" },
  { id: 21, openerTabId: null, groupId: 7, url: "https://www.reddit.com/r/StandingDesks/comments/abc", title: "Standing desk recommendations under $400? : r/StandingDesks" },
  { id: 22, openerTabId: null, groupId: 7, url: "https://www.ikea.com/us/en/p/bekant-desk-sit-stand", title: "BEKANT Desk sit/stand - IKEA" },

  { id: 30, openerTabId: null, groupId: -1, url: "https://www.youtube.com/watch?v=jfKfPfyJRdk", title: "lofi hip hop radio - beats to relax/study to - YouTube" },
  { id: 31, openerTabId: null, groupId: -1, url: "https://www.youtube.com/watch?v=bJUiWdM__Qw", title: "How to make perfect pasta - YouTube" },

  { id: 40, openerTabId: null, groupId: -1, url: "https://mail.google.com/mail/u/0/#inbox", title: "Inbox (3) - you@gmail.com - Gmail" },
  { id: 41, openerTabId: null, groupId: -1, url: "https://www.nytimes.com/2026/06/29/world/some-headline.html", title: "Some Big Headline Everyone Is Talking About - The New York Times" },
  { id: 42, openerTabId: null, groupId: -1, url: "https://www.notion.so/Project-Plan-abc123", title: "Project Plan - Notion" }
];

const groups = C.groupTabs(TABS);

console.log("\n=== 分组结果 ===");
groups.forEach((g) => {
  console.log("• [" + g.tabs.length + "] " + g.name);
  g.tabs.forEach((t) => console.log("     - " + (t.title || t.url)));
});

let failures = 0;
function check(label, cond) {
  console.log((cond ? "  PASS  " : "  FAIL  ") + label);
  if (!cond) failures++;
}

console.log("\n=== 断言 ===");
const names = groups.map((g) => g.name);
const byName = (sub) => groups.find((g) => g.name.toLowerCase().includes(sub.toLowerCase()));

check("有「搜索词」命名的东京组 (tokyo 5 day itinerary)", names.some((n) => n.toLowerCase().includes("tokyo")));
check("有「搜索词」命名的 React 组 (react useState ...)", names.some((n) => n.toLowerCase().includes("react") && n.toLowerCase().includes("usestate")));
check("东京组聚到一起 (4 个 tab，含 google/japan-guide/tripadvisor/maps)", (byName("tokyo") || {}).tabs && byName("tokyo").tabs.length === 4);
check("React 组聚到一起 (4 个 tab，跨 SO/GitHub/react.dev)", (byName("usestate") || {}).tabs && byName("usestate").tabs.length === 4);
check("立桌组用「关键词」命名 (含 desk)", names.some((n) => n.toLowerCase().includes("desk")));
check("立桌组尊重已有 tab group (3 个 tab)", (byName("desk") || {}).tabs && byName("desk").tabs.length === 3);
check("散落的 YouTube 合成一组并用站名兜底 (YouTube)", names.some((n) => n === "YouTube") && (byName("youtube") || {}).tabs.length === 2);
const other = groups.find((g) => g.isOther);
check("有「其它」桶收纳真正的单独 tab", !!other);
check("「其它」里含 gmail / nytimes / notion 这类单独页 (>=3)", other && other.tabs.length >= 3);
check("东京组与 React 组没有因为都含 google 而被错误合并", byName("tokyo") !== byName("usestate"));

console.log("\n=== 搜索 ===");
const r1 = C.searchSessions(groups.map((g, i) => ({ id: "g" + i, name: g.name, tabs: g.tabs })), "react");
check("搜 'react' 命中 React 组", r1.length >= 1 && r1.some((s) => s.name.toLowerCase().includes("usestate")));
const r2 = C.searchSessions(groups.map((g, i) => ({ id: "g" + i, name: g.name, tabs: g.tabs })), "pasta");
check("搜 'pasta' 在标题里命中 (只返回匹配的 tab)", r2.length === 1 && r2[0].tabs.length === 1);
const r3 = C.searchSessions(groups.map((g, i) => ({ id: "g" + i, name: g.name, tabs: g.tabs })), "ikea");
check("搜 'ikea' 按网址命中立桌组", r3.length >= 1);

console.log("\n" + (failures ? ("✗ " + failures + " 项未通过") : "✓ 全部通过"));
process.exit(failures ? 1 : 0);
