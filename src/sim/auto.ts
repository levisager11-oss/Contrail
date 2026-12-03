// Automation for big airlines: tools that do the routine work once a month, and managers for the regions.
// Each tool is a simple rule and a little worse than a careful person: it reacts monthly, managers cost a salary.
import { CITIES, REGION_NAMES, type Region } from "./cities";
import { priceLevel } from "./econ";
import { PLANE, type PlaneType } from "./planes";
import { baseDemand, dist, maxTrips } from "./market";
import {
  addNews, canFly, canLease, closeRoute, findRoute, leaseRate, newPrice, onSale, openRoute, orderPlane, orderSlots, overhaul, overhaulCost,
  pay, planeOf, routeGuess, routeOf, sellPlane, setJob, slotCost,
} from "./game";
import { tuneFares } from "./bot";
import { fitsCharter, freightDemand, takeCharter } from "./cargo";
import { type Airline, type Game, type Plane, type Route, monthOf, yearOf } from "./types";

/** 0 careful, 1 grow, 2 profit */
export type Brief = 0 | 1 | 2;
export interface Manager {
  brief: Brief;
  since: number;
}
export interface Auto {
  /** Renew the fleet: workshop below `cond`, replace planes older than `age` years */
  renew: boolean;
  cond: number;
  age: number;
  lease: boolean;
  assign: boolean;
  fares: boolean;
  /** Money that is never spent by the tools (dollars of the day) */
  reserve: number;
  mgr: Partial<Record<Region, Manager>>;
}

/** Planes the airline needs before the tools are handed over. */
export const AUTO_FROM = 10;
export const REGIONS = Object.keys(REGION_NAMES) as Region[];

export const defaultAuto = (g?: Game): Auto => ({
  renew: false, cond: 0.5, age: 20, lease: false, assign: false, fares: false,
  reserve: Math.round(300_000 * (g ? priceLevel(yearOf(g.week)) : 1)), mgr: {},
});
/** The game's automation settings (an older save has none yet). */
export function autoOf(g: Game): Auto {
  if (!g.auto || typeof g.auto !== "object") g.auto = defaultAuto(g);
  const a = g.auto, d = defaultAuto(g);
  for (const k of Object.keys(d) as (keyof Auto)[]) if (a[k] === undefined || a[k] === null) (a as any)[k] = d[k];
  return a;
}
export const autoOpen = (g: Game) => !!g.flags.autoOpen || g.airlines[0].planes.length >= AUTO_FROM;

/** The region a route belongs to: where both ends lie, or else where the home end of it lies. */
export function routeRegion(al: Airline, r: Route): Region {
  const A = CITIES[r.a], B = CITIES[r.b];
  if (A.region === B.region) return A.region;
  if (al.bases.includes(r.b) && !al.bases.includes(r.a)) return B.region;
  return A.region;
}
function planeRegion(al: Airline, p: Plane): Region | null {
  const r = p.jobs.length ? routeOf(al, p.jobs[0].r) : undefined;
  return r ? routeRegion(al, r) : null;
}

/** What a manager costs a week: a base pay and a small part of the ticket money of the region. */
export function salary(g: Game, al: Airline, reg: Region): number {
  let rev = 0;
  for (const r of al.routes) if (routeRegion(al, r) === reg) rev += r.last.rev;
  return priceLevel(yearOf(g.week)) * 600 + rev * 0.008;
}

interface Log { en: string[]; de: string[] }
const city = (i: number, de: boolean) => (de ? CITIES[i].de : CITIES[i].name);
const rname = (r: Route, de: boolean) => `${city(r.a, de)}–${city(r.b, de)}`;
const free = (g: Game, al: Airline, a: Auto, cost: number) => al.cash - cost >= a.reserve;

// ---------- The tools ----------

/** Tired planes to the workshop, a few at a time. */
export function toWorkshop(g: Game, al: Airline, a: Auto, planes: Plane[], cond: number): number {
  const tired = planes.filter((p) => p.cond < cond && p.ready <= g.week && p.down <= g.week).sort((x, y) => x.cond - y.cond);
  let n = 0;
  for (const p of tired.slice(0, 1 + Math.ceil(planes.length / 10))) {
    if (!free(g, al, a, overhaulCost(g, p))) break;
    if (overhaul(g, al, p.id).ok) n++;
  }
  return n;
}

