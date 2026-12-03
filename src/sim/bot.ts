// A computer player that uses the same buttons as a person: for balance runs and tests.
import { CITIES } from "./cities";
import { priceLevel } from "./econ";
import { PLANE, listPrice, weeklyHours, type PlaneType } from "./planes";
import { baseDemand, dist, forecast, tripHours } from "./market";
import {
  borrow, canFly, closeRoute, creditLimit, findRoute, leaseRate, onSale, openRoute, orderPlane, player, repay, sellPlane, setJob,
  tick, defaultLayout, baseCost, openBase, overhaul, overhaulCost, routeGuess,
} from "./game";
export { routeGuess };
import { resolveCard } from "./events";
import { autoOpen, defaultAuto } from "./auto";
import { canFreight, convert, convertCost, freightDemand, suggestFreight, tonnesOf } from "./cargo";
import { type Airline, type Game, type Plane, type Route, yearOf } from "./types";

export type Style = "careful" | "greedy" | "idle" | "auto";

/** The fares that make the most of a route as it is now. */
export function tuneFares(g: Game, al: Airline, r: Route): void {
  for (let c = 0; c < 3; c++) {
    let best = r.fare[c], bp = -Infinity;
    for (let f = 0.5; f <= 2.01; f += 0.05) {
      r.fare[c] = f;
      const p = forecast(g, al, r).profit;
      if (p > bp) { bp = p; best = f; }
    }
    r.fare[c] = best;
  }
}

export function bestRouteFor(g: Game, al: Airline, t: PlaneType, plane?: Plane): { a: number; b: number; profit: number; rt: number } | null {
  const year = yearOf(g.week);
  let best: { a: number; b: number; profit: number; rt: number } | null = null;
  const cands: { a: number; b: number; s: number }[] = [];
  for (const base of al.bases) {
    for (let c = 0; c < CITIES.length; c++) {
      if (c === base || findRoute(al, base, c) || canFly(g, t, base, c) !== "ok") continue;
      const d = baseDemand(base, c, year);
      cands.push({ a: base, b: c, s: (d[0] + 2 * d[1] + 3 * d[2]) * Math.sqrt(dist(base, c)) });
    }
  }
  cands.sort((x, y) => y.s - x.s);
  for (const c of cands.slice(0, 14)) {
    const e = routeGuess(g, al, t, c.a, c.b, plane);
    if (e && (!best || e.profit > best.profit)) best = { a: c.a, b: c.b, profit: e.profit, rt: e.rt };
  }
  return best;
}

export function botStep(g: Game, style: Style): void {
  const me = player(g);
  while (g.cards.length) resolveCard(g, 0, 0);
  g.fx.length = 0;
  if (style === "idle") return;
  const year = yearOf(g.week);
  const pl = priceLevel(year);
  // "auto": grows like the greedy bot, and leaves the rest to the automation once it opens.
  if (style === "auto" && !g.auto && autoOpen(g)) g.auto = { ...defaultAuto(g), renew: true, assign: true, fares: true, reserve: 100_000 * pl };
  const hands = !(style === "auto" && g.auto);
  if (hands) handWork(g, me, pl);
  else {
    if (g.week % 4 === 0 && me.debt > 0 && me.cash > 300_000 * pl) repay(g, me, me.cash - 200_000 * pl);
    // What the automation found no work for is sold.
    if (g.week % 13 === 0) for (const p of [...me.planes]) if (!p.jobs.length && !p.rep && p.ready <= g.week - 8 && me.planes.length > 1) sellPlane(g, me, p.id);
  }
  growStep(g, me, style === "auto" ? "greedy" : style, year, pl);
}

