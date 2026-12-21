// The whole screen: the map underneath, and on top of it the menu or the game's bars and panels.
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";
import { CITIES } from "../../sim/cities";
import { player, routeOf } from "../../sim/game";
import { goalsOf, nextGoal, bonusOf } from "../../sim/goals";
import { advise, bestPick, type Tip } from "../../sim/advice";
import { yearOf } from "../../sim/types";
import { WorldMap } from "../map/map";
import { S, blocked, clockBusy, closeAll, closeOverlay, closeSheet, emit, frame, lookEra, openSheet, restartClock, setPaused, setSpeed, sfx, speedFactor, tokiEvent, useStore, persist, type Sheet } from "../store";
import { T, dateOf, money, moneySigned, getLang, int } from "../i18n";
import { newsVoice } from "../themes";
import { Btn, Icon } from "./bits";
import { Menu, Setup } from "./menu";
import { SheetHost } from "./sheets";
import { Overlays } from "./overlays";
import { cityName, reachable, pickGuess, tipShort } from "../play";

let map: WorldMap | null = null;
export const theMap = () => map;
/** Starts the screen refreshes of the clock and the map again after they rested (set up in App). */
let wakeLoops = () => {};
let lastFocus = -2;
let lastSheetKey = "";
let lastPick = -1;

function TopBar() {
  const g = S.g!, me = player(g);
  const wk = me.p52.length ? me.p52[me.p52.length - 1] : 0;
  const stopped = S.ui.paused || blocked();
  const pending = g.cards.length > 0 && !S.save.set.autoPause && !S.ui.paused;
  return (
    <header class="top">
      <button type="button" class="top-brand" onClick={() => openSheet({ k: "settings" })} aria-label={T("Settings", "Einstellungen")}>
        <span class="tail" style={{ background: me.color }}>{me.code}</span>
        <span class="top-name">{me.name}</span>
      </button>
      <div class="top-date"><b class="num">{dateOf(g.week)}</b>{g.mode !== "career" ? <small>{g.mode === "daily" ? T("Daily", "Tagesaufgabe") : T("Sandbox", "Sandkasten")}{g.mode === "daily" ? ` · ${T("until", "bis")} ${yearOf(g.end)}` : ""}</small> : null}</div>
      <button type="button" class="top-cash" onClick={() => openSheet({ k: "money" })} aria-label={T("Money", "Geld")}>
        <b class={`num ${me.cash < 0 ? "bad" : ""}`}>{money(me.cash)}</b>
        <small class={`num ${wk < 0 ? "bad" : "good"}`}>{me.p52.length ? moneySigned(wk) + "/" + T("wk", "Wo.") : T("cash", "Kasse")}</small>
      </button>
      <button type="button" class="top-value" onClick={() => openSheet({ k: "money" })}>
        <b class="num">{money(me.value)}</b>
        <small>{T("value", "Wert")}</small>
      </button>
      {pending ? <button type="button" class="top-alert" onClick={() => setPaused(true)} aria-label={T("A decision is waiting", "Eine Entscheidung wartet")}><Icon n="bad" /></button> : null}
      <div class="top-speed">
        <button type="button" class={`play ${stopped ? "" : "on"}`} data-tut="5" onClick={() => setPaused(!S.ui.paused)} aria-label={S.ui.paused ? T("Run time", "Zeit laufen lassen") : T("Pause", "Pause")}><Icon n={S.ui.paused ? "play" : "pause"} size={22} /></button>
        <button type="button" class="speed" onClick={() => setSpeed(((S.ui.speed % 3) + 1) as 1 | 2 | 3)} aria-label={T("Speed", "Tempo")}><span class="num">{S.ui.speed}×</span></button>
      </div>
    </header>
  );
}

function Nav() {
  const g = S.g!;
  const k = S.ui.sheet?.k;
  const items: [Sheet, string, string, boolean][] = [
    [{ k: "routes" }, "routes", T("Routes", "Strecken"), k === "routes" || k === "route" || k === "draft" || k === "city"],
    [{ k: "fleet" }, "plane", T("Fleet", "Flotte"), k === "fleet" || k === "plane" || k === "shop"],
    [{ k: "money" }, "money", T("Money", "Geld"), k === "money"],
    [{ k: "rivals" }, "rivals", T("Rivals", "Rivalen"), k === "rivals"],
    [{ k: "more" }, "more", T("More", "Mehr"), k === "more" || k === "news" || k === "goals" || k === "settings" || k === "auto" || k === "charter"],
  ];
  const idle = player(g).planes.filter((p) => p.ready <= g.week && !p.jobs.length).length;
  return (
    <nav class="nav">
      {items.map(([s, ic, label, on], i) => (
        <button type="button" class={on ? "on" : ""} data-tut={i === 1 ? "7" : undefined} onClick={() => { if (on && S.ui.sheet?.k === s.k) closeAll(); else { S.ui.pick = null; openSheet(s); } }}>
          <Icon n={ic} size={22} /><span>{label}</span>
          {i === 1 && idle ? <i class="badge num">{idle}</i> : null}
        </button>
      ))}
    </nav>
  );
}

