// The world outside the airline: a timeline every game shares (wars, oil shocks, booms, new
// technology, sports), and things that happen to the player, answered with a choice.
import type { Airline, Card, Game, Mod } from "./types";
import { yearOf, woy, weekOfYear } from "./types";
import { Rng, hashString } from "./rng";
import { CITIES } from "./cities";
import { priceLevel, fuelBase } from "./econ";
import { PLANE, listPrice } from "./planes";
import { airportClass, dist } from "./market";
import { addNews, pay, player, openRoute, findRoute, planeValue, makePlane, defaultLayout, creditLimit } from "./game";
import { usedIdea } from "./advice";

type Pair = [string, string];

interface Story {
  y: number;
  w: number;
  id: string;
  /** Weeks of warning, and what the papers say then */
  warn?: number;
  warnNews?: Pair;
  news: Pair;
  kind?: string;
  mods?: [Mod["k"], string, number, number][];
  run?: (g: Game) => void;
  card?: string;
}

const STORY: Story[] = [
  { y: 1956, w: 43, id: "canal", warn: 5, warnNews: ["Tension at the great canal: tankers may soon have to sail the long way round. Fuel could get dearer.", "Spannung am grossen Kanal: Tanker müssen vielleicht bald den langen Weg fahren. Treibstoff könnte teurer werden."],
    news: ["The canal is closed. Fuel costs a third more for half a year, and few people fly to the Middle East.", "Der Kanal ist gesperrt. Treibstoff kostet ein halbes Jahr lang ein Drittel mehr, und kaum jemand fliegt in den Nahen Osten."], kind: "bad",
    mods: [["fuel", "all", 1.35, 26], ["demand", "me", 0.75, 26]] },
  { y: 1958, w: 40, id: "jets", news: ["The first jet airliners carry passengers: twice as fast, and smooth above the weather. Propeller planes will soon look old on long routes.", "Die ersten Düsenflugzeuge fliegen Passagiere: doppelt so schnell und ruhig über dem Wetter. Propellerflugzeuge sehen auf langen Strecken bald alt aus."], kind: "world" },
  { y: 1961, w: 4, id: "boom60", news: ["The good years: wages rise everywhere, and people want to see the world. More travellers on every route.", "Die guten Jahre: Überall steigen die Löhne, und die Leute wollen die Welt sehen. Mehr Reisende auf jeder Strecke."], kind: "good", mods: [["demand", "all", 1.1, 420]] },
  { y: 1961, w: 14, id: "wages", news: ["Wages are climbing everywhere: crews, mechanics and airports cost more every year. Small old propeller planes feel it first.", "Die Löhne steigen überall: Crews, Mechaniker und Flughäfen kosten jedes Jahr mehr. Kleine alte Propellerflugzeuge spüren es zuerst."], kind: "world" },
  { y: 1967, w: 22, id: "war67", news: ["War in the Middle East. For some months hardly anyone flies there.", "Krieg im Nahen Osten. Einige Monate lang fliegt kaum jemand dorthin."], kind: "bad", mods: [["demand", "me", 0.6, 18]] },
  { y: 1970, w: 3, id: "giants", news: ["The first giant jets enter service: twice the seats and a lower cost for each. Big airports only.", "Die ersten Riesenjets fliegen: doppelt so viele Sitze und tiefere Kosten pro Sitz. Nur für grosse Flughäfen."], kind: "world" },
  { y: 1973, w: 42, id: "oil1", warn: 7, warnNews: ["The oil states threaten to turn off the taps. A fuel contract signed now would hold its price.", "Die Ölstaaten drohen, den Hahn zuzudrehen. Ein Treibstoffvertrag von heute würde seinen Preis halten."],
    news: ["Oil shock! Fuel costs more than twice as much, and it will stay dear for years. Thirsty old planes are a burden now.", "Ölschock! Treibstoff kostet mehr als das Doppelte und bleibt jahrelang teuer. Durstige alte Flugzeuge sind jetzt eine Last."], kind: "bad",
    mods: [["fuel", "all", 1.15, 40], ["demand", "all", 0.93, 70]] },
  { y: 1976, w: 3, id: "sst", news: ["Supersonic passenger flights begin: across the ocean in three and a half hours, for those who can pay.", "Überschall-Passagierflüge beginnen: in dreieinhalb Stunden über den Ozean, für alle, die es bezahlen können."], kind: "world" },
  { y: 1978, w: 43, id: "open", warn: 20, warnNews: ["Governments plan to stop fixing routes and fares. Soon every airline may fly where it likes.", "Die Regierungen wollen Strecken und Preise nicht mehr vorschreiben. Bald darf jede Airline fliegen, wohin sie will."],
    news: ["The skies are open: landing rights cost half, and newcomers attack with low fares. Watch your prices.", "Der Himmel ist offen: Landerechte kosten die Hälfte, und Neulinge greifen mit tiefen Preisen an. Achte auf deine Tarife."], kind: "world", run: (g) => { g.open = true; } },
  { y: 1979, w: 10, id: "oil2", warn: 5, warnNews: ["Revolution in an oil country: traders expect a second oil shock.", "Revolution in einem Ölland: Händler rechnen mit einem zweiten Ölschock."],
    news: ["The second oil shock: fuel nearly doubles again, and a recession follows.", "Der zweite Ölschock: Treibstoff kostet wieder fast das Doppelte, und eine Rezession folgt."], kind: "bad",
    mods: [["fuel", "all", 1.12, 50], ["demand", "all", 0.94, 110]] },
  { y: 1983, w: 4, id: "boom80", news: ["The economy roars back. Business travellers fill the front rows.", "Die Wirtschaft brummt wieder. Geschäftsreisende füllen die vorderen Reihen."], kind: "good", mods: [["demand", "all", 1.07, 330]] },
  { y: 1986, w: 17, id: "scare86", news: ["Fear of attacks and a reactor accident: this summer many travellers stay away from Europe.", "Angst vor Anschlägen und ein Reaktorunfall: Diesen Sommer meiden viele Reisende Europa."], kind: "bad", mods: [["demand", "eu", 0.85, 26]] },
  { y: 1990, w: 31, id: "gulf", warn: 3, warnNews: ["Troops gather at a border in the Gulf. Oil traders hold their breath.", "Truppen sammeln sich an einer Grenze am Golf. Die Ölhändler halten den Atem an."],
    news: ["War in the Gulf: fuel jumps for half a year, and people are afraid to fly.", "Krieg am Golf: Treibstoff springt ein halbes Jahr lang nach oben, und die Leute haben Angst zu fliegen."], kind: "bad",
    mods: [["fuel", "all", 1.5, 30], ["demand", "all", 0.9, 50], ["demand", "me", 0.6, 40]] },
  { y: 1992, w: 1, id: "single", news: ["Europe becomes one market: flying between its countries gets easier and busier.", "Europa wird ein Markt: Fliegen zwischen seinen Ländern wird einfacher und beliebter."], kind: "good", mods: [["demand", "eu", 1.08, 900]] },
  { y: 1995, w: 30, id: "web", news: ["Tickets are now sold on the World Wide Web. Everyone can compare fares in a minute.", "Tickets gibt es jetzt im World Wide Web. Jeder kann Preise in einer Minute vergleichen."], kind: "world" },
  { y: 1997, w: 27, id: "asia97", news: ["Currencies crash across Asia. For more than a year far fewer people there can afford to fly.", "In ganz Asien stürzen die Währungen ab. Über ein Jahr lang können sich dort viel weniger Leute das Fliegen leisten."], kind: "bad", mods: [["demand", "as", 0.78, 70]] },
  { y: 1999, w: 1, id: "boom99", news: ["The new economy: money is easy and planes are full.", "Die New Economy: Geld sitzt locker, und die Flugzeuge sind voll."], kind: "good", mods: [["demand", "all", 1.06, 130]] },
  { y: 2001, w: 37, id: "dark", news: ["Dark September: attacks with airliners shock the world. Flights are grounded for days, and for a long time many people will not fly.", "Dunkler September: Anschläge mit Flugzeugen erschüttern die Welt. Tagelang bleiben alle am Boden, und lange wollen viele nicht mehr fliegen."], kind: "bad",
    mods: [["cancel", "all", 0.45, 1], ["demand", "all", 0.88, 106], ["demand", "all", 0.78, 26], ["demand", "na", 0.9, 50]] },
  { y: 2003, w: 12, id: "lung", news: ["A lung disease spreads in East Asia. For a few months planes there fly half empty.", "In Ostasien breitet sich eine Lungenkrankheit aus. Ein paar Monate lang fliegen die Flugzeuge dort halb leer."], kind: "bad", mods: [["demand", "as", 0.6, 18]] },
  { y: 2007, w: 40, id: "fuel08", warn: 6, warnNews: ["Oil climbs week after week. Analysts expect record prices next year.", "Öl steigt Woche für Woche. Analysten erwarten nächstes Jahr Rekordpreise."],
    news: ["Fuel at a record high: for almost a year every flight costs far more.", "Treibstoff auf Rekordhoch: Fast ein Jahr lang kostet jeder Flug viel mehr."], kind: "bad", mods: [["fuel", "all", 1.3, 45]] },
  { y: 2008, w: 38, id: "crash08", news: ["Banks collapse and the world economy stalls. Fewer travellers for nearly two years, and business class suffers most.", "Banken brechen zusammen, die Weltwirtschaft stockt. Fast zwei Jahre lang weniger Reisende, und die Business Class leidet am meisten."], kind: "bad", mods: [["demand", "all", 0.86, 90]] },
  { y: 2010, w: 15, id: "ash", news: ["A volcano in the far north fills Europe's sky with ash: two weeks with hardly any flights.", "Ein Vulkan im hohen Norden füllt Europas Himmel mit Asche: zwei Wochen fast ohne Flüge."], kind: "bad", mods: [["cancel", "eu", 0.2, 2]] },
  { y: 2012, w: 1, id: "boom10", news: ["A long upswing begins, and a new middle class in Asia takes to the air.", "Ein langer Aufschwung beginnt, und eine neue Mittelschicht in Asien hebt ab."], kind: "good", mods: [["demand", "all", 1.05, 400], ["demand", "as", 1.08, 400]] },
  { y: 2014, w: 40, id: "cheapoil", news: ["The oil price collapses: fuel is cheap for three years.", "Der Ölpreis bricht ein: Treibstoff ist drei Jahre lang günstig."], kind: "good", mods: [["fuel", "all", 0.68, 150]] },
  { y: 2020, w: 9, id: "virus", warn: 6, warnNews: ["A new virus spreads from city to city. Health authorities are worried, and borders may close.", "Ein neues Virus springt von Stadt zu Stadt. Die Behörden sind besorgt, und Grenzen könnten schliessen."],
    news: ["Pandemic! Borders close and the sky empties: for months only one traveller in five is left. Park planes, save cash, hold on.", "Pandemie! Grenzen schliessen, der Himmel leert sich: Monatelang bleibt nur jeder fünfte Reisende. Stell Flugzeuge ab, spare Geld, halte durch."], kind: "bad",
    mods: [["demand", "all", 0.82, 100], ["demand", "all", 0.62, 58], ["demand", "all", 0.4, 27]], card: "aid" },
  { y: 2022, w: 9, id: "fuel22", news: ["War drives energy prices up: fuel costs half as much again for a year.", "Krieg treibt die Energiepreise: Treibstoff kostet ein Jahr lang die Hälfte mehr."], kind: "bad", mods: [["fuel", "all", 1.3, 50]] },
  { y: 2026, w: 1, id: "carbon", warn: 30, warnNews: ["From next year every litre of fuel will carry a carbon charge that rises year by year. Clean planes will pay nothing.", "Ab nächstem Jahr trägt jeder Liter Treibstoff eine CO₂-Abgabe, die Jahr für Jahr steigt. Saubere Flugzeuge zahlen nichts."],
    news: ["The carbon charge is here. It starts small and grows every year: thirsty planes get expensive.", "Die CO₂-Abgabe ist da. Sie beginnt klein und wächst jedes Jahr: Durstige Flugzeuge werden teuer."], kind: "world" },
  { y: 2031, w: 1, id: "boom30", news: ["Clean flying is in fashion: after years of doubt, people travel with a good conscience again.", "Sauberes Fliegen ist in Mode: Nach Jahren des Zweifels reisen die Leute wieder mit gutem Gewissen."], kind: "good", mods: [["demand", "all", 1.07, 300]] },
  { y: 2036, w: 20, id: "sunstorm", warn: 1, warnNews: ["Astronomers warn of a strong solar storm next week. Navigation may fail.", "Astronomen warnen vor einem starken Sonnensturm nächste Woche. Die Navigation könnte ausfallen."],
    news: ["A solar storm knocks out navigation: half of all flights are cancelled this week.", "Ein Sonnensturm legt die Navigation lahm: Die Hälfte aller Flüge fällt diese Woche aus."], kind: "bad", mods: [["cancel", "all", 0.5, 1]] },
];

