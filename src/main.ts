// Ponte sullo Stretto — si costruisce un pilone alla volta.
// Tieni premuto (tocco ovunque, spazio, clic): la campata cresce in verticale. Lascia: cade verso il pilone dopo.
// Giusta: si attraversa. Corta o lunga: in mare. Al centro del pilone: "perfetto" e combo.
// Grafica in pixel art (atlas da Codex, tools/pack.py) su un canvas piccolo ingrandito a fattore intero.

import * as A from "./audio";
import * as G from "./gfx";
import * as TX from "./text";
import { buzz } from "./haptics";
import { board, displayName, player, setNick, submit, type Board, type Row } from "./scores";

import { liveScore } from "./scores";
liveScore(() => score); // punteggio della partita in corso, per i ping del biglietto

const ctx = G.ctx;
const safeEl = document.getElementById("safe")!;
const Q = new URLSearchParams(location.search);
const isTouch = matchMedia("(pointer: coarse)").matches || Q.has("touch");
const TAU = Math.PI * 2;

// ---------- colori (palette del concept) ----------
const C = {
  ink: "#1f1a2e",
  dark: "#2b2238",
  white: "#ffffff",
  cream: "#fbefd5",
  yellow: "#ffd23a",
  orange: "#f08a24",
  red: "#e0402e",
  wood: "#5a3a22",
  sea0: "#5fb0e0",
  grey: "#8a8f9c",
  blue: "#2f6fb0",
};

// stili di testo fissi (niente oggetti nuovi a ogni frame)
const T0: G.TextStyle = { c: C.red };
const T1: G.TextStyle = { c: C.wood };
const T2: G.TextStyle = { f: "m", c: C.ink };
const T3: G.TextStyle = { c: "#8a6a4a" };
const T4: G.TextStyle = { c: C.white, o: "#6b1a14" };
const T5: G.TextStyle = { c: C.ink };
const T6: G.TextStyle = { c: C.cream, o: "#4a2a14" };
const T7: G.TextStyle = { c: C.white, o: "#4a2a14", sh: "#3a1e0c" };
const T8: G.TextStyle = { c: C.white, o: C.ink, al: "l" };
const T9: G.TextStyle = { c: C.white, o: C.ink, al: "r" };
const T10: G.TextStyle = { c: C.white, o: C.ink };
const T11: G.TextStyle = { c: C.ink, al: "l" };
const T12: G.TextStyle = { f: "m", c: C.yellow, o: C.ink, sh: "#00000080" };
const T13: G.TextStyle = { c: C.red, al: "l" };
const T14: G.TextStyle = { c: C.ink, al: "r" };
const T15: G.TextStyle = { f: "m", c: C.cream, o: "#4a2a14", sh: "#3a1e0c" };
const T16: G.TextStyle = { c: C.yellow, o: C.ink };
const T17: G.TextStyle = { c: C.white, o: "#1e4a14" };
const T18: G.TextStyle = { c: "#7a8592", al: "l" };
const T19: G.TextStyle = { c: "#7a8592", al: "r" };
const T20: G.TextStyle = { f: "m", sc: 2, c: C.white, o: C.ink, sh: "#000000" };
const T21: G.TextStyle = { c: "#c8d4e4", o: C.ink };
const T22: G.TextStyle = { c: C.white, o: "#6b2a0a" };

// ---------- layout (pixel di gioco) ----------
let iw = 0, ih = 0, fieldW = 0, fieldX = 0, S = 1, topY = 0, seaY = 0, horizonY = 0, safeT = 0, safeB = 0;
let layer: HTMLCanvasElement, lctx: CanvasRenderingContext2D;
let skies: HTMLCanvasElement[] = [];
let seaCv: HTMLCanvasElement;
let clouds: HTMLCanvasElement[] = [];
let strip: HTMLCanvasElement;
let gen = 0; // generazione del layout: i piloni in cache si ridisegnano quando cambia
let muteBox = { x: 0, y: 0, w: 20, h: 20 };
let ostBox = { x: 0, y: 0, w: 20, h: 20 };
let nickTop = 0;

function resize() {
  G.resize();
  iw = G.iw;
  ih = G.ih;
  const cs = getComputedStyle(safeEl);
  safeT = Math.ceil(G.fromCss(parseFloat(cs.paddingTop) || 0));
  safeB = Math.ceil(G.fromCss(parseFloat(cs.paddingBottom) || 0));
  fieldW = Math.min(iw, ih * 0.56);
  fieldX = Math.floor((iw - fieldW) / 2);
  S = fieldW / 320; // 320 unità di mondo nella larghezza del campo
  horizonY = Math.round(ih * 0.52);
  topY = Math.round(ih * 0.73);
  seaY = Math.round(ih * 0.87);
  layer = document.createElement("canvas");
  layer.width = iw;
  layer.height = ih;
  lctx = layer.getContext("2d")!;
  lctx.imageSmoothingEnabled = false;
  buildSkies();
  buildSea();
  buildClouds();
  buildStrip();
  gen++;
  const r = muteBtn.getBoundingClientRect();
  muteBox = { x: Math.round(G.fromCss(r.left)), y: Math.round(G.fromCss(r.top)), w: Math.round(G.fromCss(r.width)), h: Math.round(G.fromCss(r.height)) };
  ostBox = { x: muteBox.x - muteBox.w - Math.round(G.fromCss(4)), y: muteBox.y, w: muteBox.w, h: muteBox.h };
  measureNick();
}

// cielo a bande con dithering: giorno, tramonto, notte
const SKY = [
  ["#3f8fdc", "#58a3e6", "#74b8ee", "#93ccf3", "#b4ddf6", "#d6edf7"],
  ["#2e3a7c", "#5a4a94", "#9a5c9c", "#dc6f86", "#f6966e", "#ffc57e"],
  ["#070b22", "#0c1434", "#121d46", "#1b2a5a", "#26396e", "#334a80"],
];
function buildSkies() {
  skies = SKY.map((cols) => {
    const c = document.createElement("canvas");
    c.width = iw;
    c.height = horizonY + 2;
    const x = c.getContext("2d")!;
    const n = cols.length, bh = (horizonY + 2) / n;
    for (let i = 0; i < n; i++) {
      x.fillStyle = cols[i];
      x.fillRect(0, Math.floor(i * bh), iw, Math.ceil(bh) + 1);
      if (i > 0) {
        // dithering tra due bande: 2 righe a scacchiera
        x.fillStyle = cols[i - 1];
        const y0 = Math.floor(i * bh);
        for (let yy = 0; yy < 3; yy++) for (let xx = (yy % 2); xx < iw; xx += yy === 1 ? 2 : 4) x.fillRect(xx, y0 + yy, 1, 1);
      }
    }
    return c;
  });
}
const SEA = ["#4f9fd8", "#3f8ccc", "#3279bb", "#2a67a8", "#235894", "#1d4b82"];
function buildSea() {
  seaCv = document.createElement("canvas");
  seaCv.width = iw;
  seaCv.height = ih - horizonY;
  const x = seaCv.getContext("2d")!;
  const h = ih - horizonY;
  const n = SEA.length;
  for (let i = 0; i < n; i++) {
    const y0 = Math.floor((h * (i * i)) / (n * n) * 0.9 + (h * i) / n * 0.1);
    x.fillStyle = SEA[i];
    x.fillRect(0, y0, iw, h);
    if (i > 0) {
      x.fillStyle = SEA[i - 1];
      for (let yy = 0; yy < 2; yy++) for (let xx = yy; xx < iw; xx += 2) x.fillRect(xx, y0 + yy, 1, 1);
    }
  }
  // riflesso chiaro sotto l'orizzonte
  x.fillStyle = "#8fd0f0";
  x.fillRect(0, 0, iw, 1);
}
function buildClouds() {
  clouds = [];
  for (let k = 0; k < 4; k++) {
    const w = 30 + k * 10, h = 12 + (k % 2) * 4;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d")!;
    const blobs: [number, number, number][] = [];
    let seed = 7 + k * 13;
    const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 5 + k; i++) blobs.push([4 + rnd() * (w - 8), h - 3 - rnd() * (h * 0.5), 3 + rnd() * (h * 0.45)]);
    for (let yy = 0; yy < h; yy++)
      for (let xx = 0; xx < w; xx++) {
        let inside = yy >= h - 3 && xx > 3 && xx < w - 3;
        let top = false;
        for (const [bx, by, r] of blobs) {
          const d = (xx - bx) ** 2 + (yy - by) ** 2;
          if (d < r * r) inside = true;
          if (d < r * r && yy < by - r * 0.2) top = true;
        }
        if (!inside) continue;
        x.fillStyle = yy >= h - 2 ? "#c9dcef" : top ? "#ffffff" : "#eef5fb";
        x.fillRect(xx, yy, 1, 1);
      }
    clouds.push(c);
  }
}
function buildStrip() {
  const T = Math.max(4, Math.round(STICK * S));
  strip = document.createElement("canvas");
  strip.width = 1000;
  strip.height = T;
  const x = strip.getContext("2d")!;
  x.fillStyle = "#6b2316";
  x.fillRect(0, 0, 1000, 1);
  x.fillRect(0, T - 1, 1000, 1);
  x.fillStyle = "#f07a4a";
  x.fillRect(0, 1, 1000, 1);
  x.fillStyle = "#a8341f";
  x.fillRect(0, T - 2, 1000, 1);
  const inner = T - 3;
  for (let xx = 0; xx < 1000; xx++)
    for (let yy = 0; yy < inner - 1 + 1; yy++) {
      const y = 2 + yy;
      if (y >= T - 2) continue;
      const m = xx % 6;
      const on = m === 0 || m === yy + 1 || 6 - m === yy + 1 || inner <= 1;
      x.fillStyle = on ? "#d4502e" : "#7a2a1c";
      x.fillRect(xx, y, 1, 1);
    }
  x.fillStyle = "#3a1810";
  x.fillRect(0, 0, 1, T);
}

// ---------- costanti di gioco (unità di mondo) ----------
const START_SPENT = 13.5; // miliardi
const LAP = 30; // piloni per arrivare in Sicilia (~3,3 km)
const PERF = 6; // mezza larghezza della zona "perfetto"
const X0 = 80; // dove sta il bordo destro del pilone corrente nel campo (unità)
const STICK = 7; // spessore della campata
const VIP_AT = [8, 21]; // il ministro attraversa da passeggero d'onore
const FLIP_AT = 13, FLIP_LEN = 3; // il mondo al contrario

// ---------- stato ----------
type Deco = "" | "ribbon" | "flag_it" | "flag_eu" | "cone" | "cricket" | "messina" | "cantiere" | "girders";
type Pylon = { x: number; w: number; n: number; seed: number; kind: number; deco: Deco; cut: number; cv: HTMLCanvasElement | null; cvGen: number };
type Span = { x: number; len: number; a: number; drop: boolean };
type Kind = "operaio" | "ingegnere" | "auto" | "vip";
type Phase = "ready" | "grow" | "fall" | "walk" | "scroll" | "drop";
let state: "menu" | "play" | "dead" = "menu";
let phase: Phase = "ready";
let pylons: Pylon[] = [];
let spans: Span[] = [];
let cur = 0;
let nextN = 0;
let span: Span | null = null;
let camX = 0, camFrom = 0, camTo = 0, camT = 0, camPx = 0;
let fallT = 0, waitT = 0, growT0 = 0;
let score = 0, built = 0, combo = 0, maxCombo = 0, lap = 0;
let spent = START_SPENT, spentShown = START_SPENT;
let hit = false, perfect = false;
let deadT = 0, goMsg = TX.GAMEOVER[0], tweet = "", tweetLines: string[] = [], goSub: string[] = [], likes = "";
let t = 0; // tempo globale
let shake = 0, flash = 0, scorePop = 0, cheerT = 0;
let best = Number(localStorage.getItem("ponte.best") || "0") || 0;
let newBest = false;
let pressed = false;
let ratchetAt = 0;
let newsIdx = Math.floor(Math.random() * TX.NEWS.length);
let inaug = 40 + Math.floor(Math.random() * 20);
let prog = 0, progShown = 0; // avanzamento verso Messina 0..1
let flipT = 0, flipOn = false, flipUntil = -1, diedFlipped = false;
let festa = 0;
let vipFell = false;
const walker = { x: 0, y: 0, vy: 0, kind: "operaio" as Kind, step: 0, target: 0, gone: false, swap: 0, fallT: 0 };

