// Time really runs: a new career at full speed for a while, overlays answered by hand, then reload and continue.
export default async function ({ page, shot }) {
  await page.getByRole("button", { name: /New career|Neue Karriere/ }).click();
  await page.getByText(/Show me how to play|Zeig mir, wie es geht/).click();
  await page.getByRole("button", { name: /Take off|Abheben/ }).click();
  await page.waitForTimeout(600);
  await page.evaluate(() => window.__contrail.bot(10, "careful"));
  await page.keyboard.press("3");
  const seen = [];
  let stops = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < Number(process.env.SECONDS || 40) * 1000) {
    await page.waitForTimeout(400);
    await page.evaluate(() => { const c = window.__contrail; if (!c.S.ui.overlays.length && !c.S.g.cards.length && c.S.g.week % 6 === 0) c.bot(1, "careful"); });
    const modal = page.locator(".veil .modal, .veil .era-card, .card-modal").first();
    if (await page.locator(".veil").count()) {
      const title = (await page.locator(".veil h2, .veil .big, .veil .era-year").first().textContent().catch(() => "?")) || "?";
      if (seen.length < 12) { seen.push(title.trim().slice(0, 30)); if (seen.length <= 4) await shot("live-" + seen.length); }
      const btn = page.locator(".veil button").last();
      await btn.click().catch(() => {});
      await page.waitForTimeout(250);
    }
    // The clock also stops for news like a delivered plane: carry on as a player would.
    if (!(await page.locator(".veil").count()) && await page.evaluate(() => window.__contrail.S.ui.paused)) { stops++; await page.keyboard.press("Space"); }
  }
  const a = await page.evaluate(() => { const c = window.__contrail, g = c.S.g, me = g.airlines[0]; return { week: g.week, year: 1955 + Math.floor(g.week / 52), planes: me.planes.length, routes: me.routes.length, cash: Math.round(me.cash), paused: c.S.ui.paused }; });
  console.log("after live run:", JSON.stringify(a), "| stops:", stops, "| overlays seen:", seen.join(" / "));
  await shot("live-end");
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await page.waitForTimeout(300);
  await page.reload();
  await page.waitForTimeout(800);
  await shot("live-reload");
  await page.getByRole("button", { name: /Continue|Weiter/ }).first().click();
  await page.waitForTimeout(600);
  const b = await page.evaluate(() => { const c = window.__contrail, g = c.S.g, me = g.airlines[0]; return { week: g.week, planes: me.planes.length, routes: me.routes.length, cash: Math.round(me.cash) }; });
  console.log("after reload:", JSON.stringify(b), b.week >= a.week - 5 && b.planes === a.planes ? "OK" : "LOST PROGRESS");
}
