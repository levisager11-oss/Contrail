// The world map: a flat map that wraps left to right, drawn on a canvas. The land, routes and
// labels go to a hidden canvas that is only redrawn when something changes; planes fly on top.
// The land itself (with the grid and the compass rose) is kept in a picture a little larger than the
// view, so moving the map, the slow drift behind the menu and small zooms only move that picture.
import { CITIES } from "../../sim/cities";
import { greatCircle } from "../../sim/geo";
import { airportClass, dist } from "../../sim/market";
import { PLANE } from "../../sim/planes";
import type { Airline, Game, Route } from "../../sim/types";
import { yearOf } from "../../sim/types";
import { themeOf, type MapLook } from "../themes";
import { getLang } from "../i18n";
import { pace } from "./pace";

const TAU = Math.PI * 2;

/** Coastlines and borders (public/land.json, made by tools/make-land.mjs), a third of what the game loads. Asked for
 * as soon as the code runs rather than bundled with it, so the title does not wait for them; until they are in, the
 * map shows only the sea. */
let LAND: { rings: number[][]; borders: number[][] } | null = null;
async function loadLand(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch("./land.json");
      if (res.ok) {
        LAND = await res.json();
        return;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
  }
}
export const landReady: Promise<void> = loadLand();
const yOf = (lat: number) => (-1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((lat * Math.PI) / 180)))) / TAU;
const xOf = (lon: number) => (lon + 180) / 360;
const TOP = yOf(80), BOTTOM = yOf(-57);
export const WORLD_H = BOTTOM - TOP;

let landPath: Path2D | null = null;
let borderPath: Path2D | null = null;
function paths(): void {
  if (landPath || !LAND) return;
  landPath = new Path2D();
  for (const r of LAND.rings) {
    // Land south of the map's edge (Antarctica) is not drawn. Land that crosses the date line
    // (Chukotka, Wrangel Island) is drawn in one piece that reaches past the map's edge; the
    // neighbouring copy of the world shows its other part.
    let north = -9000, south = 9000;
    for (let i = 1; i < r.length; i += 2) { north = Math.max(north, r[i]); south = Math.min(south, r[i]); }
    if (north < -5700 || south > 7950) continue;
    const xs: number[] = [];
    let shift = 0, lo = 9, hi = -9;
    for (let i = 0; i < r.length; i += 2) {
      if (i > 0) {
        const d = r[i] - r[i - 2];
        if (d > 18000) shift -= 360;
        else if (d < -18000) shift += 360;
      }
      const x = xOf(r[i] / 100 + shift);
      xs.push(x);
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    const home = Math.floor((lo + hi) / 2);
    for (let i = 0; i < r.length; i += 2) {
      const x = xs[i / 2] - home, y = yOf(Math.max(-57, Math.min(80, r[i + 1] / 100)));
      if (i === 0) landPath.moveTo(x, y);
      else landPath.lineTo(x, y);
    }
    landPath.closePath();
  }
  borderPath = new Path2D();
  for (const r of LAND.borders) {
    for (let i = 0; i < r.length; i += 2) {
      const x = xOf(r[i] / 100), y = yOf(Math.max(-57, Math.min(80, r[i + 1] / 100)));
      if (i === 0 || Math.abs(r[i] - r[i - 2]) > 18000) borderPath.moveTo(x, y);
      else borderPath.lineTo(x, y);
    }
  }
}

const cityXY = CITIES.map((c) => [xOf(c.lon), yOf(c.lat)] as [number, number]);

const arcCache = new Map<number, Float32Array>();
/** Points of the shortest path between two cities, in world units (x may leave 0 … 1). */
export function arc(a: number, b: number): Float32Array {
  const key = a * 1000 + b;
  let p = arcCache.get(key);
  if (p) return p;
  const A = CITIES[a], B = CITIES[b];
  const n = Math.max(8, Math.min(40, Math.round(dist(a, b) / 250)));
  const pts = greatCircle(A.lat, A.lon, B.lat, B.lon, n);
  p = new Float32Array(pts.length * 2);
  for (let i = 0; i < pts.length; i++) {
    p[i * 2] = xOf(pts[i][0]);
    // Routes over the far north or far south bend gently inside the map's edge instead of running along it.
    const lat = pts[i][1];
    p[i * 2 + 1] = yOf(lat > 66 ? 66 + 13.5 * (1 - Math.exp(-(lat - 66) / 13.5)) : lat < -40 ? -40 - 17 * (1 - Math.exp((lat + 40) / 17)) : lat);
  }
  arcCache.set(key, p);
  return p;
}

function planeShape(kind: string): Path2D {
  const p = new Path2D();
  if (kind === "prop") {
    p.moveTo(1, 0); p.quadraticCurveTo(0.9, -0.16, 0.5, -0.16); p.lineTo(0.28, -0.16); p.lineTo(0.2, -1); p.lineTo(-0.08, -1); p.lineTo(-0.12, -0.16);
    p.lineTo(-0.7, -0.12); p.lineTo(-0.78, -0.42); p.lineTo(-0.95, -0.42); p.lineTo(-0.92, 0);
    p.lineTo(-0.95, 0.42); p.lineTo(-0.78, 0.42); p.lineTo(-0.7, 0.12); p.lineTo(-0.12, 0.16); p.lineTo(-0.08, 1); p.lineTo(0.2, 1); p.lineTo(0.28, 0.16); p.lineTo(0.5, 0.16); p.quadraticCurveTo(0.9, 0.16, 1, 0);
  } else if (kind === "sst") {
    p.moveTo(1.15, 0); p.lineTo(0.3, -0.12); p.lineTo(-0.75, -0.72); p.lineTo(-0.9, -0.7); p.lineTo(-0.8, -0.1); p.lineTo(-1, 0); p.lineTo(-0.8, 0.1); p.lineTo(-0.9, 0.7); p.lineTo(-0.75, 0.72); p.lineTo(0.3, 0.12);
  } else if (kind === "wing") {
    p.moveTo(0.95, 0); p.quadraticCurveTo(0.6, -0.3, 0.1, -0.4); p.lineTo(-0.7, -1.05); p.lineTo(-0.9, -1); p.lineTo(-0.55, -0.3); p.lineTo(-0.85, 0); p.lineTo(-0.55, 0.3); p.lineTo(-0.9, 1); p.lineTo(-0.7, 1.05); p.lineTo(0.1, 0.4); p.quadraticCurveTo(0.6, 0.3, 0.95, 0);
  } else {
    p.moveTo(1.05, 0); p.quadraticCurveTo(0.95, -0.15, 0.6, -0.15); p.lineTo(0.3, -0.15); p.lineTo(-0.3, -1); p.lineTo(-0.55, -1); p.lineTo(-0.22, -0.15);
    p.lineTo(-0.72, -0.12); p.lineTo(-0.95, -0.45); p.lineTo(-1.08, -0.45); p.lineTo(-0.98, 0);
    p.lineTo(-1.08, 0.45); p.lineTo(-0.95, 0.45); p.lineTo(-0.72, 0.12); p.lineTo(-0.22, 0.15); p.lineTo(-0.55, 1); p.lineTo(-0.3, 1); p.lineTo(0.3, 0.15); p.lineTo(0.6, 0.15); p.quadraticCurveTo(0.95, 0.15, 1.05, 0);
  }
  p.closePath();
  return p;
}
const SHAPES: Record<string, Path2D> = {};
const shapeOf = (kind: string) => (SHAPES[kind] ??= planeShape(kind));
const iconKind = (typeId: string) => {
  const k = PLANE[typeId]?.kind;
  return k === "piston" || k === "turboprop" || k === "electric" ? "prop" : k === "sst" ? "sst" : k === "hydrogen" ? "wing" : "jet";
};

function pattern(kind: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  if (kind === "paper") {
    c.width = c.height = 160;
    const x = c.getContext("2d")!;
    const img = x.createImageData(160, 160);
    let s = 12345;
    for (let i = 0; i < img.data.length; i += 4) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const v = s >>> 24;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v > 128 ? 90 : 255;
      img.data[i + 3] = (Math.abs(v - 128) / 128) * 26;
    }
    x.putImageData(img, 0, 0);
  } else if (kind === "crt") {
    c.width = 4;
    c.height = 3;
    const x = c.getContext("2d")!;
    x.fillStyle = "rgba(0,0,0,.22)";
    x.fillRect(0, 2, 4, 1);
  } else {
    c.width = c.height = 7;
    const x = c.getContext("2d")!;
    x.fillStyle = kind === "dots" ? "rgba(255,255,255,.1)" : "rgba(140,190,255,.09)";
    x.beginPath();
    x.arc(3.5, 3.5, kind === "dots" ? 1.5 : 0.8, 0, TAU);
    x.fill();
  }
  return c;
}
const PATTERNS: Record<string, HTMLCanvasElement> = {};