// ---------- particelle (pool fisso, niente allocazioni nel loop) ----------
// k: 0 punto, 1 animazione di sprite, 2 banconota, 3 coriandolo. scr: coordinate di schermo invece che di mondo
type P = { on: boolean; k: number; x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; c: string; s: number; name: string; frames: number; fps: number; scr: boolean };
const parts: P[] = Array.from({ length: 360 }, () => ({ on: false, k: 0, x: 0, y: 0, vx: 0, vy: 0, g: 0, life: 0, max: 1, c: "#fff", s: 1, name: "", frames: 1, fps: 10, scr: false }));
function part(): P {
  for (const p of parts) if (!p.on) return p;
  return parts[(Math.random() * parts.length) | 0];
}
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
function burst(x: number, y: number, n: number, color: string, speed: number, size = 1, scr = false) {
  for (let i = 0; i < n; i++) {
    const p = part(), a = rand(0, TAU), v = rand(0.3, 1) * speed;
    Object.assign(p, { on: true, k: 0, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.5, g: 600, life: 0, max: rand(0.4, 0.9), c: color, s: Math.random() < 0.3 ? size + 1 : size, scr });
  }
}
function anim(name: string, frames: number, fps: number, x: number, y: number, scr = false, vx = 0, vy = 0) {
  const p = part();
  Object.assign(p, { on: true, k: 1, name, frames, fps, x, y, vx, vy, g: 0, life: 0, max: frames / fps, scr });
}
function confetti(x: number, y: number, n: number, scr = true) {
  const cols = ["#e0402e", "#3fae4a", "#ffd23a", "#3f8fdc", "#ffffff", "#f08a24"];
  for (let i = 0; i < n; i++) {
    const p = part(), a = rand(-Math.PI * 0.9, -Math.PI * 0.1), v = rand(60, 200);
    Object.assign(p, { on: true, k: 3, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 160, life: 0, max: rand(1.2, 2.2), c: pick(cols), s: 1, scr });
  }
}
type Float = { on: boolean; text: string; x: number; y: number; life: number; c: string; big: boolean; burst: string };
const floats: Float[] = Array.from({ length: 12 }, () => ({ on: false, text: "", x: 0, y: 0, life: 0, c: "#fff", big: false, burst: "" }));
function float(text: string, x: number, y: number, c = "#ffffff", big = false, burstName = "") {
  const f = floats.find((f) => !f.on) || floats[0];
  Object.assign(f, { on: true, text, x, y, life: 0, c, big, burst: burstName });
}
let callout: { text: string; sub: string; life: number } | null = null;
let ticker: { text: string; t: number; w: number } | null = null;
function news(text: string) {
  ticker = { text, t: 0, w: G.measure(text, "s") };
}

// ---------- comparse (cameo) ----------
type Cameo = { who: "selfie" | "bino" | "gen" | "genEnd"; side: number; t: number; dur: number; say: string; flashed: boolean };
let cameo: Cameo | null = null;
let cameoCool = 0;
function showCameo(who: Cameo["who"], say: string, side: number, dur = 2.2) {
  cameo = { who, side, t: 0, dur, say, flashed: false };
  cameoCool = 5;
}
// ambiente: traghetto, pedalò inseguito dalla motovedetta, il ministro sul fenicottero, gabbiani
const ferry = { x: 40, dir: 1, stop: 0, say: "", stopped: false };
const chase = { on: false, x: 0, t: 0, next: 9 };
const flamingo = { on: false, x: 0, dir: 1, t: 0, next: 22, say: "" };
const plane = { on: false, x: 0, y: 0, next: 4, text: "", w: 0 };
const gulls = Array.from({ length: 6 }, () => ({ x: Math.random(), y: rand(0.12, 0.38), v: rand(8, 16) * (Math.random() < 0.5 ? 1 : -1), ph: rand(0, 10), glide: 0 }));
const cloudsAt = Array.from({ length: 7 }, (_, i) => ({ x: Math.random() * 600, y: 0.06 + i * 0.045 + Math.random() * 0.03, k: i % 4, v: rand(1.5, 4), par: rand(0.03, 0.1) }));
const sparkles = Array.from({ length: 110 }, () => ({ x: Math.random() * 2000, y: Math.random(), len: 1 + ((Math.random() * 4) | 0), ph: rand(0, 10) }));
const stars = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random() * 0.8, ph: rand(0, 10) }));

// ---------- mondo ----------
let seedN = 1;
function addPylon() {
  const prev = pylons[pylons.length - 1];
  const n = built + pylons.length - cur - 1; // difficoltà del pilone che sto aggiungendo
  const minW = Math.max(20, 64 - n * 1.4);
  const maxW = Math.max(minW + 8, 96 - n * 2);
  const w = rand(minW, maxW);
  const minGap = 30 + Math.min(n * 2, 64);
  const maxGap = Math.max(minGap + 4, Math.min(226 - w, 100 + n * 4.5));
  const idx = nextN++;
  let deco: Deco = "";
  if (idx % LAP === 0) deco = "messina";
  else if (idx % 5 === 0) deco = "ribbon";
  else {
    const r = Math.random();
    deco = r < 0.14 ? "flag_it" : r < 0.24 ? "flag_eu" : r < 0.36 ? "cone" : r < 0.44 ? "cricket" : r < 0.5 ? "girders" : "";
  }
  pylons.push({ x: prev.x + prev.w + rand(minGap, maxGap), w, n: idx, seed: seedN++, kind: Math.random() < 0.22 ? 2 : Math.random() < 0.35 ? 1 : 0, deco, cut: -1, cv: null, cvGen: -1 });
}
// su schermi larghi si vedono già i piloni dopo; la difficoltà conta da quello corrente
function fillAhead() {
  const right = camTo + (iw - fieldX) / S + 60;
  while (pylons[pylons.length - 1].x < right) addPylon();
}
function growSpeed() {
  return 290 + Math.min(built, 50) * 3;
}
function standX(p: Pylon) {
  return p.x + p.w - (walker.kind === "auto" ? 24 : 10);
}
function resetWorld() {
  nextN = 1;
  pylons = [{ x: 0, w: 100, n: 0, seed: 0, kind: 0, deco: "cantiere", cut: -1, cv: null, cvGen: -1 }];
  spans = [];
  cur = 0;
  span = null;
  addPylon();
  camX = camTo = pylons[0].x + pylons[0].w - X0;
  fillAhead();
  walker.kind = "operaio";
  walker.x = standX(pylons[0]);
  walker.y = 0;
  walker.vy = 0;
  walker.gone = false;
  phase = "ready";
  prog = progShown = 0;
  flipOn = false;
  flipT = 0;
  flipUntil = -1;
}
function newGame() {
  resetWorld();
  score = built = combo = maxCombo = lap = 0;
  yearStr = "2032*";
  spent = spentShown = START_SPENT;
  for (const p of parts) p.on = false;
  for (const f of floats) f.on = false;
  newBest = false;
  vipFell = false;
  diedFlipped = false;
  cameo = null;
  festa = 0;
  state = "play";
  ostRun = false;
  ostBanner = -1;
  ostBtn.hidden = true;
  if (A.ostPlaying()) A.ostStop(false);
  callout = { text: "PRIMA PIETRA", sub: "(di nuovo)", life: 0 };
  news("Posata la prima pietra del Ponte (di nuovo). Salveenee la bacia col rosario");
  A.sfxStart();
  A.musicProgress(0);
  A.musicStart();
  A.musicLevel(0.5);
  showNick(false);
  keepAwake(true);
}

// ---------- schermo sempre acceso mentre si gioca ----------
type Sentinel = { release(): Promise<void>; addEventListener(t: "release", f: () => void): void };
let wake: Sentinel | null = null;
async function keepAwake(on: boolean) {
  const nav = navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<Sentinel> } };
  try {
    if (on && !wake && nav.wakeLock && !document.hidden) {
      wake = await nav.wakeLock.request("screen");
      wake.addEventListener("release", () => {
        wake = null;
      });
    } else if (!on && wake) {
      const w = wake;
      wake = null;
      await w.release();
    }
  } catch {
    wake = null;
  }
}
// tornando nella scheda il sistema ha già rilasciato il blocco: si riprende se la partita è in corso
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && state === "play") void keepAwake(true);
});

// ---------- input ----------
function press() {
  A.unlock();
  if (state === "menu") {
    A.sfxTap();
    if (nickInput.value.trim() !== (player().nick || "")) setNick(nickInput.value);
    newGame();
    return;
  }
  if (state === "dead") {
    if (deadT < DEAD_IN + 0.6) return;
    if (nickInput.value.trim() !== (player().nick || "")) setNick(nickInput.value);
    newGame();
    return;
  }
  if (phase !== "ready" || pressed) return;
  pressed = true;
  phase = "grow";
  const p = pylons[cur];
  span = { x: p.x + p.w, len: 0, a: 0, drop: false };
  growT0 = performance.now();
  ratchetAt = 0;
  A.growStart();
}
function release() {
  if (!pressed) return;
  pressed = false;
  if (phase === "grow" && span) {
    // lunghezza esatta dal tempo di pressione, non dal frame
    span.len = Math.min(700, ((performance.now() - growT0) / 1000) * growSpeed());
    phase = "fall";
    fallT = 0;
    A.growStop();
  }
}

const nickForm = document.getElementById("nick") as HTMLFormElement;
const nickInput = nickForm.querySelector("input")!;
nickInput.value = player().nick || "";
nickForm.addEventListener("submit", (e) => {
  e.preventDefault();
  setNick(nickInput.value);
  nickInput.blur();
  refreshBoard();
});
nickForm.addEventListener("pointerdown", (e) => e.stopPropagation());
const typing = () => document.activeElement === nickInput;
function measureNick() {
  const was = nickForm.hidden;
  nickForm.hidden = false;
  nickTop = Math.floor(G.fromCss(nickForm.getBoundingClientRect().top));
  nickForm.hidden = was;
}
function showNick(on: boolean) {
  if (!on && typing()) nickInput.blur();
  nickForm.hidden = !on;
  shareBtn.hidden = !(on && state === "dead");
  if (!shareBtn.hidden) prepareShare();
}