/** The newest type of the same size that can fly everything the old plane flies. */
export function successor(g: Game, al: Airline, p: Plane): PlaneType | null {
  const old = PLANE[p.t];
  const year = yearOf(g.week);
  const ok = onSale(year).filter((t) => t.size === old.size && t.kind !== "sst" && t.id !== old.id && t.from > old.from && p.jobs.every((j) => {
    const r = routeOf(al, j.r);
    return !r || canFly(g, t, r.a, r.b) === "ok";
  }));
  ok.sort((x, y) => y.from - x.from || y.seats - x.seats);
  return ok[0] ?? null;
}

/** Orders new planes for old ones; the old one flies on until the new one takes over its routes. */
export function renewOld(g: Game, al: Airline, a: Auto, planes: Plane[], age: number, lease: boolean, log: Log): number {
  const ordered = new Set(al.planes.filter((p) => p.rep).map((p) => p.rep));
  const old = planes.filter((p) => p.ready <= g.week && !ordered.has(p.id) && (g.week - p.born) / 52 >= age).sort((x, y) => x.born - y.born);
  let n = 0;
  for (const p of old.slice(0, 1 + Math.floor(al.planes.length / 25))) {
    const t = successor(g, al, p);
    if (!t) continue;
    let how: "buy" | "lease" = lease && canLease(al) ? "lease" : "buy";
    const cost = how === "buy" ? newPrice(g, t) : leaseRate(g, t) * 8;
    if (!free(g, al, a, cost)) break;
    if (how === "buy" && al.planes.filter((x) => x.own && x.ready > g.week).length >= orderSlots(g, al)) break;
    const res = orderPlane(g, al, t.id, how, { ...p.lay });
    if (!res.ok || !res.plane) continue;
    res.plane.rep = p.id;
    n++;
    log.en.push(`ordered a ${t.name} to replace the old ${PLANE[p.t].name} (no. ${p.id})`);
    log.de.push(`eine ${t.name} als Ersatz für die alte ${PLANE[p.t].name} (Nr. ${p.id}) bestellt`);
  }
  return n;
}

/** A new plane that replaces an old one takes over its routes as soon as it is there; the old one is sold. */
export function handOver(g: Game, al: Airline): void {
  for (const p of al.planes) {
    if (!p.rep || p.ready > g.week) continue;
    const old = planeOf(al, p.rep);
    delete p.rep;
    if (!old) continue;
    for (const j of old.jobs) setJob(g, al, p.id, j.r, j.rt);
    const t = PLANE[old.t];
    const res = sellPlane(g, al, old.id);
    if (res.ok && al.id === 0) addNews(g, "plane", `Automation: the new ${PLANE[p.t].name} (no. ${p.id}) has taken over from the old ${t.name}, which was sold.`, `Automatik: Die neue ${PLANE[p.t].name} (Nr. ${p.id}) hat die Strecken der alten ${t.name} übernommen, die verkauft wurde.`);
  }
}

/** The best new route for a plane, from the airline's bases (or, for a manager, from any city it serves in the region). */
export function bestNewRoute(g: Game, al: Airline, p: Plane, reg: Region | null): { a: number; b: number; profit: number; rt: number } | null {
  const t = PLANE[p.t];
  const year = yearOf(g.week);
  const from = new Set(al.bases);
  if (reg) for (const r of al.routes) for (const c of [r.a, r.b]) if (CITIES[c].region === reg) from.add(c);
  const cands: { a: number; b: number; s: number }[] = [];
  for (const o of from) {
    for (let c = 0; c < CITIES.length; c++) {
      if (c === o || findRoute(al, o, c) || canFly(g, t, o, c) !== "ok") continue;
      if (reg && (CITIES[c].region !== reg || CITIES[o].region !== reg) && !(al.bases.includes(o) && CITIES[c].region === reg)) continue;
      const d = baseDemand(o, c, year);
      cands.push({ a: o, b: c, s: (d[0] + 2 * d[1] + 3 * d[2]) * Math.sqrt(dist(o, c)) });
    }
  }
  cands.sort((x, y) => y.s - x.s);
  let best: { a: number; b: number; profit: number; rt: number } | null = null;
  for (const c of cands.slice(0, 12)) {
    const e = routeGuess(g, al, t, c.a, c.b, p);
    if (e && (!best || e.profit > best.profit)) best = { a: c.a, b: c.b, profit: e.profit, rt: e.rt };
  }
  return best;
}

