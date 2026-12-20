// Milestones of a career (with a reward) and the achievements Toki shows.
import type { Airline, Game } from "./types";
import { yearOf } from "./types";
import { CITIES } from "./cities";
import { PLANE } from "./planes";
import { priceLevel } from "./econ";
import { addNews, player } from "./game";

export interface Goal {
  id: string;
  en: string;
  de: string;
  /** Progress 0 … 1 */
  test: (g: Game, me: Airline) => number;
  /** Reward in 1955 dollars (scaled to the year), or reputation points when small */
  cash?: number;
  rep?: number;
  /** Only in games of this generation or later (see `Game.gen`): older careers keep their list as it was. */
  gen?: number;
}

const regions = (me: Airline) => {
  const s = new Set<string>();
  for (const r of me.routes) {
    s.add(CITIES[r.a].region);
    s.add(CITIES[r.b].region);
  }
  return s.size;
};
const jets = (me: Airline) => me.planes.filter((p) => ["jet", "wide", "sst", "regional"].includes(PLANE[p.t].kind)).length;
const pax = (me: Airline) => me.totPax + me.yPax + me.cur.pax;
const longest = (me: Airline) => me.routes.reduce((m, r) => Math.max(m, r.dist), 0);
const flying = (me: Airline) => me.routes.filter((r) => r.last.legs > 0).length;
const rank = (g: Game) => 1 + g.airlines.filter((a) => a.alive && a.id !== 0 && a.value > player(g).value).length;

export const GOALS: Goal[] = [
  { id: "g-route", en: "Fly your first route", de: "Fliege deine erste Strecke", test: (_g, me) => Math.min(1, flying(me)), cash: 20_000 },
  { id: "g-month", en: "Close a month with a profit", de: "Schliesse einen Monat mit Gewinn ab", test: (_g, me) => (me.months.some((m) => m.profit > 0) ? 1 : 0), cash: 25_000, gen: 2 },
  { id: "g-2planes", en: "Have two planes", de: "Besitze zwei Flugzeuge", test: (_g, me) => me.planes.length / 2, cash: 30_000, gen: 2 },
  { id: "g-3routes", en: "Fly three routes", de: "Fliege drei Strecken", test: (_g, me) => flying(me) / 3, cash: 40_000 },
  { id: "g-5planes", en: "Have five planes", de: "Besitze fünf Flugzeuge", test: (_g, me) => me.planes.length / 5, cash: 80_000 },
  { id: "g-year", en: "Finish a year with a profit", de: "Schliesse ein Jahr mit Gewinn ab", test: (_g, me) => (me.years.some((y) => y.profit > 0) ? 1 : 0), cash: 60_000, gen: 2 },
  { id: "g-100k", en: "Carry 100,000 passengers", de: "Befördere 100 000 Passagiere", test: (_g, me) => pax(me) / 1e5, rep: 4 },
  { id: "g-10routes", en: "Fly ten routes", de: "Fliege zehn Strecken", test: (_g, me) => flying(me) / 10, cash: 150_000 },
  { id: "g-jet", en: "Put your first jet into service", de: "Nimm deinen ersten Jet in Betrieb", test: (_g, me) => Math.min(1, jets(me)), rep: 5 },
  { id: "g-ocean", en: "Open a route longer than 5,000 km", de: "Eröffne eine Strecke über 5000 km", test: (_g, me) => longest(me) / 5000, cash: 250_000 },
  { id: "g-base", en: "Open a second base", de: "Eröffne eine zweite Basis", test: (_g, me) => (me.bases.length >= 2 ? 1 : 0), cash: 200_000 },
  { id: "g-20planes", en: "Have 20 planes", de: "Besitze 20 Flugzeuge", test: (_g, me) => me.planes.length / 20, cash: 500_000 },
  { id: "g-4regions", en: "Fly to four parts of the world", de: "Fliege in vier Erdteile", test: (_g, me) => regions(me) / 4, cash: 600_000 },
  { id: "g-10m", en: "Carry 10 million passengers", de: "Befördere 10 Millionen Passagiere", test: (_g, me) => pax(me) / 1e7, rep: 6 },
  { id: "g-public", en: "Take the airline public", de: "Bring die Airline an die Börse", test: (_g, me) => (me.pct < 1 ? 1 : 0), rep: 3 },
  { id: "g-top", en: "Become the most valuable airline", de: "Werde die wertvollste Airline", test: (g) => (g.airlines.filter((a) => a.alive).length > 1 && rank(g) === 1 ? 1 : 0), cash: 2_000_000 },
  { id: "g-7regions", en: "Fly to all seven parts of the world", de: "Fliege in alle sieben Erdteile", test: (_g, me) => regions(me) / 7, cash: 2_000_000 },
  { id: "g-60planes", en: "Have 60 planes", de: "Besitze 60 Flugzeuge", test: (_g, me) => me.planes.length / 60, cash: 3_000_000 },
  { id: "g-100m", en: "Carry 100 million passengers", de: "Befördere 100 Millionen Passagiere", test: (_g, me) => pax(me) / 1e8, rep: 8 },
];