function handWork(g: Game, me: Airline, pl: number): void {
  // Routes whose plane was sold are closed: a later plane may open them again.
  if (g.week % 8 === 5) {
    const flown = new Set<number>();
    for (const p of me.planes) for (const j of p.jobs) flown.add(j.r);
    for (const rt of [...me.routes]) if (!flown.has(rt.id) && g.week - rt.open > 12) closeRoute(g, me, rt.id);
  }
  // Tired planes go to the workshop, a few at a time.
  if (g.week % 8 === 3) {
    const tired = me.planes.filter((p) => p.cond < 0.45 && p.ready <= g.week && p.down <= g.week).sort((a, b) => a.cond - b.cond);
    for (const p of tired.slice(0, Math.max(1, Math.ceil(me.planes.length / 8)))) {
      if (me.cash > overhaulCost(g, p) * 6) overhaul(g, me, p.id);
    }
  }
  // Planes without work get the best route they can fly.
  for (const p of me.planes) {
    if (p.jobs.length || p.ready > g.week + 8) continue;
    const t = PLANE[p.t];
    const idea = bestRouteFor(g, me, t, p);
    if (idea && idea.profit > 0) {
      const r = openRoute(g, me, idea.a, idea.b);
      if (r.ok && r.route) {
        setJob(g, me, p.id, r.route.id, idea.rt);
        tuneFares(g, me, r.route);
      }
    } else if (p.ready <= g.week && g.week % 13 === 0 && me.planes.length > 1) sellPlane(g, me, p.id);
  }
  if (g.week % 4 === 0) {
    for (const r of me.routes) tuneFares(g, me, r);
    for (const r of [...me.routes]) {
      if (r.hist.length >= 6 && r.hist.slice(-6).every((x) => x < 0)) closeRoute(g, me, r.id);
    }
    for (const p of [...me.planes]) {
      const age = (g.week - p.born) / 52;
      if (p.fr ? age > 32 : age > 24) {
        if (me.planes.length > 1 && p.ready <= g.week) sellPlane(g, me, p.id);
      } else if (!p.fr && age > 17 && p.own && p.ready <= g.week && canFreight(PLANE[p.t]) && p.jobs.length && freightDemand(g, me.routes.find((r) => r.id === p.jobs[0].r)?.a ?? me.hub, me.routes.find((r) => r.id === p.jobs[0].r)?.b ?? me.hub) > tonnesOf(PLANE[p.t]) * 8 && me.cash > convertCost(g, p) * 4) {
        // A second life as a freighter, on the route it knows.
        convert(g, me, p.id);
      }
    }
    for (const r of me.routes) if (r.fw && r.fw.cap > 0) r.ff = suggestFreight(g, me, r);
    if (me.debt > 0 && me.cash > 300_000 * pl) repay(g, me, me.cash - 200_000 * pl);
  }
}

function growStep(g: Game, me: Airline, style: Style, year: number, pl: number): void {
  // Grow.
  const every = style === "greedy" ? 4 : 8;
  if (g.week % every !== 1) return;
  const waiting = me.planes.filter((p) => p.ready > g.week).length;
  if (waiting >= (style === "greedy" ? 3 : 1)) return;
  let best: { t: PlaneType; a: number; b: number; rt: number; score: number } | null = null;
  for (const t of onSale(year)) {
    const idea = bestRouteFor(g, me, t);
    if (!idea) continue;
    const score = idea.profit - leaseRate(g, t) * (style === "greedy" ? 1.05 : 1.25);
    if (!best || score > best.score) best = { t, a: idea.a, b: idea.b, rt: idea.rt, score };
  }
  if (!best || best.score <= 0) {
    // Nothing left to open from the bases it has: a new base where it already flies to.
    if (me.bases.length < 8 && me.planes.length >= 8 * me.bases.length) {
      let city = -1, top = 0;
      for (const r of me.routes) {
        for (const c of [r.a, r.b]) {
          if (me.bases.includes(c) || Math.min(...me.bases.map((b) => dist(b, c))) < 1500) continue;
          const d = r.last.dem[0] + r.last.dem[1] + r.last.dem[2];
          if (d > top) { top = d; city = c; }
        }
      }
      if (city >= 0 && me.cash > baseCost(g, city) * 3) openBase(g, me, city);
    }
    return;
  }
  const price = listPrice(best.t, year);
  const buffer = (style === "greedy" ? 60_000 : 200_000) * pl;
  let res;
  if (me.cash - buffer > price * 0.9) res = orderPlane(g, me, best.t.id, "buy");
  else if (style === "greedy" && me.cash < price * 0.3 && me.debt < creditLimit(g, me) * 0.7) {
    borrow(g, me, Math.min(creditLimit(g, me) * 0.7 - me.debt, price * 0.3));
    res = orderPlane(g, me, best.t.id, "lease");
  } else if (me.cash - buffer > leaseRate(g, best.t) * 20) res = orderPlane(g, me, best.t.id, "lease");
}

export function runBot(g: Game, style: Style, onYear?: (g: Game, year: number) => void, until = 9999): Game {
  let y = yearOf(g.week);
  while (!g.over && y < until) {
    botStep(g, style);
    tick(g);
    const ny = yearOf(g.week);
    if (ny !== y) {
      y = ny;
      onYear?.(g, ny);
    }
  }
  return g;
}
