import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseSave } from "../src/app/save";
import { newGame, player, scoreOf, tick } from "../src/sim/game";
import { botStep, runBot, type Style } from "../src/sim/bot";
import { dailyGame } from "../src/sim/daily";
import { demandScale, tightMarket, HARD_RULES } from "../src/sim/market";
import { temper } from "../src/sim/rivals";
import type { Game } from "../src/sim/types";

// Numbers recorded with the game as it was before the tighter hard market (commit 912f617).
// Easy, normal, the daily challenge and hard careers started before must play exactly as they did
// (careers started before version 2.0 carry no generation and keep their first years as they were).
const fp = (g: Game) => ({ cash: player(g).cash, routes: player(g).routes.length, planes: player(g).planes.length, score: scoreOf(g), rivals: g.airlines.slice(1).map((a) => a.routes.length) });
const same = (got: ReturnType<typeof fp>, want: ReturnType<typeof fp>) => {
  expect({ ...got, cash: 0 }).toEqual({ ...want, cash: 0 });
  expect(Math.abs(got.cash - want.cash)).toBeLessThan(Math.abs(want.cash) * 1e-9 + 1e-6);
};

const CAREERS: [string, number, 0 | 1 | 2, Style, ReturnType<typeof fp>][] = [
  ["zrh", 7, 0, "careful", { cash: 19823451.32313625, routes: 28, planes: 28, score: 80062, rivals: [10, 10, 3] }],
  ["nyc", 11, 1, "careful", { cash: 52402975.68740077, routes: 22, planes: 22, score: 317474, rivals: [22, 23, 9, 8] }],
  ["sin", 3, 1, "greedy", { cash: 2027629.1967280125, routes: 10, planes: 10, score: 18962, rivals: [21, 22, 3, 7] }],
  // A hard career without the new rules (as every hard career started before version 1.4).
  ["lon", 5, 2, "careful", { cash: 6502453.599148942, routes: 24, planes: 24, score: 128199, rivals: [44, 49, 17, 27, 5] }],
];

describe("market rules", () => {
  it("only new hard careers get the tighter market", () => {
    const hard = newGame({ seed: 1, mode: "career", diff: 2, name: "T", color: "#d33", hub: "zrh" });
    expect(hard.rules).toBe(HARD_RULES);
    expect(tightMarket(hard)).toBe(true);
    for (const diff of [0, 1] as const) {
      const g = newGame({ seed: 1, mode: "career", diff, name: "T", color: "#d33", hub: "zrh" });
      expect(g.rules).toBeUndefined();
      expect(tightMarket(g)).toBe(false);
      expect(demandScale(g, 2030)).toBe(1);
    }
    const d = dailyGame("2026-12-03", "A", "#123");
    expect(d.rules).toBeUndefined();
    expect(tightMarket(d)).toBe(false);
  });

  it("gives a young airline on new hard careers more time before the rivals come", () => {
    const hard = newGame({ seed: 1, mode: "career", diff: 2, name: "T", color: "#d33", hub: "zrh" });
    const before = { ...hard, rules: undefined } as Game;
    expect(temper(hard).raidFrom).toBeGreaterThan(temper(before).raidFrom);
    expect(temper(hard).grace).toBeGreaterThan(temper(before).grace);
    // still clearly tougher than normal
    const normal = newGame({ seed: 1, mode: "career", diff: 1, name: "T", color: "#d33", hub: "zrh" });
    expect(temper(hard).skill).toBeGreaterThan(temper(normal).skill);
    expect(temper(hard).hunt).toBeGreaterThan(temper(normal).hunt);
    expect(temper(hard).raidFrom).toBeLessThan(temper(normal).raidFrom);
  });
  it("keeps easy, normal and old hard careers exactly as they were", () => {
    for (const [hub, seed, diff, style, want] of CAREERS) {
      // started the way careers were before version 2.0 (and the hard one as before version 1.4)
      const g = newGame({ seed, mode: "career", diff, name: "T", color: "#d33", hub, oldRules: true });
      runBot(g, style, undefined, 1963);
      same(fp(g), want);
    }
  }, 120_000);

  it("keeps the daily challenge exactly as it was", () => {
    const d = dailyGame("2026-12-03", "A", "#123");
    for (let i = 0; i < 200; i++) { botStep(d, "greedy"); tick(d); }
    same(fp(d), { cash: 43577975.00569923, routes: 11, planes: 11, score: 642992, rivals: [23, 24, 26] });
  }, 120_000);

  it("plays a hard career saved by version 1.0 on with its old market", () => {
    const c = parseSave(readFileSync(new URL("./fixtures/save-1.0.txt", import.meta.url), "utf8")).career!;
    expect(c.diff).toBe(2);
    expect(tightMarket(c)).toBe(false);
    for (let i = 0; i < 104; i++) { botStep(c, "careful"); tick(c); }
    expect(c.week).toBe(1664);
    same(fp(c), { cash: 11149902255.531555, routes: 191, planes: 192, score: 23669931, rivals: [71, 31, 55, 63, 29] });
  }, 120_000);

  it("on the new hard market fewer people fly later on", () => {
    const g = newGame({ seed: 1, mode: "career", diff: 2, name: "T", color: "#d33", hub: "zrh" });
    expect(demandScale(g, 1955)).toBe(1);
    expect(demandScale(g, 1970)).toBe(1);
    expect(demandScale(g, 2000)).toBeLessThan(demandScale(g, 1985));
    expect(demandScale(g, 2040)).toBeGreaterThan(0.75);
    expect(demandScale(g, 2040)).toBeLessThan(0.9);
  });
});