/** The city that holds the World Games of a year (every four years), the same for a given seed. */
export function gamesHost(seed: number, year: number): number {
  const r = new Rng(hashString(`games${seed}:${year}`));
  const big = CITIES.filter((c) => airportClass(c, year) >= 4);
  const list = big.length >= 6 ? big : CITIES.filter((c) => airportClass(c, year) >= 3);
  return r.pick(list).i;
}
/** The country that holds the Football Cup of a year. */
export function cupHost(seed: number, year: number): string {
  const r = new Rng(hashString(`cup${seed}:${year}`));
  return r.pick(["br", "de", "gb", "it", "fr", "es", "mx", "ar", "us", "jp", "za", "au", "kr", "se", "ch", "ru", "cn", "in", "ca", "tr"]);
}
const countryCity = (cc: string) => CITIES.filter((c) => c.cc === cc).sort((a, b) => b.pop[1] - a.pop[1])[0];

export function startStory(g: Game): void {
  g.flags.lastCard = g.week;
}

const cityName = (i: number): Pair => [CITIES[i].name, CITIES[i].de];

export function runEvents(g: Game): void {
  const year = yearOf(g.week), w = woy(g.week);
  for (const s of STORY) {
    const at = weekOfYear(s.y) + s.w;
    if (s.warn && s.warnNews && g.week === at - s.warn) addNews(g, "world", s.warnNews[0], s.warnNews[1]);
    if (g.week !== at) continue;
    addNews(g, s.kind ?? "world", s.news[0], s.news[1]);
    for (const m of s.mods ?? []) g.mods.push({ k: m[0], scope: m[1], mult: m[2], until: g.week + m[3], tag: s.id });
    s.run?.(g);
    if (s.card && !g.cards.some((c) => c.t === s.card)) g.cards.push({ t: s.card, w: g.week, d: {} });
    g.fx.push({ t: "world", d: { id: s.id, kind: s.kind ?? "world", en: s.news[0], de: s.news[1] } });
    if (s.id === "oil1" || s.id === "oil2" || s.id === "fuel08") g.flags.fuelCrisis = g.week;
  }
  // Carbon charge from 2026, growing.
  g.carbon = year >= 2026 ? fuelBase(year) * (0.08 + 0.035 * (year - 2026)) : 0;

  // World Games: summers of every fourth year. Football Cup two years apart from them.
  if (year % 4 === 0) {
    const host = gamesHost(g.seed, year);
    if (w === 30) {
      g.mods.push({ k: "demand", scope: "c:" + host, mult: 2.1, until: g.week + 3, tag: "games" });
      const [en, de] = cityName(host);
      addNews(g, "good", `The World Games open in ${en}: three weeks of full planes to the city.`, `Die Weltspiele in ${de} sind eröffnet: drei Wochen volle Flugzeuge in die Stadt.`);
    }
  }
  if (year % 4 === 2 && w === 2) {
    const host = gamesHost(g.seed, year + 2);
    const [en, de] = cityName(host);
    addNews(g, "world", `${en} will hold the World Games in ${year + 2}. Airlines that fly there in that summer will earn well.`, `${de} bekommt die Weltspiele ${year + 2}. Wer in jenem Sommer dorthin fliegt, verdient gut.`);
  }
  if (year % 4 === 2) {
    const cc = cupHost(g.seed, year);
    const c = countryCity(cc);
    if (c && w === 23) {
      g.mods.push({ k: "demand", scope: "cc:" + cc, mult: 1.6, until: g.week + 4, tag: "cup" });
      addNews(g, "good", `The Football Cup kicks off: fans from everywhere fly to ${c.name} and the other host cities for a month.`, `Der Fussball-Cup beginnt: Fans aus aller Welt fliegen einen Monat lang nach ${c.de} und in die anderen Spielorte.`);
    }
  }
  if (year % 4 === 1 && w === 40) {
    const c = countryCity(cupHost(g.seed, year + 1));
    if (c) addNews(g, "world", `Next summer's Football Cup will be played around ${c.name}.`, `Der Fussball-Cup im nächsten Sommer wird rund um ${c.de} gespielt.`);
  }

  // Follow-ups of earlier choices.
  if (g.plan.length) {
    const due = g.plan.filter((p) => p[0] <= g.week);
    if (due.length) {
      g.plan = g.plan.filter((p) => p[0] > g.week);
      for (const p of due) FOLLOW[p[1]]?.(g, p[2]);
    }
  }

  // Cards nobody answered: the cautious choice is taken.
  for (let i = g.cards.length - 1; i >= 0; i--) {
    const c = g.cards[i];
    if (c.t !== "rescue" && g.week - c.w >= 8) resolveCard(g, i, cardView(g, c).opts.length - 1);
  }

  // Something for the player to decide, now and then.
  const me = player(g);
  if (g.cards.length || !me.alive) return;
  const since = g.week - (g.flags.lastCard ?? g.start);
  if (since < 18 || g.week - g.start < 10) return;
  const r = new Rng(g.rs);
  const roll = r.chance(Math.min(0.12, 0.012 + (since - 18) * 0.004));
  if (roll) {
    const kinds = Object.keys(CARDS).filter((k) => !CARDS[k].special);
    for (let n = 0; n < 6; n++) {
      const k = r.pick(kinds);
      if (g.flags["c:" + k] && g.week - g.flags["c:" + k] < 150) continue;
      const d = CARDS[k].make(g, me, r);
      if (!d) continue;
      g.cards.push({ t: k, w: g.week, d });
      g.flags["c:" + k] = g.week;
      g.flags.lastCard = g.week;
      g.fx.push({ t: "card" });
      break;
    }
  }
  g.rs = r.s;
}

