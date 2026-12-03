// The computer airlines: who they are and how they decide.
import { CITIES, CITY } from "./cities";
import { priceLevel } from "./econ";
import { Rng } from "./rng";
import { PLANE, PLANES, listPrice, weeklyHours, type PlaneType } from "./planes";
import { baseDemand, dist, fits, forecast, hoursUsed, maxTrips, tripHours } from "./market";
import {
  addNews, borrow, canFly, canPay, closeRoute, creditLimit, defaultLayout, failAirline, findRoute, leaseRate, makeAirline, makePlane, onSale,
  openBase, openRoute, orderPlane, planeValue, repay, sellPlane, setJob, baseCost,
} from "./game";
import { canFreight, convert } from "./cargo";
import { type Airline, type AiState, type Game, type Plane, type Route, emptyWeek, yearOf } from "./types";

export interface RivalDef {
  name: string;
  code: string;
  color: string;
  color2: string;
  hubs: string[];
  kind: AiState["kind"];
  en: string;
  de: string;
}

export const RIVALS: RivalDef[] = [
  { name: "Kingsmere", code: "KM", color: "#b3202a", color2: "#f4d58d", hubs: ["lon", "par"], kind: "flag", en: "The proud old flag carrier. Flies everywhere, cuts no prices.", de: "Die stolze alte Staatslinie. Fliegt überallhin, senkt keine Preise." },
  { name: "Budgie Air", code: "BG", color: "#f2a900", color2: "#1b1b1b", hubs: ["dfw", "chi"], kind: "budget", en: "The price fighter. Packs its planes full and undercuts everyone.", de: "Der Preisbrecher. Packt seine Flugzeuge voll und unterbietet alle." },
  { name: "Aurora Orient", code: "AO", color: "#6a3fa0", color2: "#f6c1d8", hubs: ["tyo", "osa"], kind: "luxury", en: "Silk, tea and wide seats. Expensive and loved for it.", de: "Seide, Tee und breite Sitze. Teuer und dafür geliebt." },
  { name: "Sabiá", code: "SB", color: "#1f8a4c", color2: "#ffe14d", hubs: ["gru", "eze"], kind: "regional", en: "Knows every runway of its continent.", de: "Kennt jede Piste ihres Kontinents." },
  { name: "Kookaburra Pacific", code: "KP", color: "#0b6e99", color2: "#ffffff", hubs: ["syd", "mel"], kind: "long", en: "Built for the long way round: oceans are its home.", de: "Für den weiten Weg gebaut: Die Ozeane sind ihr Zuhause." },
];
const LATER = [
  { name: "Copperwing", code: "CW", color: "#b5651d", color2: "#fff3d6" },
  { name: "Jacaranda Air", code: "JA", color: "#7b5ea7", color2: "#ffffff" },
  { name: "Blue Heron Airways", code: "BH", color: "#2a6f97", color2: "#e9f5ff" },
  { name: "Saffron Skies", code: "SS", color: "#e07a1f", color2: "#fff8e7" },
  { name: "Pinecone Air", code: "PA", color: "#3c6e47", color2: "#f1f7ed" },
];

const AIM: Record<AiState["kind"], number> = { flag: 1.02, budget: 0.8, luxury: 1.15, regional: 0.95, long: 1.0 };

/**
 * How the rivals play, by difficulty. Easy: they grow slowly and mostly leave the player's routes alone.
 * Hard: they go after the player's best routes, fly them cheaper, renew their fleets sooner and grow faster.
 * The daily challenge keeps the rivals it always had, so every day stays the same for everyone.
 */
