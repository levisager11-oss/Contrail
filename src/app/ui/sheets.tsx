// The panels: city, routes, fleet, shop, money, rivals, news, goals, settings.
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { CITIES, REGION_NAMES, cityPop } from "../../sim/cities";
import { PLANE, listPrice, seatsOf, weeklyHours, type PlaneType, type Layout } from "../../sim/planes";
import { refFare, ERA_YEARS, priceLevel } from "../../sim/econ";
import { forecast, maxTrips, tripHours, planeAge, othersOn, demandBase, hoursUsed } from "../../sim/market";
import {
  player, routeOf, planeOf, findRoute, planeValue, valueParts, scoreOf, creditLimit, loanRate, baseCost, onSale, canFly, leaseRate, deliveryWeeks, newPrice,
  orderPlane, buyUsed, sellPlane, refitCost, setLayout, overhaulCost, overhaul, closeRoute, setJob, setFare, openBase, borrow, repay, fuelOffer, signFuel,
  sharePrice, canGoPublic, sellShares, buyShares, defaultLayout, seatsTotal, canLease, orderSlots, canPay,
} from "../../sim/game";
import { buyoutPrice, canBuyOut, buyOut } from "../../sim/rivals";
import { ACHIEVEMENTS, goalsOf, bonusOf } from "../../sim/goals";
import { advise, extraTips, ledger, lossWhy, planeNet, tipTone, typeIdeas, usedIdea, type Idea, type Tip } from "../../sim/advice";
import { CONVERT_WEEKS, buildsFreighter, canFreight, charterFee, convert, convertCost, fitsCharter, freeFor, freighterPrice, suggestFreight, takeCharter, breakCharter, tonneRate, tonnesOf } from "../../sim/cargo";
import { AUTO_FROM, REGIONS, autoOf, autoOpen, defaultAuto, fire, hire, routeRegion, salary, type Brief } from "../../sim/auto";
import type { Region } from "../../sim/cities";
import type { Airline, Game, Plane, Route } from "../../sim/types";
import { yearOf, sumCosts } from "../../sim/types";
import { S, emit, openSheet, closeSheet, closeAll, sfx, toast, fail, overlay, focusCity, persist, toMenu, applySettings, type Sheet } from "../store";
import { T, TT, money, moneySigned, num, int, pct, km, dateOf, monthName, getLang } from "../i18n";
import { THEMES, newsVoice, NEWS_LABEL } from "../themes";
import { Bar, Btn, Chart, Icon, PlaneArt, Seg, Slider, Stack, Stat, Stepper } from "./bits";
import { act, airportClass, bestPlaneFor, cityName, demandWeek, draftRoute, flightHours, hoursLeft, myCities, openNewRoute, reachable, routeHints, routeIdeas, routeName, slotCost, startPick, suggestFares, tipText, whyText } from "../play";

const g0 = () => S.g!;

export function Frame({ title, sub, children, foot, icon }: { title: string; sub?: string; children: ComponentChildren; foot?: ComponentChildren; icon?: string }) {
  const back = S.ui.back.length > 0;
  return (
    <section class="sheet" role="dialog" aria-label={title}>
      <header class="sheet-head">
        {back ? <button type="button" class="icon-btn" onClick={() => { sfx("ui_click", 0.6); closeSheet(); }} aria-label={T("Back", "Zurück")}><Icon n="back" /></button> : icon ? <span class="sheet-ico"><Icon n={icon} /></span> : null}
        <div class="sheet-title">
          <h2>{title}</h2>
          {sub ? <p>{sub}</p> : null}
        </div>
        <button type="button" class="icon-btn" onClick={() => { sfx("ui_click", 0.6); closeAll(); }} aria-label={T("Close", "Schliessen")}><Icon n="close" /></button>
      </header>
      <div class="sheet-body">{children}</div>
      {foot ? <footer class="sheet-foot">{foot}</footer> : null}
    </section>
  );
}

const H = ({ children }: { children: ComponentChildren }) => <h3 class="h3">{children}</h3>;
const Note = ({ children, tone }: { children: ComponentChildren; tone?: string }) => <p class={`note ${tone ?? ""}`}>{children}</p>;
const CLASS_NAMES = (): string[] => [T("Economy", "Economy"), T("Business", "Business"), T("First", "First")];
const AIRPORT = (c: number) => [T("Airfield", "Flugplatz"), T("Small airport", "Kleiner Flughafen"), T("Airport", "Flughafen"), T("Large airport", "Grosser Flughafen"), T("World hub", "Weltflughafen")][c - 1];
const KIND = (k: string) => ({ piston: T("Piston propeller", "Kolbenmotor"), turboprop: T("Turboprop", "Turboprop"), jet: T("Jet", "Jet"), wide: T("Wide-body jet", "Grossraumjet"), sst: T("Supersonic", "Überschall"), regional: T("Regional jet", "Regionaljet"), electric: T("Electric", "Elektrisch"), hydrogen: T("Hydrogen", "Wasserstoff") }[k] ?? k);
const hoursText = (h: number) => (h >= 1 ? `${Math.floor(h)} h ${String(Math.round((h % 1) * 60)).padStart(2, "0")}` : `${Math.round(h * 60)} min`);

// ---------- City ----------
function CitySheet({ city }: { city: number }) {
  const g = g0(), me = player(g), c = CITIES[city], year = yearOf(g.week);
  const cls = airportClass(c, year);
  const isBase = me.bases.includes(city);
  const mine = myCities(me);
  const served = mine.has(city);
  const routes = me.routes.filter((r) => r.a === city || r.b === city);
  const ideas = routeIdeas(g, city).slice(0, 5);
  const rivals = g.airlines.filter((a) => a.alive && a.id !== 0 && (a.bases.includes(city) || a.routes.some((r) => r.a === city || r.b === city)));
  return (
    <Frame title={cityName(city)} sub={`${TT(REGION_NAMES[c.region])} · ${AIRPORT(cls)}`} icon="pin"
      foot={<Btn kind="main" wide tut="2" onClick={() => startPick(city)}>{served ? T("New route from here", "Neue Strecke ab hier") : T("New route to here", "Neue Strecke hierher")}</Btn>}>
      {isBase ? <Note tone="good">{city === me.hub ? T("Your home airport.", "Dein Heimatflughafen.") : T("One of your bases.", "Eine deiner Basen.")}</Note> : null}
      <div class="stats">
        <Stat label={T("People", "Einwohner")} value={num(cityPop(c, year) * 1e6)} />
        <Stat label={T("Holiday appeal", "Ferienziel")} value={"★".repeat(Math.max(1, Math.round(c.tour / 2))) + "☆".repeat(5 - Math.max(1, Math.round(c.tour / 2)))} />
        <Stat label={T("Business", "Geschäft")} value={"★".repeat(Math.max(1, Math.round(c.biz / 2))) + "☆".repeat(5 - Math.max(1, Math.round(c.biz / 2)))} />
      </div>
      {routes.length ? <H>{T("Your routes here", "Deine Strecken hier")}</H> : null}
      {routes.map((r) => <RouteRow r={r} push />)}
      {ideas.length ? <H>{served ? T("Your adviser's ideas for new routes", "Ideen deiner Beraterin für neue Strecken") : T("Your adviser would connect it with", "Deine Beraterin würde es verbinden mit")}</H> : null}
      {ideas.map((x) => (
        <button type="button" class="row" onClick={() => openSheet({ k: "draft", a: city, b: x.city }, true)}>
          <span class="row-main"><b>{cityName(x.city)}</b><small>{km(distOf(city, x.city))} · {int(x.dem)} {T("travellers/week", "Reisende/Woche")} · {PLANE[x.type].name}</small></span>
          <span class={`row-side num ${x.profit >= 0 ? "good" : "bad"}`}>{moneySigned(x.profit)}<small>{T("a week, about", "pro Woche, etwa")}</small></span>
        </button>
      ))}
      {!ideas.length ? <Note>{T("None of your planes can open a new route here. A plane with more range would.", "Keines deiner Flugzeuge kann hier eine neue Strecke eröffnen. Eines mit mehr Reichweite könnte es.")}</Note> : null}
      {served && !isBase ? (
        <div class="box">
          <p>{T("A base makes this city a second home: every route here feeds the others (4% more travellers each, up to 60%), and landing rights are free.", "Eine Basis macht diese Stadt zum zweiten Zuhause: Jede Strecke hier bringt den anderen Umsteiger (je 4% mehr Reisende, bis 60%), und Landerechte sind gratis.")}</p>
          <Btn onClick={() => act(openBase(g, me, city), () => { sfx("stamp"); toast(T("Base opened.", "Basis eröffnet."), "good"); })}>{T("Open a base", "Basis eröffnen")} · {money(baseCost(g, city))}</Btn>
        </div>
      ) : null}
      {rivals.length ? <><H>{T("Rivals here", "Rivalen hier")}</H><p class="chips">{rivals.map((a) => <span class="chip"><i style={{ background: a.color }} />{a.name}{a.bases.includes(city) ? " ★" : ""}</span>)}</p></> : null}
    </Frame>
  );
}
const distOf = (a: number, b: number) => draftRoute(a, b).dist;

// ---------- A route that is not open yet ----------
function DraftSheet({ a, b }: { a: number; b: number }) {
  const g = g0(), me = player(g), year = yearOf(g.week);
  const r = draftRoute(a, b);
  const exists = findRoute(me, a, b);
  const dem = demandBase(g, r.a, r.b, year);
  const cost = slotCost(g, me, a) + slotCost(g, me, b);
  const best = bestPlaneFor(g, r, true) ?? bestPlaneFor(g, r, false);
  const rivals = g.airlines.filter((x) => x.alive && x.id !== 0 && x.routes.some((o) => o.a === r.a && o.b === r.b));
  const others = othersOn(g, r.a, r.b, year) > 0;
  const types = onSale(year).filter((t) => canFly(g, t, a, b) === "ok");
  if (exists) return <Frame title={routeName(r)}><Note>{T("You already fly this route.", "Diese Strecke fliegst du schon.")}</Note><Btn onClick={() => openSheet({ k: "route", id: exists.id })}>{T("Show it", "Anzeigen")}</Btn></Frame>;
  return (
    <Frame title={T("New route", "Neue Strecke")} sub={routeName(r)} icon="routes"
      foot={<>
        <Btn onClick={() => startPick(S.ui.pick?.from ?? a)}>{T("Other city", "Andere Stadt")}</Btn>
        <Btn kind="main" wide tut="4" onClick={() => openNewRoute(a, b)}>{T("Open route", "Strecke eröffnen")}{cost > 0 ? ` · ${money(cost)}` : ""}</Btn>
      </>}>
      <div class="stats">
        <Stat label={T("Distance", "Distanz")} value={km(r.dist)} />
        <Stat label={T("Travellers a week", "Reisende pro Woche")} value={int(dem[0] + dem[1] + dem[2])} sub={`${int(dem[0])} · ${int(dem[1])} · ${int(dem[2])}`} />
        <Stat label={T("Usual fare", "Üblicher Preis")} value={money(refFare(r.dist, year))} />
      </div>
      <Note>{T("Travellers: economy · business · first, at usual fares, before anyone else takes their share.", "Reisende: Economy · Business · First, zu üblichen Preisen, bevor andere ihren Teil holen.")}</Note>
      {rivals.length || others ? <p class="chips">{rivals.map((x) => <span class="chip"><i style={{ background: x.color }} />{x.name}</span>)}{others ? <span class="chip">{T("other airlines", "andere Airlines")}</span> : null}</p> : <Note tone="good">{T("Nobody flies here yet: the route would be yours alone.", "Hier fliegt noch niemand: Die Strecke gehört dir allein.")}</Note>}
      {best ? (
        <div class="box">
          <div class="plane-line"><PlaneArt t={PLANE[best.plane.t]} size={54} color={me.color} /><div><b>{PLANE[best.plane.t].name}</b> <small>{T("no.", "Nr.")} {best.plane.id}</small><br /><small>{best.plane.jobs.length ? T("has free hours", "hat freie Stunden") : T("is free", "ist frei")} · {best.rt}× {T("a week", "pro Woche")} · {hoursText(flightHours(PLANE[best.plane.t], r.dist))} {T("each way", "pro Weg")}</small></div></div>
          <div class="stats two">
            <Stat label={T("Forecast: seats filled", "Prognose: Auslastung")} value={pct(best.fc.lf)} sub={T(`at ${pct(best.fare)} of the usual fare`, `bei ${pct(best.fare)} des üblichen Preises`)} />
            <Stat label={T("Forecast: profit a week", "Prognose: Gewinn pro Woche")} value={moneySigned(best.fc.profit)} tone={best.fc.profit >= 0 ? "good" : "bad"} />
          </div>
          {best.fc.profit < 0 ? <Note tone="warn">{draftWhy(g, r, best.fc.week)}</Note> : null}
          {best.plane.jobs.length ? <Note>{T("Open the route, then add this plane on the route's page.", "Eröffne die Strecke und füge dieses Flugzeug dann auf der Streckenseite hinzu.")}</Note> : null}
        </div>
      ) : (
        <Note tone="warn">{types.length ? T(`None of your planes is free for this route. In the shop, these could fly it: ${types.slice(0, 4).map((t) => t.name).join(", ")}.`, `Keines deiner Flugzeuge ist für diese Strecke frei. Im Shop könnten diese sie fliegen: ${types.slice(0, 4).map((t) => t.name).join(", ")}.`) : T("No plane on sale today can fly this route.", "Kein Flugzeug, das es heute zu kaufen gibt, kann diese Strecke fliegen.")}</Note>
      )}
      {cost > 0 ? <Note>{T("The price is for landing rights and a desk at airports that are new to you.", "Der Preis ist für Landerechte und einen Schalter an Flughäfen, die neu für dich sind.")}</Note> : null}
    </Frame>
  );
}

