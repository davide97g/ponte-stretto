// Copertina (630x500) e screenshot (960x720 + telefono 390x844) per itch, headless e muto.
// PONTE_URL=http://localhost:5591 node itch/shots.mjs   (default: il server di sviluppo su :5451)
import { chromium } from "/Users/davideghiotto/personal/projects/videogames/germoglio/node_modules/playwright/index.mjs";
import { mkdirSync } from "node:fs";
const BASE = process.env.PONTE_URL || "http://localhost:5451";
const OUT = new URL(".", import.meta.url).pathname;
mkdirSync(OUT + "out/screenshots", { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const shot = (p, name) => p.screenshot({ path: `${OUT}out/screenshots/${name}.png` });

async function page(w, h, phone = false, dsf = 1) {
  const p = await b.newPage(
    phone ? { viewport: { width: w, height: h }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } : { viewport: { width: w, height: h }, deviceScaleFactor: dsf },
  );
  await p.route("**/api/**", (r) => r.abort());
  await p.goto(`${BASE}/?mute&test${phone ? "&touch" : ""}`);
  await p.waitForFunction(() => typeof window.__ponte === "function");
  await p.waitForTimeout(700);
  await p.evaluate(() => {
    document.getElementById("mute").style.display = "none";
    document.getElementById("nick").hidden = true;
  });
  return p;
}
const ready = (p) => p.waitForFunction(() => window.__ponte().phase === "ready" || window.__ponte().state !== "play");
// una campata: `err` = errore in unità di gioco (0 = Perfetto)
async function span(p, err = 0) {
  await ready(p);
  const s = await p.evaluate(() => window.__ponte());
  await p.keyboard.down(" ");
  await p.waitForTimeout(((s.need + err) / s.speed) * 1000 - 4);
  await p.keyboard.up(" ");
}
async function start(p, skip = 0) {
  await p.keyboard.press("Space");
  await ready(p);
  if (skip) await p.evaluate((n) => window.__ponteSkip(n), skip);
}

// copertina: pixel grossi (315x250 a 2x = 630x500), inaugurazione in corso + titolo pixel
{
  const p = await page(315, 250, false, 2);
  await start(p, 3);
  await p.evaluate(() => window.__ponteClean());
  await span(p);
  await span(p);
  await p.waitForTimeout(450); // inaugurazione del pilone n. 5 in corso
  await p.evaluate(() => {
    window.__ponteClean();
    const d = document.createElement("div");
    d.innerHTML = "PONTE SULLO <span style='color:#ffd23a'>STRETTO</span>";
    d.style.cssText =
      "position:fixed;left:0;right:0;bottom:6px;text-align:center;font:34px 'Jersey 10',monospace;color:#fff;letter-spacing:1px;" +
      "text-shadow:2px 0 #1a1020,-2px 0 #1a1020,0 2px #1a1020,0 -2px #1a1020,2px 2px #1a1020,-2px 2px #1a1020,2px -2px #1a1020,-2px -2px #1a1020,0 4px #1a1020";
    document.body.append(d);
  });
  await p.waitForTimeout(150);
  await p.screenshot({ path: OUT + "cover.png" });
  await p.close();
}
// desktop 960x720
{
  const p = await page(960, 720);
  await shot(p, "01-menu");
  await start(p);
  for (let i = 0; i < 4; i++) await span(p);
  await p.waitForTimeout(250);
  await shot(p, "02-perfetto");
  await p.evaluate(() => window.__ponteSkip(7));
  await span(p);
  await p.waitForTimeout(900);
  await shot(p, "03-passeggero-onore");
  await p.close();
}
{
  const p = await page(960, 720);
  await start(p, 12);
  await span(p);
  await ready(p);
  await p.waitForTimeout(700);
  await shot(p, "04-mondo-al-contrario");
  await p.close();
}
{
  const p = await page(960, 720);
  await start(p, 28);
  await span(p);
  await span(p);
  await p.waitForTimeout(1200);
  await shot(p, "05-messina");
  await p.close();
}
{
  const p = await page(960, 720);
  await start(p, 2);
  await span(p, -60); // corta: in mare
  await p.waitForTimeout(700);
  await shot(p, "06-splash");
  await p.waitForFunction(() => window.__ponte().state === "dead");
  await p.waitForTimeout(2500);
  await shot(p, "07-game-over");
  await p.close();
}
// telefono 390x844
{
  const p = await page(390, 844, true);
  await shot(p, "08-telefono-menu");
  await start(p, 3);
  await span(p);
  await span(p);
  await p.waitForTimeout(450);
  await shot(p, "09-telefono-inaugurazione");
  await p.close();
}
await b.close();
