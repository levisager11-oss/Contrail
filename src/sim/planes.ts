// The aircraft of the game. Makers and models are invented; the numbers follow what planes of
// each time could do. Prices are in the dollars of the year a type first went on sale.
import { priceLevel } from "./econ";

export type PlaneKind = "piston" | "turboprop" | "jet" | "wide" | "sst" | "regional" | "electric" | "hydrogen";

export interface PlaneType {
  id: string;
  maker: string;
  name: string;
  kind: PlaneKind;
  /** Seats when every seat is economy */
  seats: number;
  range: number;
  speed: number;
  /** Litres of fuel per km */
  burn: number;
  crew: number;
  /** Millions, in the dollars of `from` */
  price: number;
  /** Upkeep per flight hour, in 1955 dollars */
  maint: number;
  from: number;
  to: number;
  /** 1 small … 5 giant: which airports it fits, and what landing costs */
  size: number;
  comfort: number;
  en: string;
  de: string;
  /** How it is drawn: engines, where they sit, wing sweep (0 straight … 1 delta), body length (0.6 … 1.3) */
  shape: { eng: number; pos: "wing" | "tail" | "prop" | "mix"; sweep: number; len: number; fat?: number };
}

const P = (
  id: string, maker: string, name: string, kind: PlaneKind, seats: number, range: number, speed: number, burn: number, crew: number,
  price: number, maint: number, from: number, to: number, size: number, comfort: number, shape: PlaneType["shape"], en: string, de: string,
): PlaneType => ({ id, maker, name, kind, seats, range, speed, burn, crew, price, maint, from, to, size, comfort, shape, en, de });