/** Why a new route would lose money, in a sentence. */
function draftWhy(g: Game, r: Route, w: Route["last"]): string {
  const me = player(g);
  const fake = { ...r, fare: [1, 1, 1] as [number, number, number] };
  switch (lossWhy(g, me, fake, w)) {
    case "empty": return T("It would lose money: your plane has more seats than this route has travellers. A smaller plane, or a bigger city, would do better.", "Sie würde Geld verlieren: Dein Flugzeug hat mehr Sitze, als diese Strecke Reisende hat. Ein kleineres Flugzeug oder eine grössere Stadt wäre besser.");
    case "rivals": return T("It would lose money: other airlines already carry most of the travellers here.", "Sie würde Geld verlieren: Andere Airlines tragen hier schon die meisten Reisenden.");
    default: return T("It would lose money: at this distance your plane costs more to fly than the tickets bring. Try a city nearer or farther away, or another plane.", "Sie würde Geld verlieren: Auf dieser Distanz kostet dein Flugzeug mehr, als die Tickets bringen. Versuch eine nähere oder fernere Stadt oder ein anderes Flugzeug.");
  }
}

// ---------- Routes ----------
function RouteRow({ r, push }: { r: Route; push?: boolean }) {
  const g = g0(), me = player(g);
  const cap = r.last.cap[0] + r.last.cap[1] + r.last.cap[2], pax = r.last.pax[0] + r.last.pax[1] + r.last.pax[2];
  const has = me.planes.some((p) => p.jobs.some((j) => j.r === r.id));
  const profit = r.last.rev - r.last.cost;
  return (
    <button type="button" class="row" onClick={() => openSheet({ k: "route", id: r.id }, push)}>
      <span class="row-main"><b>{routeName(r)}</b>{has ? <Bar v={cap > 0 ? pax / cap : 0} /> : <small class="warn">{T("No plane", "Kein Flugzeug")}</small>}</span>
      <span class={`row-side num ${profit >= 0 ? "good" : "bad"}`}>{has && r.last.legs > 0 ? moneySigned(profit) : "–"}<small>{T("a week", "pro Woche")}</small></span>
    </button>
  );
}
function RoutesSheet() {
  const g = g0(), me = player(g);
  const [sort, setSort] = useState<"profit" | "name" | "load">("profit");
  const list = [...me.routes];
  const pr = (r: Route) => r.last.rev - r.last.cost;
  const lf = (r: Route) => { const c = r.last.cap[0] + r.last.cap[1] + r.last.cap[2]; return c > 0 ? (r.last.pax[0] + r.last.pax[1] + r.last.pax[2]) / c : -1; };
  list.sort(sort === "profit" ? (a, b) => pr(b) - pr(a) : sort === "load" ? (a, b) => lf(a) - lf(b) : (a, b) => routeName(a).localeCompare(routeName(b)));
  return (
    <Frame title={T("Routes", "Strecken")} sub={T(`${me.routes.length} routes`, `${me.routes.length} Strecken`)} icon="routes"
      foot={<Btn kind="main" wide onClick={() => { focusCity(me.hub); startPick(me.hub); }}>{T("New route from home", "Neue Strecke ab Heimatflughafen")}</Btn>}>
      {list.length > 3 ? <Seg value={sort} onChange={setSort} options={[["profit", T("Profit", "Gewinn")], ["load", T("Emptiest", "Leerste")], ["name", T("A–Z", "A–Z")]]} /> : null}
      {list.length > 1 ? <Btn small onClick={() => { allFares(g); sfx("cash", 0.5); toast(T("Your planners set the fares on every route.", "Deine Planer haben die Preise auf allen Strecken gesetzt."), "good"); }}>{T("Suggest fares on every route", "Preise auf allen Strecken vorschlagen")}</Btn> : null}
      {list.length ? list.map((r) => <RouteRow r={r} push />) : <Note>{T("No routes yet. Tap a city on the map, then “New route”.", "Noch keine Strecken. Tippe auf der Karte auf eine Stadt, dann auf „Neue Strecke“.")}</Note>}
    </Frame>
  );
}

/** The planners' fares on every route that has a plane. */
export function allFares(g: Game): void {
  const me = player(g);
  for (const r of me.routes) if (me.planes.some((p) => !p.fr && p.jobs.some((j) => j.r === r.id))) suggestFares(g, r);
  emit();
}

function RouteSheet({ id }: { id: number }) {
  const g = g0(), me = player(g), r = routeOf(me, id), year = yearOf(g.week);
  const [adding, setAdding] = useState(false);
  if (!r) return <Frame title={T("Route", "Strecke")}><Note>{T("This route is closed.", "Diese Strecke ist geschlossen.")}</Note></Frame>;
  const fc = forecast(g, me, r);
  const cap = fc.week.cap, pax = fc.week.pax;
  const on = me.planes.filter((p) => p.jobs.some((j) => j.r === id));
  const ref = refFare(r.dist, year);
  const mult = [1, 2.2, 3.8];
  const hints = routeHints(g, r, fc);
  const rivals = g.airlines.filter((x) => x.alive && x.id !== 0 && x.routes.some((o) => o.a === r.a && o.b === r.b));
  const can = me.planes.filter((p) => !p.jobs.some((j) => j.r === id) && canFly(g, PLANE[p.t], r.a, r.b) === "ok" && maxTrips(me, p, r.dist, id) >= 1);
  can.sort((a, b) => a.jobs.length - b.jobs.length || PLANE[b.t].seats - PLANE[a.t].seats);
  const setF = (c: number, v: number) => { const f = [...r.fare] as [number, number, number]; f[c] = v; setFare(me, id, f); emit(); };
  const last = r.last.rev - r.last.cost;
  return (
    <Frame title={routeName(r)} sub={`${km(r.dist)}${r.subEnd > g.week ? " · " + T("subsidised", "subventioniert") : ""}`} icon="routes">
      <div class="stats">
        <Stat label={T("Seats filled", "Auslastung")} value={cap[0] + cap[1] + cap[2] > 0 ? pct(fc.lf) : "–"} sub={<Bar v={fc.lf} />} />
        <Stat label={T("Profit a week", "Gewinn pro Woche")} value={cap[0] + cap[1] + cap[2] > 0 ? moneySigned(fc.profit) : "–"} tone={fc.profit >= 0 ? "good" : "bad"} sub={T("forecast", "Prognose")} />
        <Stat label={T("Last week", "Letzte Woche")} value={r.last.legs > 0 ? moneySigned(last) : "–"} tone={last >= 0 ? "good" : "bad"} sub={r.last.legs > 0 ? `${int(r.last.pax[0] + r.last.pax[1] + r.last.pax[2])} ${T("guests", "Gäste")}` : ""} />
      </div>
      {hints.map((h) => <Note tone={h.tone}>{h.text}</Note>)}

      <H>{T("Planes", "Flugzeuge")}</H>
      {on.map((p) => {
        const t = PLANE[p.t], j = p.jobs.find((x) => x.r === id)!;
        const max = maxTrips(me, p, r.dist, id);
        return (
          <div class="row static">
            <button type="button" class="row-main as-link" onClick={() => openSheet({ k: "plane", id: p.id }, true)}><b>{t.name}</b><small>{T("no.", "Nr.")} {p.id} · {p.fr ? `${num(tonnesOf(t))} t ${T("freight", "Fracht")}` : `${seatsTotal(p)} ${T("seats", "Sitze")}`}{p.ready > g.week ? " · " + T("on order", "bestellt") : p.down > g.week ? " · " + T("in the workshop", "in der Werft") : ""}</small></button>
            <span class="row-side"><Stepper value={j.rt} min={0} max={Math.max(j.rt, max)} onChange={(v) => act(setJob(g, me, p.id, id, v))} label={T("Round trips a week", "Hin- und Rückflüge pro Woche")} /><small>{T("return flights/week", "Hin+Rück/Woche")}</small></span>
          </div>
        );
      })}
      {!on.length ? <Note tone="warn">{T("No plane flies here.", "Hier fliegt kein Flugzeug.")}</Note> : null}
      {adding ? (
        <div class="box">
          {can.length ? can.slice(0, 12).map((p) => (
            <button type="button" class="row" onClick={() => { const b = bestTrips(g, me, p, r); act(setJob(g, me, p.id, id, b), () => { setAdding(false); sfx("plane_takeoff", 0.7); }); }}>
              <span class="row-main"><b>{PLANE[p.t].name}</b><small>{T("no.", "Nr.")} {p.id} · {seatsTotal(p)} {T("seats", "Sitze")} · {p.jobs.length ? T(`${Math.round(hoursLeft(me, p))} h free`, `${Math.round(hoursLeft(me, p))} h frei`) : T("free", "frei")}</small></span>
              <span class="row-side"><Icon n="plus" /></span>
            </button>
          )) : <Note>{T("No plane of yours can take this route: none has the range, the size or the free hours. Buy or lease one.", "Keines deiner Flugzeuge kann diese Strecke übernehmen: Reichweite, Grösse oder freie Stunden fehlen. Kaufe oder lease eines.")}</Note>}
          <div class="btn-row"><Btn small onClick={() => setAdding(false)}>{T("Cancel", "Abbrechen")}</Btn><Btn small onClick={() => openSheet({ k: "shop" }, true)}>{T("To the shop", "Zum Shop")}</Btn></div>
        </div>
      ) : <Btn onClick={() => setAdding(true)}><Icon n="plus" size={18} /> {T("Add a plane", "Flugzeug hinzufügen")}</Btn>}

      <H>{T("Fares", "Preise")}</H>
      {[0, 1, 2].map((c) => (cap[c] > 0 || (on.length === 0 && c === 0) ? (
        <div class="fare">
          <div class="fare-top"><span>{CLASS_NAMES()[c]}</span><b class="num">{money(ref * mult[c] * r.fare[c])}</b><small class="num">{pct(r.fare[c])} {T("of usual", "vom Üblichen")}</small></div>
          <Slider value={r.fare[c]} min={0.4} max={2.5} step={0.05} onInput={(v) => setF(c, v)} label={CLASS_NAMES()[c]} />
          {cap[c] > 0 ? <div class="fare-bot"><Bar v={pax[c] / cap[c]} /><small class="num">{int(pax[c])} / {int(cap[c])} {T("seats", "Sitze")} · {int(fc.week.dem[c])} {T("want to fly", "wollen fliegen")}</small></div> : null}
        </div>
      ) : null))}
      <div class="btn-row">
        <Btn onClick={() => { suggestFares(g, r); sfx("cash", 0.5); emit(); }} disabled={!on.length}>{T("Suggest fares", "Preise vorschlagen")}</Btn>
      </div>
      {on.some((p) => p.fr) ? <>
        <H>{T("Freight", "Fracht")}</H>
        <div class="fare route-freight">
          <div class="fare-top"><span>{T("Price per tonne", "Preis pro Tonne")}</span><b class="num">{money(tonneRate(r.dist, yearOf(g.week)) * (r.ff ?? 1))}</b><small class="num">{pct(r.ff ?? 1)} {T("of usual", "vom Üblichen")}</small></div>
          <Slider value={r.ff ?? 1} min={0.5} max={2} step={0.05} onInput={(v) => { r.ff = v; emit(); }} label={T("Freight price", "Frachtpreis")} />
          {r.fw && r.fw.cap > 0 ? <div class="fare-bot"><Bar v={r.fw.t / r.fw.cap} /><small class="num">{int(r.fw.t)} / {int(r.fw.cap)} t · {int(r.fw.dem)} t {T("to ship", "zu verschicken")} · {money(r.fw.rev)}/{T("wk", "Wo.")}</small></div> : <small>{T("Numbers after the first week of flying.", "Zahlen nach der ersten Flugwoche.")}</small>}
        </div>
        <div class="btn-row"><Btn onClick={() => { r.ff = suggestFreight(g, me, r); sfx("cash", 0.5); emit(); }}>{T("Suggest a freight price", "Frachtpreis vorschlagen")}</Btn></div>
      </> : null}
      {rivals.length ? <><H>{T("Rivals on this route", "Rivalen auf dieser Strecke")}</H>{rivals.map((x) => { const o = x.routes.find((q) => q.a === r.a && q.b === r.b)!; return <div class="row static"><span class="row-main"><b><i class="dot" style={{ background: x.color }} />{x.name}</b><small>{int(o.last.legs)} {T("flights/week", "Flüge/Woche")}</small></span><span class="row-side num">{money(ref * o.fare[0])}<small>{CLASS_NAMES()[0]}</small></span></div>; })}</> : null}
      {r.hist.length > 1 ? <><H>{T("Profit by month", "Gewinn pro Monat")}</H><Chart data={r.hist} fmt={money} /></> : null}
      <div class="btn-row end">
        <Btn kind="danger" small onClick={() => overlay({ k: "confirm", text: T(`Close the route ${routeName(r)}? Its planes become free.`, `Die Strecke ${routeName(r)} schliessen? Ihre Flugzeuge werden frei.`), yes: T("Close route", "Strecke schliessen"), run: () => { closeRoute(g, me, id); closeAll(); } })}><Icon n="trash" size={16} /> {T("Close route", "Strecke schliessen")}</Btn>
      </div>
    </Frame>
  );
}
/** How often a plane should fly a route: the number of trips with the best forecast. */
function bestTrips(g: Game, me: Airline, p: Plane, r: Route): number {
  const max = maxTrips(me, p, r.dist, r.id);
  let best = max, bp = -Infinity;
  const old = p.jobs;
  for (const rt of new Set([max, Math.ceil(max * 0.75), Math.ceil(max * 0.5), Math.ceil(max * 0.25), 1])) {
    if (rt < 1) continue;
    p.jobs = [...old.filter((j) => j.r !== r.id), { r: r.id, rt }];
    const f = forecast(g, me, r).profit;
    if (f > bp) { bp = f; best = rt; }
  }
  p.jobs = old;
  return best;
}

