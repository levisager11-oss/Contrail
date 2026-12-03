// Things that stop the game and want an answer: event cards, a new era, the year's end, the end.
import { cardView, resolveCard } from "../../sim/events";
import { player, scoreOf } from "../../sim/game";
import { GOALS } from "../../sim/goals";
import { ERA_YEARS } from "../../sim/econ";
import { yearOf } from "../../sim/types";
import { TWISTS, dailyPlan } from "../../sim/daily";
import { S, closeOverlay, emit, overlay, sfx, toMenu, openSheet, type Overlay } from "../store";
import { T, TT, money, moneySigned, num, int, pct } from "../i18n";
import { THEMES } from "../themes";
import { Btn, Chart, Icon, Logo } from "./bits";
import { routeName } from "../play";

function CardOverlay() {
  const g = S.g!;
  const c = g.cards[0];
  const v = cardView(g, c);
  return (
    <div class="veil">
      <div class="modal card" role="alertdialog" aria-label={TT(v.title)}>
        <div class={`card-ico k-${v.icon}`}><Icon n={v.icon === "plane" ? "plane" : v.icon === "money" ? "money" : v.icon} size={30} /></div>
        <h2>{TT(v.title)}</h2>
        <p class="card-text">{TT(v.text)}</p>
        <div class="card-opts">
          {v.opts.map((o, i) => (
            <button type="button" class="opt" onClick={() => {
              sfx("stamp", 0.8);
              const out = resolveCard(g, 0, i);
              overlay({ k: "result", title: TT(v.title), text: TT(out) });
            }}>
              <b>{TT(o.label)}</b>
              {o.note ? <small>{TT(o.note)}</small> : null}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function EraOverlay({ era }: { era: number }) {
  const t = THEMES[era - 1];
  return (
    <div class="veil era-veil" data-era={era} style={t.vars as any}>
      <div class="era-card">
        <div class="era-rays" aria-hidden="true" />
        <p class="era-kicker">{T("A new era", "Eine neue Epoche")}</p>
        <div class="era-year num">{ERA_YEARS[era - 1]}</div>
        <h2 class="era-name">{TT(t.name)}</h2>
        <p class="era-tag">{TT(t.tag)}</p>
        <p class="era-note">{S.save.set.look ? T("You have fixed the look in the settings, so it stays as it is.", "Du hast das Aussehen in den Einstellungen fixiert, darum bleibt es, wie es ist.") : T("The whole game changes its look with the times.", "Das ganze Spiel wechselt sein Aussehen mit der Zeit.")}</p>
        <Btn kind="main" onClick={closeOverlay}>{T("Onwards", "Weiter")}</Btn>
      </div>
    </div>
  );
}

function YearOverlay({ y }: { y: number }) {
  const g = S.g!, me = player(g);
  const rec = me.years.find((r) => r.y === y);
  const list = g.airlines.filter((a) => a.alive).sort((a, b) => b.value - a.value);
  const best = [...me.routes].filter((r) => r.hist.length).sort((a, b) => sum12(b.hist) - sum12(a.hist));
  const prev = me.years.find((r) => r.y === y - 1);
  return (
    <div class="veil">
      <div class="modal year" role="dialog" aria-label={String(y)}>
        <p class="kicker">{T("The year in numbers", "Das Jahr in Zahlen")}</p>
        <h2 class="num big">{y}</h2>
        {rec ? <div class="stats two">
          <div class="stat"><div class="stat-l">{T("Income", "Einnahmen")}</div><div class="stat-v num">{money(rec.rev)}</div></div>
          <div class="stat"><div class="stat-l">{T("Profit", "Gewinn")}</div><div class={`stat-v num ${rec.profit >= 0 ? "good" : "bad"}`}>{moneySigned(rec.profit)}</div></div>
          <div class="stat"><div class="stat-l">{T("Guests", "Gäste")}</div><div class="stat-v num">{num(rec.pax)}</div></div>
          <div class="stat"><div class="stat-l">{T("Company value", "Firmenwert")}</div><div class="stat-v num">{money(rec.value)}</div>{prev && prev.value > 0 ? <div class="stat-s">{(rec.value >= prev.value ? "+" : "") + pct(rec.value / prev.value - 1)}</div> : null}</div>
        </div> : null}
        {me.years.length > 1 ? <Chart kind="line" data={me.years.map((r) => r.value)} height={64} /> : null}
        {best.length ? <p class="line"><Icon n="good" size={16} /> {T("Best route", "Beste Strecke")}: <b>{routeName(best[0])}</b> <span class="num">{moneySigned(sum12(best[0].hist))}</span></p> : null}
        {best.length > 2 && sum12(best[best.length - 1].hist) < 0 ? <p class="line"><Icon n="bad" size={16} /> {T("Worst route", "Schlechteste Strecke")}: <b>{routeName(best[best.length - 1])}</b> <span class="num bad">{moneySigned(sum12(best[best.length - 1].hist))}</span></p> : null}
        {list.length > 1 ? <ol class="ranks">{list.slice(0, 6).map((a) => <li class={a.id === 0 ? "me" : ""}><i class="dot" style={{ background: a.color }} /><span>{a.name}</span><b class="num">{money(a.value)}</b></li>)}</ol> : null}
        {g.mode !== "sandbox" ? <p class="line small">{T("Score so far", "Punkte bisher")}: <b class="num">{int(scoreOf(g))}</b></p> : null}
        <div class="btn-row">
          <Btn onClick={() => { closeOverlay(); openSheet({ k: "money", tab: "reports" }); }}>{T("Full report", "Ganzer Bericht")}</Btn>
          <Btn kind="main" onClick={closeOverlay}>{T("On to", "Weiter ins Jahr")} {y + 1}</Btn>
        </div>
      </div>
    </div>
  );
}
const sum12 = (h: number[]) => h.slice(-12).reduce((s, x) => s + x, 0);

function OverOverlay() {
  const g = S.g!, me = player(g);
  const why = g.over?.why ?? "end";
  const list = g.airlines.filter((a) => a.alive || a.id === 0).sort((a, b) => (b.id === 0 && why !== "end" ? -1 : 0) || b.value - a.value);
  const rank = 1 + g.airlines.filter((a) => a.alive && a.id !== 0 && a.value > me.value).length;
  const score = why === "end" ? scoreOf(g) : 0;
  const title = why === "end" ? (g.mode === "daily" ? T("Ten years are over", "Zehn Jahre sind um") : g.mode === "career" ? T("2040: the final approach", "2040: der letzte Anflug") : T("The end", "Das Ende")) : why === "bankrupt" ? T("Grounded", "Am Boden") : T("Voted out", "Abgewählt");
  const text = why === "end" ? T("The books are closed. This is what you built.", "Die Bücher sind geschlossen. Das hast du aufgebaut.") : why === "bankrupt" ? T("The money ran out a second time, and the bank closed the airline. Every great founder has one of these stories.", "Das Geld ging ein zweites Mal aus, und die Bank hat die Airline geschlossen. Jeder grosse Gründer hat so eine Geschichte.") : T("Two years of losses with less than half the shares: the shareholders have chosen a new boss.", "Zwei Verlustjahre mit weniger als der Hälfte der Aktien: Die Aktionäre haben eine neue Chefin gewählt.");
  const pax = me.totPax + me.yPax + me.cur.pax;
  const years = me.years;
  const eras = new Set(years.map((y) => ERA_YEARS.filter((e) => e <= y.y).length)).size;
  const plan = g.mode === "daily" ? dailyPlan(g.day) : null;
  return (
    <div class="veil">
      <div class="modal over" role="dialog" aria-label={title}>
        <Logo size={1.1} />
        <h2>{title}</h2>
        <p>{text}</p>
        {why === "end" ? <div class="final-score"><small>{g.mode === "sandbox" ? T("Company value", "Firmenwert") : T("Your score", "Deine Punkte")}</small><b class="num">{g.mode === "sandbox" ? money(me.value) : int(score)}</b>
          {g.mode !== "sandbox" ? <small>{T(`${money(me.value)} company value × ${pct(me.pct)} yours, in thousands`, `${money(me.value)} Firmenwert × ${pct(me.pct)} dein Anteil, in Tausend`)}</small> : null}</div> : null}
        {plan ? <p class="line small">{T("Today's twist", "Der Dreh von heute")}: {TT(TWISTS[plan.twist])}{S.save.dailyBest[0] === g.day ? <> · <span style="white-space:nowrap">{T("Your best today", "Dein Bestes heute")}: <b class="num">{int(S.save.dailyBest[1])}</b></span></> : null}</p> : null}
        {years.length > 1 ? <><p class="kicker">{T("Company value through the years", "Firmenwert über die Jahre")}</p><Chart kind="line" data={years.map((y) => y.value)} height={90} labels={years.map((y, i) => (i === 0 || i === years.length - 1 || ERA_YEARS.includes(y.y as any) ? String(y.y) : ""))} fmt={money} /></> : null}
        <div class="stats">
          <div class="stat"><div class="stat-l">{T("Guests carried", "Gäste befördert")}</div><div class="stat-v num">{num(pax)}</div></div>
          <div class="stat"><div class="stat-l">{T("Biggest fleet", "Grösste Flotte")}</div><div class="stat-v num">{g.flags.maxFleet || me.planes.length}</div></div>
          <div class="stat"><div class="stat-l">{T("Rank", "Rang")}</div><div class="stat-v num">{why === "end" ? rank : "–"} / {list.length}</div></div>
          <div class="stat"><div class="stat-l">{T("Years", "Jahre")}</div><div class="stat-v num">{yearOf(g.week) - yearOf(g.start)}</div></div>
          <div class="stat"><div class="stat-l">{T("Eras lived", "Epochen erlebt")}</div><div class="stat-v num">{Math.max(1, eras)}</div></div>
          {g.mode === "daily" ? <div class="stat"><div class="stat-l">{T("Badges", "Abzeichen")}</div><div class="stat-v num">{Object.keys(g.flags).filter((k) => k.startsWith("a:")).length}</div></div> : <div class="stat"><div class="stat-l">{T("Milestones", "Meilensteine")}</div><div class="stat-v num">{GOALS.filter((x) => g.flags[x.id]).length} / {GOALS.length}</div></div>}
        </div>
        {list.length > 1 ? <ol class="ranks">{list.slice(0, 6).map((a) => <li class={a.id === 0 ? "me" : ""}><i class="dot" style={{ background: a.color }} /><span>{a.name}</span><b class="num">{a.id === 0 && why !== "end" ? "–" : money(a.value)}</b></li>)}</ol> : null}
        <div class="btn-row">
          <Btn onClick={() => { S.ui.overlays = []; emit(); }}>{T("Look at the map", "Karte ansehen")}</Btn>
          <Btn kind="main" onClick={() => { S.save[g.mode] = null; if (g.mode === "daily") S.save.daily = g; toMenu(); }}>{T("To the menu", "Zum Menü")}</Btn>
        </div>
      </div>
    </div>
  );
}

function Simple({ o }: { o: Extract<Overlay, { k: "result" | "confirm" }> }) {
  return (
    <div class="veil" onClick={(e) => { if (o.k === "confirm" && e.target === e.currentTarget) closeOverlay(); }}>
      <div class="modal small" role="alertdialog">
        {o.k === "result" ? <h2>{o.title}</h2> : null}
        <p class="card-text">{o.text}</p>
        <div class="btn-row">
          {o.k === "confirm" ? <Btn onClick={closeOverlay}>{T("Cancel", "Abbrechen")}</Btn> : null}
          <Btn kind={o.k === "confirm" ? "danger" : "main"} onClick={() => { closeOverlay(); if (o.k === "confirm") { o.run(); emit(); } }}>{o.k === "confirm" ? o.yes : T("OK", "OK")}</Btn>
        </div>
      </div>
    </div>
  );
}

export function Overlays() {
  const g = S.g;
  const o = S.ui.overlays[0];
  if (o) {
    if (o.k === "era") return <EraOverlay era={o.era} />;
    if (o.k === "year") return <YearOverlay y={o.y} />;
    if (o.k === "over") return <OverOverlay />;
    return <Simple o={o} />;
  }
  if (g && g.cards.length && !g.over && (S.save.set.autoPause || g.cards[0].t === "rescue" || S.ui.paused)) return <CardOverlay />;
  return null;
}
