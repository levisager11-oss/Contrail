// What pays and what does not: the planners' and the accountant's view of an airline, for the advice the
// interface gives and for the guided first years. Nothing here changes the game.
import { priceLevel } from "./econ";
import { PLANE, type PlaneType } from "./planes";
import { TUNE, crewCost, forecast } from "./market";
import { canLease, canPay, creditLimit, defaultLayout, leaseRate, loanRate, newPrice, onSale, routeOf, seatsTotal, stationCosts } from "./game";
import { bestRouteFor, tuneFares } from "./bot";
import type { Airline, Game, Plane, Route } from "./types";
import { yearOf } from "./types";

/** Planes that are delivered (in the workshop or not). */
export const inService = (g: Game, al: Airline) => al.planes.filter((p) => p.ready <= g.week).length;

/** The fixed part of the office for a number of planes in service (what the week books besides the share of the ticket money). */
export const officeFixed = (g: Game, n: number) => priceLevel(yearOf(g.week)) * (150 + 350 * Math.pow(n, 1.2)) * TUNE.costs;

const ghost = (g: Game, t: PlaneType): Plane => ({ id: -9, t: t.id, born: g.week, cond: 1, own: true, lease: 0, leaseEnd: 0, lay: defaultLayout(t, yearOf(g.week)), cabin: g.week, jobs: [], ready: 0, down: 0, lastCheck: g.week, due: 0, out: 0 });

/** What a plane costs a week before a single flight: its crews' basic pay and, when leased, the lease. */
export function groundCost(g: Game, al: Airline, p: Plane): number {
  return crewCost(g, al, { ...p, jobs: [] }) + (p.own ? 0 : p.lease);
}

/** What one more plane of a type costs a week before it flies: crews on the ground, the bigger office, and the lease when leased. */
export function extraCost(g: Game, al: Airline, t: PlaneType, leased: boolean): number {
  const n = inService(g, al);
  return crewCost(g, al, ghost(g, t)) + officeFixed(g, n + 1) - officeFixed(g, n) + (leased ? leaseRate(g, t) : 0);
}

/** A plane's part of a route: the share of the route's seats it flies. */
function partOf(al: Airline, p: Plane, r: Route): number {
  let mine = 0, all = 0;
  for (const q of al.planes) {
    if (q.fr) continue;
    for (const j of q.jobs) if (j.r === r.id) {
      const s = seatsTotal(q) * j.rt;
      all += s;
      if (q === p) mine += s;
    }
  }
  return all > 0 ? mine / all : 0;
}

/**
 * What a plane brought last week after its own costs: its part of its routes' profit, less its crews'
 * pay on the ground, its lease and its share of the office. Null while it is on order, and for freighters.
 */
export function planeNet(g: Game, al: Airline, p: Plane): number | null {
  if (p.ready > g.week || p.fr) return null;
  let part = 0;
  for (const j of p.jobs) {
    const r = routeOf(al, j.r);
    if (r && r.last.legs > 0) part += (r.last.rev - r.last.cost) * partOf(al, p, r);
  }
  const n = inService(g, al);
  return part - groundCost(g, al, p) - officeFixed(g, n) / Math.max(1, n);
}

/** Last week's result, taken apart: what the routes brought and what the airline costs whatever it flies. */
export interface Ledger {
  routes: number;
  /** Crews' basic pay, paid whether the planes fly or not */
  ground: number;
  lease: number;
  office: number;
  /** Desks at the airports the airline serves, and further bases */
  desks: number;
  interest: number;
  /** New routes, workshops, repairs, freight, charters, events: what is left to make the sum */
  rest: number;
  net: number;
}
export function ledger(g: Game, al: Airline): Ledger {
  const net = al.p52.length ? al.p52[al.p52.length - 1] : 0;
  let routes = 0;
  for (const r of al.routes) if (r.last.legs > 0) routes += r.last.rev - r.last.cost;
  let ground = 0, lease = 0;
  for (const p of al.planes) {
    if (p.ready > g.week) continue;
    ground += crewCost(g, al, { ...p, jobs: [] });
    if (!p.own) lease += p.lease;
  }
  const office = officeFixed(g, inService(g, al));
  const desks = stationCosts(g, al);
  const rate = loanRate(g, al);
  const interest = (al.debt * rate) / 52 + (al.cash < 0 ? (-al.cash * (rate + 0.08)) / 52 : 0);
  const rest = net - (routes - ground - lease - office - desks - interest);
  return { routes, ground, lease, office, desks, interest, rest, net };
}