const TUT_N = 11;
function tutText(step: number): string {
  const g = S.g!;
  switch (step) {
    case 1: return T("Welcome aboard! The star on the map is your home airport. Tap it.", "Willkommen an Bord! Der Stern auf der Karte ist dein Heimatflughafen. Tippe ihn an.");
    case 2: return T("This is your home. Now tap “New route from here”.", "Das ist dein Zuhause. Tippe jetzt auf „Neue Strecke ab hier“.");
    case 3: return T("Ringed cities are in reach, green ones earn money. Tap the button in the bar for the best one, or any ringed city.", "Städte mit Ring sind in Reichweite, grüne bringen Geld. Tippe auf den Knopf in der Leiste für die beste oder auf eine Stadt mit Ring.");
    case 4: return T("Here you see how many people want to fly and what your plane would earn. If it looks good, open the route.", "Hier siehst du, wie viele Leute fliegen wollen und was dein Flugzeug verdienen würde. Wenn es gut aussieht, eröffne die Strecke.");
    case 5: return T("Your plane is on the route. The sliders set the fares, and the forecast shows what they do. Now let time run: press ▶ at the top.", "Dein Flugzeug fliegt die Strecke. Mit den Reglern setzt du die Preise, die Prognose zeigt die Wirkung. Lass jetzt die Zeit laufen: Drücke oben ▶.");
    case 6: return T("A week passes every two seconds; the button next to ▶ makes it faster. Everything works while paused too. Watch your first week.", "Alle zwei Sekunden vergeht eine Woche; der Knopf neben ▶ macht es schneller. Alles geht auch in der Pause. Schau dir deine erste Woche an.");
    case 7: return T("Your first plane is earning. An airline grows with its planes: open “Fleet” to get a second one.", "Dein erstes Flugzeug verdient. Eine Airline wächst mit ihren Flugzeugen: Öffne „Flotte“ für ein zweites.");
    case 8: return T("Tap “Buy or lease planes”.", "Tippe auf „Flugzeuge kaufen oder leasen“.");
    case 9: return T("Your planners marked the plane that would earn the most for you. Tap it.", "Deine Planer haben das Flugzeug markiert, das dir am meisten einbringen würde. Tippe es an.");
    case 10: {
      const pick = tutPick(g);
      const how = pick ? (pick.how === "buy" ? T(" Your planners say: buy it.", " Deine Planer raten: kaufen.") : T(" Your planners say: lease it.", " Deine Planer raten: leasen.")) : "";
      return T("Leasing: here in four weeks, for a weekly rate. Buying: yours and part of your company's value, but it takes longer to come.", "Leasen: in vier Wochen da, für einen Wochenpreis. Kaufen: gehört dir und zählt zum Firmenwert, kommt aber später.") + how;
    }
    default: return T("Ordered! When it arrives, the note at the bottom takes you to it: give it a route. Until then, the goal at the top shows what to aim for next.", "Bestellt! Wenn es ankommt, bringt dich die Meldung unten hin: Gib ihm eine Strecke. Bis dahin zeigt das Ziel oben, worauf du hinarbeitest.");
  }
}
let pickKey = "", pickVal: ReturnType<typeof bestPick> = null;
/** The planners' pick for the next plane, worked out once a month. */
export function tutPick(g: NonNullable<typeof S.g>) {
  const me = player(g);
  const key = `${g.seed}|${Math.floor(g.week / 4)}|${me.planes.length}|${me.routes.length}|${Math.round(me.cash / 50000)}`;
  if (key !== pickKey) { pickKey = key; pickVal = bestPick(g, me); }
  return pickVal;
}
function endTutorial(): void {
  const g = S.g!;
  g.tutorial = 0;
  S.save.set.tutorial = true;
  persist();
  emit();
}
function Tutorial() {
  const g = S.g!, me = player(g);
  const step = g.tutorial;
  const sh = S.ui.sheet;
  const planes = me.planes.length;
  // Each step ends when the player has done what it asks.
  let next = step;
  if (step === 1 && sh?.k === "city" && sh.city === me.hub) next = 2;
  if (step <= 2 && S.ui.pick) next = 3;
  if (step <= 3 && sh?.k === "draft") next = 4;
  if (step <= 4 && me.routes.length > 0) next = 5;
  if (step === 5 && !S.ui.paused) next = 6;
  if (step === 6 && (g.flags["g-route"] || me.routes.some((r) => r.last.legs > 0) || g.week - g.start > 3)) next = 7;
  if (step === 7 && (sh?.k === "fleet" || sh?.k === "shop")) next = sh.k === "shop" ? 9 : 8;
  if (step === 8 && sh?.k === "shop") next = 9;
  if (step === 9 && sh?.k === "shop" && sh.type) next = 10;
  if (step >= 7 && step <= 10 && planes >= 2) next = 11;
  if (step === 11) {
    if (!g.flags.tut11) g.flags.tut11 = g.week;
    if (me.planes.filter((p) => p.jobs.length).length >= 2 || g.week - g.flags.tut11 > 30) next = 0;
  }
  if (next !== step) {
    g.tutorial = next;
    if (next === 0) {
      S.save.set.tutorial = true;
      tokiEvent("tutorial-done");
      persist();
    }
    emit();
  }
  if (!step) return null;
  return (
    <div class="tut" role="status">
      <span class="tut-n num">{step}/{TUT_N}</span>
      <p>{tutText(step)}</p>
      <button type="button" onClick={endTutorial}>{T("Skip", "Überspringen")}</button>
    </div>
  );
}

