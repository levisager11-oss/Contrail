// What the buttons do: small steps between the interface and the simulation.
import { CITIES } from "../sim/cities";
import { routeGuess as guessRoute, leaseRate as leaseOf } from "../sim/game";
import { PLANE, weeklyHours, seatsOf, type PlaneType } from "../sim/planes";
import { baseDemand, demandBase, dist, forecast, maxTrips, tripHours, hoursUsed, airportClass, fits, demandNow, type Forecast } from "../sim/market";
import { canFly, findRoute, openRoute, player, setJob, starterType, slotCost, defaultLayout, type Res } from "../sim/game";
import type { Airline, Game, Plane, Route } from "../sim/types";
import { emptyWeek, yearOf } from "../sim/types";
import { S, emit, fail, openSheet, sfx, toast } from "./store";
import { T, getLang } from "./i18n";

export const cityName = (i: number) => (getLang() === "de" ? CITIES[i].de : CITIES[i].name);
export const routeName = (r: { a: number; b: number }) => `${cityName(r.a)} – ${cityName(r.b)}`;

export function whyText(why: string): string {
  switch (why) {
    case "money": return T("Not enough money, and the bank will not lend more.", "Zu wenig Geld, und die Bank leiht nicht mehr.");
    case "range": return T("Too far for this plane.", "Zu weit für dieses Flugzeug.");
    case "airport": return T("This plane is too big for one of the airports.", "Dieses Flugzeug ist zu gross für einen der Flughäfen.");
    case "hours": return T("This plane has no free hours left this week.", "Dieses Flugzeug hat diese Woche keine freien Stunden mehr.");
    case "exists": return T("You already have that.", "Das hast du schon.");
    case "limit": return T("That is beyond the limit.", "Das übersteigt die Grenze.");
    case "small": return T("The airline is still too small for that.", "Dafür ist die Airline noch zu klein.");
    case "lessor": return T("The lessors want to see more planes of your own first: they hand you as many as you own, plus one.", "Die Leasingfirmen wollen erst mehr eigene Flugzeuge sehen: Sie geben dir so viele, wie du besitzt, plus eines.");
    case "slots": return T("The maker is busy with your earlier order: a small airline has to wait for one delivery before the next. Six planes in service earn you a second place in the queue.", "Der Hersteller ist mit deiner letzten Bestellung beschäftigt: Eine kleine Airline wartet eine Lieferung ab, bevor sie die nächste bestellt. Sechs Flugzeuge im Dienst bringen dir einen zweiten Platz in der Warteschlange.");
    case "notsold": return T("This type is not sold any more.", "Dieser Typ wird nicht mehr verkauft.");
    case "layout": return T("Too many premium seats: leave some economy.", "Zu viele Premium-Sitze: Lass etwas Economy übrig.");
    default: return T("That does not work right now.", "Das geht gerade nicht.");
  }
}
/** Runs an action; on failure says why. */
export function act(res: Res, ok?: () => void): boolean {
  if (!res.ok) {
    fail(whyText(res.why));
    return false;
  }
  ok?.();
  emit();
  return true;
}

export const myCities = (me: Airline): Set<number> => {
  const s = new Set<number>(me.bases);
  for (const r of me.routes) s.add(r.a), s.add(r.b);
  return s;
};

/** The planes the player has or has ordered, one of each type. */
export function fleetTypes(g: Game): PlaneType[] {
  const me = player(g);
  const ids = new Set(me.planes.map((p) => p.t));
  if (!ids.size) ids.add(starterType(yearOf(g.week)).id);
  return [...ids].map((id) => PLANE[id]);
}

/** Cities a new route from `from` could go to, with the planes the player has. */
export function reachable(g: Game, from: number): Set<number> {
  const me = player(g);
  const types = fleetTypes(g);
  const mine = myCities(me);
  const out = new Set<number>();
  const inNet = mine.has(from);
  for (const c of CITIES) {
    if (c.i === from || findRoute(me, from, c.i)) continue;
    if (!inNet && !mine.has(c.i)) continue;
    if (types.some((t) => canFly(g, t, from, c.i) === "ok")) out.add(c.i);
  }
  return out;
}