/** A contrail behind a plane of size 1 flying along +x: white at the plane, gone 4.5 lengths behind. */
function contrail(c: CanvasRenderingContext2D): CanvasGradient {
  const t = c.createLinearGradient(0, 0, -4.5, 0);
  t.addColorStop(0, "rgba(255,255,255,.75)");
  t.addColorStop(1, "rgba(255,255,255,0)");
  return t;
}

export interface MapHandlers {
  city: (i: number) => void;
  many: (list: number[]) => void;
  route: (id: number) => void;
  empty: () => void;
}
export interface MapState {
  g: Game | null;
  era: number;
  rivalsOn: boolean;
  /** Choosing a destination: where from, and which cities can be reached */
  pick: null | { from: number; ok: Set<number>; good?: Set<number> };
  sel: { city?: number; route?: number };
  labels: boolean;
  /** Speed of the planes: 0 when paused */
  speed: number;
  /** For the menu and the pictures: a slow drift */
  drift: boolean;
}

/** One step of a 32-bit hash (FNV-1a over whole numbers). */
const mix = (h: number, v: number) => Math.imul(h ^ (v | 0), 16777619);
const strHash = (t: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = mix(h, t.charCodeAt(i));
  return h;
};

export class WorldMap {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  base: HTMLCanvasElement;
  bctx: CanvasRenderingContext2D;
  /** The land, the grid and the rose round the view: the view as it was drawn (`lv`), and `lv.m` device pixels more on every side */
  private land: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  private lv = { x: 0, y: 0, k: 0, w: 0, h: 0, dpr: 0, m: 0, era: 0 };
  /** The era's layer over everything that stays on the screen: paper grain or scan lines, and the dark edges */
  private over: HTMLCanvasElement | null = null;
  private overKey = "";
  /** At most this many pictures a second (0: as many as the screen shows). The game sets it; the recorder does not. */
  fps = 0;
  /** No screen refreshes at all while nothing on the map moves (`wake()` starts them again). The game sets it; the recorder does not. */
  rests = false;
  private running = false;
  private idle = 0;
  /** The kept land may be moved, or stretched a little while zooming, instead of drawn again (the game; not the recorder). */
  quick = false;
  /** Something the map shows may have changed: compared with what is drawn before the next picture (see `sig`). */
  check = false;
  private sigVal = 0;
  private sigG: Game | null = null;
  private paced = -Infinity;
  private lastK = 0;
  private kAt = 0;
  private settled = true;
  private trail: CanvasGradient | null = null;
  w = 0;
  h = 0;
  dpr = 1;
  /** Camera: the world point in the middle of the view, and pixels per world width */
  x = 0.52;
  y = yOf(30);
  k = 1000;
  dirty = true;
  state: MapState = { g: null, era: 1, rivalsOn: false, pick: null, sel: {}, labels: true, speed: 0, drift: false };
  handlers: MapHandlers | null = null;
  hover = -1;
  private pointers = new Map<number, { x: number; y: number }>();
  private drag: null | { x: number; y: number; moved: number; t: number } = null;
  private pinch: null | { d: number; k: number } = null;
  private vx = 0;
  private vy = 0;
  private lastMove = 0;
  private anim: null | { x0: number; y0: number; k0: number; x1: number; y1: number; k1: number; t0: number; dur: number } = null;
  private tPlanes = 0;
  private lastFrame = 0;
  private raf = 0;
  private ro: ResizeObserver;
  private labelW = new Map<string, number>();
  /** Space the panels cover: the map centres things in what is left */
  inset = { left: 0, right: 0, top: 0, bottom: 0 };
  frames = 0;