const lfOf = (r: Route) => {
  const cap = r.last.cap[0] + r.last.cap[1] + r.last.cap[2];
  return cap > 0 ? (r.last.pax[0] + r.last.pax[1] + r.last.pax[2]) / cap : -1;
};

/** Free planes go where they earn most; flights a week follow how full the planes are. */
export function assignPlanes(g: Game, al: Airline, a: Auto, planes: Plane[], reg: Region | null, log: Log): number {
  let n = 0;
  // Planes leave routes that lost money six months in a row; the route closes.
  if (!reg) {
    const mine = new Set(planes.flatMap((p) => p.jobs.map((j) => j.r)));
    for (const r of [...al.routes]) {
      if (!mine.has(r.id) || r.hist.length < 6 || g.week - r.open < 40 || !r.hist.slice(-6).every((x) => x < 0)) continue;
      if (closeRoute(g, al, r.id).ok) {
        log.en.push(`closed ${rname(r, false)} after six months of losses`);
        log.de.push(`${rname(r, true)} nach sechs Verlustmonaten geschlossen`);
      }
    }
  }
  const idle = planes.filter((p) => p.ready <= g.week && p.down <= g.week && !p.jobs.length && !p.rep);
  for (const p of idle) {
    const t = PLANE[p.t];
    if ((g.ch ?? []).some((c) => c.plane === p.id)) continue;
    // A freighter goes where most freight waits.
    if (p.fr) {
      let best: Route | null = null, room = 0;
      for (const r of al.routes) {
        if ((reg && routeRegion(al, r) !== reg) || canFly(g, t, r.a, r.b) !== "ok") continue;
        const left = freightDemand(g, r.a, r.b) - (r.fw?.cap ?? 0);
        if (left > room) { room = left; best = r; }
      }
      if (best && setJob(g, al, p.id, best.id, Math.max(1, Math.round(maxTrips(al, p, best.dist) * 0.7))).ok) {
        n++;
        log.en.push(`put freighter no. ${p.id} on ${rname(best, false)}`);
        log.de.push(`Frachter Nr. ${p.id} auf ${rname(best, true)} gesetzt`);
      }
      continue;
    }
    // More flights where planes are full …
    let full: Route | null = null, top = 0.88;
    for (const r of al.routes) {
      if (reg && routeRegion(al, r) !== reg) continue;
      const lf = lfOf(r);
      if (lf > top && canFly(g, t, r.a, r.b) === "ok") { top = lf; full = r; }
    }
    // A route of its own that no plane flies any more comes first.
    if (!full) {
      const flown = new Set(al.planes.flatMap((x) => x.jobs.map((j) => j.r)));
      let dem = 0;
      for (const r of al.routes) {
        if (flown.has(r.id) || (reg && routeRegion(al, r) !== reg) || canFly(g, t, r.a, r.b) !== "ok") continue;
        const d = r.last.dem[0] + r.last.dem[1] + r.last.dem[2];
        if (d > dem) { dem = d; full = r; }
      }
    }
    if (full) {
      const rt = Math.max(1, Math.round(maxTrips(al, p, full.dist) * 0.7));
      if (setJob(g, al, p.id, full.id, rt).ok) {
        n++;
        log.en.push(`put no. ${p.id} on ${rname(full, false)}`);
        log.de.push(`Nr. ${p.id} auf ${rname(full, true)} gesetzt`);
        continue;
      }
    }
    // … or a new route, or else a charter.
    const idea = bestNewRoute(g, al, p, reg);
    if (!idea || idea.profit <= 0) {
      const c = al.id === 0 ? (g.ch ?? []).filter((x) => !x.plane && x.until > g.week && fitsCharter(p, x)).sort((x, y) => y.pay - x.pay)[0] : undefined;
      if (c && takeCharter(g, c.id, p.id).ok) {
        n++;
        log.en.push(`gave no. ${p.id} the charter to ${city(c.b, false)}`);
        log.de.push(`Nr. ${p.id} den Charter nach ${city(c.b, true)} gegeben`);
      }
      continue;
    }
    if (!free(g, al, a, slotCost(g, al, idea.a) + slotCost(g, al, idea.b))) continue;
    const res = openRoute(g, al, idea.a, idea.b);
    if (!res.ok || !res.route) continue;
    setJob(g, al, p.id, res.route.id, idea.rt);
    tuneFares(g, al, res.route);
    n++;
    log.en.push(`opened ${rname(res.route, false)} with no. ${p.id}`);
    log.de.push(`${rname(res.route, true)} mit Nr. ${p.id} eröffnet`);
  }
  // Flights a week: one more where planes are full, one less where they fly half empty.
  for (const p of planes) {
    if (p.ready > g.week || p.jobs.length !== 1) continue;
    const r = routeOf(al, p.jobs[0].r);
    if (!r) continue;
    const lf = lfOf(r);
    if (lf < 0) continue;
    if (lf > 0.88 && p.jobs[0].rt < maxTrips(al, p, r.dist, r.id)) p.jobs[0].rt++;
    else if (lf < 0.5 && p.jobs[0].rt > 1) p.jobs[0].rt--;
  }
  return n;
}

