// The fleet panel scrolled to its end, and the fleet-wide overhaul.
export default async function ({ page, shot }) {
  await page.getByRole("button", { name: /Continue|Weiter/ }).first().click();
  await page.waitForTimeout(700);
  await page.evaluate(() => { const c = window.__contrail; c.S.ui.sheet = { k: "fleet" }; c.emit(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const b = document.querySelector(".sheet-body"); b.scrollTop = b.scrollHeight; });
  await shot("fleet-end");
  const b = page.getByRole("button", { name: /^(Overhaul the|Die \d+ Flugzeuge|Das Flugzeug)/ });
  if (await b.count()) { await b.click(); await page.waitForTimeout(300); await page.evaluate(() => { const b = document.querySelector(".sheet-body"); b.scrollTop = b.scrollHeight; }); await shot("fleet-after"); }
}
