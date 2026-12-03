import { describe, expect, it } from "vitest";
import { newGame, player, scoreOf, tick, orderPlane, openRoute, setJob, companyValue, onSale, starterType } from "../src/sim/game";
import { botStep, runBot } from "../src/sim/bot";
import { splitMarket, fill, headOffice, type Entrant } from "../src/sim/market";
import { cardView, resolveCard } from "../src/sim/events";
import { buyOut, buyoutPrice, canBuyOut } from "../src/sim/rivals";
import { dailyGame, dailyPlan } from "../src/sim/daily";
import { CITIES, CITY } from "../src/sim/cities";
import { PLANES } from "../src/sim/planes";
import { yearOf } from "../src/sim/types";
import type { Game } from "../src/sim/types";

const start = (seed = 7, diff: 0 | 1 | 2 = 1, hub = "nyc") => newGame({ seed, mode: "career", diff, name: "Test Air", color: "#d33", hub });

/** Every number in a game, however deep, must be a real number. */
function badNumbers(v: unknown, path = "g", out: string[] = []): string[] {
  if (out.length > 5) return out;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) out.push(path);
  } else if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) badNumbers(v[i], `${path}[${i}]`, out);
  } else if (v && typeof v === "object") {
    for (const k of Object.keys(v)) badNumbers((v as Record<string, unknown>)[k], `${path}.${k}`, out);
  }
  return out;
}

function answerCards(g: Game, pick: number): void {
  while (g.cards.length) resolveCard(g, 0, pick);
}

describe("the simulation", () => {
  it("gives the same game for the same seed and the same moves", () => {
    const run = () => {
      const g = start(42);
      runBot(g, "careful", undefined, 1961);
      const me = player(g);
      return [g.week, Math.round(me.cash), me.planes.length, me.routes.length, g.airlines.map((a) => Math.round(a.value)).join(",")].join("|");
    };
    expect(run()).toBe(run());
  });

  it("gives different games for different seeds", () => {
    const a = start(1), b = start(2);
    for (let i = 0; i < 260; i++) { botStep(a, "careful"); tick(a); botStep(b, "careful"); tick(b); }
    expect(a.news.map((n) => n.en).join()).not.toBe(b.news.map((n) => n.en).join());
  });

  it("never produces a broken number over fifteen bot years, cards answered every way", () => {
    for (const [seed, pick] of [[7, 0], [11, 1], [13, 2]] as const) {
      const g = start(seed, 1, ["nyc", "lon", "tyo"][pick]);
      for (let i = 0; i < 52 * 15 && !g.over; i++) {
        answerCards(g, pick);
        botStep(g, "careful");
        tick(g);
        g.fx = [];
      }
      expect(badNumbers(g)).toEqual([]);
      expect(yearOf(g.week)).toBeGreaterThanOrEqual(1969);
    }
  }, 120_000);

  it("ends an airline that does nothing, and tells why", () => {
    const g = start(7);
    runBot(g, "idle");
    expect(g.over).toBeTruthy();
    expect(typeof g.over!.why).toBe("string");
    expect(yearOf(g.over!.w)).toBeLessThan(1975);
  });

  it("starts with one plane the airline owns, in its home city", () => {
    const g = start();
    const me = player(g);
    expect(me.planes.length).toBe(1);
    expect(me.planes[0].own).toBe(true);
    expect(CITIES[me.hub].id).toBe("nyc");
    expect(me.cash).toBeGreaterThan(0);
    expect(scoreOf(g)).toBeGreaterThan(0);
    expect(companyValue(g, me)).toBeGreaterThan(me.cash);
  });

  it("flies a route: travellers, income and costs show up after a week", () => {
    const g = start();
    const me = player(g);
    const r = openRoute(g, me, me.hub, CITIES.indexOf(CITY.chi));
    expect(r.ok).toBe(true);
    if (!r.ok || !r.route) return;
    expect(setJob(g, me, me.planes[0].id, r.route.id, 10).ok).toBe(true);
    tick(g);
    const w = me.routes[0].last;
    expect(w.pax[0]).toBeGreaterThan(0);
    expect(w.rev).toBeGreaterThan(0);
    expect(w.cost).toBeGreaterThan(0);
  });

  it("refuses what the airline cannot afford or fly", () => {
    const g = start(7, 2);
    const me = player(g);
    const dear = onSale(1955).slice().sort((a, b) => b.price - a.price)[0];
    me.cash = 1000;
    expect(orderPlane(g, me, dear.id, "buy").ok).toBe(false);
    expect(openRoute(g, me, me.hub, me.hub).ok).toBe(false);
    me.cash = 1e9;
    expect(openRoute(g, me, me.hub, CITIES.indexOf(CITY.chi)).ok).toBe(true);
    expect(openRoute(g, me, CITIES.indexOf(CITY.chi), me.hub).ok).toBe(false); // already there
    expect(setJob(g, me, 99999, 1, 5).ok).toBe(false);
  });

  it("always has a plane to start with, in every year", () => {
    for (let y = 1955; y <= 2040; y += 5) {
      expect(onSale(y).length).toBeGreaterThan(0);
      expect(starterType(y)).toBeTruthy();
    }
  });
});

