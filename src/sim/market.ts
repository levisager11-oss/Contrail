// How many people want to fly between two cities, and how they choose between airlines.
import { CITIES, cityMass, type City } from "./cities";
import { distanceKm } from "./geo";
import { eraSpeed, fareLevel, flyGrowth, interp, priceLevel, refFare, tourGrowth, crewWage } from "./econ";
import { PLANE, seatsOf, turnaround, weeklyHours, type PlaneType } from "./planes";
import { type Airline, type Game, type Plane, type Route, type RouteWeek, emptyWeek, woy, yearOf } from "./types";

const N = CITIES.length;
const distCache = new Float32Array(N * N);
export function dist(a: number, b: number): number {
  const k = a * N + b;
  let d = distCache[k];
  if (!d && a !== b) {
    const A = CITIES[a], B = CITIES[b];
    d = distanceKm(A.lat, A.lon, B.lat, B.lon);
    distCache[k] = d;
    distCache[b * N + a] = d;
  }
  return d;
}

/** Tuning knobs, in one place. */
export const TUNE = {
  demand: 8500,
  tourism: 1700,
  /** How strongly each class reacts to the price (how much demand falls) */
  kd: [2.0, 1.3, 1.0],
  /** How strongly travellers pick the cheaper airline */
  ks: [3.0, 2.0, 1.5],
  classFare: [1, 2.2, 3.8],
  costs: 1,
  /** Weekly ticket money (1955 dollars) at which the head office takes half of its biggest part */
  office: 140_000,
  officeMax: 0.15,
  /** Service for one economy traveller, as a part of the usual fare */
  service: 0.14,
  /** Fuel is not only what the engines burn: tankers, reserves, taxiing */
  fuel: 2,
};
/**
 * How dear running an airline is, year by year (crews, upkeep, airports and fuel are all multiplied
 * by it). Planes cost more and more of what a ticket brings, so the rest has to cost less.
 */
export const costFactor = (year: number) => TUNE.costs * interp([[1955, 2.6], [1960, 3.0], [1968, 3.7], [1973, 3.8], [1975, 3.4], [1979, 3.3], [1980, 2.7], [1985, 2.8], [1988, 3.2], [2000, 3.4], [2004, 2.6], [2016, 2.5], [2020, 3.1], [2040, 2.8]], year);

/** Airport size 1 … 5: grows with the city (and its tourists). */
export function airportClass(c: City, year: number): number {
  const m = cityMass(c, year) + c.tour * c.tour * 0.022 * tourGrowth(year);
  return m < 0.35 ? 1 : m < 1.4 ? 2 : m < 5 ? 3 : m < 14 ? 4 : 5;
}

/** Whether a plane of this size can use the airport. */
export function fits(t: PlaneType, c: City, year: number): boolean {
  return airportClass(c, year) >= t.size - 1;
}

let cacheYear = -1;
const demCache = new Map<number, number[]>();

/**
 * Travellers a week between two cities (both directions together) at the usual fare, when the
 * route is well served: [economy, business, first]. Without events and seasons.
 */
export function baseDemand(a: number, b: number, year: number): number[] {
  if (year !== cacheYear) {
    demCache.clear();
    cacheYear = year;
  }
  const key = a < b ? a * N + b : b * N + a;
  const hit = demCache.get(key);
  if (hit) return hit;
  const A = CITIES[a], B = CITIES[b];
  const d = dist(a, b);
  const ramp = d < 120 ? 0 : d < 650 ? 0.12 + (0.88 * (d - 120)) / 530 : 1;
  const mA = cityMass(A, year), mB = cityMass(B, year);
  const same = A.cc === B.cc;
  const rel = same ? 1.5 : A.region === B.region ? 1.25 : 0.72;
  const core = TUNE.demand * flyGrowth(year) * Math.pow(mA * mB, 0.4) * Math.pow(1000 / (d + 600), 0.75) * ramp * rel;
  const tg = tourGrowth(year);
  // Long holiday trips only became common later.
  const reach = Math.pow(1000 / (d + 800), 0.5 + 0.6 * Math.max(0, 1 - tg));
  const leisure = (TUNE.tourism * tg * (Math.pow(mA, 0.75) * B.tour * B.tour + Math.pow(mB, 0.75) * A.tour * A.tour) * reach * ramp * (same ? 1.3 : 1)) / 100;
  const biz = (A.biz + B.biz) / 20;
  const firstShare = (0.05 - 0.035 * Math.min(1, (year - 1955) / 70)) * (0.5 + biz);
  const bizShare = 0.05 + 0.13 * biz;
  const out = [core * (1 - bizShare - firstShare) + leisure * 0.96, core * bizShare + leisure * 0.035, core * firstShare + leisure * 0.005];
  demCache.set(key, out);
  return out;
}

