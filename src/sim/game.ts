// The game itself: starting one, what a player (or a rival) can do, and what happens every week.
import { CITIES, CITY } from "./cities";
import { baseRate, END_YEAR, eraOf, fuelBase, priceLevel } from "./econ";
import { Rng } from "./rng";
import { PLANE, PLANES, listPrice, seatsOf, weeklyHours, type Layout, type PlaneType } from "./planes";
import { HARD_RULES, airportClass, crewCost, dist, fits, forecast, headOffice, maxTrips, planeAge, runMarkets, tripHours, TUNE, weekRevenue } from "./market";
import {
  type Airline, type Card, type Difficulty, type Game, type Mode, type News, type Options, type Period, type Plane, type Route,
  emptyCosts, emptyWeek, monthOf, sumCosts, weekOfYear, woy, yearOf,
} from "./types";
import { runEvents, startStory } from "./events";
import { initRivals, runRivals } from "./rivals";
import { runAuto } from "./auto";
import { runCargo, runCharters } from "./cargo";
import { checkGoals } from "./goals";

export const SAVE_VERSION = 1;
/** The generation of new careers and sandboxes (see `Game.gen`). */
export const GEN = 2;

export interface NewGame {
  seed: number;
  mode: Mode;
  diff: Difficulty;
  name: string;
  code?: string;
  color: string;
  color2?: string;
  hub: string;
  year?: number;
  cash?: number;
  /** Tests only: start a game the way games were before version 2.0 (no generation), and a hard one as before version 1.4 (no rules marker). */
  oldRules?: boolean;
  rivals?: number;
  events?: boolean;
  rich?: boolean;
  day?: string;
  years?: number;
}

export function rng(g: Game): Rng {
  const r = new Rng(g.rs);
  // The state is written back by whoever asked: see `withRng`.
  return r;
}
/** Runs something with the game's random numbers and keeps their state. */
export function withRng<T>(g: Game, fn: (r: Rng) => T): T {
  const r = new Rng(g.rs);
  const out = fn(r);
  g.rs = r.s;
  return out;
}

const newPeriod = (m: number): Period => ({ m, rev: 0, costs: emptyCosts(), profit: 0, cash: 0, value: 0, pax: 0, lf: 0 });

export function makeAirline(id: number, name: string, code: string, color: string, color2: string, hub: number, cash: number): Airline {
  return {
    id, name, code, color, color2, hub, bases: [hub], cash, debt: 0, rep: 50, planes: [], routes: [], nextId: 1, maint: 1, wage: 1,
    fuelDeal: null, ai: null, alive: true, gone: 0, pct: 1, cur: newPeriod(0), months: [], years: [], yRev: 0, yProfit: 0, yPax: 0, totPax: 0,
    p52: [], wkAcc: 0, value: cash, redWeeks: 0, rescued: false, lossYears: 0,
  };
}

export function defaultLayout(t: PlaneType, year: number, premium = 0): Layout {
  if (t.size <= 1 && t.kind !== "regional") return { b: 0, f: premium > 0.5 ? 0.1 : 0 };
  if (year < 1975) return { b: 0, f: 0.1 + 0.1 * premium };
  if (t.range < 4500) return { b: 0.08 + 0.12 * premium, f: 0 };
  return { b: 0.14 + 0.12 * premium, f: 0.03 + 0.05 * premium };
}

export function makePlane(al: Airline, t: PlaneType, born: number, now: number, own: boolean, lay: Layout): Plane {
  return { id: al.nextId++, t: t.id, born, cond: 1, own, lease: 0, leaseEnd: 0, lay, cabin: born, jobs: [], ready: now, down: 0, lastCheck: born, due: 0, out: 0 };
}

/** The best small plane to begin with in a given year. */
export function starterType(year: number): PlaneType {
  const ok = PLANES.filter((p) => p.from <= year - 3 && p.to >= year - 12 && p.size <= 1 && p.kind !== "sst");
  ok.sort((a, b) => b.from - a.from);
  return ok[0] ?? PLANE.b21;
}

