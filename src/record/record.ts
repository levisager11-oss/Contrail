// Recording mode, for the promo videos made by toki-clips: with ?record=1&scene=<n>&seed=<number>
// the game shows one scene that plays itself. This file (and plan.ts) is only loaded then (see
// main.tsx); normal players never get it, and nothing of the usual interface is started.
//
// The map is the whole picture: it is drawn on a canvas of its own, and a small strip with the
// date and the size of the airline is drawn on top of it. An autopilot (plan.ts) builds the
// network while the game's own weekly simulation runs.
import { CITIES } from "../sim/cities";
import { canFly, newGame, onSale, player, tick } from "../sim/game";
import { Rng } from "../sim/rng";
import { dist } from "../sim/market";
import { PLANE } from "../sim/planes";
import { weekOfYear, yearOf, type Game } from "../sim/types";
import { WorldMap, arc } from "../app/map/map";
import { THEMES, themeOf } from "../app/themes";
import { dateOf, int, setLang } from "../app/i18n";
import { addBase, addService, bestType, pickRoute, upkeep, warmStart } from "./plan";

interface Moment { t: number; kind: string; text: string }
interface SceneInfo { id: number; name: string; about: string }
interface Recording {
  ready: boolean;
  canvas: HTMLCanvasElement | null;
  scene: SceneInfo;
  scenes: SceneInfo[];
  moments: Moment[];
  stats: Record<string, number | string>;
}

const SCENES: SceneInfo[] = [
  { id: 0, name: "propliner-poster", about: "A young airline in the 1950s travel-poster look: propliners fly on new routes that open one by one around the home airport." },
  { id: 1, name: "neon-hub", about: "The 1980s neon look: a busy hub with a dense web of glowing routes, jets with contrails and new lines opening." },
  { id: 2, name: "glass-world", about: "The glass look of the future on the world map: planes everywhere and the colourful routes of rival airlines next to your own." },
  { id: 3, name: "new-route", about: "Opening routes: the cities where a plane would earn money light up, a new line is drawn between two real cities and its plane takes off." },
  { id: 4, name: "time-lapse", about: "Time-lapse from 1955 to the future: one airline's network grows while the look of the game changes from poster to neon to glass." },
];

const TAU = Math.PI * 2;
const xOf = (lon: number) => (lon + 180) / 360;
const yOf = (lat: number) => (-1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * ((lat * Math.PI) / 180)))) / TAU;
const cityX = (i: number) => xOf(CITIES[i].lon);
const cityY = (i: number) => yOf(CITIES[i].lat);
const cityIndex = (id: string) => CITIES.findIndex((c) => c.id === id);
const cityName = (i: number) => CITIES[i].name;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Shortest way round the world from a to b (world widths). */
const wrap = (d: number) => d - Math.round(d);

/** The picture lies in the middle of the part of the frame that stays free of the video apps' buttons. */
const FOCUS_Y = 440;

interface Cam { x: number; y: number; z: number }

/** The part of the world that a set of routes covers, as seen from a reference longitude. */
function bounds(m: WorldMap, routes: { a: number; b: number }[], x0: number): { x0: number; x1: number; y0: number; y1: number } {
  let a0 = 9, a1 = -9, b0 = 9, b1 = -9;
  for (const r of routes) {
    const p = arc(r.a, r.b);
    const sh = -Math.round(p[(p.length >> 2) * 2] - x0);
    for (let i = 0; i < p.length; i += 2) {
      const x = p[i] + sh, y = p[i + 1];
      if (x < a0) a0 = x;
      if (x > a1) a1 = x;
      if (y < b0) b0 = y;
      if (y > b1) b1 = y;
    }
  }
  void m;
  return { x0: a0, x1: a1, y0: b0, y1: b1 };
}