// ---------- Fleet ----------
function planeStatus(g: Game, p: Plane): [string, string] {
  if (p.ready > g.week) return [T(`Arrives in ${p.ready - g.week} weeks`, `Kommt in ${p.ready - g.week} Wochen`), "warn"];
  if (p.down > g.week) return [T(`Workshop: ${p.down - g.week} weeks`, `Werft: ${p.down - g.week} Wochen`), "warn"];
  if (!p.jobs.length) return [T("Stands idle", "Steht herum"), "bad"];
  return [T(`${p.jobs.length} ${p.jobs.length === 1 ? "route" : "routes"}`, `${p.jobs.length} ${p.jobs.length === 1 ? "Strecke" : "Strecken"}`), ""];
}
function FleetSheet() {
  const g = g0(), me = player(g);
  const list = [...me.planes].sort((a, b) => (a.jobs.length ? 1 : 0) - (b.jobs.length ? 1 : 0) || a.id - b.id);
  const seats = me.planes.reduce((s, p) => s + seatsTotal(p), 0);
  const tired = me.planes.filter((p) => p.cond < 0.5 && p.ready <= g.week && p.down <= g.week).sort((a, b) => a.cond - b.cond);
  const wornAll = tired.length;
  const worn = tired.slice(0, Math.max(1, Math.ceil(me.planes.length / 6)));
  const wornCost = worn.reduce((s, p) => s + overhaulCost(g, p), 0);
  // What each plane brought last week, after its own costs.
  const net = (p: Plane) => { const n = p.jobs.length ? planeNet(g, me, p) : null; return n === null ? "" : <> · <b class={n >= 0 ? "good" : "bad"}>{moneySigned(n)}/{T("wk", "Wo.")}</b></>; };
  return (
    <Frame title={T("Fleet", "Flotte")} sub={T(`${me.planes.length} planes · ${int(seats)} seats`, `${me.planes.length} Flugzeuge · ${int(seats)} Sitze`)} icon="plane"
      foot={<Btn kind="main" wide tut="8" onClick={() => openSheet({ k: "shop" }, true)}><Icon n="shop" size={18} /> {T("Buy or lease planes", "Flugzeuge kaufen oder leasen")}</Btn>}>
      {worn.length ? <>
        <Btn disabled={!canPay(g, me, wornCost)} onClick={() => {
          let n = 0;
          for (const p of worn) if (overhaul(g, me, p.id).ok) n++;
          if (n) { sfx("stamp"); toast(T(`${n} ${n === 1 ? "plane is" : "planes are"} in the workshop for three weeks.`, `${n} ${n === 1 ? "Flugzeug ist" : "Flugzeuge sind"} drei Wochen in der Werft.`), "good"); }
          emit();
        }}>{T(`Overhaul the ${worn.length === 1 ? "plane" : worn.length + " planes"} in the worst shape`, worn.length === 1 ? "Das Flugzeug im schlechtesten Zustand überholen" : `Die ${worn.length} Flugzeuge im schlechtesten Zustand überholen`)} · {money(wornCost)}</Btn>
        <Note>{T(`${wornAll} of your planes are below half condition: they break down more often. Only a sixth of the fleet goes to the workshop at a time, so the rest keeps flying.`, `${wornAll} deiner Flugzeuge sind unter halbem Zustand: Sie haben öfter Pannen. Es geht immer nur ein Sechstel der Flotte in die Werft, damit der Rest weiterfliegt.`)}</Note>
      </> : null}
      {list.map((p) => {
        const t = PLANE[p.t], st = planeStatus(g, p);
        return (
          <button type="button" class="row" onClick={() => openSheet({ k: "plane", id: p.id }, true)}>
            <PlaneArt t={t} size={44} color={me.color} />
            <span class="row-main"><b>{t.name} <small>{T("no.", "Nr.")} {p.id}</small></b><small class={st[1]}>{st[0]} · {Math.round(planeAge(g, p))} {T("years", "Jahre")}{p.own ? "" : " · " + T("leased", "geleast")}{net(p)}</small></span>
            <span class="row-side"><Bar v={p.cond} /><small>{T("condition", "Zustand")}</small></span>
          </button>
        );
      })}
      {me.planes.some((p) => p.jobs.length) ? <Note>{T("The amount on each plane is what it brought last week after its crews, its lease and its share of the office.", "Der Betrag bei jedem Flugzeug ist, was es letzte Woche nach Crews, Leasing und Büroanteil gebracht hat.")}</Note> : null}
      <H>{T("Maintenance", "Wartung")}</H>
      <Seg value={me.maint} onChange={(v) => { me.maint = v as 0 | 1 | 2; emit(); }} options={[[0, T("Thrifty", "Sparsam")], [1, T("Standard", "Normal")], [2, T("Thorough", "Gründlich")]]} />
      <Note>{[T("Thrifty: cheaper, but planes wear out faster and break down more often. Guests notice.", "Sparsam: billiger, aber die Flugzeuge altern schneller und haben mehr Pannen. Die Gäste merken es."), T("Standard: what the maker's handbook asks for.", "Normal: was das Handbuch des Herstellers verlangt."), T("Thorough: dearer, planes stay in good condition and your name gains.", "Gründlich: teurer, die Flugzeuge bleiben gut in Schuss, und dein Ruf gewinnt.")][me.maint]}</Note>
    </Frame>
  );
}

const PRESETS = (): [string, Layout][] => [
  [T("All economy", "Nur Economy"), { b: 0, f: 0 }],
  [T("Two classes", "Zwei Klassen"), { b: 0.16, f: 0 }],
  [T("Three classes", "Drei Klassen"), { b: 0.18, f: 0.06 }],
  [T("Premium", "Premium"), { b: 0.36, f: 0.12 }],
];
function LayoutEditor({ t, lay, onChange }: { t: PlaneType; lay: Layout; onChange: (l: Layout) => void }) {
  const s = seatsOf(t, lay);
  if (t.kind === "sst") return <Note>{T(`Supersonic cabin: ${s.b} business and ${s.f} first-class seats, nothing else fits.`, `Überschallkabine: ${s.b} Business- und ${s.f} First-Sitze, mehr passt nicht.`)}</Note>;
  const set = (l: Layout) => { if (l.b + l.f <= 0.9) onChange({ b: Math.round(l.b * 100) / 100, f: Math.round(l.f * 100) / 100 }); };
  return (
    <div class="layout">
      <div class="cabin" aria-hidden="true"><i class="k2" style={{ flex: Math.max(0.0001, lay.f) }} /><i class="k1" style={{ flex: Math.max(0.0001, lay.b) }} /><i class="k0" style={{ flex: Math.max(0.0001, 1 - lay.b - lay.f) }} /></div>
      <div class="stats">
        <Stat label={CLASS_NAMES()[0]} value={s.e} />
        <Stat label={CLASS_NAMES()[1]} value={s.b} />
        <Stat label={CLASS_NAMES()[2]} value={s.f} />
      </div>
      <div class="chips">{PRESETS().map(([n, l]) => <button type="button" class={`chip-btn ${Math.abs(l.b - lay.b) < 0.005 && Math.abs(l.f - lay.f) < 0.005 ? "on" : ""}`} onClick={() => { sfx("ui_click", 0.6); onChange(l); }}>{n}</button>)}</div>
      <label class="lbl">{CLASS_NAMES()[1]} <Slider value={lay.b} min={0} max={0.6} step={0.02} onInput={(v) => set({ b: v, f: lay.f })} label={CLASS_NAMES()[1]} /></label>
      <label class="lbl">{CLASS_NAMES()[2]} <Slider value={lay.f} min={0} max={0.4} step={0.02} onInput={(v) => set({ b: lay.b, f: v })} label={CLASS_NAMES()[2]} /></label>
      <Note>{T("A business seat takes the room of two economy seats and sells for about twice as much; a first-class seat takes three and sells for nearly four times as much. They pay on long routes between rich cities.", "Ein Business-Sitz braucht den Platz von zwei Economy-Sitzen und kostet etwa das Doppelte; ein First-Sitz braucht drei und kostet fast das Vierfache. Sie lohnen sich auf langen Strecken zwischen reichen Städten.")}</Note>
    </div>
  );
}