export interface Temper {
  /** Skill (better choices, a tighter office) */
  skill: number;
  /** Weeks between moves */
  every: number;
  /** New planes per move, at most */
  tries: number;
  /** How much bigger their fleets may get */
  size: number;
  /** How many of the player's best routes they look at, and how much they want them (below 1: they keep away) */
  hunt: number;
  want: number;
  /** Fare on routes they share with the player, as a part of the player's fare (0: no undercutting) */
  under: number;
  /** How far below their usual fare they go to beat the player */
  drop: number;
  /** Age at which they replace planes */
  retire: number;
  /** How many of them open a base in the player's home city, and from which year */
  raid: number;
  raidFrom: number;
  /** They only start on the player once the player has this many planes */
  grace: number;
  /** Seats they put on a route they share with the player, as a part of the player's seats */
  match: number;
}
const TEMPER: Temper[] = [
  { skill: 0.7, every: 11, tries: 1, size: 0.6, hunt: 0, want: 0.3, under: 0, drop: 0, retire: 27, raid: 0, raidFrom: 9999, grace: 999, match: 0 },
  { skill: 1, every: 6, tries: 1, size: 1.2, hunt: 2, want: 1.3, under: 0.97, drop: 0.08, retire: 25, raid: 1, raidFrom: 1975, grace: 22, match: 0.45 },
  { skill: 1.3, every: 4, tries: 2, size: 1.8, hunt: 6, want: 2.5, under: 0.94, drop: 0.15, retire: 17, raid: 2, raidFrom: 1962, grace: 14, match: 0.8 },
];
const CLASSIC: Temper = { skill: 1, every: 6, tries: 1, size: 1, hunt: 0, want: 1, under: 0, drop: 0, retire: 26, raid: 0, raidFrom: 9999, grace: 999, match: 0 };
/**
 * Hard careers started since version 1.4: the market is tight there, so the rivals give a young airline more time
 * before they come for it (measured: with the first hard settings a careful airline went bankrupt in the 1960s from
 * most smaller home cities).
 */
const HARD2: Temper = { ...TEMPER[2], skill: 1.15, raidFrom: 1974, grace: 20, match: 0.6 };
export const temper = (g: Game): Temper => (g.mode === "daily" ? CLASSIC : g.diff === 2 && (g.rules ?? 0) >= 2 ? HARD2 : TEMPER[g.diff] ?? CLASSIC);
/** Whether the rivals have started to fight the player (a small airline is left alone at first). */
const onPlayer = (g: Game, tm: Temper) => g.airlines[0].alive && g.airlines[0].planes.length >= tm.grace;

/** The player's routes that earned most lately, best first. */
function playerBest(g: Game, n: number): Route[] {
  if (n <= 0) return [];
  const me = g.airlines[0];
  const val = (r: Route) => r.hist.slice(-4).reduce((a, b) => a + b, 0);
  return me.routes.filter((r) => r.hist.length >= 2 && val(r) > 0).sort((a, b) => val(b) - val(a)).slice(0, n);
}

export function initRivals(g: Game): void {
  const me = g.airlines[0];
  const year = yearOf(g.week);
  const pl = priceLevel(year);
  const r = new Rng(g.rs ^ 0x51ed);
  for (let i = 0; i < Math.min(g.opt.rivals, RIVALS.length); i++) {
    const d = RIVALS[i];
    const hubId = CITY[d.hubs[0]].i === me.hub ? d.hubs[1] : d.hubs[0];
    const skill = temper(g).skill;
    const al = makeAirline(g.airlines.length, d.name, d.code, d.color, d.color2, CITY[hubId].i, 500_000 * pl * skill);
    al.ai = { kind: d.kind, skill, price: AIM[d.kind], nextMove: g.week + 2 + i * 2, lossWeeks: 0 };
    al.rep = d.kind === "luxury" ? 62 : d.kind === "budget" ? 42 : 52;
    al.wage = d.kind === "luxury" ? 1.08 : d.kind === "budget" ? 0.85 : 1;
    g.airlines.push(al);
    // A small fleet to begin with, bigger in later years.
    const n = 2 + Math.round(skill) + Math.min(10, Math.floor((year - 1955) / 6));
    for (let k = 0; k < n; k++) grow(g, al, r, true);
  }
}

function typesFor(al: Airline, year: number): PlaneType[] {
  let list = onSale(year).filter((t) => t.kind !== "sst" || al.ai!.kind === "luxury");
  if (!list.length) list = PLANES.filter((t) => t.from <= year).slice(-4);
  return list;
}

function wants(al: Airline, a: number, b: number): number {
  const k = al.ai!.kind;
  const d = dist(a, b);
  const A = CITIES[a], B = CITIES[b];
  if (k === "regional") return d < 3200 ? (A.region === B.region ? 1.3 : 0.8) : 0.25;
  if (k === "long") return d > 2500 ? 1.3 : 0.75;
  if (k === "budget") return d < 5000 ? 1 + (A.tour + B.tour) / 40 : 0.4;
  if (k === "luxury") return 0.7 + (A.biz + B.biz) / 25;
  return 1;
}

