// Makes src/data/land.json from Natural Earth (world-atlas): simplified coast rings and country
// borders, as flat arrays of lon,lat in hundredths of a degree. Run with `npm run land`.
import { readFileSync, writeFileSync } from "node:fs";
import { feature, mesh } from "topojson-client";

const land = JSON.parse(readFileSync("node_modules/world-atlas/land-50m.json", "utf8"));
const countries = JSON.parse(readFileSync("node_modules/world-atlas/countries-110m.json", "utf8"));

function simplify(pts, tol) {
  // Douglas-Peucker
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let max = 0, idx = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len;
      if (d > max) { max = d; idx = i; }
    }
    if (max > tol && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const area = (r) => { let s = 0; for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return Math.abs(s / 2); };

const geo = feature(land, land.objects.land);
const rings = [];
for (const f of geo.features ?? [geo]) {
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) {
    const outer = poly[0];
    const a = area(outer);
    if (a < 0.35) continue; // tiny islands
    // A closed ring starts and ends at the same point: split it at the point farthest from the start.
    let far = 0, fd = 0;
    for (let i = 1; i < outer.length - 1; i++) { const d = Math.hypot(outer[i][0] - outer[0][0], outer[i][1] - outer[0][1]); if (d > fd) { fd = d; far = i; } }
    const tol = a > 50 ? 0.09 : 0.06;
    const s = [...simplify(outer.slice(0, far + 1), tol), ...simplify(outer.slice(far), tol).slice(1)];
    if (s.length < 4) continue;
    rings.push(s.flatMap(([x, y]) => [Math.round(x * 100), Math.round(Math.max(-85, y) * 100)]));
  }
}
const b = mesh(countries, countries.objects.countries, (a, c) => a !== c);
const borders = b.coordinates.map((line) => simplify(line, 0.15).flatMap(([x, y]) => [Math.round(x * 100), Math.round(y * 100)]));
const out = { rings, borders };
writeFileSync("src/data/land.json", JSON.stringify(out));
const n = rings.reduce((s, r) => s + r.length / 2, 0);
console.log(`rings ${rings.length}, points ${n}, borders ${borders.length}, bytes ${JSON.stringify(out).length}`);