const FOLLOW: Record<string, (g: Game, d: Record<string, any>) => void> = {
  strike: (g) => {
    g.mods.push({ k: "cancel", scope: "c:" + player(g).hub, mult: 0.3, until: g.week + 2, tag: "strike" });
    const me = player(g);
    me.rep = Math.max(0, me.rep - 4);
    addNews(g, "bad", "Your pilots walk out: for two weeks most flights from your home airport are cancelled.", "Deine Piloten streiken: Zwei Wochen lang fallen die meisten Flüge ab deinem Heimatflughafen aus.");
    g.fx.push({ t: "warn" });
  },
  peace: (g) => addNews(g, "good", "The pilots grumble, but they keep flying. No strike.", "Die Piloten murren, aber sie fliegen weiter. Kein Streik."),
};

// ---------- Cards ----------

interface Opt {
  en: string;
  de: string;
  /** What it costs or brings, shown under the button */
  note?: Pair;
  run: (g: Game, me: Airline, d: Record<string, any>, r: Rng) => Pair;
}
interface CardDef {
  icon: string;
  special?: boolean;
  title: Pair;
  text: (g: Game, d: Record<string, any>) => Pair;
  make: (g: Game, me: Airline, r: Rng) => Record<string, any> | null;
  opts: (g: Game, d: Record<string, any>) => Opt[];
}