let tipKey = "", tipVal: Tip[] = [];
/** The quick advice (no planners' work), once a week. */
function quickTips(g: NonNullable<typeof S.g>): Tip[] {
  const me = player(g);
  const key = `${g.seed}|${g.week}|${me.routes.length}|${me.planes.length}|${Math.round(me.cash / 10000)}`;
  if (key !== tipKey) { tipKey = key; tipVal = advise(g, false); }
  return tipVal;
}

/** The line at the top: money trouble if there is any, else the next milestone. */
function GoalChip() {
  const g = S.g!, me = player(g);
  // Money trouble first; a leased plane in the red only while the airline is small (later the Plan lists them).
  const bad = quickTips(g).find((t) => t.k === "runway" || (t.k === "lease" && me.planes.length < 15));
  if (bad) return (
    <button type="button" class="goalchip bad" onClick={() => openSheet({ k: "goals" })}>
      <Icon n="bad" size={16} /><span>{tipShort(g, bad)}</span>
    </button>
  );
  if (g.mode === "daily") return null;
  const x = nextGoal(g);
  if (!x) return null;
  const v = Math.max(0, Math.min(1, x.test(g, me)));
  const bonus = bonusOf(g, x);
  const total = goalsOf(g).length, done = goalsOf(g).filter((q) => g.flags[q.id]).length;
  return (
    <button type="button" class="goalchip" onClick={() => openSheet({ k: "goals" })} aria-label={T(`Next milestone, ${done} of ${total} reached`, `Nächster Meilenstein, ${done} von ${total} erreicht`)}>
      <Icon n="goals" size={16} />
      <span><small>{T("Next", "Als Nächstes")}</small> {getLang() === "de" ? x.de : x.en}{bonus ? <em class="num"> · +{money(bonus)}</em> : null}</span>
      <i class="goalchip-bar" style={{ width: `${Math.round(v * 100)}%` }} />
    </button>
  );
}

