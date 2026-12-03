// Do the sound files load and decode once the player has tapped something?
export default async function ({ page }) {
  const bad = [];
  page.on("response", (r) => { if (r.url().includes("/audio/") && r.status() >= 400) bad.push(r.url() + " " + r.status()); });
  await page.getByRole("button", { name: /New career|Neue Karriere/ }).click();
  await page.getByRole("button", { name: /Take off|Abheben/ }).click();
  await page.waitForTimeout(2500);
  const got = await page.evaluate(() => performance.getEntriesByType("resource").filter((e) => e.name.includes("/audio/")).map((e) => e.name.split("/").pop() + ":" + Math.round(e.transferSize / 1024) + "k"));
  console.log("audio loaded:", got.join(" ") || "none", "| failed:", bad.join(" ") || "none");
}