const usd = (v: number): Pair => {
  const a = Math.abs(v);
  const f = (n: number, d: number, de: boolean) => (de ? n.toFixed(d).replace(".", ",") : n.toFixed(d));
  if (a >= 1e9) return [`$${f(a / 1e9, 2, false)}B`, `${f(a / 1e9, 2, true)} Mrd. $`];
  if (a >= 1e6) return [`$${f(a / 1e6, a >= 1e7 ? 1 : 2, false)}M`, `${f(a / 1e6, a >= 1e7 ? 1 : 2, true)} Mio. $`];
  if (a >= 10000) return [`$${Math.round(a / 1000)}k`, `${Math.round(a / 1000)} Tsd. $`];
  return [`$${Math.round(a).toLocaleString("en-US")}`, `${Math.round(a).toLocaleString("de-DE")} $`];
};
/** A sum that hurts a little at the airline's size: about `weeks` weeks of revenue, never tiny. */
function sum(g: Game, me: Airline, weeks: number): number {
  let rev = 0;
  for (const r of me.routes) rev += r.last.rev;
  const v = Math.max(6000 * priceLevel(yearOf(g.week)), rev * weeks);
  const mag = Math.pow(10, Math.max(2, Math.floor(Math.log10(v)) - 1));
  return Math.round(v / mag) * mag;
}
const cost = (v: number): Pair => { const u = usd(v); return [`Costs ${u[0]}`, `Kostet ${u[1]}`]; };
const gain = (v: number): Pair => { const u = usd(v); return [`Brings ${u[0]}`, `Bringt ${u[1]}`]; };
const rep = (me: Airline, d: number) => { me.rep = Math.max(0, Math.min(100, me.rep + d)); };

const TECH: { id: string; from: number; to: number; title: Pair; text: Pair }[] = [
  { id: "res", from: 1962, to: 1979, title: ["Computer reservations", "Buchen per Computer"], text: ["A computer firm offers a machine that books every seat in seconds, instead of clerks with card files.", "Eine Computerfirma bietet eine Maschine an, die jeden Sitz in Sekunden bucht, statt Angestellten mit Karteikästen."] },
  { id: "miles", from: 1981, to: 1994, title: ["Frequent-flyer miles", "Vielfliegermeilen"], text: ["Your marketing people want to give regular guests miles they can turn into free flights.", "Deine Marketingleute wollen Stammgästen Meilen schenken, die sie gegen Freiflüge tauschen können."] },
  { id: "site", from: 1996, to: 2009, title: ["Your own website", "Die eigene Website"], text: ["Selling tickets on your own website would save the travel agents' cut. Building it is not cheap.", "Tickets auf der eigenen Website zu verkaufen spart die Provision der Reisebüros. Sie zu bauen ist nicht billig."] },
  { id: "app", from: 2011, to: 2024, title: ["The airline app", "Die Airline-App"], text: ["Boarding pass, rebooking and upgrades on the phone: guests expect it now.", "Bordkarte, Umbuchen und Upgrades auf dem Handy: Die Gäste erwarten das jetzt."] },
  { id: "ai", from: 2026, to: 2040, title: ["Fares set by AI", "Preise von der KI"], text: ["A system that changes every fare every minute, by who is asking. It fills planes, but some guests will hate it.", "Ein System, das jeden Preis jede Minute anpasst, je nachdem, wer fragt. Es füllt Flugzeuge, aber manche Gäste werden es hassen."] },
];

