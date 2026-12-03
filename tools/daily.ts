// How a careful computer player fares in the daily challenge of some days: `npx tsx tools/daily.ts [days] [first day]`
import { dailyGame, dailyPlan, TWISTS } from "../src/sim/daily";
import { player, scoreOf } from "../src/sim/game";
import { runBot, type Style } from "../src/sim/bot";

const n = Number(process.argv[2] ?? 7);
const first = new Date(process.argv[3] ?? "2026-12-03");
const style = (process.argv[4] as Style) || "careful";
for (let i = 0; i < n; i++) {
  const day = new Date(first.getTime() + i * 86400000).toISOString().slice(0, 10);
  const p = dailyPlan(day);
  const g = dailyGame(day, "Bot Air", "#d33");
  runBot(g, style);
  const me = player(g);
  console.log(`${day} ${p.year} ${p.hub} cash ${Math.round(p.cash / 1000)}k twist ${p.twist} (${TWISTS[p.twist][0].slice(0, 28)}…) → ${g.over?.why} score ${scoreOf(g)} planes ${me.planes.length} routes ${me.routes.length} rivals ${g.airlines.slice(1).map((a) => (a.alive ? Math.round(a.value / 1e6) + "M" : "x")).join(" ")}`);
}
