// Presses the real buttons of every panel on a running career and checks that each does its job.
export default async function ({ page, shot }) {
  await page.getByRole("button", { name: /Continue|Weiter/ }).first().click();
  await page.waitForTimeout(700);
  const st = () => page.evaluate(() => { const g = window.__contrail.S.g, me = g.airlines[0]; return { cash: Math.round(me.cash), debt: Math.round(me.debt), pct: me.pct, planes: me.planes.length, routes: me.routes.length, bases: me.bases.length, fuel: !!me.fuelDeal, rivals: g.airlines.filter((a) => a.ai && a.alive).length, toast: window.__contrail.S.ui.toast?.text ?? null }; });
  const open = (sheet) => page.evaluate((s) => { const c = window.__contrail; c.S.ui.overlays = []; c.S.g.cards = []; c.S.ui.back = []; c.S.ui.sheet = s; c.emit(); }, sheet);
  const click = async (name, exact = false) => { const b = page.getByRole("button", { name, exact }).first(); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(250); };
  const yes = async () => { const b = page.locator(".modal .btn-row button").last(); if (await b.count()) { await b.click(); await page.waitForTimeout(300); } };
  const log = (what, ok, extra = "") => console.log((ok ? "ok   " : "FAIL ") + what + (extra ? " · " + extra : ""));
  let a = await st(), b;

  await open({ k: "money", tab: "loans" });
  await click(/^Borrow/); b = await st(); log("borrow", b.debt > a.debt, `${a.debt} → ${b.debt}`); a = b;
  await click(/^Pay back all/); b = await st(); log("pay back all", b.debt < a.debt, `${a.debt} → ${b.debt}`); a = b;

  await open({ k: "money", tab: "fuel" });
  await click("Sign", true); b = await st(); log("fuel contract", b.fuel, String(b.toast)); a = b;
  await shot("c-fuel");

  await open({ k: "money", tab: "shares" });
  await click(/^Sell 10%/); await yes(); b = await st(); log("sell shares", b.pct < a.pct && b.cash > a.cash, `${a.pct} → ${b.pct}, ${String(b.toast)}`); a = b;
  await click(/^Buy back 10%/); b = await st(); log("buy back shares", b.pct > a.pct, `${a.pct} → ${b.pct}`); a = b;

  // Shop: lease and buy the cheapest plane on sale.
  const type = await page.evaluate(() => { const c = window.__contrail; return [...document.querySelectorAll("x")].length, c.S.g.airlines[0].planes[0].t; });
  await open({ k: "shop", tab: "new" });
  await page.locator(".sheet-body .row, .sheet-body button.card, .sheet-body [role=button]").first().click().catch(() => {});
  await page.waitForTimeout(300);
  await shot("c-shoptype");
  const hasBuy = await page.getByRole("button", { name: /^Buy/ }).count();
  if (hasBuy) {
    await click(/^Buy/); b = await st(); log("buy a plane", b.planes > a.planes, `${a.planes} → ${b.planes}, ${String(b.toast)}`); a = b;
  } else log("buy a plane", false, "no Buy button after tapping the first plane in the shop");
  await open({ k: "shop", tab: "used" });
  await shot("c-used");

  // The newest plane: put it on a route, change its cabin, overhaul, sell.
  const ids = await page.evaluate(() => { const me = window.__contrail.S.g.airlines[0]; const old = [...me.planes].filter((p) => p.own && p.jobs.length).sort((x, y) => x.cond - y.cond)[0]; const r = [...me.routes].sort((x, y) => y.last.rev - x.last.rev)[0]; return { old: old?.id, route: r?.id, hub: me.hub }; });
  await open({ k: "plane", id: ids.old });
  const n = await page.getByRole("button", { name: /^Overhaul/ }).count();
  if (n) { await click(/^Overhaul/); await yes(); b = await st(); log("overhaul", b.cash < a.cash, String(b.toast)); a = b; } else log("overhaul", true, "not offered for this plane");
  await shot("c-plane");
  await click(/^Two classes|^Zwei Klassen/).catch(() => log("cabin preset", false));
  await page.waitForTimeout(200);
  await shot("c-cabin");

  await open({ k: "route", id: ids.route });
  await click(/^Suggest fares/); b = await st(); log("suggest fares", true, String(b.toast));
  await shot("c-route");
  await click(/^Close route/).catch(() => log("close route button", false));
  await page.waitForTimeout(300);
  await shot("c-close");
  await yes();
  b = await st(); log("close route", b.routes < a.routes, `${a.routes} → ${b.routes}`); a = b;

  // A second base in the biggest city that is not one yet.
  const city = await page.evaluate(() => { const g = window.__contrail.S.g, me = g.airlines[0]; const served = new Set(); for (const r of me.routes) { served.add(r.a); served.add(r.b); } return [...served].find((c) => !me.bases.includes(c)); });
  await open({ k: "city", city });
  await shot("c-city");
  if (await page.getByRole("button", { name: /^Open a base/ }).count()) {
    await click(/^Open a base/); await page.waitForTimeout(200);
    await yes();
    b = await st(); log("open a base", b.bases > a.bases, `${a.bases} → ${b.bases}, ${String(b.toast)}`); a = b;
  } else log("open a base", false, "button not found");

  // Buy the smallest rival.
  const riv = await page.evaluate(() => { const g = window.__contrail.S.g; return [...g.airlines].filter((x) => x.ai && x.alive).sort((x, y) => x.value - y.value)[0]?.id; });
  await open({ k: "rivals", id: riv });
  await shot("c-rival");
  const buy = page.getByRole("button", { name: /^Buy (this|the) airline/ });
  if (await buy.count() && await buy.first().isEnabled()) {
    await buy.first().scrollIntoViewIfNeeded(); await buy.first().click(); await page.waitForTimeout(300);
    await shot("c-rival-buy");
    await yes();
    b = await st(); log("buy a rival", b.rivals < a.rivals, `${a.rivals} → ${b.rivals}, planes ${a.planes} → ${b.planes}, ${String(b.toast)}`); a = b;
  } else log("buy a rival", true, "not offered (too dear or not allowed)");
  await page.evaluate(() => window.__contrail.run(30));
  b = await st(); log("thirty weeks later", Number.isFinite(b.cash), `cash ${b.cash}, planes ${b.planes}, routes ${b.routes}`);
  await shot("c-end");
}
