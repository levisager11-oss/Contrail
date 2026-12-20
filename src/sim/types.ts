import type { Layout } from "./planes";
import type { Auto } from "./auto";
import type { Charter, FreightWeek } from "./cargo";

export type Mode = "career" | "sandbox" | "daily";
export type Difficulty = 0 | 1 | 2; // easy, normal, hard

export interface Job {
  /** Route id */
  r: number;
  /** Round trips a week */
  rt: number;
}

export interface Plane {
  id: number;
  /** Type id */
  t: string;
  /** Week it was built */
  born: number;
  /** 0 … 1 */
  cond: number;
  own: boolean;
  /** Weekly lease rate, when leased */
  lease: number;
  /** Week from which a leased plane may go back without a fee */
  leaseEnd: number;
  lay: Layout;
  /** Week the cabin was last made new */
  cabin: number;
  jobs: Job[];
  /** Week it arrives (delivery) */
  ready: number;
  /** Week it comes back from the workshop; 0 = flying */
  down: number;
  lastCheck: number;
  /** Still owed at delivery */
  due: number;
  /** Share of this week's flights that fell out */
  out: number;
  /** Automation: the old plane this one replaces when it arrives */
  rep?: number;
  /** Automation: the region whose manager got it */
  mgr?: string;
  /** A freighter: carries freight instead of passengers */
  fr?: boolean;
}

export interface RouteWeek {
  dem: [number, number, number];
  pax: [number, number, number];
  cap: [number, number, number];
  legs: number;
  rev: number;
  cost: number;
  /** Share of the route's travellers */
  share: number;
  rivals: number;
}

export interface Route {
  id: number;
  a: number;
  b: number;
  dist: number;
  /** Fares for economy, business, first, as a factor of the usual fare */
  fare: [number, number, number];
  open: number;
  last: RouteWeek;
  /** Profit of the last months, newest last */
  hist: number[];
  /** Profit so far this month */
  acc: number;
  /** Weekly payment from a government, until a week */
  sub: number;
  subEnd: number;
  /** Freight price as a factor of the usual (1 when not set) */
  ff?: number;
  /** Last week's freight, when freighters fly the route */
  fw?: FreightWeek;
}

export interface Costs {
  fuel: number;
  crew: number;
  maint: number;
  fees: number;
  service: number;
  lease: number;
  overhead: number;
  interest: number;
  other: number;
}

export interface Period {
  /** Year * 12 + month */
  m: number;
  rev: number;
  costs: Costs;
  profit: number;
  cash: number;
  value: number;
  pax: number;
  lf: number;
  /** Of the revenue: freight and charters */
  fr?: number;
  ch?: number;
}

export interface YearRec {
  y: number;
  rev: number;
  profit: number;
  value: number;
  pax: number;
  planes: number;
  routes: number;
}

export interface AiState {
  kind: "flag" | "budget" | "luxury" | "regional" | "long";
  skill: number;
  /** Fare level it aims at */
  price: number;
  nextMove: number;
  lossWeeks: number;
  /** A base it opened in the player's home city, to compete there (harder levels) */
  raid?: number;
}

export interface Airline {
  id: number;
  name: string;
  code: string;
  color: string;
  color2: string;
  hub: number;
  bases: number[];
  cash: number;
  debt: number;
  /** 0 … 100 */
  rep: number;
  planes: Plane[];
  routes: Route[];
  nextId: number;
  /** 0 thrifty, 1 standard, 2 thorough */
  maint: 0 | 1 | 2;
  /** Pay compared with the usual */
  wage: number;
  fuelDeal: { price: number; until: number; share: number } | null;
  ai: AiState | null;
  alive: boolean;
  /** Week it stopped flying */
  gone: number;
  /** Share of the company the founder still owns (the player; rivals stay at 1) */
  pct: number;
  /** This month so far */
  cur: Period;
  months: Period[];
  years: YearRec[];
  /** Per year so far */
  yRev: number;
  yProfit: number;
  yPax: number;
  totPax: number;
  /** Net profit of the last 52 weeks (ring) */
  p52: number[];
  /** This month's result up to last week */
  wkAcc: number;
  value: number;
  /** Rating by the banks: weeks in the red in a row */
  redWeeks: number;
  rescued: boolean;
  lossYears: number;
}

export interface Mod {
  k: "demand" | "fuel" | "cancel" | "cost" | "tour";
  /** all, a region id, c:<city index>, cc:<country> */
  scope: string;
  mult: number;
  until: number;
  /** For the news list */
  tag?: string;
}

export interface News {
  w: number;
  /** icon: world, money, plane, rival, good, bad, goal */
  k: string;
  en: string;
  de: string;
}

export interface Card {
  /** Event type */
  t: string;
  w: number;
  d: Record<string, any>;
}

export interface UsedOffer {
  id: number;
  t: string;
  born: number;
  cond: number;
  price: number;
  until: number;
}

export interface Options {
  rivals: number;
  events: boolean;
  /** Sandbox: money never runs out */
  rich: boolean;
}

export interface Game {
  v: number;
  seed: number;
  rs: number;
  week: number;
  /** First week of this game */
  start: number;
  /** Week the game ends (scores are counted) */
  end: number;
  mode: Mode;
  diff: Difficulty;
  /** Rules the game was started with: 2 for hard careers from version 1.4 on (the tighter market), none before */
  rules?: number;
  /** Careers and sandboxes started with version 2.0 or later: the guided first years (early milestones, bargains that pay). None before, and never in the daily challenge. */
  gen?: number;
  opt: Options;
  /** Daily challenge: the date it belongs to */
  day: string;
  airlines: Airline[];
  mods: Mod[];
  fuel: number;
  fuelDrift: number;
  /** Carbon charge per litre (later years) */
  carbon: number;
  /** Routes are open to everyone (after deregulation): slots cost less */
  open: boolean;
  news: News[];
  cards: Card[];
  used: UsedOffer[];
  usedId: number;
  /** Things that happened once: goals, story events, achievements */
  flags: Record<string, number>;
  /** Scheduled happenings: [week, type, data] */
  plan: [number, string, Record<string, any>][];
  era: number;
  over: null | { why: "end" | "bankrupt" | "takeover"; w: number };
  /** Things the interface should show once: era change, year end, delivery… */
  fx: { t: string; d?: any; v?: number }[];
  tutorial: number;
  /** Best value sent as a score so far */
  best: number;
  lastActive: number;
  /** Automation settings (none until the player opens the panel) */
  auto?: Auto;
  /** Charter offers and the charters the player flies */
  ch?: Charter[];
  chId?: number;
}

export const emptyCosts = (): Costs => ({ fuel: 0, crew: 0, maint: 0, fees: 0, service: 0, lease: 0, overhead: 0, interest: 0, other: 0 });
export const sumCosts = (c: Costs) => c.fuel + c.crew + c.maint + c.fees + c.service + c.lease + c.overhead + c.interest + c.other;
export const emptyWeek = (): RouteWeek => ({ dem: [0, 0, 0], pax: [0, 0, 0], cap: [0, 0, 0], legs: 0, rev: 0, cost: 0, share: 0, rivals: 0 });

export const yearOf = (week: number) => 1955 + Math.floor(week / 52);
export const woy = (week: number) => ((week % 52) + 52) % 52;
export const monthOf = (week: number) => Math.floor((woy(week) * 12) / 52);
export const weekOfYear = (year: number) => (year - 1955) * 52;