export function modFactor(g: Game, kind: string, a: number, b: number): number {
  let f = 1;
  if (!g.mods.length) return f;
  const A = CITIES[a], B = CITIES[b];
  for (const m of g.mods) {
    if (m.k !== kind) continue;
    const s = m.scope;
    if (s === "all") f *= m.mult;
    else if (s.startsWith("c:")) {
      const i = +s.slice(2);
      if (i === a || i === b) f *= m.mult;
    } else if (s.startsWith("cc:")) {
      const cc = s.slice(3);
      if (A.cc === cc || B.cc === cc) f *= A.cc === cc && B.cc === cc ? m.mult : (1 + m.mult) / 2;
    } else {
      // A region: full effect inside it, half on routes that touch it.
      const inA = A.region === s, inB = B.region === s;
      if (inA && inB) f *= m.mult;
      else if (inA || inB) f *= (1 + m.mult) / 2;
    }
  }
  return f;
}

/**
 * The market of hard careers started with version 1.4 or later (`rules` 2 in the save): from 1970 on,
 * people take to flying more slowly than on the other levels, while the airlines the game does not name
 * (and the rivals, who plan with the usual numbers) keep flying as many seats as ever. So routes stay
 * crowded for the whole career and seats compete for travellers. Hard careers started before keep the
 * market they had; easy, normal and the daily challenge never change.
 */
export const HARD_RULES = 2;
export const tightMarket = (g: Game) => g.diff === 2 && g.mode !== "daily" && (g.rules ?? 0) >= HARD_RULES;
/** From which year travel grows more slowly, and how much: the growth since then is raised to the power 1 - `growth`. */
export const TIGHT = { from: 1970, growth: 0.13 };
/** The part of the usual travellers (and freight) a market has: below 1 only on the new hard market (about 0.82 in 2040). */
export function demandScale(g: Game, year = yearOf(g.week)): number {
  return tightMarket(g) ? Math.pow(flyGrowth(TIGHT.from) / flyGrowth(Math.max(year, TIGHT.from)), TIGHT.growth) : 1;
}
/** Travellers a week at the usual fare, as `baseDemand`, on this game's market. */
export function demandBase(g: Game, a: number, b: number, year = yearOf(g.week)): number[] {
  const base = baseDemand(a, b, year);
  const s = demandScale(g, year);
  return s === 1 ? base : base.map((x) => x * s);
}
/** Seats a week of the unnamed airlines on a route: as many as on the usual market, also on the tighter one. */
export const othersOn = (g: Game, a: number, b: number, year = yearOf(g.week)) => otherSeats(baseDemand(a, b, year), year);

/** Demand this week, with seasons and the world's events. */
export function demandNow(g: Game, a: number, b: number): number[] {
  const year = yearOf(g.week);
  const base = demandBase(g, a, b, year);
  const A = CITIES[a], B = CITIES[b];
  // Summer where most of the route lies; holiday routes swing more.
  const lat = (A.lat + B.lat) / 2;
  const phase = ((woy(g.week) - 28) / 52) * Math.PI * 2;
  const tour = (A.tour + B.tour) / 20;
  const season = 1 + Math.cos(phase) * (lat >= 0 ? 1 : -1) * (0.06 + 0.2 * tour) * Math.min(1, Math.abs(lat) / 25);
  const m = modFactor(g, "demand", a, b);
  const t = modFactor(g, "tour", a, b);
  return [base[0] * season * m * (1 + (t - 1) * (0.3 + 0.7 * tour)), base[1] * (1 + (season - 1) * 0.3) * m, base[2] * m];
}

