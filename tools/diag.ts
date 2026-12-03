// Why does one airline earn more than another? `npx tsx tools/diag.ts [years] [hub] [style]`
import { newGame, player, leaseRate, onSale } from "../src/sim/game";
import { botStep, type Style } from "../src/sim/bot";
import { tick } from "../src/sim/game";
import { PLANE, listPrice } from "../src/sim/planes";
import { CITIES } from "../src/sim/cities";
import { yearOf } from "../src/sim/types";
const years = Number(process.argv[2] ?? 5), hub = process.argv[3] || "nyc", style = (process.argv[4] as Style) || "careful";
const g = newGame({ seed: 7, mode: "career", diff: 1, name: "Bot Air", color: "#d33", hub });
const k = (n: number) => (n / 1e3).toFixed(0) + "k";
for (let w = 0; w < years * 52; w++) { botStep(g, style); tick(g); }
const year = yearOf(g.week);
console.log("year", year, "on sale", onSale(year).map((t) => `${t.id}:${t.seats}s:${k(listPrice(t, year))}:lease ${k(leaseRate(g, t))}`).join(" | "));
for (const al of g.airlines) {
  if (!al.alive) continue;
  const yr = al.years[al.years.length - 1];
  console.log(`\n${al.name} hub ${CITIES[al.hub].name} cash ${k(al.cash)} debt ${k(al.debt)} value ${k(al.value)} planes ${al.planes.length} rep ${al.rep.toFixed(0)} year: rev ${k(yr?.rev ?? 0)} profit ${k(yr?.profit ?? 0)}`);
  const types: Record<string, number> = {};
  for (const p of al.planes) types[p.t] = (types[p.t] || 0) + 1;
  console.log(" fleet", JSON.stringify(types), "leased", al.planes.filter((p) => !p.own).length);
  const rs = [...al.routes].sort((a, b) => (b.last.rev - b.last.cost) - (a.last.rev - a.last.cost)).slice(0, 6);
  for (const r of rs) {
    const cap = r.last.cap.reduce((a, b) => a + b, 0), px = r.last.pax.reduce((a, b) => a + b, 0);
    console.log(`  ${CITIES[r.a].name}-${CITIES[r.b].name} ${Math.round(r.dist)}km fare ${r.fare.map((f) => f.toFixed(2)).join("/")} dem ${r.last.dem.map(Math.round).join("/")} pax ${Math.round(px)}/${Math.round(cap)} rev ${k(r.last.rev)} cost ${k(r.last.cost)} share ${(r.last.share * 100).toFixed(0)}% rivals ${r.last.rivals}`);
  }
  if (yr) console.log(" year books", JSON.stringify(Object.fromEntries(Object.entries(yr).map(([a, b]) => [a, typeof b === "number" ? Math.round(b / 1000) : b]))));
}