describe("big moments", () => {
  it("buying a rival brings its planes, routes and home, and the game runs on", () => {
    const g = start(7);
    runBot(g, "careful", undefined, 1966);
    g.over = null;
    const me = player(g);
    const target = g.airlines.filter((a) => a.ai && a.alive).sort((a, b) => a.value - b.value)[0];
    me.cash += buyoutPrice(g, target) * 3 + 1e9;
    for (let i = 0; i < 60 && !canBuyOut(g, target); i++) tick(g);
    const before = { planes: me.planes.length, routes: me.routes.length, bases: me.bases.length, theirs: target.planes.length };
    if (canBuyOut(g, target)) {
      expect(buyOut(g, target.id)).toBe(true);
      expect(target.alive).toBe(false);
      expect(me.planes.length).toBe(before.planes + before.theirs);
      expect(me.bases.length).toBeGreaterThanOrEqual(before.bases);
      expect(new Set(me.planes.map((p) => p.id)).size).toBe(me.planes.length);
      expect(new Set(me.routes.map((r) => r.id)).size).toBe(me.routes.length);
      for (const p of me.planes) for (const j of p.jobs) expect(me.routes.some((r) => r.id === j.r)).toBe(true);
    }
    for (let i = 0; i < 60; i++) { botStep(g, "careful"); tick(g); g.fx = []; }
    expect(badNumbers(g)).toEqual([]);
  }, 60_000);

  it("a bank rescue comes once, then the airline is closed", () => {
    const g = start(9, 2);
    const me = player(g);
    me.cash = -5e7;
    let rescue = 0;
    for (let i = 0; i < 52 * 4 && !g.over; i++) {
      for (let c = g.cards.length - 1; c >= 0; c--) { if (g.cards[c].t === "rescue") rescue++; resolveCard(g, c, 0); }
      tick(g);
      g.fx = [];
    }
    expect(g.over?.why).toBe("bankrupt");
    expect(rescue).toBeLessThanOrEqual(1);
    expect(badNumbers(g)).toEqual([]);
  });
});

describe("the market", () => {
  const entrant = (cap: number, fare: number, quality = 1): Entrant => ({ al: null as never, route: null as never, cap: [cap, 0, 0], legs: 14, quality, hubBonus: 1, fare: [fare, 1, 1] });

  it("never seats more travellers than there are seats or travellers", () => {
    for (const cap of [50, 500, 5000, 50000]) {
      const res = splitMarket([2000, 0, 0], [entrant(cap, 1), entrant(cap * 2, 1.1)], 300, 1990);
      const total = res.pax[0][0] + res.pax[1][0];
      expect(res.pax[0][0]).toBeLessThanOrEqual(cap + 1e-6);
      expect(res.pax[1][0]).toBeLessThanOrEqual(cap * 2 + 1e-6);
      expect(total).toBeLessThanOrEqual(res.dem[0] * 1.001 + 1e-6);
      expect(res.pax[0][0]).toBeGreaterThanOrEqual(0);
    }
  });

  it("gives the cheaper and the better airline more travellers", () => {
    const price = splitMarket([3000, 0, 0], [entrant(4000, 1.2), entrant(4000, 0.8)], 0, 1990);
    expect(price.pax[1][0]).toBeGreaterThan(price.pax[0][0]);
    const quality = splitMarket([3000, 0, 0], [entrant(4000, 1, 0.8), entrant(4000, 1, 1.3)], 0, 1990);
    expect(quality.pax[1][0]).toBeGreaterThan(quality.pax[0][0]);
  });

  it("fills planes smoothly and never past full", () => {
    let last = 0;
    for (let x = 0; x <= 5; x += 0.05) {
      const f = fill(x);
      expect(f).toBeGreaterThanOrEqual(last - 1e-9);
      expect(f).toBeLessThan(0.94);
      last = f;
    }
  });

  it("charges a big airline a bigger head office share than a small one", () => {
    expect(headOffice(10_000, 1960)).toBeLessThan(headOffice(10_000_000, 1960));
    expect(headOffice(1e12, 2030)).toBeLessThan(0.23);
  });
});

