// Everything the game remembers lives under one localStorage key.
import type { Game } from "../sim/types";
import { SAVE_VERSION } from "../sim/game";
import type { Lang } from "./i18n";

export const KEY = "contrail.save";

export interface Settings {
  lang: Lang | "";
  music: number;
  sfx: number;
  musicOn: boolean;
  sfxOn: boolean;
  autoPause: boolean;
  /** 0: the look follows the era; 1 … 6: always this era's look */
  look: number;
  tutorial: boolean;
  name: string;
  color: string;
  labels: boolean;
}
export const defaultSettings = (): Settings => ({ lang: "", music: 0.5, sfx: 0.7, musicOn: true, sfxOn: true, autoPause: true, look: 0, tutorial: false, name: "", color: "#c8402b", labels: true });

export interface SaveFile {
  v: number;
  set: Settings;
  career: Game | null;
  sandbox: Game | null;
  daily: Game | null;
  /** Best result of a day's challenge: [day, score] */
  dailyBest: [string, number];
  /** Best career score ever */
  best: number;
  /** Eras seen (for the look setting) */
  seen: number;
}
export const emptySave = (): SaveFile => ({ v: SAVE_VERSION, set: defaultSettings(), career: null, sandbox: null, daily: null, dailyBest: ["", 0], best: 0, seen: 1 });

function okGame(g: any): g is Game {
  return !!g && typeof g === "object" && g.v === SAVE_VERSION && Array.isArray(g.airlines) && g.airlines.length > 0 && typeof g.week === "number" && isFinite(g.week) && typeof g.airlines[0].cash === "number" && isFinite(g.airlines[0].cash) && Array.isArray(g.airlines[0].routes);
}

export function parseSave(raw: string | null): SaveFile {
  const out = emptySave();
  if (!raw) return out;
  try {
    const d = JSON.parse(raw);
    if (!d || typeof d !== "object") return out;
    if (d.set && typeof d.set === "object") out.set = { ...out.set, ...d.set };
    for (const k of ["career", "sandbox", "daily"] as const) if (okGame(d[k])) out[k] = d[k];
    if (Array.isArray(d.dailyBest) && typeof d.dailyBest[0] === "string" && isFinite(d.dailyBest[1])) out.dailyBest = [d.dailyBest[0], d.dailyBest[1]];
    if (isFinite(d.best)) out.best = d.best;
    if (isFinite(d.seen)) out.seen = d.seen;
  } catch {
    // A broken save: start clean rather than crash.
  }
  return out;
}

export function loadSave(): SaveFile {
  try {
    return parseSave(localStorage.getItem(KEY));
  } catch {
    return emptySave();
  }
}

/** Numbers are stored with few digits: that halves the size. */
export function pack(s: SaveFile): string {
  return JSON.stringify(s, (k, v) => {
    if (typeof v === "number") {
      if (Number.isInteger(v)) return v;
      if (!isFinite(v)) return 0;
      const a = Math.abs(v);
      return a >= 1000 ? Math.round(v) : a >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 10000) / 10000;
    }
    if (k === "fx") return [];
    return v;
  });
}

export function writeSave(s: SaveFile): boolean {
  try {
    localStorage.setItem(KEY, pack(s));
    return true;
  } catch {
    return false;
  }
}