let guessKey = "", guessVal = new Map<number, number>();
/** What a free plane would earn a week on each city a new route could go to (the planners' guess, after a lease if a plane must be added). */
export function pickGuess(g: Game, from: number): Map<number, number> {
  const me = player(g);
  const key = `${g.seed}|${from}|${Math.floor(g.week / 4)}|${me.routes.length}|${me.planes.length}`;
  if (key === guessKey) return guessVal;
  guessKey = key;
  const out = new Map<number, number>();
  const idle = me.planes.find((p) => !p.jobs.length);
  const types = idle ? [PLANE[idle.t]] : fleetTypes(g).slice(-2);
  for (const c of reachable(g, from)) {
    let best = -Infinity;
    for (const t of types) {
      if (canFly(g, t, from, c) !== "ok") continue;
      const e = guessRoute(g, me, t, from, c, idle);
      if (e) best = Math.max(best, e.profit - (idle ? 0 : leaseOf(g, t)));
    }
    if (best > -Infinity) out.set(c, best);
  }
  guessVal = out;
  return out;
}

export function startPick(from: number): void {
  const g = S.g;
  if (!g) return;
  const ok = reachable(g, from);
  if (!ok.size) {
    fail(T("None of your planes reaches another city from here.", "Keines deiner Flugzeuge erreicht von hier eine andere Stadt."));
    return;
  }
  S.ui.pick = { from };
  S.ui.sheet = null;
  S.ui.back = [];
  S.ui.sel = { city: from };
  sfx("ui_open", 0.6);
  emit();
}

export const draftRoute = (a: number, b: number): Route => {
  const [x, y] = a < b ? [a, b] : [b, a];
  return { id: -1, a: x, b: y, dist: dist(x, y), fare: [1, 1, 1], open: 0, last: emptyWeek(), hist: [], acc: 0, sub: 0, subEnd: 0 };
};

export interface Try {
  plane: Plane;
  rt: number;
  fare: number;
  fc: Forecast;
}
/** The best number of flights and fare level for one plane on a route. A virtual plane is one the player does not have (yet). */
export function tryPlane(g: Game, r: Route, p: Plane, virtual = false): Try | null {
  const me = player(g);
  const t = PLANE[p.t];
  if (canFly(g, t, r.a, r.b) !== "ok") return null;
  const max = virtual ? Math.floor(weeklyHours(t) / tripHours(t, r.dist)) : maxTrips(me, p, r.dist, r.id);
  if (max < 1) return null;
  const temp = !me.routes.includes(r);
  if (temp) me.routes.push(r);
  if (virtual) me.planes.push(p);
  const old = p.jobs, oldFare = r.fare, wasReady = p.ready, wasDown = p.down;
  p.ready = Math.min(p.ready, g.week);
  p.down = 0;
  const rts = new Set<number>();
  if (max <= 8) for (let i = 1; i <= max; i++) rts.add(i);
  else for (let i = 1; i <= 8; i++) rts.add(Math.max(1, Math.round((max * i) / 8)));
  let best: Try | null = null;
  for (const rt of rts) {
    p.jobs = [...old.filter((j) => j.r !== r.id), { r: r.id, rt }];
    for (const f of [0.7, 0.85, 1, 1.15, 1.35, 1.6]) {
      r.fare = [f, f, f];
      const fc = forecast(g, me, r);
      if (!best || fc.profit > best.fc.profit) best = { plane: p, rt, fare: f, fc };
    }
  }
  p.jobs = old;
  r.fare = oldFare;
  p.ready = wasReady;
  p.down = wasDown;
  if (virtual) me.planes.pop();
  if (temp) me.routes.pop();
  return best;
}
const ghost = (g: Game, t: PlaneType): Plane => ({ id: -7, t: t.id, born: g.week, cond: 1, own: true, lease: 0, leaseEnd: 0, lay: defaultLayout(t, yearOf(g.week)), cabin: g.week, jobs: [], ready: 0, down: 0, lastCheck: g.week, due: 0, out: 0 });

/** The plane of the fleet that would earn most on a route it is not flying yet, and how often. */
export function bestPlaneFor(g: Game, r: Route, idleOnly = false): Try | null {
  const me = player(g);
  let best: Try | null = null;
  const seen = new Set<string>();
  for (const p of me.planes) {
    if (p.ready > g.week + 40) continue;
    if (p.jobs.some((j) => j.r === r.id)) continue;
    if (idleOnly && p.jobs.length) continue;
    const key = p.t + ":" + Math.round(hoursLeft(me, p)) + ":" + p.lay.b + ":" + p.lay.f;
    if (seen.has(key)) continue;
    seen.add(key);
    const x = tryPlane(g, r, p);
    if (x && (!best || x.fc.profit > best.fc.profit)) best = x;
  }
  return best;
}

