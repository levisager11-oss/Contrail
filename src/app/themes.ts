// Six looks, one for each era. Each is a set of CSS variables for the panels and a set of
// colours and line styles for the map canvas.
export interface MapLook {
  sea: string;
  sea2: string;
  land: string;
  land2: string;
  coast: string;
  coastW: number;
  border: string;
  grid: string;
  city: string;
  cityRing: string;
  label: string;
  halo: string;
  labelFont: string;
  labelCaps: boolean;
  route: string;
  routeW: number;
  dash: number[];
  glow: number;
  plane: string;
  planeEdge: string;
  /** paper: grain and a compass rose; crt: scan lines; glass: soft glow; "" nothing */
  fx: "paper" | "crt" | "glass" | "dots" | "";
  vignette: string;
}
export interface Theme {
  id: number;
  name: [string, string];
  years: string;
  tag: [string, string];
  vars: Record<string, string>;
  map: MapLook;
}

const sys = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export const THEMES: Theme[] = [
  {
    id: 1, name: ["The Propliner Years", "Die Propellerjahre"], years: "1955–1964",
    tag: ["Travel posters, telegrams and the smell of aviation fuel.", "Reiseplakate, Telegramme und der Geruch von Flugbenzin."],
    vars: {
      "--bg": "#efe3c6", "--panel": "#f6ecd4", "--panel2": "#eadcb8", "--ink": "#2a2118", "--ink2": "#6a5a44", "--line": "#bfae86",
      "--accent": "#c8402b", "--accent-ink": "#fff6e2", "--accent2": "#1f6f78", "--good": "#2f7a4a", "--bad": "#b3311f", "--warn": "#b8791a",
      "--font-title": '"Pacifico", cursive', "--font-head": '"Alfa Slab One", serif', "--font-body": '"Zilla Slab", Georgia, serif', "--font-num": '"Special Elite", "Courier New", monospace',
      "--radius": "3px", "--btn-radius": "3px", "--shadow": "0 2px 0 rgba(42,33,24,.35), 0 10px 24px rgba(42,33,24,.25)", "--panel-border": "2px solid #2a2118",
      "--btn-bg": "#2a2118", "--btn-ink": "#f6ecd4", "--btn-border": "2px solid #2a2118", "--btn2-bg": "#f6ecd4", "--btn2-ink": "#2a2118",
      "--bar-bg": "#2a2118", "--bar-ink": "#f6ecd4", "--head-case": "none", "--head-space": "0.01em", "--title-size": "1.25",
    },
    map: {
      sea: "#a9cdc6", sea2: "#8fbdb8", land: "#f1e2bb", land2: "#e6d2a0", coast: "#3a2c1c", coastW: 1.1, border: "rgba(90,70,40,.28)", grid: "rgba(58,44,28,.13)",
      city: "#2a2118", cityRing: "#f6ecd4", label: "#2a2118", halo: "rgba(246,236,212,.9)", labelFont: '"Zilla Slab", Georgia, serif', labelCaps: false,
      route: "#c8402b", routeW: 2.2, dash: [7, 5], glow: 0, plane: "#2a2118", planeEdge: "#f6ecd4", fx: "paper", vignette: "rgba(90,60,20,.28)",
    },
  },
  {
    id: 2, name: ["The Jet Age", "Das Düsenzeitalter"], years: "1965–1979",
    tag: ["Orange, brown and turquoise: the world shrinks to a few hours.", "Orange, Braun und Türkis: Die Welt schrumpft auf ein paar Stunden."],
    vars: {
      "--bg": "#f4e9d8", "--panel": "#fbf3e4", "--panel2": "#f1dfc2", "--ink": "#3b2314", "--ink2": "#7c5a40", "--line": "#d9bf98",
      "--accent": "#e2681d", "--accent-ink": "#fff8ec", "--accent2": "#12908e", "--good": "#3b8a3e", "--bad": "#c23a22", "--warn": "#c98a12",
      "--font-title": '"Righteous", sans-serif', "--font-head": '"Righteous", sans-serif', "--font-body": '"Josefin Sans", sans-serif', "--font-num": '"Josefin Sans", sans-serif',
      "--radius": "18px", "--btn-radius": "999px", "--shadow": "0 6px 0 rgba(59,35,20,.18), 0 14px 30px rgba(59,35,20,.22)", "--panel-border": "3px solid #3b2314",
      "--btn-bg": "#e2681d", "--btn-ink": "#fff8ec", "--btn-border": "3px solid #3b2314", "--btn2-bg": "#fbf3e4", "--btn2-ink": "#3b2314",
      "--bar-bg": "#5a2f14", "--bar-ink": "#fbe9c9", "--head-case": "none", "--head-space": "0.02em", "--title-size": "1.1",
    },
    map: {
      sea: "#1f9c98", sea2: "#167f80", land: "#f3d9a6", land2: "#e9bf7a", coast: "#5a2f14", coastW: 1.4, border: "rgba(90,47,20,.22)", grid: "rgba(255,248,236,.16)",
      city: "#5a2f14", cityRing: "#fff3dc", label: "#3b2314", halo: "rgba(255,243,220,.92)", labelFont: '"Josefin Sans", sans-serif', labelCaps: false,
      route: "#e2531d", routeW: 3, dash: [], glow: 0, plane: "#fff8ec", planeEdge: "#5a2f14", fx: "dots", vignette: "rgba(60,30,10,.22)",
    },
  },
  {
    id: 3, name: ["The Neon Years", "Die Neonjahre"], years: "1980–1994",
    tag: ["Chrome, neon and green numbers on a dark screen.", "Chrom, Neon und grüne Zahlen auf dunklem Bildschirm."],
    vars: {
      "--bg": "#0b1030", "--panel": "#11183f", "--panel2": "#1a2356", "--ink": "#e9f1ff", "--ink2": "#93a4d8", "--line": "#33407e",
      "--accent": "#ff3ea5", "--accent-ink": "#12051c", "--accent2": "#2ef2e2", "--good": "#3dff8a", "--bad": "#ff5470", "--warn": "#ffd23f",
      "--font-title": '"Orbitron", sans-serif', "--font-head": '"Orbitron", sans-serif', "--font-body": '"Share Tech", sans-serif', "--font-num": '"VT323", monospace',
      "--radius": "2px", "--btn-radius": "2px", "--shadow": "0 0 0 1px #2ef2e2, 0 0 22px rgba(46,242,226,.35)", "--panel-border": "1px solid #2ef2e2",
      "--btn-bg": "linear-gradient(180deg,#ff6cc0,#d81d86)", "--btn-ink": "#12051c", "--btn-border": "1px solid #ffd0ec", "--btn2-bg": "#1a2356", "--btn2-ink": "#2ef2e2",
      "--bar-bg": "linear-gradient(180deg,#1a2356,#0b1030)", "--bar-ink": "#2ef2e2", "--head-case": "uppercase", "--head-space": "0.1em", "--title-size": "0.86",
      "--num-size": "1.22",
    },
    map: {
      sea: "#070b24", sea2: "#0d1440", land: "#172463", land2: "#1c2c78", coast: "#2ef2e2", coastW: 1, border: "rgba(46,242,226,.2)", grid: "rgba(255,62,165,.2)",
      city: "#ffd23f", cityRing: "#0b1030", label: "#cfe0ff", halo: "rgba(7,11,36,.92)", labelFont: '"Share Tech", sans-serif', labelCaps: true,
      route: "#ff3ea5", routeW: 2, dash: [], glow: 9, plane: "#ffffff", planeEdge: "#ff3ea5", fx: "crt", vignette: "rgba(0,0,0,.5)",
    },
  },
  {
    id: 4, name: ["The Online Years", "Die Online-Jahre"], years: "1995–2009",
    tag: ["Blue gradients, glossy buttons and tickets sold on the web.", "Blaue Verläufe, glänzende Knöpfe und Tickets aus dem Netz."],
    vars: {
      "--bg": "#cfe1f5", "--panel": "#f4f8fd", "--panel2": "#dfeaf7", "--ink": "#0d2747", "--ink2": "#4a6788", "--line": "#a9c2df",
      "--accent": "#1f6fd6", "--accent-ink": "#ffffff", "--accent2": "#f08a00", "--good": "#2a9a2a", "--bad": "#cc2b2b", "--warn": "#d98200",
      "--font-title": '"Trebuchet MS", Verdana, sans-serif', "--font-head": '"Trebuchet MS", Verdana, sans-serif', "--font-body": "Verdana, Geneva, sans-serif", "--font-num": "Verdana, Geneva, sans-serif",
      "--radius": "9px", "--btn-radius": "7px", "--shadow": "0 1px 0 #fff inset, 0 8px 22px rgba(13,39,71,.3)", "--panel-border": "1px solid #7ea3cf",
      "--btn-bg": "linear-gradient(180deg,#6fb1ff 0%,#2b7be0 48%,#1560c4 52%,#2f86ea 100%)", "--btn-ink": "#ffffff", "--btn-border": "1px solid #0e4c9e", "--btn2-bg": "linear-gradient(180deg,#ffffff,#dbe7f5)", "--btn2-ink": "#0d2747",
      "--bar-bg": "linear-gradient(180deg,#4d95e6,#1b5fbf)", "--bar-ink": "#ffffff", "--head-case": "none", "--head-space": "0", "--title-size": "1", "--body-size": "0.94",
    },
    map: {
      sea: "#7fb6ea", sea2: "#3f86d2", land: "#e9f0d6", land2: "#cfe0b4", coast: "#4f7fb3", coastW: 1, border: "rgba(60,90,130,.25)", grid: "rgba(255,255,255,.22)",
      city: "#0d2747", cityRing: "#ffffff", label: "#0d2747", halo: "rgba(255,255,255,.88)", labelFont: "Verdana, Geneva, sans-serif", labelCaps: false,
      route: "#f08a00", routeW: 2.4, dash: [], glow: 0, plane: "#ffffff", planeEdge: "#0d2747", fx: "", vignette: "rgba(10,40,90,.2)",
    },
  },
  {
    id: 5, name: ["The Flat Years", "Die flachen Jahre"], years: "2010–2024",
    tag: ["White space, thin lines and an app for everything.", "Weissraum, feine Linien und für alles eine App."],
    vars: {
      "--bg": "#f3f5f8", "--panel": "#ffffff", "--panel2": "#f1f3f7", "--ink": "#141a24", "--ink2": "#677084", "--line": "#e1e5ec",
      "--accent": "#0a84ff", "--accent-ink": "#ffffff", "--accent2": "#ff5a5f", "--good": "#12a150", "--bad": "#e5383b", "--warn": "#d98a00",
      "--font-title": '"Inter", ' + sys, "--font-head": '"Inter", ' + sys, "--font-body": '"Inter", ' + sys, "--font-num": '"Inter", ' + sys,
      "--radius": "16px", "--btn-radius": "12px", "--shadow": "0 12px 34px rgba(20,26,36,.14)", "--panel-border": "1px solid #e1e5ec",
      "--btn-bg": "#0a84ff", "--btn-ink": "#ffffff", "--btn-border": "1px solid #0a84ff", "--btn2-bg": "#f1f3f7", "--btn2-ink": "#141a24",
      "--bar-bg": "#ffffff", "--bar-ink": "#141a24", "--head-case": "none", "--head-space": "-0.01em", "--title-size": "1",
    },
    map: {
      sea: "#e7edf4", sea2: "#dbe4ee", land: "#ffffff", land2: "#f7f9fb", coast: "#b9c4d2", coastW: 1, border: "rgba(120,135,155,.25)", grid: "rgba(120,135,155,.12)",
      city: "#141a24", cityRing: "#ffffff", label: "#28303d", halo: "rgba(255,255,255,.92)", labelFont: '"Inter", ' + sys, labelCaps: false,
      route: "#0a84ff", routeW: 2, dash: [], glow: 0, plane: "#141a24", planeEdge: "#ffffff", fx: "", vignette: "rgba(0,0,0,0)",
    },
  },
  {
    id: 6, name: ["The Next Horizon", "Der nächste Horizont"], years: "2025–2040",
    tag: ["Dark glass, quiet engines and light on every line.", "Dunkles Glas, leise Triebwerke und Licht auf jeder Linie."],
    vars: {
      "--bg": "#05080f", "--panel": "rgba(16,24,40,.82)", "--panel2": "rgba(40,56,86,.55)", "--ink": "#eaf4ff", "--ink2": "#8fa6c4", "--line": "rgba(140,190,255,.22)",
      "--accent": "#39e5c2", "--accent-ink": "#03130f", "--accent2": "#8f7bff", "--good": "#4ff0a0", "--bad": "#ff6b81", "--warn": "#ffc857",
      "--font-title": '"Exo 2", ' + sys, "--font-head": '"Exo 2", ' + sys, "--font-body": '"Exo 2", ' + sys, "--font-num": '"Exo 2", ' + sys,
      "--radius": "20px", "--btn-radius": "14px", "--shadow": "0 0 0 1px rgba(140,190,255,.18), 0 18px 50px rgba(0,0,0,.55)", "--panel-border": "1px solid rgba(140,190,255,.25)",
      "--btn-bg": "linear-gradient(135deg,#39e5c2,#3aa0ff)", "--btn-ink": "#03130f", "--btn-border": "1px solid rgba(255,255,255,.35)", "--btn2-bg": "rgba(140,190,255,.12)", "--btn2-ink": "#eaf4ff",
      "--bar-bg": "rgba(10,16,28,.8)", "--bar-ink": "#eaf4ff", "--head-case": "none", "--head-space": "0.03em", "--title-size": "1", "--blur": "blur(14px)",
    },
    map: {
      sea: "#04070e", sea2: "#0a1326", land: "#111c33", land2: "#17274a", coast: "#3d6fb0", coastW: 1, border: "rgba(120,170,255,.16)", grid: "rgba(120,170,255,.08)",
      city: "#eaf4ff", cityRing: "#04070e", label: "#b9cfee", halo: "rgba(4,7,14,.9)", labelFont: '"Exo 2", ' + sys, labelCaps: false,
      route: "#39e5c2", routeW: 1.8, dash: [], glow: 12, plane: "#ffffff", planeEdge: "#39e5c2", fx: "glass", vignette: "rgba(0,0,0,.55)",
    },
  },
];

export const themeOf = (era: number) => THEMES[Math.max(1, Math.min(6, era)) - 1];

/** News in the voice of the time. */
export function newsVoice(text: string, era: number): string {
  // A telegram: no full stops, STOP between sentences (but "no. 7" stays a number).
  if (era === 1) return text.replace(/\b(no|Nr)\.\s/g, "$1 ").replace(/[.!]+\s*$/g, "").replace(/[.!]\s+/g, " STOP ").toUpperCase() + " STOP";
  if (era === 3) return "> " + text.toUpperCase();
  return text;
}
export const NEWS_LABEL: [string, string][] = [
  ["Telegram", "Telegramm"], ["Newsflash", "Eilmeldung"], ["Teletext", "Teletext"], ["Newsletter", "Newsletter"], ["Notification", "Mitteilung"], ["Feed", "Feed"],
];

export function applyTheme(era: number): void {
  const t = themeOf(era);
  const root = document.documentElement;
  for (const k of ["--num-size", "--body-size", "--blur"]) root.style.removeProperty(k);
  for (const [k, v] of Object.entries(t.vars)) root.style.setProperty(k, v);
  root.dataset.era = String(t.id);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t.map.sea);
}