interface Idea { a: number; b: number; t: PlaneType; score: number; rt: number }

/** The best new route (with the plane to fly it) the airline can think of. */
function bestIdea(g: Game, al: Airline, r: Rng, onlyType?: PlaneType): Idea | null {
  const year = yearOf(g.week);
  const cands: { a: number; b: number; s: number }[] = [];
  const tm = temper(g);
  const me = g.airlines[0];
  for (const base of al.bases) {
    for (let c = 0; c < CITIES.length; c++) {
      if (c === base || findRoute(al, base, c)) continue;
      const d = dist(base, c);
      if (d < 250) continue;
      const dem = baseDemand(base, c, year);
      let rivals = 0;
      for (const o of g.airlines) if (o !== al && o.alive && findRoute(o, base, c)) rivals++;
      const mine = findRoute(me, base, c) ? (onPlayer(g, tm) || tm.want < 1 ? tm.want : 1) : 1;
      const s = (dem[0] + dem[1] * 2 + dem[2] * 3) * Math.sqrt(d) * wants(al, base, c) * mine / (1 + rivals * 0.8) * (1 + r.bell() * 0.3 / al.ai!.skill);
      cands.push({ a: base, b: c, s });
    }
  }
  // The player's best routes, even far from home: the harder the game, the more they are wanted.
  for (const pr of playerBest(g, onPlayer(g, tm) ? tm.hunt : 0)) {
    if (findRoute(al, pr.a, pr.b) || cands.some((c) => (c.a === pr.a && c.b === pr.b) || (c.a === pr.b && c.b === pr.a))) continue;
    const dem = baseDemand(pr.a, pr.b, year);
    cands.push({ a: pr.a, b: pr.b, s: (dem[0] + dem[1] * 2 + dem[2] * 3) * Math.sqrt(pr.dist) * tm.want * 1.4 });
  }
  cands.sort((x, y) => y.s - x.s);
  const types = onlyType ? [onlyType] : typesFor(al, year);
  let best: Idea | null = null;
  for (const c of cands.slice(0, 10)) {
    for (const t of types) {
      if (canFly(g, t, c.a, c.b) !== "ok") continue;
      const dem = baseDemand(c.a, c.b, year);
      const total = dem[0] + dem[1] + dem[2];
      const seats = t.seats * 0.9;
      const rtMax = Math.floor(weeklyHours(t) / tripHours(t, dist(c.a, c.b)));
      if (rtMax < 1) continue;
      // Not a giant for a handful of travellers.
      if (seats * 2 > total * 1.6) continue;
      const rt = Math.max(1, Math.min(rtMax, Math.round((total * 0.75) / (seats * 2))));
      const score = trial(g, al, c.a, c.b, t, rt) - (onlyType ? 0 : leaseRate(g, t) * 1.15);
      if (!best || score > best.score) best = { a: c.a, b: c.b, t, score, rt };
    }
  }
  return best;
}

/** Weekly profit a plane of a type would bring on a route (trying it on paper). */
function trial(g: Game, al: Airline, a: number, b: number, t: PlaneType, rt: number): number {
  const [x, y] = a < b ? [a, b] : [b, a];
  const route: Route = { id: -1, a: x, b: y, dist: dist(x, y), fare: [al.ai!.price, al.ai!.price, al.ai!.price], open: g.week, last: emptyWeek(), hist: [], acc: 0, sub: 0, subEnd: 0 };
  const plane: Plane = makePlane({ nextId: -1 } as any, t, g.week, 0, true, layoutFor(al, t, yearOf(g.week)));
  plane.jobs = [{ r: -1, rt }];
  al.routes.push(route);
  al.planes.push(plane);
  const f = forecast(g, al, route);
  al.routes.pop();
  al.planes.pop();
  return f.profit;
}

function layoutFor(al: Airline, t: PlaneType, year: number) {
  const k = al.ai!.kind;
  if (k === "budget") return { b: 0, f: 0 };
  return defaultLayout(t, year, k === "luxury" ? 1 : k === "flag" ? 0.4 : 0);
}

