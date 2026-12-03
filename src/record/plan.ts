// The airline autopilot of the recording mode: it builds and renews a network without a player.
// Pure simulation (no page, no map), so the same seed gives the same airline every time.
import { CITIES } from "../sim/cities";
import { PLANE, type PlaneType } from "../sim/planes";
import { baseDemand, dist } from "../sim/market";
import { Rng } from "../sim/rng";
import { baseCost, canFly, defaultLayout, findRoute, makePlane, onSale, openBase, openRoute, overhaul, player, routeGuess, sellPlane, setJob, tick } from "../sim/game";
import { resolveCard } from "../sim/events";
import { type Game, type Plane, type Route, yearOf } from "../sim/types";

export interface Added { plane: Plane; route: Route }

/** The types of the time that could fly between two cities. */
function typesFor(g: Game, a: number, b: number): PlaneType[] {
  return onSale(yearOf(g.week)).filter((t) => canFly(g, t, a, b) === "ok");
}

/** Chooses a new route from one of the airline's bases, with some luck in it. `near` keeps it in one region. */
export function pickRoute(g: Game, rng: Rng, opt: { near?: number; minKm?: number; maxKm?: number; from?: number } = {}): { a: number; b: number } | null {
  const me = player(g);
  const year = yearOf(g.week);
  const cands: { a: number; b: number; s: number }[] = [];
  const bases = opt.from !== undefined ? [opt.from] : me.bases;
  for (const base of bases) {
    for (let c = 0; c < CITIES.length; c++) {
      if (c === base || findRoute(me, base, c)) continue;
      const d = dist(base, c);
      if (d < (opt.minKm ?? 250) || d > (opt.maxKm ?? 99999)) continue;
      if (opt.near !== undefined && dist(opt.near, c) > 3800) continue;
      if (!typesFor(g, base, c).length) continue;
      const dem = baseDemand(base, c, year);
      cands.push({ a: base, b: c, s: (dem[0] + 2 * dem[1] + 3 * dem[2]) * Math.sqrt(d) * (0.55 + 0.9 * rng.next()) });
    }
  }
  if (!cands.length) return null;
  cands.sort((x, y) => y.s - x.s);
  const top = cands.slice(0, 10);
  return rng.pick(top);
}

/** The type of plane that earns most on a route, and how often it flies it. */
export function bestType(g: Game, a: number, b: number, plane?: Plane): { t: PlaneType; rt: number; profit: number } | null {
  const me = player(g);
  let best: { t: PlaneType; rt: number; profit: number } | null = null;
  for (const t of typesFor(g, a, b).sort((x, y) => y.from - x.from).slice(0, 6)) {
    const e = routeGuess(g, me, t, a, b, plane);
    if (e && (!best || e.profit > best.profit)) best = { t, rt: e.rt, profit: e.profit };
  }
  return best;
}

/** A new route with a new plane on it. `ready` weeks until the plane is in service. */
export function addService(g: Game, rng: Rng, opt: { near?: number; minKm?: number; maxKm?: number; from?: number; ready?: number; route?: { a: number; b: number } } = {}): Added | null {
  const me = player(g);
  for (let tries = 0; tries < 8; tries++) {
    const pick = opt.route ?? pickRoute(g, rng, opt);
    if (!pick) return null;
    const bt = bestType(g, pick.a, pick.b);
    if (!bt || bt.profit <= 0) {
      if (opt.route) return null;
      continue;
    }
    const res = openRoute(g, me, pick.a, pick.b, true);
    if (!res.ok || !res.route) return null;
    const year = yearOf(g.week);
    const p = makePlane(me, bt.t, g.week, g.week + (opt.ready ?? 1), true, defaultLayout(bt.t, year, 0.5));
    p.cond = 0.9;
    me.planes.push(p);
    setJob(g, me, p.id, res.route.id, bt.rt);
    return { plane: p, route: res.route };
  }
  return null;
}

/** A second base in a big city the airline already flies to, far from the others. */
export function addBase(g: Game): number | null {
  const me = player(g);
  let city = -1, top = 0;
  for (const r of me.routes) {
    for (const c of [r.a, r.b]) {
      if (me.bases.includes(c) || Math.min(...me.bases.map((b) => dist(b, c))) < 2200) continue;
      const d = r.last.dem[0] + r.last.dem[1] + r.last.dem[2] + CITIES[c].pop[1] * 3;
      if (d > top) { top = d; city = c; }
    }
  }
  if (city < 0) return null;
  return openBase(g, me, city).ok ? city : null;
}

/** What a manager does each week: overhauls, retires the oldest planes for new ones. */
export function upkeep(g: Game, rng: Rng): { renewed: number } {
  const me = player(g);
  while (g.cards.length) resolveCard(g, 0, 0);
  let renewed = 0;
  if (g.week % 8 === 3) {
    for (const p of me.planes.filter((x) => x.cond < 0.5 && x.ready <= g.week && x.down <= g.week).slice(0, 4)) overhaul(g, me, p.id);
  }
  if (g.week % 5 === 1) {
    const year = yearOf(g.week);
    // A plane whose type is long off the market gives way to the best one for the same route.
    const old = me.planes.find((p) => p.ready <= g.week && year > PLANE[p.t].to + 6 && p.jobs.length);
    if (old) {
      const r = me.routes.find((x) => x.id === old.jobs[0].r);
      sellPlane(g, me, old.id);
      if (r) {
        const bt = bestType(g, r.a, r.b);
        if (bt) {
          const p = makePlane(me, bt.t, g.week, g.week + 2, true, defaultLayout(bt.t, year, 0.5));
          me.planes.push(p);
          setJob(g, me, p.id, r.id, bt.rt);
          renewed++;
        }
      }
    }
  }
  void rng;
  return { renewed };
}

/** Builds a network of about `planes` planes in the game's present year, all in service. */
export function warmStart(g: Game, rng: Rng, planes: number, opt: { near?: number } = {}): void {
  const me = player(g);
  let guard = 0;
  while (me.planes.length < planes && guard++ < planes * 4) {
    // A second and third base once the first has a network of its own.
    if (me.bases.length < 3 && me.planes.length >= 14 * me.bases.length && planes > 40) addBase(g);
    addService(g, rng, { near: me.planes.length < 6 ? opt.near : undefined, ready: 0 });
    // Let the market settle now and then so that route numbers (and the rivals) are real.
    if (me.planes.length % 12 === 0 && me.planes.length) { tick(g); g.fx = []; }
  }
  for (let i = 0; i < 6; i++) { tick(g); g.fx = []; }
  void baseCost;
}