export function newGame(o: NewGame): Game {
  const year = o.year ?? 1955;
  const start = weekOfYear(year);
  const pl = priceLevel(year);
  const cash = o.cash ?? [700_000, 450_000, 300_000][o.diff] * pl;
  const hub = CITY[o.hub]?.i ?? 0;
  const g: Game = {
    v: SAVE_VERSION, seed: o.seed, rs: o.seed >>> 0 || 1, week: start, start,
    end: o.years ? start + o.years * 52 : weekOfYear(END_YEAR + 1),
    mode: o.mode, diff: o.diff,
    opt: { rivals: o.rivals ?? [3, 4, 5][o.diff], events: o.events ?? true, rich: !!o.rich },
    day: o.day ?? "", airlines: [], mods: [], fuel: fuelBase(year), fuelDrift: 0, carbon: 0, open: year >= 1979,
    news: [], cards: [], used: [], usedId: 1, flags: {}, plan: [], era: eraOf(year), over: null, fx: [], tutorial: 0, best: 0, lastActive: 0,
  };
  // New hard careers play on the tighter market; games started before keep theirs (see `tightMarket`).
  if (o.diff === 2 && o.mode !== "daily" && !o.oldRules) g.rules = HARD_RULES;
  // New careers and sandboxes get the smoother first years; the daily challenge stays as it always was.
  if (o.mode !== "daily" && !o.oldRules) g.gen = GEN;
  const me = makeAirline(0, o.name || "Contrail", (o.code || o.name || "CT").replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "CT", o.color, o.color2 ?? "#ffffff", hub, cash);
  const st = starterType(year);
  const first = makePlane(me, st, start - 52 * Math.min(4, Math.max(2, year - st.from)), start, true, defaultLayout(st, year));
  first.cond = 0.82;
  first.cabin = start;
  first.lastCheck = start - 52 * 2;
  me.planes.push(first);
  g.airlines.push(me);
  initRivals(g);
  fitStarter(g, me, first, year, start);
  refreshUsed(g, true);
  if (g.opt.events) startStory(g);
  for (const al of g.airlines) al.value = companyValue(g, al);
  return g;
}

/** What a plane of a type could do from the home city: the best week's earnings on one new route (before its own cost), and on how many of the cities in reach it would earn at all. */
function fromHome(g: Game, me: Airline, t: PlaneType, plane?: Plane): { best: number; share: number } {
  let best = -Infinity, n = 0, plus = 0;
  for (let c = 0; c < CITIES.length; c++) {
    if (c === me.hub || canFly(g, t, me.hub, c) !== "ok") continue;
    const e = routeGuess(g, me, t, me.hub, c, plane);
    if (!e) continue;
    n++;
    if (e.profit > 0) plus++;
    if (e.profit > best) best = e.profit;
  }
  return { best, share: n ? plus / n : 0 };
}

/**
 * The first plane has to be able to earn its keep from home, and on more than one lucky route. In some
 * years the smallest type cannot (an old turboprop against the jets of 1970): then the airline starts
 * with the cheapest type that can.
 */
function fitStarter(g: Game, me: Airline, first: Plane, year: number, start: number): void {
  const good = (t: PlaneType, v: { best: number; share: number }) => v.best > 0.6 * leaseRate(g, t) && v.share >= 0.4;
  const now = fromHome(g, me, PLANE[first.t], first);
  if (good(PLANE[first.t], now)) return;
  const types = PLANES.filter((p) => p.from <= year - 1 && p.to >= year - 6 && p.kind !== "sst" && p.id !== first.t).sort((a, b) => listPrice(a, year) - listPrice(b, year)).slice(0, 8);
  let pick: PlaneType | null = null, top = now.share + (now.best > 0 ? 0.001 : 0);
  for (const t of types) {
    const v = fromHome(g, me, t);
    if (good(t, v)) { pick = t; break; }
    if (v.best > 0 && v.share > top) { top = v.share; pick = t; }
  }
  if (!pick) return;
  first.t = pick.id;
  first.born = start - 52 * Math.min(4, Math.max(2, year - pick.from));
  first.lay = defaultLayout(pick, year);
}

/**
 * What one plane of a type would earn in a week on a route it does not fly yet (before the plane's own
 * cost): the best of a few fares and flight counts, the way the planners would set it up.
 */
export function routeGuess(g: Game, al: Airline, t: PlaneType, a: number, b: number, plane?: Plane): { profit: number; rt: number; fare: number } | null {
  const year = yearOf(g.week);
  const [x, y] = a < b ? [a, b] : [b, a];
  const route: Route = { id: -1, a: x, b: y, dist: dist(x, y), fare: [1, 1, 1], open: g.week, last: { dem: [0, 0, 0], pax: [0, 0, 0], cap: [0, 0, 0], legs: 0, rev: 0, cost: 0, share: 0, rivals: 0 }, hist: [], acc: 0, sub: 0, subEnd: 0 };
  const p: Plane = plane ?? { id: -1, t: t.id, born: g.week, cond: 1, own: true, lease: 0, leaseEnd: 0, lay: defaultLayout(t, year), cabin: g.week, jobs: [], ready: 0, down: 0, lastCheck: g.week, due: 0, out: 0 };
  const rtMax = Math.floor(weeklyHours(t) / tripHours(t, route.dist));
  if (rtMax < 1) return null;
  let best: { profit: number; rt: number; fare: number } | null = null;
  const old = p.jobs;
  al.routes.push(route);
  if (!plane) al.planes.push(p);
  for (const rt of [rtMax, Math.max(1, Math.round(rtMax * 0.6))]) {
    p.jobs = [{ r: -1, rt }];
    for (const f of [0.8, 1, 1.25]) {
      route.fare = [f, f, f];
      const pr = forecast(g, al, route).profit;
      if (!best || pr > best.profit) best = { profit: pr, rt, fare: f };
    }
  }
  p.jobs = old;
  al.routes.pop();
  if (!plane) al.planes.pop();
  return best;
}

