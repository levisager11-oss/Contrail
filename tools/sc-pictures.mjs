// The pictures for the game's page on Toki, taken from the real game.
// WHAT=cover|map50|report80|shop|future  with a save for the right year (SAVE_IN).
export default async function ({ page }) {
  const what = process.env.WHAT;
  const out = process.env.OUT;
  await page.getByRole("button", { name: /Continue|Weiter/ }).first().click();
  await page.waitForTimeout(700);
  // Saves from before a rival was renamed still carry the old name.
  await page.evaluate(() => { for (const a of window.__contrail.S.g.airlines) if (a.name === "Crownair") { a.name = "Kingsmere"; a.code = "KM"; } });
  const years = +(process.env.YEARS || 0);
  if (years) await page.evaluate((y) => window.__contrail.bot(y * 52), years);
  const set = (sheet, opts = {}) => page.evaluate(({ sheet, opts }) => {
    const c = window.__contrail;
    c.S.ui.overlays = [];
    c.S.ui.back = [];
    c.S.ui.sheet = sheet;
    c.S.ui.sel = {};
    c.S.ui.rivalsOn = !!opts.rivals;
    c.S.g.cards = [];
    c.emit();
  }, { sheet, opts });
  const view = (x, y, k) => page.evaluate(({ x, y, k }) => { const m = window.__map; m.x = x; m.y = y; m.k = m.minK() * k; m.dirty = true; window.__contrail.emit(); }, { x, y, k });
  const fitAll = () => page.evaluate(() => {
    const c = window.__contrail, m = window.__map, me = c.S.g.airlines[0];
    const served = new Set();
    for (const p of me.planes) for (const j of p.jobs) served.add(j.r);
    const cities = new Set();
    for (const r of me.routes) if (served.has(r.id)) { cities.add(r.a); cities.add(r.b); }
    m.fitCities([...cities]);
  });
  if (what === "cover") {
    await set(null);
    await page.addStyleTag({ content: `.top,.nav,.zoom,.ticker,.toast{display:none!important}
      .cover-title{position:fixed;left:0;right:0;top:0;padding:38px 56px 60px;z-index:99;pointer-events:none;background:linear-gradient(#2a2118f2 0%,#2a2118d0 62%,#2a211800 100%);color:#f6ead0}
      .cover-title b{display:block;font:400 132px/1 "Alfa Slab One",serif;letter-spacing:2px;color:#f6ead0;text-shadow:5px 5px 0 #c8402b}
      .cover-title i{display:block;margin-top:16px;font:600 34px/1.2 "Zilla Slab",serif;font-style:normal;letter-spacing:6px;text-transform:uppercase;color:#e9c46a}` });
    await page.evaluate(() => { const d = document.createElement("div"); d.className = "cover-title"; d.innerHTML = "<b>Contrail</b><i>Build your airline · 1955 – 2040</i>"; document.body.appendChild(d); });
    await fitAll();
    await page.evaluate(() => { const m = window.__map; m.y -= 60 / m.k; m.dirty = true; window.__contrail.emit(); });
  } else if (what === "map50") {
    await set(null);
    await fitAll();
  } else if (what === "report80") {
    await set({ k: "money", tab: "reports" });
    await fitAll();
  } else if (what === "shop") {
    await set({ k: "shop", tab: "new" });
    await fitAll();
  } else if (what === "future") {
    await set(null, { rivals: true });
    await page.addStyleTag({ content: ".ticker{display:none!important}" });
    await fitAll();
  }
  await page.waitForTimeout(1200);
  await page.screenshot({ path: out });
}