/** Adds a plane and a route (or more flights). `free`: the fleet an airline starts the game with. */
function grow(g: Game, al: Airline, r: Rng, free = false): boolean {
  const idea = bestIdea(g, al, r);
  if (!idea || (!free && idea.score <= leaseRate(g, idea.t) * 0.25)) return false;
  const year = yearOf(g.week);
  let plane: Plane | undefined;
  if (free) {
    plane = makePlane(al, idea.t, g.week - r.int(1, 6) * 52, g.week, true, layoutFor(al, idea.t, year));
    plane.cond = 0.9;
    al.planes.push(plane);
  } else {
    const price = listPrice(idea.t, year);
    const how = al.cash > price * 0.8 ? "buy" : "lease";
    const res = orderPlane(g, al, idea.t.id, how, layoutFor(al, idea.t, year));
    if (!res.ok) {
      const res2 = how === "buy" ? orderPlane(g, al, idea.t.id, "lease", layoutFor(al, idea.t, year)) : res;
      if (!res2.ok) return false;
      plane = res2.plane;
    } else plane = res.plane;
  }
  if (!plane) return false;
  const rr = openRoute(g, al, idea.a, idea.b, free);
  if (!rr.ok || !rr.route) return false;
  rr.route.fare = [al.ai!.price, al.ai!.price * 1.02, al.ai!.price * 1.05];
  setJob(g, al, plane.id, rr.route.id, idea.rt);
  if (!free) attackNews(g, al, rr.route);
  return true;
}

/** Tells the player when a rival starts flying one of their routes. */
function attackNews(g: Game, al: Airline, rt: Route): void {
  const me = g.airlines[0];
  if (!me.alive || !findRoute(me, rt.a, rt.b)) return;
  const A = CITIES[rt.a], B = CITIES[rt.b];
  addNews(g, "rival", `${al.name} now flies ${A.name}–${B.name} too, against you.`, `${al.name} fliegt jetzt auch ${A.de}–${B.de}, gegen dich.`);
}

function placeIdle(g: Game, al: Airline, p: Plane, r: Rng): void {
  const t = PLANE[p.t];
  // More flights where planes are full, otherwise a new route.
  let fullest: Route | null = null, lf = 0.85;
  for (const rt of al.routes) {
    const cap = rt.last.cap[0] + rt.last.cap[1] + rt.last.cap[2];
    const px = rt.last.pax[0] + rt.last.pax[1] + rt.last.pax[2];
    if (cap > 0 && px / cap > lf && canFly(g, t, rt.a, rt.b) === "ok") {
      lf = px / cap;
      fullest = rt;
    }
  }
  if (fullest) {
    const max = maxTrips(al, p, fullest.dist);
    if (max > 0 && setJob(g, al, p.id, fullest.id, max).ok) return;
  }
  const idea = bestIdea(g, al, r, t);
  if (idea && idea.score > 0) {
    const rr = openRoute(g, al, idea.a, idea.b);
    if (rr.ok && rr.route) {
      rr.route.fare = [al.ai!.price, al.ai!.price * 1.02, al.ai!.price * 1.05];
      setJob(g, al, p.id, rr.route.id, idea.rt);
      attackNews(g, al, rr.route);
      return;
    }
  }
  // Nothing to do for it: sell it.
  if (g.week - p.ready > 26) sellPlane(g, al, p.id);
}