// ---------- Looking things up ----------

export const player = (g: Game) => g.airlines[0];
export const routeOf = (al: Airline, id: number) => al.routes.find((r) => r.id === id);
export const planeOf = (al: Airline, id: number) => al.planes.find((p) => p.id === id);
export const findRoute = (al: Airline, a: number, b: number) => al.routes.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a));

export function planeValue(g: Game, p: Plane): number {
  const t = PLANE[p.t];
  const year = yearOf(g.week);
  const age = planeAge(g, p);
  const old = year > t.to + 8 ? 0.75 : 1;
  return listPrice(t, year) * Math.pow(Math.max(0.05, 1 - age / 27), 1.25) * (0.55 + 0.45 * p.cond) * old;
}
export function fleetValue(g: Game, al: Airline): number {
  let v = 0;
  for (const p of al.planes) if (p.own) v += planeValue(g, p) - p.due;
  return v;
}
export const profit52 = (al: Airline) => al.p52.reduce((s, x) => s + x, 0) * (al.p52.length ? 52 / Math.max(13, al.p52.length) : 0);

/** What the company is worth: its planes, its money, minus its debts, plus five years of profit. */
export function companyValue(g: Game, al: Airline): number {
  return Math.max(0, fleetValue(g, al) + al.cash - al.debt + 5 * Math.max(0, profit52(al)));
}
export function valueParts(g: Game, al: Airline) {
  return { fleet: fleetValue(g, al), cash: al.cash, debt: al.debt, profit: 5 * Math.max(0, profit52(al)) };
}
/** The score: what the founder's part of the company is worth, in thousands. */
export const scoreOf = (g: Game) => Math.round((player(g).value * player(g).pct) / 1000);

export function creditLimit(g: Game, al: Airline): number {
  const pl = priceLevel(yearOf(g.week));
  return Math.max(250_000 * pl, 0.55 * fleetValue(g, al) + 1.2 * Math.max(0, profit52(al)) + 150_000 * pl);
}
export function loanRate(g: Game, al: Airline): number {
  const lim = creditLimit(g, al);
  const use = lim > 0 ? Math.min(1.5, al.debt / lim) : 1;
  return baseRate(yearOf(g.week)) + 0.015 + 0.06 * use * use + (g.diff === 2 ? 0.01 : 0);
}

export function slotCost(g: Game, al: Airline, city: number): number {
  if (al.bases.includes(city)) return 0;
  const year = yearOf(g.week);
  const cls = airportClass(CITIES[city], year);
  // Already flying there: the desk and the rights exist.
  if (al.routes.some((r) => r.a === city || r.b === city)) return 0;
  return 2200 * cls * cls * priceLevel(year) * (g.open ? 0.5 : 1);
}
export function baseCost(g: Game, city: number): number {
  const year = yearOf(g.week);
  return 90_000 * airportClass(CITIES[city], year) * priceLevel(year);
}

/** Types on sale new in a year. */
export function onSale(year: number): PlaneType[] {
  return PLANES.filter((p) => p.from <= year && p.to >= year);
}

export function canFly(g: Game, t: PlaneType, a: number, b: number): "ok" | "range" | "airport" {
  if (dist(a, b) > t.range) return "range";
  const year = yearOf(g.week);
  if (!fits(t, CITIES[a], year) || !fits(t, CITIES[b], year)) return "airport";
  return "ok";
}

export function addNews(g: Game, k: string, en: string, de: string): void {
  g.news.push({ w: g.week, k, en, de });
  if (g.news.length > 60) g.news.splice(0, g.news.length - 60);
}

// ---------- What an airline can do ----------

export type Res = { ok: true } | { ok: false; why: string };
const no = (why: string): Res => ({ ok: false, why });
const yes: Res = { ok: true };

export function canPay(g: Game, al: Airline, amount: number): boolean {
  if (g.opt.rich && al.id === 0) return true;
  return al.cash + Math.max(0, creditLimit(g, al) - al.debt) * (al.ai ? 0.6 : 1) >= amount;
}
/** Takes money from the till; what is missing comes from the bank, if it still lends. */
export function pay(g: Game, al: Airline, amount: number, kind: keyof Period["costs"] | null = null): void {
  al.cash -= amount;
  if (kind) al.cur.costs[kind] += amount;
}