/** The milestones of a game: careers started before version 2.0 keep the list they began with. */
export const goalsOf = (g: Game): Goal[] => GOALS.filter((x) => !x.gen || (g.gen ?? 0) >= x.gen);

/** The bonus a milestone pays in a game, in the money of its year (0 when it pays in reputation). */
export function bonusOf(g: Game, x: Goal): number {
  if (!x.cash || g.mode !== "career") return 0;
  return Math.round((x.cash * priceLevel(yearOf(g.week)) * [1.3, 1, 0.8][g.diff]) / 1000) * 1000;
}

export interface Ach {
  id: string;
  icon: string;
  en: string;
  de: string;
  den: string;
  dde: string;
  test: (g: Game, me: Airline) => boolean;
}

const real = (v: number, g: Game) => v / priceLevel(yearOf(g.week));

export const ACHIEVEMENTS: Ach[] = [
  { id: "first-route", icon: "🛫", en: "Cleared for take-off", de: "Startfreigabe", den: "Fly your first route.", dde: "Fliege deine erste Strecke.", test: (_g, me) => flying(me) >= 1 },
  { id: "ten-routes", icon: "🗺️", en: "A proper network", de: "Ein richtiges Netz", den: "Fly ten routes at the same time.", dde: "Fliege zehn Strecken gleichzeitig.", test: (_g, me) => flying(me) >= 10 },
  { id: "fifty-routes", icon: "🕸️", en: "Lines all over the map", de: "Linien über die ganze Karte", den: "Fly fifty routes at the same time.", dde: "Fliege fünfzig Strecken gleichzeitig.", test: (_g, me) => flying(me) >= 50 },
  { id: "first-jet", icon: "💨", en: "Jet set", de: "Jetset", den: "Put your first jet into service.", dde: "Nimm deinen ersten Jet in Betrieb.", test: (g, me) => me.planes.some((p) => p.ready <= g.week && ["jet", "wide", "sst", "regional"].includes(PLANE[p.t].kind)) },
  { id: "ocean-hop", icon: "🌊", en: "Across the pond", de: "Über den grossen Teich", den: "Open a route longer than 5,000 km.", dde: "Eröffne eine Strecke über 5000 km.", test: (_g, me) => longest(me) >= 5000 },
  { id: "world-wide", icon: "🌍", en: "Seven parts of the world", de: "Sieben Erdteile", den: "Fly to every part of the world at once.", dde: "Fliege gleichzeitig in jeden Erdteil.", test: (_g, me) => regions(me) >= 7 },
  { id: "fleet-10", icon: "✈️", en: "Ten tails", de: "Zehn Leitwerke", den: "Have ten planes.", dde: "Besitze zehn Flugzeuge.", test: (_g, me) => me.planes.length >= 10 },
  { id: "fleet-50", icon: "🛩️", en: "Fifty tails", de: "Fünfzig Leitwerke", den: "Have fifty planes.", dde: "Besitze fünfzig Flugzeuge.", test: (_g, me) => me.planes.length >= 50 },
  { id: "pax-1m", icon: "🧳", en: "A million guests", de: "Eine Million Gäste", den: "Carry one million passengers in one game.", dde: "Befördere in einem Spiel eine Million Passagiere.", test: (_g, me) => pax(me) >= 1e6 },
  { id: "pax-100m", icon: "🎫", en: "A hundred million guests", de: "Hundert Millionen Gäste", den: "Carry 100 million passengers in one game.", dde: "Befördere in einem Spiel 100 Millionen Passagiere.", test: (_g, me) => pax(me) >= 1e8 },
  { id: "value-100m", icon: "💰", en: "Nine figures", de: "Neun Stellen", den: "Reach a company value of $100 million.", dde: "Erreiche einen Firmenwert von 100 Millionen Dollar.", test: (_g, me) => me.value >= 1e8 },
  { id: "value-1b", icon: "🏦", en: "The billion-dollar airline", de: "Die Milliarden-Airline", den: "Reach a company value of $1 billion.", dde: "Erreiche einen Firmenwert von 1 Milliarde Dollar.", test: (_g, me) => me.value >= 1e9 },
  { id: "value-20b", icon: "👑", en: "Queen of the skies", de: "Königin der Lüfte", den: "Reach a company value of $20 billion.", dde: "Erreiche einen Firmenwert von 20 Milliarden Dollar.", test: (_g, me) => me.value >= 2e10 },
  { id: "went-public", icon: "🔔", en: "Ring the bell", de: "Die Glocke läuten", den: "Take your airline public.", dde: "Bring deine Airline an die Börse.", test: (_g, me) => me.pct < 1 },
  { id: "merger", icon: "🤝", en: "Merger", de: "Fusion", den: "Buy a rival airline.", dde: "Kaufe eine rivalisierende Airline.", test: (g) => !!g.flags.boughtRival },
  { id: "number-one", icon: "🥇", en: "Number one", de: "Die Nummer eins", den: "Be the most valuable airline in a game with rivals.", dde: "Sei die wertvollste Airline in einem Spiel mit Rivalen.", test: (g, me) => g.airlines.filter((a) => a.alive).length > 1 && rank(g) === 1 && me.planes.length >= 5 },
  { id: "second-base", icon: "🏠", en: "A second home", de: "Ein zweites Zuhause", den: "Open a second base.", dde: "Eröffne eine zweite Basis.", test: (_g, me) => me.bases.length >= 2 },
  { id: "hub-king", icon: "⭐", en: "Hub and spoke", de: "Nabe und Speichen", den: "Fly 15 routes from one city.", dde: "Fliege 15 Strecken ab einer Stadt.", test: (_g, me) => { const n = new Map<number, number>(); for (const r of me.routes) { n.set(r.a, (n.get(r.a) || 0) + 1); n.set(r.b, (n.get(r.b) || 0) + 1); } return Math.max(0, ...n.values()) >= 15; } },
  { id: "supersonic", icon: "🚀", en: "Faster than sound", de: "Schneller als der Schall", den: "Put a supersonic plane into service.", dde: "Nimm ein Überschallflugzeug in Betrieb.", test: (g, me) => me.planes.some((p) => p.ready <= g.week && PLANE[p.t].kind === "sst") },
  { id: "clean-skies", icon: "🌱", en: "Clean skies", de: "Sauberer Himmel", den: "Have ten electric or hydrogen planes.", dde: "Besitze zehn Elektro- oder Wasserstoffflugzeuge.", test: (_g, me) => me.planes.filter((p) => ["electric", "hydrogen"].includes(PLANE[p.t].kind)).length >= 10 },
  { id: "full-house", icon: "💺", en: "Full house", de: "Ausgebucht", den: "Fill 90% of the seats across your airline in a month.", dde: "Fülle in einem Monat 90% aller Sitze deiner Airline.", test: (_g, me) => { const m = me.months[me.months.length - 1]; return !!m && m.pax > 5000 && m.lf >= 0.9; } },
  { id: "good-timing", icon: "⛽", en: "Good timing", de: "Gutes Timing", den: "Hold a fuel contract when an oil shock hits.", dde: "Halte einen Treibstoffvertrag, wenn ein Ölschock kommt.", test: (g, me) => !!g.flags.fuelCrisis && g.flags.fuelCrisis === g.week && !!me.fuelDeal && me.fuelDeal.until > g.week },
  { id: "comeback", icon: "🛟", en: "Back from the brink", de: "Zurück vom Abgrund", den: "Take the rescue loan and later finish a year with a profit.", dde: "Nimm den Rettungskredit und schliesse später ein Jahr mit Gewinn ab.", test: (g, me) => !!g.flags.rescued && me.years.some((y) => (y.y - 1954) * 52 > g.flags.rescued && y.profit > 0) },
  { id: "debt-free", icon: "🧾", en: "Owe nothing", de: "Nichts schuldig", den: "Have 20 planes, all owned, and no debt.", dde: "Besitze 20 Flugzeuge, alle gekauft, und habe keine Schulden.", test: (_g, me) => me.planes.length >= 20 && me.debt <= 0 && me.planes.every((p) => p.own) },
  { id: "in-the-black", icon: "📈", en: "In the black", de: "Schwarze Zahlen", den: "Finish a whole year with a profit.", dde: "Schliesse ein ganzes Jahr mit Gewinn ab.", test: (_g, me) => me.years.some((y) => y.profit > 0) },
  { id: "jet-age", icon: "🛬", en: "Into the jet age", de: "Ins Düsenzeitalter", den: "Lead your airline from 1955 into 1965.", dde: "Führe deine Airline von 1955 bis ins Jahr 1965.", test: (g) => g.mode === "career" && g.start === 0 && yearOf(g.week) >= 1965 },
  { id: "neon-nights", icon: "🌃", en: "Neon nights", de: "Neonnächte", den: "Lead your airline from the fifties into the eighties.", dde: "Führe deine Airline von den Fünfzigern in die Achtziger.", test: (g) => g.mode === "career" && g.start === 0 && yearOf(g.week) >= 1980 },
  { id: "career-done", icon: "🏁", en: "Eighty-five years aloft", de: "Fünfundachtzig Jahre in der Luft", den: "Finish a career in 2040.", dde: "Beende eine Karriere im Jahr 2040.", test: (g) => g.mode === "career" && !!g.over && g.over.why === "end" },
  { id: "hard-done", icon: "🦅", en: "The hard way", de: "Auf die harte Tour", den: "Finish a career on Hard.", dde: "Beende eine Karriere auf Schwer.", test: (g) => g.mode === "career" && g.diff === 2 && !!g.over && g.over.why === "end" },
  { id: "daily-done", icon: "📅", en: "Today's flight plan", de: "Der Flugplan von heute", den: "Finish a daily challenge.", dde: "Beende eine Tagesaufgabe.", test: (g) => g.mode === "daily" && !!g.over && g.over.why === "end" },
];
void real;