export const blockHours = (t: PlaneType, d: number) => d / t.speed + (t.kind === "sst" ? 0.6 : 0.45);
/** Hours one round trip keeps a plane busy. */
export const tripHours = (t: PlaneType, d: number) => 2 * (blockHours(t, d) + turnaround(t));

export function hoursUsed(al: Airline, p: Plane): number {
  const t = PLANE[p.t];
  let h = 0;
  for (const j of p.jobs) {
    const r = al.routes.find((x) => x.id === j.r);
    if (r) h += j.rt * tripHours(t, r.dist);
  }
  return h;
}
export function maxTrips(al: Airline, p: Plane, d: number, exceptRoute = -1): number {
  const t = PLANE[p.t];
  let h = 0;
  for (const j of p.jobs) {
    if (j.r === exceptRoute) continue;
    const r = al.routes.find((x) => x.id === j.r);
    if (r) h += j.rt * tripHours(t, r.dist);
  }
  return Math.max(0, Math.floor((weeklyHours(t) - h) / tripHours(t, d) + 1e-6));
}

export function planeAge(g: Game, p: Plane): number {
  return Math.max(0, (g.week - p.born) / 52);
}
export function planeComfort(g: Game, p: Plane): number {
  const t = PLANE[p.t];
  const cabinAge = Math.max(0, (g.week - p.cabin) / 52);
  return Math.max(0.2, t.comfort - Math.min(0.25, cabinAge * 0.012) + (p.lay.b + p.lay.f) * 0.12);
}

export interface Entrant {
  al: Airline;
  route: Route;
  cap: [number, number, number];
  legs: number;
  quality: number;
  hubBonus: number;
  fare: [number, number, number];
}

/** How well the computer airlines sell their seats: worse on easy, better on hard (the daily challenge as always). */
export const rivalEdge = (g: Game) => (g.mode === "daily" ? 1 : g.diff === 0 ? 0.8 : g.diff === 2 && g.airlines[0].planes.length >= 14 ? 1.15 : 1);

/** What an airline offers on a route this week. */
export function entrantOf(g: Game, al: Airline, r: Route, flown = true): Entrant {
  const cap: [number, number, number] = [0, 0, 0];
  let legs = 0, comfort = 0, speed = 0;
  for (const p of al.planes) {
    if (p.ready > g.week || p.down > g.week || p.fr) continue;
    for (const j of p.jobs) {
      if (j.r !== r.id) continue;
      const t = PLANE[p.t];
      const l = j.rt * 2 * (flown ? 1 - p.out : 1);
      const s = seatsOf(t, p.lay);
      cap[0] += s.e * l; cap[1] += s.b * l; cap[2] += s.f * l;
      legs += l;
      comfort += planeComfort(g, p) * l;
      speed += Math.min(t.speed, 1500) * l;
    }
  }
  const year = yearOf(g.week);
  const q = legs > 0 ? (0.55 + 0.45 * (comfort / legs)) * Math.pow(speed / legs / eraSpeed(year), 0.4) * (0.75 + al.rep / 200) * (al.ai ? rivalEdge(g) : 1) : 0;
  // Connections: every other route at a base feeds this one.
  let feed = 0, most = 0.6;
  for (const base of al.bases) {
    if (base !== r.a && base !== r.b) continue;
    for (const o of al.routes) if (o !== r && (o.a === base || o.b === base)) feed++;
    // A rival that moved into the player's home city wins over many of the connecting travellers there.
    if (al.id === 0) for (const o of g.airlines) if (o.ai && o.alive && o.ai.raid === base) most *= 0.45;
  }
  return { al, route: r, cap, legs, quality: q, hubBonus: 1 + Math.min(most, feed * 0.04), fare: r.fare };
}

/**
 * The world has hundreds of airlines the game does not name. On busy routes they fly too: this is
 * how many flights a week they offer between two cities (none on thin routes).
 */