// ---------- condividi: la schermata di fine partita (col tweet del ministro) ----------
const shareBtn = document.getElementById("share") as HTMLButtonElement;
let shareFile: File | null = null;
const SHARE_URL = location.hostname === "videogiochi.davideghiotto.it" ? location.origin + location.pathname : "https://videogiochi.davideghiotto.it/ponte-stretto/";
// l'immagine (storia 1080×1920 per Instagram/TikTok) si prepara appena compare il tasto: su iPhone
// navigator.share vuole il file già pronto dentro il tocco. Si compone in pixel di gioco (216×384) e si ingrandisce ×5.
const SW = 216, SH = 384, SK = 5;
function prepareShare() {
  shareFile = null;
  const c = document.createElement("canvas");
  c.width = SW;
  c.height = SH;
  const x = c.getContext("2d")!;
  x.imageSmoothingEnabled = false;
  // sfondo: il cielo e il cantiere di adesso, ritagliati attorno ai piloni (1:1, niente pixel stirati)
  const scene = document.createElement("canvas");
  scene.width = iw;
  scene.height = ih;
  const sc = scene.getContext("2d")!;
  sc.imageSmoothingEnabled = false;
  drawSky(sc);
  sc.drawImage(layer, 0, 0);
  const sx = Math.round(clamp(fieldX + fieldW / 2 - SW / 2, 0, Math.max(0, iw - SW)));
  const sy = Math.round(clamp(topY - 300, 0, Math.max(0, ih - SH)));
  x.fillStyle = SKY[0][2];
  x.fillRect(0, 0, SW, SH);
  x.drawImage(scene, sx, sy, SW, SH, Math.max(0, (SW - iw) / 2), Math.max(0, SH - ih), SW, SH);
  // velo scuro in alto, dove sta il testo
  for (let i = 0; i < 26; i++) {
    x.fillStyle = `rgba(14,16,34,${(0.78 * (1 - i / 26)).toFixed(3)})`;
    x.fillRect(0, i * 10, SW, 10);
  }
  const old = G.target(x);
  try {
    // titolo
    const tw = 176;
    G.nine("ui_wood", SW / 2 - tw / 2, 8, tw, 54, 6, 6);
    G.text("PONTE SULLO", SW / 2, 21, T15);
    G.text("STRETTO", SW / 2, 43, { f: "m", sc: 2, c: C.yellow, o: "#4a2a14", sh: "#3a1e0c" });
    // punteggio
    const nick = player().nick;
    G.text(nick ? `${nick} ha fatto` : "ho fatto", SW / 2, 76, T10);
    G.text(String(score), SW / 2, 102, { f: "m", sc: 3, c: C.white, o: C.ink, sh: "#000000" });
    G.text(newBest ? "punti · NUOVO RECORD!" : "punti", SW / 2, 126, { c: newBest ? C.yellow : C.white, o: C.ink });
    G.text(`${built} ${built === 1 ? "pilone" : "piloni"} · combo max x${maxCombo}`, SW / 2, 141, T21);
    G.text(`spesi ${mld(spent)}`, SW / 2, 154, T16);
    // il tweet del ministro
    drawTweet(x, 4, 166, SW - 8, G.wrap(tweet, SW - 22, "s"));
    // invito
    const bw = 196, by = SH - 44;
    G.nine("ui_btn_o", SW / 2 - bw / 2, by, bw, 34, 6, 6);
    G.text("SUPERAMI, SE CI RIESCI", SW / 2, by + 10, T22);
    G.text("videogiochi.davideghiotto.it", SW / 2, by + 23, T10);
  } finally {
    G.target(old);
  }
  const big = document.createElement("canvas");
  big.width = SW * SK;
  big.height = SH * SK;
  const bx = big.getContext("2d")!;
  bx.imageSmoothingEnabled = false;
  bx.drawImage(c, 0, 0, SW * SK, SH * SK);
  const n = score;
  big.toBlob((b) => {
    if (b) shareFile = new File([b], `ponte-sullo-stretto-${n}.png`, { type: "image/png" });
  }, "image/png");
}
async function doShare() {
  A.unlock();
  A.sfxTap();
  const text = `Ho costruito ${built} ${built === 1 ? "pilone" : "piloni"} del Ponte sullo Stretto (${score} punti, ${mld(spent)} spesi). Riesci a fare di meglio?`;
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  try {
    if (shareFile && nav.canShare?.({ files: [shareFile] })) {
      await navigator.share({ files: [shareFile], text, url: SHARE_URL } as ShareData);
      return;
    }
    if (navigator.share) {
      await navigator.share({ text, url: SHARE_URL });
      return;
    }
  } catch {
    return; // annullato
  }
  // desktop senza Web Share: scarica l'immagine e copia il testo
  if (shareFile) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(shareFile);
    a.download = shareFile.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  try {
    await navigator.clipboard.writeText(`${text} ${SHARE_URL}`);
  } catch {
    /* pazienza */
  }
}
// il bottone vero è trasparente, sopra quello disegnato
let shareAt = "";
function placeShare(x: number, y: number, w: number, h: number) {
  const k = G.K / G.DPR, key = `${x},${y},${w},${h},${k}`;
  if (key === shareAt) return;
  shareAt = key;
  Object.assign(shareBtn.style, { left: `${x * k}px`, top: `${y * k}px`, width: `${w * k}px`, height: `${h * k}px` });
}
shareBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
shareBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  void doShare();
});
let lb: Board | null = null;
let lbLoaded = false;
async function refreshBoard() {
  lb = await board(5);
  lbLoaded = true;
}
refreshBoard();

function toMenu() {
  release();
  ostRun = false;
  ostBtn.hidden = true;
  if (A.ostPlaying()) A.ostStop();
  keepAwake(false);
  A.growStop();
  state = "menu";
  resetWorld();
  showNick(true);
  refreshBoard();
}
addEventListener("keydown", (e) => {
  if (typing()) return;
  if (e.key === " " || e.key === "Enter" || e.key === "ArrowUp") {
    e.preventDefault();
    if (!e.repeat) press();
  }
  if (e.key === "m" || e.key === "M") toggleMute();
  if (e.key === "Escape" && state !== "menu") toMenu();
});
addEventListener("keyup", (e) => {
  if (e.key === " " || e.key === "Enter" || e.key === "ArrowUp") release();
});
const cv = G.cv;
cv.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (typing()) nickInput.blur();
  try {
    cv.setPointerCapture(e.pointerId);
  } catch {
    /* pazienza */
  }
  press();
});
for (const ev of ["pointerup", "pointercancel", "lostpointercapture"] as const) cv.addEventListener(ev, () => release());
cv.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("blur", release);
document.addEventListener("visibilitychange", () => document.hidden && release());
addEventListener("pointerdown", () => A.unlock(), { capture: true });

const muteBtn = document.getElementById("mute")!;
const forceMute = Q.has("mute");
A.initAudio(forceMute || localStorage.getItem("ponte.mute") === "1");
function toggleMute() {
  const m = !A.isMuted();
  A.setMuted(m);
  if (!forceMute) localStorage.setItem("ponte.mute", m ? "1" : "0");
}
muteBtn.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  e.preventDefault();
  A.unlock();
  toggleMute();
});

// ---------- easter egg: oltre OST_AT punti si sblocca la colonna sonora ----------
// "Salvini che elenca cose" in lo-fi (canale YouTube Lo-Fi Goliardica): un banner in fondo allo schermo, la
// il tema lascia il posto al brano, e accanto al volume compare la nota per toglierlo (scelta ricordata).
const OST_AT = 20;
const OST_SHOW = 5.5; // secondi del banner
let ostRun = false, ostBanner = -1;
const ostBtn = document.getElementById("ost") as HTMLButtonElement;
const ostOff = () => localStorage.getItem("ponte.ost") === "0";
function unlockOst() {
  ostRun = true;
  ostBanner = 0;
  ostBtn.hidden = false;
  if (!ostOff()) void A.ostPlay();
  buzz("gold");
}
ostBtn.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  e.preventDefault();
  A.unlock();
  if (A.ostPlaying()) {
    A.ostStop();
    localStorage.setItem("ponte.ost", "0");
  } else {
    void A.ostPlay();
    localStorage.setItem("ponte.ost", "1");
  }
});
// nota musicale in pixel (♫), come le icone del volume: contorno scuro, crema; barrata in rosso se spenta
const NOTE = ["....########", "....########", "....#......#", "....#......#", "....#......#", "..###....###", ".####...####", ".####...####", "..##.....##."];
function drawNote(cx: number, cy: number, off: boolean) {
  const x0 = Math.round(cx - 6), y0 = Math.round(cy - 5);
  for (const [dx, dy, col] of [[-1, 0, C.ink], [1, 0, C.ink], [0, -1, C.ink], [0, 1, C.ink], [0, 0, off ? "#c8c4b4" : C.cream]] as const) {
    ctx.fillStyle = col;
    for (let y = 0; y < NOTE.length; y++) for (let x = 0; x < 12; x++) if (NOTE[y][x] === "#") ctx.fillRect(x0 + x + dx, y0 + y + dy, 1, 1);
  }
  if (off) {
    for (let i = -1; i <= 12; i++) {
      ctx.fillStyle = C.ink;
      ctx.fillRect(x0 + i, y0 + 10 - Math.round(i * 0.85) - 1, 2, 3);
    }
    for (let i = -1; i <= 12; i++) {
      ctx.fillStyle = C.red;
      ctx.fillRect(x0 + i, y0 + 10 - Math.round(i * 0.85), 2, 1);
    }
  }
}
function hudOst() {
  if (!ostRun) return;
  drawNote(ostBox.x + ostBox.w / 2, ostBox.y + ostBox.h / 2, !A.ostPlaying());
  if (ostBanner < 0 || ostBanner > OST_SHOW) return;
  // banner in fondo, sul mare: entra dal basso, resta, riscende
  const k = Math.min(1, ostBanner / 0.35, (OST_SHOW - ostBanner) / 0.35);
  const bw = Math.min(fieldW - 8, 230), bh = 44;
  const bx = Math.round(iw / 2 - bw / 2);
  const by = Math.round(ih - safeB + 2 - (bh + 8) * k * (2 - k));
  G.nine("ui_card", bx, by, bw, bh, 5, 5);
  const pulse = Math.floor(t * 3) % 2 === 0;
  G.text("EASTER EGG SBLOCCATO!", iw / 2, by + 10, pulse ? T16 : T10);
  G.text("colonna sonora:", iw / 2, by + 22, T3);
  G.text("Salvini che elenca cose (lo-fi)", iw / 2, by + 33, T5);
  const tw = G.measure("EASTER EGG SBLOCCATO!") / 2 + 12;
  drawNote(iw / 2 - tw, by + 10, false);
  drawNote(iw / 2 + tw, by + 10, false);
}

