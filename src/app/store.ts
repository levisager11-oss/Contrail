// The running game and what the interface is showing. Components read `S` and call `emit()`
// after changing it.
import { useEffect, useState } from "preact/hooks";
import type { Game, Mode } from "../sim/types";
import { yearOf } from "../sim/types";
import { tick, player, scoreOf, newGame, type NewGame } from "../sim/game";
import { GOALS, nextGoal } from "../sim/goals";
import { runway } from "../sim/advice";
import { dailyGame, utcDay } from "../sim/daily";
import { botStep } from "../sim/bot";
import { loadSave, writeSave, type SaveFile } from "./save";
import { detectLang, setLang, T, money, moneySigned, int, type Lang } from "./i18n";
import { applyTheme } from "./themes";
import { audio, type Sfx } from "./audio";

export type Sheet =
  | { k: "city"; city: number }
  | { k: "route"; id: number }
  | { k: "draft"; a: number; b: number }
  | { k: "routes" }
  | { k: "fleet" }
  | { k: "plane"; id: number }
  | { k: "shop"; tab?: "new" | "used"; type?: string }
  | { k: "money"; tab?: "now" | "loans" | "fuel" | "shares" | "reports" }
  | { k: "rivals"; id?: number }
  | { k: "news" }
  | { k: "goals" }
  | { k: "settings" }
  | { k: "auto" }
  | { k: "charter" }
  | { k: "more" };

export type Overlay =
  | { k: "era"; era: number }
  | { k: "year"; y: number }
  | { k: "result"; title: string; text: string }
  | { k: "over" }
  | { k: "confirm"; text: string; yes: string; run: () => void };

export interface UI {
  screen: "menu" | "setup" | "play";
  setupMode: Mode;
  sheet: Sheet | null;
  back: Sheet[];
  /** Choosing where a new route goes */
  pick: null | { from: number };
  /** Several cities under one tap */
  many: number[] | null;
  speed: 1 | 2 | 3;
  paused: boolean;
  overlays: Overlay[];
  rivalsOn: boolean;
  toast: { text: string; kind: string; until: number; sheet?: Sheet } | null;
  /** City or route the map should fly to */
  focus: { lon: number; lat: number; zoom?: number; t: number } | null;
  sel: { city?: number; route?: number };
  menuSettings: boolean;
  eraShown: number;
}

export const S = {
  save: loadSave() as SaveFile,
  g: null as Game | null,
  ui: {
    screen: "menu", setupMode: "career", sheet: null, back: [], pick: null, many: null, speed: 1, paused: true, overlays: [], rivalsOn: false, toast: null, focus: null, sel: {}, menuSettings: false, eraShown: 1,
  } as UI,
};