  constructor(canvas: HTMLCanvasElement) {
    paths();
    if (!landPath)
      void landReady.then(() => {
        paths();
        this.lv.k = 0;
        this.dirty = true;
        this.wake();
      });
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.base = document.createElement("canvas");
    this.bctx = this.base.getContext("2d")!;
    this.land = document.createElement("canvas");
    this.lctx = this.land.getContext("2d")!;
    this.ro = new ResizeObserver(() => {
      this.resize();
      this.wake();
    });
    this.ro.observe(canvas);
    this.resize();
    this.k = this.minK() * 1.15;
    canvas.addEventListener("pointerdown", this.down);
    canvas.addEventListener("pointermove", this.move);
    canvas.addEventListener("pointerup", this.up);
    canvas.addEventListener("pointercancel", this.up);
    canvas.addEventListener("pointerleave", () => this.setHover(-1));
    canvas.addEventListener("wheel", this.wheel, { passive: false });
    // A tap on a city opens a panel; the click a phone sends after the touch must not press a button of that panel.
    const noClick = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };
    canvas.addEventListener("touchstart", noClick, { passive: false });
    canvas.addEventListener("touchend", noClick, { passive: false });
    document.fonts?.addEventListener?.("loadingdone", this.fontsIn);
    this.wake();
  }
  private loop = (t: number): void => {
    this.idle = this.frame(t) ? 0 : this.idle + 1;
    if (!this.rests || this.idle < 20) this.raf = requestAnimationFrame(this.loop);
    else this.running = false;
  };
  /** Something may move or change: draw again from the next screen refresh. */
  wake(): void {
    this.idle = 0;
    if (this.running) return;
    this.running = true;
    this.lastFrame = 0;
    this.raf = requestAnimationFrame(this.loop);
  }
  destroy(): void {
    cancelAnimationFrame(this.raf);
    this.running = false;
    this.rests = true;
    this.ro.disconnect();
    document.fonts?.removeEventListener?.("loadingdone", this.fontsIn);
  }
  /** A font arrived: names were measured and drawn with a stand-in until now. */
  private fontsIn = (): void => {
    this.labelW.clear();
    this.lv.k = 0;
    this.dirty = true;
    this.wake();
  };

  resize(): void {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(50, Math.round(r.width)), h = Math.max(50, Math.round(r.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    for (const c of [this.canvas, this.base]) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    this.clamp();
    this.dirty = true;
  }

  minK(): number {
    return Math.max(this.w, (this.h * 0.6) / WORLD_H);
  }
  maxK(): number {
    return Math.max(this.minK() * 2, 9000);
  }
  private clamp(): void {
    this.k = Math.max(this.minK(), Math.min(this.maxK(), this.k));
    this.x = ((this.x % 1) + 1) % 1;
    const half = this.h / 2 / this.k;
    const lo = TOP + half - (this.inset.top + 20) / this.k, hi = BOTTOM - half + (this.inset.bottom + 20) / this.k;
    if (lo > hi) this.y = (TOP + BOTTOM) / 2 + (this.inset.bottom - this.inset.top) / 2 / this.k;
    else this.y = Math.max(lo, Math.min(hi, this.y));
  }

  /** Screen position of a world point, taking the copy of the world nearest to the view. */
  sx(wx: number): number {
    let d = wx - this.x;
    d -= Math.round(d);
    return d * this.k + this.w / 2;
  }
  sy(wy: number): number {
    return (wy - this.y) * this.k + this.h / 2;
  }

  /** Fly to a place. The point lands in the middle of the part of the map no panel covers. */
  flyTo(lon: number, lat: number, zoom?: number, jump = false): void {
    const k1 = zoom ? Math.max(this.minK(), Math.min(this.maxK(), this.minK() * zoom)) : this.k;
    const ox = (this.inset.right - this.inset.left) / 2 / k1, oy = (this.inset.bottom - this.inset.top) / 2 / k1;
    let x1 = xOf(lon) + ox;
    const y1 = yOf(lat) + oy;
    let d = x1 - this.x;
    d -= Math.round(d);
    x1 = this.x + d;
    if (jump) {
      this.x = x1;
      this.y = y1;
      this.k = k1;
      this.clamp();
      this.dirty = true;
      this.wake();
      return;
    }
    this.anim = { x0: this.x, y0: this.y, k0: this.k, x1, y1, k1, t0: performance.now(), dur: 520 };
    this.wake();
  }
  /** The part of the map no panel covers, less a margin for labels (smaller on a small screen). */
  private free(mx: number, my: number): [number, number] {
    const fw = this.w - this.inset.left - this.inset.right, fh = this.h - this.inset.top - this.inset.bottom;
    return [Math.max(60, fw - Math.min(mx, fw * 0.3)), Math.max(50, fh - Math.min(my, fh * 0.4))];
  }
  /** Show two cities at once. */
  fit(a: number, b: number): void {
    const p = arc(a, b);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
    }
    const [fw, fh] = this.free(70, 90);
    const k1 = Math.max(this.minK(), Math.min(this.maxK(), Math.min(fw / Math.max(0.01, x1 - x0), fh / Math.max(0.01, y1 - y0))));
    const cx = (x0 + x1) / 2 + (this.inset.right - this.inset.left) / 2 / k1, cy = (y0 + y1) / 2 + (this.inset.bottom - this.inset.top) / 2 / k1;
    let d = cx - this.x;
    d -= Math.round(d);
    this.anim = { x0: this.x, y0: this.y, k0: this.k, x1: this.x + d, y1: cy, k1, t0: performance.now(), dur: 520 };
    this.wake();
  }
  /** Show a group of cities: the first is kept in view, the others as far as the zoom allows. */
  fitCities(list: number[]): void {
    if (!list.length) return;
    const x0c = cityXY[list[0]][0];
    let x0 = 0, x1 = 0, y0 = cityXY[list[0]][1], y1 = y0;
    for (const i of list) {
      let d = cityXY[i][0] - x0c;
      d -= Math.round(d);
      x0 = Math.min(x0, d); x1 = Math.max(x1, d); y0 = Math.min(y0, cityXY[i][1]); y1 = Math.max(y1, cityXY[i][1]);
    }
    const [fw, fh] = this.free(80, 120);
    const k1 = Math.max(this.minK(), Math.min(this.maxK() * 0.6, Math.min(fw / Math.max(0.02, x1 - x0), fh / Math.max(0.02, y1 - y0))));
    const cx = x0c + (x0 + x1) / 2 + (this.inset.right - this.inset.left) / 2 / k1, cy = (y0 + y1) / 2 + (this.inset.bottom - this.inset.top) / 2 / k1;
    let d = cx - this.x;
    d -= Math.round(d);
    this.anim = { x0: this.x, y0: this.y, k0: this.k, x1: this.x + d, y1: cy, k1, t0: performance.now(), dur: 520 };
    this.wake();
  }
  zoomBy(f: number, px = this.w / 2, py = this.h / 2): void {
    const k1 = Math.max(this.minK(), Math.min(this.maxK(), this.k * f));
    const wx = this.x + (px - this.w / 2) / this.k, wy = this.y + (py - this.h / 2) / this.k;
    this.k = k1;
    this.x = wx - (px - this.w / 2) / k1;
    this.y = wy - (py - this.h / 2) / k1;
    this.clamp();
    this.dirty = true;
    this.wake();
  }

  // ---------- Input ----------
  private pos(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  private down = (e: PointerEvent): void => {
    this.wake();
    const p = this.pos(e);
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {}
    this.pointers.set(e.pointerId, p);
    this.anim = null;
    this.vx = this.vy = 0;
    if (this.pointers.size === 1) this.drag = { x: p.x, y: p.y, moved: 0, t: performance.now() };
    else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: this.k };
      if (this.drag) this.drag.moved = 99;
    }
  };
  private move = (e: PointerEvent): void => {
    this.wake();
    const p = this.pos(e);
    const old = this.pointers.get(e.pointerId);
    if (!old) {
      if (e.pointerType === "mouse") this.setHover(this.cityAt(p.x, p.y, 14)[0] ?? -1);
      return;
    }
    if (this.pointers.size >= 2 && this.pinch) {
      this.pointers.set(e.pointerId, p);
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (this.pinch.d > 10) this.zoomBy((this.pinch.k * (d / this.pinch.d)) / this.k, mx, my);
      return;
    }
    const dx = p.x - old.x, dy = p.y - old.y;
    this.pointers.set(e.pointerId, p);
    if (this.drag) {
      this.drag.moved += Math.abs(dx) + Math.abs(dy);
      if (this.drag.moved > 6) {
        this.x -= dx / this.k;
        this.y -= dy / this.k;
        const now = performance.now();
        const dt = Math.max(1, now - this.lastMove);
        this.lastMove = now;
        this.vx = this.vx * 0.5 + (dx / dt) * 0.5;
        this.vy = this.vy * 0.5 + (dy / dt) * 0.5;
        this.clamp();
        this.dirty = true;
      }
    }
  };
  private up = (e: PointerEvent): void => {
    this.wake();
    const had = this.pointers.has(e.pointerId);
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (!had) return;
    if (this.pointers.size === 0 && this.drag) {
      const d = this.drag;
      this.drag = null;
      if (d.moved <= 6 && performance.now() - d.t < 700 && e.type === "pointerup") {
        this.vx = this.vy = 0;
        this.tap(d.x, d.y, e.pointerType === "mouse" ? 12 : 22);
      } else if (performance.now() - this.lastMove > 80) this.vx = this.vy = 0;
    } else if (this.pointers.size === 1) {
      const p = [...this.pointers.values()][0];
      this.drag = { x: p.x, y: p.y, moved: 99, t: 0 };
    }
  };
  private wheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.wake();
    const p = this.pos(e);
    this.anim = null;
    this.zoomBy(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0022), p.x, p.y);
  };
  private setHover(i: number): void {
    if (i !== this.hover) {
      this.hover = i;
      this.dirty = true;
      this.wake();
      this.canvas.style.cursor = i >= 0 ? "pointer" : "";
    }
  }

  /** Cities near a point of the screen, nearest first. */
  cityAt(px: number, py: number, radius: number): number[] {
    const out: [number, number][] = [];
    const pick = this.state.pick;
    for (let i = 0; i < CITIES.length; i++) {
      if (pick && !pick.ok.has(i) && i !== pick.from) continue;
      const d = Math.hypot(this.sx(cityXY[i][0]) - px, this.sy(cityXY[i][1]) - py);
      if (d <= radius) out.push([d, i]);
    }
    out.sort((a, b) => a[0] - b[0]);
    return out.map((o) => o[1]);
  }
  private tap(px: number, py: number, radius: number): void {
    const h = this.handlers;
    if (!h) return;
    const near = this.cityAt(px, py, radius);
    if (near.length === 1) return h.city(near[0]);
    if (near.length > 1) {
      // Clearly on one of them? Otherwise ask.
      const d0 = Math.hypot(this.sx(cityXY[near[0]][0]) - px, this.sy(cityXY[near[0]][1]) - py);
      const d1 = Math.hypot(this.sx(cityXY[near[1]][0]) - px, this.sy(cityXY[near[1]][1]) - py);
      if (d0 < 7 && d1 > d0 * 2.2) return h.city(near[0]);
      return h.many(near.slice(0, 6));
    }
    const g = this.state.g;
    if (g && !this.state.pick) {
      let best = -1, bd = radius * 0.8;
      for (const r of g.airlines[0].routes) {
        const d = this.arcDist(arc(r.a, r.b), px, py);
        if (d < bd) {
          bd = d;
          best = r.id;
        }
      }
      if (best >= 0) return h.route(best);
    }
    h.empty();
  }
  private arcShift(p: Float32Array): number {
    const mid = p[(p.length >> 2) * 2];
    return -Math.round(mid - this.x);
  }
  private arcDist(p: Float32Array, px: number, py: number): number {
    const sh = this.arcShift(p);
    let best = 1e9;
    for (let i = 0; i < p.length - 2; i += 2) {
      const x1 = (p[i] + sh - this.x) * this.k + this.w / 2, y1 = this.sy(p[i + 1]);
      const x2 = (p[i + 2] + sh - this.x) * this.k + this.w / 2, y2 = this.sy(p[i + 3]);
      const dx = x2 - x1, dy = y2 - y1;
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(px - x1 - t * dx, py - y1 - t * dy));
    }
    return best;
  }

  // ---------- Drawing ----------
  /** One screen refresh. Says whether anything is going on (false: the map could rest). */
  private frame(now: number): boolean {
    // With a cap, some refreshes are left out (a 120 Hz phone draws every second one at 60).
    const p = pace(now, this.paced, this.fps);
    if (!p.draw) return true;
    this.paced = p.last;
    const dt = Math.min(100, now - (this.lastFrame || now));
    this.lastFrame = now;
    if (this.w < 60) return false;
    const coasting = !this.drag && (Math.abs(this.vx) > 0.02 || Math.abs(this.vy) > 0.02);
    if (this.anim) {
      const a = this.anim;
      const t = Math.min(1, (now - a.t0) / a.dur);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      this.x = a.x0 + (a.x1 - a.x0) * e;
      this.y = a.y0 + (a.y1 - a.y0) * e;
      this.k = Math.exp(Math.log(a.k0) + (Math.log(a.k1) - Math.log(a.k0)) * e);
      if (t >= 1) this.anim = null;
      this.clamp();
      this.dirty = true;
    } else if (coasting) {
      this.x -= (this.vx * dt) / this.k;
      this.y -= (this.vy * dt) / this.k;
      const f = Math.pow(0.994, dt);
      this.vx *= f;
      this.vy *= f;
      this.clamp();
      this.dirty = true;
    } else if (this.state.drift && !this.drag) {
      this.x += dt * 0.0000035;
      this.clamp();
      this.dirty = true;
    }
    this.tPlanes += dt * this.state.speed;
    if (this.k !== this.lastK) {
      this.lastK = this.k;
      this.kAt = now;
    }
    this.settled = now - this.kAt > 160;
    if (this.check) {
      this.check = false;
      const s = this.sig();
      if (s !== this.sigVal || this.state.g !== this.sigG) {
        this.sigVal = s;
        this.sigG = this.state.g;
        this.dirty = true;
      }
    }
    // A zoom has come to rest on a stretched picture of the land: draw it sharp again.
    if (this.lv.k && this.lv.k !== this.k && this.settled) this.dirty = true;
    const moving = this.state.speed > 0 && !!this.state.g;
    const busy = moving || coasting || !!this.anim || this.state.drift || this.pointers.size > 0 || (this.lv.k > 0 && this.lv.k !== this.k);
    if (!this.dirty && !moving) return busy;
    if (this.dirty) {
      this.drawBase();
      this.dirty = false;
    }
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.base, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawPlanes(c);
    this.frames++;
    return true;
  }

  /** All the base picture depends on, besides the camera and the size, as one number. */
  private sig(): number {
    const s = this.state, g = s.g;
    let h = 0x811c9dc5;
    h = mix(h, s.era);
    h = mix(h, s.labels ? 1 : 0);
    h = mix(h, s.rivalsOn ? 1 : 0);
    h = mix(h, s.sel.city ?? -1);
    h = mix(h, s.sel.route ?? -1);
    h = mix(h, this.hover);
    h = mix(h, getLang() === "de" ? 1 : 0);
    if (s.pick) {
      h = mix(h, s.pick.from);
      h = mix(h, s.pick.ok.size);
      for (const i of s.pick.ok) h = mix(h, i);
      h = mix(h, s.pick.good ? s.pick.good.size : -1);
      if (s.pick.good) for (const i of s.pick.good) h = mix(h, i);
    } else h = mix(h, -2);
    if (g) {
      h = mix(h, yearOf(g.week));
      const me = g.airlines[0];
      for (const b of me.bases) h = mix(h, b);
      h = mix(h, -3);
      for (const r of me.routes) {
        h = mix(h, r.id);
        h = mix(h, r.a);
        h = mix(h, r.b);
        h = mix(h, r.last.legs);
      }
      h = mix(h, -4);
      for (const p of me.planes) {
        if (!p.jobs.length) continue;
        h = mix(h, p.id);
        h = mix(h, p.fr ? 1 : 0);
        for (const j of p.jobs) h = mix(h, j.r);
      }
      if (s.rivalsOn) {
        for (const al of g.airlines) {
          if (al.id === 0) continue;
          h = mix(h, al.alive ? 1 : 0);
          h = mix(h, strHash(al.color));
          for (const r of al.routes) {
            h = mix(h, r.a * 1000 + r.b);
            h = mix(h, r.last.legs > 0 ? 1 : 0);
          }
          h = mix(h, -5);
        }
      }
    }
    return h;
  }

  private copies(margin = 0): number[] {
    // Which copies of the world are in view (and `margin` pixels beside it).
    const out: number[] = [];
    const half = (this.w / 2 + margin) / this.k;
    for (let n = Math.floor(this.x - half - 0.06); n <= Math.floor(this.x + half + 0.06); n++) out.push(n);
    return out;
  }

  private drawBase(): void {
    const c = this.bctx, L = themeOf(this.state.era).map, dpr = this.dpr;
    const g = this.state.g;
    this.placeLand(c);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!landPath) return this.drawOver(c, L);
    c.lineJoin = "round";

    if (g) {
      const me = g.airlines[0];
      if (this.state.rivalsOn) {
        for (const al of g.airlines) {
          if (al.id === 0 || !al.alive) continue;
          c.strokeStyle = al.color;
          c.globalAlpha = 0.6;
          c.lineWidth = 1.2;
          c.setLineDash([]);
          c.beginPath();
          for (const r of al.routes) this.arcPath(c, arc(r.a, r.b));
          c.stroke();
        }
        c.globalAlpha = 1;
      }
      this.drawRoutes(c, L, me);
    }
    this.drawCities(c, L);
    c.setLineDash([]);

    // The look of the era on top.
    this.drawOver(c, L);
  }

  /** Puts the kept picture of the land under the view, drawing it again when it does not fit the camera any more. */
  private placeLand(c: CanvasRenderingContext2D): void {
    const lv = this.lv, k = this.k, dpr = this.dpr;
    const bw = this.base.width, bh = this.base.height;
    let ok = lv.k > 0 && lv.era === this.state.era && lv.dpr === dpr && lv.w === this.w && lv.h === this.h;
    let s = 1, ox = 0, oy = 0;
    if (ok) {
      let d = lv.x - this.x;
      d -= Math.round(d);
      s = k / lv.k;
      const exact = s === 1 && d === 0 && lv.y === this.y;
      ox = d * k * dpr - lv.m * s + (this.w / 2) * dpr * (1 - s);
      oy = (lv.y - this.y) * k * dpr - lv.m * s + (this.h / 2) * dpr * (1 - s);
      if (!exact) {
        // Moved: only for the game, and only while the picture still covers the screen. Stretched: only while the zoom moves, and not much.
        if (!this.quick || (s !== 1 && (this.settled || s < 0.8 || s > 1.25))) ok = false;
        else if (ox > -1 || oy > -1 || ox + this.land.width * s < bw + 1 || oy + this.land.height * s < bh + 1) ok = false;
      }
    }
    if (!ok) {
      this.drawLand();
      s = 1;
      ox = oy = -lv.m;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (s === 1) c.drawImage(this.land, Math.round(ox), Math.round(oy));
    else c.drawImage(this.land, ox, oy, this.land.width * s, this.land.height * s);
  }

  /** The picture of the land: the sea and its grid, the land and the rose, as the view would show them, and more on every side. */
  private drawLand(): void {
    const c = this.lctx, L = themeOf(this.state.era).map, w = this.w, h = this.h, k = this.k, dpr = this.dpr;
    // In device pixels; none for the recorder, whose camera never stops moving.
    const m = this.quick ? Math.round(Math.min(128, Math.max(w, h) * 0.15) * dpr) : 0;
    const pw = this.base.width + 2 * m, ph = this.base.height + 2 * m;
    if (this.land.width !== pw || this.land.height !== ph) {
      this.land.width = pw;
      this.land.height = ph;
    }
    Object.assign(this.lv, { x: this.x, y: this.y, k, w, h, dpr, m, era: this.state.era });
    const mc = m / dpr;
    c.setTransform(dpr, 0, 0, dpr, m, m);
    // The sea, shaded from the top of the view to its bottom (and plain beyond).
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, L.sea);
    grad.addColorStop(1, L.sea2);
    c.fillStyle = grad;
    c.fillRect(-mc, -mc, w + 2 * mc, h + 2 * mc);
    if (L.fx === "dots" || L.fx === "glass") {
      c.fillStyle = c.createPattern((PATTERNS[L.fx] ??= pattern(L.fx)), "repeat")!;
      c.fillRect(-mc, -mc, w + 2 * mc, h + 2 * mc);
    }
    // Lines of latitude and longitude.
    c.strokeStyle = L.grid;
    c.lineWidth = 1;
    c.beginPath();
    const stepLon = k > 2600 ? 10 : 30;
    for (let lon = -180; lon < 180; lon += stepLon) {
      for (const n of this.copies(mc)) {
        const x = Math.round((xOf(lon) + n - this.x) * k + w / 2) + 0.5;
        if (x < -mc || x > w + mc) continue;
        c.moveTo(x, -mc);
        c.lineTo(x, h + mc);
      }
    }
    for (let lat = -40; lat <= 80; lat += k > 2600 ? 10 : 20) {
      const y = Math.round(this.sy(yOf(lat))) + 0.5;
      c.moveTo(-mc, y);
      c.lineTo(w + mc, y);
    }
    c.stroke();

    if (!landPath) return;
    // Land.
    for (const n of this.copies(mc)) {
      const tx = ((n - this.x) * k + w / 2) * dpr + m, ty = (-this.y * k + h / 2) * dpr + m;
      c.setTransform(k * dpr, 0, 0, k * dpr, tx, ty);
      if (L.fx === "paper" || L.fx === "dots") {
        c.strokeStyle = L.fx === "paper" ? "rgba(60,90,90,.28)" : "rgba(255,255,255,.2)";
        c.lineWidth = 7 / k;
        c.lineJoin = "round";
        c.stroke(landPath!);
      }
      if (L.glow) {
        c.strokeStyle = L.coast;
        c.globalAlpha = 0.16;
        c.lineWidth = 6 / k;
        c.stroke(landPath!);
        c.globalAlpha = 1;
      }
      c.fillStyle = L.land;
      c.fill(landPath!);
      c.strokeStyle = L.border;
      c.lineWidth = 0.8 / k;
      c.stroke(borderPath!);
      c.strokeStyle = L.coast;
      c.lineWidth = L.coastW / k;
      c.lineJoin = "round";
      c.stroke(landPath!);
    }
    c.setTransform(dpr, 0, 0, dpr, m, m);

    if (L.fx === "paper") this.rose(c, L, mc);
  }

  /** The era's layer over the whole view, kept as a picture: it only changes with the era and the size. */
  private drawOver(c: CanvasRenderingContext2D, L: MapLook): void {
    const grain = L.fx === "paper" || L.fx === "crt", edge = L.vignette !== "rgba(0,0,0,0)";
    if (!grain && !edge) return;
    const w = this.w, h = this.h, dpr = this.dpr;
    const key = `${this.state.era}|${w}|${h}|${dpr}`;
    const o = (this.over ??= document.createElement("canvas"));
    if (key !== this.overKey) {
      this.overKey = key;
      o.width = this.base.width;
      o.height = this.base.height;
      const x = o.getContext("2d")!;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (grain) {
        x.fillStyle = x.createPattern((PATTERNS[L.fx] ??= pattern(L.fx)), "repeat")!;
        x.fillRect(0, 0, w, h);
      }
      if (edge) {
        const v = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.max(w, h) * 0.75);
        v.addColorStop(0, "rgba(0,0,0,0)");
        v.addColorStop(1, L.vignette);
        x.fillStyle = v;
        x.fillRect(0, 0, w, h);
      }
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(o, 0, 0);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private rose(c: CanvasRenderingContext2D, L: MapLook, margin = 0): void {
    // A compass rose in the South Pacific, as on old charts.
    for (const n of this.copies(margin)) {
      const x = (xOf(-128) + n - this.x) * this.k + this.w / 2, y = this.sy(yOf(-36));
      const r = Math.max(16, this.k * 0.022);
      if (x < -margin - r * 2 || x > this.w + margin + r * 2) continue;
      c.save();
      c.translate(x, y);
      c.strokeStyle = L.coast;
      c.fillStyle = L.coast;
      c.globalAlpha = 0.5;
      c.lineWidth = 1;
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.arc(0, 0, r * 0.72, 0, TAU);
      c.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4, len = i % 2 ? r * 0.7 : r * 1.35;
        c.beginPath();
        c.moveTo(Math.cos(a) * len, Math.sin(a) * len);
        c.lineTo(Math.cos(a + 0.5) * r * 0.2, Math.sin(a + 0.5) * r * 0.2);
        c.lineTo(Math.cos(a - 0.5) * r * 0.2, Math.sin(a - 0.5) * r * 0.2);
        c.closePath();
        if (i % 2) c.stroke();
        else c.fill();
      }
      c.font = `${Math.round(r * 0.5)}px ${L.labelFont}`;
      c.textAlign = "center";
      c.fillText("N", 0, -r * 1.5);
      c.restore();
    }
  }

  /** Add an arc to the current path, in every copy of the world that is in view. */
  private arcPath(c: CanvasRenderingContext2D, p: Float32Array): void {
    const sh = this.arcShift(p);
    for (const s of [sh, sh - 1, sh + 1]) {
      const xa = (p[0] + s - this.x) * this.k + this.w / 2, xb = (p[p.length - 2] + s - this.x) * this.k + this.w / 2;
      if (Math.max(xa, xb) < -40 || Math.min(xa, xb) > this.w + 40) continue;
      for (let i = 0; i < p.length; i += 2) {
        const x = (p[i] + s - this.x) * this.k + this.w / 2, y = this.sy(p[i + 1]);
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
    }
  }

  private drawRoutes(c: CanvasRenderingContext2D, L: MapLook, me: Airline): void {
    const sel = this.state.sel.route;
    const zoomW = Math.min(1.5, Math.max(0.8, this.k / this.minK() / 2.2));
    c.lineCap = "round";
    c.lineJoin = "round";
    const served = new Set<number>();
    for (const p of me.planes) for (const j of p.jobs) served.add(j.r);
    // A big network would paint the map solid: its lines get thinner and its glow fainter.
    const thin = served.size > 14 ? Math.max(0.42, Math.sqrt(14 / served.size)) : 1;
    const pass = (glow: boolean) => {
      for (const r of me.routes) {
        const flying = r.last.legs > 0 || served.has(r.id);
        const isSel = r.id === sel;
        if (glow && !flying && !isSel) continue;
        const wd = flying || isSel ? (L.routeW + Math.min(2, (r.last.legs || 0) / 28)) * zoomW * (isSel ? 1.7 : thin) : 1;
        c.beginPath();
        this.arcPath(c, arc(r.a, r.b));
        if (glow) {
          c.globalAlpha = isSel ? 0.3 : 0.22 * thin * thin;
          c.lineWidth = wd + L.glow * (isSel ? 1 : thin);
          c.setLineDash([]);
        } else {
          c.globalAlpha = flying || isSel ? (isSel ? 1 : 0.55 + 0.45 * thin) : 0.4;
          c.lineWidth = wd;
          c.setLineDash(flying ? L.dash : [2, 6]);
        }
        c.strokeStyle = L.route;
        c.stroke();
        if (!glow && isSel) {
          c.setLineDash([]);
          c.globalAlpha = 0.9;
          c.lineWidth = Math.max(1, wd * 0.3);
          c.strokeStyle = L.cityRing;
          c.stroke();
        }
      }
    };
    if (L.glow) pass(true);
    pass(false);
    // Freight: a second, dotted line in the city colour on routes that freighters fly.
    const fr = new Set<number>();
    for (const p of me.planes) if (p.fr) for (const j of p.jobs) fr.add(j.r);
    if (fr.size) {
      c.setLineDash([1, 7 * zoomW]);
      c.lineCap = "round";
      c.globalAlpha = 0.95;
      c.strokeStyle = L.cityRing;
      for (const r of me.routes) {
        if (!fr.has(r.id)) continue;
        c.lineWidth = (L.routeW + 1.5) * zoomW;
        c.beginPath();
        this.arcPath(c, arc(r.a, r.b));
        c.stroke();
      }
      c.setLineDash([]);
    }
    c.globalAlpha = 1;
    c.setLineDash([]);
  }

  private drawCities(c: CanvasRenderingContext2D, L: MapLook): void {
    const g = this.state.g;
    const year = g ? yearOf(g.week) : 1955;
    const me = g?.airlines[0];
    const served = new Set<number>();
    if (me) for (const r of me.routes) served.add(r.a), served.add(r.b);
    const pick = this.state.pick;
    const z = this.k / this.minK();
    const de = getLang() === "de";
    interface Dot { i: number; x: number; y: number; r: number; pr: number; cls: number }
    const dots: Dot[] = [];
    for (let i = 0; i < CITIES.length; i++) {
      const x = this.sx(cityXY[i][0]), y = this.sy(cityXY[i][1]);
      if (x < -60 || x > this.w + 60 || y < -30 || y > this.h + 30) continue;
      const cls = airportClass(CITIES[i], year);
      const isHub = !!me && me.bases.includes(i);
      let pr = cls * 10 + CITIES[i].pop[1] * 0.2;
      if (served.has(i)) pr += 60;
      if (isHub) pr += 200;
      if (pick && pick.ok.has(i)) pr += 40;
      if (i === this.state.sel.city || i === this.hover || (pick && pick.from === i)) pr += 1000;
      const r = (1.6 + cls * 0.55) * Math.min(1.7, 0.75 + z * 0.14) + (served.has(i) ? 0.8 : 0);
      dots.push({ i, x, y, r, pr, cls });
    }
    dots.sort((a, b) => a.pr - b.pr);
    for (const d of dots) {
      const dim = pick && !pick.ok.has(d.i) && d.i !== pick.from;
      c.globalAlpha = dim ? 0.25 : 1;
      const isHub = !!me && me.bases.includes(d.i);
      if (pick && pick.ok.has(d.i)) {
        // A thick green ring: the planners expect a free plane to earn money there.
        const good = !!pick.good && pick.good.has(d.i);
        c.beginPath();
        c.arc(d.x, d.y, d.r + 5, 0, TAU);
        if (good) {
          c.fillStyle = "#2fae6640";
          c.fill();
        }
        c.strokeStyle = good ? "#2fae66" : L.route;
        c.lineWidth = good ? 3.5 : pick.good ? 1.5 : 2;
        c.stroke();
      }
      if (d.i === this.state.sel.city || (pick && pick.from === d.i)) {
        c.beginPath();
        c.arc(d.x, d.y, d.r + 7, 0, TAU);
        c.strokeStyle = L.label;
        c.lineWidth = 2;
        c.setLineDash([3, 3]);
        c.stroke();
        c.setLineDash([]);
      }
      if (L.fx === "glass" || L.fx === "crt") {
        c.beginPath();
        c.arc(d.x, d.y, d.r * 2.6, 0, TAU);
        c.fillStyle = L.city;
        c.globalAlpha = (dim ? 0.25 : 1) * 0.14;
        c.fill();
        c.globalAlpha = dim ? 0.25 : 1;
      }
      c.beginPath();
      if (isHub) {
        const R = d.r + 3.5;
        for (let j = 0; j < 10; j++) {
          const a = -Math.PI / 2 + (j * Math.PI) / 5, rr = j % 2 ? R * 0.48 : R;
          c.lineTo(d.x + Math.cos(a) * rr, d.y + Math.sin(a) * rr);
        }
        c.closePath();
      } else c.arc(d.x, d.y, d.r, 0, TAU);
      c.fillStyle = served.has(d.i) || isHub ? L.route : L.city;
      c.fill();
      c.lineWidth = 1.3;
      c.strokeStyle = L.cityRing;
      c.stroke();
    }
    c.globalAlpha = 1;
    if (!this.state.labels) return;
    // Labels: the most important first, none on top of another.
    dots.sort((a, b) => b.pr - a.pr);
    const size = Math.round(Math.max(11, Math.min(14, 10 + z * 0.9)));
    c.font = `${L.labelCaps ? "" : "600 "}${size}px ${L.labelFont}`;
    c.textBaseline = "middle";
    const boxes: number[][] = [];
    const limit = z < 1.3 ? 3.2 : z < 2 ? 2.6 : z < 3 ? 1.9 : z < 4.5 ? 1 : 0;
    const maxLabels = Math.round((this.w * this.h) / 9000);
    let n = 0;
    for (const d of dots) {
      if (d.pr < 60 && (d.cls <= limit || n >= maxLabels)) continue;
      if (pick && !pick.ok.has(d.i) && d.i !== pick.from && d.pr < 1000) continue;
      const raw = de ? CITIES[d.i].de : CITIES[d.i].name;
      const name = L.labelCaps ? raw.toUpperCase() : raw;
      const key = c.font + name;
      let tw = this.labelW.get(key);
      if (tw === undefined) this.labelW.set(key, (tw = c.measureText(name).width));
      const gap = d.r + 4;
      const spots = [[d.x + gap, d.y - size / 2 - 1], [d.x - gap - tw, d.y - size / 2 - 1], [d.x - tw / 2, d.y - gap - size], [d.x - tw / 2, d.y + gap - 2]];
      for (let s = 0; s < spots.length; s++) {
        const bx = spots[s][0] - 2, by = spots[s][1] - 1, bw = tw + 4, bh = size + 4;
        if (d.pr < 1000 && (bx < 2 || bx + bw > this.w - 2)) continue;
        let hit = false;
        for (const b of boxes) if (bx < b[0] + b[2] && bx + bw > b[0] && by < b[1] + b[3] && by + bh > b[1]) { hit = true; break; }
        if (hit && d.pr < 1000) continue;
        boxes.push([bx, by, bw, bh]);
        c.lineWidth = 3.5;
        c.lineJoin = "round";
        c.strokeStyle = L.halo;
        c.strokeText(name, spots[s][0], spots[s][1] + size / 2 + 1);
        c.fillStyle = L.label;
        c.fillText(name, spots[s][0], spots[s][1] + size / 2 + 1);
        n++;
        break;
      }
    }
  }

  private drawPlanes(c: CanvasRenderingContext2D): void {
    const g = this.state.g;
    if (!g) return;
    const L = themeOf(this.state.era).map;
    const me = g.airlines[0];
    const z = this.k / this.minK();
    const size = Math.max(6, Math.min(12, 5 + z * 1.6));
    const trail = (this.trail ??= contrail(c));
    const typeOn = new Map<number, string>();
    for (const p of me.planes) for (const j of p.jobs) if (!typeOn.has(j.r) || PLANE[p.t].seats > PLANE[typeOn.get(j.r)!].seats) typeOn.set(j.r, p.t);
    const one = (r: Route, n: number, kind: string, fill: string, edge: string, sz: number) => {
      const p = arc(r.a, r.b);
      const sh = this.arcShift(p);
      const segs = p.length / 2 - 1;
      const dur = 5200 + r.dist * 1.6;
      for (let i = 0; i < n; i++) {
        let u = (this.tPlanes / dur + i / n + (r.id * 0.37) % 1) % 2;
        const back = u > 1;
        if (back) u = 2 - u;
        const f = u * segs, i0 = Math.min(segs - 1, Math.floor(f)), t = f - i0;
        const wx = p[i0 * 2] + (p[i0 * 2 + 2] - p[i0 * 2]) * t + sh, wy = p[i0 * 2 + 1] + (p[i0 * 2 + 3] - p[i0 * 2 + 1]) * t;
        const x = (wx - this.x) * this.k + this.w / 2, y = this.sy(wy);
        if (x < -30 || x > this.w + 30 || y < -30 || y > this.h + 30) continue;
        let ang = Math.atan2(p[i0 * 2 + 3] - p[i0 * 2 + 1], p[i0 * 2 + 2] - p[i0 * 2]);
        if (back) ang += Math.PI;
        if (kind === "dot") {
          // Added to the airline's path, filled once for all its planes.
          c.moveTo(x + sz, y);
          c.arc(x, y, sz, 0, TAU);
          continue;
        }
        c.save();
        c.translate(x, y);
        c.rotate(ang);
        c.scale(sz, sz);
        // The contrail: one gradient along the plane's own axis serves every plane.
        if (kind !== "prop") {
          c.strokeStyle = trail;
          c.lineWidth = Math.max(1.5, sz * 0.22) / sz;
          c.beginPath();
          c.moveTo(-0.8, 0);
          c.lineTo(-4.5, 0);
          c.stroke();
        }
        c.lineWidth = 2.4 / sz;
        c.lineJoin = "round";
        c.strokeStyle = edge;
        c.stroke(shapeOf(kind));
        c.fillStyle = fill;
        c.fill(shapeOf(kind));
        c.restore();
      }
    };
    if (this.state.rivalsOn) {
      let count = 0;
      for (const al of g.airlines) {
        if (al.id === 0 || !al.alive) continue;
        c.beginPath();
        for (const r of al.routes) {
          if (r.last.legs <= 0 || count++ > 260) continue;
          one(r, 1, "dot", al.color, "", 2.2);
        }
        c.fillStyle = al.color;
        c.fill();
      }
    }
    for (const r of me.routes) {
      if (r.last.legs <= 0 && !typeOn.has(r.id)) continue;
      const t = typeOn.get(r.id);
      if (!t) continue;
      const legs = r.last.legs || 2;
      one(r, Math.max(1, Math.min(3, Math.round(legs / 16))), iconKind(t), L.plane, L.planeEdge, size * (PLANE[t].size >= 4 ? 1.25 : PLANE[t].size <= 1 ? 0.85 : 1));
    }
  }
}