function PlaneSheet({ id }: { id: number }) {
  const g = g0(), me = player(g), p = planeOf(me, id);
  const [lay, setLay] = useState<Layout | null>(null);
  const [assign, setAssign] = useState(false);
  if (!p) return <Frame title={T("Plane", "Flugzeug")}><Note>{T("This plane is gone.", "Dieses Flugzeug ist weg.")}</Note></Frame>;
  const t = PLANE[p.t], st = planeStatus(g, p), age = planeAge(g, p);
  const used = hoursUsed(me, p), tot = weeklyHours(t);
  const s = seatsOf(t, p.lay);
  const waiting = p.ready > g.week;
  const routes = me.routes.filter((r) => !p.jobs.some((j) => j.r === r.id) && canFly(g, t, r.a, r.b) === "ok" && maxTrips(me, p, r.dist, r.id) >= 1);
  const sellText = p.own ? (waiting ? T("Cancel the order", "Bestellung stornieren") : T("Sell", "Verkaufen")) : T("Give back", "Zurückgeben");
  const sellInfo = p.own ? (waiting ? T("You get back half of the deposit.", "Du bekommst die halbe Anzahlung zurück.") : T(`You get ${money(planeValue(g, p) * 0.9)}.`, `Du bekommst ${money(planeValue(g, p) * 0.9)}.`)) : p.leaseEnd > g.week ? T(`The lease runs ${p.leaseEnd - g.week} more weeks: leaving early costs ${money(p.lease * 12)}.`, `Das Leasing läuft noch ${p.leaseEnd - g.week} Wochen: Der Ausstieg kostet ${money(p.lease * 12)}.`) : T("The lease can end without a fee.", "Das Leasing kann ohne Gebühr enden.");
  return (
    <Frame title={`${t.name}`} sub={`${T("no.", "Nr.")} ${p.id} · ${t.maker} · ${KIND(t.kind)}`}>
      <div class="plane-hero"><PlaneArt t={t} size={120} color={me.color} /><div class="stats two">
        <Stat label={T("Status", "Status")} value={st[0]} tone={st[1] as any} />
        <Stat label={T("Age", "Alter")} value={`${age.toFixed(1).replace(".", getLang() === "de" ? "," : ".")} ${T("years", "Jahre")}`} tone={age > 22 ? "warn" : ""} />
        <Stat label={T("Condition", "Zustand")} value={pct(p.cond)} sub={<Bar v={p.cond} />} />
        <Stat label={p.own ? T("Worth", "Wert") : T("Lease a week", "Leasing pro Woche")} value={money(p.own ? planeValue(g, p) : p.lease)} />
      </div></div>
      <div class="stats">
        {p.fr ? <Stat label={T("Freight", "Fracht")} value={`${num(tonnesOf(t))} t`} sub={T("a freighter", "ein Frachter")} /> : <Stat label={T("Seats", "Sitze")} value={s.e + s.b + s.f} sub={`${s.e} · ${s.b} · ${s.f}`} />}
        <Stat label={T("Range", "Reichweite")} value={km(t.range)} />
        <Stat label={T("Hours a week", "Stunden pro Woche")} value={`${Math.round(used)} / ${tot}`} sub={<Bar v={used / tot} tone="" />} />
      </div>
      {age > 20 ? <Note tone="warn">{T("An old plane: upkeep grows every year, and guests prefer newer cabins.", "Ein altes Flugzeug: Der Unterhalt wächst jedes Jahr, und die Gäste mögen neuere Kabinen lieber.")}</Note> : null}
      {(() => { const n = p.jobs.length ? planeNet(g, me, p) : null; return n === null ? null : <Note tone={n >= 0 ? "good" : "bad"}>{n >= 0 ? T(`Last week it brought ${moneySigned(n)} after its crews${p.own ? "" : ", its lease"} and its share of the office.`, `Letzte Woche brachte es ${moneySigned(n)} nach Crews${p.own ? "" : ", Leasing"} und Büroanteil.`) : T(`Last week it lost ${money(-n)} after its crews${p.own ? "" : ", its lease"} and its share of the office. A better route, other fares${p.own ? "" : " or giving it back"} would help.`, `Letzte Woche verlor es ${money(-n)} nach Crews${p.own ? "" : ", Leasing"} und Büroanteil. Eine bessere Strecke, andere Preise${p.own ? "" : " oder die Rückgabe"} würden helfen.`)}</Note>; })()}
      <H>{T("Its routes", "Seine Strecken")}</H>
      {p.jobs.map((j) => { const r = routeOf(me, j.r); return r ? (
        <div class="row static">
          <button type="button" class="row-main as-link" onClick={() => openSheet({ k: "route", id: r.id }, true)}><b>{routeName(r)}</b><small>{km(r.dist)} · {hoursText(flightHours(t, r.dist))}</small></button>
          <span class="row-side"><Stepper value={j.rt} min={0} max={Math.max(j.rt, maxTrips(me, p, r.dist, r.id))} onChange={(v) => act(setJob(g, me, p.id, r.id, v))} /><small>{T("return flights/week", "Hin+Rück/Woche")}</small></span>
        </div>) : null; })}
      {!p.jobs.length ? <Note tone="warn">{T("No route yet. A plane on the ground only costs money.", "Noch keine Strecke. Ein Flugzeug am Boden kostet nur Geld.")}</Note> : null}
      {assign ? (
        <div class="box">
          {routes.length ? routes.slice(0, 14).map((r) => (
            <button type="button" class="row" onClick={() => act(setJob(g, me, p.id, r.id, bestTrips(g, me, p, r)), () => { setAssign(false); sfx("plane_takeoff", 0.7); })}>
              <span class="row-main"><b>{routeName(r)}</b><small>{km(r.dist)}</small></span><span class="row-side"><Icon n="plus" /></span>
            </button>
          )) : <Note>{T("None of your routes suits this plane, or it has no hours left.", "Keine deiner Strecken passt zu diesem Flugzeug, oder es hat keine Stunden mehr frei.")}</Note>}
          <div class="btn-row"><Btn small onClick={() => setAssign(false)}>{T("Cancel", "Abbrechen")}</Btn><Btn small onClick={() => { focusCity(me.hub); startPick(me.hub); }}>{T("New route", "Neue Strecke")}</Btn></div>
        </div>
      ) : <Btn onClick={() => setAssign(true)}><Icon n="plus" size={18} /> {T("Put on a route", "Auf eine Strecke setzen")}</Btn>}

      <H>{T("Cabin", "Kabine")}</H>
      <LayoutEditor t={t} lay={lay ?? p.lay} onChange={setLay} />
      {lay && (lay.b !== p.lay.b || lay.f !== p.lay.f) ? (
        <div class="btn-row"><Btn small onClick={() => setLay(null)}>{T("Undo", "Verwerfen")}</Btn><Btn kind="main" small onClick={() => act(setLayout(g, me, p.id, lay, waiting), () => { setLay(null); sfx("stamp", 0.7); })}>{waiting ? T("Change the order (free)", "Bestellung ändern (gratis)") : T(`Refit · ${money(refitCost(g, p))} · 1 week`, `Umbauen · ${money(refitCost(g, p))} · 1 Woche`)}</Btn></div>
      ) : null}

      <H>{T("Workshop", "Werft")}</H>
      {!waiting ? <div class="box"><p>{T("An overhaul brings the plane back to top condition. It stands for three weeks. Every six years a big check happens by itself.", "Eine Überholung bringt das Flugzeug wieder in Topzustand. Es steht drei Wochen. Alle sechs Jahre gibt es von selbst eine grosse Kontrolle.")}</p>
        <Btn disabled={p.cond > 0.9 || p.down > g.week} onClick={() => act(overhaul(g, me, p.id), () => sfx("stamp", 0.7))}><Icon n="wrench" size={18} /> {T("Overhaul", "Überholen")} · {money(overhaulCost(g, p))}</Btn>
        {!p.fr && p.own && canFreight(t) ? <><p>{T(`Make it a freighter: it carries ${num(tonnesOf(t))} t of freight on its routes instead of passengers. ${CONVERT_WEEKS} weeks in the workshop, a second life for an old plane.`, `Zum Frachter umbauen: Es trägt auf seinen Strecken ${num(tonnesOf(t))} t Fracht statt Passagieren. ${CONVERT_WEEKS} Wochen in der Werft, ein zweites Leben für ein altes Flugzeug.`)}</p>
        <Btn disabled={p.down > g.week} onClick={() => overlay({ k: "confirm", text: T(`Make ${t.name} no. ${p.id} a freighter for ${money(convertCost(g, p))}?`, `${t.name} Nr. ${p.id} für ${money(convertCost(g, p))} zum Frachter umbauen?`), yes: T("Convert", "Umbauen"), run: () => act(convert(g, me, p.id) as any, () => sfx("stamp", 0.7)) })}><Icon n="wrench" size={18} /> {T("Make it a freighter", "Zum Frachter umbauen")} · {money(convertCost(g, p))}</Btn></> : null}</div> : null}
      <div class="box"><p>{sellInfo}</p>
        <Btn kind="danger" onClick={() => overlay({ k: "confirm", text: `${sellText}: ${t.name} ${T("no.", "Nr.")} ${p.id}? ${sellInfo}`, yes: sellText, run: () => { const res = sellPlane(g, me, p.id); if (res.ok) { sfx("cash"); closeSheet(); } } })}>{sellText}</Btn></div>
    </Frame>
  );
}

// ---------- Shop ----------
let shopKey = "", shopVal: Idea[] = [];
/** The planners' idea for every type on sale (worked out once a month, or when the fleet or the network changes). */
function shopIdeas(g: Game, me: Airline): Idea[] {
  const key = `${g.seed}|${Math.floor(g.week / 4)}|${me.routes.length}|${me.bases.length}|${me.planes.length}`;
  if (key !== shopKey) { shopKey = key; shopVal = typeIdeas(g, me); }
  return shopVal;
}
let usedKey = "", usedVal = new Map<number, Idea | null>();
function usedIdeas(g: Game, me: Airline): Map<number, Idea | null> {
  const key = `${g.seed}|${Math.floor(g.week / 4)}|${me.routes.length}|${me.bases.length}|${me.planes.length}|${g.used.map((u) => u.id).join()}`;
  if (key !== usedKey) { usedKey = key; usedVal = new Map(g.used.map((u) => [u.id, usedIdea(g, me, u)])); }
  return usedVal;
}
/** The best type to add, by what it would bring after a lease (as the guide and the advice say). */
function bestOf(g: Game, ideas: Idea[]): string {
  let best = "", top = 0;
  for (const i of ideas) { const sc = i.leased - 0.25 * leaseRate(g, i.t); if (sc > top) { top = sc; best = i.t.id; } }
  return best;
}
const ideaLine = (i: Idea | null | undefined, v: number) => i
  ? v > 0 ? <small class="good">≈ {moneySigned(v)}/{T("wk", "Wo.")} · {cityName(i.a)} – {cityName(i.b)}</small> : <small class="bad">{T("Would lose money on every route from your bases", "Verlöre auf jeder Strecke ab deinen Basen Geld")}</small>
  : <small class="warn">{T("No route from your bases", "Keine Strecke ab deinen Basen")}</small>;