function move(g: Game, al: Airline, r: Rng): void {
  const ai = al.ai!;
  const year = yearOf(g.week);
  const me = g.airlines[0];
  const tm = temper(g);
  // The price fighter only shows its teeth once the skies are open.
  // Later, dear fuel and the price on carbon end the days of flying for next to nothing.
  ai.price = ai.kind === "budget" ? (g.open ? 0.78 + Math.max(0, Math.min(0.16, (year - 2018) * 0.012)) : 0.95) : AIM[ai.kind];
  const target = ai.kind === "budget" ? (g.open ? 0.84 : 0.8) : ai.kind === "luxury" ? 0.72 : 0.78;
  // Fares: follow how full the planes are.
  for (const rt of al.routes) {
    const cap = rt.last.cap[0] + rt.last.cap[1] + rt.last.cap[2];
    if (cap <= 0) continue;
    for (let c = 0; c < 3; c++) {
      if (rt.last.cap[c] <= 0) continue;
      const lf = rt.last.pax[c] / rt.last.cap[c];
      let f = rt.fare[c];
      // Full planes: dearer. Empty seats: cheaper. Each kind of airline likes its planes differently full.
      if (lf > target + 0.07) f *= 1.05;
      else if (lf > target) f *= 1.02;
      else if (lf < target - 0.2) f *= 0.94;
      else if (lf < target - 0.07) f *= 0.975;
      rt.fare[c] = Math.max(ai.price - 0.3, Math.min(ai.price + 0.75, f));
    }
    const mine = me.alive ? findRoute(me, rt.a, rt.b) : undefined;
    if (mine && ai.kind === "budget" && g.open) rt.fare[0] = Math.max(0.5, Math.min(rt.fare[0], mine.fare[0] * 0.94));
    // Against the player: a little cheaper (normal) or clearly cheaper (hard), in every class.
    if (mine && tm.under > 0 && g.open && onPlayer(g, tm)) for (let c = 0; c < 3; c++) rt.fare[c] = Math.max(Math.min(rt.fare[c], ai.price - tm.drop), Math.min(rt.fare[c], mine.fare[c] * tm.under));
  }
  // Routes that have lost money for half a year go.
  for (const rt of [...al.routes]) {
    if (rt.hist.length >= 6 && rt.hist.slice(-6).every((x) => x < 0) && g.week - rt.open > 40) closeRoute(g, al, rt.id);
  }
  // Old planes go when they cost more than they bring.
  for (const p of [...al.planes]) {
    const age = (g.week - p.born) / 52;
    if (p.fr) {
      if (age > tm.retire + 10 && al.planes.length > 2) sellPlane(g, al, p.id);
      continue;
    }
    if (p.ready <= g.week && (age > tm.retire || (age > tm.retire - 6 && p.cond < 0.5)) && al.planes.length > 2) {
      // Some old planes get a second life carrying freight (not with the price fighters).
      if (ai.kind !== "budget" && p.own && canFreight(PLANE[p.t]) && r.chance(0.3) && convert(g, al, p.id).ok) continue;
      sellPlane(g, al, p.id);
    }
  }
  for (const p of al.planes) if (p.ready <= g.week && !p.jobs.length && p.down <= g.week) placeIdle(g, al, p, r);
  // A route no plane flies any more is given up: the planners may open it again with a new plane.
  const flown = new Set<number>();
  for (const p of al.planes) for (const j of p.jobs) flown.add(j.r);
  for (const rt of [...al.routes]) if (!flown.has(rt.id) && g.week - rt.open > 12) closeRoute(g, al, rt.id);
  for (const p of al.planes) {
    // Spare hours: more flights on the routes it already flies.
    if (p.ready > g.week || p.jobs.length !== 1) continue;
    const rt = al.routes.find((x) => x.id === p.jobs[0].r);
    if (!rt) continue;
    const cap = rt.last.cap[0] + rt.last.cap[1] + rt.last.cap[2];
    const px = rt.last.pax[0] + rt.last.pax[1] + rt.last.pax[2];
    const lf = cap > 0 ? px / cap : 0;
    const max = maxTrips(al, p, rt.dist, rt.id);
    if (lf > 0.86 && p.jobs[0].rt < max) p.jobs[0].rt++;
    else if (lf < 0.5 && p.jobs[0].rt > 1 && cap > 0) p.jobs[0].rt--;
  }
  // Money: pay debts back in good times, borrow to grow.
  const pl = priceLevel(year);
  if (al.debt > 0 && al.cash > 400_000 * pl) repay(g, al, Math.min(al.debt, al.cash - 300_000 * pl));
  if (al.cash < 0 && al.debt < creditLimit(g, al) * 0.8) borrow(g, al, Math.min(creditLimit(g, al) * 0.8 - al.debt, -al.cash + 100_000 * pl));
  // Grow, when business is good and there are not too many orders open.
  const waiting = al.planes.filter((p) => p.ready > g.week).length;
  const earning = al.p52.length < 20 || al.p52.slice(-13).reduce((a, b) => a + b, 0) > 0;
  const healthy = al.cash > 120_000 * pl && al.redWeeks === 0 && earning;
  // Before they turn on the player, the harder levels grow the usual way; the easy one is slow from the start.
  const hot = tm.size < 1 || onPlayer(g, tm);
  const size = hot ? tm.size : 1;
  const cap = Math.min(Math.round(110 * Math.max(1, size)), Math.round((6 + (year - 1955) * 2.2 * ai.skill) * size));
  if (healthy && waiting < 1 + (hot ? tm.tries : 1) && al.planes.length < cap) {
    const tries = hot ? tm.tries : 1;
    for (let i = 0; i < tries; i++) if (!grow(g, al, r)) break;
  }
  // They put more seats on the routes they share with the player, where the player has many more.
  if (tm.match > 0 && onPlayer(g, tm) && healthy) press(g, al, tm);
  // On the harder levels some of them come to the player's home city, to fly from there too.
  if (tm.raid && onPlayer(g, tm) && year >= tm.raidFrom && !al.bases.includes(me.hub) && al.bases.length < 4 && healthy) {
    const there = g.airlines.filter((o) => o.ai && o.alive && o.bases.includes(me.hub)).length;
    if (there < tm.raid && canPay(g, al, baseCost(g, me.hub) * 2) && openBase(g, al, me.hub).ok) {
      ai.raid = me.hub;
      addNews(g, "rival", `${al.name} opens a base in ${CITIES[me.hub].name}, your home: expect them on your routes.`, `${al.name} eröffnet eine Basis in ${CITIES[me.hub].de}, deiner Heimat: Rechne mit ihr auf deinen Strecken.`);
    }
  }
  // A second home, once the airline is big.
  if (al.planes.length >= 10 * al.bases.length && al.bases.length < 4 && healthy) {
    let best = -1, bs = 0;
    for (const rt of al.routes) {
      for (const c of [rt.a, rt.b]) {
        if (al.bases.includes(c)) continue;
        const far = Math.min(...al.bases.map((b) => dist(b, c)));
        const s = (rt.last.pax[0] + rt.last.pax[1] + rt.last.pax[2]) * (far > 1500 ? 1 : 0.2);
        if (s > bs) { bs = s; best = c; }
      }
    }
    if (best >= 0 && canPay(g, al, baseCost(g, best) * 2)) openBase(g, al, best);
  }
  ai.nextMove = g.week + Math.round((hot || tm.every > 6 ? tm.every : 6) + r.range(0, 3));
}

