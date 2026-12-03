// The daily challenge: the same start for everyone on a UTC day. Ten game years, best value wins.
import type { Game } from "./types";
import { weekOfYear } from "./types";
import { Rng, hashString } from "./rng";
import { CITIES } from "./cities";
import { priceLevel } from "./econ";
import { airportClass } from "./market";
import { newGame, starterType, type NewGame } from "./game";
import { listPrice } from "./planes";

export const utcDay = (d = new Date()) => d.toISOString().slice(0, 10);

export interface DailyPlan {
  day: string;
  seed: number;
  year: number;
  hub: string;
  cash: number;
  twist: number;
}

export const TWISTS: [string, string][] = [
  ["Fuel is half as dear again in the third and fourth year.", "Im dritten und vierten Jahr kostet Treibstoff die Hälfte mehr."],
  ["A boom: a fifth more travellers in the first five years.", "Ein Boom: in den ersten fünf Jahren ein Fünftel mehr Reisende."],
  ["A slump in years four to six: a quarter fewer travellers.", "Eine Flaute in den Jahren vier bis sechs: ein Viertel weniger Reisende."],
  ["Cheap fuel all the way: a third off.", "Durchgehend günstiger Treibstoff: ein Drittel weniger."],
  ["Your home city is in fashion: half as many travellers again there for ten years.", "Deine Heimatstadt ist in Mode: zehn Jahre lang die Hälfte mehr Reisende dort."],
  ["Holidaymakers everywhere: holiday routes are much busier.", "Überall Feriengäste: Ferienstrecken sind viel voller."],
];

export function dailyPlan(day: string): DailyPlan {
  const seed = hashString("contrail-daily-" + day);
  const r = new Rng(seed);
  const year = r.pick([1955, 1958, 1962, 1966, 1970, 1975, 1981, 1986, 1991, 1996, 2001, 2006, 2011, 2016, 2021, 2026, 2030]);
  const homes = CITIES.filter((c) => airportClass(c, year) >= 3);
  const hub = r.pick(homes).id;
  // Money for a handful of the small planes of that year: planes got dearer much faster than everything else.
  const cash = Math.round((r.pick([0.5, 0.7, 1, 1.5, 2.5, 4]) * Math.max(620_000 * priceLevel(year), 4 * listPrice(starterType(year), year))) / 1000) * 1000;
  return { day, seed, year, hub, cash, twist: r.int(0, TWISTS.length - 1) };
}

export function dailyGame(day: string, name: string, color: string): Game {
  const p = dailyPlan(day);
  const o: NewGame = { seed: p.seed, mode: "daily", diff: 1, name, color, hub: p.hub, year: p.year, cash: p.cash, rivals: 3, events: true, day, years: 10 };
  const g = newGame(o);
  const w0 = weekOfYear(p.year);
  const hubI = g.airlines[0].hub;
  const add = (k: "demand" | "fuel" | "tour", scope: string, mult: number, from: number, weeks: number) => {
    // Mods run from now; one that starts later is planned through a second mod that undoes the first until then.
    if (from > 0) g.mods.push({ k, scope, mult: 1 / mult, until: w0 + from, tag: "daily" });
    g.mods.push({ k, scope, mult, until: w0 + from + weeks, tag: "daily" });
  };
  if (p.twist === 0) add("fuel", "all", 1.5, 104, 104);
  if (p.twist === 1) add("demand", "all", 1.2, 0, 260);
  if (p.twist === 2) add("demand", "all", 0.75, 156, 156);
  if (p.twist === 3) add("fuel", "all", 0.67, 0, 520);
  if (p.twist === 4) add("demand", "c:" + hubI, 1.5, 0, 520);
  if (p.twist === 5) add("tour", "all", 1.6, 0, 520);
  return g;
}