const subs = new Set<() => void>();
let queued = false;
export function emit(): void {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    for (const f of subs) f();
  });
}
export function useStore(): number {
  const [n, set] = useState(0);
  useEffect(() => {
    const f = () => set((x) => x + 1);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return n;
}

export const lang = (): Lang => (S.save.set.lang || detectLang()) as Lang;
export const sfx = (n: Sfx, gain = 1) => audio.play(n, gain);

// ---------- Toki ----------
const toki = () => (window as any).toki;
export function tokiScore(points: number, board?: string): void {
  try {
    if (board) toki()?.score(Math.round(points), board);
    else toki()?.score(Math.round(points));
  } catch {}
}
export function tokiAch(id: string): void {
  try {
    toki()?.achievement(id);
  } catch {}
}
export function tokiEvent(name: string): void {
  try {
    toki()?.event(name);
  } catch {}
}
/** A stats moment that belongs to one game: sent the first time it happens there (the flag is saved with the game). */
export function tokiOnce(g: Game, name: string): void {
  if (g.flags["e:" + name]) return;
  g.flags["e:" + name] = g.week || 1;
  tokiEvent(name);
}

// ---------- Look ----------
export function lookEra(): number {
  if (S.save.set.look) return S.save.set.look;
  return S.g && S.ui.screen === "play" ? S.ui.eraShown : menuEra();
}
/** The menu wears the look of the furthest saved game, or the fifties. */
function menuEra(): number {
  return S.save.career ? S.save.career.era : 1;
}
export function refreshLook(): void {
  const era = lookEra();
  applyTheme(era);
  audio.music(S.g && S.ui.screen === "play" ? S.ui.eraShown : era);
}
export function applySettings(): void {
  setLang(lang());
  const s = S.save.set;
  audio.set({ music: s.music, sfx: s.sfx, musicOn: s.musicOn, sfxOn: s.sfxOn });
  refreshLook();
}

// ---------- Saving ----------
let lastSave = 0;
export function persist(): void {
  if (S.g) {
    S.g.lastActive = Date.now();
    S.save[S.g.mode] = S.g;
  }
  writeSave(S.save);
  lastSave = performance.now();
}

// ---------- Sheets ----------
export function openSheet(s: Sheet, push = false): void {
  if (push && S.ui.sheet) S.ui.back.push(S.ui.sheet);
  else if (!push) S.ui.back = [];
  S.ui.sheet = s;
  S.ui.many = null;
  S.ui.sel = s.k === "city" ? { city: s.city } : s.k === "route" ? { route: s.id } : {};
  sfx("ui_open", 0.6);
  emit();
}
export function closeSheet(): void {
  const b = S.ui.back.pop();
  S.ui.sheet = b ?? null;
  S.ui.sel = b ? (b.k === "city" ? { city: b.city } : b.k === "route" ? { route: b.id } : {}) : {};
  S.ui.many = null;
  emit();
}
export function closeAll(): void {
  S.ui.sheet = null;
  S.ui.back = [];
  S.ui.pick = null;
  S.ui.many = null;
  S.ui.sel = {};
  emit();
}
export function toast(text: string, kind = "info", sheet?: Sheet): void {
  S.ui.toast = { text, kind, until: performance.now() + 4200, sheet };
  emit();
}
export function fail(why: string): void {
  sfx("ui_error");
  toast(why, "bad");
}
export function overlay(o: Overlay): void {
  S.ui.overlays.push(o);
  emit();
}
export function closeOverlay(): void {
  const o = S.ui.overlays.shift();
  if (o && o.k === "era") {
    S.ui.eraShown = o.era;
    refreshLook();
  }
  emit();
}

// ---------- Starting and stopping games ----------
export function startGame(o: NewGame): void {
  const g = newGame(o);
  enter(g);
  if (o.mode === "sandbox") tokiEvent("sandbox-start");
  if (o.mode === "career") tokiEvent("career-start");
}
export function startDaily(): void {
  const day = utcDay();
  const s = S.save.set;
  const old = S.save.daily;
  if (old && old.day === day) enter(old);
  else {
    enter(dailyGame(day, s.name || "Contrail", s.color));
    tokiEvent("daily-start");
  }
}
export function resume(mode: Mode): void {
  const g = S.save[mode];
  if (g) enter(g);
}
function enter(g: Game): void {
  S.g = g;
  g.fx = [];
  S.ui = { ...S.ui, screen: "play", sheet: null, back: [], pick: null, many: null, paused: true, overlays: [], sel: {}, toast: null, eraShown: g.era, speed: S.ui.speed };
  const hub = player(g).hub;
  S.ui.focus = { lon: 0, lat: 0, t: -1 };
  focusCity(hub, 3.2);
  if (g.over) S.ui.overlays.push({ k: "over" });
  // Badges earned earlier are named again: Toki skips the ones it has and catches up on any it missed.
  if (g.mode !== "sandbox") for (const k of Object.keys(g.flags)) if (k.startsWith("a:")) tokiAch(k.slice(2));
  refreshLook();
  persist();
  emit();
}
export function toMenu(): void {
  persist();
  S.g = null;
  S.ui.screen = "menu";
  S.ui.sheet = null;
  S.ui.overlays = [];
  S.ui.pick = null;
  refreshLook();
  emit();
}

import { CITIES } from "../sim/cities";
export function focusCity(i: number, zoom?: number): void {
  const c = CITIES[i];
  S.ui.focus = { lon: c.lon, lat: c.lat, zoom, t: performance.now() };
}

// ---------- Time ----------
const WEEK_MS = [0, 2000, 800, 280];
let acc = 0;
let last = 0;

export function blocked(): boolean {
  const g = S.g;
  if (!g) return true;
  if (S.ui.overlays.length) return true;
  if (g.over) return true;
  if (g.cards.length && (S.save.set.autoPause || g.cards.some((c) => c.t === "rescue"))) return true;
  return false;
}

export function setPaused(p: boolean): void {
  if (S.ui.paused === p) return;
  S.ui.paused = p;
  sfx("ui_click", 0.7);
  emit();
}
export function setSpeed(s: 1 | 2 | 3): void {
  S.ui.speed = s;
  S.ui.paused = false;
  sfx("ui_click", 0.7);
  emit();
}

function handleFx(g: Game): void {
  const auto = S.save.set.autoPause;
  const me = player(g);
  for (const f of g.fx) {
    switch (f.t) {
      case "era":
        S.ui.overlays.push({ k: "era", era: f.d });
        S.save.seen = Math.max(S.save.seen, f.d);
        sfx("era_change");
        if (g.mode === "career") tokiEvent("era-" + f.d);
        break;
      case "year": {
        sendScores(g, false);
        if (g.mode === "career") {
          const rec = me.years[me.years.length - 1];
          if (rec && rec.y === f.d && rec.profit > 0) tokiOnce(g, "first-profit-year");
          if (g.start === 0 && (f.d === 1959 || f.d === 1969)) tokiOnce(g, `year-${f.d + 1}`);
          // The first ten years have a list of their own.
          if (g.start === 0 && f.d === 1964) tokiScore(scoreOf(g), "decade");
        }
        if (auto || g.mode !== "sandbox") {
          if (auto) S.ui.overlays.push({ k: "year", y: f.d });
          else toast(T(`${f.d} is over. The year's report is under Money.`, `${f.d} ist vorbei. Der Jahresbericht steht unter Geld.`), "info", { k: "money", tab: "reports" });
        }
        sfx("year_end", 0.8);
        break;
      }
      case "month": {
        persist();
        const m = me.months[me.months.length - 1];
        if (g.mode === "career" && m && m.profit > 0) tokiOnce(g, "first-profit-month");
        // Losing money fast: said once, plainly, with the way to the advice.
        const left = g.opt.rich ? null : runway(g, me);
        if (left !== null && left < 26 && !(g.flags.runWarn && g.week - g.flags.runWarn < 26)) {
          g.flags.runWarn = g.week;
          sfx("warning");
          toast(T(`At this pace your money runs out in about ${Math.max(1, Math.round(left))} weeks. Tap for what to do.`, `In diesem Tempo ist dein Geld in etwa ${Math.max(1, Math.round(left))} Wochen weg. Tippe für das, was hilft.`), "bad", { k: "goals" });
          if (auto) S.ui.paused = true;
        }
        break;
      }
      case "warn": {
        sfx("warning");
        const last = [...g.news].reverse().find((n) => n.k === "bad");
        toast(last ? (lang() === "de" ? last.de : last.en) : T("Warning: see the news.", "Warnung: siehe Nachrichten."), "bad", { k: "news" });
        if (auto) S.ui.paused = true;
        break;
      }
      case "delivery": {
        const p = me.planes.find((x) => x.id === f.d);
        if (p) {
          sfx("plane_buy", 0.8);
          toast(T("A new plane has arrived. Give it a route.", "Ein neues Flugzeug ist da. Gib ihm eine Strecke."), "good", { k: "plane", id: p.id });
          if (auto && !p.jobs.length) S.ui.paused = true;
        }
        break;
      }
      case "goal": {
        sfx("stamp");
        const x = GOALS.find((q) => q.id === f.d);
        const name = x ? (lang() === "de" ? x.de : x.en) : "";
        const bonus = f.v ? ` · +${money(f.v)}` : "";
        // The very first flights of a new career are worth a moment of their own.
        if (f.d === "g-route" && g.mode === "career" && g.gen) {
          const r = me.routes.find((q) => q.last.legs > 0);
          const guests = r ? r.last.pax[0] + r.last.pax[1] + r.last.pax[2] : 0;
          const next = nextGoal(g);
          S.ui.overlays.push({ k: "result", title: T("Your first flights have landed!", "Deine ersten Flüge sind gelandet!"), text: [
            r ? T(`${cityLine(r.a, r.b)}: ${int(guests)} guests in the first week, ${moneySigned(r.last.rev - r.last.cost)} for the route.`, `${cityLine(r.a, r.b)}: ${int(guests)} Gäste in der ersten Woche, ${moneySigned(r.last.rev - r.last.cost)} für die Strecke.`) : "",
            f.v ? T(`The board pays you a bonus of ${money(f.v)}.`, `Der Verwaltungsrat zahlt dir einen Bonus von ${money(f.v)}.`) : "",
            next ? T(`Next milestone: ${next.en}. It is always shown at the top.`, `Nächster Meilenstein: ${next.de}. Er steht immer oben.`) : "",
          ].filter(Boolean).join(" ") });
        } else toast(T(`Milestone: ${name}${bonus}`, `Meilenstein: ${name}${bonus}`), "good", { k: "goals" });
        break;
      }
      case "ach":
        tokiAch(f.d);
        if (f.d === "went-public") tokiEvent("went-public");
        if (f.d === "first-route") tokiEvent("first-route");
        break;
      case "card":
        sfx("event_alert");
        break;
      case "world":
        sfx(f.d?.kind === "bad" ? "event_alert" : "telegram", 0.8);
        toast(lang() === "de" ? f.d.de : f.d.en, f.d?.kind === "bad" ? "bad" : "info", { k: "news" });
        if (auto && f.d?.kind === "bad") S.ui.paused = true;
        break;
    }
  }
  g.fx = [];
  if (g.over && !S.ui.overlays.some((o) => o.k === "over")) {
    finish(g);
    S.ui.overlays.push({ k: "over" });
  }
}

/** Send scores to Toki: the main list while the career runs, everything at the end. */
export function sendScores(g: Game, end: boolean): void {
  if (g.mode === "sandbox") return;
  const me = player(g);
  const sc = scoreOf(g);
  if (g.mode === "career") {
    if (sc > g.best || end) {
      if (sc > g.best) g.best = sc;
      tokiScore(g.best);
      if (g.diff === 2) tokiScore(g.best, "hard");
    }
    if (sc > S.save.best) S.save.best = sc;
    if (end || yearOf(g.week) % 5 === 0) {
      tokiScore((me.totPax + me.yPax + me.cur.pax) / 1000, "passengers");
      tokiScore(g.flags.maxFleet || me.planes.length, "fleet");
    }
  } else if (g.mode === "daily" && end) {
    tokiScore(sc, "daily");
    if (S.save.dailyBest[0] !== g.day || sc > S.save.dailyBest[1]) S.save.dailyBest = [g.day, sc];
  }
}

const cityLine = (a: number, b: number) => (lang() === "de" ? `${CITIES[a].de} – ${CITIES[b].de}` : `${CITIES[a].name} – ${CITIES[b].name}`);

function finish(g: Game): void {
  if (g.flags.finished) return;
  g.flags.finished = 1;
  const why = g.over!.why;
  sendScores(g, why === "end");
  if (why === "bankrupt") tokiEvent("bankrupt");
  if (why === "end" && g.mode === "career") tokiEvent("career-finished");
  if (why === "end" && g.mode === "daily") tokiEvent("daily-done");
  sfx(why === "end" ? "year_end" : "warning");
  persist();
}

export function frame(now: number): void {
  const g = S.g;
  const dt = Math.min(250, now - (last || now));
  last = now;
  if (S.ui.toast && now > S.ui.toast.until) {
    S.ui.toast = null;
    emit();
  }
  if (!g || S.ui.screen !== "play") return;
  if (S.ui.paused || blocked()) {
    acc = 0;
    return;
  }
  acc += dt;
  const step = WEEK_MS[S.ui.speed];
  let n = 0;
  while (acc >= step && n < 2) {
    acc -= step;
    n++;
    tick(g);
    const me = player(g);
    if (me.planes.length > (g.flags.maxFleet || 0)) g.flags.maxFleet = me.planes.length;
    if (g.mode === "career" && me.planes.length >= 2) tokiOnce(g, "second-plane");
    if (g.mode === "career" && g.flags.rescued) tokiOnce(g, "rescue-loan");
    if (g.fx.length || g.over) handleFx(g);
    if (blocked() || S.ui.paused) {
      acc = 0;
      break;
    }
  }
  if (n) {
    if (now - lastSave > 45_000) persist();
    emit();
  }
}
/** The screen refreshes stopped for a while (nothing to do): the next frame starts the clock afresh. */
export function restartClock(): void {
  last = 0;
}
/** Whether the clock needs screen refreshes: time runs, or a note is on screen until its time is up. */
export const clockBusy = () => !!S.ui.toast || (S.ui.screen === "play" && !!S.g && !S.ui.paused && !blocked());
/** How far the current week has run, 0 … 1 (for the planes on the map). */
export const weekPhase = () => (S.ui.paused || blocked() ? 0 : Math.min(1, acc / WEEK_MS[S.ui.speed]));
export const speedFactor = () => (S.ui.paused || blocked() ? 0 : 2000 / WEEK_MS[S.ui.speed]);

export function initStore(): void {
  applySettings();
  // For tests and for looking at later eras: the game's own functions, reachable from the console.
  (window as any).__contrail = {
    S, emit, startGame, startDaily, toMenu, persist, applySettings,
    bot(weeks: number, style: "careful" | "greedy" | "idle" = "careful") {
      const g = S.g;
      if (!g) return;
      for (let i = 0; i < weeks && !g.over; i++) {
        botStep(g, style);
        tick(g);
        g.fx = [];
      }
      S.ui.eraShown = g.era;
      refreshLook();
      emit();
    },
    /** Like bot(), but with everything the running game does each week (scores, badges, saving). */
    live(weeks: number, style: "careful" | "greedy" | "idle" = "careful") {
      const g = S.g;
      if (!g) return;
      for (let i = 0; i < weeks && !g.over; i++) {
        botStep(g, style);
        tick(g);
        const me = player(g);
        if (me.planes.length > (g.flags.maxFleet || 0)) g.flags.maxFleet = me.planes.length;
        if (g.fx.length || g.over) handleFx(g);
        S.ui.overlays = S.ui.overlays.filter((o) => o.k === "over");
      }
      S.ui.eraShown = g.era;
      refreshLook();
      emit();
    },
    run(weeks: number) {
      const g = S.g;
      if (!g) return;
      for (let i = 0; i < weeks && !g.over; i++) {
        tick(g);
        g.fx = g.fx.filter((f) => f.t === "era");
        for (const f of g.fx) S.ui.eraShown = f.d;
        g.fx = [];
      }
      S.ui.eraShown = g.era;
      refreshLook();
      emit();
    },
  };
  const onHide = () => {
    if (document.visibilityState === "hidden") {
      persist();
      audio.hide(true);
    } else audio.hide(false);
  };
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", () => persist());
  const unlock = () => audio.unlock();
  window.addEventListener("pointerdown", unlock, { capture: true });
  window.addEventListener("keydown", unlock, { capture: true });
}