export const PLANES: PlaneType[] = [
  P("b21", "Brightwell", "B-21 Pioneer", "piston", 28, 1900, 290, 1.0, 2, 0.16, 24, 1940, 1960, 1, 0.45, { eng: 2, pos: "prop", sweep: 0, len: 0.62 },
    "The old workhorse. Slow, loud, cheap, and it lands anywhere.", "Das alte Arbeitstier. Langsam, laut, billig, und es landet überall."),
  P("h6", "Halden", "Cloudliner 6", "piston", 82, 5200, 500, 3.3, 7, 1.3, 170, 1947, 1960, 2, 0.6, { eng: 4, pos: "prop", sweep: 0, len: 0.85 },
    "Four big piston engines carry it across a continent.", "Vier grosse Kolbenmotoren tragen ihn über einen Kontinent."),
  P("b49", "Brightwell", "Starcruiser", "piston", 96, 7600, 520, 4.0, 9, 2.2, 230, 1951, 1961, 2, 0.8, { eng: 4, pos: "prop", sweep: 0.1, len: 0.95 },
    "The queen of the oceans, with beds and a lounge. Its engines keep mechanics busy.", "Die Königin der Ozeane, mit Betten und Salon. Ihre Motoren halten die Mechaniker auf Trab."),
  P("av7", "Albion", "Viceroy", "turboprop", 56, 2400, 520, 2.0, 5, 0.9, 105, 1953, 1967, 1, 0.65, { eng: 4, pos: "prop", sweep: 0, len: 0.72 },
    "Smooth turbine propellers and big oval windows. Passengers love it.", "Ruhige Turbinenpropeller und grosse ovale Fenster. Die Fluggäste lieben ihn."),
  P("s27", "Skarv", "S-27 Fjord", "turboprop", 44, 1900, 460, 1.4, 4, 0.75, 80, 1958, 1986, 1, 0.55, { eng: 2, pos: "prop", sweep: 0, len: 0.66 },
    "A tough high-wing turboprop for short hops and short runways.", "Ein zäher Hochdecker für kurze Strecken und kurze Pisten."),
  P("so18", "Sorenko", "So-18", "turboprop", 100, 5200, 620, 3.7, 8, 1.9, 185, 1959, 1976, 2, 0.5, { eng: 4, pos: "prop", sweep: 0, len: 0.9 },
    "Lots of seats for little money. Thirsty and plain inside.", "Viele Sitze für wenig Geld. Durstig und innen schlicht."),
  P("am4", "Albion", "Meteor 4", "jet", 81, 5000, 800, 6.5, 7, 3.4, 190, 1958, 1964, 2, 0.75, { eng: 4, pos: "wing", sweep: 0.35, len: 0.85 },
    "The first jetliner. Twice as fast as anything with propellers.", "Das erste Düsenverkehrsflugzeug. Doppelt so schnell wie alles mit Propellern."),
  P("h70", "Halden", "H-70 Jetliner", "jet", 150, 7600, 900, 9.0, 10, 5.2, 210, 1958, 1978, 3, 0.75, { eng: 4, pos: "wing", sweep: 0.55, len: 1.0 },
    "The plane that made the world small. Needs a long runway.", "Das Flugzeug, das die Welt klein machte. Braucht eine lange Piste."),
  P("b8", "Brightwell", "B-8 Stratojet", "jet", 162, 8600, 890, 9.4, 10, 5.6, 215, 1959, 1973, 3, 0.75, { eng: 4, pos: "wing", sweep: 0.55, len: 1.05 },
    "Long legs for the ocean routes, and a little more room than its rival.", "Lange Beine für die Ozeanrouten und etwas mehr Platz als die Konkurrenz."),
  P("mis", "Aérolys", "Mistral", "jet", 90, 2600, 800, 4.6, 6, 3.0, 150, 1959, 1973, 2, 0.75, { eng: 2, pos: "tail", sweep: 0.4, len: 0.8 },
    "Engines at the tail, so the cabin is wonderfully quiet. Made for Europe.", "Triebwerke am Heck, darum ist die Kabine herrlich leise. Für Europa gemacht."),
  P("h72", "Halden", "H-72 Trijet", "jet", 155, 4200, 900, 6.3, 8, 4.6, 170, 1964, 1984, 2, 0.72, { eng: 3, pos: "tail", sweep: 0.55, len: 0.98 },
    "Three engines at the tail. The right size for almost every route.", "Drei Triebwerke am Heck. Für fast jede Strecke die richtige Grösse."),
  P("b9", "Brightwell", "B-9 Cityjet", "jet", 100, 2500, 850, 4.2, 5, 3.4, 130, 1965, 1982, 2, 0.68, { eng: 2, pos: "tail", sweep: 0.45, len: 0.8 },
    "A small jet for short routes that props used to fly.", "Ein kleiner Jet für kurze Strecken, die früher Propeller flogen."),
  P("so62", "Sorenko", "So-62", "jet", 172, 9200, 870, 10.6, 10, 5.0, 230, 1967, 1992, 3, 0.6, { eng: 4, pos: "tail", sweep: 0.5, len: 1.05 },
    "Four engines at the tail and a low price. It drinks like four.", "Vier Triebwerke am Heck und ein kleiner Preis. Es säuft für vier."),
  P("h73", "Halden", "H-73 Hopper", "jet", 115, 3100, 800, 3.9, 5, 4.2, 125, 1968, 1988, 2, 0.7, { eng: 2, pos: "wing", sweep: 0.45, len: 0.75 },
    "Short, stubby and very busy. Two pilots are enough.", "Kurz, gedrungen und sehr fleissig. Zwei Piloten genügen."),
  P("h74", "Halden", "H-74 Colossus", "wide", 420, 9800, 900, 15.5, 18, 24, 420, 1970, 1990, 4, 0.9, { eng: 4, pos: "wing", sweep: 0.6, len: 1.25, fat: 1.35 },
    "The giant with the hump. Two aisles and an upstairs lounge.", "Der Riese mit dem Buckel. Zwei Gänge und oben eine Lounge."),
  P("b10", "Brightwell", "B-10 Triumph", "wide", 300, 9000, 890, 11.0, 13, 20, 330, 1971, 1989, 3, 0.85, { eng: 3, pos: "mix", sweep: 0.55, len: 1.1, fat: 1.25 },
    "A wide-body with three engines for airports the giant can't use.", "Ein Grossraumflugzeug mit drei Triebwerken, für Flughäfen, die der Riese nicht nutzen kann."),
  P("so154", "Sorenko", "So-154", "jet", 160, 3600, 880, 6.9, 8, 4.0, 190, 1972, 1996, 2, 0.58, { eng: 3, pos: "tail", sweep: 0.6, len: 0.98 },
    "Fast, sturdy, cheap to buy. The fuel bill comes later.", "Schnell, robust, günstig im Kauf. Die Treibstoffrechnung kommt später."),
  P("a20", "Aérolys", "A-20 Grand Air", "wide", 270, 5600, 850, 7.8, 11, 22, 270, 1974, 1998, 3, 0.85, { eng: 2, pos: "wing", sweep: 0.5, len: 1.05, fat: 1.25 },
    "The first wide-body with only two engines. Half the fuel per seat.", "Das erste Grossraumflugzeug mit nur zwei Triebwerken. Halb so viel Treibstoff pro Sitz."),
  P("sst", "Aérolys", "Sonic Arrow", "sst", 104, 6600, 2150, 11.0, 9, 46, 700, 1976, 1986, 3, 1.0, { eng: 4, pos: "wing", sweep: 1, len: 1.2, fat: 0.8 },
    "Twice the speed of sound, champagne at the edge of space. Glamorous and very thirsty.", "Doppelte Schallgeschwindigkeit, Champagner am Rand des Alls. Glanzvoll und sehr durstig."),
  P("b80", "Brightwell", "B-80 Super", "jet", 155, 4100, 820, 4.0, 6, 22, 140, 1980, 1999, 2, 0.75, { eng: 2, pos: "tail", sweep: 0.45, len: 1.0 },
    "A long, quiet twin with engines at the back.", "Ein langer, leiser Zweistrahler mit Triebwerken am Heck."),
  P("h76", "Halden", "H-76 Twin", "wide", 260, 10500, 860, 6.0, 10, 55, 250, 1982, 2012, 3, 0.85, { eng: 2, pos: "wing", sweep: 0.5, len: 1.05, fat: 1.2 },
    "Two engines across the ocean. Long thin routes finally pay.", "Mit zwei Triebwerken über den Ozean. Lange, dünne Strecken lohnen sich endlich."),
  P("h75", "Halden", "H-75 Pencil", "jet", 200, 7000, 870, 4.6, 8, 36, 190, 1983, 2004, 2, 0.78, { eng: 2, pos: "wing", sweep: 0.5, len: 1.15 },
    "Long and slim with powerful engines. Climbs like a rocket.", "Lang und schlank mit starken Triebwerken. Steigt wie eine Rakete."),
  P("h73c", "Halden", "H-73 Classic", "jet", 148, 4300, 800, 3.5, 6, 26, 120, 1984, 2000, 2, 0.75, { eng: 2, pos: "wing", sweep: 0.45, len: 0.88 },
    "The Hopper grown up, with quiet fat engines.", "Der Hopper, erwachsen geworden, mit leisen dicken Triebwerken."),
  P("s42", "Skarv", "S-42 Tern", "turboprop", 68, 1500, 510, 1.0, 4, 9, 70, 1985, 2012, 1, 0.6, { eng: 2, pos: "prop", sweep: 0, len: 0.7 },
    "A modern turboprop: sips fuel on short hops.", "Ein moderner Turboprop: nippt auf kurzen Strecken nur am Treibstoff."),
  P("a21", "Aérolys", "A-21 Lumière", "jet", 180, 5600, 840, 3.2, 6, 38, 115, 1988, 2016, 2, 0.82, { eng: 2, pos: "wing", sweep: 0.5, len: 0.95 },
    "Flown by computer and side-stick. Wider cabin, lower costs.", "Mit Computer und Sidestick geflogen. Breitere Kabine, tiefere Kosten."),
  P("h74b", "Halden", "H-74 Colossus 400", "wide", 500, 13200, 910, 13.2, 18, 140, 400, 1989, 2009, 4, 0.92, { eng: 4, pos: "wing", sweep: 0.6, len: 1.3, fat: 1.35 },
    "The giant, stretched and refined. Nonstop across the Pacific.", "Der Riese, gestreckt und verfeinert. Nonstop über den Pazifik."),
  P("a34", "Aérolys", "A-34 Quatre", "wide", 320, 14000, 870, 8.3, 12, 120, 300, 1993, 2010, 3, 0.9, { eng: 4, pos: "wing", sweep: 0.5, len: 1.2, fat: 1.2 },
    "Four small engines and enormous range.", "Vier kleine Triebwerke und enorme Reichweite."),
  P("p145", "Pampero", "P-145", "regional", 50, 2800, 830, 1.9, 3, 15, 75, 1994, 2012, 1, 0.65, { eng: 2, pos: "tail", sweep: 0.4, len: 0.7, fat: 0.7 },
    "A jet for fifty. Small towns suddenly have jet service.", "Ein Jet für fünfzig. Kleine Städte haben plötzlich Düsenflüge."),
  P("a33", "Aérolys", "A-33 Horizon", "wide", 335, 11500, 870, 7.0, 12, 110, 260, 1994, 2020, 3, 0.9, { eng: 2, pos: "wing", sweep: 0.5, len: 1.15, fat: 1.2 },
    "A big twin that makes money on almost any long route.", "Ein grosser Zweistrahler, der auf fast jeder langen Strecke Geld verdient."),
  P("h77", "Halden", "H-77 Worldliner", "wide", 400, 13500, 890, 8.4, 14, 150, 290, 1995, 2022, 4, 0.92, { eng: 2, pos: "wing", sweep: 0.55, len: 1.25, fat: 1.3 },
    "Two engines as wide as a small jet's cabin. Replaces the giants.", "Zwei Triebwerke, so breit wie die Kabine eines kleinen Jets. Ersetzt die Riesen."),
  P("h73n", "Halden", "H-73 Next", "jet", 185, 5600, 830, 3.0, 6, 45, 105, 1998, 2018, 2, 0.8, { eng: 2, pos: "wing", sweep: 0.5, len: 0.98 },
    "New wings, new cockpit, the same faithful shape.", "Neue Flügel, neues Cockpit, dieselbe treue Form."),
  P("p190", "Pampero", "P-190", "regional", 110, 4200, 830, 2.4, 4, 24, 85, 2004, 2026, 1, 0.82, { eng: 2, pos: "wing", sweep: 0.45, len: 0.8, fat: 0.85 },
    "No middle seats. Big enough for thin routes, small enough to fill.", "Keine Mittelsitze. Gross genug für dünne Strecken, klein genug, um voll zu werden."),
  P("a38", "Aérolys", "A-38 Titan", "wide", 700, 15000, 900, 13.2, 24, 230, 480, 2007, 2021, 5, 1.0, { eng: 4, pos: "wing", sweep: 0.55, len: 1.3, fat: 1.55 },
    "Two full decks. A flying palace that only the biggest airports can take.", "Zwei volle Decks. Ein fliegender Palast, den nur die grössten Flughäfen aufnehmen."),
  P("h78", "Halden", "H-78 Featherliner", "wide", 330, 14500, 900, 5.6, 11, 120, 210, 2011, 2040, 3, 0.95, { eng: 2, pos: "wing", sweep: 0.6, len: 1.15, fat: 1.2 },
    "Built from carbon fibre. A fifth less fuel, bigger windows, happier travellers.", "Aus Kohlefaser gebaut. Ein Fünftel weniger Treibstoff, grössere Fenster, zufriedenere Reisende."),
  P("s70", "Skarv", "S-70 Tern II", "turboprop", 78, 1600, 510, 0.85, 4, 14, 65, 2011, 2040, 1, 0.68, { eng: 2, pos: "prop", sweep: 0, len: 0.76 },
    "The cheapest seat in the sky on short hops.", "Der günstigste Sitz am Himmel auf kurzen Strecken."),
  P("a35", "Aérolys", "A-35 Zénith", "wide", 400, 15500, 900, 6.3, 13, 150, 240, 2015, 2040, 4, 0.97, { eng: 2, pos: "wing", sweep: 0.6, len: 1.25, fat: 1.25 },
    "Flies almost halfway around the world without a stop.", "Fliegt ohne Halt fast um die halbe Welt."),
  P("a21n", "Aérolys", "A-21 Lumière Neo", "jet", 200, 6600, 840, 2.6, 6, 55, 95, 2016, 2040, 2, 0.86, { eng: 2, pos: "wing", sweep: 0.5, len: 1.02 },
    "New engines, a sixth less fuel. Small enough for cities, long enough for oceans.", "Neue Triebwerke, ein Sechstel weniger Treibstoff. Klein genug für Städte, weit genug für Ozeane."),
  P("k90", "Kaido", "K-90 Crane", "regional", 130, 6000, 830, 2.1, 4, 40, 80, 2016, 2040, 1, 0.9, { eng: 2, pos: "wing", sweep: 0.5, len: 0.85, fat: 0.9 },
    "Light, quiet and clever. Opens routes nobody could fill before.", "Leicht, leise und klug. Öffnet Strecken, die vorher niemand füllen konnte."),
  P("h73u", "Halden", "H-73 Ultra", "jet", 190, 6300, 830, 2.7, 6, 52, 100, 2017, 2040, 2, 0.82, { eng: 2, pos: "wing", sweep: 0.5, len: 1.0 },
    "The old shape with the newest engines.", "Die alte Form mit den neusten Triebwerken."),
  P("h79", "Halden", "H-79 Span", "wide", 480, 16000, 900, 7.4, 15, 200, 270, 2026, 2040, 4, 0.98, { eng: 2, pos: "wing", sweep: 0.6, len: 1.3, fat: 1.3 },
    "Wings so long that their tips fold at the gate.", "Flügel, so lang, dass ihre Spitzen am Gate hochklappen."),
  P("zv1", "Zephyr", "Z-1 Volt", "electric", 44, 900, 450, 0.22, 2, 9, 22, 2030, 2040, 1, 0.8, { eng: 6, pos: "prop", sweep: 0, len: 0.6 },
    "Battery-electric and almost silent. Short hops for next to nothing.", "Batterieelektrisch und fast lautlos. Kurze Hüpfer für fast nichts."),
  P("zsst", "Zephyr", "Whisper", "sst", 84, 8600, 1800, 7.0, 6, 120, 520, 2032, 2040, 3, 1.0, { eng: 3, pos: "tail", sweep: 1, len: 1.15, fat: 0.75 },
    "Supersonic again, this time quiet enough to fly over land.", "Wieder Überschall, diesmal leise genug für Flüge über Land."),
  P("zh2", "Zephyr", "Z-H2 Aurora", "hydrogen", 160, 3600, 800, 1.5, 6, 70, 110, 2033, 2040, 2, 0.9, { eng: 2, pos: "wing", sweep: 0.5, len: 1.0, fat: 1.1 },
    "Burns hydrogen and leaves only water behind. No carbon charge.", "Verbrennt Wasserstoff und hinterlässt nur Wasser. Keine CO₂-Abgabe."),
];

