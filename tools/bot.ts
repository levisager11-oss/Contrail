// Balance runs: `npm run bot -- [style] [difficulty] [hub] [seed]`
import { newGame, player, scoreOf } from "../src/sim/game";
import { runBot, type Style } from "../src/sim/bot";
import { yearOf } from "../src/sim/types";

const style = (process.argv[2] as Style) || "careful";
const diff = Number(process.argv[3] ?? 1) as 0 | 1 | 2;
const hub = process.argv[4] || "zrh";
const seed = Number(process.argv[5] ?? 7);
const every = Number(process.argv[6] ?? 5);
const until = Number(process.argv[7] ?? 9999);
const g = newGame({ seed, mode: "career", diff, name: "Bot Air", color: "#d33", hub });
const fmt = (n: number) => (Math.abs(n) >= 1e9 ? (n / 1e9).toFixed(2) + "B" : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1) + "M" : (n / 1e3).toFixed(0) + "k");
const t0 = Date.now();
runBot(g, style, (g, year) => {
  if ((year - 1955) % every && year !== 1956) return;
  const me = player(g);
  const yr = me.years[me.years.length - 1];
  const riv = g.airlines.slice(1).map((a) => (a.alive ? `${a.code}:${fmt(a.value)}/${a.planes.length}p` : `${a.code}:x`)).join(" ");
  console.log(`${year} cash ${fmt(me.cash)} debt ${fmt(me.debt)} value ${fmt(me.value)} planes ${me.planes.length} routes ${me.routes.length} rev ${fmt(yr?.rev ?? 0)} profit ${fmt(yr?.profit ?? 0)} pax ${fmt(yr?.pax ?? 0)} rep ${me.rep.toFixed(0)} | ${riv}`);
}, until);
console.log(`over: ${g.over?.why} in ${g.over ? yearOf(g.over.w) : "-"}, score ${scoreOf(g)}, ${Date.now() - t0} ms`);