const seatsOn = (rt: Route) => rt.last.cap[0] + rt.last.cap[1] + rt.last.cap[2];

/** One more plane for the shared route where the rival is furthest behind the player. */
function press(g: Game, al: Airline, tm: Temper): void {
  const me = g.airlines[0];
  const year = yearOf(g.week);
  let worst: Route | null = null, gap = 0;
  for (const rt of al.routes) {
    const mine = findRoute(me, rt.a, rt.b);
    if (!mine || al.planes.some((p) => p.ready > g.week && p.jobs.some((j) => j.r === rt.id))) continue;
    const d = seatsOn(mine) * tm.match - seatsOn(rt);
    if (d > gap) { gap = d; worst = rt; }
  }
  if (!worst) return;
  let best: { t: PlaneType; rt: number; score: number } | null = null;
  for (const t of typesFor(al, year)) {
    if (canFly(g, t, worst.a, worst.b) !== "ok") continue;
    const rtMax = Math.floor(weeklyHours(t) / tripHours(t, worst.dist));
    if (rtMax < 1) continue;
    const rt = Math.max(1, Math.min(rtMax, Math.round(gap / (t.seats * 2))));
    const score = rt * t.seats * 2 / gap - (t.seats * 2 * rt > gap * 1.6 ? 1 : 0) - leaseRate(g, t) / (listPrice(t, year) * 0.01);
    if (!best || score > best.score) best = { t, rt, score };
  }
  if (!best) return;
  const how = al.cash > listPrice(best.t, year) * 0.8 ? "buy" : "lease";
  const res = orderPlane(g, al, best.t.id, how, layoutFor(al, best.t, year));
  const plane = res.ok ? res.plane : orderPlane(g, al, best.t.id, "lease", layoutFor(al, best.t, year)).plane;
  if (plane) setJob(g, al, plane.id, worst.id, best.rt);
}