// ---------- update (passo fisso) ----------
const STEP = 1 / 120;
let yearStr = "2032*"; // aggiornato a ogni giro (resetWorld / Messina)
let menuOff = 26; // nel menu la camera arretra per mostrare tutto il cantiere
function update(dt: number) {
  t += dt;
  menuOff = state === "menu" ? 26 : Math.max(0, menuOff - dt * 90);
  shake = Math.max(0, shake - dt * 3);
  flash = Math.max(0, flash - dt * 2.5);
  scorePop = Math.max(0, scorePop - dt * 4);
  cheerT = Math.max(0, cheerT - dt);
  cameoCool = Math.max(0, cameoCool - dt);
  festa = Math.max(0, festa - dt);
  if (ostBanner >= 0) ostBanner += dt;
  walker.swap = Math.max(0, walker.swap - dt * 3);
  spentShown += (spent - spentShown) * Math.min(1, dt * 5);
  progShown += (prog - progShown) * Math.min(1, dt * 1.6);
  // ribalta il mondo (anima tra 0 e 1)
  flipT = clamp(flipT + (flipOn ? dt : -dt) * 2.2, 0, 1);
  if (callout && (callout.life += dt) > 2) callout = null;
  if (ticker) {
    ticker.t += dt;
    if (ticker.t * 34 > ticker.w + iw - 30) ticker = null;
  }
  if (cameo) {
    cameo.t += dt;
    if (cameo.who === "selfie" && !cameo.flashed && cameo.t > 0.7) {
      cameo.flashed = true;
      A.sfxShutter();
      flash = Math.max(flash, 0.35);
    }
    if (cameo.t > cameo.dur) cameo = null;
  }
  if (Math.random() < dt * 0.05) A.sfxGull();
  ambient(dt);

  for (const p of parts) {
    if (!p.on) continue;
    p.life += dt;
    if (p.life >= p.max) {
      p.on = false;
      continue;
    }
    p.vy += p.g * dt;
    if (p.k === 3 || p.k === 2) p.vx *= 1 - dt * 1.2;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  for (const f of floats) if (f.on && (f.life += dt) > 1.3) f.on = false;
  if (festa > 0 && Math.random() < dt * 5) firework();

  if (state === "dead") {
    deadT += dt;
    if (!walker.gone) dropStep(dt);
    if (span?.drop) span.a = Math.min(Math.PI, span.a + dt * 7);
    return;
  }
  if (state !== "play") {
    walker.step += dt * 0.6;
    return;
  }
  spent += dt * 0.021; // il contatore corre sempre

  if (phase === "grow" && span) {
    span.len = Math.min(700, ((performance.now() - growT0) / 1000) * growSpeed());
    A.growPitch(span.len);
    if (span.len - ratchetAt > 14) {
      ratchetAt = span.len;
      A.sfxRatchet();
    }
  } else if (phase === "fall" && span) {
    fallT += dt / 0.34;
    span.a = Math.min(1, fallT * fallT) * (Math.PI / 2);
    if (fallT >= 1) landed();
  } else if (phase === "walk") {
    if (waitT > 0) {
      waitT -= dt;
      return;
    }
    const speed = walker.kind === "auto" ? 470 : walker.kind === "ingegnere" ? 270 : walker.kind === "vip" ? 250 : 300;
    const before = Math.floor(walker.step);
    const nx = Math.min(walker.target, walker.x + speed * dt);
    walker.step += ((nx - walker.x) * S) / 4.2;
    walker.x = nx;
    if (Math.floor(walker.step) !== before && walker.kind !== "auto" && Math.floor(walker.step) % 3 === 0) A.sfxStep(Math.floor(walker.step) % 2 === 0);
    if (walker.x >= walker.target) arrived();
  } else if (phase === "scroll") {
    camT = Math.min(1, camT + dt / 0.42);
    const e = 1 - (1 - camT) ** 3;
    camX = camFrom + (camTo - camFrom) * e;
    if (camT >= 1) phase = "ready";
  } else if (phase === "drop") {
    if (span && span.drop) span.a = Math.min(Math.PI, span.a + dt * 7);
    dropStep(dt);
  }
}

function ambient(dt: number) {
  // traghetto: fa la spola (lui sì, funziona); ogni tanto si ferma per il ministro
  if (ferry.stop > 0) {
    ferry.stop -= dt;
    if (ferry.stop <= 0) ferry.say = "";
  } else {
    ferry.x += ferry.dir * 7 * dt;
    if (ferry.x > iw + 50) ferry.dir = -1;
    if (ferry.x < -50) ferry.dir = 1;
    if (Math.random() < dt * 0.03 && ferry.x > 40 && ferry.x < iw - 40) {
      ferry.stop = 3;
      ferry.say = pick(TX.FERRY);
    }
  }
  // blocco navale: un pedalò col mojito, la motovedetta lo insegue, il ministro col binocolo
  chase.next -= dt;
  if (!chase.on && chase.next <= 0 && state !== "dead") {
    chase.on = true;
    chase.x = -30;
    chase.t = 0;
  }
  if (chase.on) {
    chase.t += dt;
    chase.x += 16 * dt;
    if (chase.t > 2.2 && chase.t - dt <= 2.2 && !cameo && state === "play") showCameo("bino", pick(TX.BLOCCO), -1, 2.6);
    if (chase.x > iw + 90) {
      chase.on = false;
      chase.next = rand(22, 34);
    }
  }
  // Papeete galleggiante
  flamingo.next -= dt;
  if (!flamingo.on && flamingo.next <= 0) {
    flamingo.on = true;
    flamingo.dir = Math.random() < 0.5 ? 1 : -1;
    flamingo.x = flamingo.dir > 0 ? -30 : iw + 30;
    flamingo.t = 0;
    flamingo.say = pick(TX.PAPEETE);
  }
  if (flamingo.on) {
    flamingo.t += dt;
    flamingo.x += flamingo.dir * 9 * dt;
    if (flamingo.x < -40 || flamingo.x > iw + 40) {
      flamingo.on = false;
      flamingo.next = rand(26, 40);
    }
  }
  for (const g of gulls) {
    g.x += (g.v * dt) / Math.max(200, iw);
    if (g.x > 1.15) g.x = -0.15;
    if (g.x < -0.15) g.x = 1.15;
  }
  for (const c of cloudsAt) c.x += c.v * dt;
  // aereo col banner di propaganda
  plane.next -= dt;
  if (!plane.on && plane.next <= 0) {
    plane.on = true;
    plane.text = pick(TX.BANNERS);
    plane.w = G.measure(plane.text) + 10;
    plane.x = iw + 8;
    plane.y = Math.round(rand(ih * 0.2, horizonY - 70));
  }
  if (plane.on) {
    plane.x -= 15 * dt;
    if (plane.x + plane.w + 40 < 0) {
      plane.on = false;
      plane.next = rand(16, 28);
    }
  }
}
let rc: CanvasRenderingContext2D;
function rect(col: string, x: number, y: number, w: number, h: number) {
  rc.fillStyle = col;
  rc.fillRect(x, y, w, h);
}
function drawPlane(c: CanvasRenderingContext2D) {
  rc = c;
  if (!plane.on || state === "dead") return;
  const px = Math.round(plane.x), py = Math.round(plane.y + Math.sin(t * 1.4) * 1.5);
  const R = rect;
  R("#5a1a12", px + 1, py + 1, 15, 6);
  R("#e0402e", px + 2, py + 2, 13, 4);
  R("#ffffff", px + 3, py + 3, 11, 1);
  R("#9fd6f2", px + 6, py + 1, 3, 1);
  R("#3a3340", px, py + 3, 2, 2);
  R("#c8c4b4", px - 1, py + (Math.floor(t * 24) % 2 ? 0 : 3), 1, 4);
  R("#a8341f", px + 5, py + 5, 7, 2);
  R("#a8341f", px + 4, py, 9, 1);
  R("#e0402e", px + 14, py - 1, 2, 4);
  // fune e striscione
  const bx = px + 26;
  for (let x = px + 16; x < bx; x += 2) R("#3a3340", x, py + 4 + ((x >> 2) & 1), 1, 1);
  const w = plane.w;
  for (let i = 0; i < w; i += 4) {
    const o = Math.round(Math.sin(t * 6 - i * 0.25) * 0.7);
    R("#6b1a14", bx + i, py - 1 + o, Math.min(4, w - i), 13);
    R(C.cream, bx + i, py + o, Math.min(4, w - i), 11);
  }
  G.text(plane.text, bx + w / 2, py + 5, T0);
}

function landed() {
  if (!span) return;
  const next = pylons[cur + 1];
  const end = span.x + span.len;
  hit = end >= next.x && end <= next.x + next.w;
  perfect = hit && Math.abs(end - (next.x + next.w / 2)) <= PERF;
  A.sfxThud();
  shake = Math.max(shake, 0.3);
  const ex = Math.min(end, next.x + next.w);
  anim("dust", 4, 12, ex, -2);
  burst(ex, 0, 6, "#d8cbb0", 70, 1);
  if (hit) for (let i = 0; i < 3; i++) anim("spark", 3, 14, ex + rand(-6, 6), rand(-6, 0));
  buzz(perfect ? "perfect" : "place");
  if (perfect) {
    combo++;
    maxCombo = Math.max(maxCombo, combo);
    const bonus = Math.min(combo, 5);
    float(`${pick(TX.PERFECT)} +${bonus}`, next.x + next.w / 2, -78, C.yellow, true, "ui_burst");
    if (combo > 1) float(`COMBO x${combo}`, next.x + next.w / 2, -110, C.white);
    burst(next.x + next.w / 2, 0, 18, C.yellow, 160, 1);
    flash = Math.max(flash, 0.3);
    A.sfxPerfect(combo);
    if (!cameo && cameoCool <= 0 && (combo === 1 || Math.random() < 0.45) && walker.kind !== "vip") showCameo("selfie", pick(TX.SELFIE), -1, 2);
  } else if (hit) {
    combo = 0;
  }
  walker.target = hit ? standX(next) : end;
  if (walker.kind === "auto") A.sfxHonk();
  waitT = 0.08;
  phase = "walk";
  if (span.len < next.x - span.x) span.drop = true; // troppo corta: cadrà
}

function arrived() {
  if (!span) return;
  if (!hit) {
    phase = "drop";
    walker.vy = -60;
    walker.fallT = 0;
    A.sfxFall();
    return;
  }
  spans.push(span);
  span = null;
  cur++;
  built++;
  A.musicProgress(built / LAP); // il tema sale fino a Messina
  const bonus = perfect ? Math.min(combo, 5) : 0;
  score += 1 + bonus;
  scorePop = 1;
  if (score >= OST_AT - 8) A.ostPrefetch();
  if (score >= OST_AT && !ostRun) unlockOst();
  if (perfect) cheerT = 0.7;
  spent += perfect ? 0.05 : rand(0.12, 0.34);
  const p = pylons[cur];
  float("+1", p.x + p.w / 2, perfect ? -136 : -72, C.white);
  if (!perfect) A.sfxOk();
  // taglio del nastro sul pilone appena raggiunto
  if (p.deco === "ribbon" && p.cut < 0) {
    p.cut = t;
    inaug++;
    confetti(sx(p.x + p.w * 0.3), topY - 12, 26, true);
    float(`INAUGURATO! (n. ${inaug})`, p.x + p.w / 2, -100, C.cream);
    A.sfxSnip();
    buzz("gold");
  }
  const b = built % LAP;
  // chi attraversa la prossima campata: operaio, ingegnere, auto di collaudo, o il ministro in persona
  const prevKind = walker.kind;
  const r = Math.random();
  walker.kind = VIP_AT.includes(b) ? "vip" : built % 5 === 4 ? "auto" : r < 0.6 ? "operaio" : "ingegnere";
  if (walker.kind !== prevKind) {
    walker.swap = 1;
    anim("dust", 4, 12, walker.x, -2);
    walker.x = standX(p);
    if (walker.kind === "vip") {
      VIP_LINE = pick(TX.VIP_SAY);
      callout = { text: "PASSEGGERO D'ONORE", sub: "attraversa il ministro Salveenee", life: 0 };
      news("Salveenee attraversa il ponte per primo: «Il ponte l'ho fatto io»");
    }
  }
  if (b === FLIP_AT) {
    flipOn = true;
    flipUntil = built + FLIP_LEN;
    showCameo("gen", pick(TX.FLIP_SAY), 1, 2.6);
    callout = { text: "MONDO AL CONTRARIO", sub: `ordine del Generale, per ${FLIP_LEN} piloni`, life: 0 };
    news("Il Generale: «Il ponte va costruito al contrario, è scritto nel mio libro»");
    A.sfxFlip();
    shake = 0.6;
  } else if (flipOn && built >= flipUntil) {
    flipOn = false;
    showCameo("genEnd", pick(TX.FLIP_END), 1, 2);
    A.sfxFlip();
  }
  if (b === 0) {
    lap++;
    yearStr = `${2032 + lap * 7}*`;
    festa = 5;
    callout = { text: "MESSINA!", sub: "ricorso al TAR: si riparte da capo", life: 0 };
    news("Arrivati a Messina! Salveenee taglia il nastro, il TAR annulla tutto: prima pietra (di nuovo)");
    flash = 1;
    A.sfxFanfare();
    buzz("gold");
    for (let i = 0; i < 4; i++) firework();
    confetti(iw / 2, ih * 0.3, 60, true);
  } else if (built % 3 === 0 && b !== FLIP_AT) {
    news(TX.NEWS[newsIdx++ % TX.NEWS.length]);
  }
  prog = b === 0 ? 1 : b / LAP; // all'arrivo resta Messina di notte; al pilone dopo si "riavvolge" tutto
  // tieni solo gli ultimi piloni e campate
  if (cur > 6) {
    pylons.splice(0, cur - 6);
    spans.splice(0, Math.max(0, spans.length - 6));
    cur = 6;
  }
  addPylon();
  camFrom = camX;
  camTo = p.x + p.w - X0;
  fillAhead();
  camT = 0;
  phase = "scroll";
}

function firework() {
  const x = rand(iw * 0.15, iw * 0.85), y = rand(ih * 0.12, horizonY - 20);
  anim("fw", 4, 9, x, y, true);
  burst(x, y, 10, pick(["#ffd23a", "#e0402e", "#ffffff", "#3fae4a"]), 90, 1, true);
  A.sfxBoom();
}

function dropStep(dt: number) {
  walker.fallT += dt;
  walker.vy += 1500 * dt;
  walker.y += walker.vy * dt;
  const seaWy = (seaY - topY) / S;
  if (walker.y > seaWy) {
    walker.gone = true;
    splash(walker.x);
    if (state === "play") die();
  }
}

function splash(x: number) {
  const y = (seaY - topY) / S;
  anim("splash", 5, 11, x, y + 3 / S);
  burst(x, y, 22, "#e8f6ff", 220, 1);
  burst(x, y, 10, "#7cc7f2", 170, 1);
  float("SPLASH!", x, y - 30 / S, C.white, true, "ui_splash");
  A.sfxSplash();
  shake = 1;
}

function die() {
  state = "dead";
  deadT = 0;
  diedFlipped = flipOn;
  vipFell = walker.kind === "vip";
  goMsg = vipFell ? TX.GAMEOVER_VIP : diedFlipped ? TX.GAMEOVER_FLIP : pick(TX.GAMEOVER);
  tweet = vipFell ? pick(TX.TWEETS_VIP) : diedFlipped ? pick(TX.TWEETS_FLIP) : pick(TX.TWEETS);
  likes = `${(rand(12, 98) | 0)}.${String((rand(0, 999) | 0)).padStart(3, "0")}`;
  layoutDead();
  spent += rand(0.8, 2.2); // il ricorso costa
  // soldi buttati a mare
  const seaWy = (seaY - topY) / S;
  for (let i = 0; i < 12; i++) {
    const p = part(), a = rand(-2.6, -0.5), v = rand(140, 300);
    Object.assign(p, { on: true, k: 2, x: walker.x, y: seaWy - 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 260, life: 0, max: rand(1.4, 2.4), scr: false, s: (Math.random() * 4) | 0 });
  }
  flipOn = false;
  cameo = null;
  A.sfxGameOver();
  A.musicLevel(0.18);
  buzz("die");
  keepAwake(false);
  ostBtn.hidden = true; // a fine partita la nota coprirebbe il titolo
  newBest = score > best;
  if (newBest) {
    setTimeout(() => buzz("record"), 900);
    best = score;
    localStorage.setItem("ponte.best", String(best));
  }
  setTimeout(() => state === "dead" && showNick(true), (DEAD_IN + 0.7) * 1000);
  lbLoaded = false;
  submit(score, built, maxCombo).then(() => refreshBoard());
}
function layoutDead() {
  const maxW = Math.min(iw - 20, 300);
  goSub = G.wrap(goMsg[1], maxW, "s");
  tweetLines = G.wrap(tweet, Math.min(iw - 36, 260), "s");
}

// ---------- disegno: helper ----------
const sx = (wx: number) => fieldX + Math.round(wx * S) - camPx;
const sy = (wy: number) => topY + Math.round(wy * S);
const frame = (pre: string, n: number, fps: number, off = 0) => G.nm(pre, Math.floor(t * fps + off) % n);

function pylonCanvas(p: Pylon, pw: number) {
  if (p.cv && p.cvGen === gen && p.cv.width === pw + 8) return p.cv;
  const ph = ih - topY + 4;
  const c = p.cv && p.cv.width === pw + 8 ? p.cv : document.createElement("canvas");
  c.width = pw + 8;
  c.height = ph;
  const x = c.getContext("2d")!;
  x.clearRect(0, 0, c.width, ph);
  let s = p.seed * 7919 + 13;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const o = 4; // margine per le impalcature
  const R = (col: string, a: number, b: number, w: number, h: number) => {
    x.fillStyle = col;
    x.fillRect(a, b, w, h);
  };
  // fusto
  const sh0 = 7;
  if (p.kind === 2) {
    // pilone in acciaio rosso a traliccio
    R("#3a1810", o, sh0, pw, ph);
    R("#7a2a1c", o + 1, sh0, pw - 2, ph);
    R("#c8442c", o + 1, sh0, 2, ph);
    R("#c8442c", o + pw - 3, sh0, 2, ph);
    R("#f07a4a", o + 1, sh0, 1, ph);
    const step = Math.max(8, pw - 4);
    for (let y = sh0; y < ph; y += step) {
      R("#c8442c", o + 1, y, pw - 2, 2);
      for (let i = 0; i < step; i++) {
        const fx = Math.round((i / step) * (pw - 4));
        R("#d4502e", o + 2 + fx, y + i, 2, 1);
        R("#d4502e", o + pw - 4 - fx, y + i, 2, 1);
      }
    }
  } else {
    R("#3b2f3a", o, sh0, pw, ph);
    R("#efe6d2", o + 1, sh0, Math.max(1, pw - 2), ph);
    R("#ddd2bb", o + 3, sh0, Math.max(0, pw * 0.6 - 3), ph);
    R("#c4b89f", o + Math.round(pw * 0.6), sh0, Math.max(0, Math.round(pw * 0.25)), ph);
    R("#a3978a", o + Math.round(pw * 0.85), sh0, Math.max(0, pw - 1 - Math.round(pw * 0.85)), ph);
    for (let y = sh0 + 12; y < ph; y += 15) {
      R("#a89c86", o + 1, y, pw - 2, 1);
      R("#f5eddc", o + 1, y + 1, pw - 2, 1);
    }
    for (let i = 0; i < 5; i++) R(rnd() < 0.5 ? "#b9ad95" : "#cfc4ad", o + 2 + Math.floor(rnd() * (pw - 6)), sh0 + 4 + Math.floor(rnd() * (ph - 10)), 1 + Math.floor(rnd() * 3), 1 + Math.floor(rnd() * 4));
    // macchia d'umido sotto
    R("#8f9a8a", o + 1, ph - 30, pw - 2, 2);
    if (p.kind === 1) {
      // impalcatura
      const pole = "#5d6a78", poleHi = "#9aa8b6";
      for (const px of [0, 2, pw + 4, pw + 6]) {
        R(pole, px, sh0, 1, ph);
        R(poleHi, px + 1, sh0, 1, ph);
      }
      for (let y = sh0 + 6; y < ph; y += 16) {
        R("#b07a3a", 0, y, pw + 8, 2);
        R("#7a4e22", 0, y + 2, pw + 8, 1);
      }
    }
  }
  // pulvino con strisce di cantiere
  R("#2b2238", o - 2, 0, pw + 4, 7);
  R("#efe6d2", o - 1, 1, pw + 2, 1);
  R("#cfc4ad", o - 1, 2, pw + 2, 1);
  for (let yy = 3; yy < 6; yy++)
    for (let xx = o - 1; xx < o + pw + 1; xx++) {
      x.fillStyle = ((xx + yy) >> 2) & 1 ? "#f2c230" : "#3a3340";
      x.fillRect(xx, yy, 1, 1);
    }
  p.cv = c;
  p.cvGen = gen;
  return c;
}

// ---------- disegno: sfondo ----------
let sun = 0, night = 0; // 0 giorno -> tramonto -> notte, avvicinandosi a Messina
function tod() {
  const p = state === "menu" ? 0 : progShown;
  sun = clamp((p - 0.38) / 0.2, 0, 1);
  night = clamp((p - 0.66) / 0.18, 0, 1);
}
function disc(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string, rim: string) {
  cx = Math.round(cx);
  cy = Math.round(cy);
  for (let y = -r; y <= r; y++) {
    const w = Math.round(Math.sqrt(r * r - y * y));
    c.fillStyle = rim;
    c.fillRect(cx - w, cy + y, w * 2 + 1, 1);
    if (Math.abs(y) < r - 1) {
      c.fillStyle = fill;
      c.fillRect(cx - w + 1, cy + y, w * 2 - 1, 1);
    }
  }
}
function drawSky(c: CanvasRenderingContext2D) {
  tod();
  c.globalAlpha = 1;
  c.drawImage(skies[0], 0, 0);
  if (sun > 0) {
    c.globalAlpha = sun * (1 - night);
    c.drawImage(skies[1], 0, 0);
  }
  if (night > 0) {
    c.globalAlpha = night;
    c.drawImage(skies[2], 0, 0);
  }
  c.globalAlpha = 1;
  c.fillStyle = SKY[night > 0.5 ? 2 : sun > 0.5 ? 1 : 0][5];
  c.fillRect(0, horizonY + 1, iw, ih - horizonY);
  // stelle
  if (night > 0) {
    c.fillStyle = "#fff6d8";
    for (const s of stars) {
      if (Math.sin(t * 2 + s.ph) < -0.6) continue;
      c.globalAlpha = night;
      c.fillRect(Math.round(s.x * iw), Math.round(s.y * horizonY), 1, 1);
    }
    c.globalAlpha = 1;
  }
  // sole che scende, poi la luna
  const sunY = horizonY * (0.5 + sun * 0.42 + night * 0.3);
  if (night < 1) disc(c, iw * 0.78, sunY, 8 + Math.round(sun * 2), sun > 0.5 ? "#ffb25a" : "#fff3b8", sun > 0.5 ? "#f07a3a" : "#ffe08a");
  if (night > 0) {
    disc(c, iw * 0.22, horizonY * (0.5 - night * 0.3), 6, "#f4f0dc", "#c8c4b4");
    c.fillStyle = SKY[2][1];
    c.globalAlpha = night;
    c.fillRect(Math.round(iw * 0.22) + 1, Math.round(horizonY * (0.5 - night * 0.3)) - 6, 4, 4);
    c.globalAlpha = 1;
  }
}

function drawBack(c: CanvasRenderingContext2D) {
  const p = progShown;
  // nuvole
  for (const cl of cloudsAt) {
    const img = clouds[cl.k];
    const span_ = iw + 120;
    const x = ((((cl.x - camPx * cl.par) % span_) + span_) % span_) - 60;
    c.drawImage(img, Math.round(x), Math.round(cl.y * ih));
  }
  drawPlane(c);
  // Sicilia lontana con l'Etna (si avvicina)
  const sic = G.SP.bg_sicily;
  // la cima sta a 0,835 dello sprite e il fianco destro scende per altri ~80 px: sugli schermi stretti si sposta a
  // sinistra quanto basta a farlo stare tutto dentro
  const etnaX = Math.round(Math.min(iw * 0.84, iw - 82) - iw * p * 0.3 - sic[2] * 0.835);
  G.sprTL("bg_sicily", etnaX, horizonY - sic[3] + 1);
  // fumo dell'Etna
  const ex = etnaX + Math.round(sic[2] * 0.835), ey = horizonY - sic[3] + 10;
  for (let i = 0; i < 6; i++) {
    const k = (t * 0.06 + i / 6) % 1;
    c.globalAlpha = 0.7 * (1 - k);
    const r = Math.round(2 + k * 7);
    const px = Math.round(ex + k * 30 - r), py = Math.round(ey - 6 - k * 30 - r / 2);
    c.fillStyle = "#d8d8de";
    c.fillRect(px, py + 1, r * 2, r);
    c.fillStyle = "#f6f6f8";
    c.fillRect(px + 1, py, r * 2 - 2, r);
  }
  c.globalAlpha = 1;
  // Messina che arriva da destra
  if (p > 0.5) {
    const m = G.SP.bg_messina;
    const k = clamp((p - 0.5) / 0.5, 0, 1);
    const mx = Math.round(iw + 8 + (iw * 0.8 - m[2] * 0.93 - iw - 8) * k);
    G.sprTL("bg_messina", mx, horizonY - m[3] + 3);
  }
  // colline calabresi (a tegola) + costa della Calabria (si allontana)
  const cal = G.SP.bg_calabria;
  // sugli schermi stretti la scogliera arretra un po': l'Etna (spostato a sinistra per starci tutto) resta libero
  const narrow = Math.max(0, Math.round((330 - iw) * 0.3));
  const cx = Math.round(iw * 0.02 - cal[2] * 0.36 - p * iw * 1.1) - narrow;
  const hills = G.SP.bg_hills;
  for (let x = cx + Math.round(cal[2] * 0.55) - hills[2]; x > -hills[2]; x -= hills[2]) G.sprTL("bg_hills", x, horizonY - hills[3] + 2);
  G.sprTL("bg_hills", cx + Math.round(cal[2] * 0.55) - hills[2], horizonY - hills[3] + 2);
  G.sprTL("bg_calabria", cx, horizonY - cal[3] + 6);
}

function drawSea(c: CanvasRenderingContext2D) {
  c.drawImage(seaCv, 0, horizonY);
  // luccichii delle onde, in parallasse
  const h = seaY - horizonY + 20;
  for (const s of sparkles) {
    const depth = s.y; // 0 orizzonte -> 1 vicino
    const y = horizonY + 2 + Math.round(depth * depth * h);
    const par = 0.05 + depth * 0.7;
    const W = iw + 40;
    const x = ((((s.x + t * (2 + depth * 6) - camPx * par) % W) + W) % W) - 20;
    const on = Math.sin(t * 1.6 + s.ph);
    if (on < -0.2) continue;
    c.fillStyle = on > 0.6 ? "#e8f8ff" : "#9fd6f2";
    c.fillRect(Math.round(x), y, Math.max(1, Math.round(s.len * (0.5 + depth))), 1);
  }
  // traghetto
  const fy = horizonY + 9;
  G.spr("ferry", ferry.x, fy + Math.round(Math.sin(t * 1.5) * 0.6), ferry.dir < 0);
  // boa
  const by = horizonY + Math.round((seaY - horizonY) * 0.55);
  const bw = iw + 140;
  const bx = ((((260 - camPx * 0.45) % bw) + bw) % bw) - 70;
  G.spr(G.nm("buoy", Math.floor(t * 1.5) % 3), bx, by + (Math.sin(t * 2) > 0 ? 1 : 0));
  // blocco navale
  if (chase.on) {
    const cy = horizonY + Math.round((seaY - horizonY) * 0.32);
    G.spr(G.nm("pedalo", Math.floor(t * 2) % 2), chase.x, cy + (Math.sin(t * 3) > 0 ? 1 : 0));
    G.spr("patrol", chase.x - 52, cy + 1, false);
    if (Math.floor(t * 4) % 2) {
      c.fillStyle = "#3f8fdc";
      c.fillRect(Math.round(chase.x - 52 - 2), cy - G.SP.patrol[3] + 1, 2, 1);
    }
  }
}


function drawGulls(c: CanvasRenderingContext2D) {
  for (const g of gulls) {
    const x = g.x * iw, y = g.y * ih + Math.sin(t * 1.3 + g.ph) * 4;
    const f = Math.floor(t * 7 + g.ph);
    const n = f % 12 < 8 ? G.nm("gull", f % 4) : "gull4";
    G.spr(n, x, y, g.v < 0);
  }
}

// ---------- disegno: mondo ----------
const CUT_LOOP = [0, 0, 1, 2, 2, 2], OP_IDLE = [0, 1, 0, 1, 0, 1, 2], IN_IDLE = [0, 1, 0, 1, 2];
function walkerFrame(): string {
  const k = walker.kind;
  const moving = phase === "walk" && waitT <= 0 && state === "play";
  const falling = phase === "drop" || (state === "dead" && !walker.gone);
  const st = Math.floor(walker.step);
  if (k === "auto") {
    if (falling) return walker.fallT < 0.15 ? "car_fall0" : "car_fall1";
    return moving ? G.nm("car_drive", st % 4) : "car_idle";
  }
  const pre = k === "operaio" ? "op" : k === "ingegnere" ? "in" : "sv";
  if (falling) {
    const n = pre === "op" || pre === "in" ? 3 : 2;
    return G.nm(pre === "op" ? "op_fall" : pre === "in" ? "in_fall" : "sv_fall", Math.min(n - 1, Math.floor(walker.fallT * 7)));
  }
  if (moving) return G.nm(pre === "op" ? "op_walk" : pre === "in" ? "in_walk" : "sv_walk", st % 6);
  if (cheerT > 0) {
    if (pre === "op") return G.nm("op_cheer", Math.floor(t * 6) % 3);
    if (pre === "in") return G.nm("in_cheer", Math.floor(t * 5) % 2);
    return G.nm("sv_selfie", Math.floor(t * 4) % 2);
  }
  if (phase === "grow" && state === "play") {
    if (pre === "op") return G.nm("op_hold", Math.floor(t * 5) % 2);
    if (pre === "in") return "in_idle2";
    return G.nm("sv_mega", Math.floor(t * 4) % 2);
  }
  if (pre === "op") return G.nm("op_idle", OP_IDLE[Math.floor(t * 2) % 7]);
  if (pre === "in") return G.nm("in_idle", IN_IDLE[Math.floor(t * 1.5) % 5]);
  return G.nm("sv_idle", Math.floor(t * 1.5) % 2);
}

function drawPylon(c: CanvasRenderingContext2D, p: Pylon) {
  const x0 = sx(p.x), x1 = sx(p.x + p.w), pw = x1 - x0;
  if (x0 > iw + 70 || x1 < -70) return;
  // dietro: gru e scenografia del cantiere
  if (p.deco === "cantiere") {
    const tx = x0 + 3;
    G.spr("crane_tower", tx + G.sw("crane_tower") / 2, topY);
    const jl = tx - Math.round(G.sw("crane_jib") * 0.14), jy = topY - G.shh("crane_tower") + 4;
    const hx = jl + Math.round(G.sw("crane_jib") * 0.8) + Math.round(Math.sin(t * 1.1) * 2);
    G.sprTL("crane_hook", hx - Math.round(G.sw("crane_hook") / 2), jy - 26);
    G.sprTL("crane_jib", jl, jy - G.shh("crane_jib"));
    if (state !== "menu") G.spr("cabin", x0 + Math.round(pw * 0.42), topY);
  }
  if (p.deco === "messina") {
    G.spr(frame("flag_it", 3, 6), x0 + 2, topY);
    G.spr(frame("flag_eu", 3, 6, 1), x1 - 14, topY);
  }
  if (p.deco === "flag_it" || p.deco === "flag_eu") G.spr(frame(p.deco, 3, 6, p.seed), x0 + 2, topY);
  const cv_ = pylonCanvas(p, pw);
  c.drawImage(cv_, x0 - 4, topY - 1);
  // segno "perfetto"
  const mw = Math.max(3, Math.round(2 * PERF * S)), mx = Math.round((x0 + x1) / 2 - mw / 2);
  c.fillStyle = "#3a1018";
  c.fillRect(mx - 1, topY - 2, mw + 2, 4);
  c.fillStyle = "#e0402e";
  c.fillRect(mx, topY - 1, mw, 2);
  c.fillStyle = "#ff8a6a";
  c.fillRect(mx, topY - 1, mw, 1);
  // cartello sul fusto
  if (p.deco === "cantiere") {
    const bw = Math.min(pw - 4, 70), bx = Math.round((x0 + x1) / 2 - bw / 2), by = topY + 5;
    const room = seaY - by - 3, small = room < 64;
    G.nine("ui_parch", bx, by, bw, small ? 51 : 64, 4, 4);
    G.text("CANTIERE", bx + bw / 2, by + 8, T0);
    G.text("FINE", bx + bw / 2, by + 18, T1);
    G.text("LAVORI", bx + bw / 2, by + 28, T1);
    G.text(yearStr, bx + bw / 2, by + 40, T2);
    if (!small) G.text("*dal 2012", bx + bw / 2, by + 52, T3);
  }
  if (p.deco === "messina") {
    const bw = Math.min(pw + 30, 80), bx = Math.round((x0 + x1) / 2 - bw / 2), by = topY + 12;
    G.nine("ui_ribbon", bx, by, bw, 16, 4, 12);
    G.text("MESSINA", bx + bw / 2, by + 7, T4);
  }
}

function drawPylonFront(c: CanvasRenderingContext2D, p: Pylon) {
  const x0 = sx(p.x), x1 = sx(p.x + p.w), pw = x1 - x0;
  if (x0 > iw + 40 || x1 < -40) return;
  if (p.deco === "cone") G.spr("cone", x0 + 4, topY);
  if (p.deco === "girders") G.spr("girders", x0 + 8, topY);
  if (p.deco === "cricket") {
    const j = Math.floor(t * 1.3 + p.seed) % 3 === 0;
    G.spr(j ? "cricket1" : "cricket0", x0 + 5 + ((Math.floor(t * 1.3 + p.seed) * 3) % Math.max(1, pw - 12)), topY - (j ? 3 : 0));
  }
  if (p.deco === "cantiere") {
    if (state === "menu") {
      // il ministro inaugura la prima pietra, in loop
      G.spr(G.nm("sv_cut", CUT_LOOP[Math.floor(t * 2.5) % 6]), x0 + Math.round(pw * 0.3), topY);
      G.spr(Math.floor(t * 2.5) % 6 >= 3 ? "ribbon_cut" : "ribbon", x0 + Math.round(pw * 0.55), topY + 1);
    } else G.spr("barrier", x0 + Math.round(pw * 0.26), topY);
    G.spr("cone", x0 + 2, topY);
  }
  if (p.deco === "ribbon") {
    // il ministro col forbicione e il nastro da tagliare
    const svx = x0 + Math.round(pw * 0.42);
    const ct = p.cut < 0 ? -1 : t - p.cut;
    let f = "sv_cut0";
    if (ct >= 0) f = ct < 0.15 ? "sv_cut1" : ct < 1.2 ? "sv_cut2" : G.nm("sv_selfie", Math.floor(t * 3) % 2);
    else if (state === "menu") f = G.nm("sv_cut", CUT_LOOP[Math.floor(t * 2) % 6]);
    G.spr(f, svx, topY, false);
    G.spr(ct >= 0 ? "ribbon_cut" : "ribbon", x0 + Math.min(14, Math.round(pw * 0.2)), topY + 1);
  }
}

function drawSpan(c: CanvasRenderingContext2D, s: Span) {
  const bx = sx(s.x), L = Math.round(s.len * S);
  if (L < 1 || bx > iw + 800 || bx < -L - 50) return;
  c.save();
  c.translate(bx, topY);
  c.rotate(s.a - Math.PI / 2);
  c.drawImage(strip, 0, 0, Math.min(L, 1000), strip.height, 0, 0, Math.min(L, 1000), strip.height);
  c.restore();
}

function drawWorld(c: CanvasRenderingContext2D) {
  for (const p of pylons) drawPylon(c, p);
  for (const s of spans) drawSpan(c, s);
  if (span) drawSpan(c, span);
  for (const p of pylons) drawPylonFront(c, p);
  if (!walker.gone) {
    const f = walkerFrame();
    let y = sy(walker.y);
    if (walker.swap > 0) y -= Math.round(Math.sin(walker.swap * Math.PI) * 4);
    if (cheerT > 0 && walker.kind !== "auto") y -= Math.round(Math.abs(Math.sin(cheerT * 9)) * 3);
    G.spr(f, sx(walker.x), y);
    if (phase === "grow" && walker.kind === "vip" && state === "play") bubble(VIP_LINE, sx(walker.x) + 4, y - 44);
  }
}
let VIP_LINE = TX.VIP_SAY[0];

function drawFore(c: CanvasRenderingContext2D) {
  // il ministro al Papeete sul fenicottero, tra i piloni
  if (flamingo.on) {
    const fy = seaY + 6 + (Math.sin(t * 2) > 0 ? 1 : 0);
    G.spr(G.nm("sb_float", Math.floor(t * 1.5) % 2), flamingo.x, fy, flamingo.dir < 0);
    if (flamingo.t > 1.5 && flamingo.t < 5) bubble(flamingo.say, flamingo.x + 2, fy - 42);
  }
  // acqua davanti alla base dei piloni: più si scende più è scura
  c.globalAlpha = 0.72;
  c.fillStyle = "#1f6aa0";
  c.fillRect(0, seaY + 2, iw, ih - seaY);
  c.globalAlpha = 0.6;
  c.fillStyle = "#17507f";
  c.fillRect(0, seaY + 24, iw, ih - seaY);
  c.globalAlpha = 0.7;
  c.fillStyle = "#123f68";
  c.fillRect(0, seaY + 46, iw, ih - seaY);
  c.globalAlpha = 1;
  // schiuma ai piedi dei piloni
  for (const p of pylons) {
    const x0 = sx(p.x), x1 = sx(p.x + p.w);
    if (x0 > iw + 30 || x1 < -30) continue;
    G.spr(G.nm("pfoam", Math.floor(t * 4 + p.seed) % 3), (x0 + x1) / 2, seaY + 5);
  }
  // creste delle onde in primo piano
  const ww = G.sw("wave0");
  const off = (((Math.round(camPx * 1.0 + t * 8) % ww) + ww) % ww);
  const wf = Math.floor(t * 4) % 4;
  for (let x = -off; x < iw + ww; x += ww) G.spr(G.nm("wave", (wf + Math.round(x / ww)) & 3), x + ww / 2, seaY + 9);
  // onde più in basso, più scure
  c.globalAlpha = 0.45;
  const off2 = (((Math.round(camPx * 1.3 - t * 5) % ww) + ww) % ww);
  for (let x = -off2 - ww / 2; x < iw + ww; x += ww) G.spr(G.nm("wave", (wf + 2 + Math.round(x / ww)) & 3), x + ww / 2, seaY + 33);
  c.globalAlpha = 0.3;
  const off3 = (((Math.round(camPx * 1.6 + t * 4) % ww) + ww) % ww);
  for (let x = -off3; x < iw + ww; x += ww) G.spr(G.nm("wave", (wf + 1 + Math.round(x / ww)) & 3), x + ww / 2, seaY + 56);
  c.globalAlpha = 1;
}

function drawParts(c: CanvasRenderingContext2D, scr: boolean) {
  for (const p of parts) {
    if (!p.on || p.scr !== scr) continue;
    const x = scr ? p.x : sx(p.x), y = scr ? p.y : sy(p.y);
    if (p.k === 0 || p.k === 3) {
      const a = 1 - p.life / p.max;
      if (a < 0.3 && Math.floor(p.life * 20) % 2) continue;
      c.fillStyle = p.c;
      c.fillRect(Math.round(x), Math.round(y), p.s, p.k === 3 && Math.floor(p.life * 10) % 2 ? 2 : 1 + (p.s > 1 ? 1 : 0));
    } else if (p.k === 1) {
      const f = Math.min(p.frames - 1, Math.floor(p.life * p.fps));
      G.spr(G.nm(p.name, f), x, y);
    } else if (p.k === 2) {
      // banconota che volteggia
      G.spr("note", x, y, Math.floor(p.life * 8 + p.s) % 2 === 0);
    }
  }
}

function bubble(s: string, x: number, y: number) {
  // nuvoletta con la coda in basso a sinistra in (x, y)
  const w = G.measure(s, "s") + 10, h = 17;
  let bx = Math.round(x - 4), by = Math.round(y - h);
  bx = clamp(bx, 2, iw - w - 2);
  G.nine("ui_bubble", bx, by, w, h + 4, 5, 6);
  G.text(s, bx + w / 2, by + 8, T5);
}

// ---------- HUD ----------
function hudPlay() {
  const top = Math.max(3, safeT + 2);
  // miliardi spesi (cartello di legno)
  const bw = 84, bh = 30, bx = Math.max(3, fieldX + 3);
  G.nine("ui_wood", bx, top, bw, bh, 6, 6);
  G.text("MILIARDI SPESI", bx + bw / 2, top + 9, T6);
  hudStrings();
  G.text(hSpent, bx + bw / 2, top + 20, T7);
  // punteggio
  const scW = G.measure(hScore, "m", 2);
  const scX = Math.max(iw / 2, bx + bw + 8 + scW / 2);
  G.text(hScore, scX, top + 14 - Math.round(Math.sin(scorePop * Math.PI) * 4), { f: "m", sc: 2, c: scorePop > 0.6 ? C.yellow : C.white, o: C.ink, sh: "#00000088" });
  // mute
  G.spr(A.isMuted() ? "ic_mute" : "ic_sound", muteBox.x + muteBox.w / 2, muteBox.y + muteBox.h / 2);
  hudOst();
  // Calabria -> Sicilia
  const pw = Math.min(fieldW - 30, 150), px = Math.round(iw / 2 - pw / 2), py = top + 36;
  G.text("Calabria", px, py - 1, T8);
  G.text("Sicilia", px + pw, py - 1, T9);
  G.nine("ui_bar", px, py + 6, pw, 10, 4, 5);
  const pr = (built % LAP) / LAP;
  const fw = Math.round((pw - 8) * pr);
  if (fw > 2) G.nine("ui_barfill", px + 4, py + 8, fw, 6, 2, 2);
  G.spr("ui_arrow", px + 4 + fw, py + 11);
  G.text(hKm, iw / 2, py + 22, T10);
  // ULTIM'ORA
  if (ticker) {
    const by = py + 31, bh2 = 13;
    ctx.fillStyle = C.cream;
    ctx.fillRect(0, by, iw, bh2);
    ctx.fillStyle = "#6b1a14";
    ctx.fillRect(0, by - 1, iw, 1);
    ctx.fillRect(0, by + bh2, iw, 1);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, by, iw, bh2);
    ctx.clip();
    G.text(ticker.text, iw - 30 - Math.round(ticker.t * 34), by + 6, T11);
    ctx.restore();
    G.nine("ui_ribbon", -6, by - 3, 64, bh2 + 6, 4, 12);
    G.text("ULTIM'ORA", 26, by + 6, T4);
  }
  // aiuto alla prima mossa
  // sopra le scritte "COMBO" che salgono dai piloni (schermi bassi)
  let midY = Math.min(Math.round((top + 80 + topY) / 2) - 10, topY - Math.round(110 * S) - 44);
  if (flipT > 0.5) midY = Math.max(midY, ih - midY + 24); // mondo ribaltato: le scritte del pilone scendono, il titolo va sotto
  if (built === 0 && phase === "ready" && !callout) {
    if (Math.sin(t * 5) > -0.3) {
      G.text(isTouch ? "TIENI PREMUTO" : "TIENI PREMUTO SPAZIO", iw / 2, midY, T12);
      G.text("lascia quando basta", iw / 2, midY + 14, T10);
    }
  }
  if (callout) {
    const k = callout.life;
    const sc = k < 0.12 ? 1 : 2;
    const fits = G.measure(callout.text, "m", 2) <= iw - 8;
    if (k < 1.7 || Math.floor(k * 12) % 2) {
      G.text(callout.text, iw / 2, midY - 4 - (k < 0.2 ? Math.round((0.2 - k) * 40) : 0), { f: "m", sc: fits ? sc : 1, c: C.yellow, o: C.ink, sh: "#00000088" });
      G.text(callout.sub, iw / 2, midY + 16, T10);
    }
  }
}
const mld = (v: number) => `€ ${v.toFixed(2).replace(".", ",")} mld`;
// stringhe dell'HUD rifatte solo quando cambia il numero
let hSpentK = -1, hSpent = "", hScoreK = -1, hScore = "", hKmK = -1, hKm = "";
function hudStrings() {
  const k = Math.round(spentShown * 100);
  if (k !== hSpentK) (hSpentK = k), (hSpent = mld(k / 100));
  if (score !== hScoreK) (hScoreK = score), (hScore = String(score));
  const b = (built % LAP) + lap * 1000;
  if (b !== hKmK) {
    hKmK = b;
    const km = ((LAP - (built % LAP)) * 3.3) / LAP;
    hKm = `Messina tra ${km.toFixed(1).replace(".", ",")} km${lap ? ` · giro ${lap + 1}` : ""}`;
  }
}

