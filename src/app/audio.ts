// Sound: short effects and one music track per era. Every file is optional: a missing or
// broken file is skipped and never stops the game.
const base = "./audio/";
const SFX = ["ui_click", "ui_open", "ui_error", "cash", "route_open", "plane_buy", "plane_takeoff", "event_alert", "telegram", "era_change", "year_end", "warning", "stamp"] as const;
export type Sfx = (typeof SFX)[number];

let ctx: AudioContext | null = null;
let sfxGain: GainNode | null = null;
const buffers = new Map<string, AudioBuffer | null>();
let unlocked = false;
let vol = { music: 0.5, sfx: 0.7, musicOn: true, sfxOn: true };
const lastPlayed = new Map<string, number>();

// Music uses <audio> elements so the long files stream instead of being decoded whole.
interface Track {
  el: HTMLAudioElement;
  era: number;
  ok: boolean;
  level: number;
}
const tracks = new Map<number, Track>();
let wantEra = 0;
let current: Track | null = null;
let fadeTimer = 0;
let hidden = false;

function track(era: number): Track {
  let t = tracks.get(era);
  if (!t) {
    const el = new Audio();
    el.loop = true;
    el.preload = "none";
    el.src = `${base}music_era${era}.mp3`;
    el.volume = 0;
    t = { el, era, ok: true, level: 0 };
    const tt = t;
    el.addEventListener("error", () => {
      tt.ok = false;
      if (wantEra) pickTrack();
    });
    tracks.set(era, t);
  }
  return t;
}

function pickTrack(): void {
  if (!unlocked || !wantEra) return;
  // The era's own track, or the nearest one that loads.
  let best: Track | null = null;
  for (let d = 0; d < 6 && !best; d++) {
    for (const e of [wantEra - d, wantEra + d]) {
      if (e < 1 || e > 6) continue;
      const t = track(e);
      if (t.ok) {
        best = t;
        break;
      }
    }
  }
  if (best === current) return;
  current = best;
  if (!fadeTimer) fadeTimer = window.setInterval(fadeStep, 80);
}

function fadeStep(): void {
  const target = vol.musicOn && !hidden ? vol.music * 0.55 : 0;
  let busy = false;
  for (const t of tracks.values()) {
    const goal = t === current ? target : 0;
    if (Math.abs(t.level - goal) > 0.004) {
      t.level += Math.sign(goal - t.level) * Math.min(Math.abs(goal - t.level), 0.02);
      busy = true;
    } else t.level = goal;
    try {
      t.el.volume = Math.max(0, Math.min(1, t.level));
      if (t.level > 0 && t.el.paused && !hidden) t.el.play().catch(() => {});
      if (t.level === 0 && !t.el.paused && t !== current) t.el.pause();
      if (t === current && target === 0 && t.level === 0 && !t.el.paused) t.el.pause();
    } catch {}
  }
  if (!busy) {
    clearInterval(fadeTimer);
    fadeTimer = 0;
  }
}
function kick(): void {
  if (!fadeTimer && unlocked) fadeTimer = window.setInterval(fadeStep, 80);
}

async function load(name: string): Promise<AudioBuffer | null> {
  if (buffers.has(name)) return buffers.get(name)!;
  buffers.set(name, null);
  try {
    const res = await fetch(`${base}${name}.mp3`);
    if (!res.ok) return null;
    const data = await res.arrayBuffer();
    const buf = await ctx!.decodeAudioData(data);
    buffers.set(name, buf);
    return buf;
  } catch {
    return null;
  }
}

export const audio = {
  /** Call on the first tap: browsers only allow sound after one. */
  unlock(): void {
    if (unlocked) {
      if (ctx && ctx.state === "suspended" && !hidden) ctx.resume().catch(() => {});
      return;
    }
    unlocked = true;
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (AC) {
        ctx = new AC();
        sfxGain = ctx.createGain();
        sfxGain.gain.value = vol.sfxOn ? vol.sfx : 0;
        sfxGain.connect(ctx.destination);
        for (const s of SFX) void load(s);
      }
    } catch {
      ctx = null;
    }
    pickTrack();
  },
  play(name: Sfx, gain = 1): void {
    if (!ctx || !sfxGain || !vol.sfxOn || hidden) return;
    const now = performance.now();
    if (now - (lastPlayed.get(name) ?? -1e9) < 70) return;
    lastPlayed.set(name, now);
    const buf = buffers.get(name);
    if (!buf) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(sfxGain);
      src.start();
    } catch {}
  },
  music(era: number): void {
    wantEra = era;
    pickTrack();
    kick();
  },
  set(v: Partial<typeof vol>): void {
    vol = { ...vol, ...v };
    if (sfxGain) sfxGain.gain.value = vol.sfxOn ? vol.sfx : 0;
    kick();
  },
  hide(h: boolean): void {
    hidden = h;
    if (h) {
      for (const t of tracks.values()) {
        try {
          t.el.pause();
        } catch {}
        t.level = 0;
      }
      if (ctx && ctx.state === "running") ctx.suspend().catch(() => {});
    } else {
      if (ctx && ctx.state === "suspended" && unlocked) ctx.resume().catch(() => {});
      kick();
    }
  },
};
