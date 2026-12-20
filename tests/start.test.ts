// Version 2.0: the smoother first years (early milestones, honest bargains, the planners' advice).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseSave } from "../src/app/save";
import { GEN, newGame, openRoute, player, setJob, tick, orderPlane, leaseRate } from "../src/sim/game";
import { bestRouteFor, botStep } from "../src/sim/bot";
import { dailyGame } from "../src/sim/daily";
import { cardView, dealCard, resolveCard } from "../src/sim/events";
import { GOALS, goalsOf, nextGoal, checkGoals, ACHIEVEMENTS } from "../src/sim/goals";
import { advise, bestPick, extraTips, ledger, planeNet, runway, typeIdeas } from "../src/sim/advice";
import { PLANE } from "../src/sim/planes";
import { yearOf } from "../src/sim/types";
import type { Game } from "../src/sim/types";

const career = (hub = "nyc", seed = 7, oldRules = false) => newGame({ seed, mode: "career", diff: 1, name: "Test Air", color: "#d33", hub, oldRules });

/** The first route a new player would open with the starter plane (the planners' best). */
function firstRoute(g: Game): void {
  const me = player(g), p = me.planes[0];
  const idea = bestRouteFor(g, me, PLANE[p.t], p)!;
  const r = openRoute(g, me, idea.a, idea.b).route!;
  setJob(g, me, p.id, r.id, idea.rt);
}
const run = (g: Game, weeks: number) => { for (let i = 0; i < weeks && !g.over; i++) { while (g.cards.length) resolveCard(g, 0, 9); tick(g); g.fx = []; } };

describe("the first years of a new career", () => {
  it("only new careers and sandboxes carry the new generation; the daily challenge and older games do not", () => {
    expect(career().gen).toBe(GEN);
    expect(newGame({ seed: 1, mode: "sandbox", diff: 1, name: "S", color: "#d33", hub: "zrh", year: 1970 }).gen).toBe(GEN);
    expect(dailyGame("2026-12-20", "A", "#123").gen).toBeUndefined();
    expect(career("nyc", 7, true).gen).toBeUndefined();
    const old = parseSave(readFileSync(new URL("./fixtures/save-1.0.txt", import.meta.url), "utf8")).career!;
    expect(old.gen).toBeUndefined();
    expect(goalsOf(old).map((x) => x.id)).toEqual(GOALS.filter((x) => !x.gen).map((x) => x.id));
  });

  it("pays the early milestones in order: first route, a month in profit, two planes", () => {
    const g = career();
    expect(nextGoal(g)?.id).toBe("g-route");
    firstRoute(g);
    const cash0 = player(g).cash;
    run(g, 1);
    expect(g.flags["g-route"]).toBeTruthy();
    expect(nextGoal(g)?.id).toBe("g-month");
    run(g, 9);
    expect(g.flags["g-month"]).toBeTruthy();
    expect(player(g).cash).toBeGreaterThan(cash0);
    expect(nextGoal(g)?.id).toBe("g-2planes");
    const pick = bestPick(g, player(g))!;
    expect(orderPlane(g, player(g), pick.t.id, pick.how).ok).toBe(true);
    const before = player(g).cash;
    g.fx = [];
    checkGoals(g);
    expect(g.flags["g-2planes"]).toBeTruthy();
    // the bonus is in the note for the interface, in the money of the year
    expect(g.fx.find((f) => f.t === "goal" && f.d === "g-2planes")?.v).toBe(30_000);
    expect(player(g).cash - before).toBeCloseTo(30_000, 3);
  });

  it("an older career never gets the new milestones", () => {
    const g = career("nyc", 7, true);
    firstRoute(g);
    run(g, 60);
    for (const x of GOALS.filter((q) => q.gen)) expect(g.flags[x.id]).toBeUndefined();
  });

  it("awards the new achievements: a year in profit, and 1965 in a career from 1955", () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(ids).toContain("in-the-black");
    expect(ids).toContain("jet-age");
    expect(ACHIEVEMENTS.length).toBeLessThanOrEqual(30);
    const g = career("lon", 3);
    for (let i = 0; i < 52 * 10 + 2 && !g.over; i++) { botStep(g, "careful"); tick(g); }
    expect(yearOf(g.week)).toBe(1965);
    expect(g.flags["a:in-the-black"]).toBeTruthy();
    expect(g.flags["a:jet-age"]).toBeTruthy();
    expect(g.flags["g-year"]).toBeTruthy();
  }, 60_000);
});

