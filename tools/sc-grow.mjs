// Start a career and let the bot play to a given year; the save is written out for other scenarios.
export default async function ({ page }) {
  const years = +(process.env.YEARS || 10);
  const hub = process.env.HUB || "nyc";
  await page.evaluate(({ years, hub }) => {
    const c = window.__contrail;
    if (!c.S.save.career) c.startGame({ seed: 4242, mode: "career", diff: 1, name: "Contrail", color: "#c8402b", hub });
    else c.S.g = c.S.save.career;
    const t0 = performance.now();
    c.bot(years * 52);
    c.S.save.seen = Math.max(c.S.save.seen, c.S.g.era);
    console.log("bot ms", performance.now() - t0);
  }, { years, hub });
  const info = await page.evaluate(() => {
    const g = window.__contrail.S.g, me = g.airlines[0];
    return { year: 1955 + Math.floor(g.week / 52), planes: me.planes.length, routes: me.routes.length, cash: Math.round(me.cash), value: Math.round(me.value), over: g.over, rivals: g.airlines.filter((a) => a.alive).map((a) => a.name + ":" + a.planes.length + "p:" + Math.round(a.value / 1e6) + "M") };
  });
  console.log(JSON.stringify(info));
}