export function runRivals(g: Game): void {
  const r = new Rng(g.rs ^ 0x9e37);
  for (const al of g.airlines) {
    if (!al.ai || !al.alive) continue;
    if (g.week >= al.ai.nextMove) move(g, al, r);
  }
  // A new airline tries its luck some years after one has failed.
  const year = yearOf(g.week);
  const alive = g.airlines.filter((a) => a.ai && a.alive).length;
  if (g.opt.rivals > 0 && alive < g.opt.rivals && g.week % 52 === 20) {
    const lastGone = Math.max(0, ...g.airlines.filter((a) => !a.alive).map((a) => a.gone));
    const used = g.airlines.filter((a) => LATER.some((l) => l.name === a.name)).length;
    if (g.week - lastGone > 52 * 2 && used < LATER.length) {
      const d = LATER[used];
      // At a big city nobody calls home.
      const taken = new Set(g.airlines.filter((a) => a.alive).flatMap((a) => a.bases));
      const pool = CITIES.filter((c) => !taken.has(c.i)).sort((a, b) => baseDemandSum(b.i, year) - baseDemandSum(a.i, year)).slice(0, 12);
      const hub = r.pick(pool);
      const pl = priceLevel(year);
      const al = makeAirline(g.airlines.length, d.name, d.code, d.color, d.color2, hub.i, 3_000_000 * pl);
      const kinds: AiState["kind"][] = ["budget", "regional", "flag", "long", "luxury"];
      const kind = g.open ? r.pick(kinds) : r.pick(kinds.slice(1));
      al.ai = { kind, skill: temper(g).skill, price: AIM[kind], nextMove: g.week + 3, lossWeeks: 0 };
      al.wage = kind === "luxury" ? 1.08 : kind === "budget" ? 0.85 : 1;
      g.airlines.push(al);
      for (let k = 0; k < 4; k++) grow(g, al, r, true);
      addNews(g, "rival", `A new airline takes off: ${d.name}, based in ${hub.name}.`, `Eine neue Fluggesellschaft hebt ab: ${d.name}, zu Hause in ${hub.de}.`);
    }
  }
  g.rs = (g.rs + 0x632be5ab) >>> 0;
}

function baseDemandSum(city: number, year: number): number {
  let s = 0;
  for (let c = 0; c < CITIES.length; c += 3) if (c !== city) s += baseDemand(city, c, year)[0];
  return s;
}

/** What the player has to pay to take a rival over (only weak ones are for sale). */
export function buyoutPrice(g: Game, al: Airline): number {
  return Math.max(al.value * 1.3, 600_000 * priceLevel(yearOf(g.week)));
}
export function canBuyOut(g: Game, al: Airline): boolean {
  const me = g.airlines[0];
  return !!al.ai && al.alive && al.value < me.value * 0.35 && me.planes.length >= 10;
}
export function buyOut(g: Game, id: number): boolean {
  const me = g.airlines[0];
  const al = g.airlines[id];
  if (!al || !canBuyOut(g, al)) return false;
  const price = buyoutPrice(g, al);
  if (!canPay(g, me, price)) return false;
  me.cash -= price;
  me.debt += al.debt;
  me.cash += Math.max(0, al.cash);
  const map = new Map<number, number>();
  for (const rt of al.routes) {
    const mine = findRoute(me, rt.a, rt.b);
    if (mine) map.set(rt.id, mine.id);
    else {
      const id2 = me.nextId++;
      map.set(rt.id, id2);
      me.routes.push({ ...rt, id: id2, fare: [1, 1, 1], hist: [], acc: 0 });
    }
  }
  for (const p of al.planes) {
    me.planes.push({ ...p, id: me.nextId++, jobs: p.jobs.map((j) => ({ r: map.get(j.r)!, rt: j.rt })).filter((j) => j.r) });
  }
  if (!me.bases.includes(al.hub)) me.bases.push(al.hub);
  addNews(g, "rival", `${me.name} has taken over ${al.name}: its planes, routes and its home ${CITIES[al.hub].name} are yours.`, `${me.name} hat ${al.name} übernommen: Flugzeuge, Strecken und die Heimat ${CITIES[al.hub].de} gehören dir.`);
  failAirline(g, al, "bought");
  g.flags.boughtRival = g.week;
  return true;
}
export { hoursUsed, planeValue, fits };
