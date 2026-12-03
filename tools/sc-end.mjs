// The last screen of a career: load a late save (SAVE_IN), let the bot play to the end, look at the result.
export default async function ({ page, shot }) {
  await page.getByRole("button", { name: /Continue|Weiter/ }).first().click();
  await page.waitForTimeout(500);
  for (let i = 0; i < 12; i++) {
    const over = await page.evaluate(() => { const c = window.__contrail; c.live(52, "careful"); return !!c.S.g.over; });
    if (over) break;
  }
  await page.waitForTimeout(600);
  await shot("end");
  const txt = await page.locator(".veil").first().innerText().catch(() => "(no overlay)");
  console.log(txt.replace(/\n+/g, " | ").slice(0, 600));
}