const CARDS: Record<string, CardDef> = {
  rescue: {
    icon: "bad", special: true,
    title: ["The bank calls", "Die Bank ruft an"],
    text: (g) => {
      const u = usd(rescueSum(g));
      return [`Your account has been far in the red for three months. The bank offers one last rescue loan of ${u[0]}, at a hard rate. There will be no second one: if you run dry again, the airline is closed.`, `Dein Konto ist seit drei Monaten tief im Minus. Die Bank bietet einen letzten Rettungskredit von ${u[1]} an, zu einem harten Zins. Einen zweiten gibt es nicht: Geht dir das Geld nochmals aus, wird die Airline geschlossen.`];
    },
    make: () => ({}),
    opts: (g) => [
      { en: "Take the rescue loan", de: "Rettungskredit annehmen", note: gain(rescueSum(g)), run: (g2, me) => {
        const v = rescueSum(g2);
        me.rescued = true;
        me.cash += v;
        me.debt += v;
        me.redWeeks = 0;
        g2.flags.rescued = g2.week;
        return ["The money is in your account. Use it to stop the losses: close routes that lose money, sell planes that stand around.", "Das Geld ist auf dem Konto. Stoppe damit die Verluste: Schliesse Strecken, die Geld verlieren, verkaufe Flugzeuge, die herumstehen."];
      } },
    ],
  },
  aid: {
    icon: "world", special: true,
    title: ["Help in the pandemic", "Hilfe in der Pandemie"],
    text: () => ["The government offers airlines help to survive the empty months. What do you take?", "Der Staat bietet Airlines Hilfe an, um die leeren Monate zu überleben. Was nimmst du?"],
    make: () => ({}),
    opts: (g) => {
      const me = player(g);
      const loan = Math.round(Math.max(creditLimit(g, me) * 0.5, sum(g, me, 12)));
      const grant = Math.round(loan * 0.3);
      return [
        { en: "A big state loan", de: "Ein grosser Staatskredit", note: [`${usd(loan)[0]} now, as debt`, `${usd(loan)[1]} sofort, als Schulden`], run: (_g, m) => { m.cash += loan; m.debt += loan; return ["The loan is paid out. It has to be paid back, with interest.", "Der Kredit ist ausbezahlt. Er muss zurückgezahlt werden, mit Zins."]; } },
        { en: "A smaller grant, with conditions", de: "Ein kleinerer Zuschuss mit Auflagen", note: [`${usd(grant)[0]} as a gift; pay stays as it is`, `${usd(grant)[1]} geschenkt; die Löhne bleiben`], run: (_g, m) => { m.cash += grant; rep(m, 3); return ["The grant arrives, and your staff is grateful that nobody is let go.", "Der Zuschuss kommt an, und dein Personal ist dankbar, dass niemand gehen muss."]; } },
        { en: "No help: we manage alone", de: "Keine Hilfe: Wir schaffen es allein", note: ["Nothing now; your name gains", "Jetzt nichts; dein Ruf gewinnt"], run: (_g, m) => { rep(m, 6); return ["The papers praise the airline that asked for nothing.", "Die Zeitungen loben die Airline, die um nichts gebeten hat."]; } },
      ];
    },
  },
  strike: {
    icon: "bad",
    title: ["The pilots want more", "Die Piloten wollen mehr"],
    text: () => ["Your pilots' union demands 8% more pay and threatens to strike. A strike would ground most flights from your home airport for two weeks.", "Die Gewerkschaft deiner Piloten verlangt 8% mehr Lohn und droht mit Streik. Ein Streik würde zwei Wochen lang die meisten Flüge ab deinem Heimatflughafen stoppen."],
    make: (_g, me) => (me.planes.length >= 3 ? {} : null),
    opts: () => [
      { en: "Pay the 8%", de: "Die 8% zahlen", note: ["Crew costs rise for good; no strike", "Personalkosten steigen dauerhaft; kein Streik"], run: (_g, me) => { me.wage = Math.min(1.6, me.wage + 0.08); rep(me, 2); return ["The pilots are happy, and the guests notice the good mood on board.", "Die Piloten sind zufrieden, und die Gäste spüren die gute Stimmung an Bord."]; } },
      { en: "Offer 4% and talk", de: "4% anbieten und verhandeln", note: ["Crew costs rise a little; one chance in four of a strike", "Personalkosten steigen leicht; Streik mit einer Chance von eins zu vier"], run: (g, me, _d, r) => { me.wage = Math.min(1.6, me.wage + 0.04); g.plan.push([g.week + 2, r.chance(0.25) ? "strike" : "peace", {}]); return ["Talks go on. In two weeks you will know whether they accept.", "Die Gespräche laufen. In zwei Wochen weisst du, ob sie annehmen."]; } },
      { en: "Not a cent", de: "Keinen Cent", note: ["Two chances in three of a strike", "Streik mit einer Chance von zwei zu drei"], run: (g, _me, _d, r) => { g.plan.push([g.week + 2, r.chance(0.66) ? "strike" : "peace", {}]); return ["You stay hard. The union will answer within two weeks.", "Du bleibst hart. Die Gewerkschaft antwortet innerhalb von zwei Wochen."]; } },
    ],
  },
  storm: {
    icon: "world",
    title: ["A hard winter", "Ein harter Winter"],
    text: (g) => { const c = cityName(player(g).hub); return [`Forecasters expect weeks of snow and storms around ${c[0]}. Extra crews and de-icing would keep you flying.`, `Die Meteorologen erwarten wochenlang Schnee und Sturm rund um ${c[1]}. Mit Zusatzpersonal und Enteisung bleibst du in der Luft.`]; },
    make: (g, me) => (me.routes.length >= 2 ? { c: sum(g, me, 0.5) } : null),
    opts: (_g, d) => [
      { en: "Pay for extra crews", de: "Zusatzpersonal bezahlen", note: cost(d.c), run: (g, me) => { pay(g, me, d.c, "other"); rep(me, 2); return ["You fly while others cancel. Guests remember that.", "Du fliegst, während andere absagen. Das merken sich die Gäste."]; } },
      { en: "Wait it out", de: "Aussitzen", note: ["Half the flights from home are cancelled for three weeks", "Drei Wochen fällt die Hälfte der Flüge ab dem Heimatflughafen aus"], run: (g, me) => { g.mods.push({ k: "cancel", scope: "c:" + me.hub, mult: 0.5, until: g.week + 3, tag: "storm" }); rep(me, -2); return ["Snow piles up on the wings. Half your flights stay on the ground.", "Der Schnee türmt sich auf den Flügeln. Die Hälfte deiner Flüge bleibt am Boden."]; } },
    ],
  },
  subsidy: {
    icon: "good",
    title: ["A city wants a connection", "Eine Stadt will angebunden werden"],
    text: (g, d) => { const c = cityName(d.city); const u = usd(d.sub); return [`The council of ${c[0]} would pay you ${u[0]} a week for two years if you fly there from your home airport. The landing rights are free.`, `Der Stadtrat von ${c[1]} zahlt dir zwei Jahre lang ${u[1]} pro Woche, wenn du vom Heimatflughafen dorthin fliegst. Die Landerechte sind gratis.`]; },
    make: (g, me, r) => {
      const year = yearOf(g.week);
      const maxRange = Math.max(...me.planes.map((p) => PLANE[p.t].range), 0);
      const list = CITIES.filter((c) => c.i !== me.hub && !findRoute(me, me.hub, c.i) && airportClass(c, year) <= 3 && dist(me.hub, c.i) < Math.min(maxRange, 3500) && dist(me.hub, c.i) > 250);
      if (!list.length) return null;
      const c = r.pick(list);
      return { city: c.i, sub: Math.round((1500 + dist(me.hub, c.i) * 1.2) * priceLevel(year) / 100) * 100 };
    },
    opts: (_g, d) => [
      { en: "Accept and open the route", de: "Annehmen und Strecke eröffnen", note: ["The route opens; put a plane on it", "Die Strecke wird eröffnet; setze ein Flugzeug ein"], run: (g, me) => {
        const res = openRoute(g, me, me.hub, d.city, true);
        if (res.ok && res.route) { res.route.sub = d.sub; res.route.subEnd = g.week + 104; }
        return ["The route is open and the payment runs for two years, as long as you fly it at least once a week.", "Die Strecke ist offen, und die Zahlung läuft zwei Jahre, solange du mindestens einmal pro Woche fliegst."];
      } },
      { en: "No, thank you", de: "Nein, danke", run: () => ["The council will ask another airline.", "Der Stadtrat fragt eine andere Airline."] },
    ],
  },
  fault: {
    icon: "plane",
    title: ["A crack in the tail", "Ein Riss im Leitwerk"],
    text: (_g, d) => { const t = PLANE[d.t]; return [`Mechanics found a crack on one of your ${t.name} planes. The maker says it is probably harmless. You have ${d.n} of them.`, `Mechaniker haben an einer deiner ${t.name} einen Riss gefunden. Der Hersteller hält ihn für wahrscheinlich harmlos. Du hast ${d.n} davon.`]; },
    make: (g, me, r) => {
      const fly = me.planes.filter((p) => p.ready <= g.week);
      if (fly.length < 2) return null;
      const t = r.pick(fly).t;
      const n = fly.filter((p) => p.t === t).length;
      return { t, n, c: Math.round(listPrice(PLANE[t], yearOf(g.week)) * 0.006 * n) };
    },
    opts: (_g, d) => [
      { en: "Ground them and check all", de: "Alle stilllegen und prüfen", note: [`${cost(d.c)[0]}; they stand for one week`, `${cost(d.c)[1]}; sie stehen eine Woche`], run: (g, me) => {
        pay(g, me, d.c, "maint");
        for (const p of me.planes) if (p.t === d.t && p.ready <= g.week) { p.down = Math.max(p.down, g.week + 1); p.cond = Math.min(1, p.cond + 0.05); }
        rep(me, 1);
        return ["All checked: two more cracks were found and fixed. Good that you looked.", "Alle geprüft: Zwei weitere Risse wurden gefunden und repariert. Gut, dass du nachgesehen hast."];
      } },
      { en: "Keep flying", de: "Weiterfliegen", note: ["One chance in five of an incident that costs your good name", "Mit einer Chance von eins zu fünf ein Zwischenfall, der deinen Ruf kostet"], run: (g, me, _d, r) => {
        if (r.chance(0.2)) { rep(me, -12); pay(g, me, d.c * 3, "maint"); g.fx.push({ t: "warn" }); return ["An emergency landing makes the front pages. Nobody is hurt, but your name suffers and the repairs are dear.", "Eine Notlandung kommt auf die Titelseiten. Niemand ist verletzt, aber dein Ruf leidet, und die Reparatur ist teuer."]; }
        return ["Nothing happens. This time.", "Nichts passiert. Dieses Mal."];
      } },
    ],
  },
  film: {
    icon: "good",
    title: ["Lights, camera…", "Kamera läuft …"],
    text: () => ["A film studio wants to shoot a comedy aboard one of your planes. The plane would be busy for two weeks.", "Ein Filmstudio will an Bord eines deiner Flugzeuge eine Komödie drehen. Das Flugzeug wäre zwei Wochen besetzt."],
    make: (g, me) => (me.planes.length >= 2 ? { c: sum(g, me, 0.35) } : null),
    opts: (_g, d) => [
      { en: "Welcome aboard", de: "Willkommen an Bord", note: [`${gain(d.c)[0]}; one plane stands for two weeks`, `${gain(d.c)[1]}; ein Flugzeug steht zwei Wochen`], run: (g, me, _d, r) => {
        me.cash += d.c;
        const fly = me.planes.filter((p) => p.ready <= g.week && p.down <= g.week);
        if (fly.length) r.pick(fly).down = g.week + 2;
        rep(me, 4);
        return ["The film is a hit, and your logo is in every scene.", "Der Film wird ein Hit, und dein Logo ist in jeder Szene."];
      } },
      { en: "We are an airline, not a studio", de: "Wir sind eine Airline, kein Studio", run: () => ["The studio calls your rival instead.", "Das Studio ruft stattdessen deine Konkurrenz an."] },
    ],
  },
  prepay: {
    icon: "money",
    title: ["Fuel on sale", "Treibstoff im Angebot"],
    text: (_g, d) => { const u = usd(d.c); return [`A refinery needs cash: pay ${u[0]} now and your fuel costs a fifth less for half a year.`, `Eine Raffinerie braucht Geld: Zahle jetzt ${u[1]}, und dein Treibstoff kostet ein halbes Jahr lang einen Fünftel weniger.`]; },
    make: (g, me) => {
      let fuel = 0;
      for (const m of me.months.slice(-3)) fuel += m.costs.fuel;
      if (fuel <= 0 || me.fuelDeal) return null;
      return { c: Math.round((fuel / 3) * 6 * 0.11) };
    },
    opts: (_g, d) => [
      { en: "Pay now, save later", de: "Jetzt zahlen, später sparen", note: cost(d.c), run: (g, me) => { pay(g, me, d.c, "fuel"); me.fuelDeal = { price: g.fuel * 0.8, until: g.week + 26, share: 1 }; return ["Deal. For 26 weeks your fuel price is fixed a fifth below today's.", "Abgemacht. 26 Wochen lang ist dein Treibstoffpreis einen Fünftel unter dem heutigen fixiert."]; } },
      { en: "No deal", de: "Kein Geschäft", run: () => ["You keep buying at the daily price.", "Du kaufst weiter zum Tagespreis."] },
    ],
  },
  campaign: {
    icon: "good",
    title: ["A big campaign", "Eine grosse Kampagne"],
    text: () => ["An advertising agency shows you posters, a jingle and a slogan people will hum for years.", "Eine Werbeagentur zeigt dir Plakate, einen Jingle und einen Slogan, den die Leute jahrelang summen werden."],
    make: (g, me) => (me.routes.length >= 2 ? { c: sum(g, me, 1.2) } : null),
    opts: (_g, d) => [
      { en: "Run the whole campaign", de: "Die ganze Kampagne fahren", note: [`${cost(d.c)[0]}; more guests at home for half a year`, `${cost(d.c)[1]}; ein halbes Jahr mehr Gäste am Heimatflughafen`], run: (g, me) => { pay(g, me, d.c, "other"); rep(me, 7); g.mods.push({ k: "demand", scope: "c:" + me.hub, mult: 1.1, until: g.week + 26, tag: "ad" }); return ["Your slogan is everywhere. Bookings jump.", "Dein Slogan ist überall. Die Buchungen springen an."]; } },
      { en: "Just the posters", de: "Nur die Plakate", note: cost(d.c * 0.3), run: (g, me) => { pay(g, me, d.c * 0.3, "other"); rep(me, 3); return ["Nice posters. A few more people know your name.", "Schöne Plakate. Ein paar Leute mehr kennen deinen Namen."]; } },
      { en: "Not now", de: "Jetzt nicht", run: () => ["The agency takes its ideas elsewhere.", "Die Agentur trägt ihre Ideen woanders hin."] },
    ],
  },
  charter: {
    icon: "money",
    title: ["A special flight", "Ein Sonderflug"],
    text: (_g, d) => [["A football club wants to charter a plane for its away games.", "A head of state needs a plane for a tour of five countries.", "A rock band wants its own plane, painted black, for a world tour."][d.v], ["Ein Fussballklub will für seine Auswärtsspiele ein Flugzeug chartern.", "Ein Staatsoberhaupt braucht ein Flugzeug für eine Reise durch fünf Länder.", "Eine Rockband will für ihre Welttournee ein eigenes Flugzeug, schwarz lackiert."][d.v]],
    make: (g, me, r) => (me.planes.length >= 2 ? { v: r.int(0, 2), c: sum(g, me, 0.6) } : null),
    opts: (_g, d) => [
      { en: "Lend them a plane", de: "Ein Flugzeug ausleihen", note: [`${gain(d.c)[0]}; one plane is away for three weeks`, `${gain(d.c)[1]}; ein Flugzeug fehlt drei Wochen`], run: (g, me, _d, r) => {
        me.cash += d.c;
        const fly = me.planes.filter((p) => p.ready <= g.week && p.down <= g.week);
        if (fly.length) r.pick(fly).down = g.week + 3;
        rep(me, 2);
        return ["Good money, and a few famous faces in your photo album.", "Gutes Geld und ein paar berühmte Gesichter im Fotoalbum."];
      } },
      { en: "We need every plane", de: "Wir brauchen jedes Flugzeug", run: () => ["They find another airline.", "Sie finden eine andere Airline."] },
    ],
  },
  fees: {
    icon: "bad",
    title: ["The airport raises its fees", "Der Flughafen erhöht die Gebühren"],
    text: (g, d) => { const c = cityName(player(g).hub); const u = usd(d.c); return [`${c[0]} airport sends a bill for a new terminal: ${u[0]}, payable by its biggest customer. You.`, `Der Flughafen ${c[1]} schickt eine Rechnung für ein neues Terminal: ${u[1]}, zahlbar durch den grössten Kunden. Dich.`]; },
    make: (g, me) => (me.routes.length >= 4 ? { c: sum(g, me, 0.8) } : null),
    opts: (_g, d) => [
      { en: "Pay", de: "Zahlen", note: cost(d.c), run: (g, me) => { pay(g, me, d.c, "fees"); return ["Paid. The new terminal will bear a small plaque with your name.", "Bezahlt. Das neue Terminal bekommt eine kleine Tafel mit deinem Namen."]; } },
      { en: "Send the lawyers", de: "Die Anwälte schicken", note: [`${cost(d.c * 0.2)[0]}; they win two times out of three`, `${cost(d.c * 0.2)[1]}; sie gewinnen in zwei von drei Fällen`], run: (g, me, _d, r) => {
        pay(g, me, d.c * 0.2, "other");
        if (r.chance(0.66)) return ["Your lawyers win: the airport withdraws the bill.", "Deine Anwälte gewinnen: Der Flughafen zieht die Rechnung zurück."];
        pay(g, me, d.c, "fees");
        return ["The court sides with the airport. You pay the bill and the lawyers.", "Das Gericht gibt dem Flughafen recht. Du zahlst die Rechnung und die Anwälte."];
      } },
    ],
  },
  meal: {
    icon: "bad",
    title: ["The chicken was off", "Das Hähnchen war verdorben"],
    text: () => ["Forty guests fell ill after a meal on one of your flights. A newspaper has the story.", "Vierzig Gäste wurden nach dem Essen auf einem deiner Flüge krank. Eine Zeitung hat die Geschichte."],
    make: (g, me) => (me.totPax + me.cur.pax > 20000 ? { c: sum(g, me, 0.25) } : null),
    opts: (_g, d) => [
      { en: "Say sorry and pay everyone back", de: "Entschuldigen und allen das Geld zurückgeben", note: cost(d.c), run: (g, me) => { pay(g, me, d.c, "service"); rep(me, 1); return ["The paper prints your apology. People like an airline that owns up.", "Die Zeitung druckt deine Entschuldigung. Die Leute mögen eine Airline, die dazu steht."]; } },
      { en: "Blame the caterer", de: "Dem Caterer die Schuld geben", note: ["Free, but your name may suffer", "Gratis, aber dein Ruf kann leiden"], run: (_g, me, _d, r) => { if (r.chance(0.6)) { rep(me, -7); return ["Nobody believes you. The story runs for a week.", "Niemand glaubt dir. Die Geschichte läuft eine Woche lang."]; } return ["The caterer takes the blame, and the story dies.", "Der Caterer nimmt die Schuld auf sich, und die Geschichte verschwindet."]; } },
    ],
  },
  damage: {
    icon: "plane",
    title: ["A truck hit a wing", "Ein Lastwagen hat einen Flügel gerammt"],
    text: (_g, d) => { const t = PLANE[d.t]; return [`A catering truck drove into your ${t.name} (no. ${d.id}).`, `Ein Catering-Lastwagen ist in deine ${t.name} (Nr. ${d.id}) gefahren.`]; },
    make: (g, me, r) => {
      const fly = me.planes.filter((p) => p.ready <= g.week && p.down <= g.week && p.jobs.length);
      if (!fly.length) return null;
      const p = r.pick(fly);
      return { id: p.id, t: p.t, c: Math.round(listPrice(PLANE[p.t], yearOf(g.week)) * 0.012) };
    },
    opts: (_g, d) => [
      { en: "Fly in parts overnight", de: "Ersatzteile über Nacht einfliegen", note: [`${cost(d.c)[0]}; back in a week`, `${cost(d.c)[1]}; in einer Woche zurück`], run: (g, me) => { pay(g, me, d.c, "maint"); const p = me.planes.find((x) => x.id === d.id); if (p) p.down = g.week + 1; return ["The plane is back after a week.", "Das Flugzeug ist nach einer Woche zurück."]; } },
      { en: "Repair it the slow way", de: "Langsam reparieren", note: [`${cost(d.c * 0.35)[0]}; five weeks in the workshop`, `${cost(d.c * 0.35)[1]}; fünf Wochen in der Werft`], run: (g, me) => { pay(g, me, d.c * 0.35, "maint"); const p = me.planes.find((x) => x.id === d.id); if (p) p.down = g.week + 5; return ["The plane waits five weeks for its new wingtip.", "Das Flugzeug wartet fünf Wochen auf seine neue Flügelspitze."]; } },
    ],
  },
  bargain: {
    icon: "plane",
    title: ["A plane going cheap", "Ein Flugzeug zum Sonderpreis"],
    text: (g, d) => {
      const t = PLANE[d.t]; const u = usd(d.price);
      const out: Pair = [`An airline in trouble must sell its ${t.name}, ${Math.round((g.week - d.born) / 52)} years old, today. Price: ${u[0]}, well under its worth.`, `Eine Airline in Not muss heute eine ${t.name} verkaufen, ${Math.round((g.week - d.born) / 52)} Jahre alt. Preis: ${u[1]}, klar unter Wert.`];
      if (d.a === undefined) return out;
      // New careers: the planners say what it would bring.
      const n = usd(d.net), a = CITIES[d.a], b = CITIES[d.b];
      return [`${out[0]} Your planners: on ${a.name} – ${b.name} it would bring about ${n[0]} a week after its crews and its share of the office.`, `${out[1]} Deine Planer: Auf ${a.de} – ${b.de} brächte sie nach Crews und Büroanteil etwa ${n[1]} pro Woche.`];
    },
    make: (g, me, r) => {
      if (!g.used.length) return null;
      if ((g.gen ?? 0) < 2) {
        const o = r.pick(g.used);
        return { t: o.t, born: o.born, cond: o.cond, price: Math.round(o.price * 0.62) };
      }
      // New careers: only a plane that would earn its keep from the bases with room to spare (a busy season flatters), and only for money the airline has.
      const good = g.used.map((o) => ({ o, i: usedIdea(g, me, o) })).filter((x) => x.i && x.i.owned > x.i.profit * 0.3 && x.o.price * 0.62 <= me.cash * 0.8);
      if (!good.length) return null;
      const { o, i } = r.pick(good);
      return { t: o.t, born: o.born, cond: o.cond, price: Math.round(o.price * 0.62), a: i!.a, b: i!.b, net: Math.round(i!.owned) };
    },
    opts: (_g, d) => [
      { en: "Buy it", de: "Kaufen", note: cost(d.price), run: (g, me) => {
        if (me.cash + Math.max(0, creditLimit(g, me) - me.debt) < d.price) return ["You cannot raise the money in time. The plane goes to someone else.", "Du bringst das Geld nicht rechtzeitig zusammen. Das Flugzeug geht an jemand anderen."];
        pay(g, me, d.price);
        const t = PLANE[d.t];
        const p = makePlane(me, t, d.born, g.week, true, defaultLayout(t, yearOf(g.week)));
        p.cond = d.cond;
        // New careers: like a used plane from the market, it had its last big check three years ago.
        if (d.a !== undefined) { p.cabin = g.week - 52 * 4; p.lastCheck = g.week - 52 * 3; }
        me.planes.push(p);
        return [`The ${t.name} is yours and ready to fly. Give it a route.`, `Die ${t.name} gehört dir und ist startklar. Gib ihr eine Strecke.`];
      } },
      { en: "Pass", de: "Verzichten", run: () => ["A rival snaps it up.", "Ein Rivale schnappt es sich."] },
    ],
  },
  audit: {
    icon: "money",
    title: ["The tax office has questions", "Das Steueramt hat Fragen"],
    text: () => ["An inspector wants to see three years of books. Your accountant is nervous.", "Ein Inspektor will die Bücher von drei Jahren sehen. Dein Buchhalter ist nervös."],
    make: (g, me) => (me.years.length >= 2 ? { c: sum(g, me, 0.5) } : null),
    opts: (_g, d) => [
      { en: "Hire the best advisers", de: "Die besten Berater holen", note: cost(d.c * 0.3), run: (g, me) => { pay(g, me, d.c * 0.3, "other"); return ["The inspector finds nothing.", "Der Inspektor findet nichts."]; } },
      { en: "Let him look", de: "Ihn schauen lassen", note: ["Free; an even chance of a fine", "Gratis; Strafe mit einer Chance von eins zu zwei"], run: (g, me, _d, r) => { if (r.chance(0.5)) { pay(g, me, d.c, "other"); const u = usd(d.c); return [`He finds mistakes. Fine: ${u[0]}.`, `Er findet Fehler. Strafe: ${u[1]}.`]; } return ["All in order. He even compliments the filing.", "Alles in Ordnung. Er lobt sogar die Ablage."]; } },
    ],
  },
  poach: {
    icon: "rival",
    title: ["A rival wants your crews", "Ein Rivale will deine Crews"],
    text: (_g, d) => [`${d.name} offers your best pilots more money.`, `${d.name} bietet deinen besten Piloten mehr Geld.`],
    make: (g, me, r) => {
      const riv = g.airlines.filter((a) => a.alive && a.id !== 0);
      if (!riv.length || me.planes.length < 4) return null;
      return { name: r.pick(riv).name };
    },
    opts: () => [
      { en: "Match the offer", de: "Das Angebot überbieten", note: ["Crew costs rise 5% for good", "Personalkosten steigen dauerhaft um 5%"], run: (_g, me) => { me.wage = Math.min(1.6, me.wage + 0.05); rep(me, 1); return ["They stay.", "Sie bleiben."]; } },
      { en: "Let them go", de: "Sie ziehen lassen", note: ["A tenth of your flights are cancelled for six weeks", "Sechs Wochen fällt ein Zehntel deiner Flüge aus"], run: (g, me) => { g.mods.push({ k: "cancel", scope: "c:" + me.hub, mult: 0.88, until: g.week + 6, tag: "poach" }); rep(me, -2); return ["A dozen pilots change uniforms. You train new ones.", "Ein Dutzend Piloten wechselt die Uniform. Du bildest neue aus."]; } },
    ],
  },
  tech: {
    icon: "world",
    title: ["Something new", "Etwas Neues"],
    text: (_g, d) => TECH.find((t) => t.id === d.id)!.text,
    make: (g, me) => {
      const year = yearOf(g.week);
      const t = TECH.find((x) => x.from <= year && x.to >= year && !g.flags["tech:" + x.id]);
      if (!t || me.routes.length < 3) return null;
      g.flags["tech:" + t.id] = g.week;
      return { id: t.id, c: sum(g, me, 2) };
    },
    opts: (_g, d) => [
      { en: "Be among the first", de: "Bei den Ersten sein", note: [`${cost(d.c)[0]}; your name gains for good`, `${cost(d.c)[1]}; dein Ruf gewinnt dauerhaft`], run: (g, me) => { pay(g, me, d.c, "other"); rep(me, 9); g.flags["has:" + d.id] = 1; return ["It works, and travellers talk about it.", "Es funktioniert, und die Reisenden reden darüber."]; } },
      { en: "Wait until it is cheaper", de: "Warten, bis es billiger ist", note: ["Free; you look a little old-fashioned", "Gratis; du wirkst etwas altmodisch"], run: (_g, me) => { rep(me, -3); return ["Your rivals have it first.", "Deine Rivalen haben es zuerst."]; } },
    ],
  },
  vip: {
    icon: "good",
    title: ["A travel writer is aboard", "Ein Reisejournalist ist an Bord"],
    text: () => ["A famous travel writer has booked a seat with you next week. Her column is read by millions.", "Eine berühmte Reisejournalistin hat für nächste Woche bei dir gebucht. Ihre Kolumne lesen Millionen."],
    make: (g, me) => (me.routes.length >= 1 ? { c: sum(g, me, 0.12) } : null),
    opts: (_g, d) => [
      { en: "Champagne and the best crew", de: "Champagner und die beste Crew", note: cost(d.c), run: (g, me) => { pay(g, me, d.c, "service"); rep(me, 5); return ["Five stars: “An airline that still knows what service means.”", "Fünf Sterne: „Eine Airline, die noch weiss, was Service heisst.“"]; } },
      { en: "A flight like any other", de: "Ein Flug wie jeder andere", run: (_g, me, _d, r) => { const good = r.chance(Math.min(0.9, me.rep / 100)); rep(me, good ? 3 : -4); return good ? ["She liked it anyway: “Honest and on time.”", "Es hat ihr trotzdem gefallen: „Ehrlich und pünktlich.“"] : ["“Cold coffee and a seat that would not recline.” Ouch.", "„Kalter Kaffee und ein Sitz, der sich nicht verstellen liess.“ Autsch."]; } },
    ],
  },
};