/** The makers build for their big customers first: how many new planes an airline can have on order at once. */
export const orderSlots = (g: Game, al: Airline) => Math.min(12, 1 + Math.floor(al.planes.filter((p) => p.ready <= g.week).length / 6));
/** Lessors hand an airline at most as many planes as it owns, plus one. */
export const leaseRoom = (al: Airline) => 1 + al.planes.filter((p) => p.own).length - al.planes.filter((p) => !p.own).length;
export const canLease = (al: Airline) => leaseRoom(al) > 0;
export function leaseRate(g: Game, t: PlaneType): number {
  return listPrice(t, yearOf(g.week)) * 0.0034;
}
export function deliveryWeeks(g: Game, t: PlaneType): number {
  const year = yearOf(g.week);
  return (year - t.from < 2 ? 30 : 12) + (t.size >= 4 ? 10 : 0);
}
/** New types are cheaper for the first buyers. */
export function newPrice(g: Game, t: PlaneType): number {
  const year = yearOf(g.week);
  return listPrice(t, year) * (year - t.from < 1 ? 0.88 : 1);
}

export function orderPlane(g: Game, al: Airline, typeId: string, how: "buy" | "lease", lay?: Layout): Res & { plane?: Plane } {
  const t = PLANE[typeId];
  const year = yearOf(g.week);
  if (!t || t.from > year || t.to < year) return no("notsold");
  const layout = lay ?? defaultLayout(t, year);
  if (how === "buy") {
    const price = newPrice(g, t);
    const down = price * 0.3;
    if (al.planes.filter((p) => p.own && p.ready > g.week).length >= orderSlots(g, al)) return no("slots");
    // The maker wants to see that the whole price can be paid, with the bank's help if need be.
    if (!canPay(g, al, price)) return no("money");
    pay(g, al, down);
    const p = makePlane(al, t, g.week, g.week + deliveryWeeks(g, t), true, layout);
    p.due = price - down;
    al.planes.push(p);
    return { ok: true, plane: p };
  }
  if (!canLease(al)) return no("lessor");
  const rate = leaseRate(g, t);
  if (!canPay(g, al, rate * 8)) return no("money");
  pay(g, al, rate * 8, "lease");
  const p = makePlane(al, t, g.week, g.week + 4, false, layout);
  p.lease = rate;
  p.leaseEnd = g.week + 52;
  al.planes.push(p);
  return { ok: true, plane: p };
}

export function buyUsed(g: Game, al: Airline, offerId: number): Res & { plane?: Plane } {
  const i = g.used.findIndex((u) => u.id === offerId);
  if (i < 0) return no("gone");
  const u = g.used[i];
  if (!canPay(g, al, u.price)) return no("money");
  pay(g, al, u.price);
  const t = PLANE[u.t];
  const p = makePlane(al, t, u.born, g.week + 2, true, defaultLayout(t, yearOf(g.week)));
  p.cond = u.cond;
  p.cabin = g.week - 52 * 4;
  p.lastCheck = g.week - 52 * 3;
  al.planes.push(p);
  g.used.splice(i, 1);
  return { ok: true, plane: p };
}

export function sellPlane(g: Game, al: Airline, planeId: number): Res & { got?: number } {
  const p = planeOf(al, planeId);
  if (!p) return no("gone");
  let got = 0;
  if (p.own) {
    got = p.ready > g.week && p.due > 0 ? -p.due * 0 + (planeValue(g, p) - p.due) * 0.6 : planeValue(g, p) * 0.9;
    // An order cancelled before delivery gives back part of the deposit.
    if (p.ready > g.week && p.due > 0) got = listPrice(PLANE[p.t], yearOf(g.week)) * 0.3 * 0.5;
    al.cash += got;
  } else if (p.leaseEnd > g.week) {
    got = -p.lease * 12;
    pay(g, al, p.lease * 12, "lease");
  }
  al.planes.splice(al.planes.indexOf(p), 1);
  return { ok: true, got };
}

export function refitCost(g: Game, p: Plane): number {
  return listPrice(PLANE[p.t], yearOf(g.week)) * 0.025;
}
export function setLayout(g: Game, al: Airline, planeId: number, lay: Layout, free = false): Res {
  const p = planeOf(al, planeId);
  if (!p) return no("gone");
  const l = { b: Math.max(0, Math.min(0.6, lay.b)), f: Math.max(0, Math.min(0.4, lay.f)) };
  if (l.b + l.f > 0.9) return no("layout");
  // Free before delivery: the factory builds it as ordered.
  if (!free && p.ready <= g.week) {
    const c = refitCost(g, p);
    if (!canPay(g, al, c)) return no("money");
    pay(g, al, c, "maint");
    p.down = Math.max(p.down, g.week + 1);
    p.cabin = g.week;
  }
  p.lay = l;
  return yes;
}
export function overhaulCost(g: Game, p: Plane): number {
  return listPrice(PLANE[p.t], yearOf(g.week)) * (0.035 + 0.05 * (1 - p.cond));
}
export function overhaul(g: Game, al: Airline, planeId: number): Res {
  const p = planeOf(al, planeId);
  if (!p || p.ready > g.week) return no("gone");
  const c = overhaulCost(g, p);
  if (!canPay(g, al, c)) return no("money");
  pay(g, al, c, "maint");
  p.cond = Math.max(p.cond, Math.min(1, 0.97 - planeAge(g, p) * 0.004));
  p.lastCheck = g.week;
  p.down = g.week + 3;
  return yes;
}

