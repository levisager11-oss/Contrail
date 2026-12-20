// The title screen and the page where a new game is set up.
import { useEffect, useMemo, useState } from "preact/hooks";
import { CITIES, REGION_NAMES } from "../../sim/cities";
import { player, scoreOf } from "../../sim/game";
import { dailyPlan, utcDay, TWISTS } from "../../sim/daily";
import { eraOf, priceLevel } from "../../sim/econ";
import type { Difficulty, Mode } from "../../sim/types";
import { S, emit, focusCity, persist, refreshLook, resume, sfx, startDaily, startGame } from "../store";
import { T, TT, dateOf, int, money } from "../i18n";
import { THEMES, applyTheme } from "../themes";
import { Btn, Icon, Logo, Seg, Slider } from "./bits";
import { cityName, homeRating, quickHome } from "../play";
import { SettingsBody } from "./sheets";

const COLORS = ["#c8402b", "#e2681d", "#d9a400", "#2f8f4e", "#12908e", "#1f6fd6", "#6a4fd8", "#c2327f", "#2a2118"];

export function Menu() {
  const sv = S.save;
  const day = utcDay();
  const plan = useMemo(() => dailyPlan(day), [day]);
  const dailyRun = sv.daily && sv.daily.day === day ? sv.daily : null;
  const go = (mode: Mode) => { S.ui.screen = "setup"; S.ui.setupMode = mode; sfx("ui_open"); emit(); };
  const quick = useMemo(() => quickHome(), []);
  // One tap from the title to the map: a normal career from an easy home, with the guide unless it was played through before.
  const quickStart = () => {
    const seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0;
    startGame({ seed, mode: "career", diff: 1, name: sv.set.name || "Contrail", color: sv.set.color || COLORS[0], hub: quick });
    if (S.g && !sv.set.tutorial) S.g.tutorial = 1;
    sfx("plane_takeoff");
    emit();
  };
  return (
    <div class="menu">
      <div class="menu-card">
        <p class="menu-kicker">{T("Fly the world", "Flieg um die Welt")} · 1955–2040</p>
        <h1><Logo size={1} /></h1>
        <p class="menu-tag">{T("Start with one propeller plane. Build an airline that spans the globe and eighty-five years.", "Beginne mit einem Propellerflugzeug. Baue eine Airline, die den Globus umspannt und fünfundachtzig Jahre.")}</p>
        {S.ui.menuSettings ? (
          <div class="menu-settings">
            <SettingsBody inGame={false} />
            <Btn kind="main" wide onClick={() => { S.ui.menuSettings = false; emit(); }}>{T("Done", "Fertig")}</Btn>
          </div>
        ) : (
          <div class="menu-list">
            <div class="menu-mode">
              <div class="menu-mode-head"><b>{T("Career", "Karriere")}</b><small>{T("1955 to 2040. The company value at the end is your score.", "1955 bis 2040. Der Firmenwert am Ende sind deine Punkte.")}</small></div>
              {sv.career && !sv.career.over ? <Btn kind="main" wide onClick={() => resume("career")}>{T("Continue", "Weiter")} · {player(sv.career).name} · {dateOf(sv.career.week)}<small>{money(player(sv.career).value)}</small></Btn> : <Btn kind="main" wide onClick={quickStart}>{T("Start flying", "Losfliegen")} · {cityName(CITIES.find((c) => c.id === quick)!.i)}<small>{sv.set.tutorial ? T("Normal, from 1955", "Normal, ab 1955") : T("A guide shows you the first steps", "Eine Anleitung zeigt dir die ersten Schritte")}</small></Btn>}
              <Btn kind="plain" wide onClick={() => go("career")}>{sv.career && !sv.career.over ? T("New career", "Neue Karriere") : T("Choose home and difficulty", "Heimat und Schwierigkeit wählen")}</Btn>
              {sv.best > 0 ? <small class="menu-best">{T("Your best", "Dein Bestes")}: <b class="num">{int(sv.best)}</b></small> : null}
            </div>
            <div class="menu-mode">
              <div class="menu-mode-head"><b>{T("Daily challenge", "Tagesaufgabe")}</b><small>{T(`Today: ${cityName(CITIES.find((c) => c.id === plan.hub)!.i)}, ${plan.year}, ${money(plan.cash)}. Ten years. `, `Heute: ${cityName(CITIES.find((c) => c.id === plan.hub)!.i)}, ${plan.year}, ${money(plan.cash)}. Zehn Jahre. `)}{TT(TWISTS[plan.twist])}</small></div>
              <Btn wide onClick={() => startDaily()}>{dailyRun ? (dailyRun.over ? T("See today's result", "Resultat von heute ansehen") : T("Continue today's run", "Heutigen Lauf fortsetzen") + " · " + dateOf(dailyRun.week)) : T("Play today's challenge", "Aufgabe von heute spielen")}</Btn>
              {sv.dailyBest[0] === day ? <small class="menu-best">{T("Your result today", "Dein Resultat heute")}: <b class="num">{int(sv.dailyBest[1])}</b></small> : null}
            </div>
            <div class="menu-mode">
              <div class="menu-mode-head"><b>{T("Sandbox", "Sandkasten")}</b><small>{T("Any start year, lots of money, rivals if you like. No score.", "Beliebiges Startjahr, viel Geld, Rivalen nach Wunsch. Keine Punkte.")}</small></div>
              <div class="btn-row">
                {sv.sandbox && !sv.sandbox.over ? <Btn wide onClick={() => resume("sandbox")}>{T("Continue", "Weiter")} · {dateOf(sv.sandbox.week)}</Btn> : null}
                <Btn wide onClick={() => go("sandbox")}>{T("New sandbox", "Neuer Sandkasten")}</Btn>
              </div>
            </div>
            <Btn kind="ghost" onClick={() => { S.ui.menuSettings = true; emit(); }}><Icon n="settings" size={18} /> {T("Settings", "Einstellungen")}</Btn>
          </div>
        )}
      </div>
    </div>
  );
}