export interface Idea {
  city: number;
  profit: number;
  type: string;
  dem: number;
}
const ideaCache = new Map<string, Idea[]>();
/** Routes from a city that would pay with the kind of plane the player flies: the advisor's list. */
export function routeIdeas(g: Game, from: number): Idea[] {
  const me = player(g);
  const idle = me.planes.filter((p) => !p.jobs.length);
  const types = idle.length ? [...new Set(idle.map((p) => p.t))].map((id) => PLANE[id]) : fleetTypes(g);
  types.sort((a, b) => b.seats - a.seats);
  const use = types.slice(0, 2);
  const key = `${Math.floor(g.week / 4)}:${from}:${use.map((t) => t.id).join()}:${me.routes.length}:${g.airlines.length}`;
  const hit = ideaCache.get(key);
  if (hit) return hit;
  const year = yearOf(g.week);
  const ok = reachable(g, from);
  const cands = [...ok].map((i) => {
    const d = demandBase(g, Math.min(from, i), Math.max(from, i), year);
    return { i, dem: d[0] + d[1] + d[2], s: (d[0] + 2 * d[1] + 3 * d[2]) * Math.sqrt(dist(from, i)) };
  });
  cands.sort((a, b) => b.s - a.s);
  const out: Idea[] = [];
  for (const c of cands.slice(0, 16)) {
    const r = draftRoute(from, c.i);
    let best: Try | null = null;
    for (const t of use) {
      const x = tryPlane(g, r, ghost(g, t), true);
      if (x && (!best || x.fc.profit > best.fc.profit)) best = x;
    }
    if (best) out.push({ city: c.i, profit: best.fc.profit, type: best.plane.t, dem: c.dem });
  }
  out.sort((a, b) => b.profit - a.profit);
  if (ideaCache.size > 40) ideaCache.clear();
  ideaCache.set(key, out);
  return out;
}

export function openNewRoute(a: number, b: number): void {
  const g = S.g;
  if (!g) return;
  const me = player(g);
  const res = openRoute(g, me, a, b);
  if (!res.ok || !res.route) {
    fail(whyText(res.ok ? "" : res.why));
    return;
  }
  const r = res.route;
  const best = bestPlaneFor(g, r, true);
  if (best) {
    setJob(g, me, best.plane.id, r.id, best.rt);
    r.fare = [best.fare, best.fare, best.fare];
    suggestFares(g, r);
  }
  sfx("route_open");
  S.ui.pick = null;
  openSheet({ k: "route", id: r.id });
  toast(best ? T("Route opened. Your plane is on it.", "Strecke eröffnet. Dein Flugzeug fliegt sie.") : T("Route opened. It needs a plane.", "Strecke eröffnet. Sie braucht ein Flugzeug."), "good");
}

/** Fares that bring the most profit with the planes on the route now. */
export function suggestFares(g: Game, r: Route): void {
  const me = player(g);
  for (let pass = 0; pass < 2; pass++) {
    for (let c = 0; c < 3; c++) {
      let best = r.fare[c], bp = -Infinity;
      for (let f = 0.5; f <= 2.21; f += 0.05) {
        r.fare[c] = f;
        const p = forecast(g, me, r).profit;
        if (p > bp + 1e-6) {
          bp = p;
          best = f;
        }
      }
      r.fare[c] = Math.round(best * 100) / 100;
    }
  }
}