export function openRoute(g: Game, al: Airline, a: number, b: number, free = false): Res & { route?: Route } {
  if (a === b) return no("same");
  if (findRoute(al, a, b)) return no("exists");
  const cost = free ? 0 : slotCost(g, al, a) + slotCost(g, al, b);
  if (!canPay(g, al, cost)) return no("money");
  pay(g, al, cost, "fees");
  const [x, y] = a < b ? [a, b] : [b, a];
  const r: Route = { id: al.nextId++, a: x, b: y, dist: dist(x, y), fare: [1, 1, 1], open: g.week, last: emptyWeek(), hist: [], acc: 0, sub: 0, subEnd: 0 };
  al.routes.push(r);
  return { ok: true, route: r };
}
export function closeRoute(g: Game, al: Airline, routeId: number): Res {
  const r = routeOf(al, routeId);
  if (!r) return no("gone");
  for (const p of al.planes) p.jobs = p.jobs.filter((j) => j.r !== routeId);
  al.routes.splice(al.routes.indexOf(r), 1);
  return yes;
}
/** Puts a plane on a route for a number of round trips a week (0 takes it off). */
export function setJob(g: Game, al: Airline, planeId: number, routeId: number, rt: number): Res {
  const p = planeOf(al, planeId), r = routeOf(al, routeId);
  if (!p || !r) return no("gone");
  const t = PLANE[p.t];
  if (rt > 0) {
    if (al.id === 0 && (g.ch ?? []).some((c) => c.plane === p.id && c.to > g.week)) return no("charter");
    const fly = canFly(g, t, r.a, r.b);
    if (fly !== "ok") return no(fly);
    rt = Math.min(Math.round(rt), maxTrips(al, p, r.dist, r.id));
    if (rt <= 0) return no("hours");
  }
  p.jobs = p.jobs.filter((j) => j.r !== routeId);
  if (rt > 0) p.jobs.push({ r: routeId, rt });
  return yes;
}
export function setFare(al: Airline, routeId: number, fare: [number, number, number]): void {
  const r = routeOf(al, routeId);
  if (r) r.fare = fare.map((f) => Math.max(0.4, Math.min(2.5, f))) as [number, number, number];
}
export function openBase(g: Game, al: Airline, city: number): Res {
  if (al.bases.includes(city)) return no("exists");
  const c = baseCost(g, city);
  if (!canPay(g, al, c)) return no("money");
  pay(g, al, c, "overhead");
  al.bases.push(city);
  return yes;
}
export function borrow(g: Game, al: Airline, amount: number): Res {
  if (amount <= 0) return no("amount");
  if (al.debt + amount > creditLimit(g, al) + 1) return no("limit");
  al.debt += amount;
  al.cash += amount;
  return yes;
}
export function repay(g: Game, al: Airline, amount: number): Res {
  const a = Math.min(amount, al.debt, Math.max(0, al.cash));
  if (a <= 0) return no("amount");
  al.debt -= a;
  al.cash -= a;
  return yes;
}
/** A fuel contract: a fixed price for part of the fuel, for some months. */
export function fuelOffer(g: Game, months: number): number {
  return g.fuel * (1.03 + months * 0.004);
}
export function signFuel(g: Game, al: Airline, months: number, share: number): Res {
  if (al.fuelDeal && al.fuelDeal.until > g.week) return no("exists");
  al.fuelDeal = { price: fuelOffer(g, months), until: g.week + Math.round((months * 52) / 12), share };
  return yes;
}
/** Going public: selling a part of the company brings money, and the founder owns less. */
export function sharePrice(g: Game, al: Airline, pct: number, sell: boolean): number {
  return al.value * pct * (sell ? 0.88 : 1.12);
}
export function canGoPublic(g: Game, al: Airline): boolean {
  return al.value >= 4_000_000 * priceLevel(yearOf(g.week)) && al.planes.length >= 5;
}
export function sellShares(g: Game, al: Airline, pct: number): Res {
  if (!canGoPublic(g, al)) return no("small");
  if (al.pct - pct < 0.2 - 1e-9) return no("limit");
  al.cash += sharePrice(g, al, pct, true);
  al.pct -= pct;
  return yes;
}
export function buyShares(g: Game, al: Airline, pct: number): Res {
  if (al.pct + pct > 1 + 1e-9) return no("limit");
  const c = sharePrice(g, al, pct, false);
  if (al.cash < c) return no("money");
  al.cash -= c;
  al.pct = Math.min(1, al.pct + pct);
  return yes;
}