export function otherSeats(dem: number[], year: number): number {
  const seats = eraSeats(year);
  const total = dem[0] + dem[1] + dem[2];
  return Math.max(0, total - 12 * seats) / 0.72;
}
export const eraSeats = (year: number) => interp([[1955, 50], [1965, 100], [1980, 150], [2000, 165], [2040, 180]], year);
/** Flights a week the unnamed airlines offer on a route. */
export const otherFlights = (dem: number[], year: number) => otherSeats(dem, year) / eraSeats(year);

/**
 * Head office, sales and advertising, as a part of what the tickets bring in. A small airline is
 * run from one desk; a big one needs a tower full of people.
 */
export function headOffice(weekRev: number, year: number): number {
  const s = weekRev / (TUNE.office * priceLevel(year));
  return 0.07 + (TUNE.officeMax * s) / (s + 1);
}
export function weekRevenue(al: Airline): number {
  let rev = 0;
  for (const r of al.routes) rev += r.last.rev;
  return rev;
}

/**
 * How full planes get. Travellers do not spread evenly over the week: when as many want to fly
 * as there are seats, Friday's planes are full and Tuesday's are not.
 */
export function fill(x: number): number {
  return x <= 0.6 ? x : 0.6 + 0.33 * (1 - Math.exp(-(x - 0.6) / 0.33));
}

export interface MarketResult {
  dem: number[];
  pax: [number, number, number][];
  share: number[];
}

/** Splits a route's travellers between the airlines flying it. */
export function splitMarket(dem: number[], es: Entrant[], others = 0, year = 2000): MarketResult {
  const pax: [number, number, number][] = es.map(() => [0, 0, 0]);
  const share = es.map(() => 0);
  let tot = 0, totAll = 0;
  let legsAll = 0;
  for (const e of es) legsAll += e.legs;
  // `others`: seats a week of the airlines the game does not name. Each class gets its usual part.
  const oLegs = others / eraSeats(year);
  legsAll += oLegs;
  const demAll = dem[0] + dem[1] + dem[2] || 1;
  for (let c = 0; c < 3; c++) {
    const attr: number[] = [];
    const oSeats = (others * dem[c]) / demAll;
    const oAttr = oSeats > 0 ? Math.pow(oSeats, 0.75) * Math.pow(oLegs, 0.25) * 0.8 : 0;
    let sum = oAttr, pbar = oAttr;
    for (const e of es) {
      // More seats bring more travellers, and more flights a week bring a little more than their share.
      const a = e.cap[c] > 0 ? Math.pow(e.cap[c], 0.75) * Math.pow(e.legs, 0.25) * Math.exp(-TUNE.ks[c] * (e.fare[c] - 1)) * e.quality : 0;
      attr.push(a);
      sum += a;
      pbar += a * e.fare[c];
    }
    if (sum - oAttr <= 0) continue;
    pbar /= sum;
    const served = 1 - Math.exp(-legsAll / (c === 0 ? 8 : 5));
    const stim = Math.exp(-TUNE.kd[c] * (pbar - 1)) * (es.length > 1 ? 1.08 : 1);
    let spill = 0, spareAttr = 0;
    const pot: number[] = [];
    for (let i = 0; i < es.length; i++) {
      const p = (dem[c] * es[i].hubBonus * stim * served * attr[i]) / sum;
      pot.push(p);
      const cap = es[i].cap[c];
      const got = cap > 0 ? cap * fill(p / cap) : 0;
      pax[i][c] = got;
      if (p > cap * 0.75) spill += (p - got) * 0.5;
      else if (attr[i] > 0) spareAttr += attr[i];
    }
    // Travellers who found a plane full try the others.
    if (spill > 0 && spareAttr > 0) {
      for (let i = 0; i < es.length; i++) {
        if (pot[i] > es[i].cap[c] * 0.75 || attr[i] <= 0) continue;
        pax[i][c] = Math.min(es[i].cap[c] * 0.9, pax[i][c] + (spill * attr[i]) / spareAttr);
      }
    }
    for (let i = 0; i < es.length; i++) {
      share[i] += pax[i][c];
      totAll += pax[i][c];
    }
    tot++;
  }
  for (let i = 0; i < es.length; i++) share[i] = totAll > 0 ? share[i] / totAll : 0;
  return { dem, pax, share };
}

