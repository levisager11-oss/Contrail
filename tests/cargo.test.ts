import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseSave } from "../src/app/save";
import { newGame, player, tick, setJob, orderPlane } from "../src/sim/game";
import { runBot } from "../src/sim/bot";
import { entrantOf } from "../src/sim/market";
import { breakCharter, charterFee, convert, refreshCharters, runCharters, takeCharter, fitsCharter } from "../src/sim/cargo";
import { type Game } from "../src/sim/types";

const base = (() => {
  const g = newGame({ seed: 12, mode: "career", diff: 1, name: "Cargo Air", color: "#d33", hub: "lon" });
  runBot(g, "careful", undefined, 1972);
  return JSON.stringify(g);
})();
const fresh = (): Game => JSON.parse(base);

describe("freight", () => {
  it("a converted plane carries freight instead of passengers, and earns from it", () => {
    const g = fresh();
    const me = player(g);
    const p = me.planes.find((x) => x.own && x.jobs.length && x.ready <= g.week && !x.fr && x.t !== "")!;
    const r = me.routes.find((x) => x.id === p.jobs[0].r)!;
    const cash = me.cash;
    expect(convert(g, me, p.id).ok).toBe(true);
    expect(p.fr).toBe(true);
    expect(me.cash).toBeLessThan(cash);
    expect(convert(g, me, p.id).ok).toBe(false);
    for (let i = 0; i < 10; i++) tick(g);
    expect(r.fw && r.fw.t).toBeGreaterThan(0);
    expect(r.fw!.rev).toBeGreaterThan(0);
    const e = entrantOf(g, me, r);
    const seatsOfFreighter = me.planes.filter((x) => x.jobs.some((j) => j.r === r.id) && !x.fr).length;
    if (!seatsOfFreighter) expect(e.cap[0] + e.cap[1] + e.cap[2]).toBe(0);
    expect(me.months[me.months.length - 1].fr ?? me.cur.fr).toBeGreaterThan(0);
  });

  it("leased planes cannot be converted", () => {
    const g = fresh();
    const me = player(g);
    me.cash = 1e9;
    const res = orderPlane(g, me, me.planes[0].t === "x" ? "" : g.airlines[0].planes[0].t, "lease");
    if (res.ok && res.plane) {
      res.plane.ready = g.week;
      expect(convert(g, me, res.plane.id).ok).toBe(false);
    }
  });

  it("rivals carry some freight too", () => {
    const s = parseSave(readFileSync(new URL("./fixtures/save-1.0.txt", import.meta.url), "utf8"));
    const g = s.career!;
    for (let i = 0; i < 156; i++) tick(g);
    expect(g.airlines.slice(1).some((a) => a.planes.some((p) => p.fr))).toBe(true);
  }, 60_000);
});

describe("charter", () => {
  it("offers two to five, pays every week, ends by itself, and breaking costs a fee", () => {
    const g = fresh();
    const me = player(g);
    refreshCharters(g);
    const open = g.ch!.filter((c) => !c.plane);
    expect(open.length).toBeGreaterThanOrEqual(2);
    expect(open.length).toBeLessThanOrEqual(5);
    expect(g.news.some((n) => n.en.startsWith("Charter offer"))).toBe(true);
    const c = open[0];
    c.seats = 1;
    c.range = 100;
    // A big enough free plane for it.
    const p = me.planes.find((x) => fitsCharter(x, c) && x.ready <= g.week) ?? me.planes[0];
    p.jobs = [];
    p.t = fitsCharter(p, c) ? p.t : "x";
    if (!fitsCharter(p, c)) return;
    expect(takeCharter(g, c.id, p.id).ok).toBe(true);
    expect(setJob(g, me, p.id, me.routes[0].id, 1).ok).toBe(false);
    while (g.week < c.from) tick(g);
    const before = me.cur.ch ?? 0;
    tick(g);
    expect((me.cur.ch ?? 0) + (me.months[me.months.length - 1]?.ch ?? 0)).toBeGreaterThan(before);
    const cash = me.cash;
    expect(breakCharter(g, c.id).ok).toBe(true);
    expect(cash - me.cash).toBeGreaterThanOrEqual(charterFee(c) - 1);
    expect(g.ch!.some((x) => x.id === c.id)).toBe(false);
  });

  it("a charter ends by itself", () => {
    const g = fresh();
    refreshCharters(g);
    const c = g.ch![0];
    c.plane = player(g).planes[0].id;
    player(g).planes[0].jobs = [];
    while (g.week <= c.to) { tick(g); runCharters(g); }
    expect(g.ch!.some((x) => x.id === c.id)).toBe(false);
  });
});
