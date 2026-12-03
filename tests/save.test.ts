import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { emptySave, pack, parseSave } from "../src/app/save";
import { newGame, player, tick } from "../src/sim/game";
import { botStep, runBot } from "../src/sim/bot";
import { ACHIEVEMENTS } from "../src/sim/goals";

const game = (years: number) => {
  const g = newGame({ seed: 4242, mode: "career", diff: 1, name: "Save Air", color: "#d33", hub: "nyc" });
  runBot(g, "careful", undefined, 1955 + years);
  g.over = null;
  return g;
};

describe("saving", () => {
  it("starts clean on anything that is not a save", () => {
    const empty = emptySave();
    for (const raw of [null, "", "x", "{", "[]", "null", "42", '"text"', '{"career":5}', '{"career":{"v":1}}', '{"career":{"v":1,"airlines":[],"week":3}}', '{"career":{"v":1,"airlines":[{"cash":null}],"week":3}}', "z1:", "z1:%%%%", "z1:AAAA", '{"set":7,"best":"a","dailyBest":[1,2]}']) {
      const s = parseSave(raw);
      expect(s.career).toBeNull();
      expect(s.sandbox).toBeNull();
      expect(s.daily).toBeNull();
      expect(s.set).toEqual(empty.set);
      expect(s.best).toBe(0);
    }
  });

  it("keeps settings and best scores when the game in a save is broken", () => {
    const s = parseSave(JSON.stringify({ set: { lang: "de", music: 0.2 }, best: 1234, dailyBest: ["2026-12-03", 55], career: { v: 999 } }));
    expect(s.set.lang).toBe("de");
    expect(s.set.music).toBe(0.2);
    expect(s.set.sfx).toBe(0.7);
    expect(s.best).toBe(1234);
    expect(s.dailyBest).toEqual(["2026-12-03", 55]);
    expect(s.career).toBeNull();
  });

  it("brings a young game back as it was", () => {
    const g = game(2);
    const s = emptySave();
    s.career = g;
    const back = parseSave(pack(s)).career!;
    expect(back).toBeTruthy();
    expect(back.week).toBe(g.week);
    expect(player(back).planes.length).toBe(player(g).planes.length);
    expect(player(back).routes.length).toBe(player(g).routes.length);
    expect(Math.round(player(back).cash)).toBe(Math.round(player(g).cash));
    expect(back.airlines.length).toBe(g.airlines.length);
  });

  it("squeezes a long career far below 150 KB and it still plays on", () => {
    const g = game(40);
    const s = emptySave();
    s.career = g;
    s.sandbox = game(3);
    const raw = pack(s);
    expect(raw.startsWith("z1:")).toBe(true);
    expect(raw.length).toBeLessThan(150_000);
    const back = parseSave(raw).career!;
    expect(back.week).toBe(g.week);
    expect(player(back).planes.length).toBe(player(g).planes.length);
    expect(back.airlines.map((a) => a.planes.length)).toEqual(g.airlines.map((a) => a.planes.length));
    expect(back.airlines.map((a) => a.routes.length)).toEqual(g.airlines.map((a) => a.routes.length));
    // The loaded game runs on without trouble, and close to the one that was never saved.
    for (let i = 0; i < 26; i++) { botStep(back, "careful"); tick(back); botStep(g, "careful"); tick(g); }
    const a = player(back).value, b = player(g).value;
    expect(Number.isFinite(a)).toBe(true);
    expect(Math.abs(a - b) / Math.abs(b)).toBeLessThan(0.2);
  }, 240_000);

  it("saving twice gives the same text", () => {
    const s = emptySave();
    s.career = game(1);
    const once = pack(s);
    expect(pack(parseSave(once))).toBe(once);
  });
});

describe("toki.json", () => {
  const toki = JSON.parse(readFileSync(new URL("../toki.json", import.meta.url), "utf8"));
  const len = (s: string) => [...s].length;

  it("stays inside Toki's limits", () => {
    expect(toki.slug).toBe("contrail");
    expect(toki.folder).toBe("dist");
    expect(len(toki.description)).toBeLessThanOrEqual(1000);
    expect(len(toki.description_de)).toBeLessThanOrEqual(1000);
    expect(toki.achievements.length).toBeLessThanOrEqual(30);
    expect(toki.boards.length).toBeLessThanOrEqual(10);
    for (const a of toki.achievements) {
      expect(a.id).toMatch(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,31}$/);
      expect(len(a.name)).toBeLessThanOrEqual(40);
      expect(len(a.name_de)).toBeLessThanOrEqual(40);
      expect(len(a.description)).toBeLessThanOrEqual(120);
      expect(len(a.description_de)).toBeLessThanOrEqual(120);
      expect(a.name_de + a.description_de).not.toMatch(/ß/);
    }
  });

  it("lists exactly the badges and score lists the game uses", () => {
    expect(toki.achievements.map((a: { id: string }) => a.id).sort()).toEqual(ACHIEVEMENTS.map((a) => a.id).sort());
    const ids = toki.boards.map((b: { id: string }) => b.id);
    expect(ids).toContain("");
    expect(toki.boards.find((b: { id: string }) => b.id === "daily").day_list).toBe(true);
    const src = readFileSync(new URL("../src/app/play.ts", import.meta.url), "utf8") + readFileSync(new URL("../src/app/store.ts", import.meta.url), "utf8");
    for (const m of src.matchAll(/score\([^,)]+,\s*"([a-z]+)"\)/g)) expect(ids).toContain(m[1]);
  });
});
