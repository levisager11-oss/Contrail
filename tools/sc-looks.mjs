// Every era's look on the same career: the map and a panel each.
export default async function ({ page, shot }) {
  await page.getByRole("button", { name: /Continue|Weiter/ }).first().click();
  await page.waitForTimeout(700);
  const route = await page.evaluate(() => { const me = window.__contrail.S.g.airlines[0]; return [...me.routes].sort((a, b) => b.last.rev - a.last.rev)[0].id; });
  for (const look of (process.env.LOOKS || "1,2,3,4,5,6").split(",").map(Number)) {
    await page.evaluate(({ look }) => { const c = window.__contrail; c.S.save.seen = 6; c.S.save.set.look = look; c.S.ui.sheet = null; c.S.ui.overlays = []; c.S.g.cards = []; c.applySettings ? c.applySettings() : null; c.emit(); window.__map.fitCities([c.S.g.airlines[0].hub, ...c.S.g.airlines[0].routes.slice(0, 12).map((r) => r.b)]); }, { look });
    await page.waitForTimeout(900);
    await shot(`look${look}-map`);
    await page.evaluate((id) => { const c = window.__contrail; c.S.ui.sheet = { k: "route", id }; c.emit(); }, route);
    await page.waitForTimeout(700);
    await shot(`look${look}-route`);
    await page.evaluate(() => { const c = window.__contrail; c.S.ui.sheet = { k: "money", tab: "reports" }; c.emit(); });
    await shot(`look${look}-reports`);
  }
}