function ShopSheet({ tab, type }: { tab?: "new" | "used"; type?: string }) {
  const g = g0(), me = player(g), year = yearOf(g.week);
  const [lay, setLay] = useState<Layout | null>(null);
  const cur = tab ?? "new";
  if (type) {
    const t = PLANE[type];
    const l = lay ?? defaultLayout(t, year);
    const price = newPrice(g, t), isNew = year - t.from < 1;
    const s = seatsOf(t, l);
    const done = (what: string) => { sfx("plane_buy"); setLay(null); toast(what, "good"); closeSheet(); };
    const idea = shopIdeas(g, me).find((i) => i.t.id === t.id) ?? null;
    // Before an order the planners think loses money, they say so once more.
    const careful = (how: "buy" | "lease", run: () => void) => {
      const v = idea ? (how === "buy" ? idea.owned : idea.leased) : null;
      if (v !== null && v >= 0) { run(); return; }
      overlay({ k: "confirm", text: v === null
        ? T(`Your planners find no new route from your bases for a ${t.name}. ${how === "buy" ? "Buy" : "Lease"} it anyway?`, `Deine Planer finden ab deinen Basen keine neue Strecke für eine ${t.name}. Trotzdem ${how === "buy" ? "kaufen" : "leasen"}?`)
        : T(`Your planners think a ${t.name} would lose about ${money(-v)} a week even on its best route (${cityName(idea!.a)} – ${cityName(idea!.b)}), after its crews, its share of the office${how === "lease" ? " and its lease" : ""}. ${how === "buy" ? "Buy" : "Lease"} it anyway?`, `Deine Planer rechnen damit, dass eine ${t.name} selbst auf ihrer besten Strecke (${cityName(idea!.a)} – ${cityName(idea!.b)}) etwa ${money(-v)} pro Woche verliert, nach Crews, Büroanteil${how === "lease" ? " und Leasing" : ""}. Trotzdem ${how === "buy" ? "kaufen" : "leasen"}?`),
        yes: how === "buy" ? T("Buy anyway", "Trotzdem kaufen") : T("Lease anyway", "Trotzdem leasen"), run });
    };
    const onOrder = me.planes.filter((p) => p.own && p.ready > g.week).length;
    return (
      <Frame title={t.name} sub={`${t.maker} · ${KIND(t.kind)} · ${T("since", "seit")} ${t.from}`}
        foot={<>
          <Btn wide tut="10" onClick={() => careful("lease", () => { const r = orderPlane(g, me, t.id, "lease", l); act(r, () => done(T("Leased. It arrives in 4 weeks.", "Geleast. Es kommt in 4 Wochen."))); })}>{T("Lease", "Leasen")}<small>{money(leaseRate(g, t))}/{T("week", "Woche")}</small></Btn>
          <Btn kind="main" wide tut="10" onClick={() => careful("buy", () => { const r = orderPlane(g, me, t.id, "buy", l); act(r, () => done(T(`Ordered. It arrives in ${deliveryWeeks(g, t)} weeks.`, `Bestellt. Es kommt in ${deliveryWeeks(g, t)} Wochen.`))); })}>{T("Buy", "Kaufen")}<small>{money(price)}</small></Btn>
          {buildsFreighter(t) ? <Btn wide onClick={() => { const extra = freighterPrice(g, t) - newPrice(g, t); if (!canPay(g, me, freighterPrice(g, t))) { act({ ok: false, why: "money" }); return; } const r = orderPlane(g, me, t.id, "buy", { b: 0, f: 0 }); act(r, () => { if (r.ok && r.plane) { r.plane.fr = true; me.cash -= extra; } done(T(`Freighter ordered. It arrives in ${deliveryWeeks(g, t)} weeks.`, `Frachter bestellt. Er kommt in ${deliveryWeeks(g, t)} Wochen.`)); }); }}>{T("Buy as a freighter", "Als Frachter kaufen")}<small>{money(freighterPrice(g, t))} · {num(tonnesOf(t))} t</small></Btn> : null}
        </>}>
        <div class="plane-hero"><PlaneArt t={t} size={130} color={me.color} /><p class="blurb">{getLang() === "de" ? t.de : t.en}</p></div>
        <div class="stats">
          <Stat label={T("Seats", "Sitze")} value={s.e + s.b + s.f} sub={`${s.e} · ${s.b} · ${s.f}`} />
          <Stat label={T("Range", "Reichweite")} value={km(t.range)} />
          <Stat label={T("Speed", "Tempo")} value={`${int(t.speed)} km/h`} />
          <Stat label={T("Fuel per seat", "Treibstoff pro Sitz")} value={`${((t.burn / t.seats) * 100).toFixed(1).replace(".", getLang() === "de" ? "," : ".")} l/100 km`} />
          <Stat label={T("Needs at least", "Braucht mindestens")} value={AIRPORT(Math.max(1, t.size - 1))} />
          <Stat label={T("Delivery", "Lieferung")} value={T(`${deliveryWeeks(g, t)} weeks`, `${deliveryWeeks(g, t)} Wochen`)} />
        </div>
        {idea ? <Note tone={idea.leased > 0 ? "good" : idea.owned > 0 ? "warn" : "bad"}>{T(`Your planners' best idea for it: ${routeName(idea)}. After its crews and its share of the office it would bring about ${moneySigned(idea.owned)} a week bought, ${moneySigned(idea.leased)} leased.`, `Die beste Idee deiner Planer dafür: ${routeName(idea)}. Nach Crews und Büroanteil brächte es gekauft etwa ${moneySigned(idea.owned)} pro Woche, geleast ${moneySigned(idea.leased)}.`)}{idea.owned > 0 ? T(` Bought, it pays for itself in about ${Math.max(1, Math.round(price / (idea.owned * 52)))} years.`, ` Gekauft hat es sich in etwa ${Math.max(1, Math.round(price / (idea.owned * 52)))} Jahren bezahlt.`) : ""}</Note> : <Note tone="warn">{T("Your planners find no new route from your bases that this plane could fly.", "Deine Planer finden von deinen Basen aus keine neue Strecke, die dieses Flugzeug fliegen könnte.")}</Note>}
        {!canLease(me) ? <Note>{T("Leasing: the lessors hand you as many planes as you own, plus one. Buy a plane to lease another.", "Leasing: Die Leasingfirmen geben dir so viele Flugzeuge, wie du besitzt, plus eines. Kaufe eines, um ein weiteres zu leasen.")}</Note> : null}
        {onOrder >= orderSlots(g, me) ? <Note>{T(`Buying: ${onOrder} of ${orderSlots(g, me)} places in the maker's queue are taken. Wait for a delivery (every six planes in service bring one more place).`, `Kaufen: ${onOrder} von ${orderSlots(g, me)} Plätzen in der Warteschlange des Herstellers sind belegt. Warte auf eine Lieferung (je sechs Flugzeuge im Dienst bringen einen Platz mehr).`)}</Note> : null}
        {isNew ? <Note tone="good">{T("Brand new: the first buyers get 12% off, but wait longer.", "Brandneu: Die ersten Käufer bekommen 12% Rabatt, warten aber länger.")}</Note> : null}
        {t.to - year <= 1 ? <Note tone="warn">{T("The maker is about to stop building this type.", "Der Hersteller stellt diesen Typ bald ein.")}</Note> : null}
        <H>{T("Cabin", "Kabine")}</H>
        <LayoutEditor t={t} lay={l} onChange={setLay} />
        <Note>{T("Buying: 30% now, the rest on delivery; the plane is yours and counts towards your company's value. Leasing: a weekly rate, here in four weeks, for at least a year.", "Kaufen: 30% jetzt, der Rest bei Lieferung; das Flugzeug gehört dir und zählt zum Firmenwert. Leasen: ein Wochenpreis, in vier Wochen da, mindestens ein Jahr.")}</Note>
      </Frame>
    );
  }
  const list = onSale(year).sort((a, b) => listPrice(a, year) - listPrice(b, year));
  const ideas = cur === "new" ? shopIdeas(g, me) : [];
  const pick = bestOf(g, ideas);
  const usedI = cur === "used" ? usedIdeas(g, me) : null;
  return (
    <Frame title={T("Aircraft shop", "Flugzeug-Shop")} sub={T(`You have ${money(me.cash)}`, `Du hast ${money(me.cash)}`)} icon="shop">
      <Seg value={cur} onChange={(v) => { S.ui.sheet = { k: "shop", tab: v }; emit(); }} options={[["new", T("New", "Neu")], ["used", T(`Used (${g.used.length})`, `Gebraucht (${g.used.length})`)]]} />
      {cur === "new" ? <Note>{T("Under each plane: what your planners think it would bring a week on its best new route, leased, after its crews and its share of the office.", "Unter jedem Flugzeug: was es nach Meinung deiner Planer geleast auf seiner besten neuen Strecke pro Woche brächte, nach Crews und Büroanteil.")}</Note> : null}
      {cur === "new" ? list.map((t) => (
        <button type="button" class={`row ${t.id === pick ? "pick" : ""}`} data-tut={t.id === pick ? "9" : undefined} onClick={() => { setLay(null); openSheet({ k: "shop", tab: "new", type: t.id }, true); }}>
          <PlaneArt t={t} size={48} color={me.color} />
          <span class="row-main"><b>{t.name}{year - t.from < 1 ? <em class="tag">{T("new", "neu")}</em> : null}{t.id === pick ? <em class="tag good">{T("best pick", "beste Wahl")}</em> : null}</b><small>{t.seats} {T("seats", "Sitze")} · {km(t.range)} · {KIND(t.kind)}</small>{ideaLine(ideas.find((i) => i.t.id === t.id), ideas.find((i) => i.t.id === t.id)?.leased ?? 0)}</span>
          <span class="row-side num">{money(newPrice(g, t))}<small>{money(leaseRate(g, t))}/{T("wk", "Wo.")}</small></span>
        </button>
      )) : null}
      {cur === "used" ? (g.used.length ? g.used.map((u) => {
        const t = PLANE[u.t];
        return (
          <div class="row static">
            <PlaneArt t={t} size={48} color={me.color} />
            <span class="row-main"><b>{t.name}</b><small>{Math.round((g.week - u.born) / 52)} {T("years", "Jahre")} · {t.seats} {T("seats", "Sitze")} · {km(t.range)}</small>{ideaLine(usedI?.get(u.id), usedI?.get(u.id)?.owned ?? 0)}<Bar v={u.cond} /></span>
            <span class="row-side"><Btn small kind="main" onClick={() => act(buyUsed(g, me, u.id), () => { sfx("plane_buy"); toast(T("Bought. It arrives in 2 weeks.", "Gekauft. Es kommt in 2 Wochen."), "good"); })}>{money(u.price)}</Btn></span>
          </div>
        );
      }) : <Note>{T("Nothing on the used market right now.", "Im Moment gibt es nichts auf dem Gebrauchtmarkt.")}</Note>) : null}
      {cur === "used" ? <Note>{T("Used planes are cheap and come within two weeks, but they are older: more upkeep, more breakdowns, and a lower resale value. The bar shows their condition.", "Gebrauchte sind günstig und in zwei Wochen da, aber älter: mehr Unterhalt, mehr Pannen und ein tieferer Wiederverkaufswert. Der Balken zeigt den Zustand.")}</Note> : null}
    </Frame>
  );
}

// ---------- Money ----------
const COST_NAMES = (): [string, keyof Airline["cur"]["costs"]][] => [[T("Fuel", "Treibstoff"), "fuel"], [T("Crews", "Crews"), "crew"], [T("Upkeep", "Unterhalt"), "maint"], [T("Airport fees", "Flughafengebühren"), "fees"], [T("Service & sales", "Service & Verkauf"), "service"], [T("Leasing", "Leasing"), "lease"], [T("Office", "Verwaltung"), "overhead"], [T("Interest", "Zinsen"), "interest"], [T("Other", "Sonstiges"), "other"]];

