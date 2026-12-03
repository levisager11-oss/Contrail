// Opens the built game in a headless browser, runs a scenario and takes pictures.
// node tools/shot.mjs <scenario.mjs> [width] [height] [scale]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
import { pathToFileURL } from "node:url";
import path from "node:path";

const [, , file, w = "390", h = "780", scale = "2"] = process.argv;
const url = process.env.URL || "http://localhost:4174/";
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +scale, hasTouch: +w < 900, locale: process.env.LANG_UI || "en-US" });
const page = await ctx.newPage();
import fs from "node:fs";
if (process.env.SAVE_IN) {
  const data = fs.readFileSync(process.env.SAVE_IN, "utf8");
  await ctx.addInitScript((d) => { if (!localStorage.getItem("contrail.save")) localStorage.setItem("contrail.save", d); }, data);
}
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push("PAGEERROR " + e.message));
await page.goto(url);
await page.waitForTimeout(500);
const shot = async (name) => { await page.waitForTimeout(350); await page.screenshot({ path: `.shots/${name}-${w}x${h}.png` }); };
const mod = await import(pathToFileURL(path.resolve(file)).href);
try {
  await mod.default({ page, shot, w: +w, h: +h });
} catch (e) {
  console.log("SCENARIO FAILED", e.message);
  await shot("failed");
}
if (process.env.SAVE_OUT) {
  const d = await page.evaluate(() => { window.__contrail.persist(); return localStorage.getItem("contrail.save"); });
  fs.writeFileSync(process.env.SAVE_OUT, d);
  console.log("save size", d.length);
}
if (errors.length) console.log("ERRORS:\n" + errors.slice(0, 12).join("\n"));
else console.log("no console errors");
await browser.close();