export interface Hint {
  tone: "good" | "warn" | "bad";
  text: string;
}
export function routeHints(g: Game, r: Route, fc: Forecast): Hint[] {
  const me = player(g);
  const out: Hint[] = [];
  const cap = fc.week.cap[0] + fc.week.cap[1] + fc.week.cap[2];
  if (cap <= 0) {
    out.push({ tone: "warn", text: T("No plane flies this route. Add one below.", "Kein Flugzeug fliegt diese Strecke. Füge unten eines hinzu.") });
    return out;
  }
  const dem = fc.week.dem[0] + fc.week.dem[1] + fc.week.dem[2];
  const full = fc.lf > 0.94;
  const avgFare = (r.fare[0] * fc.week.cap[0] + r.fare[1] * fc.week.cap[1] + r.fare[2] * fc.week.cap[2]) / cap;
  if (full && avgFare < 1.6) out.push({ tone: "good", text: T("Every seat sells. Raise the fares, fly more often or use a bigger plane.", "Jeder Sitz ist verkauft. Erhöhe die Preise, fliege öfter oder nimm ein grösseres Flugzeug.") });
  if (fc.lf < 0.5) {
    if (avgFare > 1.15) out.push({ tone: "warn", text: T("More than half the seats stay empty: your fares are high for this route.", "Mehr als die Hälfte der Sitze bleibt leer: Deine Preise sind hoch für diese Strecke.") });
    else if (cap > dem * 0.9) out.push({ tone: "warn", text: T("More seats than travellers: fly less often or use a smaller plane.", "Mehr Sitze als Reisende: Fliege seltener oder nimm ein kleineres Flugzeug.") });
    else out.push({ tone: "warn", text: T("Half empty: travellers prefer other airlines here. Lower the fares or fly more often.", "Halb leer: Die Reisenden nehmen hier lieber andere Airlines. Senke die Preise oder fliege öfter.") });
  }
  for (let c = 1; c < 3; c++) {
    if (fc.week.cap[c] > 0 && fc.week.pax[c] / fc.week.cap[c] < 0.35) out.push({ tone: "warn", text: c === 1 ? T("Business class is mostly empty here: a cabin with more economy seats would earn more.", "Die Business Class ist hier meist leer: Eine Kabine mit mehr Economy-Sitzen brächte mehr.") : T("First class is mostly empty here: fewer first-class seats would earn more.", "Die First Class ist hier meist leer: Weniger First-Sitze brächten mehr.") });
  }
  if (fc.profit < 0 && !out.length) out.push({ tone: "bad", text: T("This route loses money every week. Try the suggested fares, or close it.", "Diese Strecke verliert jede Woche Geld. Versuche die vorgeschlagenen Preise oder schliesse sie.") });
  if (fc.week.legs > 0 && fc.week.legs < 6 && r.dist < 3000 && fc.lf > 0.7) out.push({ tone: "good", text: T("Few flights a week: travellers like a choice of times. More flights win more of them.", "Wenige Flüge pro Woche: Reisende wollen Auswahl. Mehr Flüge gewinnen mehr von ihnen.") });
  const rivals = g.airlines.filter((a) => a.alive && a.id !== 0 && a.routes.some((x) => x.a === r.a && x.b === r.b));
  const cheaper = rivals.filter((a) => a.routes.find((x) => x.a === r.a && x.b === r.b)!.fare[0] < r.fare[0] - 0.08);
  if (cheaper.length) out.push({ tone: "warn", text: T(`${cheaper.map((a) => a.name).join(", ")} sells cheaper tickets here.`, `${cheaper.map((a) => a.name).join(", ")} verkauft hier billigere Tickets.`) });
  if (me.bases.includes(r.a) || me.bases.includes(r.b)) {
    const base = me.bases.includes(r.a) ? r.a : r.b;
    const n = me.routes.filter((o) => o !== r && (o.a === base || o.b === base)).length;
    if (n > 0) out.push({ tone: "good", text: T(`Connections at ${cityName(base)} bring ${Math.min(60, n * 4)}% more travellers.`, `Umsteiger in ${cityName(base)} bringen ${Math.min(60, n * 4)}% mehr Reisende.`) });
  }
  return out.slice(0, 3);
}

/** How easy a start from a city is in a year: 0 hard, 1 medium, 2 easy. */
const ratingCache = new Map<string, number>();
export function homeRating(city: number, year: number): number {
  const key = city + ":" + year;
  const hit = ratingCache.get(key);
  if (hit !== undefined) return hit;
  const t = starterType(year);
  const list: number[] = [];
  for (const c of CITIES) {
    if (c.i === city) continue;
    const d = dist(city, c.i);
    if (d > t.range || !fits(t, c, year) || d < 150) continue;
    const dem = baseDemand(city, c.i, year);
    list.push((dem[0] + 2 * dem[1] + 3 * dem[2]) * Math.min(1, d / 600));
  }
  list.sort((a, b) => b - a);
  const s = list.slice(0, 4).reduce((x, y) => x + y, 0) / (t.seats * 14);
  const out = s > 9 ? 2 : s > 4 ? 1 : 0;
  ratingCache.set(key, out);
  return out;
}

export function demandWeek(g: Game, a: number, b: number): number {
  const d = demandNow(g, a, b);
  return d[0] + d[1] + d[2];
}
export function hoursLeft(me: Airline, p: Plane): number {
  return Math.max(0, weeklyHours(PLANE[p.t]) - hoursUsed(me, p));
}
export const flightHours = (t: PlaneType, d: number) => tripHours(t, d) / 2;
export const seatText = (t: PlaneType, lay: { b: number; f: number }) => {
  const s = seatsOf(t, lay);
  return [s.e, s.b, s.f];
};
export { airportClass, slotCost };
