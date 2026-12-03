// Open every panel of a saved career and take a picture of each.
export default async function ({ page, shot }) {
  const tag = process.env.TAG || "t";
  const only = (process.env.ONLY || "").split(",").filter(Boolean);
  await page.getByRole("button", { name: /Continue|Weiter/ }).first().click();
  await page.waitForTimeout(900);
  const open = async (sheet, name, extra) => {
    if (only.length && !only.includes(name)) return;
    await page.evaluate((s) => {
      const c = window.__contrail;
      c.S.ui.overlays = [];
      c.S.ui.pick = null;
      c.S.ui.back = [];
      c.S.ui.sheet = s;
      c.S.ui.sel = s && s.k === "route" ? { route: s.id } : s && s.k === "city" ? { city: s.city } : {};
      c.emit();
    }, sheet);
    if (extra) await extra();
    await shot(`${tag}-${name}`);
  };
  const ids = await page.evaluate(() => {
    const g = window.__contrail.S.g, me = g.airlines[0];
    const r = [...me.routes].sort((a, b) => b.last.rev - a.last.rev)[0];
    const p = me.planes.find((x) => x.jobs.length) || me.planes[0];
    const riv = g.airlines.find((a) => a.alive && a.id !== 0);
    const types = [...new Set(me.planes.map((x) => x.t))];
    return { route: r?.id, plane: p?.id, rival: riv?.id, hub: me.hub, type: types[types.length - 1] };
  });
  await open(null, "map");
  await open({ k: "city", city: ids.hub }, "city");
  await open({ k: "routes" }, "routes");
  if (ids.route !== undefined) await open({ k: "route", id: ids.route }, "route");
  await open({ k: "fleet" }, "fleet");
  if (ids.plane !== undefined) await open({ k: "plane", id: ids.plane }, "plane");
  await open({ k: "shop" }, "shop");
  await open({ k: "shop", tab: "new", type: ids.type }, "shoptype");
  await open({ k: "shop", tab: "used" }, "used");
  await open({ k: "money" }, "money");
  await open({ k: "money", tab: "reports" }, "reports");
  await open({ k: "money", tab: "loans" }, "loans");
  await open({ k: "money", tab: "fuel" }, "fuel");
  await open({ k: "money", tab: "shares" }, "shares");
  await open({ k: "rivals" }, "rivals", async () => { await page.evaluate(() => { const c = window.__contrail; c.S.ui.rivalsOn = true; c.emit(); }); });
  if (ids.rival !== undefined) await open({ k: "rivals", id: ids.rival }, "rival");
  await open({ k: "news" }, "news");
  await open({ k: "goals" }, "goals");
  await open({ k: "more" }, "more");
  await open({ k: "settings" }, "settings");
  const over = async (o, name) => {
    if (only.length && !only.includes(name)) return;
    await page.evaluate((o) => { const c = window.__contrail; c.S.ui.sheet = null; c.S.ui.overlays = [o]; c.emit(); }, o);
    await page.waitForTimeout(1600);
    await shot(`${tag}-${name}`);
    await page.evaluate(() => { const c = window.__contrail; c.S.ui.overlays = []; c.emit(); });
  };
  const y = await page.evaluate(() => { const me = window.__contrail.S.g.airlines[0]; return me.years.length ? me.years[me.years.length - 1].y : 1955; });
  await over({ k: "year", y }, "year");
  const era = await page.evaluate(() => window.__contrail.S.g.era);
  await over({ k: "era", era }, "era");
  if (!only.length || only.includes("card")) {
    await page.evaluate(() => { const c = window.__contrail; c.S.g.cards.push({ t: "strike", w: c.S.g.week, d: {} }); c.emit(); });
    await shot(`${tag}-card`);
    await page.evaluate(() => { const c = window.__contrail; c.S.g.cards = []; c.emit(); });
  }
  if (!only.length || only.includes("over")) {
    await page.evaluate(() => { const c = window.__contrail; c.S.g.over = { why: "end", w: c.S.g.week }; c.S.ui.overlays = [{ k: "over" }]; c.emit(); });
    await shot(`${tag}-over`);
    await page.evaluate(() => { const c = window.__contrail; c.S.g.over = null; c.S.ui.overlays = []; c.emit(); });
  }
}
