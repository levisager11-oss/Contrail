import { newGame, player, openRoute, setJob, stationCosts } from "../src/sim/game";
import { forecast, baseDemand, dist, tripHours, crewCost, TUNE } from "../src/sim/market";
import { CITY, CITIES } from "../src/sim/cities";
import { PLANE, weeklyHours, listPrice } from "../src/sim/planes";
import { refFare, priceLevel } from "../src/sim/econ";
import { weekOfYear } from "../src/sim/types";

const year = Number(process.argv[2] ?? 1955);
const hub = process.argv[3] ?? "zrh";
const type = process.argv[4] ?? "b21";
const g = newGame({ seed: 3, mode: "sandbox", diff: 1, name: "X", color: "#000", hub, year, rivals: 0 });
const me = player(g);
const t = PLANE[type];
me.planes[0].t = type; me.planes[0].born = g.week;
const rows: any[] = [];
for (const c of CITIES) {
  if (c.i === me.hub) continue;
  const d = dist(me.hub, c.i);
  if (d > t.range) continue;
  const dem = baseDemand(me.hub, c.i, year);
  const r = openRoute(g, me, me.hub, c.i, true);
  if (!r.ok || !r.route) continue;
  const rtMax = Math.floor(weeklyHours(t) / tripHours(t, d));
  if (rtMax < 1) { me.routes.pop(); continue; }
  let best: any = null;
  for (const rt of [rtMax, Math.ceil(rtMax / 2)]) for (let f = 0.6; f < 2; f += 0.1) {
    me.planes[0].jobs = [{ r: r.route.id, rt }];
    r.route.fare = [f, f, f];
    const fc = forecast(g, me, r.route);
    if (!best || fc.profit > best.profit) best = { city: c.name, d: Math.round(d), dem: Math.round(dem[0] + dem[1] + dem[2]), rt, f: f.toFixed(1), lf: fc.lf.toFixed(2), rev: Math.round(fc.week.rev), cost: Math.round(fc.week.cost), profit: Math.round(fc.profit), fare: Math.round(refFare(d, year) * f) };
  }
  rows.push(best);
  me.planes[0].jobs = [];
  me.routes.pop();
}
rows.sort((a, b) => b.profit - a.profit);
console.table(rows.slice(0, 12));
const pl = priceLevel(year);
console.log("fixed/wk: overhead", Math.round(pl * (500 + 520)), "crew full", Math.round(crewCost(g, me, { ...me.planes[0], jobs: [] } as any) / 0.35), "price", listPrice(t, year), "lease", Math.round(listPrice(t, year) * 0.0027));