export function goalsDone(g: Game): number {
  return goalsOf(g).filter((x) => g.flags[x.id]).length;
}
/** The first milestone not reached yet, or null. */
export const nextGoal = (g: Game): Goal | null => goalsOf(g).find((x) => !g.flags[x.id]) ?? null;

export function checkGoals(g: Game): void {
  const me = player(g);
  if (!me.alive) return;
  if (g.mode !== "daily") {
    for (const x of goalsOf(g)) {
      if (g.flags[x.id]) continue;
      if (x.test(g, me) < 1) continue;
      g.flags[x.id] = g.week;
      let en = `Milestone: ${x.en}.`, de = `Meilenstein: ${x.de}.`;
      const v = bonusOf(g, x);
      if (v > 0) {
        me.cash += v;
        en += ` The board pays a bonus of $${v.toLocaleString("en-US")}.`;
        de += ` Der Verwaltungsrat zahlt einen Bonus von ${v.toLocaleString("de-DE")} $.`;
      } else if (x.rep) {
        me.rep = Math.min(100, me.rep + x.rep);
        en += " Your good name grows.";
        de += " Dein Ruf wächst.";
      }
      addNews(g, "goal", en, de);
      g.fx.push({ t: "goal", d: x.id, v });
    }
  }
  // Achievements count in the career and the daily challenge, not in the sandbox.
  if (g.mode === "sandbox") return;
  for (const a of ACHIEVEMENTS) {
    if (g.flags["a:" + a.id]) continue;
    if (!a.test(g, me)) continue;
    g.flags["a:" + a.id] = g.week;
    g.fx.push({ t: "ach", d: a.id });
  }
}