/** What a scene needs to run: how the game is built, what happens each week, where the camera looks. */
interface Director {
  g: Game;
  /** Weeks of game time per second */
  wps: number;
  planeSpeed: number;
  rivals: boolean;
  /** Each week, before it is played */
  week(): void;
  /** Where the camera wants to be, now */
  camera(t: number): Cam;
  /** Extra drawing on top of the map */
  overlay?(c: CanvasRenderingContext2D, m: WorldMap, t: number): void;
  /** Set up the map's state each frame (selection, picking) */
  state?(m: WorldMap): void;
  caption?(): string;
  /** The weeks stop here (the end of the game is not shown) */
  lastWeek?: number;
}

const HUBS_OLD = ["zrh", "lon", "par", "ams", "fra", "rom", "nyc", "chi", "lax", "mex", "tyo", "syd", "mad", "sto"];
const HUBS_BIG = ["nyc", "lon", "fra", "chi", "lax", "par", "tyo", "dfw", "atl", "ams", "sfo"];
const HUBS_FUTURE = ["sin", "dxb", "lon", "nyc", "tyo", "hkg", "fra", "sha", "doh", "bom"];

function newAirline(seed: number, year: number, hub: string, rivals: number, color: string): Game {
  return newGame({ seed, mode: "sandbox", diff: 1, name: "Contrail Air", code: "CT", color, hub, year, rich: true, rivals, events: true });
}