const RATING = () => [T("Hard start", "Schwerer Start"), T("Medium start", "Mittlerer Start"), T("Easy start", "Leichter Start")];

export function Setup() {
  const mode = S.ui.setupMode;
  const set = S.save.set;
  const [name, setName] = useState(set.name || "");
  const [color, setColor] = useState(set.color || COLORS[0]);
  const [hub, setHub] = useState("nyc");
  const [diff, setDiff] = useState<Difficulty>(1);
  const [year, setYear] = useState(mode === "sandbox" ? 1970 : 1955);
  const [cashK, setCashK] = useState(1);
  const [rivals, setRivals] = useState(3);
  const [events, setEvents] = useState(true);
  const [q, setQ] = useState("");
  const [tut, setTut] = useState(!set.tutorial);
  const [region, setRegion] = useState("");
  const list = useMemo(() => {
    const rows = CITIES.map((c) => ({ c, r: homeRating(c.i, year) }));
    rows.sort((a, b) => b.r - a.r || b.c.pop[1] - a.c.pop[1]);
    return rows;
  }, [year]);
  const shown = list.filter((x) => (!q || cityName(x.c.i).toLowerCase().includes(q.toLowerCase()) || x.c.name.toLowerCase().includes(q.toLowerCase())) && (!region || x.c.region === region)).slice(0, q || region ? 60 : 24);
  const hubCity = CITIES.find((c) => c.id === hub)!;
  const pickHub = (id: string) => { setHub(id); sfx("ui_click", 0.6); focusCity(CITIES.find((c) => c.id === id)!.i, 2.6); emit(); };
  const start = () => {
    set.name = name.trim().slice(0, 22);
    set.color = color;
    persist();
    const seed = (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0;
    const rich = mode === "sandbox" && cashK === 3;
    startGame({
      seed, mode, diff: mode === "sandbox" ? 1 : diff, name: set.name || "Contrail", color, hub, year: mode === "sandbox" ? year : 1955,
      cash: mode === "sandbox" ? [2_000_000, 20_000_000, 200_000_000, 200_000_000][cashK] * priceLevel(year) : undefined,
      rivals: mode === "sandbox" ? rivals : undefined, events: mode === "sandbox" ? events : true, rich,
    });
    if (mode === "career" && tut && S.g) S.g.tutorial = 1;
    sfx("plane_takeoff");
    emit();
  };
  // The page wears the look of the start year.
  const era = eraOf(year);
  useEffect(() => {
    if (!S.save.set.look) applyTheme(era);
  }, [era]);
  return (
    <div class="menu setup">
      <div class="menu-card">
        <div class="setup-head">
          <button type="button" class="icon-btn" onClick={() => { S.ui.screen = "menu"; refreshLook(); emit(); }} aria-label={T("Back", "Zurück")}><Icon n="back" /></button>
          <h2>{mode === "career" ? T("New career", "Neue Karriere") : T("New sandbox", "Neuer Sandkasten")}</h2>
        </div>
        <div class="setup-body">
          <label class="lbl">{T("Name of your airline", "Name deiner Airline")}
            <input class="input" type="text" maxLength={22} value={name} placeholder="Contrail" onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <div class="lbl">{T("Colour", "Farbe")}
            <div class="swatches">{COLORS.map((c) => <button type="button" class={c === color ? "on" : ""} style={{ background: c }} onClick={() => { setColor(c); sfx("ui_click", 0.6); }} aria-label={c} />)}</div>
          </div>
          {mode === "sandbox" ? <>
            <label class="lbl">{T("Start year", "Startjahr")}: <b class="num">{year}</b> <small>{TT(THEMES[era - 1].name)}</small>
              <Slider value={year} min={1955} max={2035} step={1} onInput={setYear} label={T("Start year", "Startjahr")} />
            </label>
            <div class="lbl">{T("Money", "Geld")}<Seg value={cashK} onChange={setCashK} options={[[0, T("Some", "Etwas")], [1, T("A lot", "Viel")], [2, T("Huge", "Riesig")], [3, T("Endless", "Endlos")]]} /></div>
            <label class="lbl">{T("Rival airlines", "Rivalen")}: <b class="num">{rivals}</b><Slider value={rivals} min={0} max={5} step={1} onInput={setRivals} label={T("Rival airlines", "Rivalen")} /></label>
            <label class="toggle"><input type="checkbox" checked={events} onChange={(e) => setEvents((e.currentTarget as HTMLInputElement).checked)} /><span>{T("World events and decisions", "Weltereignisse und Entscheidungen")}</span></label>
          </> : <>
            <div class="lbl">{T("Difficulty", "Schwierigkeit")}
              <Seg value={diff} onChange={(v) => setDiff(v as Difficulty)} options={[[0, T("Easy", "Leicht")], [1, T("Normal", "Normal")], [2, T("Hard", "Schwer")]]} />
              <small>{[T("More money, three slow rivals that mostly leave your routes alone.", "Mehr Geld, drei langsame Rivalen, die deine Strecken meist in Ruhe lassen."), T("Four rivals that grow steadily and sometimes fly your routes too.", "Vier Rivalen, die stetig wachsen und manchmal auch deine Strecken fliegen."), T("Little money, five rivals that chase your best routes, and travel grows more slowly than on normal: every seat is fought for. Own best list.", "Wenig Geld, fünf Rivalen, die deine besten Strecken jagen, und der Reiseverkehr wächst langsamer als auf normal: Um jeden Sitzplatz wird gekämpft. Eigene Bestenliste.")][diff]}</small>
            </div>
            <label class="toggle"><input type="checkbox" checked={tut} onChange={(e) => setTut((e.currentTarget as HTMLInputElement).checked)} /><span>{T("Show me how to play", "Zeig mir, wie es geht")}</span></label>
          </>}
          <div class="lbl"><div class="hub-line">{T("Home airport", "Heimatflughafen")}: <b>{cityName(hubCity.i)}</b> <em class={`rate r${homeRating(hubCity.i, year)}`}>{RATING()[homeRating(hubCity.i, year)]}</em></div>
            <input class="input" type="search" value={q} placeholder={T("Search a city…", "Stadt suchen …")} onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)} />
            <div class="chips">{(["", "na", "sa", "eu", "af", "me", "as", "oc"] as const).map((r) => <button type="button" class={`chip-btn ${region === r ? "on" : ""}`} onClick={() => setRegion(r)}>{r ? TT(REGION_NAMES[r]) : T("Best starts", "Beste Starts")}</button>)}</div>
            <div class="city-list">
              {shown.map((x) => (
                <button type="button" class={`city-opt ${x.c.id === hub ? "on" : ""}`} onClick={() => pickHub(x.c.id)}>
                  <span>{cityName(x.c.i)}</span><em class={`rate r${x.r}`}>{RATING()[x.r]}</em>
                </button>
              ))}
              {!shown.length ? <small>{T("No city found.", "Keine Stadt gefunden.")}</small> : null}
            </div>
            <small>{T("Big, rich cities with many neighbours in reach of a small plane are easy starts.", "Grosse, reiche Städte mit vielen Nachbarn in Reichweite eines kleinen Flugzeugs sind leichte Starts.")}</small>
          </div>
        </div>
        <div class="setup-foot"><Btn kind="main" wide onClick={start}>{T("Take off", "Abheben")}</Btn></div>
      </div>
    </div>
  );
}
void scoreOf;