function drawFloats() {
  for (const f of floats) {
    if (!f.on) continue;
    const k = f.life / 1.3;
    if (k > 0.75 && Math.floor(f.life * 14) % 2) continue;
    const x = sx(f.x);
    let y = sy(f.y) - Math.round(Math.min(1, k * 3) * 10);
    if (flipT > 0) y = Math.round(ih / 2 + (y - ih / 2) * Math.cos(flipT * Math.PI)); // segue il mondo ribaltato
    const pop = f.life < 0.08 ? 1 : 2;
    if (f.burst) {
      const sc = f.life < 0.08 ? 0.6 : f.life < 0.16 ? 1.25 : 1;
      const s = G.SP[f.burst];
      const tw = G.measure(f.text, "m") + 18;
      const w = Math.max(s[2], tw) * sc, h = s[3] * sc * (tw > s[2] ? 1.15 : 1);
      G.sprWH(f.burst, clamp(x - w / 2, 0, iw - w), y - h / 2, w, h);
      G.text(f.text, clamp(x, w / 2, iw - w / 2), y, { f: "m", c: f.c, o: C.ink, sh: "#00000080" });
    } else if (f.big) {
      G.text(f.text, clamp(x, 40, iw - 40), y, { f: "m", sc: pop, c: f.c, o: C.ink, sh: "#00000080" });
    } else G.text(f.text, clamp(x, 30, iw - 30), y, { f: "m", c: f.c, o: C.ink });
  }
}