export function fuelPriceFor(g: Game, al: Airline): number {
  const d = al.fuelDeal;
  if (d && d.until > g.week) return d.price * d.share + g.fuel * (1 - d.share);
  return g.fuel;
}

export function landingFee(g: Game, al: Airline, t: PlaneType, city: number): number {
  const year = yearOf(g.week);
  const cls = airportClass(CITIES[city], year);
  const base = al.bases.includes(city) ? 0.7 : 1;
  return (16 + 0.85 * t.seats) * (0.55 + 0.25 * cls) * fareLevel(year) * base;
}

export interface RouteMoney {
  rev: number;
  fuel: number;
  maint: number;
  fees: number;
  service: number;
  hours: number;
  /** The part of the crews' pay that belongs to this route */
  crew: number;
}

/** Money of one route for one week, from the travellers it carried. */
export function routeMoney(g: Game, al: Airline, r: Route, pax: number[], flown = true): RouteMoney {
  const year = yearOf(g.week);
  const pl = fareLevel(year);
  const ref = refFare(r.dist, year);
  let rev = 0;
  for (let c = 0; c < 3; c++) rev += pax[c] * ref * TUNE.classFare[c] * r.fare[c];
  let fuel = 0, maint = 0, fees = 0, hours = 0, crew = 0;
  const wage = crewWage(year) / 52 * al.wage;
  const fp = fuelPriceFor(g, al);
  const mf = al.maint === 0 ? 0.72 : al.maint === 2 ? 1.3 : 1;
  for (const p of al.planes) {
    if (p.ready > g.week || p.down > g.week) continue;
    for (const j of p.jobs) {
      if (j.r !== r.id) continue;
      const t = PLANE[p.t];
      const legs = j.rt * 2 * (flown ? 1 - p.out : 1);
      const h = legs * blockHours(t, r.dist);
      hours += h;
      const clean = t.kind === "hydrogen" || t.kind === "electric";
      const perL = (t.kind === "piston" ? fp * 1.5 : fp) + (clean ? 0 : g.carbon);
      fuel += legs * t.burn * (r.dist + 140) * perL;
      const age = planeAge(g, p);
      maint += h * t.maint * pl * (1 + age * 0.045 + Math.max(0, age - 18) * 0.06) * mf;
      fees += (legs / 2) * (landingFee(g, al, t, r.a) + landingFee(g, al, t, r.b));
      crew += t.crew * crewSets(t) * wage * 0.65 * Math.min(1, (j.rt * tripHours(t, r.dist)) / weeklyHours(t));
    }
  }
  const commission = year < 1995 ? 0.085 : year < 2005 ? 0.05 : 0.025;
  // Check-in, meals, baggage: a part of the usual fare for every traveller, whatever they paid.
  const service = (pax[0] + pax[1] * 2.6 + pax[2] * 5.5) * ref * TUNE.service + rev * commission;
  const k = costFactor(year);
  return { rev: rev + (r.subEnd > g.week && hours > 0 ? r.sub : 0), fuel: fuel * TUNE.fuel, maint: maint * k, fees: fees * k, service, hours, crew: crew * k };
}

/** Crews a plane needs, and what small planes' crews earn less. */
export const crewSets = (t: PlaneType) => (3.0 + 0.4 * t.size) * (0.72 + 0.07 * t.size);

/** Crew of a plane for a week: it needs several crews, and they are paid whether it flies much or little. */
export function crewCost(g: Game, al: Airline, p: Plane): number {
  const t = PLANE[p.t];
  const used = p.jobs.length ? Math.min(1, hoursUsed(al, p) / weeklyHours(t)) : 0;
  return ((t.crew * crewSets(t) * crewWage(yearOf(g.week))) / 52) * al.wage * (0.35 + 0.65 * used) * costFactor(yearOf(g.week));
}

export interface Forecast {
  week: RouteWeek;
  profit: number;
  lf: number;
  crew: number;
}

