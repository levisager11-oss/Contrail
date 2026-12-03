import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { pack, parseSave } from "../src/app/save";
import { newGame, player, tick, findRoute } from "../src/sim/game";
import { botStep, runBot } from "../src/sim/bot";
import { dailyGame } from "../src/sim/daily";
import { temper } from "../src/sim/rivals";

// A save written by version 1.0 of the game (a hard career in 1985 and a daily challenge), kept as it was.
const OLD = readFileSync(new URL("./fixtures/save-1.0.txt", import.meta.url), "utf8");

describe("a save from version 1.0", () => {
  it("loads and plays on", () => {
    const s = parseSave(OLD);
    expect(s.best).toBe(1234);
    for (const g of [s.career!, s.daily!]) {
      expect(g).toBeTruthy();
      const before = player(g).planes.length;
      expect(before).toBeGreaterThan(0);
      for (let i = 0; i < 60; i++) { botStep(g, "careful"); tick(g); }
      expect(g.over?.why).not.toBe("bankrupt");
      expect(Number.isFinite(player(g).value)).toBe(true);
      expect(Number.isFinite(player(g).cash)).toBe(true);
    }
    // And it is saved again without trouble.
    const again = parseSave(pack(s));
    expect(again.career!.week).toBe(s.career!.week);
  }, 120_000);
});

describe("difficulty", () => {
  it("keeps the daily challenge's rivals as they always were", () => {
    const g = dailyGame("2026-12-03", "A", "#123");
    const t = temper(g);
    expect(t.hunt).toBe(0);
    expect(t.under).toBe(0);
    expect(t.raid).toBe(0);
    const a = dailyGame("2026-12-03", "A", "#123"), b = dailyGame("2026-12-03", "B", "#456");
    for (let i = 0; i < 150; i++) for (const g of [a, b]) { botStep(g, "careful"); tick(g); }
    expect(b.airlines.map((x) => x.routes.length)).toEqual(a.airlines.map((x) => x.routes.length));
    expect(player(b).cash).toBeCloseTo(player(a).cash, 0);
  }, 120_000);

  it("on hard, rivals come after the player's best routes; on easy they mostly stay away", () => {
    const shared = (diff: 0 | 2) => {
      const g = newGame({ seed: 5, mode: "career", diff, name: "T", color: "#d33", hub: "nyc" });
      runBot(g, "careful", undefined, 1972);
      const me = player(g);
      let n = 0;
      for (const r of me.routes) if (g.airlines.some((o) => o.ai && o.alive && findRoute(o, r.a, r.b))) n++;
      return n / Math.max(1, me.routes.length);
    };
    const easy = shared(0), hard = shared(2);
    expect(hard).toBeGreaterThan(easy);
    expect(hard).toBeGreaterThan(0.15);
  }, 120_000);
});
