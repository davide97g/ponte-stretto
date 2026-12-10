// Bot di prova: gioca davvero (headless, muto), arriva a Messina e oltre, poi cade apposta.
// PONTE_URL=http://localhost:5591 node itch/bot.mjs [piloni]   (default 33)
import { chromium } from "/Users/davideghiotto/personal/projects/videogames/germoglio/node_modules/playwright/index.mjs";
import { mkdirSync } from "node:fs";
const URL_ = (process.env.PONTE_URL || "http://localhost:5451") + "/?mute&touch";
const N = Number(process.argv[2] || 33);
const OUT = new URL("out/bot/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
const errs = [];
p.on("pageerror", (e) => errs.push(String(e.stack || e)));
p.on("console", (m) => m.type() === "error" && !m.text().includes("ERR_FAILED") && errs.push(m.text()));
await p.route("**/api/**", (r) => r.abort());
await p.goto(URL_);
await p.waitForTimeout(800);
await p.keyboard.press("Space");
const seen = { vip: false, flip: false, messina: false, perfect: 0 };
let lastCombo = 0;
for (let i = 0; i < N; i++) {
  await p.waitForFunction(() => window.__ponte().phase === "ready" || window.__ponte().state !== "play", null, { timeout: 15000 });
  const s = await p.evaluate(() => window.__ponte());
  if (s.state !== "play") break;
  if (s.kind === "vip") seen.vip = true;
  if (s.upside) seen.flip = true;
  if (s.lap > 0) seen.messina = true;
  await p.keyboard.down(" ");
  await p.waitForTimeout((s.need / s.speed) * 1000 - 4);
  await p.keyboard.up(" ");
  if (s.built === 13) await p.waitForTimeout(500), await p.screenshot({ path: OUT + "flip.png" });
  if (s.built === 29) await p.waitForTimeout(1500), await p.screenshot({ path: OUT + "messina.png" });
  if (s.kind === "vip" && !seen.vipShot) seen.vipShot = true, await p.waitForTimeout(250), await p.screenshot({ path: OUT + "vip.png" });
  const a = await p.evaluate(() => window.__ponte());
  if (a.combo > lastCombo) seen.perfect++;
  lastCombo = a.combo;
}
const end = await p.evaluate(() => window.__ponte());
console.log("dopo", N, "piloni:", JSON.stringify(end), JSON.stringify(seen));
// caduta voluta: campata cortissima
await p.waitForFunction(() => window.__ponte().phase === "ready");
await p.keyboard.down(" ");
await p.waitForTimeout(60);
await p.keyboard.up(" ");
await p.waitForTimeout(900);
await p.screenshot({ path: OUT + "fall.png" });
await p.waitForFunction(() => window.__ponte().state === "dead");
await p.waitForTimeout(2600);
await p.screenshot({ path: OUT + "gameover.png" });
// riprova
await p.keyboard.press("Space");
await p.waitForTimeout(500);
const again = await p.evaluate(() => window.__ponte());
console.log("riprova:", again.state, again.score);
console.log("errori:", errs.length ? errs : "nessuno");
await b.close();
if (errs.length || again.state !== "play") process.exit(1);