/**
 * What a route would bring in a usual week with the planes and fares it has now (or with the
 * route as given, which need not be open yet).
 */
export function forecast(g: Game, al: Airline, r: Route): Forecast {
  const es: Entrant[] = [];
  let me = -1;
  for (const o of g.airlines) {
    if (!o.alive) continue;
    if (o === al) {
      me = es.length;
      es.push(entrantOf(g, al, r, false));
      continue;
    }
    const or = o.routes.find((x) => x.a === r.a && x.b === r.b);
    if (or) es.push(entrantOf(g, o, or, false));
  }
  const dem = demandNow(g, r.a, r.b);
  const res = splitMarket(dem, es, othersOn(g, r.a, r.b), yearOf(g.week));
  const pax = res.pax[me];
  const m = routeMoney(g, al, r, pax, false);
  const crew = m.crew;
  // The head office's part: what the airline's ticket money is charged today.
  const office = m.rev * headOffice(Math.max(weekRevenue(al), m.rev), yearOf(g.week)) * TUNE.costs;
  const e = es[me];
  const week: RouteWeek = { dem: dem as [number, number, number], pax, cap: e.cap, legs: e.legs, rev: m.rev, cost: m.fuel + m.maint + m.fees + m.service + crew + office, share: res.share[me], rivals: es.length - 1 };
  const cap = e.cap[0] + e.cap[1] + e.cap[2];
  return { week, profit: week.rev - week.cost, lf: cap > 0 ? (pax[0] + pax[1] + pax[2]) / cap : 0, crew };
}

/** Runs all routes of all airlines for this week and books the money. */
export function runMarkets(g: Game): void {
  const markets = new Map<number, Entrant[]>();
  for (const al of g.airlines) {
    if (!al.alive) continue;
    for (const r of al.routes) {
      const key = r.a * N + r.b;
      let list = markets.get(key);
      if (!list) markets.set(key, (list = []));
      list.push(entrantOf(g, al, r));
    }
  }
  const cancel = g.mods.some((m) => m.k === "cancel");
  const office = new Map<Airline, number>();
  for (const al of g.airlines) if (al.alive) office.set(al, headOffice(weekRevenue(al), yearOf(g.week)) * TUNE.costs);
  for (const es of markets.values()) {
    const r0 = es[0].route;
    const dem = demandNow(g, r0.a, r0.b);
    if (cancel) {
      const f = modFactor(g, "cancel", r0.a, r0.b);
      if (f < 1) for (const e of es) { e.cap = [e.cap[0] * f, e.cap[1] * f, e.cap[2] * f]; e.legs *= f; }
    }
    const res = splitMarket(dem, es, othersOn(g, r0.a, r0.b), yearOf(g.week));
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      const m = routeMoney(g, e.al, e.route, res.pax[i]);
      const cost = m.fuel + m.maint + m.fees + m.service;
      const w = e.route.last;
      w.dem = [dem[0], dem[1], dem[2]];
      w.pax = res.pax[i];
      w.cap = e.cap;
      w.legs = e.legs;
      w.rev = m.rev;
      // Shown with the route's part of crews and head office, so a route's profit is what it really brings.
      w.cost = cost + m.crew + m.rev * (office.get(e.al) ?? 0.07);
      w.share = res.share[i];
      w.rivals = es.length - 1;
      e.route.acc += m.rev - w.cost;
      const c = e.al.cur;
      c.rev += m.rev;
      c.costs.fuel += m.fuel;
      c.costs.maint += m.maint;
      c.costs.fees += m.fees;
      c.costs.service += m.service;
      const px = res.pax[i][0] + res.pax[i][1] + res.pax[i][2];
      c.pax += px;
      e.al.cash += m.rev - cost;
      (e.al as any)._wk = ((e.al as any)._wk || 0) + m.rev - cost;
      (e.al as any)._cap = ((e.al as any)._cap || 0) + e.cap[0] + e.cap[1] + e.cap[2];
      (e.al as any)._pax = ((e.al as any)._pax || 0) + px;
    }
  }
}

export { emptyWeek };