export async function record(params: URLSearchParams): Promise<void> {
  const sceneId = Math.abs(Math.floor(Number(params.get("scene")) || 0)) % SCENES.length;
  const seed = Math.floor(Number(params.get("seed")) || 1);
  const rec: Recording = { ready: false, canvas: null, scene: SCENES[sceneId], scenes: SCENES, moments: [], stats: {} };
  (window as unknown as { __record: Recording }).__record = rec;

  // Nothing of a recorded game is kept or sent anywhere, and nothing is left to chance.
  Storage.prototype.setItem = () => {};
  const rng = new Rng(Math.imul(seed, 2654435761) ^ Math.imul(sceneId + 1, 40503));
  Math.random = () => rng.next();
  setLang("en");
  document.title = "Contrail";
  document.head.appendChild(document.createElement("style")).textContent =
    "html,body{margin:0;height:100%;overflow:hidden;background:#000}#app{display:none}canvas.rec{position:fixed;left:0;top:0;width:100%;height:100%;display:block}";

  // Every letter the map and the strip can show, loaded before the camera runs.
  const fonts = new Set<string>();
  for (const t of THEMES) for (const f of [t.map.labelFont, t.vars["--font-head"], t.vars["--font-num"]]) for (const w of ["400", "600"]) fonts.add(`${w} 16px ${f}`);
  await Promise.all([...fonts].map((f) => document.fonts.load(f).catch(() => [])));
  await document.fonts.ready;

  const canvas = document.createElement("canvas");
  canvas.className = "rec";
  document.body.appendChild(canvas);

  // ---------- The scenes ----------
  const note = (kind: string, text: string) => rec.moments.push({ t: +((performance.now() - t0) / 1000).toFixed(2), kind, text });
  let t0 = 0;
  let dir!: Director;
  let map!: WorldMap;

  /** Camera that holds the network of the airline in view (its routes, or those near a city). */
  const frameNet = (g: Game, zmin: number, zmax: number, x0: number, margin = 0.84): Cam => {
    const me = player(g);
    const routes = me.routes.length ? me.routes : [{ a: me.hub, b: me.hub === 0 ? 1 : 0 }];
    const b = bounds(map, routes, x0);
    const bw = Math.max(0.03, b.x1 - b.x0), bh = Math.max(0.03, b.y1 - b.y0);
    const k = Math.min((map.w * margin) / bw, (620 * margin) / bh);
    return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: clamp(k / map.minK(), zmin, zmax) };
  };

  const makers: ((seedRng: Rng) => Director)[] = [
    // 0: the fifties.
    (r) => {
      const year = r.int(1955, 1961), hub = cityIndex(r.pick(HUBS_OLD));
      const g = newAirline(seed, year, CITIES[hub].id, 3, "#c8402b");
      const re = new Rng(r.int(1, 1e9));
      warmStart(g, re, r.int(4, 6), { near: hub });
      let next = 0;
      return {
        g, wps: 2.2, planeSpeed: 2.4, rivals: false,
        week() {
          if (g.week >= next) { addService(g, re, { near: hub, maxKm: 2600 }); next = g.week + 4 + re.int(0, 2); }
          upkeep(g, re);
        },
        camera: () => frameNet(g, 1.7, 3.3, cityX(hub)),
      };
    },
    // 1: the eighties.
    (r) => {
      const year = r.int(1982, 1992), hub = cityIndex(r.pick(HUBS_BIG));
      const g = newAirline(seed, year, CITIES[hub].id, 4, "#ff3ea5");
      const re = new Rng(r.int(1, 1e9));
      warmStart(g, re, 52);
      let next = 0;
      const sway = r.range(0, TAU);
      return {
        g, wps: 2.6, planeSpeed: 3, rivals: false,
        week() {
          if (g.week >= next) { addService(g, re, { from: hub }); next = g.week + 5 + re.int(0, 3); }
          upkeep(g, re);
        },
        camera: (t) => ({ x: cityX(hub) + 0.004 * Math.sin(sway + t / 9000), y: cityY(hub) - 0.006, z: 2.5 - 0.5 * clamp(t / 50000, 0, 1) }),
      };
    },
    // 2: the future, the world.
    (r) => {
      const year = r.int(2027, 2036), hub = cityIndex(r.pick(HUBS_FUTURE));
      const g = newAirline(seed, year, CITIES[hub].id, 5, "#39e5c2");
      const re = new Rng(r.int(1, 1e9));
      warmStart(g, re, 105);
      let next = 0;
      const dirn = r.chance(0.5) ? 1 : -1;
      const lat = r.range(24, 38);
      return {
        g, wps: 3, planeSpeed: 5, rivals: true,
        week() {
          if (g.week >= next) { addService(g, re, {}); next = g.week + 5 + re.int(0, 3); }
          upkeep(g, re);
        },
        camera: (t) => ({ x: cityX(hub) + dirn * (t / 1000) * 0.0062, y: yOf(lat), z: 1.12 }),
      };
    },
    // 3: opening a route, again and again.
    (r) => {
      const year = r.pick([1958, 1971, 1986, 2001, 2017, 2032]) + r.int(0, 3), hub = cityIndex(r.pick(year < 1975 ? HUBS_OLD : year < 2020 ? HUBS_BIG : HUBS_FUTURE));
      const g = newAirline(seed, year, CITIES[hub].id, 3, themeOf(year < 1965 ? 1 : year < 1980 ? 2 : year < 1995 ? 3 : year < 2010 ? 4 : year < 2025 ? 5 : 6).map.route);
      const re = new Rng(r.int(1, 1e9));
      warmStart(g, re, r.int(8, 14), { near: hub });
      const me = player(g);
      type Phase = "pick" | "draw" | "watch";
      let phase: Phase = "pick", since = -1, from = hub, target: { a: number; b: number } | null = null, opened: number | null = null, n = 0;
      let ok = new Set<number>(), good = new Set<number>();
      const choose = () => {
        // Where could a plane go, and where would it earn money? One of the best of those is chosen.
        from = me.bases[n % me.bases.length];
        n++;
        const types = onSale(yearOf(g.week));
        ok = new Set();
        for (let c = 0; c < CITIES.length; c++) {
          if (c === from) continue;
          if (me.routes.some((x) => (x.a === from && x.b === c) || (x.a === c && x.b === from))) continue;
          if (types.some((t) => canFly(g, t, from, c) === "ok")) ok.add(c);
        }
        const scored: { a: number; b: number; p: number }[] = [];
        for (let i = 0; i < 6; i++) {
          const pk = pickRoute(g, re, { from });
          if (!pk || scored.some((s) => s.b === pk.b)) continue;
          const bt = bestType(g, pk.a, pk.b);
          if (bt && bt.profit > 0) scored.push({ a: pk.a, b: pk.b, p: bt.profit });
        }
        scored.sort((a, b) => b.p - a.p);
        good = new Set(scored.map((s) => s.b));
        target = scored.length ? scored[Math.min(scored.length - 1, re.int(0, 1))] : null;
      };
      choose();
      const fitCam = (a: number, b: number): Cam => {
        const bb = bounds(map, [{ a, b }], cityX(a));
        const bw = Math.max(0.03, bb.x1 - bb.x0), bh = Math.max(0.03, bb.y1 - bb.y0);
        return { x: (bb.x0 + bb.x1) / 2, y: (bb.y0 + bb.y1) / 2, z: clamp(Math.min((map.w * 0.74) / bw, 540 / bh) / map.minK(), 1.3, 5) };
      };
      let cam: Cam = { x: cityX(hub), y: cityY(hub), z: 2.1 };
      let nextWeekAdd = 0;
      return {
        g, wps: 1.7, planeSpeed: 2.2, rivals: false,
        week() {
          upkeep(g, re);
          // The rest of the airline grows in the background, a little.
          if (g.week >= nextWeekAdd && me.planes.length < 30) { addService(g, re, { from: me.bases[0] }); nextWeekAdd = g.week + 14; }
        },
        state(m) {
          const t = performance.now();
          if (since < 0) since = t;
          if (!target) { choose(); return; }
          if (phase === "pick") {
            m.state.pick = { from, ok, good };
            m.state.sel = {};
            if (t - since > 2800) { phase = "draw"; since = t; m.state.pick = null; note("route", `${cityName(target.a)} to ${cityName(target.b)}: a new route is drawn`); }
          } else if (phase === "draw") {
            m.state.pick = null;
            if (t - since > 1700) {
              const add = addService(g, re, { route: target, ready: 1 });
              opened = add ? add.route.id : null;
              if (add) note("route", `${cityName(target.a)} - ${cityName(target.b)} opens, ${int(add.route.dist)} km, ${PLANE[add.plane.t].name}`);
              phase = "watch"; since = t;
            }
          } else {
            if (opened !== null && t - since < 2600) m.state.sel = { route: opened };
            else m.state.sel = {};
            if (t - since > 4600) { phase = "pick"; since = t; opened = null; target = null; choose(); }
          }
        },
        camera() {
          if (!target) return cam;
          cam = phase === "pick" ? { x: cityX(from), y: cityY(from), z: 2.3 } : fitCam(target.a, target.b);
          return cam;
        },
        overlay(c, m) {
          const L = themeOf(g.era).map;
          const t = performance.now();
          if (phase === "pick") {
            const pulse = (Math.sin(t / 220) + 1) / 2;
            c.strokeStyle = L.route;
            c.lineWidth = 2;
            c.globalAlpha = 0.9 - 0.5 * pulse;
            c.beginPath();
            c.arc(m.sx(cityX(from)), m.sy(cityY(from)), 14 + 9 * pulse, 0, TAU);
            c.stroke();
            c.globalAlpha = 1;
          } else if (phase === "draw" && target) {
            const u = clamp((t - since) / 1500, 0, 1);
            const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
            drawPartial(c, m, target.a, target.b, e, L.route, L.routeW, L.glow);
          }
        },
        caption() {
          if (!target) return "";
          if (phase === "pick") return `New route from ${cityName(from)}`;
          return `${cityName(target.a)} - ${cityName(target.b)} · ${int(dist(target.a, target.b))} km`;
        },
      };
    },
    // 4: the whole story, fast.
    (r) => {
      const hub = cityIndex(r.pick(["zrh", "nyc", "lon", "par", "fra", "chi", "ams", "lax"]));
      const g = newAirline(seed, 1955, CITIES[hub].id, 4, "#c8402b");
      const re = new Rng(r.int(1, 1e9));
      const me = player(g);
      return {
        g, wps: 32, planeSpeed: 2.6, rivals: false, lastWeek: weekOfYear(2040) + 40,
        week() {
          const t = clamp((g.week - weekOfYear(1955)) / (85 * 52), 0, 1);
          const want = Math.round(3 + 190 * Math.pow(t, 1.5));
          if (me.bases.length < 4 && me.planes.length >= 16 * me.bases.length) addBase(g);
          for (let i = 0; i < 3 && me.planes.length < want; i++) addService(g, re, { ready: 2, near: me.planes.length < 8 ? hub : undefined, maxKm: me.planes.length < 8 ? 2600 : undefined });
          upkeep(g, re);
        },
        camera: () => frameNet(g, 1.0, 2.8, cityX(hub), 0.8),
      };
    },
  ];

  dir = makers[sceneId](new Rng(Math.imul(seed, 1597334677) ^ 0x9e3779b9));
  const g = dir.g;
  const me = player(g);

  // ---------- The picture ----------
  let era = g.era;
  let eraAt = -1e9;
  const cam: Cam = { x: 0.5, y: 0.2, z: 1 };
  const fin = (c: Cam) => {
    map.x = c.x;
    map.k = map.minK() * c.z;
    map.y = c.y + (map.h / 2 - FOCUS_Y) / map.k;
    (map as unknown as { clamp(): void }).clamp();
    map.dirty = true;
  };

  map = new WorldMap(canvas);
  map.resize();
  map.state.g = g;
  map.state.era = era;
  map.state.labels = true;
  map.state.drift = false;
  map.state.rivalsOn = dir.rivals;
  map.state.speed = dir.planeSpeed;
  {
    const c0 = dir.camera(0);
    Object.assign(cam, c0);
    fin(cam);
  }

  // The strip and the banners are drawn right after the planes, in the same picture.
  const m = map as unknown as { drawPlanes(c: CanvasRenderingContext2D): void };
  const drawPlanes = m.drawPlanes.bind(map);
  m.drawPlanes = (c) => {
    drawPlanes(c);
    dir.overlay?.(c, map, performance.now() - t0);
    hud(c);
  };

  const hud = (c: CanvasRenderingContext2D) => {
    const th = themeOf(g.era), L = th.map;
    const head = th.vars["--font-head"], numf = th.vars["--font-num"];
    const planes = me.planes.length, routes = me.routes.length;
    let pax = 0;
    for (const r of me.routes) pax += r.last.pax[0] + r.last.pax[1] + r.last.pax[2];
    const second = `${planes} planes · ${routes} routes · ${int(Math.round(pax / 100) * 100)} passengers a week`;
    c.save();
    c.textBaseline = "alphabetic";
    c.textAlign = "left";
    const date = dateOf(g.week);
    c.font = `${th.id === 1 ? "" : "600 "}22px ${head}`;
    const w1 = c.measureText(date).width;
    c.font = `14px ${numf}`;
    const w2 = c.measureText(second).width;
    const w = Math.max(w1, w2) + 28, h = 58;
    pill(c, 14, 12, w, h, L.halo, L.coast);
    c.fillStyle = L.label;
    c.font = `${th.id === 1 ? "" : "600 "}22px ${head}`;
    c.fillText(date, 28, 40);
    c.globalAlpha = 0.85;
    c.font = `14px ${numf}`;
    c.fillText(second, 28, 60);
    c.globalAlpha = 1;
    const cap = dir.caption?.();
    if (cap) {
      c.font = `${th.id === 1 ? "" : "600 "}19px ${head}`;
      const cw = c.measureText(cap).width + 28;
      pill(c, 14, 78, cw, 36, L.halo, L.coast);
      c.fillStyle = L.label;
      c.fillText(cap, 28, 102);
    }
    // The name of a new era, for a moment.
    const age = performance.now() - eraAt;
    if (age < 3600) {
      const a = Math.min(1, age / 300, (3600 - age) / 600);
      const e = themeOf(era);
      c.globalAlpha = a;
      c.textAlign = "center";
      c.font = `${e.id === 1 ? "" : "600 "}30px ${e.vars["--font-head"]}`;
      const name = e.name[0];
      const bw = c.measureText(name).width + 44;
      pill(c, map.w / 2 - bw / 2, 132, bw, 66, e.map.halo, e.map.coast);
      c.fillStyle = e.map.label;
      c.fillText(name, map.w / 2, 164);
      c.font = `16px ${e.vars["--font-num"]}`;
      c.fillText(e.years, map.w / 2, 186);
    }
    c.restore();
  };

  // ---------- Time ----------
  rec.canvas = canvas;
  let last = performance.now(), acc = 0, frames = 0, running = false;
  let lastNews = g.news.length, lastEra = g.era, lastPlanes = me.planes.length;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const dt = clamp(now - last, 0, 250);
    last = now;
    if (running) {
      acc += (dt / 1000) * dir.wps;
      let n = 0;
      while (acc >= 1 && n < 12 && !g.over && (!dir.lastWeek || g.week < dir.lastWeek)) {
        acc -= 1;
        n++;
        dir.week();
        tick(g);
        g.fx = [];
        while (g.cards.length) g.cards.pop();
        if (g.era !== lastEra) {
          lastEra = g.era;
          era = g.era;
          eraAt = performance.now();
          note("era", `${themeOf(era).name[0]} begin`);
        }
        if (g.news.length !== lastNews) {
          for (const nw of g.news.slice(Math.max(lastNews, g.news.length - 3))) note(nw.k === "bad" ? "trouble" : "news", nw.en);
          lastNews = g.news.length;
        }
        if (me.planes.length >= lastPlanes + 10 && me.planes.length % 10 < 3) { lastPlanes = me.planes.length - (me.planes.length % 10); note("fleet", `${lastPlanes} planes`); }
      }
      if (n >= 12) acc = 0;
      if (me.bases.length > 1) rec.stats.bases = me.bases.length;
      rec.stats.year = yearOf(g.week);
      rec.stats.planes = me.planes.length;
      rec.stats.routes = me.routes.length;
    }
    map.state.era = era;
    map.state.speed = dir.planeSpeed;
    dir.state?.(map);
    // The camera glides to where the scene wants it.
    const want = dir.camera(performance.now() - t0);
    const a = 1 - Math.exp(-dt / 700);
    cam.x += wrap(want.x - cam.x) * a;
    cam.y += (want.y - cam.y) * a;
    cam.z *= Math.pow(want.z / cam.z, a);
    fin(cam);
    frames++;
    if (frames === 3 && !rec.ready) {
      t0 = performance.now();
      eraAt = t0 - 400;
      running = true;
      rec.ready = true;
    }
  };
  requestAnimationFrame(loop);
}