// ---------- Used planes ----------

export function refreshUsed(g: Game, all = false): void {
  withRng(g, (r) => {
    const year = yearOf(g.week);
    g.used = g.used.filter((u) => u.until > g.week && !all);
    const pool = PLANES.filter((p) => p.from <= year - 3 && p.to >= year - 22);
    if (!pool.length) pool.push(...PLANES.filter((p) => p.from <= year).slice(0, 3));
    let tries = 0;
    while (g.used.length < 7 && pool.length && tries++ < 30) {
      const t = r.pick(pool);
      const maxAge = Math.min(24, year - t.from);
      const age = r.int(Math.max(2, year - t.to), Math.max(3, maxAge));
      const cond = Math.max(0.4, Math.min(0.95, 0.95 - age * 0.018 + r.bell() * 0.12));
      const born = g.week - age * 52 - r.int(0, 40);
      const fake: Plane = { id: 0, t: t.id, born, cond, own: true, lease: 0, leaseEnd: 0, lay: { b: 0, f: 0 }, cabin: born, jobs: [], ready: 0, down: 0, lastCheck: 0, due: 0, out: 0 };
      const price = planeValue(g, fake) * r.range(0.9, 1.18);
      g.used.push({ id: g.usedId++, t: t.id, born, cond, price, until: g.week + r.int(8, 26) });
    }
  });
}

// ---------- The week ----------

function fleetWeek(g: Game, al: Airline, r: Rng): void {
  const year = yearOf(g.week);
  for (const p of al.planes) {
    p.out = 0;
    if (p.ready > g.week) continue;
    if (p.ready === g.week) {
      if (p.due > 0) {
        pay(g, al, p.due);
        p.due = 0;
      }
      if (p.own) p.born = Math.min(p.born, g.week), (p.lastCheck = Math.max(p.lastCheck, p.born));
      if (al.id === 0) g.fx.push({ t: "delivery", d: p.id });
    }
    if (!p.own) pay(g, al, p.lease, "lease");
    pay(g, al, crewCost(g, al, p), "crew");
    const t = PLANE[p.t];
    const age = planeAge(g, p);
    const use = p.jobs.length ? 1 : 0.3;
    const decay = [0.0016, 0.0009, 0.0005][al.maint] * (1 + age / 14) * use * (t.kind === "piston" ? 1.4 : 1);
    p.cond = Math.max(0.15, p.cond - decay);
    if (p.down > g.week) continue;
    // The big check, every six years.
    if (g.week - p.lastCheck >= 52 * 6) {
      const c = listPrice(t, year) * 0.03;
      pay(g, al, c, "maint");
      p.lastCheck = g.week;
      p.cond = Math.min(1, Math.max(p.cond, p.cond + 0.25));
      p.cond = Math.min(p.cond, 0.98 - age * 0.004);
      p.down = g.week + 3;
      if (al.id === 0) addNews(g, "plane", `Your ${t.name} (no. ${p.id}) is in the workshop for its big check: 3 weeks.`, `Deine ${t.name} (Nr. ${p.id}) ist zur grossen Kontrolle in der Werft: 3 Wochen.`);
      continue;
    }
    if (!p.jobs.length) continue;
    const risk = 0.003 + 0.09 * Math.pow(1 - p.cond, 2.2);
    if (r.chance(risk)) {
      p.out = r.range(0.3, 1);
      const c = listPrice(t, year) * 0.004 * r.range(0.5, 1.5);
      pay(g, al, c, "maint");
      // One cancelled plane of three is the talk of the town; one of a hundred is not.
      al.rep = Math.max(0, al.rep - (2.4 * p.out) / Math.max(4, al.planes.length));
      if (al.id === 0) {
        g.flags.breakdowns = (g.flags.breakdowns || 0) + 1;
        addNews(g, "bad", `Your ${t.name} (no. ${p.id}) broke down: flights were cancelled, repairs cost $${Math.round(c).toLocaleString("en-US")}.`, `Deine ${t.name} (Nr. ${p.id}) hatte eine Panne: Flüge fielen aus, die Reparatur kostete ${Math.round(c).toLocaleString("de-DE")} $.`);
      }
    }
  }
}

export function stationCosts(g: Game, al: Airline): number {
  const year = yearOf(g.week);
  const pl = priceLevel(year);
  const seen = new Set<number>();
  for (const r of al.routes) {
    seen.add(r.a);
    seen.add(r.b);
  }
  let c = 0;
  for (const i of seen) c += 90 * airportClass(CITIES[i], year) * pl;
  // The home airport's office is part of the general overhead; further bases cost extra.
  for (const b of al.bases) if (b !== al.hub) c += 250 * airportClass(CITIES[b], year) * pl;
  return c * TUNE.costs;
}

