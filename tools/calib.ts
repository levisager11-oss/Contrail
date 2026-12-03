// For every plane type: what it earns on a good route (the 4th best from a hub), and where the
// money goes. `npx tsx tools/calib.ts [type prefix] [hub]`
import { newGame, player, openRoute, defaultLayout, leaseRate } from "../src/sim/game";
import { forecast, dist, tripHours, airportClass, routeMoney, crewCost, TUNE } from "../src/sim/market";
import { CITIES } from "../src/sim/cities";
import { PLANES, weeklyHours, listPrice } from "../src/sim/planes";

interface Row { profit: number; rev: number; fuel: number; maint: number; fees: number; service: number; crew: number; lf: number; fare: number; city: string; rt: number }

function rows(year: number, hub: string, type: string): Row[] {
  const g = newGame({ seed: 3, mode: "sandbox", diff: 1, name: "X", color: "#000", hub, year, rivals: 0 });
  const me = player(g);
  const t = PLANES.find((p) => p.id === type)!;
  const p0 = me.planes[0];
  p0.t = type;
  p0.born = g.week;
  p0.cond = 1;
  p0.lay = defaultLayout(t, year);
  const out: Row[] = [];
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
    let best: Row | null = null;
    for (const rt of [rtMax, Math.ceil(rtMax * 0.6)]) {
      for (let f = 0.6; f < 2; f += 0.05) {
        p0.jobs = [{ r: r.route.id, rt }];
        r.route.fare = [f, f, f];
        const fc = forecast(g, me, r.route);
        const m = routeMoney(g, me, r.route, fc.week.pax, false);
        // Before head office and the plane's own cost; the whole crew is counted.
        const crew = crewCost(g, me, p0);
        const profit = m.rev - m.fuel - m.maint - m.fees - m.service - crew;
        if (!best || profit > best.profit) best = { profit, rev: m.rev, fuel: m.fuel, maint: m.maint, fees: m.fees, service: m.service, crew, lf: fc.lf, fare: f, city: c.name, rt };
      }
    }
    if (best) out.push(best);
    p0.jobs = [];
    me.routes.pop();
  }
  out.sort((a, b) => b.profit - a.profit);
  return out;
}
const only = process.argv[2] && process.argv[2] !== "-" ? process.argv[2] : "";
const hub = process.argv[3] || "nyc";
const k = (n: number) => (n / 1e3).toFixed(0).padStart(5) + "k";
const pc = (a: number, b: number) => ((100 * a) / b).toFixed(0).padStart(3) + "%";
console.log(`hub ${hub}, costs ${TUNE.costs}`);
console.log("id     year   price    lease |  4th-best route         rt fare  lf |    rev  fuel maint fees serv crew | before office+plane | after lease, 15% office | payback years");
for (const t of PLANES) {
  if (only && !t.id.startsWith(only)) continue;
  for (const year of [Math.max(1955, t.from + 1), Math.min(2039, Math.max(1955, t.from + 9))]) {
    if (year > t.to) continue;
    const list = rows(year, hub, t.id);
    const r = list[Math.min(3, list.length - 1)];
    if (!r) { console.log(t.id.padEnd(6), year, "no route"); continue; }
    const g = newGame({ seed: 3, mode: "sandbox", diff: 1, name: "X", color: "#000", hub, year, rivals: 0 });
    const lease = leaseRate(g, t);
    const price = listPrice(t, year);
    const net = r.profit - lease - r.rev * 0.15;
    const own = r.profit - r.rev * 0.15;
    console.log(`${t.id.padEnd(6)} ${year} ${k(price)} ${k(lease)} | ${r.city.padEnd(22).slice(0, 22)} ${String(r.rt).padStart(2)} ${r.fare.toFixed(2)} ${pc(r.lf, 1)} | ${k(r.rev)} ${pc(r.fuel, r.rev)} ${pc(r.maint, r.rev)} ${pc(r.fees, r.rev)} ${pc(r.service, r.rev)} ${pc(r.crew, r.rev)} | ${k(r.profit)} ${pc(r.profit, r.rev)} | ${k(net)} ${pc(net, r.rev)} | ${own > 0 ? (price / own / 52).toFixed(1) : "never"}`);
  }
}
