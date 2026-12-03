// The game inside a stand-in for Toki's frame: what does it send while a whole career runs?
// Needs the stand-in on ports 5184 (game) and 5185 (page around it); run with: node tools/sc-toki.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto("http://localhost:5185/");
const f = page.frameLocator("#g");
if (process.env.MODE === "daily") {
  await f.getByRole("button", { name: /Play today's challenge/ }).click();
  await page.waitForTimeout(400);
  const go = f.getByRole("button", { name: /Take off|Start|Let's go|Begin/ });
  if (await go.count()) await go.first().click();
} else {
  await f.getByRole("button", { name: /New career/ }).click();
  await f.getByText(/Show me how to play/).click();
  await f.getByRole("button", { name: /Take off/ }).click();
}
await page.waitForTimeout(500);
const frame = page.frames().find((x) => x.url().includes("5184"));
const years = Number(process.env.YEARS || 86);
for (let y = 0; y < years; y++) {
  const over = await frame.evaluate((process_style) => { const c = window.__contrail; c.live(52, process_style); return !!c.S.g.over; }, process.env.STYLE || "greedy");
  if (over) break;
}
console.log("game:", await frame.evaluate(() => { const g = window.__contrail.S.g, me = g.airlines[0]; return JSON.stringify({ seed: g.seed, diff: g.diff, hub: me.hub, week: g.week, over: g.over, planes: me.planes.length, cash: Math.round(me.cash), debt: Math.round(me.debt) }); }));
await frame.evaluate(() => window.__contrail.persist());
await page.waitForTimeout(1500);
const log = await page.evaluate(() => window.tokiLog);
const by = {};
for (const m of log) (by[m.type] ||= []).push(m);
console.log("kinds:", Object.entries(by).map(([k, v]) => `${k}×${v.length}`).join(", "));
console.log("achievements:", (by.achievement || []).map((m) => JSON.stringify(m.data)).join(" "));
console.log("events:", (by.event || []).map((m) => JSON.stringify(m.data)).join(" "));
const boards = {};
for (const m of by.score || []) { const b = JSON.stringify(m.board ?? m.data?.board ?? ""); (boards[b] ||= []).push(m.data?.points ?? m.data); }
for (const [b, v] of Object.entries(boards)) console.log("board", b, "sent", v.length, "first", JSON.stringify(v[0]), "last", JSON.stringify(v[v.length - 1]));
const st = by.store || [];
console.log("saves:", st.length, "largest bytes", Math.max(0, ...st.map((m) => m.data.bytes)), "keys", JSON.stringify(st[st.length - 1]?.data.keys));
console.log(errors.length ? "errors: " + errors.join(" | ") : "no page errors");
await browser.close();