/** Weeks until the money (and the bank's credit) runs out at the pace of the last two months; null while the airline earns. */
export function runway(g: Game, al: Airline): number | null {
  const w = al.p52.slice(-8);
  if (w.length < 6) return null;
  // One-off costs (a new route's landing rights, a big check) are left out: the steady pace counts.
  const steady = [...w].sort((a, b) => a - b).slice(1);
  const avg = steady.reduce((s, x) => s + x, 0) / steady.length;
  if (avg >= 0) return null;
  const room = al.cash + Math.max(0, creditLimit(g, al) - al.debt);
  return Math.max(0, room / -avg);
}

/** The planners' idea for a plane type: its best new route from the bases, and what it would bring after its own costs. */
export interface Idea {
  t: PlaneType;
  a: number;
  b: number;
  rt: number;
  /** Before the plane's own costs (what a route's page shows) */
  profit: number;
  /** After crews on the ground, the bigger office and a lease */
  leased: number;
  /** The same, bought: no lease */
  owned: number;
}
export function ideaFor(g: Game, al: Airline, t: PlaneType, plane?: Plane): Idea | null {
  const best = bestRouteFor(g, al, t, plane);
  if (!best) return null;
  const extra = extraCost(g, al, t, false);
  return { t, a: best.a, b: best.b, rt: best.rt, profit: best.profit, leased: best.profit - extra - leaseRate(g, t), owned: best.profit - extra };
}

/** The planners' ideas for every type on sale (passenger planes; supersonic ones only once they pay). */
export function typeIdeas(g: Game, al: Airline): Idea[] {
  const out: Idea[] = [];
  for (const t of onSale(yearOf(g.week))) {
    const i = ideaFor(g, al, t);
    if (i) out.push(i);
  }
  return out;
}

/** The plane the planners would add now, and how: bought when the money allows it with some to spare, else leased. */
export interface Pick extends Idea {
  how: "buy" | "lease";
}
export function bestPick(g: Game, al: Airline, ideas = typeIdeas(g, al)): Pick | null {
  let best: Idea | null = null, top = 0;
  for (const i of ideas) {
    // Like the careful test player: a lease has to be earned with some room to spare.
    const score = i.leased - 0.25 * leaseRate(g, i.t);
    if (score > top) { top = score; best = i; }
  }
  if (!best) return null;
  const price = newPrice(g, best.t);
  const reserve = 150_000 * priceLevel(yearOf(g.week));
  const buy = al.cash - price >= reserve && canPay(g, al, price);
  if (!buy && !canLease(al)) return canPay(g, al, price) ? { ...best, how: "buy" } : null;
  return { ...best, how: buy ? "buy" : "lease" };
}

/** Why a route loses money, in one word the interface turns into advice. */
export type LossWhy = "empty" | "cheap" | "rivals" | "tired" | "costly";
export function lossWhy(g: Game, al: Airline, r: Route, w = r.last): LossWhy {
  const cap = w.cap[0] + w.cap[1] + w.cap[2], pax = w.pax[0] + w.pax[1] + w.pax[2], dem = w.dem[0] + w.dem[1] + w.dem[2];
  const lf = cap > 0 ? pax / cap : 0;
  const fare = cap > 0 ? (r.fare[0] * w.cap[0] + r.fare[1] * w.cap[1] + r.fare[2] * w.cap[2]) / cap : 1;
  if (lf < 0.55 && cap > dem * 0.8) return "empty";
  if (w.rivals > 0 && w.share < 0.4 && lf < 0.65) return "rivals";
  if (lf > 0.85 && fare < 0.95) return "cheap";
  if (al.planes.some((p) => p.cond < 0.5 && p.jobs.some((j) => j.r === r.id))) return "tired";
  return "costly";
}

export type Tip =
  | { k: "runway"; weeks: number }
  | { k: "lease"; plane: number; net: number }
  | { k: "loss"; route: number; profit: number; why: LossWhy }
  | { k: "idle"; plane: number }
  | { k: "worn"; n: number }
  | { k: "office"; routes: number; fixed: number }
  | { k: "fares"; gain: number }
  | { k: "grow"; pick: Pick };

export const tipTone = (t: Tip): "bad" | "warn" | "good" => (t.k === "runway" || t.k === "lease" ? "bad" : t.k === "grow" || t.k === "fares" ? "good" : "warn");

