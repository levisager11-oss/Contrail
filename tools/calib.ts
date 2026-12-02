// For every plane type: what it earns on its best routes when it is new. `npx tsx tools/calib.ts`
import { newGame, player, openRoute, defaultLayout } from "../src/sim/game";
import { forecast, dist, tripHours, crewCost, airportClass } from "../src/sim/market";
import { CITIES } from "../src/sim/cities";
import { PLANES, weeklyHours, listPrice } from "../src/sim/planes";
import { priceLevel } from "../src/sim/econ";

const detail: number[][] = [];
function best(year: number, hub: string, type: string, n: number): number[] {
  detail.length = 0;
  const g = newGame({ seed: 3, mode: "sandbox", diff: 1, name: "X", color: "#000", hub, year, rivals: 0 });
  const me = player(g);
  const t = PLANES.find((p) => p.id === type)!;
  const p0 = me.planes[0];
  p0.t = type;
  p0.born = g.week;
  p0.cond = 1;
  p0.lay = defaultLayout(t, year);
  const out: number[] = [];
  const pl = priceLevel(year);
  for (const c of CITIES) {
    if (c.i === me.hub) continue;
    const d = dist(me.hub, c.i);
    if (d > t.range || airportClass(c, year) < t.size - 1) continue;
    const r = openRoute(g, me, me.hub, c.i, true);
    if (!r.ok || !r.route) continue;
    const rtMax = Math.floor(weeklyHours(t) / tripHours(t, d));
    if (rtMax < 1) {
      me.routes.pop();
      continue;
    }
    let b = -1e12, bs = 0, bu = 0;
    for (const rt of [rtMax, Math.ceil(rtMax * 0.6)]) {
      for (let f = 0.6; f < 2; f += 0.1) {
        p0.jobs = [{ r: r.route.id, rt }];
        r.route.fare = [f, f, f];
        const fc = forecast(g, me, r.route);
        const fixed = crewCost(g, me, p0) - fc.crew + pl * 520 + fc.week.rev * 0.07 + 120 * airportClass(c, year) * pl;
        if (fc.profit - fixed > b) {
          b = fc.profit - fixed;
          bs = fc.week.cost + crewCost(g, me, p0) - fc.crew;
          bu = fc.week.rev - (pl * 520 + fc.week.rev * 0.07 + 120 * airportClass(c, year) * pl);
        }
      }
    }
    out.push(b);
    detail.push([b, bs, bu]);
    p0.jobs = [];
    me.routes.pop();
  }
  out.sort((a, b) => b - a);
  return out.slice(0, n);
}
const only = process.argv[2];
console.log("id     year    price     nyc top/5th  lon        tyo        zrh        gru        sin");
for (const t of PLANES) {
  if (only && !t.id.startsWith(only)) continue;
  const year = Math.max(1955, t.from + 1);
  const price = listPrice(t, year);
  const rois: string[] = [];
  const need: number[] = [];
  for (const hub of ["nyc", "lon", "tyo", "zrh", "gru", "sin"]) {
    const b = best(year, hub, t.id, 5);
    if (!b.length) {
      rois.push("    -    ");
      continue;
    }
    const top = (b[0] * 52) / price, fifth = (b[Math.min(4, b.length - 1)] * 52) / price;
    rois.push(`${(top * 100).toFixed(0).padStart(4)}/${(fifth * 100).toFixed(0).padStart(4)}`);
    if (hub === "nyc" || hub === "lon") {
      detail.sort((x, y) => y[0] - x[0]);
      const d = detail[Math.min(2, detail.length - 1)];
      // factor on the scaled costs that would make the third-best route return 35% a year
      need.push((d[2] - (0.35 * price) / 52) / d[1]);
    }
  }
  console.log(`${t.id.padEnd(6)} ${String(year)} $${(price / 1e6).toFixed(2).padStart(7)}M  ${rois.join("  ")}  need ${need.map((x) => x.toFixed(2)).join(" ")}`);
}