describe("a plane going cheap", () => {
  it("in a new career, comes only for a plane that would earn, for money the airline has, and says what it would bring", () => {
    let seen = 0, none = 0;
    for (const hub of ["nyc", "sin", "syd", "zrh", "lon", "tyo"]) {
      for (const weeks of [20, 60, 120]) {
        const g = career(hub, 11);
        firstRoute(g);
        run(g, weeks);
        const me = player(g);
        const c = dealCard(g, "bargain");
        if (!c) { none++; continue; }
        seen++;
        expect(c.d.net).toBeGreaterThan(0);
        expect(c.d.price).toBeLessThanOrEqual(me.cash);
        const v = cardView(g, c);
        expect(v.text[0]).toContain("Your planners");
        expect(v.text[1]).toContain("Deine Planer");
        // bought, it flies at once: no big check straight away
        const n = me.planes.length;
        resolveCard(g, g.cards.indexOf(c), 0);
        expect(me.planes.length).toBe(n + 1);
        const p = me.planes[n];
        tick(g);
        expect(p.down).toBeLessThanOrEqual(g.week);
      }
    }
    expect(seen).toBeGreaterThan(0);
    expect(none).toBeGreaterThan(0);
  }, 60_000);

  it("in an older career, comes as it always did", () => {
    const g = career("nyc", 11, true);
    run(g, 20);
    const c = dealCard(g, "bargain")!;
    expect(c).toBeTruthy();
    expect(c.d.net).toBeUndefined();
    expect(cardView(g, c).text[0]).not.toContain("planners");
  });
});

describe("the planners' advice", () => {
  it("takes last week apart so that the parts add up to the result", () => {
    const g = career();
    firstRoute(g);
    run(g, 20);
    const me = player(g);
    const l = ledger(g, me);
    expect(l.routes - l.ground - l.lease - l.office - l.desks - l.interest + l.rest).toBeCloseTo(l.net, 6);
    expect(l.routes).toBeGreaterThan(0);
    expect(l.ground).toBeGreaterThan(0);
    // each plane's result, with its share of the office, adds up to the airline's routes less its fixed costs
    const sum = me.planes.reduce((s, p) => s + (planeNet(g, me, p) ?? 0), 0);
    expect(sum).toBeCloseTo(l.routes - l.ground - l.lease - l.office, 6);
  });

  it("says how long the money lasts only when the airline loses money", () => {
    const g = career();
    firstRoute(g);
    run(g, 12);
    expect(runway(g, player(g))).toBeNull();
    // a big leased plane on no route: the airline bleeds
    const lose = career("nyc", 8);
    const me = player(lose);
    me.planes[0].jobs = [];
    expect(orderPlane(lose, me, "b49", "lease").ok).toBe(true);
    run(lose, 12);
    const left = runway(lose, me);
    expect(left).not.toBeNull();
    expect(left!).toBeGreaterThan(0);
    const tips = advise(lose, false).map((t) => t.k);
    expect(tips[0]).toBe("runway");
    expect(tips).toContain("idle");
  });

  it("marks a plane that earns as the best pick and big old ones that do not as losing, in 1955", () => {
    const g = career();
    firstRoute(g);
    run(g, 2);
    const me = player(g);
    const ideas = typeIdeas(g, me);
    expect(ideas.length).toBeGreaterThan(2);
    const pick = bestPick(g, me, ideas)!;
    expect(pick.leased).toBeGreaterThan(0);
    expect(pick.leased - 0.25 * leaseRate(g, pick.t)).toBeGreaterThanOrEqual(Math.max(...ideas.map((i) => i.leased - 0.25 * leaseRate(g, i.t))) - 1e-6);
    // the four-engine Starcruiser cannot pay its lease from New York in 1955
    expect(ideas.find((i) => i.t.id === "b49")!.leased).toBeLessThan(0);
    // the advice suggests the next plane only while every plane is busy
    expect(extraTips(g, []).some((t) => t.k === "grow")).toBe(true);
  });
});