function MoneySheet({ tab }: { tab?: string }) {
  const g = g0(), me = player(g), year = yearOf(g.week);
  const cur = (tab ?? "now") as "now" | "loans" | "fuel" | "shares" | "reports";
  const set = (v: string) => { S.ui.sheet = { k: "money", tab: v as any }; emit(); };
  const parts = valueParts(g, me);
  const limit = creditLimit(g, me), rate = loanRate(g, me);
  const stepV = niceStep(limit / 8);
  const lastM = me.months.slice(-12);
  const costs12 = COST_NAMES().map(([n, k]) => [n, lastM.reduce((s, m) => s + m.costs[k], 0) + me.cur.costs[k]] as [string, number]);
  const deal = me.fuelDeal && me.fuelDeal.until > g.week ? me.fuelDeal : null;
  const [fm, setFm] = useState(12);
  const [fs, setFs] = useState(1);
  const pubOk = canGoPublic(g, me);
  return (
    <Frame title={T("Money", "Geld")} sub={`${T("Cash", "Kasse")} ${money(me.cash)} · ${T("Debt", "Schulden")} ${money(me.debt)}`} icon="money">
      <Seg value={cur} onChange={set} options={[["now", T("Value", "Wert")], ["reports", T("Reports", "Berichte")], ["loans", T("Loans", "Kredite")], ["fuel", T("Fuel", "Treibstoff")], ["shares", T("Shares", "Aktien")]]} />
      {cur === "now" ? <>
        <div class="formula">
          <div><span>{T("Planes you own", "Eigene Flugzeuge")}</span><b class="num">{money(parts.fleet)}</b></div>
          <div><span>+ {T("Cash", "Kasse")}</span><b class="num">{money(parts.cash)}</b></div>
          <div><span>− {T("Debt", "Schulden")}</span><b class="num">{money(parts.debt)}</b></div>
          <div><span>+ 5 × {T("profit of the last year", "Gewinn des letzten Jahres")}</span><b class="num">{money(parts.profit)}</b></div>
          <div class="sum"><span>= {T("Company value", "Firmenwert")}</span><b class="num">{money(me.value)}</b></div>
          {me.pct < 1 ? <div><span>{T("Your part", "Dein Anteil")} ({pct(me.pct)})</span><b class="num">{money(me.value * me.pct)}</b></div> : null}
        </div>
        {g.mode !== "sandbox" ? <Note>{T(`Your score is your part of the company value, in thousands of dollars: ${int(scoreOf(g))} points now. ${g.mode === "career" ? "It counts at the end of 2040; your best so far is sent at every year's end." : "It counts when the ten years are over."}`, `Deine Punkte sind dein Anteil am Firmenwert in tausend Dollar: jetzt ${int(scoreOf(g))} Punkte. ${g.mode === "career" ? "Gezählt wird Ende 2040; dein bisher bester Stand wird an jedem Jahresende gesendet." : "Gezählt wird, wenn die zehn Jahre um sind."}`)}</Note> : <Note>{T("Sandbox: no score is sent.", "Sandkasten: Es werden keine Punkte gesendet.")}</Note>}
        <H>{T("This month so far", "Dieser Monat bisher")}</H>
        <div class="stats two">
          <Stat label={T("Income", "Einnahmen")} value={money(me.cur.rev)} />
          <Stat label={T("Costs", "Kosten")} value={money(sumCosts(me.cur.costs))} />
        </div>
        <H>{T("Where the money goes (12 months)", "Wohin das Geld geht (12 Monate)")}</H>
        <Stack parts={costs12} />
        <div class="stats two">
          <Stat label={T("Good name", "Ruf")} value={`${Math.round(me.rep)} / 100`} sub={<Bar v={me.rep / 100} />} />
          <Stat label={T("Crew pay", "Crew-Löhne")} value={pct(me.wage)} sub={T("of the usual", "vom Üblichen")} />
        </div>
      </> : null}
      {cur === "reports" ? <Reports me={me} g={g} /> : null}
      {cur === "loans" ? <>
        <div class="stats">
          <Stat label={T("Debt", "Schulden")} value={money(me.debt)} />
          <Stat label={T("The bank lends up to", "Die Bank leiht bis")} value={money(limit)} />
          <Stat label={T("Interest a year", "Zins pro Jahr")} value={pct(rate, 1)} tone={rate > 0.14 ? "warn" : ""} />
        </div>
        <Bar v={limit > 0 ? me.debt / limit : 0} tone={me.debt / limit > 0.8 ? "bad" : ""} />
        <div class="btn-row">
          <Btn onClick={() => act(borrow(g, me, Math.min(stepV, limit - me.debt)), () => sfx("cash"))} disabled={limit - me.debt < 1}>{T("Borrow", "Leihen")} {money(Math.min(stepV, Math.max(0, limit - me.debt)))}</Btn>
          <Btn onClick={() => act(repay(g, me, stepV), () => sfx("cash", 0.6))} disabled={me.debt <= 0 || me.cash <= 0}>{T("Pay back", "Zurückzahlen")} {money(Math.min(stepV, me.debt, Math.max(0, me.cash)))}</Btn>
        </div>
        <Btn small onClick={() => act(repay(g, me, me.debt), () => sfx("cash", 0.6))} disabled={me.debt <= 0 || me.cash <= 0}>{T("Pay back all you can", "Alles zurückzahlen, was geht")}</Btn>
        <Note>{T("The bank lends against your planes and your profit. The more of your limit you use, the higher the interest. If your account falls below the limit for three months, the bank offers one rescue loan. After that it closes the airline.", "Die Bank leiht gegen deine Flugzeuge und deinen Gewinn. Je mehr du vom Rahmen brauchst, desto höher der Zins. Liegt dein Konto drei Monate unter der Grenze, bietet die Bank einen einzigen Rettungskredit an. Danach schliesst sie die Airline.")}</Note>
      </> : null}
      {cur === "fuel" ? <>
        <div class="stats two">
          <Stat label={T("Fuel today, a litre", "Treibstoff heute, pro Liter")} value={fuelText(g.fuel)} />
          <Stat label={T("You pay", "Du zahlst")} value={fuelText(deal ? deal.price * deal.share + g.fuel * (1 - deal.share) : g.fuel)} tone={deal && deal.price < g.fuel ? "good" : ""} />
        </div>
        {g.carbon > 0 ? <Note tone="warn">{T(`Carbon charge: ${fuelText(g.carbon)} a litre on top, for every plane that burns fuel.`, `CO₂-Abgabe: zusätzlich ${fuelText(g.carbon)} pro Liter für jedes Flugzeug, das Treibstoff verbrennt.`)}</Note> : null}
        {deal ? <Note tone="good">{T(`Your contract fixes ${pct(deal.share)} of your fuel at ${fuelText(deal.price)} until ${dateOf(deal.until)}.`, `Dein Vertrag fixiert ${pct(deal.share)} deines Treibstoffs bei ${fuelText(deal.price)} bis ${dateOf(deal.until)}.`)}</Note> : <>
          <H>{T("Sign a fuel contract", "Treibstoffvertrag abschliessen")}</H>
          <Seg value={fm} onChange={setFm} options={[[6, T("6 months", "6 Monate")], [12, T("12 months", "12 Monate")], [24, T("24 months", "24 Monate")]]} />
          <Seg value={fs} onChange={setFs} options={[[0.5, T("Half my fuel", "Die Hälfte")], [1, T("All my fuel", "Alles")]]} />
          <div class="stats two"><Stat label={T("Fixed price", "Fixpreis")} value={fuelText(fuelOffer(g, fm))} /><Stat label={T("Dearer than today by", "Teurer als heute um")} value={pct(fuelOffer(g, fm) / g.fuel - 1, 1)} /></div>
          <Btn kind="main" onClick={() => act(signFuel(g, me, fm, fs), () => { sfx("stamp"); toast(T("Contract signed.", "Vertrag unterschrieben."), "good"); })}>{T("Sign", "Unterschreiben")}</Btn>
          <Note>{T("A contract costs a little more than today's price, and holds it. If fuel jumps, you are safe; if it falls, you still pay the fixed price. The papers often warn before a crisis.", "Ein Vertrag kostet etwas mehr als der heutige Preis und hält ihn fest. Springt der Preis, bist du sicher; fällt er, zahlst du trotzdem den Fixpreis. Die Zeitungen warnen oft vor einer Krise.")}</Note>
        </>}
      </> : null}
      {cur === "shares" ? <>
        <div class="stats two">
          <Stat label={T("You own", "Dir gehört")} value={pct(me.pct)} sub={<Bar v={me.pct} tone={me.pct < 0.5 ? "bad" : "good"} />} />
          <Stat label={T("Company value", "Firmenwert")} value={money(me.value)} />
        </div>
        {!pubOk && me.pct >= 1 ? <Note>{T(`To go public, the airline needs at least five planes and a value of ${money(4_000_000 * priceLevel(year))}.`, `Für den Börsengang braucht die Airline mindestens fünf Flugzeuge und einen Wert von ${money(4_000_000 * priceLevel(year))}.`)}</Note> : null}
        <div class="btn-row">
          <Btn disabled={!pubOk || me.pct - 0.1 < 0.2 - 1e-9} onClick={() => overlay({ k: "confirm", text: T(`Sell 10% of the company for ${money(sharePrice(g, me, 0.1, true))}? The money is yours to invest, but that tenth of the company's value no longer counts for your score.`, `10% der Firma für ${money(sharePrice(g, me, 0.1, true))} verkaufen? Das Geld kannst du investieren, aber dieser Zehntel des Firmenwerts zählt nicht mehr für deine Punkte.`), yes: T("Sell 10%", "10% verkaufen"), run: () => act(sellShares(g, me, 0.1), () => sfx("cash")) })}>{T("Sell 10%", "10% verkaufen")} · {money(sharePrice(g, me, 0.1, true))}</Btn>
          <Btn disabled={me.pct >= 1 - 1e-9} onClick={() => act(buyShares(g, me, Math.min(0.1, 1 - me.pct)), () => sfx("cash", 0.6))}>{T("Buy back 10%", "10% zurückkaufen")} · {money(sharePrice(g, me, Math.min(0.1, 1 - me.pct), false))}</Btn>
        </div>
        <Note>{T("Selling shares brings money without interest. But your score is only your own part of the value, and if you own less than half and lose money two years running, the shareholders replace you: game over.", "Aktien zu verkaufen bringt Geld ohne Zins. Aber deine Punkte sind nur dein eigener Anteil am Wert, und wenn dir weniger als die Hälfte gehört und du zwei Jahre hintereinander Verlust machst, ersetzen dich die Aktionäre: Spiel vorbei.")}</Note>
        {g.flags.takeover ? <Note tone="bad">{T("The shareholders are angry. Make a profit this year or buy back shares.", "Die Aktionäre sind wütend. Mach dieses Jahr Gewinn oder kaufe Aktien zurück.")}</Note> : null}
      </> : null}
    </Frame>
  );
}
const fuelText = (v: number) => (getLang() === "de" ? `${(v * 100).toFixed(1).replace(".", ",")} Cent` : `${(v * 100).toFixed(1)}¢`);
function niceStep(v: number): number {
  if (v <= 0) return 0;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / mag;
  return (f >= 5 ? 5 : f >= 2 ? 2 : 1) * mag;
}
export function Reports({ me, g }: { me: Airline; g: Game }) {
  const months = me.months.slice(-24);
  const years = me.years;
  return (
    <>
      <H>{T("Profit by month", "Gewinn pro Monat")}</H>
      {months.length ? <Chart data={months.map((m) => m.profit)} fmt={money} labels={months.map((m, i) => (i === 0 || i === months.length - 1 || m.m % 12 === 0 ? `${monthName(m.m % 12)} ${String(Math.floor(m.m / 12)).slice(2)}` : ""))} /> : <Note>{T("The first report comes at the end of the month.", "Der erste Bericht kommt am Monatsende.")}</Note>}
      {months.length > 1 ? <><H>{T("Company value", "Firmenwert")}</H><Chart kind="line" data={me.months.map((m) => m.value)} fmt={money} /></> : null}
      {months.length > 1 ? <><H>{T("Seats filled", "Auslastung")}</H><Chart kind="line" data={months.map((m) => m.lf * 100)} fmt={(v) => Math.round(v) + "%"} height={70} /></> : null}
      {months.some((m) => m.fr || m.ch) ? (() => {
        const last = months.slice(-12), rev = last.reduce((a, m) => a + m.rev, 0), fr = last.reduce((a, m) => a + (m.fr ?? 0), 0), ch = last.reduce((a, m) => a + (m.ch ?? 0), 0);
        return <><H>{T("Freight and charters", "Fracht und Charter")}</H><Chart data={months.map((m) => (m.fr ?? 0) + (m.ch ?? 0))} fmt={money} height={70} />
          <Note>{T(`Last 12 months: freight ${money(fr)} (${pct(fr / Math.max(1, rev))} of income), charters ${money(ch)} (${pct(ch / Math.max(1, rev))}).`, `Letzte 12 Monate: Fracht ${money(fr)} (${pct(fr / Math.max(1, rev))} der Einnahmen), Charter ${money(ch)} (${pct(ch / Math.max(1, rev))}).`)}</Note></>;
      })() : null}
      {years.length ? <><H>{T("Year by year", "Jahr für Jahr")}</H>
        <table class="table"><thead><tr><th>{T("Year", "Jahr")}</th><th>{T("Income", "Einnahmen")}</th><th>{T("Profit", "Gewinn")}</th><th>{T("Guests", "Gäste")}</th><th>{T("Value", "Wert")}</th></tr></thead>
          <tbody>{[...years].reverse().slice(0, 30).map((y) => <tr><td>{y.y}</td><td class="num">{money(y.rev)}</td><td class={`num ${y.profit >= 0 ? "good" : "bad"}`}>{money(y.profit)}</td><td class="num">{num(y.pax)}</td><td class="num">{money(y.value)}</td></tr>)}</tbody></table></> : null}
      {g.week - g.start < 5 ? null : <Note>{T("Reports close at the end of every month and every year.", "Berichte schliessen am Ende jedes Monats und jedes Jahres.")}</Note>}
    </>
  );
}

// ---------- Rivals ----------
const AI_KIND = (k: string) => ({ flag: T("Flag carrier", "Staatsairline"), budget: T("Low fares", "Billigflieger"), luxury: T("Luxury", "Luxus"), regional: T("Regional", "Regional"), long: T("Long-haul", "Langstrecke") }[k] ?? "");
function RivalsSheet({ id }: { id?: number }) {
  const g = g0(), me = player(g);
  if (id !== undefined) {
    const a = g.airlines.find((x) => x.id === id);
    if (!a) return <Frame title="?"><Note>–</Note></Frame>;
    const shared = a.routes.filter((r) => me.routes.some((o) => o.a === r.a && o.b === r.b));
    const top = [...a.routes].sort((x, y) => y.last.rev - x.last.rev).slice(0, 6);
    const price = buyoutPrice(g, a);
    const types = new Map<string, number>();
    for (const p of a.planes) types.set(p.t, (types.get(p.t) || 0) + 1);
    return (
      <Frame title={a.name} sub={`${AI_KIND(a.ai?.kind ?? "")} · ${cityName(a.hub)}`}>
        <div class="stats">
          <Stat label={T("Value", "Wert")} value={money(a.value)} />
          <Stat label={T("Planes", "Flugzeuge")} value={a.planes.length} />
          <Stat label={T("Routes", "Strecken")} value={a.routes.length} />
          <Stat label={T("Good name", "Ruf")} value={Math.round(a.rep)} />
          <Stat label={T("Fare level", "Preisniveau")} value={pct(a.ai?.price ?? 1)} />
          <Stat label={T("Last year's profit", "Gewinn letztes Jahr")} value={a.years.length ? money(a.years[a.years.length - 1].profit) : "–"} />
        </div>
        <H>{T("Bases", "Basen")}</H>
        <p class="chips">{a.bases.map((b) => <button type="button" class="chip-btn" onClick={() => focusCity(b, 3)}>{cityName(b)}</button>)}</p>
        <H>{T("Fleet", "Flotte")}</H>
        <p class="chips">{[...types].map(([t, n]) => <span class="chip">{n}× {PLANE[t].name}</span>)}</p>
        {shared.length ? <><H>{T("Routes you both fly", "Strecken, die ihr beide fliegt")}</H>{shared.map((r) => { const mine = findRoute(me, r.a, r.b)!; return <button type="button" class="row" onClick={() => openSheet({ k: "route", id: mine.id }, true)}><span class="row-main"><b>{routeName(r)}</b><small>{T("their fare", "ihr Preis")}: {pct(r.fare[0])} · {T("yours", "deiner")}: {pct(mine.fare[0])}</small></span></button>; })}</> : null}
        <H>{T("Their biggest routes", "Ihre grössten Strecken")}</H>
        {top.map((r) => <div class="row static"><span class="row-main"><b>{routeName(r)}</b><small>{int(r.last.legs)} {T("flights/week", "Flüge/Woche")}</small></span><span class="row-side num">{money(r.last.rev)}<small>{T("a week", "pro Woche")}</small></span></div>)}
        <div class="box"><p>{T(`Buying ${a.name} would cost ${money(price)}: you get its planes and routes. It only sells when it is clearly smaller than you.`, `${a.name} zu kaufen würde ${money(price)} kosten: Du bekommst ihre Flugzeuge und Strecken. Sie verkauft nur, wenn sie klar kleiner ist als du.`)}</p>
          <Btn disabled={!canBuyOut(g, a)} onClick={() => overlay({ k: "confirm", text: T(`Buy ${a.name} for ${money(price)}?`, `${a.name} für ${money(price)} kaufen?`), yes: T("Buy the airline", "Airline kaufen"), run: () => { if (buyOut(g, a.id)) { sfx("stamp"); toast(T(`${a.name} is yours.`, `${a.name} gehört dir.`), "good"); closeSheet(); } else fail(whyText("money")); } })}>{T("Buy this airline", "Diese Airline kaufen")}</Btn></div>
      </Frame>
    );
  }
  const list = g.airlines.filter((a) => a.alive).sort((a, b) => b.value - a.value);
  return (
    <Frame title={T("Airlines", "Airlines")} sub={T("Ranked by company value", "Rangliste nach Firmenwert")} icon="rivals">
      <label class="toggle"><input type="checkbox" checked={S.ui.rivalsOn} onChange={(e) => { S.ui.rivalsOn = (e.currentTarget as HTMLInputElement).checked; emit(); }} /><span>{T("Show their routes on the map", "Ihre Strecken auf der Karte zeigen")}</span></label>
      {list.map((a, i) => (
        <button type="button" class={`row ${a.id === 0 ? "me" : ""}`} disabled={a.id === 0} onClick={() => openSheet({ k: "rivals", id: a.id }, true)}>
          <span class="rank num">{i + 1}</span>
          <span class="row-main"><b><i class="dot" style={{ background: a.color }} />{a.name}</b><small>{a.id === 0 ? T("You", "Du") : AI_KIND(a.ai?.kind ?? "")} · {cityName(a.hub)} · {a.planes.length} {T("planes", "Flugzeuge")} · {a.routes.length} {T("routes", "Strecken")}</small></span>
          <span class="row-side num">{money(a.value)}</span>
        </button>
      ))}
      {list.length === 1 ? <Note>{T("No rivals in this game.", "Keine Rivalen in diesem Spiel.")}</Note> : null}
      {g.airlines.some((a) => !a.alive) ? <Note>{T("Gone: ", "Verschwunden: ")}{g.airlines.filter((a) => !a.alive).map((a) => a.name).join(", ")}</Note> : null}
    </Frame>
  );
}

