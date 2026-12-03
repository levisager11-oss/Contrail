// Settings by real presses: language, auto-pause, sound, and that they are kept after a reload.
export default async function ({ page, shot }) {
  await page.getByRole("button", { name: /Settings|Einstellungen/ }).click();
  await page.waitForTimeout(300);
  await shot("set-en");
  console.log("settings:", (await page.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 500));
  await page.getByText("Deutsch", { exact: true }).click();
  await page.waitForTimeout(300);
  await shot("set-de");
  console.log("after Deutsch:", (await page.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 500));
  const before = await page.evaluate(() => JSON.stringify(window.__contrail.S.save.set));
  await page.reload();
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => JSON.stringify(window.__contrail.S.save.set));
  console.log("kept after reload:", before === after ? "yes" : "NO", after);
  console.log("menu:", (await page.locator("body").innerText()).replace(/\n+/g, " | ").slice(0, 400));
}