function moneyWeek(g: Game, al: Airline, weekRev: number): void {
  const year = yearOf(g.week);
  const pl = priceLevel(year);
  const active = al.planes.filter((p) => p.ready <= g.week).length;
  const over = (pl * (150 + 350 * Math.pow(active, 1.2)) + weekRev * 0.07) * TUNE.costs + stationCosts(g, al);
  pay(g, al, over, "overhead");
  const rate = loanRate(g, al);
  let interest = (al.debt * rate) / 52;
  if (al.cash < 0) interest += (-al.cash * (rate + 0.08)) / 52;
  pay(g, al, interest, "interest");
  if (al.fuelDeal && al.fuelDeal.until <= g.week) al.fuelDeal = null;
}

function closeMonth(g: Game, al: Airline): void {
  const c = al.cur;
  c.profit = c.rev - sumCosts(c.costs);
  c.cash = al.cash;
  c.value = al.value;
  al.months.push(c);
  if (al.months.length > (al.id === 0 ? 72 : 13)) al.months.shift();
  for (const r of al.routes) {
    r.hist.push(Math.round(r.acc));
    if (r.hist.length > 24) r.hist.shift();
    r.acc = 0;
  }
  al.yRev += c.rev;
  al.yProfit += c.profit;
  al.yPax += c.pax;
  al.totPax += c.pax;
  al.cur = newPeriod(yearOf(g.week) * 12 + monthOf(g.week));
}

function closeYear(g: Game, al: Airline, year: number): void {
  al.years.push({ y: year, rev: Math.round(al.yRev), profit: Math.round(al.yProfit), value: Math.round(al.value), pax: Math.round(al.yPax), planes: al.planes.length, routes: al.routes.length });
  al.lossYears = al.yProfit < 0 ? al.lossYears + 1 : 0;
  al.yRev = al.yProfit = al.yPax = 0;
}

function solvency(g: Game, al: Airline): void {
  if (g.opt.rich && al.id === 0) {
    if (al.cash < 1e6) al.cash += 5e7 * priceLevel(yearOf(g.week));
    return;
  }
  const head = Math.max(0, creditLimit(g, al) - al.debt);
  if (al.cash < -head) al.redWeeks++;
  else if (al.cash >= 0) al.redWeeks = 0;
  else al.redWeeks = Math.max(0, al.redWeeks - 1);
  if (al.id === 0) {
    if (al.redWeeks === 1 && !g.flags.redWarned) {
      g.flags.redWarned = g.week;
      addNews(g, "bad", "The bank warns you: the account is overdrawn beyond your credit. Cut losses, sell a plane or raise money within three months.", "Die Bank warnt dich: Das Konto ist über deinen Kredit hinaus überzogen. Senke die Verluste, verkaufe ein Flugzeug oder beschaffe Geld innerhalb von drei Monaten.");
      g.fx.push({ t: "warn" });
    }
    if (al.redWeeks === 0) delete g.flags.redWarned;
    if (al.redWeeks >= 13) {
      if (!al.rescued) {
        if (!g.cards.some((c) => c.t === "rescue")) g.cards.push({ t: "rescue", w: g.week, d: {} });
      } else if (al.redWeeks >= 20) {
        g.over = { why: "bankrupt", w: g.week };
      }
    }
  } else if (al.redWeeks >= 30) {
    if (!al.rescued) {
      // Its home country does not let it die the first time: half the fleet goes, the debts are taken over.
      al.rescued = true;
      al.redWeeks = 0;
      const old = [...al.planes].sort((a, b) => a.born - b.born);
      for (const p of old.slice(0, Math.floor(old.length / 2))) sellPlane(g, al, p.id);
      al.debt = 0;
      al.cash = 400_000 * priceLevel(yearOf(g.week));
      addNews(g, "rival", `${al.name} was about to go under. Its government stepped in: half the fleet is gone, the debts are paid.`, `${al.name} stand vor dem Aus. Die Regierung sprang ein: Die halbe Flotte ist weg, die Schulden sind bezahlt.`);
    } else failAirline(g, al, "bankrupt");
  }
}

export function failAirline(g: Game, al: Airline, why: string): void {
  if (!al.alive) return;
  al.alive = false;
  al.gone = g.week;
  al.routes = [];
  for (const p of al.planes) p.jobs = [];
  al.planes = [];
  g.flags.rivalGone = (g.flags.rivalGone || 0) + 1;
  if (why === "bankrupt") addNews(g, "rival", `${al.name} has gone bankrupt and stopped flying. Its routes are free.`, `${al.name} ist bankrott und fliegt nicht mehr. Ihre Strecken sind frei.`);
}