describe("event cards", () => {
  it("every card that comes up can be shown in both languages and answered every way", () => {
    const seen = new Set<string>();
    for (const [seed, pick] of [[3, 0], [5, 1], [8, 2], [21, 0]] as const) {
      const g = start(seed, 1, ["nyc", "lon", "sin", "par"][seed % 4]);
      for (let i = 0; i < 52 * 22 && !g.over; i++) {
        while (g.cards.length) {
          const v = cardView(g, g.cards[0]);
          seen.add(g.cards[0].t);
          expect(v.title[0].length).toBeGreaterThan(0);
          expect(v.title[1].length).toBeGreaterThan(0);
          expect(v.text[0].length).toBeGreaterThan(0);
          expect(v.text[1].length).toBeGreaterThan(0);
          expect(v.opts.length).toBeGreaterThan(0);
          for (const o of v.opts) { expect(o.label[0]).toBeTruthy(); expect(o.label[1]).toBeTruthy(); }
          const out = resolveCard(g, 0, pick);
          expect(out[0]).not.toMatch(/undefined|NaN/);
          expect(out[1]).not.toMatch(/undefined|NaN|ß/);
        }
        botStep(g, "careful");
        tick(g);
        g.fx = [];
      }
      expect(badNumbers(g)).toEqual([]);
    }
    expect(seen.size).toBeGreaterThanOrEqual(5);
  }, 180_000);
});

describe("the daily challenge", () => {
  it("is the same for everyone on a day and differs between days", () => {
    expect(dailyPlan("2026-12-03")).toEqual(dailyPlan("2026-12-03"));
    const days = new Set<string>();
    for (let d = 1; d <= 28; d++) {
      const p = dailyPlan(`2026-11-${String(d).padStart(2, "0")}`);
      days.add(`${p.year}-${p.hub}-${p.cash}-${p.twist}`);
      expect(CITY[p.hub]).toBeTruthy();
      expect(p.cash).toBeGreaterThan(0);
    }
    expect(days.size).toBeGreaterThan(20);
  });

  it("starts the same game twice and ends after ten years", () => {
    const a = dailyGame("2026-12-03", "A", "#d33"), b = dailyGame("2026-12-03", "A", "#d33");
    const y0 = yearOf(a.week);
    for (let i = 0; i < 60; i++) { botStep(a, "careful"); tick(a); botStep(b, "careful"); tick(b); }
    expect(Math.round(player(a).cash)).toBe(Math.round(player(b).cash));
    runBot(a, "careful");
    expect(a.over).toBeTruthy();
    expect(yearOf(a.over!.w) - y0).toBeLessThanOrEqual(10);
    // Finishing is a badge of its own, and it is given in the very week the game ends.
    if (a.over!.why === "end") expect(a.flags["a:daily-done"]).toBe(a.over!.w);
    expect(a.over!.why).toBe("end");
  }, 60_000);
});

describe("the lists the game is built from", () => {
  it("has about 150 cities with unique ids and both names", () => {
    expect(CITIES.length).toBeGreaterThanOrEqual(140);
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(CITIES.length);
    for (const c of CITIES) {
      expect(c.name && c.de).toBeTruthy();
      expect(Math.abs(c.lat)).toBeLessThanOrEqual(80);
      expect(Math.abs(c.lon)).toBeLessThanOrEqual(180);
    }
  });

  it("has planes with unique ids, sensible numbers and German texts without ß", () => {
    expect(new Set(PLANES.map((p) => p.id)).size).toBe(PLANES.length);
    for (const p of PLANES) {
      expect(p.seats).toBeGreaterThan(0);
      expect(p.range).toBeGreaterThan(0);
      expect(p.price).toBeGreaterThan(0);
      expect(JSON.stringify(p)).not.toMatch(/ß/);
    }
  });
});
