// Writes toki.json from the game's own lists, so the badges on Toki never drift from the game.
// `npx tsx tools/make-toki.ts`
import { writeFileSync } from "node:fs";
import { ACHIEVEMENTS } from "../src/sim/goals";

const toki = {
  title: "Contrail",
  slug: "contrail",
  description:
    "Build an airline from one propeller plane in 1955 into a world network by 2040. Draw routes between 150 real cities on a world map, buy, lease and refit planes, set fares for economy, business and first, and watch your planes fly them live. Borrow, sign fuel contracts, go public. Answer oil shocks, strikes, storms and booms. Up to five rival airlines open routes against you and undercut your prices. The whole look changes with the era: a travel poster in the fifties, neon in the eighties, glass in the future. Three modes: Career (1955 to 2040, your part of the company's value is your score), Sandbox (any start year, plenty of money) and the Daily challenge (the same start for everyone, ten years, best value wins). A guide and your planners help you start. Time runs live with pause and three speeds. Made for phones as much as for big screens. English and German.",
  description_de:
    "Baue aus einem Propellerflugzeug im Jahr 1955 bis 2040 ein weltweites Netz. Zeichne Strecken zwischen 150 echten Städten auf der Weltkarte, kaufe, lease und rüste Flugzeuge um, lege Preise für Economy, Business und First fest und sieh deinen Flugzeugen live beim Fliegen zu. Nimm Kredite auf, schliesse Treibstoffverträge, geh an die Börse. Reagiere auf Ölschocks, Streiks, Stürme und Boomjahre. Bis zu fünf Konkurrenten eröffnen Strecken gegen dich und unterbieten deine Preise. Das ganze Aussehen wechselt mit der Epoche: Reiseplakat in den Fünfzigern, Neon in den Achtzigern, Glas in der Zukunft. Drei Modi: Karriere (1955 bis 2040, dein Anteil am Firmenwert ist deine Punktzahl), Sandkasten (beliebiges Startjahr, viel Geld) und die tägliche Aufgabe (gleicher Start für alle, zehn Jahre, bester Wert siegt). Eine Anleitung und deine Planer helfen beim Start. Die Zeit läuft live, mit Pause und drei Tempi. Für Handys genauso gemacht wie für grosse Bildschirme. Deutsch und Englisch.",
  controls:
    "Tap a city, then “New route” and a second city. Drag the map, pinch or scroll to zoom. The bar at the bottom opens routes, fleet, money, rivals and more. Top right: pause and speed. Keyboard: Space pauses, 1 to 3 set the speed, Esc closes a panel.",
  controls_de:
    "Tippe auf eine Stadt, dann auf „Neue Strecke“ und eine zweite Stadt. Karte ziehen, mit zwei Fingern oder dem Mausrad zoomen. Die Leiste unten öffnet Strecken, Flotte, Geld, Konkurrenz und mehr. Oben rechts: Pause und Tempo. Tastatur: Leertaste pausiert, 1 bis 3 wählen das Tempo, Esc schliesst ein Fenster.",
  category: "strategy",
  engine: "TypeScript",
  version: "2.0",
  update_title: "Smoother first years",
  notes: [
    "Start flying with one tap: a guide takes you through your first route and your first new plane",
    "Your planners now say what each plane would really earn for you, mark the best pick in the shop, and warn you before you get one that would lose money",
    "New Plan panel (tap the goal at the top, or under More): advice on what pays, what loses money and why, and last week's result taken apart",
    "The next milestone is always shown at the top. Three new early milestones pay a bonus: a month in profit, a second plane, a year in profit",
    "Every plane in your fleet shows what it brought last week after its crews, its lease and its share of the office",
    "One button sets good fares on every route, and a clear warning comes when your money is running out",
    "In a new career, a plane offered cheap comes only when it would earn money, and the offer says how much",
    "Two new achievements, and a new list for your score after the first ten years (1965)",
  ],
  score_order: "high",
  score_format: "points",
  folder: "dist",
  cover_image: "toki/cover.png",
  screenshots: ["toki/shot1.png", "toki/shot2.png", "toki/shot3.png", "toki/shot4.png"],
  achievements: ACHIEVEMENTS.map((a) => ({ id: a.id, name: a.en, name_de: a.de, description: a.den, description_de: a.dde, icon: a.icon })),
  boards: [
    { id: "", name: "Career", name_de: "Karriere" },
    { id: "daily", name: "Daily challenge", name_de: "Tägliche Aufgabe", score_order: "high", score_format: "points", day_list: true },
    { id: "hard", name: "Career on hard", name_de: "Karriere auf schwer", score_order: "high", score_format: "points" },
    { id: "passengers", name: "Passengers carried (thousands)", name_de: "Passagiere (in Tausend)", score_order: "high", score_format: "points" },
    { id: "fleet", name: "Biggest fleet", name_de: "Grösste Flotte", score_order: "high", score_format: "points" },
    { id: "decade", name: "The first ten years (score in 1965)", name_de: "Die ersten zehn Jahre (Punkte 1965)", score_order: "high", score_format: "points" },
  ],
};

const len = (s: string) => [...s].length;
const problems: string[] = [];
if (len(toki.description) > 1000) problems.push(`description ${len(toki.description)}`);
if (len(toki.description_de) > 1000) problems.push(`description_de ${len(toki.description_de)}`);
if (len(toki.controls) > 500) problems.push(`controls ${len(toki.controls)}`);
if (len(toki.controls_de) > 500) problems.push(`controls_de ${len(toki.controls_de)}`);
if (toki.achievements.length > 30) problems.push("too many achievements");
for (const a of toki.achievements) {
  if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(a.id)) problems.push(`id ${a.id}`);
  if (len(a.name) > 40 || len(a.name_de) > 40) problems.push(`name ${a.id}`);
  if (len(a.description) > 120 || len(a.description_de) > 120) problems.push(`description ${a.id}`);
  if (/ß/.test(a.name_de + a.description_de)) problems.push(`ß ${a.id}`);
}
for (const b of toki.boards) if (len(b.name) > 40 || len(b.name_de) > 40) problems.push(`board ${b.id}`);
if (problems.length) {
  console.error("toki.json has problems:\n" + problems.join("\n"));
  process.exit(1);
}
writeFileSync(new URL("../toki.json", import.meta.url), JSON.stringify(toki, null, 2) + "\n");
console.log(`toki.json written: ${toki.achievements.length} achievements, ${toki.boards.length} lists, description ${len(toki.description)}/${len(toki.description_de)}, controls ${len(toki.controls)}/${len(toki.controls_de)}`);
