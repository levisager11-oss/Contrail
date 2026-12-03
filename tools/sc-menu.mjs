// The start screen, and the whole map fully zoomed out in a new game.
export default async function ({ page, shot }) {
  await shot("menu");
  if (process.env.SAVE_IN) {
    await page.getByRole("button", { name: /Continue|Weiter/ }).first().click();
    await page.waitForTimeout(600);
    await page.evaluate(() => { const m = window.__map; m.k = m.minK(); m.dirty = true; window.__contrail.emit(); });
    await shot("world");
  }
}