// ---------- News, goals, more, settings ----------
function NewsSheet() {
  const g = g0();
  const era = S.save.set.look || S.ui.eraShown;
  const list = [...g.news].reverse();
  return (
    <Frame title={TT(NEWS_LABEL[era - 1])} sub={T("What happened", "Was passiert ist")} icon="news">
      {list.length ? list.map((n) => (
        <article class={`news k-${n.k}`}><span class="news-ico"><Icon n={n.k === "plane" ? "plane" : n.k === "money" ? "money" : n.k} size={18} /></span><div><small>{dateOf(n.w)}</small><p>{newsVoice(getLang() === "de" ? n.de : n.en, era)}</p></div></article>
      )) : <Note>{T("No news yet.", "Noch keine Nachrichten.")}</Note>}
    </Frame>
  );
}
let planKey = "", planVal: Tip[] = [], deepKey = "", deepVal: Tip[] = [];
/** The advice, the quick part once a week and the planners' part once a month (or when the fleet or the network changes). */
function planTips(g: Game): Tip[] {
  const me = player(g);
  const k1 = `${g.seed}|${g.week}|${me.routes.length}|${me.planes.length}|${Math.round(me.cash / 10000)}`;
  if (k1 !== planKey) { planKey = k1; planVal = advise(g, false); }
  const k2 = `${g.seed}|${Math.floor(g.week / 4)}|${me.routes.length}|${me.planes.length}|${me.planes.filter((p) => p.ready <= g.week).length}`;
  if (k2 !== deepKey) { deepKey = k2; deepVal = extraTips(g, planVal); }
  return [...planVal, ...deepVal];
}
function TipBox({ g, t }: { g: Game; t: Tip }) {
  let action: [string, () => void] | null = null;
  switch (t.k) {
    case "lease": case "idle": action = [T("Show the plane", "Flugzeug zeigen"), () => openSheet({ k: "plane", id: t.plane }, true)]; break;
    case "loss": action = [T("Show the route", "Strecke zeigen"), () => openSheet({ k: "route", id: t.route }, true)]; break;
    case "worn": action = [T("To the fleet", "Zur Flotte"), () => openSheet({ k: "fleet" }, true)]; break;
    case "office": action = [T("To the shop", "Zum Shop"), () => openSheet({ k: "shop" }, true)]; break;
    case "fares": action = [T("Set them on every route", "Auf allen Strecken setzen"), () => { allFares(g); sfx("cash", 0.5); planKey = deepKey = ""; toast(T("Your planners set the fares on every route.", "Deine Planer haben die Preise auf allen Strecken gesetzt."), "good"); }]; break;
    case "grow": action = [T(`See the ${t.pick.t.name}`, `Zur ${t.pick.t.name}`), () => openSheet({ k: "shop", tab: "new", type: t.pick.t.id }, true)]; break;
  }
  return <div class={`tip ${tipTone(t)}`}><p>{tipText(g, t)}</p>{action ? <Btn small onClick={action[1]}>{action[0]}</Btn> : null}</div>;
}
function GoalsSheet() {
  const g = g0(), me = player(g);
  const list = goalsOf(g);
  const done = list.filter((x) => g.flags[x.id]), open = list.filter((x) => !g.flags[x.id]);
  const ach = ACHIEVEMENTS.filter((a) => g.flags["a:" + a.id]).length;
  const tips = planTips(g);
  const led = ledger(g, me);
  const flown = me.p52.length > 0;
  const small = Math.max(50, Math.abs(led.routes) * 0.01);
  const line = (label: string, v: number, show = true) => (show && Math.abs(v) >= small ? <div><span>{label}</span><b class={`num ${v < 0 ? "bad" : ""}`}>{moneySigned(Math.round(v))}</b></div> : null);
  return (
    <Frame title={T("Plan", "Plan")} sub={g.mode === "daily" ? T("What pays and what does not", "Was sich lohnt und was nicht") : T(`${done.length} of ${list.length} milestones`, `${done.length} von ${list.length} Meilensteinen`)} icon="goals">
      <H>{T("Advice", "Rat")}</H>
      {tips.length ? tips.map((t) => <TipBox g={g} t={t} />) : <Note tone="good">{me.routes.length ? T("Nothing to fix right now: your planners have no worries.", "Im Moment gibt es nichts zu beheben: Deine Planer sind zufrieden.") : T("Open a first route: tap your home airport on the map, then “New route from here”.", "Eröffne eine erste Strecke: Tippe auf der Karte auf deinen Heimatflughafen, dann auf „Neue Strecke ab hier“.")}</Note>}
      {flown ? <>
        <H>{T("Last week in short", "Letzte Woche kurz")}</H>
        <div class="formula">
          {line(T("Your routes brought", "Deine Strecken brachten"), led.routes)}
          {line(T("Crews on the ground", "Crews am Boden"), -led.ground)}
          {line(T("Leases", "Leasing"), -led.lease)}
          {line(T("Office", "Büro"), -led.office)}
          {line(T("Desks at the airports", "Schalter an den Flughäfen"), -led.desks)}
          {line(T("Interest", "Zinsen"), -led.interest)}
          {line(T("Workshops, freight, charters, events", "Werft, Fracht, Charter, Ereignisse"), led.rest)}
          <div class="sum"><span>= {T("Result of the week", "Ergebnis der Woche")}</span><b class={`num ${led.net < 0 ? "bad" : "good"}`}>{moneySigned(led.net)}</b></div>
        </div>
        <Note>{T("A route's profit already counts its fuel, upkeep, fees, service and flying crews. Crews on the ground, the office and the desks cost the same whether you fly a little or a lot: the more good routes share them, the more the airline earns.", "Der Gewinn einer Strecke zählt Treibstoff, Unterhalt, Gebühren, Service und fliegende Crews schon mit. Crews am Boden, Büro und Schalter kosten gleich viel, ob du wenig oder viel fliegst: Je mehr gute Strecken sie sich teilen, desto mehr verdient die Airline.")}</Note>
      </> : null}
      {g.mode === "daily" ? <Note>{T("The daily challenge has no milestones: only the company value after ten years counts.", "Die Tagesaufgabe hat keine Meilensteine: Es zählt nur der Firmenwert nach zehn Jahren.")}</Note> : null}
      {g.mode !== "daily" && open.length ? <H>{T("Next milestones", "Nächste Meilensteine")}</H> : null}
      {g.mode !== "daily" ? open.slice(0, 5).map((x) => (
        <div class="goal"><div><b>{getLang() === "de" ? x.de : x.en}</b><small>{bonusOf(g, x) ? T(`Reward: ${money(bonusOf(g, x))} from the board`, `Belohnung: ${money(bonusOf(g, x))} vom Verwaltungsrat`) : x.rep ? T("Reward: a better name", "Belohnung: ein besserer Ruf") : ""}</small></div><Bar v={x.test(g, me)} tone="" /></div>
      )) : null}
      {done.length ? <H>{T("Reached", "Erreicht")}</H> : null}
      {done.map((x) => <div class="goal done"><Icon n="good" size={18} /><div><b>{getLang() === "de" ? x.de : x.en}</b><small>{dateOf(g.flags[x.id])}</small></div></div>)}
      {g.mode !== "sandbox" ? <Note>{T(`Achievements in this game: ${ach} of ${ACHIEVEMENTS.length}.`, `Erfolge in diesem Spiel: ${ach} von ${ACHIEVEMENTS.length}.`)}</Note> : null}
    </Frame>
  );
}
function MoreSheet() {
  const g = g0();
  const items: [Sheet, string, string, string][] = [
    [{ k: "news" }, "news", T("News", "Nachrichten"), g.news.length ? (getLang() === "de" ? g.news[g.news.length - 1].de : g.news[g.news.length - 1].en) : ""],
    [{ k: "goals" }, "goals", T("Plan and milestones", "Plan und Meilensteine"), T("What pays, what does not, and what to aim for next", "Was sich lohnt, was nicht, und was als Nächstes kommt")],
    [{ k: "shop" }, "shop", T("Aircraft shop", "Flugzeug-Shop"), T("New, leased and used planes", "Neue, geleaste und gebrauchte Flugzeuge")],
    [{ k: "charter" }, "money", T("Charter offers", "Charterangebote"), T(`${(g.ch ?? []).filter((c) => !c.plane).length} open`, `${(g.ch ?? []).filter((c) => !c.plane).length} offen`)],
    [{ k: "auto" }, "settings", T("Automation", "Automatik"), autoOpen(g) ? T("Tools and managers that do the routine work", "Werkzeuge und eine Leitung für die Routinearbeit") : T(`Opens at ${AUTO_FROM} planes`, `Öffnet ab ${AUTO_FROM} Flugzeugen`)],
    [{ k: "settings" }, "settings", T("Settings", "Einstellungen"), T("Sound, language, look, save and quit", "Ton, Sprache, Aussehen, speichern und beenden")],
  ];
  return (
    <Frame title={T("More", "Mehr")} icon="more">
      {items.map(([s, ic, title, sub]) => (
        <button type="button" class="row" onClick={() => openSheet(s, true)}><span class="row-ico"><Icon n={ic} /></span><span class="row-main"><b>{title}</b><small class="clip">{sub}</small></span></button>
      ))}
    </Frame>
  );
}