/** Fares follow demand, fuel and the rivals: what the forecast says pays best. */
export function retuneFares(g: Game, al: Airline, routes: Route[]): number {
  for (const r of routes) tuneFares(g, al, r);
  return routes.length;
}

// ---------- Managers ----------

const BRIEF_COND = [0.55, 0.45, 0.4];
const BRIEF_AGE = [18, 21, 24];
const BRIEF_SPEND = [0, 0.1, 0.04];

function manage(g: Game, al: Airline, a: Auto, reg: Region, m: Manager, log: Log): void {
  const routes = al.routes.filter((r) => routeRegion(al, r) === reg);
  const planes = al.planes.filter((p) => planeRegion(al, p) === reg);
  // Routes that keep losing money go: a careful manager waits less, a growing one longer.
  const months = [4, 6, 3][m.brief];
  for (const r of routes) {
    const h = r.hist.slice(-months);
    if (h.length < months || g.week - r.open < 26) continue;
    const bad = m.brief === 2 ? h.reduce((s, x) => s + x, 0) < 0 : h.every((x) => x < 0);
    if (bad && closeRoute(g, al, r.id).ok) {
      log.en.push(`closed ${rname(r, false)}`);
      log.de.push(`${rname(r, true)} geschlossen`);
    }
  }
  toWorkshop(g, al, a, planes, BRIEF_COND[m.brief]);
  renewOld(g, al, a, planes, BRIEF_AGE[m.brief], m.brief === 1, log);
  // The planes that lost their route, and planes nobody uses, are put to work in the region.
  const idle = al.planes.filter((p) => !p.jobs.length && p.ready <= g.week && !p.rep);
  assignPlanes(g, al, a, [...planes, ...idle], reg, log);
  retuneFares(g, al, al.routes.filter((r) => routeRegion(al, r) === reg));
  // Growing: one new plane a month for the best new route, within the budget.
  const spend = BRIEF_SPEND[m.brief] * Math.max(0, al.cash - a.reserve);
  if (spend > 0 && !al.planes.some((p) => p.ready > g.week && p.mgr === reg)) {
    const year = yearOf(g.week);
    let best: { t: PlaneType; score: number } | null = null;
    for (const t of onSale(year)) {
      if (t.kind === "sst") continue;
      const fake: Plane = { id: -1, t: t.id, born: g.week, cond: 1, own: true, lease: 0, leaseEnd: 0, lay: { b: 0, f: 0 }, cabin: g.week, jobs: [], ready: 0, down: 0, lastCheck: g.week, due: 0, out: 0 };
      const idea = bestNewRoute(g, al, fake, reg);
      if (!idea) continue;
      const score = idea.profit - leaseRate(g, t) * 1.3;
      if (score > 0 && (!best || score > best.score)) best = { t, score };
    }
    if (best) {
      const how = canLease(al) && m.brief === 1 ? "lease" : "buy";
      const cost = how === "buy" ? newPrice(g, best.t) : leaseRate(g, best.t) * 8;
      if (cost <= spend && free(g, al, a, cost)) {
        const res = orderPlane(g, al, best.t.id, how);
        if (res.ok && res.plane) {
          res.plane.mgr = reg;
          log.en.push(`${how === "buy" ? "bought" : "leased"} a ${best.t.name}`);
          log.de.push(`eine ${best.t.name} ${how === "buy" ? "gekauft" : "geleast"}`);
        }
      }
    }
  }
  // Profit first: a plane that found no work for two months is sold.
  if (m.brief === 2) {
    for (const p of [...al.planes]) {
      if (!p.jobs.length && !p.rep && p.ready <= g.week - 9 && p.mgr === reg) {
        const t = PLANE[p.t];
        if (sellPlane(g, al, p.id).ok) {
          log.en.push(`sold an idle ${t.name}`);
          log.de.push(`eine unbenutzte ${t.name} verkauft`);
        }
      }
    }
  }
  for (const p of al.planes) if (p.mgr === reg && p.jobs.length && p.ready <= g.week) delete p.mgr;
}