function pill(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, edge: string): void {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(14, h / 2));
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = edge;
  c.globalAlpha = 0.5;
  c.lineWidth = 1;
  c.stroke();
  c.globalAlpha = 1;
}

/** A route drawn from its first city towards its second, `u` of the way. */
function drawPartial(c: CanvasRenderingContext2D, m: WorldMap, a: number, b: number, u: number, color: string, width: number, glow: number): void {
  const p = arc(a, b);
  const sh = (m as unknown as { arcShift(p: Float32Array): number }).arcShift(p);
  const n = p.length / 2 - 1;
  const f = u * n, i0 = Math.min(n - 1, Math.floor(f)), t = f - i0;
  const pts: [number, number][] = [];
  for (let i = 0; i <= i0; i++) pts.push([(p[i * 2] + sh - m.x) * m.k + m.w / 2, m.sy(p[i * 2 + 1])]);
  const x1 = p[i0 * 2] + (p[i0 * 2 + 2] - p[i0 * 2]) * t + sh, y1 = p[i0 * 2 + 1] + (p[i0 * 2 + 3] - p[i0 * 2 + 1]) * t;
  const tip: [number, number] = [(x1 - m.x) * m.k + m.w / 2, m.sy(y1)];
  pts.push(tip);
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  c.strokeStyle = color;
  const trace = () => {
    c.beginPath();
    pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
  };
  if (glow) { trace(); c.globalAlpha = 0.25; c.lineWidth = width + glow; c.stroke(); }
  trace();
  c.globalAlpha = 1;
  c.lineWidth = width * 1.4;
  c.setLineDash([]);
  c.stroke();
  c.beginPath();
  c.arc(tip[0], tip[1], 5, 0, TAU);
  c.fillStyle = "#fff";
  c.fill();
  c.restore();
}