function drawCameo() {
  if (!cameo) return;
  const k = cameo.t, d = cameo.dur;
  const rise = k < 0.25 ? k / 0.25 : k > d - 0.25 ? (d - k) / 0.25 : 1;
  const x = cameo.side < 0 ? 24 : iw - 24;
  const y = Math.round(ih - safeB + 44 - rise * 46);
  let f = "";
  if (cameo.who === "selfie") f = k < 0.5 ? "sv_selfie0" : k < 0.9 ? "sv_selfie2" : "sv_selfie1";
  else if (cameo.who === "bino") f = k < 1 ? "sv_bino0" : "sv_bino1";
  else if (cameo.who === "gen") f = G.nm("gen_book", Math.floor(k * 4) % 2);
  else f = G.nm("gen_salute", k < 0.5 ? 0 : 1);
  G.spr(f, x, y, cameo.side > 0);
  if (rise >= 1) {
    const w = G.measure(cameo.say, "s") + 10;
    const bx = cameo.side < 0 ? x + 8 : x - 8 - w;
    bubble(cameo.say, bx + 4, y - 42);
  }
}

function panelBoard(y: number, w: number): number {
  const x = Math.round((iw - w) / 2), rowH = 12;
  if (!lb || !lb.rows.length) {
    G.nine("ui_parch", x, y, w, 22, 4, 4);
    G.text(lbLoaded ? (lb ? "Nessuno ha ancora costruito niente." : "Classifica non raggiungibile") : "Classifica…", iw / 2, y + 11, T1);
    return y + 22;
  }
  const rows: Row[] = lb.rows.slice(0, 5);
  const me = lb.me;
  const extra = me && me.rank && me.rank > 5 ? { rank: me.rank, tag: me.tag, name: me.name, score: me.score, floor: 0, me: true } : null;
  const all = extra ? [...rows, extra] : rows;
  const h = all.length * rowH + 8;
  G.nine("ui_parch", x, y, w, h, 4, 4);
  all.forEach((r, i) => {
    const cy = y + 4 + i * rowH + 6;
    if (r.me) {
      ctx.fillStyle = "#ffd23a66";
      ctx.fillRect(x + 4, cy - 5, w - 8, 11);
    }
    const medal = ["#c98a10", "#7a8592", "#a0582a"][r.rank - 1] || C.wood;
    G.text(`${r.rank}°`, x + 7, cy, { c: medal, al: "l" });
    let name = displayName(r);
    const maxN = w - 60;
    while (name.length > 1 && G.measure(name) > maxN) name = name.slice(0, -2) + "…";
    const nw = G.text(name, x + 26, cy, T11);
    if (r.me) G.text("TU", x + 30 + nw, cy, T13);
    G.text(String(r.score), x + w - 7, cy, T14);
  });
  return y + h;
}