/** One week passes. */
export function tick(g: Game): void {
  if (g.over) return;
  g.week++;
  const year = yearOf(g.week);
  const r = new Rng(g.rs);
  // Fuel: the long line of history, a slow drift, and whatever events add.
  g.fuelDrift = g.fuelDrift * 0.97 + r.bell() * 0.02;
  let fm = 1;
  for (const m of g.mods) if (m.k === "fuel") fm *= m.mult;
  g.fuel = fuelBase(year + woy(g.week) / 52) * (1 + g.fuelDrift) * fm;
  g.mods = g.mods.filter((m) => m.until > g.week);
  g.rs = r.s;
  if (g.opt.events) runEvents(g);
  const r2 = new Rng(g.rs);
  for (const al of g.airlines) {
    if (!al.alive) continue;
    (al as any)._wk = 0;
    (al as any)._cap = 0;
    (al as any)._pax = 0;
    (al as any)._c0 = al.cash;
    fleetWeek(g, al, r2);
  }
  g.rs = r2.s;
  runMarkets(g);
  runCargo(g);
  runCharters(g);
  for (const al of g.airlines) {
    if (!al.alive) continue;
    const a = al as any;
    moneyWeek(g, al, 0);
    // Overhead as a share of revenue, counted after the routes ran.
    const rev = weekRevenue(al);
    // The computer airlines run a tighter office, the more so the harder the game.
    pay(g, al, rev * headOffice(rev, year) * TUNE.costs * (al.ai ? 1.2 - 0.3 * al.ai.skill : 1), "overhead");
    // Reputation drifts towards what the airline offers.
    let comfort = 0, n = 0;
    for (const p of al.planes) if (p.ready <= g.week) { comfort += PLANE[p.t].comfort + (p.lay.b + p.lay.f) * 0.1 - Math.min(0.2, planeAge(g, p) * 0.006); n++; }
    const target = 30 + 45 * (n ? comfort / n : 0.5) + [-8, 0, 8][al.maint] + (al.wage - 1) * 30;
    al.rep += (Math.max(5, Math.min(98, target)) - al.rep) * 0.015;
    al.cur.lf = a._cap > 0 ? a._pax / a._cap : 0;
  }
  // Weekly net result: revenue minus all costs booked this week.
  for (const al of g.airlines) {
    if (!al.alive) continue;
    const c = al.cur;
    const tot = c.rev - sumCosts(c.costs);
    const net = tot - al.wkAcc;
    al.wkAcc = tot;
    // Until the skies open, the computer airlines are their countries' pride: the state covers most of a bad week.
    if (al.ai && !g.open && net < 0) al.cash -= net * 0.85;
    al.p52.push(Math.round(net));
    if (al.p52.length > 52) al.p52.shift();
    al.value = companyValue(g, al);
    solvency(g, al);
  }
  runRivals(g);
  if (g.week % 4 === 0) refreshUsed(g);
  const m = monthOf(g.week);
  if (m !== monthOf(g.week - 1)) {
    for (const al of g.airlines) {
      if (!al.alive) continue;
      closeMonth(g, al);
      al.wkAcc = 0;
    }
    if (m === 0) {
      for (const al of g.airlines) if (al.alive) closeYear(g, al, year - 1);
      g.fx.push({ t: "year", d: year - 1 });
      takeoverCheck(g);
    } else g.fx.push({ t: "month" });
  }
  // After the month is closed, so the tools see last month's numbers.
  runAuto(g);
  const era = eraOf(year);
  if (era !== g.era) {
    g.era = era;
    g.fx.push({ t: "era", d: era });
  }
  // The end comes first, so the badges for finishing are seen by the check below.
  if (!g.over && g.week >= g.end) g.over = { why: "end", w: g.week };
  checkGoals(g);
}

function takeoverCheck(g: Game): void {
  const me = player(g);
  if (me.pct >= 0.5) {
    delete g.flags.takeover;
    return;
  }
  if (me.lossYears >= 2) {
    if (g.flags.takeover) g.over = { why: "takeover", w: g.week };
    else {
      g.flags.takeover = g.week;
      addNews(g, "bad", "The shareholders are angry: two years of losses, and you own less than half. Make a profit this year or buy back shares, or they will replace you.", "Die Aktionäre sind wütend: zwei Verlustjahre, und dir gehört weniger als die Hälfte. Mach dieses Jahr Gewinn oder kaufe Aktien zurück, sonst ersetzen sie dich.");
      g.fx.push({ t: "warn" });
    }
  } else delete g.flags.takeover;
}

export function seatsTotal(p: Plane): number {
  const s = seatsOf(PLANE[p.t], p.lay);
  return s.e + s.b + s.f;
}
export { weeklyHours, tripHours, maxTrips };
export type { Card, News, Options };