/** What fares the planners would set would add a week on all routes together (small networks only: it is worked out route by route). */
export function fareGain(g: Game, al: Airline): number {
  let gain = 0;
  for (const r of al.routes) {
    if (!al.planes.some((p) => p.jobs.some((j) => j.r === r.id))) continue;
    const old = r.fare;
    const before = forecast(g, al, r).profit;
    r.fare = [...old] as [number, number, number];
    tuneFares(g, al, r);
    gain += Math.max(0, forecast(g, al, r).profit - before);
    r.fare = old;
  }
  return gain;
}

/**
 * The advice for an airline right now, the most urgent first. `deep` adds the parts that take the
 * planners a moment (fares on every route, the next plane): the interface asks for them now and then.
 */
export function advise(g: Game, deep = true): Tip[] {
  const al = g.airlines[0];
  const out: Tip[] = [];
  const left = runway(g, al);
  if (left !== null && left < 52) out.push({ k: "runway", weeks: Math.round(left) });
  // Leased planes that do not earn their lease (once they have flown a while): the two worst.
  const leased: Tip[] = [];
  for (const p of al.planes) {
    if (p.own || p.fr || p.ready > g.week - 8 || !p.jobs.length) continue;
    const n = planeNet(g, al, p);
    if (n !== null && n < 0) leased.push({ k: "lease", plane: p.id, net: n });
  }
  out.push(...leased.sort((a, b) => (a as any).net - (b as any).net).slice(0, 2));
  // Routes in the red for the last two months (or the last weeks, for young ones).
  const losing = al.routes
    .filter((r) => r.last.legs > 0 && g.week - r.open >= 6 && r.last.rev - r.last.cost < 0 && (r.hist.length < 2 || r.hist.slice(-2).every((x) => x < 0)))
    .sort((a, b) => (a.last.rev - a.last.cost) - (b.last.rev - b.last.cost));
  for (const r of losing.slice(0, 2)) out.push({ k: "loss", route: r.id, profit: r.last.rev - r.last.cost, why: lossWhy(g, al, r) });
  const charter = new Set((g.ch ?? []).filter((c) => c.plane && c.to > g.week).map((c) => c.plane));
  // The idle plane that costs the most on the ground.
  const idle = al.planes.filter((p) => p.ready <= g.week && !p.jobs.length && !p.rep && !charter.has(p.id) && p.down <= g.week).sort((a, b) => groundCost(g, al, b) - groundCost(g, al, a));
  if (idle.length) out.push({ k: "idle", plane: idle[0].id });
  const worn = al.planes.filter((p) => p.ready <= g.week && p.down <= g.week && p.cond < 0.45).length;
  if (worn) out.push({ k: "worn", n: worn });
  const led = ledger(g, al);
  if (led.net < 0 && led.routes > 0 && inService(g, al) <= 2 && !out.some((t) => t.k === "idle")) out.push({ k: "office", routes: led.routes, fixed: led.ground + led.lease + led.office + led.desks });
  if (deep) out.push(...extraTips(g, out));
  return out;
}

/** The advice that takes the planners a moment: better fares on every route, and the next plane. */
export function extraTips(g: Game, quick: Tip[]): Tip[] {
  const al = g.airlines[0];
  const out: Tip[] = [];
  if (al.routes.length && al.routes.length <= 15) {
    const gain = fareGain(g, al);
    if (gain > 300 * priceLevel(yearOf(g.week))) out.push({ k: "fares", gain });
  }
  // The next plane only when every plane is busy and the money is fine.
  if (al.planes.length < 12 && !quick.some((t) => t.k === "runway" || t.k === "lease" || t.k === "idle") && al.planes.every((p) => p.ready <= g.week)) {
    const pick = bestPick(g, al);
    if (pick) out.push({ k: "grow", pick });
  }
  return out;
}

/** A used plane's prospects with the airline: its best route and what it would bring after its own costs. */
export function usedIdea(g: Game, al: Airline, u: { t: string; born: number; cond: number }): Idea | null {
  const t = PLANE[u.t];
  const p: Plane = { ...ghost(g, t), born: u.born, cond: u.cond };
  // The planners count it as one of the fleet while they look.
  al.planes.push(p);
  try {
    return ideaFor(g, al, t, p);
  } finally {
    al.planes.pop();
  }
}