function Play() {
  const g = S.g!;
  const era = S.save.set.look || S.ui.eraShown;
  const last = g.news[g.news.length - 1];
  return (
    <div class={`play-ui ${g.tutorial ? "tut-" + g.tutorial : ""}`}>
      <TopBar />
      <Nav />
      <div class="zoom">
        <button type="button" onClick={() => map?.zoomBy(1.5)} aria-label={T("Zoom in", "Näher")}><Icon n="plus" /></button>
        <button type="button" onClick={() => map?.zoomBy(1 / 1.5)} aria-label={T("Zoom out", "Weiter weg")}><Icon n="minus" /></button>
        <button type="button" class={S.ui.rivalsOn ? "on" : ""} onClick={() => { S.ui.rivalsOn = !S.ui.rivalsOn; sfx("ui_click", 0.6); emit(); }} aria-label={T("Show rivals' routes", "Strecken der Rivalen zeigen")} title={T("Show rivals' routes", "Strecken der Rivalen zeigen")}><Icon n="eye" /></button>
      </div>
      {S.ui.pick ? (
        <div class="pickbar" role="status">
          <p><b>{T("New route", "Neue Strecke")}</b> · {cityName(S.ui.pick.from)}: {T("tap a ringed city", "tippe eine Stadt mit Ring an")}.{pickHint(S.ui.pick.from)}</p>
          {pickBest(S.ui.pick.from) >= 0 ? <Btn small kind="main" tut="3" onClick={() => tapCity(pickBest(S.ui.pick!.from))}>{cityName(pickBest(S.ui.pick.from))}</Btn> : null}
          <Btn small onClick={() => { S.ui.pick = null; emit(); }}>{T("Cancel", "Abbrechen")}</Btn>
        </div>
      ) : null}
      {S.ui.many ? (
        <div class="many" role="dialog" aria-label={T("Which city?", "Welche Stadt?")}>
          <p>{T("Which city?", "Welche Stadt?")}</p>
          {S.ui.many.map((i) => <button type="button" onClick={() => { const list = S.ui.many; S.ui.many = null; if (list) tapCity(i); }}>{cityName(i)}</button>)}
          <button type="button" class="x" onClick={() => { S.ui.many = null; emit(); }} aria-label={T("Close", "Schliessen")}><Icon n="close" size={18} /></button>
        </div>
      ) : null}
      {!S.ui.sheet && !S.ui.pick && last ? (
        <button type="button" class="ticker" onClick={() => openSheet({ k: "news" })}><Icon n="news" size={16} /><span>{newsVoice(getLang() === "de" ? last.de : last.en, era)}</span></button>
      ) : null}
      <SheetHost />
      {g.tutorial ? <Tutorial /> : !S.ui.pick && !(S.ui.sheet && window.innerWidth < 900) ? <GoalChip /> : null}
      {S.ui.toast ? (
        <button type="button" class={`toast ${S.ui.toast.kind}`} onClick={() => { const t = S.ui.toast; S.ui.toast = null; if (t?.sheet) openSheet(t.sheet); else emit(); }}>{S.ui.toast.text}</button>
      ) : null}
      <Overlays />
    </div>
  );
}

/** Which ringed cities pay: said in the bar while a route is being picked. */
function pickHint(from: number): string {
  if (!S.g) return "";
  const all = [...pickGuess(S.g, from)].sort((x, y) => y[1] - x[1]);
  if (!all.length) return "";
  if (all[0][1] <= 0) return T(" No city here would earn money with your free plane.", " Mit deinem freien Flugzeug bringt hier keine Stadt Geld.");
  return T(` Green rings earn money; best: ${cityName(all[0][0])}, ${moneySigned(all[0][1])} a week.`, ` Grüne Ringe bringen Geld; am besten: ${cityName(all[0][0])}, ${moneySigned(all[0][1])} pro Woche.`);
}
/** The city that would earn most from here, or -1. */
function pickBest(from: number): number {
  if (!S.g) return -1;
  let best = -1, top = 0;
  for (const [c, v] of pickGuess(S.g, from)) if (v > top) { top = v; best = c; }
  return best;
}

function tapCity(i: number): void {
  const p = S.ui.pick;
  if (p) {
    if (i === p.from) return;
    S.ui.pick = null;
    openSheet({ k: "draft", a: p.from, b: i });
    return;
  }
  openSheet({ k: "city", city: i });
}

