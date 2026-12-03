// The second business: freight between cities, and holiday charters.
import { CITIES } from "./cities";
import { tourGrowth, refFare, priceLevel } from "./econ";
import { PLANE, PLANES, listPrice, type PlaneType } from "./planes";
import { demandBase, fill, modFactor } from "./market";
import { addNews, canPay, leaseRate, newPrice, pay, planeOf, routeOf, withRng } from "./game";
import { type Airline, type Game, type Plane, type Route, monthOf, woy, yearOf } from "./types";

// ---------- Freight ----------

/** Tonnes a freighter of a type carries on one flight. */
export const tonnesOf = (t: PlaneType) => Math.round(t.seats * 0.11 * 10) / 10;
/** Types that can be made into freighters (not the smallest, not the supersonic ones). */
export const canFreight = (t: PlaneType) => t.size >= 2 && t.kind !== "sst";
/** Types the makers also build as freighters. */
export const buildsFreighter = (t: PlaneType) => t.size >= 3 && (t.kind === "jet" || t.kind === "wide");
export const freighterPrice = (g: Game, t: PlaneType) => newPrice(g, t) * 1.04;
export const convertCost = (g: Game, p: Plane) => listPrice(PLANE[p.t], yearOf(g.week)) * 0.16;
export const CONVERT_WEEKS = 8;

/** Freight a week between two cities, both ways, in tonnes: it follows the economy, hardly the seasons. */
export function freightDemand(g: Game, a: number, b: number): number {
  // On the new hard market freight grows as slowly as travel.
  const d = demandBase(g, a, b);
  const A = CITIES[a], B = CITIES[b];
  // Business cities ship more; holiday places less.
  const trade = 0.55 + (A.biz + B.biz) / 22 - (A.tour + B.tour) / 60;
  return (d[0] + d[1] + d[2]) * 0.055 * trade * modFactor(g, "demand", a, b);
}
/** What a tonne brings, at the usual price, on a route of this length. */
export const tonneRate = (km: number, year: number) => refFare(km, year) * 4.8;

/** Converts an own plane into a freighter: it stands in the workshop for some weeks and flies its routes with freight after. */
export function convert(g: Game, al: Airline, id: number): { ok: boolean; why?: string } {
  const p = planeOf(al, id);
  if (!p || p.ready > g.week) return { ok: false, why: "gone" };
  if (p.fr || !p.own || !canFreight(PLANE[p.t])) return { ok: false, why: "type" };
  const c = convertCost(g, p);
  if (!canPay(g, al, c)) return { ok: false, why: "money" };
  pay(g, al, c, "maint");
  p.fr = true;
  p.down = Math.max(p.down, g.week + CONVERT_WEEKS);
  p.lay = { b: 0, f: 0 };
  return { ok: true };
}

export interface FreightWeek { dem: number; t: number; cap: number; rev: number }

/** Runs the freight on every route that freighters fly, and books the money (the planes' own costs are booked with the route). */
export function runCargo(g: Game): void {
  const year = yearOf(g.week);
  const groups = new Map<number, { al: Airline; r: Route; cap: number }[]>();
  for (const al of g.airlines) {
    if (!al.alive) continue;
    for (const r of al.routes) if (r.fw) r.fw = { dem: 0, t: 0, cap: 0, rev: 0 };
    for (const p of al.planes) {
      if (!p.fr || p.ready > g.week || p.down > g.week) continue;
      const t = PLANE[p.t];
      for (const j of p.jobs) {
        const r = routeOf(al, j.r);
        if (!r) continue;
        const key = r.a * 10000 + r.b;
        let list = groups.get(key);
        if (!list) groups.set(key, (list = []));
        let e = list.find((x) => x.r === r);
        if (!e) list.push((e = { al, r, cap: 0 }));
        e.cap += tonnesOf(t) * j.rt * 2 * (1 - p.out);
      }
    }
  }
  for (const list of groups.values()) {
    const r0 = list[0].r;
    const dem = freightDemand(g, r0.a, r0.b);
    let sum = 0, pbar = 0;
    const attr = list.map((e) => {
      const f = e.r.ff ?? 1;
      const x = e.cap > 0 ? Math.pow(e.cap, 0.75) * Math.exp(-2.2 * (f - 1)) : 0;
      sum += x;
      pbar += x * f;
      return x;
    });
    if (sum <= 0) continue;
    pbar /= sum;
    const pot = dem * Math.exp(-1.6 * (pbar - 1));
    const rate = tonneRate(r0.dist, year);
    list.forEach((e, i) => {
      const want = (pot * attr[i]) / sum;
      const t = e.cap > 0 ? e.cap * fill(want / e.cap) : 0;
      const rev = t * rate * (e.r.ff ?? 1);
      const handling = t * rate * 0.15;
      e.r.fw = { dem, t, cap: e.cap, rev };
      e.r.acc += rev - handling;
      e.al.cur.rev += rev;
      e.al.cur.fr = (e.al.cur.fr ?? 0) + rev;
      e.al.cur.costs.service += handling;
      e.al.cash += rev - handling;
    });
  }
}

