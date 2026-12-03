// How smooth the map is with a big network: frame times while time runs at full speed.
export default async function ({ page }) {
  await page.getByRole("button", { name: /Continue|Weiter/ }).first().click();
  await page.waitForTimeout(800);
  for (const rivals of [false, true]) {
    const r = await page.evaluate(async (rivals) => {
      const c = window.__contrail, m = window.__map;
      c.S.ui.rivalsOn = rivals; c.S.ui.sheet = null; c.S.ui.overlays = []; c.S.g.cards = []; c.S.ui.paused = false; c.S.ui.speed = 3;
      m.k = m.minK() * 1.5; m.dirty = true; c.emit();
      const times = [];
      let last = performance.now();
      const t0 = last;
      await new Promise((done) => {
        const f = (t) => { times.push(t - last); last = t; if (t - t0 < 5000) requestAnimationFrame(f); else done(); };
        requestAnimationFrame(f);
      });
      c.S.ui.paused = true; c.S.g.cards = []; c.S.ui.overlays = []; c.emit();
      times.sort((a, b) => a - b);
      const g = c.S.g;
      return { rivals, frames: times.length, median: +times[times.length >> 1].toFixed(1), p95: +times[Math.floor(times.length * 0.95)].toFixed(1), worst: +times[times.length - 1].toFixed(1), planes: g.airlines.reduce((s, a) => s + a.planes.length, 0), routes: g.airlines.reduce((s, a) => s + a.routes.length, 0) };
    }, rivals);
    console.log(JSON.stringify(r));
  }
}