export const PLANE: Record<string, PlaneType> = Object.fromEntries(PLANES.map((p) => [p.id, p]));

/** What a new one costs in a given year. */
export function listPrice(t: PlaneType, year: number): number {
  return t.price * 1e6 * (priceLevel(year) / priceLevel(Math.max(1955, t.from)));
}

/** Flying hours a plane manages in a week, by how modern it is. */
export function weeklyHours(t: PlaneType): number {
  if (t.kind === "piston") return 58;
  if (t.kind === "turboprop") return t.from >= 1980 ? 72 : 64;
  if (t.kind === "sst") return 50;
  if (t.kind === "electric") return 60;
  const base = t.from < 1965 ? 68 : t.from < 1985 ? 78 : t.from < 2005 ? 88 : 96;
  return base + (t.range > 9000 ? 8 : 0);
}

/** Hours on the ground between two flights. */
export function turnaround(t: PlaneType): number {
  return t.kind === "electric" ? 0.9 : 0.6 + t.size * 0.3;
}

export interface Layout {
  /** Share of the floor for business class, 0 … 0.6 */
  b: number;
  /** Share of the floor for first class, 0 … 0.4 */
  f: number;
}

export function seatsOf(t: PlaneType, l: Layout): { e: number; b: number; f: number } {
  if (t.kind === "sst") return { e: 0, b: Math.round(t.seats * 0.75), f: Math.round(t.seats * 0.25) };
  const f = Math.floor((t.seats * l.f) / 3.2);
  const b = Math.floor((t.seats * l.b) / 1.9);
  const e = Math.max(0, Math.floor(t.seats * (1 - l.b - l.f)));
  return { e, b, f };
}
