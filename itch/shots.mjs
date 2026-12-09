// Copertina (630x500) e screenshot (960x720) per itch. Serve `bun run dev` su :5451.
// node itch/shots.mjs   (usa il Chrome di sistema, headless e muto)
import { chromium } from "/Users/davideghiotto/personal/projects/videogames/germoglio/node_modules/playwright/index.mjs";
import { mkdirSync } from "node:fs";
const OUT = new URL(".", import.meta.url).pathname;
mkdirSync(OUT + "out/screenshots", { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
async function page(w, h) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.route("**/api/**", (r) => r.abort());
  await p.goto("http://localhost:5451/?mute");
  await p.waitForTimeout(700);
  await p.evaluate(() => { document.getElementById("mute").style.display = "none"; });
  return p;
}
// costruisce n piloni giusti (mira al centro), poi tiene premuto per `holdFrac` della campata successiva
async function play(p, n, holdFrac = 0) {
  await p.keyboard.press("Space");
  for (let i = 0; i < n; i++) {
    await p.waitForFunction(() => window.__ponte().phase === "ready");
    const s = await p.evaluate(() => window.__ponte());
    await p.keyboard.down(" ");
    await p.waitForTimeout((s.need / s.speed) * 1000 + (i % 2 ? 25 : -10));
    await p.keyboard.up(" ");
    await p.waitForTimeout(200);
  }
  await p.waitForFunction(() => window.__ponte().phase === "ready");
  await p.waitForTimeout(1800);
  if (holdFrac) {
    const s = await p.evaluate(() => window.__ponte());
    await p.keyboard.down(" ");
    await p.waitForTimeout((s.need / s.speed) * 1000 * holdFrac);
  }
}
// copertina: partita in corso + titolo sopra
{
  const p = await page(630, 500);
  await play(p, 4, 0.75);
  await p.evaluate(() => {
    const d = document.createElement("div");
    d.innerHTML = "PONTE SULLO <span style='color:#ffd400'>STRETTO</span>";
    d.style.cssText = "position:fixed;left:0;right:0;bottom:22px;text-align:center;font:800 47px 'Bricolage Grotesque',sans-serif;color:#fff;-webkit-text-stroke:2px #0d2033;text-shadow:0 4px 0 #0d2033,0 0 24px #0d2033aa;letter-spacing:0.5px";
    document.body.append(d);
  });
  await p.screenshot({ path: OUT + "cover.png" });
}
{
  const p = await page(960, 720);
  await p.evaluate(() => { document.getElementById("nick").hidden = true; });
  await p.screenshot({ path: `${OUT}out/screenshots/01-menu.png` });
}
{
  const p = await page(960, 720);
  await play(p, 6, 0.6);
  await p.screenshot({ path: `${OUT}out/screenshots/02-cantiere.png` });
  await p.keyboard.up(" ");
  await p.waitForTimeout(400);
  await p.waitForFunction(() => window.__ponte().phase === "ready" || window.__ponte().state === "dead");
  if ((await p.evaluate(() => window.__ponte().state)) === "play") await p.keyboard.press("Space"); // campata cortissima: in mare
  await p.waitForTimeout(2600);
  await p.screenshot({ path: `${OUT}out/screenshots/03-ricorso.png` });
}
await b.close();
