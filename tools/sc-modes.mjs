// The daily challenge and the sandbox from the start screen.
export default async function ({ page, shot }) {
  await page.getByRole("button", { name: /Play today's challenge|Aufgabe von heute spielen/ }).click();
  await page.waitForTimeout(1200);
  await shot("m1-daily");
  await page.evaluate(() => window.__contrail.bot(30, "careful"));
  await page.evaluate(() => { const c = window.__contrail; c.S.ui.sheet = { k: "goals" }; c.emit(); });
  await shot("m2-daily-goals");
  await page.evaluate(() => { const c = window.__contrail; c.S.ui.sheet = { k: "settings" }; c.emit(); });
  await shot("m3-settings");
  await page.evaluate(() => window.__contrail.toMenu());
  await page.waitForTimeout(500);
  await shot("m4-menu");
  await page.getByRole("button", { name: /New sandbox|Neuer Sandkasten/ }).click();
  await page.waitForTimeout(400);
  await shot("m5-sandbox-setup");
  await page.evaluate(() => { const el = document.querySelector(".setup-body, .menu-card"); const s = [...document.querySelectorAll("*")].find((e) => e.scrollHeight > e.clientHeight + 20 && getComputedStyle(e).overflowY !== "visible"); if (s) s.scrollTop = 9999; });
  await shot("m6-sandbox-setup2");
  await page.getByRole("button", { name: /Take off|Abheben/ }).click();
  await page.waitForTimeout(1200);
  await shot("m7-sandbox");
  await page.evaluate(() => { const c = window.__contrail; c.S.ui.sheet = { k: "shop" }; c.emit(); });
  await shot("m8-sandbox-shop");
}