export function App() {
  useStore();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    map = new WorldMap(ref.current!);
    (window as any).__map = map;
    map.handlers = {
      city: tapCity,
      many: (list) => { S.ui.many = list; sfx("ui_open", 0.5); emit(); },
      route: (id) => openSheet({ k: "route", id }),
      empty: () => {
        if (S.ui.many) { S.ui.many = null; emit(); }
        else if (S.ui.sheet && !S.ui.pick && window.matchMedia("(max-width: 899px) and (orientation: portrait)").matches) closeAll();
      },
    };
    // The clock runs on screen refreshes while time runs or a note waits to go; paused, it rests (no refreshes
    // at all, which saves battery) until the next change to the game or the interface wakes it.
    let raf = 0, running = false;
    const loop = (t: number) => {
      frame(t);
      if (map) map.state.speed = S.ui.screen === "play" ? speedFactor() : 0.35;
      if (clockBusy()) raf = requestAnimationFrame(loop);
      else running = false;
    };
    wakeLoops = () => {
      if (!running) {
        running = true;
        restartClock();
        raf = requestAnimationFrame(loop);
      }
      map?.wake();
    };
    map.rests = true;
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      if (S.ui.screen !== "play" || !S.g) return;
      if (e.key === "Escape") {
        if (S.ui.overlays[0]?.k === "confirm") closeOverlay();
        else if (S.ui.many) { S.ui.many = null; emit(); }
        else if (S.ui.pick) { S.ui.pick = null; emit(); }
        else if (S.ui.sheet) closeSheet();
      } else if (e.key === " " || e.code === "Space") { e.preventDefault(); if (!blocked()) setPaused(!S.ui.paused); }
      else if (e.key === "1" || e.key === "2" || e.key === "3") { if (!blocked()) setSpeed(+e.key as 1 | 2 | 3); }
    };
    window.addEventListener("keydown", key);
    emit();
    return () => { cancelAnimationFrame(raf); running = false; wakeLoops = () => {}; window.removeEventListener("keydown", key); map?.destroy(); map = null; };
  }, []);

  // Hand the map what it should show, and tell it which part of the screen the panels cover.
  useLayoutEffect(() => {
    if (!map) return;
    const playing = S.ui.screen === "play" && !!S.g;
    const g = playing ? S.g : S.ui.screen === "menu" ? S.save.career : null;
    const m = map.state;
    m.g = g ?? null;
    m.era = lookEra();
    m.rivalsOn = playing && S.ui.rivalsOn;
    m.sel = playing ? S.ui.sel : {};
    m.labels = S.save.set.labels;
    m.drift = !playing;
    // Phones draw the game at 60 pictures a second at most (a 120 Hz screen would draw twice as many for the same
    // look); computers follow their screen. The menu's slow drift needs no more than 30.
    map.fps = playing ? (matchMedia("(pointer: coarse)").matches ? 60 : 0) : 30;
    map.quick = true;
    m.pick = playing && S.ui.pick && S.g ? { from: S.ui.pick.from, ok: reachable(S.g, S.ui.pick.from), good: new Set([...pickGuess(S.g, S.ui.pick.from)].filter((x) => x[1] > 0).map((x) => x[0])) } : null;
    const w = window.innerWidth, h = window.innerHeight;
    const inset = { left: 0, right: 0, top: playing ? 50 : 0, bottom: playing ? 56 : 0 };
    const el = document.querySelector(".sheet, .menu-card") as HTMLElement | null;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > w * 0.82) { if (playing) inset.bottom = Math.max(inset.bottom, h - r.top); }
      else if (r.left > w * 0.25) inset.right = w - r.left;
      else inset.left = r.right;
    }
    const nav = document.querySelector(".nav") as HTMLElement | null;
    if (nav) { const r = nav.getBoundingClientRect(); if (r.height > r.width) inset.left = Math.max(inset.left, r.right); }
    // Hints lie over the map as well: what they point at has to stay visible beside them.
    let tutH = 0;
    for (const strip of document.querySelectorAll(".tut, .pickbar, .goalchip")) {
      const r = strip.getBoundingClientRect();
      if (!r.height) continue;
      if (strip.classList.contains("tut")) tutH = r.height;
      if (r.top < h / 2) inset.top = Math.max(inset.top, r.bottom);
      else inset.bottom = Math.max(inset.bottom, h - r.top);
    }
    map.inset = inset;
    // In a small frame an open panel moves down below the guide's strip (styles.css).
    const ui = document.querySelector(".play-ui") as HTMLElement | null;
    if (ui) ui.style.setProperty("--tut-h", Math.ceil(tutH) + "px");
    map.check = true;
    wakeLoops();
    const f = S.ui.focus;
    if (f && f.t !== lastFocus) {
      lastFocus = f.t;
      if (f.t === -1) { /* placeholder set by enter(); the real focus follows */ }
      else map.flyTo(f.lon, f.lat, f.zoom, false);
    }
    const s = S.ui.sheet;
    const key = s ? s.k + ":" + ((s as any).id ?? (s as any).city ?? "") + ":" + ((s as any).a ?? "") + ":" + ((s as any).b ?? "") : "";
    if (playing && key !== lastSheetKey) {
      lastSheetKey = key;
      if (s?.k === "city") { const c = CITIES[s.city]; map.flyTo(c.lon, c.lat); }
      else if (s?.k === "route") { const r = routeOf(player(S.g!), s.id); if (r) map.fit(r.a, r.b); }
      else if (s?.k === "draft") map.fit(s.a, s.b);
    }
    if (!playing) lastSheetKey = "";
    const pk = playing && S.ui.pick ? S.ui.pick.from : -1;
    if (pk !== lastPick) {
      lastPick = pk;
      if (pk >= 0 && m.pick) map.fitCities([pk, ...m.pick.ok]);
    }
  });

  return (
    <div class="app" data-screen={S.ui.screen}>
      <canvas ref={ref} class="map" />
      {S.ui.screen === "menu" ? <Menu /> : null}
      {S.ui.screen === "setup" ? <Setup /> : null}
      {S.ui.screen === "play" && S.g ? <Play /> : null}
    </div>
  );
}
