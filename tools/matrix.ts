// Balance matrix: one career per line as JSON. `npx tsx tools/matrix.ts careful 1 zrh 7`
import { newGame, player, scoreOf } from "../src/sim/game";
import { runBot, type Style } from "../src/sim/bot";
import { yearOf } from "../src/sim/types";

const style = (process.argv[2] as Style) || "careful";
const diff = Number(process.argv[3] ?? 1) as 0 | 1 | 2;
const hub = process.argv[4] || "zrh";
const seed = Number(process.argv[5] ?? 7);
const g = newGame({ seed, mode: "career", diff, name: "Bot Air", color: "#d33", hub });
let best = 0, rev = 0, fr = 0, ch = 0;
runBot(g, style, (g) => {
  best = Math.max(best, scoreOf(g));
  const m = player(g).months.slice(-12);
  if (yearOf(g.week) >= 1975) for (const x of m) { rev += x.rev; fr += x.fr ?? 0; ch += x.ch ?? 0; }
});
(globalThis as any).__extra = { freight: +(fr / Math.max(1, rev)).toFixed(3), charter: +(ch / Math.max(1, rev)).toFixed(3), freighters: player(g).planes.filter((p) => p.fr).length };
const me = player(g);
const alive = g.airlines.filter((a) => a.alive || a === me);
const rank = 1 + alive.filter((a) => a !== me && a.value > me.value).length;
const cargo = (g as any).cargoShare?.(g) ?? undefined;
console.log(JSON.stringify({ style, diff, hub, seed, score: Math.max(best, scoreOf(g)), over: g.over?.why, year: g.over ? yearOf(g.over.w) : 0, rank, of: alive.length, planes: me.planes.length, extra: (globalThis as any).__extra ?? null }));