export function hire(g: Game, reg: Region, brief: Brief): void {
  const a = autoOf(g);
  const had = a.mgr[reg];
  a.mgr[reg] = { brief, since: had?.since ?? g.week };
}
export function fire(g: Game, reg: Region): void {
  delete autoOf(g).mgr[reg];
}

// ---------- Every week ----------

/** Runs the automation for the player: salaries and hand-overs every week, the tools once a month. */
export function runAuto(g: Game): void {
  const al = g.airlines[0];
  if (!al || !al.alive) return;
  if (!g.flags.autoOpen && al.planes.length >= AUTO_FROM) g.flags.autoOpen = g.week;
  if (!g.auto) return;
  const a = autoOf(g);
  handOver(g, al);
  const regs = REGIONS.filter((r) => a.mgr[r]);
  for (const r of regs) pay(g, al, salary(g, al, r), "overhead");
  // Once a month (the first week of a month).
  if (monthOf(g.week) === monthOf(g.week - 1)) return;
  const managed = (p: Plane) => {
    const r = planeRegion(al, p);
    return !!r && !!a.mgr[r];
  };
  const log: Log = { en: [], de: [] };
  const mine = al.planes.filter((p) => !managed(p));
  if (a.renew) {
    const w = toWorkshop(g, al, a, mine, a.cond);
    if (w) {
      log.en.push(`sent ${w} plane${w > 1 ? "s" : ""} to the workshop`);
      log.de.push(`${w} Flugzeug${w > 1 ? "e" : ""} in die Werft geschickt`);
    }
    renewOld(g, al, a, mine, a.age, a.lease, log);
  }
  if (a.assign) assignPlanes(g, al, a, mine, null, log);
  if (a.fares) {
    const n = retuneFares(g, al, al.routes.filter((r) => !a.mgr[routeRegion(al, r)]));
    if (n) {
      log.en.push(`set new fares on ${n} route${n > 1 ? "s" : ""}`);
      log.de.push(`neue Preise auf ${n} Strecke${n > 1 ? "n" : ""} gesetzt`);
    }
  }
  if (log.en.length) addNews(g, "plane", `Automation: ${log.en.join(", ")}.`, `Automatik: ${log.de.join(", ")}.`);
  for (const r of regs) {
    const l: Log = { en: [], de: [] };
    manage(g, al, a, r, a.mgr[r]!, l);
    if (l.en.length) addNews(g, "plane", `Your manager for ${REGION_NAMES[r][0]}: ${l.en.join(", ")}.`, `Deine Leitung für ${REGION_NAMES[r][1]}: ${l.de.join(", ")}.`);
  }
}
