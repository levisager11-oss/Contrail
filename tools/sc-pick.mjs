// Picking the first route in today's daily challenge: the cities that pay have a thick green ring.
export default async function ({ page, shot }) {
  await page.getByRole("button", { name: /Play today's challenge|Aufgabe von heute spielen/ }).click();
  await page.waitForTimeout(500);
  const go = page.getByRole("button", { name: /Take off|Abheben/ });
  if (await go.count()) await go.first().click();
  await page.waitForTimeout(500);
  const info = await page.evaluate(() => { const c = window.__contrail, me = c.S.g.airlines[0]; c.S.ui.overlays = []; c.S.ui.sheet = null; c.S.ui.pick = { from: me.hub }; c.emit(); return me.planes.map((p) => p.t).join(","); });
  await page.waitForTimeout(900);
  console.log("planes:", info, "| bar:", await page.locator(".pickbar").innerText());
  await shot("pick");
}