function rescueSum(g: Game): number {
  const me = player(g);
  const v = Math.max(-me.cash * 1.4, creditLimit(g, me) * 0.4, 300_000 * priceLevel(yearOf(g.week)));
  const mag = Math.pow(10, Math.floor(Math.log10(v)) - 1);
  return Math.ceil(v / mag) * mag;
}

/** Deals a card of one kind now, if it can come up at all (for checks of a card's rules). */
export function dealCard(g: Game, kind: string): Card | null {
  const def = CARDS[kind];
  if (!def) return null;
  const r = new Rng(g.rs);
  const d = def.make(g, player(g), r);
  g.rs = r.s;
  if (!d) return null;
  const c: Card = { t: kind, w: g.week, d };
  g.cards.push(c);
  return c;
}

export interface CardView {
  icon: string;
  title: Pair;
  text: Pair;
  opts: { label: Pair; note?: Pair }[];
}
export function cardView(g: Game, c: Card): CardView {
  const def = CARDS[c.t];
  if (!def) return { icon: "world", title: ["?", "?"], text: ["", ""], opts: [{ label: ["OK", "OK"] }] };
  return { icon: def.icon, title: c.t === "tech" ? TECH.find((t) => t.id === c.d.id)?.title ?? def.title : def.title, text: def.text(g, c.d), opts: def.opts(g, c.d).map((o) => ({ label: [o.en, o.de], note: o.note })) };
}

/** Answer a card. Returns what happened, for the interface to show. */
export function resolveCard(g: Game, index: number, option: number): Pair {
  const c = g.cards[index];
  if (!c) return ["", ""];
  const def = CARDS[c.t];
  g.cards.splice(index, 1);
  if (!def) return ["", ""];
  const opts = def.opts(g, c.d);
  const o = opts[Math.max(0, Math.min(opts.length - 1, option))];
  const r = new Rng(g.rs);
  const out = o.run(g, player(g), c.d, r);
  g.rs = r.s;
  g.flags.lastCard = g.week;
  g.flags.cardsDone = (g.flags.cardsDone || 0) + 1;
  addNews(g, def.icon, `${def.title[0]}: ${out[0]}`, `${def.title[1]}: ${out[1]}`);
  return out;
}

export { planeValue };
