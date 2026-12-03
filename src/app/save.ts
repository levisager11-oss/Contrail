// Everything the game remembers lives under one localStorage key.
import type { Game } from "../sim/types";
import { SAVE_VERSION } from "../sim/game";
import { forecast } from "../sim/market";
import { emptyWeek } from "../sim/types";
import type { Lang } from "./i18n";
import { compressToBase64, decompressFromBase64 } from "lz-string";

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

/** Fills in what a save leaves out. */
function revive(g: Game): Game {
  g.fx = [];
  const bare: [Game["airlines"][number], Game["airlines"][number]["routes"][number]][] = [];
  for (const al of g.airlines) {
    for (const r of al.routes) {
      if (!r.last || typeof r.last !== "object") {
        r.last = emptyWeek();
        bare.push([al, r]);
      }
      if (!Array.isArray(r.hist)) r.hist = [];
    }
  }
  for (const al of g.airlines) {
    for (const p of al.planes) {
      p.cabin ??= p.born;
      p.down ??= 0;
      p.out ??= 0;
      p.lastCheck ??= Math.max(p.born, g.week - 150);
    }
  }
  for (const [al, r] of bare) {
    try {
      r.last = forecast(g, al, r).week;
    } catch {
      // A route that cannot be worked out stays empty until the next week runs.
    }
  }
  return g;
}

export function parseSave(raw: string | null): SaveFile {
  const out = emptySave();
  if (!raw) return out;
  try {
    const text = raw.startsWith(ZIP) ? decompressFromBase64(raw.slice(ZIP.length)) : raw;
    const d = JSON.parse(text);
    if (!d || typeof d !== "object") return out;
    if (d.set && typeof d.set === "object") out.set = { ...out.set, ...d.set };
    for (const k of ["career", "sandbox", "daily"] as const) if (okGame(d[k])) out[k] = revive(d[k]);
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

const ZIP = "z1:";

/**
 * Numbers are stored with few digits, the computer airlines keep only their latest reports, and a
 * big save is squeezed: a long career with five airlines stays far below 150 KB.
 */
export function pack(s: SaveFile): string {
  let out = packWith(s, false);
  // Three long games in one save: the charts' older months go first.
  if (out.length > 140_000) out = packWith(s, true);
  return out;
}

function packWith(s: SaveFile, lite: boolean): string {
  const json = JSON.stringify(s, function (this: any, k, v) {
    if (typeof v === "number") {
      if (Number.isInteger(v)) return v;
      if (!isFinite(v)) return 0;
      const a = Math.abs(v);
      return a >= 100 ? Math.round(v) : a >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 10000) / 10000;
    }
    if (k === "fx") return [];
    if (!Array.isArray(v) || !this) return v;
    if (this.ai) {
      if (k === "years") return v.slice(-6);
      if (k === "months") return v.slice(-3);
      // Their planes and routes are stored bare; what they carried last week is worked out again on loading.
      if (k === "planes") return v.map((p: any) => ({ id: p.id, t: p.t, born: p.born, cond: Math.round(p.cond * 100) / 100, own: p.own, lease: Math.round(p.lease), leaseEnd: p.leaseEnd, lay: p.lay, ready: p.ready, due: Math.round(p.due), ...(p.fr ? { fr: true } : {}), jobs: p.jobs }));
      if (k === "routes") return v.map((r: any) => ({ id: r.id, a: r.a, b: r.b, dist: r.dist, fare: r.fare, open: r.open, hist: r.hist.slice(-6).map((x: number) => (x < 0 ? -1 : 1)), acc: 0, sub: 0, subEnd: 0 }));
    } else if (lite) {
      if (k === "months") return v.slice(-24);
      if (k === "hist") return v.slice(-8);
      if (k === "news") return v.slice(-20);
    }
    return v;
  });
  return json.length > 24_000 ? ZIP + compressToBase64(json) : json;
}

export function writeSave(s: SaveFile): boolean {
  try {
    localStorage.setItem(KEY, pack(s));
    return true;
  } catch {
    return false;
  }
}
