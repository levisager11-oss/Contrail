// Menu, setup, the first route by hand.
export default async function ({ page, shot }) {
  await shot("01-menu");
  await page.getByRole("button", { name: /New career|Neue Karriere/ }).click();
  await shot("02-setup");
  await page.getByRole("button", { name: /Take off|Abheben/ }).click();
  await page.waitForTimeout(900);
  await shot("03-start");
  // Tap the home airport through the game's own handler.
  await page.evaluate(() => {
    const c = window.__contrail;
    const m = window.__map;
    const hub = c.S.g.airlines[0].hub;
    m.handlers.city(hub);
  });
  await page.waitForTimeout(700);
  await shot("04-city");
  await page.getByRole("button", { name: /New route from here|Neue Strecke ab hier/ }).click();
  await page.waitForTimeout(500);
  await shot("05-pick");
  await page.evaluate(() => {
    const c = window.__contrail;
    const m = window.__map;
    const ok = [...m.state.pick.ok];
    m.handlers.city(ok[0]);
  });
  await page.waitForTimeout(700);
  await shot("06-draft");
  await page.getByRole("button", { name: /Open route|Strecke eröffnen/ }).click();
  await page.waitForTimeout(800);
  await shot("07-route");
  await page.getByRole("button", { name: /Run time|Zeit laufen lassen/ }).click();
  await page.waitForTimeout(5000);
  await shot("08-running");
}