// ---------- Charter ----------
function CharterSheet() {
  const g = g0(), me = player(g);
  const [pick, setPick] = useState(0);
  const list = g.ch ?? [];
  const open = list.filter((c) => !c.plane), mine = list.filter((c) => c.plane);
  const when = (c: { from: number; to: number }) => `${dateOf(c.from)} – ${dateOf(c.to)}`;
  return (
    <Frame title={T("Charter offers", "Charterangebote")} sub={T("Holiday flights for tour operators", "Ferienflüge für Reiseveranstalter")} icon="money">
      <Note>{T("A free plane flies holiday guests for some weeks and is paid every week. It ends by itself; breaking it off costs a fee.", "Ein freies Flugzeug fliegt einige Wochen lang Feriengäste und wird jede Woche bezahlt. Der Charter endet von selbst; ein Abbruch kostet eine Gebühr.")}</Note>
      {mine.length ? <H>{T("Your charters", "Deine Charter")}</H> : null}
      {mine.map((c) => { const p = planeOf(me, c.plane!); return (
        <div class="row static charter">
          <span class="row-main"><b>{cityName(c.a)} – {cityName(c.b)}</b><small>{when(c)} · {money(c.pay)}/{T("wk", "Wo.")} · {p ? `${PLANE[p.t].name} ${T("no.", "Nr.")} ${p.id}` : ""}</small></span>
          <span class="row-side"><Btn small kind="danger" onClick={() => overlay({ k: "confirm", text: T(`Break off the charter? The fee is ${money(charterFee(c))}.`, `Charter abbrechen? Die Gebühr beträgt ${money(charterFee(c))}.`), yes: T("Break off", "Abbrechen"), run: () => { breakCharter(g, c.id); emit(); } })}>{T("Break off", "Abbrechen")}</Btn></span>
        </div>); })}
      <H>{T("Open offers", "Offene Angebote")}</H>
      {open.length ? open.map((c) => {
        const fit = me.planes.filter((p) => freeFor(g, p) && fitsCharter(p, c));
        return (
          <div class="box charter">
            <div class="row-main"><b>{cityName(c.a)} – {cityName(c.b)}</b><small>{when(c)} · {T(`${c.to - c.from} weeks`, `${c.to - c.from} Wochen`)}</small></div>
            <div class="stats">
              <Stat label={T("Pays a week", "Zahlt pro Woche")} value={money(c.pay)} tone="good" />
              <Stat label={T("Needs", "Braucht")} value={`${c.seats} ${T("seats", "Sitze")}`} sub={km(c.range)} />
              <Stat label={T("Offer ends", "Angebot bis")} value={dateOf(c.until)} />
            </div>
            {pick === c.id ? (fit.length ? fit.slice(0, 8).map((p) => (
              <button type="button" class="row" onClick={() => { const r = takeCharter(g, c.id, p.id); if (r.ok) { sfx("stamp", 0.7); toast(T("Charter taken.", "Charter übernommen."), "good"); } setPick(0); emit(); }}>
                <span class="row-main"><b>{PLANE[p.t].name}</b><small>{T("no.", "Nr.")} {p.id} · {seatsTotal(p)} {T("seats", "Sitze")}</small></span><span class="row-side"><Icon n="plus" /></span>
              </button>)) : <Note tone="warn">{T("No free plane of yours is big enough or flies far enough. Take a plane off its routes first, or get one in the shop.", "Kein freies Flugzeug von dir ist gross genug oder fliegt weit genug. Nimm zuerst ein Flugzeug von seinen Strecken oder hol eines im Shop.")}</Note>)
              : <Btn onClick={() => setPick(c.id)}>{T("Take it with a plane…", "Mit einem Flugzeug übernehmen …")}</Btn>}
          </div>
        );
      }) : <Note>{T("No offers right now. New ones come every month, most before the summer.", "Gerade keine Angebote. Jeden Monat kommen neue, die meisten vor dem Sommer.")}</Note>}
    </Frame>
  );
}

// ---------- Automation ----------
const RESERVES = [0, 1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7, 2e7, 5e7, 1e8, 2e8, 5e8, 1e9, 2e9, 5e9, 1e10, 2e10, 5e10];
function AutoSheet() {
  const g = g0(), me = player(g);
  const open = autoOpen(g);
  const a = open ? autoOf(g) : defaultAuto(g);
  const up = () => { persist(); emit(); };
  const ri = RESERVES.reduce((bi, v, i) => (Math.abs(Math.log1p(v) - Math.log1p(a.reserve)) < Math.abs(Math.log1p(RESERVES[bi]) - Math.log1p(a.reserve)) ? i : bi), 0);
  const counts = new Map<Region, number>();
  for (const r of me.routes) counts.set(routeRegion(me, r), (counts.get(routeRegion(me, r)) ?? 0) + 1);
  const regs = REGIONS.filter((r) => counts.get(r) || a.mgr[r]);
  const wages = REGIONS.reduce((s, r) => s + (a.mgr[r] ? salary(g, me, r) : 0), 0);
  const Sw = ({ on, set, title, sub }: { on: boolean; set: (v: boolean) => void; title: string; sub: string }) => (
    <label class="toggle auto-sw"><input type="checkbox" checked={on} onChange={(e) => { set((e.currentTarget as HTMLInputElement).checked); up(); }} /><span><b>{title}</b><small>{sub}</small></span></label>
  );
  return (
    <Frame title={T("Automation", "Automatik")} sub={T("Routine work, done once a month", "Routinearbeit, einmal im Monat erledigt")} icon="settings">
      {!open ? <Note tone="warn">{T(`Opens when your airline has ${AUTO_FROM} planes. You have ${me.planes.length}.`, `Öffnet, sobald deine Fluggesellschaft ${AUTO_FROM} Flugzeuge hat. Du hast ${me.planes.length}.`)}</Note> : <>
        <Note>{T("Each tool works on its own once a month and reports in the News. It is a little slower than you: playing by hand still pays.", "Jedes Werkzeug arbeitet einmal im Monat von selbst und meldet sich in den Nachrichten. Es ist etwas langsamer als du: Selbst spielen lohnt sich weiterhin.")}</Note>
        <div class="lbl">{T("Cash reserve the tools never touch", "Geldreserve, die die Werkzeuge nie antasten")}: <b class="num">{money(a.reserve)}</b>
          <Slider value={ri} min={0} max={RESERVES.length - 1} step={1} onInput={(i) => { a.reserve = RESERVES[i]; up(); }} label={T("Cash reserve", "Geldreserve")} />
        </div>
        <H>{T("Tools", "Werkzeuge")}</H>
        <Sw on={a.renew} set={(v) => (a.renew = v)} title={T("Renew the fleet", "Flotte erneuern")} sub={T("Tired planes to the workshop, old planes replaced by the newest type of their size; the old one is sold.", "Müde Flugzeuge in die Werft, alte durch den neusten Typ ihrer Grösse ersetzt; das alte wird verkauft.")} />
        {a.renew ? <div class="auto-sub">
          <label class="lbl">{T("Workshop below", "Werft unter")} <b class="num">{pct(a.cond)}</b> {T("condition", "Zustand")}<Slider value={a.cond} min={0.3} max={0.8} step={0.05} onInput={(v) => { a.cond = v; up(); }} label={T("Condition", "Zustand")} /></label>
          <label class="lbl">{T("Replace from", "Ersetzen ab")} <b class="num">{a.age}</b> {T("years", "Jahren")}<Slider value={a.age} min={8} max={30} step={1} onInput={(v) => { a.age = v; up(); }} label={T("Age", "Alter")} /></label>
          <Seg value={a.lease ? 1 : 0} onChange={(v) => { a.lease = v === 1; up(); }} options={[[0, T("Buy new planes", "Neue kaufen")], [1, T("Lease them", "Leasen")]]} />
        </div> : null}
        <Sw on={a.assign} set={(v) => (a.assign = v)} title={T("Assign planes", "Flugzeuge einsetzen")} sub={T("Free and new planes go where they earn most; flights a week follow demand.", "Freie und neue Flugzeuge fliegen, wo sie am meisten verdienen; die Flüge pro Woche folgen der Nachfrage.")} />
        <Sw on={a.fares} set={(v) => (a.fares = v)} title={T("Fares follow", "Preise anpassen")} sub={T("Fares are set again every month for demand, fuel and rivals.", "Die Preise werden jeden Monat neu auf Nachfrage, Treibstoff und Rivalen abgestimmt.")} />
        <H>{T("Regional managers", "Regionale Leitung")}</H>
        <Note>{T("A manager runs a region: opens and closes routes there within a budget and uses the tools above there. Firing is free.", "Eine Leitung führt eine Region: Sie eröffnet und schliesst dort Strecken im Rahmen eines Budgets und nutzt dort die Werkzeuge oben. Entlassen kostet nichts.")}</Note>
        {regs.length ? regs.map((r) => {
          const m = a.mgr[r];
          return (
            <div class="auto-mgr">
              <div class="auto-mgr-top"><b>{TT(REGION_NAMES[r])}</b><small class="num">{T(`${counts.get(r) ?? 0} routes`, `${counts.get(r) ?? 0} Strecken`)} · {money(salary(g, me, r))}/{T("wk", "Wo.")}</small></div>
              <Seg value={m ? m.brief + 1 : 0} onChange={(v) => { if (v === 0) fire(g, r); else hire(g, r, (v - 1) as Brief); up(); }} options={[[0, T("None", "Keine")], [1, T("Careful", "Vorsichtig")], [2, T("Grow", "Wachsen")], [3, T("Profit", "Gewinn")]]} />
            </div>
          );
        }) : <Note>{T("Open routes first: managers work where you fly.", "Eröffne zuerst Strecken: Die Leitung arbeitet, wo du fliegst.")}</Note>}
        {wages > 0 ? <Note>{T(`Salaries: ${money(wages)} a week.`, `Löhne: ${money(wages)} pro Woche.`)}</Note> : null}
      </>}
    </Frame>
  );
}

export function SettingsBody({ inGame }: { inGame: boolean }) {
  const s = S.save.set;
  const up = () => { applySettings(); persist(); emit(); };
  const lang = s.lang || getLang();
  return (
    <>
      <H>{T("Language", "Sprache")}</H>
      <Seg value={lang} onChange={(v) => { s.lang = v as "en" | "de"; up(); }} options={[["en", "English"], ["de", "Deutsch"]]} />
      <H>{T("Sound", "Ton")}</H>
      <label class="toggle"><input type="checkbox" checked={s.musicOn} onChange={(e) => { s.musicOn = (e.currentTarget as HTMLInputElement).checked; up(); }} /><span>{T("Music", "Musik")}</span></label>
      <Slider value={s.music} min={0} max={1} step={0.05} onInput={(v) => { s.music = v; up(); }} label={T("Music volume", "Lautstärke Musik")} />
      <label class="toggle"><input type="checkbox" checked={s.sfxOn} onChange={(e) => { s.sfxOn = (e.currentTarget as HTMLInputElement).checked; up(); }} /><span>{T("Sound effects", "Geräusche")}</span></label>
      <Slider value={s.sfx} min={0} max={1} step={0.05} onInput={(v) => { s.sfx = v; up(); sfx("ui_click"); }} label={T("Effects volume", "Lautstärke Geräusche")} />
      <H>{T("Look", "Aussehen")}</H>
      <div class="chips">
        <button type="button" class={`chip-btn ${s.look === 0 ? "on" : ""}`} onClick={() => { s.look = 0; up(); }}>{T("Changes with the era", "Wechselt mit der Epoche")}</button>
        {THEMES.map((t) => (t.id <= Math.max(S.save.seen, S.g?.era ?? 1) ? <button type="button" class={`chip-btn ${s.look === t.id ? "on" : ""}`} onClick={() => { s.look = t.id; up(); }}>{t.years}</button> : null))}
      </div>
      <Note>{T("You can keep the look of any era you have reached.", "Du kannst das Aussehen jeder Epoche behalten, die du erreicht hast.")}</Note>
      <H>{T("Game", "Spiel")}</H>
      <label class="toggle"><input type="checkbox" checked={s.autoPause} onChange={(e) => { s.autoPause = (e.currentTarget as HTMLInputElement).checked; up(); }} /><span>{T("Stop the clock for events, deliveries and year ends", "Uhr anhalten bei Ereignissen, Lieferungen und am Jahresende")}</span></label>
      <label class="toggle"><input type="checkbox" checked={s.labels} onChange={(e) => { s.labels = (e.currentTarget as HTMLInputElement).checked; up(); }} /><span>{T("City names on the map", "Städtenamen auf der Karte")}</span></label>
      {inGame ? <div class="btn-row">
        <Btn onClick={() => { persist(); toast(T("Saved.", "Gespeichert."), "good"); }}>{T("Save now", "Jetzt speichern")}</Btn>
        <Btn kind="main" onClick={() => toMenu()}>{T("Save and go to the menu", "Speichern und zum Menü")}</Btn>
      </div> : null}
      {inGame && S.g && S.g.mode === "career" && !S.g.tutorial ? <Btn small onClick={() => { S.g!.tutorial = 1; closeAll(); }}>{T("Show the tutorial again", "Tutorial nochmals zeigen")}</Btn> : null}
      <Note>{T("The game saves by itself every month and whenever you leave. Keys: Space pauses, 1–3 set the speed, Esc closes a panel.", "Das Spiel speichert jeden Monat und beim Verlassen von selbst. Tasten: Leertaste pausiert, 1–3 wählen das Tempo, Esc schliesst ein Fenster.")}</Note>
    </>
  );
}

export function SheetHost() {
  const s = S.ui.sheet;
  if (!s) return null;
  switch (s.k) {
    case "city": return <CitySheet key={"c" + s.city} city={s.city} />;
    case "draft": return <DraftSheet key={`d${s.a}-${s.b}`} a={s.a} b={s.b} />;
    case "route": return <RouteSheet key={"r" + s.id} id={s.id} />;
    case "routes": return <RoutesSheet />;
    case "fleet": return <FleetSheet />;
    case "plane": return <PlaneSheet key={"p" + s.id} id={s.id} />;
    case "shop": return <ShopSheet key={"s" + (s.type ?? "")} tab={s.tab} type={s.type} />;
    case "money": return <MoneySheet tab={s.tab} />;
    case "rivals": return <RivalsSheet key={"v" + (s.id ?? "")} id={s.id} />;
    case "news": return <NewsSheet />;
    case "goals": return <GoalsSheet />;
    case "more": return <MoreSheet />;
    case "auto": return <AutoSheet />;
    case "charter": return <CharterSheet />;
    case "settings": return <Frame title={T("Settings", "Einstellungen")} icon="settings"><SettingsBody inGame /></Frame>;
  }
}
void ERA_YEARS; void tripHours;
