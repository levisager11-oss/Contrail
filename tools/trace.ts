import { newGame, player, tick, creditLimit } from "../src/sim/game";
import { botStep } from "../src/sim/bot";
import { yearOf, sumCosts } from "../src/sim/types";
const g = newGame({ seed: 7, mode: "career", diff: 1, name: "Bot Air", color: "#d33", hub: "nyc" });
const me = player(g);
const from = Number(process.argv[2] ?? 1960), to = Number(process.argv[3] ?? 1963);
while (!g.over && yearOf(g.week) < to) {
  botStep(g, "careful");
  const cards = g.cards.map((c) => c.t).join(",");
  tick(g);
  if (yearOf(g.week) >= from && g.week % 6 === 0) {
    const m = me.months[me.months.length - 1];
    console.log(g.week, yearOf(g.week), "cash", Math.round(me.cash / 1e3), "debt", Math.round(me.debt / 1e3), "limit", Math.round(creditLimit(g, me) / 1e3), "red", me.redWeeks, "planes", me.planes.length, "wait", me.planes.filter((p) => p.ready > g.week).length, "idle", me.planes.filter((p) => !p.jobs.length).length, "mrev", Math.round((m?.rev ?? 0) / 1e3), "mcost", Math.round(sumCosts(m?.costs ?? ({} as any)) / 1e3), JSON.stringify(m?.costs && Object.fromEntries(Object.entries(m.costs).map(([k, v]) => [k.slice(0, 4), Math.round((v as number) / 1e3)]))), cards, g.news.slice(-1)[0]?.en.slice(0, 60));
  }
}
console.log(g.over);