function hudMenu() {
  const top = Math.max(4, safeT + 4);
  const bob = Math.sin(t * 2) > 0 ? 1 : 0;
  const tw = Math.min(iw - 12, 176);
  G.nine("ui_wood", iw / 2 - tw / 2, top, tw, 54, 6, 6);
  G.text("PONTE SULLO", iw / 2, top + 13 + bob, T15);
  const sc = G.measure("STRETTO", "m", 2) < tw - 12 ? 2 : 1;
  G.text("STRETTO", iw / 2, top + 35 + bob, { f: "m", sc, c: C.yellow, o: "#4a2a14", sh: "#3a1e0c" });
  G.text("un pilone alla volta, dal 1969", iw / 2, top + 64, T10);
  G.text(`record: ${best} punti`, iw / 2, top + 76, T16);
  const w = Math.min(fieldW - 16, 210);
  const yb = panelBoard(top + 86, w);
  // pulsante
  const by = Math.min(yb + 8, topY - 110), bw2 = Math.min(iw - 30, 170);
  const pressedLook = Math.floor(t * 2) % 2 === 0;
  G.nine(pressedLook ? "ui_btn_g" : "ui_btn_g2", iw / 2 - bw2 / 2, by + (pressedLook ? 0 : 1), bw2, 26, 6, 6);
  G.text("TOCCA E POSA", iw / 2, by + 8 + (pressedLook ? 0 : 1), T17);
  G.text("LA PRIMA PIETRA", iw / 2, by + 18 + (pressedLook ? 0 : 1), T17);
  G.text(isTouch ? "tieni premuto: la trave cresce" : "tieni premuto SPAZIO: la trave cresce", iw / 2, by + 36, T10);
  G.text(isTouch ? "lascia: cade sul pilone dopo" : "lascia: cade sul pilone dopo · M audio", iw / 2, by + 49, T10);
}

