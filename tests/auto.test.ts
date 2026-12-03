import { describe, expect, it } from "vitest";
import { newGame, player, tick, planeOf } from "../src/sim/game";
import { runBot } from "../src/sim/bot";
import { AUTO_FROM, autoOf, autoOpen, defaultAuto, fire, hire, routeRegion, salary } from "../src/sim/auto";
import { monthOf, type Game } from "../src/sim/types";

const base = (() => {
  const g = newGame({ seed: 31, mode: "career", diff: 1, name: "Auto Air", color: "#d33", hub: "nyc" });
  runBot(g, "greedy", undefined, 1964);
  return JSON.stringify(g);
})();
const fresh = (): Game => {
  const g = JSON.parse(base) as Game;
  player(g).cash = Math.max(player(g).cash, 50e6);
  return g;
};
/** Runs the weeks up to and including the first week of the next month. */
const toNextMonth = (g: Game) => {
  const m = monthOf(g.week);
  do tick(g); while (monthOf(g.week) === m);
};
const autoNews = (g: Game, from: number) => g.news.filter((n) => n.w >= from && /^(Automation|Your manager)/.test(n.en));

describe("automation", () => {
  it("opens at 10 planes and does nothing while every tool is off", () => {
    const g = fresh();
    expect(player(g).planes.length).toBeGreaterThanOrEqual(AUTO_FROM);
    expect(autoOpen(g)).toBe(true);
    g.auto = defaultAuto(g);
    const me = player(g);
    for (const p of me.planes) p.cond = 0.2;
    const fares = JSON.stringify(me.routes.map((r) => r.fare));
    const w = g.week;
    for (let i = 0; i < 3; i++) toNextMonth(g);
    expect(autoNews(g, w)).toEqual([]);
    expect(me.planes.some((p) => p.rep)).toBe(false);
    expect(JSON.stringify(me.routes.map((r) => r.fare))).toBe(fares);
  });

  it("renews the fleet: workshop, new planes for old ones, the old one sold, never below the reserve", () => {
    const g = fresh();
    const a = autoOf(g);
    a.renew = true;
    a.reserve = 1e15;
    const me = player(g);
    for (const p of me.planes) p.cond = 0.2;
    const w = g.week;
    toNextMonth(g);
    expect(me.planes.some((p) => p.cond > 0.6)).toBe(false);
    a.reserve = 0;
    a.age = 0;
    toNextMonth(g);
    expect(me.planes.some((p) => p.cond > 0.6)).toBe(true);
    const fresh2 = me.planes.filter((p) => p.rep);
    expect(fresh2.length).toBeGreaterThan(0);
    const pair = fresh2.map((p) => [p.id, p.rep!, planeOf(me, p.rep!)!.jobs.length] as const);
    for (let i = 0; i < 50; i++) tick(g);
    for (const [id, old, jobs] of pair) {
      expect(planeOf(me, old)).toBeUndefined();
      if (jobs && planeOf(me, id)) expect(planeOf(me, id)!.jobs.length).toBeGreaterThan(0);
    }
    expect(autoNews(g, w).length).toBeGreaterThan(0);
  });

  it("puts free planes to work and keeps the reserve when opening routes", () => {
    const g = fresh();
    const me = player(g);
    const a = autoOf(g);
    a.assign = true;
    const idle = me.planes.filter((p) => p.ready <= g.week).slice(0, 3);
    for (const p of idle) p.jobs = [];
    a.reserve = 1e15;
    const routes = me.routes.length;
    toNextMonth(g);
    expect(me.routes.length).toBeLessThanOrEqual(routes);
    a.reserve = 0;
    toNextMonth(g);
    expect(idle.filter((p) => p.jobs.length).length).toBeGreaterThan(0);
  });

  it("sets fares every month", () => {
    const g = fresh();
    const me = player(g);
    for (const r of me.routes) r.fare = [2.4, 2.4, 2.4];
    autoOf(g).fares = true;
    toNextMonth(g);
    expect(me.routes.filter((r) => r.fare[0] < 2.4).length).toBeGreaterThan(me.routes.length / 2);
  });

  it("managers cost a salary, work only in their region, and firing is free", () => {
    const g = fresh();
    const me = player(g);
    const reg = routeRegion(me, me.routes[0]);
    const other = me.routes.filter((r) => routeRegion(me, r) !== reg);
    for (const r of me.routes) r.fare = [2.4, 2.4, 2.4];
    expect(salary(g, me, reg)).toBeGreaterThan(0);
    hire(g, reg, 0);
    const w = g.week;
    toNextMonth(g);
    expect(me.months[me.months.length - 1].costs.overhead).toBeGreaterThan(0);
    expect(me.routes.filter((r) => routeRegion(me, r) === reg).every((r) => r.fare[0] < 2.4)).toBe(true);
    for (const r of other) if (me.routes.includes(r)) expect(r.fare[0]).toBe(2.4);
    fire(g, reg);
    expect(autoOf(g).mgr[reg]).toBeUndefined();
    expect(g.news.some((n) => n.w >= w)).toBe(true);
  });
});