/** The freight price that pays best on a route, as the forecast sees it (a person can set any). */
export function suggestFreight(g: Game, al: Airline, r: Route): number {
  const w = r.fw;
  if (!w || w.cap <= 0) return 1;
  const others = Math.max(0, w.dem - w.t);
  let best = 1, bp = -Infinity;
  for (let f = 0.6; f <= 1.81; f += 0.05) {
    const pot = (w.t + others * 0.3) * Math.exp(-1.6 * (f - (r.ff ?? 1)) * 1.4);
    const t = w.cap * fill(pot / w.cap);
    const p = t * f;
    if (p > bp) { bp = p; best = Math.round(f * 100) / 100; }
  }
  return best;
}

// ---------- Charter ----------

export interface Charter {
  id: number;
  a: number;
  b: number;
  /** First and last (excluded) week of the flights */
  from: number;
  to: number;
  /** Pay a week */
  pay: number;
  seats: number;
  range: number;
  /** Week the offer runs out, if nobody takes it */
  until: number;
  /** Plane that flies it, once taken */
  plane?: number;
}

export const charterFee = (c: Charter) => Math.round(c.pay * 3);
const OPEN_MAX = (year: number) => Math.round(2 + Math.min(3, tourGrowth(year) * 2.2));

/** New holiday offers, once a month, for the next summer (north or south). */
export function refreshCharters(g: Game): void {
  if (!g.ch) g.ch = [];
  g.ch = g.ch.filter((c) => (c.plane ? c.to > g.week && !!planeOf(g.airlines[0], c.plane) : c.until > g.week));
  if (monthOf(g.week) === monthOf(g.week - 1) && g.ch.length) return;
  const year = yearOf(g.week);
  const open = g.ch.filter((c) => !c.plane).length;
  const want = OPEN_MAX(year);
  if (open >= want) return;
  const me = g.airlines[0];
  withRng(g, (r) => {
    for (let k = open; k < Math.max(2, want); k++) {
      // From a big city (the player's cities more often) to a holiday place.
      const own = [...new Set(me.routes.flatMap((x) => [x.a, x.b]).concat(me.bases))];
      const a = own.length && r.chance(0.6) ? r.pick(own) : r.int(0, CITIES.length - 1);
      const sun = CITIES.filter((c) => c.tour >= 6 && c.i !== a);
      const b = r.pick(sun).i;
      const A = CITIES[a], B = CITIES[b];
      const d = distKm(A.lat, A.lon, B.lat, B.lon);
      if (d < 400) continue;
      const t = PLANES.filter((p) => p.from <= year && p.to >= year - 15 && p.range >= d && p.kind !== "sst").sort((x, y) => x.seats - y.seats)[r.int(0, 2)];
      if (!t) continue;
      const south = B.lat < -10;
      const start = (south ? 48 : 24) + r.int(-2, 3);
      const now = woy(g.week);
      let from = g.week - now + start;
      if (from < g.week + 4) from += 52;
      const weeks = r.int(6, 12);
      const pay = leaseRate(g, t) * r.range(1.5, 2.2) * (0.8 + Math.min(0.6, d / 8000));
      g.ch!.push({ id: (g.chId = (g.chId ?? 0) + 1), a, b, from, to: from + weeks, pay: Math.round(pay), seats: Math.floor(t.seats * 0.9 / 10) * 10, range: Math.ceil(d / 100) * 100, until: Math.min(from - 1, g.week + r.int(8, 16)) });
      const c = g.ch![g.ch!.length - 1];
      addNews(g, "money", `Charter offer: fly holiday guests from ${A.name} to ${B.name} for ${weeks} weeks from ${monthName(from, false)}, $${c.pay.toLocaleString("en-US")} a week. Needs ${c.seats} seats and ${c.range.toLocaleString("en-US")} km range.`, `Charterangebot: Feriengäste von ${A.de} nach ${B.de} fliegen, ${weeks} Wochen ab ${monthName(from, true)}, ${c.pay.toLocaleString("de-CH")} $ pro Woche. Braucht ${c.seats} Sitze und ${c.range.toLocaleString("de-CH")} km Reichweite.`);
    }
  });
}
const MONTHS = [["January", "Januar"], ["February", "Februar"], ["March", "März"], ["April", "April"], ["May", "Mai"], ["June", "Juni"], ["July", "Juli"], ["August", "August"], ["September", "September"], ["October", "Oktober"], ["November", "November"], ["December", "Dezember"]];
const monthName = (w: number, de: boolean) => MONTHS[monthOf(w)][de ? 1 : 0];
function distKm(la1: number, lo1: number, la2: number, lo2: number): number {
  const r = Math.PI / 180;
  const h = Math.sin(((la2 - la1) * r) / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin(((lo2 - lo1) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export const fitsCharter = (p: Plane, c: Charter) => {
  const t = PLANE[p.t];
  return !p.fr && t.seats >= c.seats && t.range >= c.range;
};
/** A free plane that has nothing else to do this charter's weeks. */
export const freeFor = (g: Game, p: Plane) => p.ready <= g.week && !p.jobs.length && !p.rep && !(g.ch ?? []).some((c) => c.plane === p.id);

export function takeCharter(g: Game, id: number, planeId: number): { ok: boolean; why?: string } {
  const me = g.airlines[0];
  const c = (g.ch ?? []).find((x) => x.id === id);
  const p = planeOf(me, planeId);
  if (!c || c.plane || c.until <= g.week) return { ok: false, why: "gone" };
  if (!p || !freeFor(g, p)) return { ok: false, why: "busy" };
  if (!fitsCharter(p, c)) return { ok: false, why: "type" };
  c.plane = p.id;
  return { ok: true };
}
export function breakCharter(g: Game, id: number): { ok: boolean; why?: string } {
  const me = g.airlines[0];
  const c = (g.ch ?? []).find((x) => x.id === id);
  if (!c || !c.plane) return { ok: false, why: "gone" };
  pay(g, me, charterFee(c), "other");
  g.ch = g.ch!.filter((x) => x !== c);
  addNews(g, "bad", `You broke off the charter to ${CITIES[c.b].name}: the fee was $${charterFee(c).toLocaleString("en-US")}.`, `Du hast den Charter nach ${CITIES[c.b].de} abgebrochen: Die Gebühr betrug ${charterFee(c).toLocaleString("de-CH")} $.`);
  return { ok: true };
}
/** Whether a plane flies a charter this week (it then takes no other work). */
export const onCharter = (g: Game, p: Plane) => (g.ch ?? []).some((c) => c.plane === p.id && c.from <= g.week && c.to > g.week);

/** Pays the running charters, and ends the ones whose time is over. */
export function runCharters(g: Game): void {
  const me = g.airlines[0];
  if (!me.alive) return;
  for (const c of g.ch ?? []) {
    if (!c.plane || c.from > g.week || c.to <= g.week) continue;
    const p = planeOf(me, c.plane);
    if (!p) continue;
    const t = PLANE[p.t];
    // The guests' tickets are the tour operator's: the airline gets the pay, and flies the plane at its own cost.
    const cost = leaseRate(g, t) * 0.55 * (1 + (1 - p.cond));
    me.cur.rev += c.pay;
    me.cur.ch = (me.cur.ch ?? 0) + c.pay;
    me.cur.costs.fuel += cost;
    me.cash += c.pay - cost;
    if (c.to === g.week + 1) addNews(g, "good", `The charter to ${CITIES[c.b].name} is over: your ${t.name} (no. ${p.id}) is free again.`, `Der Charter nach ${CITIES[c.b].de} ist vorbei: Deine ${t.name} (Nr. ${p.id}) ist wieder frei.`);
  }
  refreshCharters(g);
  void priceLevel;
}