const DEAD_IN = 1.1; // prima si vede lo splash, poi il verdetto
function hudDead() {
  if (deadT < DEAD_IN) return;
  const dT = deadT - DEAD_IN;
  const k = Math.min(1, dT / 0.35);
  ctx.fillStyle = `rgba(14,16,34,${0.74 * k})`;
  ctx.fillRect(0, 0, iw, ih);
  if (dT < 0.15) return;
  const top = Math.max(4, safeT + 6);
  const fits = G.measure(goMsg[0], "m", 2) <= iw - 10;
  const drop = dT < 0.35 ? Math.round((0.35 - dT) * 60) : 0;
  G.text(goMsg[0], iw / 2, top + 12 - drop, { f: "m", sc: fits ? 2 : 1, c: C.yellow, o: C.ink, sh: "#000000" });
  let y = top + 30;
  for (const l of goSub) {
    G.text(l, iw / 2, y, T10);
    y += 13;
  }
  // il tweet del ministro
  if (dT > 0.45) {
    const cw = Math.min(iw - 12, 280);
    y += 3;
    y += drawTweet(ctx, Math.round(iw / 2 - cw / 2), y, cw, tweetLines) + 4;
  }
  G.text(String(score), iw / 2, y + 14, T20);
  y += 32;
  G.text(newBest ? "punti · NUOVO RECORD!" : `punti · record ${best}`, iw / 2, y, { c: newBest ? C.yellow : C.white, o: C.ink });
  y += 13;
  G.text(`Spesi ${mld(spent)} · combo max x${maxCombo}`, iw / 2, y, T21);
  y += 10;
  const bottom = (nickForm.hidden ? ih - safeB : nickTop) - 30 - 26; // spazio per CONDIVIDI sotto RIPROVA
  if (y + 30 < bottom) y = panelBoard(y, Math.min(fieldW - 16, 210)) + 4;
  if (dT > 0.6) {
    const bw2 = 120, by = Math.min(y + 2, bottom + 2);
    const pl = Math.floor(t * 2) % 2 === 0;
    G.nine(pl ? "ui_btn_o" : "ui_btn_o2", iw / 2 - bw2 / 2, by + (pl ? 0 : 1), bw2, 20, 6, 6);
    G.text(isTouch ? "RIPROVA" : "SPAZIO: RIPROVA", iw / 2, by + 9 + (pl ? 0 : 1), T22);
    if (!shareBtn.hidden) {
      const sy = by + 26;
      G.nine("ui_btn_g", iw / 2 - bw2 / 2, sy, bw2, 20, 6, 6);
      G.text("CONDIVIDI", iw / 2, sy + 9, T17);
      placeShare(iw / 2 - bw2 / 2, sy, bw2, 20);
    }
  }
}

/** Il tweet di Salveenee (scheda bianca) in x,y largo cw; restituisce l'altezza. Disegna sul target di G. */
function drawTweet(c: CanvasRenderingContext2D, cx: number, y: number, cw: number, lines: string[]) {
  const ch = 28 + lines.length * 13 + 14;
  G.nine("ui_card", cx, y, cw, ch, 5, 5);
  // avatar: la testa ritagliata dentro un tondino
  c.fillStyle = "#cfe3f2";
  c.fillRect(cx + 6, y + 5, 21, 18);
  G.sprPart("sv_idle0", 3, 0, 21, 18, cx + 6, y + 5);
  c.fillStyle = C.ink;
  c.fillRect(cx + 6, y + 23, 21, 1);
  G.text("Salveenee", cx + 30, y + 10, T11);
  const nw = G.measure("Salveenee");
  G.spr("ic_check", cx + 34 + nw + 4, y + 10);
  G.text("@salveenee_official · ora", cx + 30, y + 21, T18);
  let ty = y + 33;
  for (const l of lines) {
    G.text(l, cx + 7, ty, T11);
    ty += 13;
  }
  G.spr("ic_heart", cx + 11, ty + 2);
  G.text(likes, cx + 18, ty + 2, T13);
  G.text(`${(score * 37 + 412) % 9000} condivisioni`, cx + cw - 7, ty + 2, T19);
  return ch;
}

// ---------- frame ----------
function draw() {
  camPx = Math.round((camX - menuOff) * S);
  const c = lctx;
  G.target(c);
  c.globalCompositeOperation = "source-over";
  c.clearRect(0, 0, iw, ih);
  drawBack(c);
  drawSea(c);
  drawGulls(c);
  drawWorld(c);
  drawParts(c, false);
  drawFore(c);
  // luce del giorno: tramonto e notte tingono tutto il layer
  tod();
  if (sun > 0 || night > 0) {
    c.globalCompositeOperation = "source-atop";
    if (sun > 0) {
      c.globalAlpha = 0.2 * sun * (1 - night);
      c.fillStyle = "#ff6a3a";
      c.fillRect(0, 0, iw, ih);
    }
    if (night > 0) {
      c.globalAlpha = 0.55 * night;
      c.fillStyle = "#0c1440";
      c.fillRect(0, 0, iw, ih);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }
  // luci che non si tingono: fuochi d'artificio, coriandoli, lampeggianti
  drawParts(c, true);
  if (night > 0.3) {
    c.fillStyle = "#ffd46a";
    for (const p of pylons) {
      const x0 = sx(p.x), x1 = sx(p.x + p.w);
      if (x1 < 0 || x0 > iw) continue;
      if (Math.floor(t * 2 + p.seed) % 2) c.fillRect(x0 - 1, topY - 3, 2, 2);
      c.fillRect(x1 - 1, topY - 3, 2, 2);
    }
  }
  G.target(ctx);
  // composizione: cielo + layer, eventualmente ribaltati (mondo al contrario)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const fy = Math.cos(flipT * Math.PI);
  const sh = shake > 0 ? Math.round((Math.random() - 0.5) * shake * 6) : 0;
  const sv = shake > 0 ? Math.round((Math.random() - 0.5) * shake * 6) : 0;
  if (fy < 0.999) {
    const k = Math.abs(fy) < 0.02 ? 0.02 : fy;
    ctx.fillStyle = "#0c1434";
    ctx.fillRect(0, 0, iw, ih);
    ctx.setTransform(1, 0, 0, k, 0, (ih / 2) * (1 - k));
  }
  drawSky(ctx);
  ctx.drawImage(layer, sh, sv);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (state !== "dead" || deadT < DEAD_IN) drawFloats();
  drawCameo();
  if (flash > 0) {
    ctx.globalAlpha = Math.min(1, flash * 0.6);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, iw, ih);
    ctx.globalAlpha = 1;
  }
  if (state === "play" || (state === "dead" && deadT < DEAD_IN)) hudPlay();
  if (state === "menu") hudMenu();
  else if (state === "dead") hudDead();
  G.present();
}

let last = performance.now(), acc = 0;
function loop(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 12) {
    update(STEP);
    acc -= STEP;
    n++;
  }
  if (n === 12) acc = 0;
  A.musicTick();
  draw();
  requestAnimationFrame(loop);
}

// stato in sola lettura per i test automatici
(window as unknown as { __ponte: () => unknown }).__ponte = () => {
  const p = pylons[cur], n = pylons[cur + 1];
  return { state, phase, score, built, combo, need: n ? n.x + n.w / 2 - (p.x + p.w) : 0, speed: growSpeed(), spent, kind: walker.kind, upside: flipOn, lap, prog };
};
if (Q.has("test")) {
  // solo per gli screenshot: salta al pilone n (prima dell'arrivo a Messina, del mondo al contrario...)
  (window as unknown as { __ponteSkip: (n: number) => void }).__ponteSkip = (n: number) => {
    built = n;
    score = n;
    prog = progShown = (n % LAP) / LAP;
    nextN = pylons[pylons.length - 1].n + 1;
    const off = n - pylons[cur].n;
    for (const p of pylons) {
      p.n += off;
      if (p.deco === "messina" || p.deco === "ribbon" || p.deco === "cantiere") p.deco = "";
      if (p.n % LAP === 0 && p.n > 0) p.deco = "messina";
      else if (p.n % 5 === 0 && p.n > 0) p.deco = "ribbon";
    }
    nextN = pylons[pylons.length - 1].n + 1;
  };
  // solo per la copertina: niente ULTIM'ORA, icona audio e comparse
  (window as unknown as { __ponteOst: () => void }).__ponteOst = () => unlockOst();
  (window as unknown as { __ponteShare: () => string | null }).__ponteShare = () => (shareFile ? URL.createObjectURL(shareFile) : null);
  (window as unknown as { __ponteClean: () => void }).__ponteClean = () => {
    ticker = null;
    cameo = null;
    cameoCool = 999;
    muteBox = { x: -99, y: -99, w: 0, h: 0 };
  };
}

addEventListener("resize", () => {
  if (!pylons.length) return; // non ancora caricato
  resize();
  if (phase === "ready" || state !== "play") fillAhead();
});
G.load().then(() => {
  resize();
  resetWorld();
  showNick(true);
  requestAnimationFrame(loop);
});
