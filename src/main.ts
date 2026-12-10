// Ponte sullo Stretto — si costruisce un pilone alla volta.
// Tieni premuto (tocco ovunque, spazio, clic): la campata cresce in verticale. Lascia: cade verso il pilone dopo.
// Giusta: si attraversa. Corta o lunga: in mare. Al centro del pilone: "perfetto" e combo.

import * as A from "./audio";
import { board, displayName, player, setNick, submit, type Board, type Row } from "./scores";

import { liveScore } from "./scores";
liveScore(() => score); // punteggio della partita in corso, per i ping del biglietto

const cv = document.getElementById("c") as HTMLCanvasElement;
const ctx = cv.getContext("2d")!;
const safeEl = document.getElementById("safe")!;
const Q = new URLSearchParams(location.search);
const isTouch = matchMedia("(pointer: coarse)").matches || Q.has("touch");
const FONT = `"Bricolage Grotesque", system-ui, sans-serif`;
const TAU = Math.PI * 2;

// ---------- layout ----------
let W = 0, H = 0, DPR = 1, safeT = 0, safeB = 0;
let fieldW = 0, fieldX = 0, S = 1, topY = 0, seaY = 0, horizonY = 0, U = 1;
let skyGrad: CanvasGradient, seaGrad: CanvasGradient, foreGrad: CanvasGradient;
function resize() {
  DPR = Math.min(2, devicePixelRatio || 1);
  W = cv.clientWidth;
  H = cv.clientHeight;
  cv.width = Math.round(W * DPR);
  cv.height = Math.round(H * DPR);
  const cs = getComputedStyle(safeEl);
  safeT = parseFloat(cs.paddingTop) || 0;
  safeB = parseFloat(cs.paddingBottom) || 0;
  fieldW = Math.min(W, H * 0.56);
  fieldX = (W - fieldW) / 2;
  S = fieldW / 320; // 320 unità di mondo nella larghezza del campo
  U = Math.max(0.8, Math.min(W / 390, H / 844, 1.35)); // scala del testo
  horizonY = H * 0.5;
  topY = H * 0.64;
  seaY = H * 0.8;
  skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, "#5bb8f5");
  skyGrad.addColorStop(0.7, "#a9dcfb");
  skyGrad.addColorStop(1, "#ffe6c0");
  seaGrad = ctx.createLinearGradient(0, horizonY, 0, H);
  seaGrad.addColorStop(0, "#3d9ad6");
  seaGrad.addColorStop(1, "#0d4f87");
  foreGrad = ctx.createLinearGradient(0, seaY, 0, H);
  foreGrad.addColorStop(0, "#1f78b8ee");
  foreGrad.addColorStop(1, "#0a3c6bff");
}
addEventListener("resize", resize);
resize();

// ---------- testi a tema ----------
const GAMEOVER: [string, string][] = [
  ["LAVORI SOSPESI", "Il cantiere riapre «a breve»."],
  ["RICORSO AL TAR", "Se ne riparla dopo la sentenza."],
  ["VARIANTE BOCCIATA", "Si torna al progetto del 1971."],
  ["FONDI DIROTTATI", "Il resto del ponte è in un altro capitolo di spesa."],
  ["COLLAUDO FALLITO", "Il ponte ha scelto il mare."],
  ["CHIUSO PER FERIE", "Riapre a settembre. Di quale anno, non si sa."],
  ["MANCA UN TIMBRO", "Ripassare lunedì con la marca da bollo."],
  ["SERVE UN ALTRO STUDIO", "Prima, però, uno studio sullo studio."],
  ["PONTE IN MARE", "Come da tradizione."],
  ["CANTIERE SOTTO INCHIESTA", "Nel frattempo, il traghetto."],
];
const NEWS = [
  "Approvato il progetto definitivo (per la 7ª volta)",
  "Stanziati altri 2 miliardi",
  "Nominato un commissario straordinario",
  "Variante in corso d'opera",
  "Taglio del nastro (provvisorio)",
  "Plastico del ponte presentato in TV",
  "Il cantiere apre lunedì, giurano",
  "Nuovo studio sui venti dello Stretto",
  "Convocato un tavolo tecnico sul tavolo tecnico",
  "Aggiornati i costi (al rialzo)",
  "Delibera approvata, manca solo una firma",
  "I gabbiani chiedono un parere ambientale",
];
const PERFECT = ["PERFETTO!", "NEI TEMPI!", "A REGOLA D'ARTE!", "SOTTO BUDGET?!"];
const START_SPENT = 13.5; // miliardi
const LAP = 30; // piloni per arrivare in Sicilia (~3,3 km)
const PERF = 6; // mezza larghezza della zona "perfetto"
const X0 = 80; // dove sta il bordo destro del pilone corrente nel campo (unità)
const STICK = 7; // spessore della campata

// ---------- stato ----------
type Pylon = { x: number; w: number };
type Span = { x: number; len: number; a: number; drop: boolean };
type Kind = "operaio" | "ingegnere" | "auto";
type Phase = "ready" | "grow" | "fall" | "walk" | "scroll" | "drop";
let state: "menu" | "play" | "dead" = "menu";
let phase: Phase = "ready";
let pylons: Pylon[] = [];
let spans: Span[] = [];
let cur = 0;
let span: Span | null = null;
let camX = 0, camFrom = 0, camTo = 0, camT = 0;
let fallT = 0, waitT = 0;
let score = 0, built = 0, combo = 0, maxCombo = 0, lap = 0;
let spent = START_SPENT, spentShown = START_SPENT;
let hit = false, perfect = false;
let deadT = 0, goMsg = GAMEOVER[0];
let t = 0; // tempo globale
let shake = 0, flash = 0, scorePop = 0;
let best = Number(localStorage.getItem("ponte.best") || "0") || 0;
let newBest = false;
let pressed = false;
let ratchetAt = 0;
let newsIdx = Math.floor(Math.random() * NEWS.length);
const walker = { x: 0, y: 0, vy: 0, rot: 0, kind: "operaio" as Kind, step: 0, target: 0, gone: false, swap: 0 };

// ---------- particelle e scritte ----------
type P = { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; kind: "dot" | "euro" | "drop"; rot: number; vr: number };
let parts: P[] = [];
type Float = { text: string; x: number; y: number; life: number; color: string; size: number };
let floats: Float[] = [];
type Ripple = { x: number; life: number };
let ripples: Ripple[] = [];
let callout: { text: string; sub: string; life: number } | null = null;
let ticker: { text: string; t: number; w: number } | null = null;

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const sx = (wx: number) => fieldX + (wx - camX) * S;
const sy = (wy: number) => topY + wy * S; // wy: unità sotto l'impalcato (positivo = giù)
const seaWy = () => (seaY - topY) / S;
const mld = (v: number) => `€ ${v.toFixed(2).replace(".", ",")} mld`;

function burst(x: number, y: number, n: number, color: string, speed: number, kind: P["kind"] = "dot", size = 3) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), v = rand(0.3, 1) * speed;
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: 0, max: rand(0.5, 1.1), size: rand(size * 0.6, size * 1.4), color, kind, rot: rand(0, TAU), vr: rand(-8, 8) });
  }
}
function float(text: string, x: number, y: number, color = "#fff", size = 22) {
  floats.push({ text, x, y, life: 0, color, size });
}
function news(text: string) {
  ctx.font = `600 ${14 * U}px ${FONT}`;
  ticker = { text, t: 0, w: ctx.measureText(text).width };
}

// ---------- mondo ----------
function addPylon() {
  const prev = pylons[pylons.length - 1];
  const n = built + pylons.length - cur - 1; // difficoltà del pilone che sto aggiungendo
  const minW = Math.max(20, 64 - n * 1.4);
  const maxW = Math.max(minW + 8, 96 - n * 2);
  const w = rand(minW, maxW);
  const minGap = 30 + Math.min(n * 2, 64);
  const maxGap = Math.max(minGap + 4, Math.min(226 - w, 100 + n * 4.5));
  pylons.push({ x: prev.x + prev.w + rand(minGap, maxGap), w });
}
// su schermi larghi si vedono già i piloni dopo; la difficoltà conta da quello corrente
function fillAhead() {
  const right = camTo + (W - fieldX) / S + 40;
  while (pylons[pylons.length - 1].x < right) addPylon();
}
function growSpeed() {
  return 290 + Math.min(built, 50) * 3;
}
function standX(p: Pylon) {
  return p.x + p.w - (walker.kind === "auto" ? 18 : 10);
}
function resetWorld() {
  pylons = [{ x: 0, w: 100 }];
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
  walker.rot = 0;
  walker.gone = false;
  phase = "ready";
}
function newGame() {
  resetWorld();
  score = built = combo = maxCombo = lap = 0;
  spent = spentShown = START_SPENT;
  parts = [];
  floats = [];
  ripples = [];
  newBest = false;
  state = "play";
  callout = { text: "PRIMA PIETRA", sub: "(di nuovo)", life: 0 };
  news("Posata la prima pietra del Ponte (di nuovo)");
  A.sfxStart();
  A.musicStart();
  A.musicLevel(0.5);
  showNick(false);
}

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
    if (deadT < 0.6) return;
    if (nickInput.value.trim() !== (player().nick || "")) setNick(nickInput.value);
    newGame();
    return;
  }
  if (phase !== "ready" || pressed) return;
  pressed = true;
  phase = "grow";
  const p = pylons[cur];
  span = { x: p.x + p.w, len: 0, a: 0, drop: false };
  ratchetAt = 0;
  A.growStart();
}
function release() {
  if (!pressed) return;
  pressed = false;
  if (phase === "grow") {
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
function showNick(on: boolean) {
  if (!on && typing()) nickInput.blur();
  nickForm.hidden = !on;
}
let lb: Board | null = null;
let lbLoaded = false;
async function refreshBoard() {
  lb = await board(5);
  lbLoaded = true;
}
refreshBoard();

addEventListener("keydown", (e) => {
  if (typing()) return;
  if (e.key === " " || e.key === "Enter" || e.key === "ArrowUp") {
    e.preventDefault();
    if (!e.repeat) press();
  }
  if (e.key === "m" || e.key === "M") toggleMute();
  if (e.key === "Escape" && state !== "menu") {
    release();
    A.growStop();
    state = "menu";
    resetWorld();
    showNick(true);
    refreshBoard();
  }
});
addEventListener("keyup", (e) => {
  if (e.key === " " || e.key === "Enter" || e.key === "ArrowUp") release();
});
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
muteBtn.textContent = A.isMuted() ? "×" : "♪";
function toggleMute() {
  const m = !A.isMuted();
  A.setMuted(m);
  if (!forceMute) localStorage.setItem("ponte.mute", m ? "1" : "0");
  muteBtn.textContent = m ? "×" : "♪";
}
muteBtn.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
  e.preventDefault();
  A.unlock();
  toggleMute();
});

// ---------- update ----------
function update(dt: number) {
  t += dt;
  shake = Math.max(0, shake - dt * 3);
  flash = Math.max(0, flash - dt * 3);
  scorePop = Math.max(0, scorePop - dt * 4);
  walker.swap = Math.max(0, walker.swap - dt * 3);
  spentShown += (spent - spentShown) * Math.min(1, dt * 5);
  if (callout && (callout.life += dt) > 1.8) callout = null;
  if (ticker) {
    ticker.t += dt;
    const bandW = Math.min(W - 24, 560);
    if (ticker.t * 110 * U > ticker.w + bandW) ticker = null;
  }
  if (Math.random() < dt * 0.06) A.sfxGull();

  for (const p of parts) {
    p.life += dt;
    p.vy += (p.kind === "euro" ? 260 : 600) * dt;
    if (p.kind === "euro") p.vx *= 1 - dt * 1.5;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
  }
  parts = parts.filter((p) => p.life < p.max);
  for (const f of floats) f.life += dt;
  floats = floats.filter((f) => f.life < 1.1);
  for (const r of ripples) r.life += dt;
  ripples = ripples.filter((r) => r.life < 1.4);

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
    span.len = Math.min(700, span.len + growSpeed() * dt);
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
    const speed = walker.kind === "auto" ? 470 : walker.kind === "ingegnere" ? 270 : 300;
    const before = Math.floor(walker.step);
    walker.x = Math.min(walker.target, walker.x + speed * dt);
    walker.step += dt * speed * 0.055;
    if (Math.floor(walker.step) !== before && walker.kind !== "auto") A.sfxStep(Math.floor(walker.step) % 2 === 0);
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

function landed() {
  if (!span) return;
  const next = pylons[cur + 1];
  const end = span.x + span.len;
  hit = end >= next.x && end <= next.x + next.w;
  perfect = hit && Math.abs(end - (next.x + next.w / 2)) <= PERF;
  A.sfxThud();
  shake = Math.max(shake, 0.25);
  burst(Math.min(end, next.x + next.w), 0, 10, "#cfc6b0", 120, "dot", 2.5);
  if (perfect) {
    combo++;
    maxCombo = Math.max(maxCombo, combo);
    const bonus = Math.min(combo, 5);
    float(`${pick(PERFECT)} +${bonus}`, next.x + next.w / 2, -34, "#ffd400", 22);
    if (combo > 1) float(`COMBO x${combo}`, next.x + next.w / 2, -58, "#fff", 16);
    burst(next.x + next.w / 2, 0, 26, "#ffd400", 240, "dot", 3);
    flash = 0.5;
    A.sfxPerfect(combo);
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
    A.sfxFall();
    return;
  }
  spans.push(span);
  span = null;
  cur++;
  built++;
  const bonus = perfect ? Math.min(combo, 5) : 0;
  score += 1 + bonus;
  scorePop = 1;
  spent += perfect ? 0.05 : rand(0.12, 0.34);
  const p = pylons[cur];
  float("+1", p.x + p.w / 2, perfect ? -82 : -40, "#fff", 26);
  if (!perfect) A.sfxOk();
  // ogni tanto cambia turno: operaio, ingegnere, auto di collaudo
  const prevKind = walker.kind;
  const r = Math.random();
  walker.kind = built % 5 === 4 ? "auto" : r < 0.6 ? "operaio" : "ingegnere";
  if (walker.kind !== prevKind) {
    walker.swap = 1;
    burst(walker.x, -14, 12, "#ffffff", 110, "dot", 3);
    walker.x = standX(p);
  }
  if (built % LAP === 0) {
    lap++;
    callout = { text: "SICILIA RAGGIUNTA!", sub: "...ricorso: si riparte da capo", life: 0 };
    news("Arrivati a Messina! Annullato tutto: prima pietra (di nuovo)");
    flash = 1;
  } else if (built % 5 === 0) {
    news(NEWS[newsIdx++ % NEWS.length]);
  }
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

function dropStep(dt: number) {
  walker.vy += 1500 * dt;
  walker.y += walker.vy * dt;
  walker.rot += dt * 5;
  if (walker.y > seaWy()) {
    walker.gone = true;
    splash(walker.x);
    if (state === "play") die();
  }
}

function splash(x: number) {
  const y = seaWy();
  burst(x, y, 34, "#e8f6ff", 330, "drop", 3.5);
  burst(x, y, 14, "#7cc7f2", 260, "drop", 3);
  ripples.push({ x, life: 0 }, { x, life: -0.18 });
  A.sfxSplash();
  shake = 1;
}

function die() {
  state = "dead";
  deadT = 0;
  goMsg = pick(GAMEOVER);
  spent += rand(0.8, 2.2); // il ricorso costa
  // soldi buttati a mare
  for (let i = 0; i < 14; i++) burst(walker.x, seaWy() - 4, 1, "#5fb36a", 320, "euro", 6);
  A.sfxGameOver();
  A.musicLevel(0.18);
  newBest = score > best;
  if (newBest) {
    best = score;
    localStorage.setItem("ponte.best", String(best));
  }
  setTimeout(() => state === "dead" && showNick(true), 700);
  lbLoaded = false;
  submit(score, built, maxCombo).then(() => refreshBoard());
}

// ---------- disegno: sfondo ----------
type Cloud = { x: number; y: number; s: number; v: number };
const clouds: Cloud[] = Array.from({ length: 5 }, (_, i) => ({ x: Math.random(), y: 0.08 + i * 0.07 + Math.random() * 0.04, s: rand(0.7, 1.3), v: rand(0.004, 0.012) }));
type Gull = { x: number; y: number; v: number; ph: number; s: number };
const gulls: Gull[] = Array.from({ length: 5 }, () => ({ x: Math.random(), y: rand(0.2, 0.44), v: rand(0.02, 0.05) * (Math.random() < 0.5 ? 1 : -1), ph: rand(0, TAU), s: rand(0.7, 1.2) }));

function drawSky() {
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, horizonY + 1);
  // sole
  const sunX = W * 0.78, sunY = horizonY * 0.38, sr = 34 * U;
  const g = ctx.createRadialGradient(sunX, sunY, sr * 0.4, sunX, sunY, sr * 3);
  g.addColorStop(0, "#fff6d0cc");
  g.addColorStop(1, "#fff6d000");
  ctx.fillStyle = g;
  ctx.fillRect(sunX - sr * 3, sunY - sr * 3, sr * 6, sr * 6);
  ctx.fillStyle = "#fff3b8";
  ctx.beginPath();
  ctx.arc(sunX, sunY, sr, 0, TAU);
  ctx.fill();
  // nuvole
  for (const c of clouds) {
    c.x += c.v * (1 / 60) * 0.5;
    if (c.x > 1.2) c.x = -0.2;
    const span = W * 1.4, y = c.y * H, s = c.s * 26 * U;
    const xx = ((((c.x * W - camX * S * 0.05) % span) + span) % span) - W * 0.2;
    ctx.fillStyle = "#ffffffd8";
    ctx.beginPath();
    ctx.ellipse(xx, y, s * 1.6, s * 0.55, 0, 0, TAU);
    ctx.ellipse(xx - s * 0.6, y - s * 0.25, s * 0.7, s * 0.55, 0, 0, TAU);
    ctx.ellipse(xx + s * 0.4, y - s * 0.4, s * 0.8, s * 0.65, 0, 0, TAU);
    ctx.fill();
  }
}

function drawCoasts() {
  const prog = state === "menu" ? 0 : (built % LAP) / LAP;
  const hy = horizonY;
  // Calabria (a sinistra, si allontana)
  const cx = -W * 0.1 - prog * W * 0.35;
  ctx.fillStyle = "#6b9a55";
  ctx.beginPath();
  ctx.moveTo(cx - W * 0.2, hy + 2);
  ctx.bezierCurveTo(cx + W * 0.05, hy - 70 * U, cx + W * 0.22, hy - 40 * U, cx + W * 0.32, hy - 24 * U);
  ctx.bezierCurveTo(cx + W * 0.38, hy - 14 * U, cx + W * 0.42, hy - 4 * U, cx + W * 0.46, hy + 2);
  ctx.fill();
  ctx.fillStyle = "#567f45";
  ctx.beginPath();
  ctx.moveTo(cx - W * 0.2, hy + 2);
  ctx.bezierCurveTo(cx, hy - 40 * U, cx + W * 0.15, hy - 20 * U, cx + W * 0.28, hy + 2);
  ctx.fill();
  // paesino bianco sulla costa
  ctx.fillStyle = "#f4efe4";
  for (let i = 0; i < 6; i++) ctx.fillRect(cx + W * (0.3 + i * 0.022), hy - (8 + (i % 3) * 3) * U, 6 * U, (8 + (i % 3) * 3) * U);
  label("CALABRIA", cx + W * 0.16, hy - 12 * U);
  // Sicilia con l'Etna (a destra, si avvicina)
  const sx0 = W * (0.62 - prog * 0.3);
  const k = 1 + prog * 0.6;
  ctx.fillStyle = "#7a9b58";
  ctx.beginPath();
  ctx.moveTo(sx0, hy + 2);
  ctx.bezierCurveTo(sx0 + 30 * U * k, hy - 18 * U * k, sx0 + 70 * U * k, hy - 26 * U * k, sx0 + 110 * U * k, hy - 30 * U * k);
  ctx.lineTo(W + 20, hy - 30 * U * k);
  ctx.lineTo(W + 20, hy + 2);
  ctx.fill();
  // Etna
  const ex = sx0 + 190 * U * k, eh = 92 * U * k;
  ctx.fillStyle = "#8a7768";
  ctx.beginPath();
  ctx.moveTo(ex - 120 * U * k, hy - 22 * U * k);
  ctx.lineTo(ex - 16 * U * k, hy - eh);
  ctx.lineTo(ex + 16 * U * k, hy - eh);
  ctx.lineTo(ex + 130 * U * k, hy - 22 * U * k);
  ctx.fill();
  ctx.fillStyle = "#f7f4ef";
  ctx.beginPath();
  ctx.moveTo(ex - 40 * U * k, hy - eh * 0.68);
  ctx.lineTo(ex - 16 * U * k, hy - eh);
  ctx.lineTo(ex + 16 * U * k, hy - eh);
  ctx.lineTo(ex + 44 * U * k, hy - eh * 0.66);
  ctx.lineTo(ex + 18 * U * k, hy - eh * 0.74);
  ctx.lineTo(ex, hy - eh * 0.66);
  ctx.lineTo(ex - 20 * U * k, hy - eh * 0.75);
  ctx.fill();
  // fumo
  for (let i = 0; i < 4; i++) {
    const p = (t * 0.12 + i / 4) % 1;
    ctx.fillStyle = `rgba(240,240,240,${0.55 * (1 - p)})`;
    ctx.beginPath();
    ctx.arc(ex + p * 50 * U * k, hy - eh - p * 60 * U * k, (6 + p * 16) * U * k, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = "#f4efe4";
  for (let i = 0; i < 7; i++) ctx.fillRect(sx0 + (36 + i * 9) * U * k, hy - (10 + (i % 3) * 4) * U * k, 6 * U * k, (10 + (i % 3) * 4) * U * k);
  label("SICILIA", sx0 + 80 * U * k, hy - 40 * U * k);
}
function label(s: string, x: number, y: number) {
  ctx.font = `800 ${10 * U}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffffb0";
  ctx.fillText(s, x, y);
}

function drawSea() {
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, horizonY, W, H - horizonY);
  // traghetto che fa la spola (lui sì, funziona)
  const fx = ((t * 14 * U) % (W + 200)) - 100, fy = horizonY + 16 * U;
  ctx.fillStyle = "#f7f7f7";
  ctx.fillRect(fx - 22 * U, fy - 7 * U, 44 * U, 6 * U);
  ctx.fillStyle = "#26507a";
  ctx.beginPath();
  ctx.moveTo(fx - 28 * U, fy - 2 * U);
  ctx.lineTo(fx + 28 * U, fy - 2 * U);
  ctx.lineTo(fx + 22 * U, fy + 3 * U);
  ctx.lineTo(fx - 22 * U, fy + 3 * U);
  ctx.fill();
  ctx.fillStyle = "#e0463a";
  ctx.fillRect(fx + 2 * U, fy - 13 * U, 5 * U, 6 * U);
  // onde lontane
  ctx.strokeStyle = "#ffffff30";
  ctx.lineWidth = 1.5;
  for (let r = 0; r < 7; r++) {
    const y = horizonY + 30 * U + r * (seaY - horizonY) / 7;
    const off = (t * (10 + r * 4) + r * 37 - camX * S * (0.1 + r * 0.05)) % 60;
    ctx.beginPath();
    for (let x = -60 + ((off % 60) + 60) % 60; x < W + 60; x += 60 + r * 10) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 8 + r, y - 3, x + 16 + r * 2, y);
    }
    ctx.stroke();
  }
}

function drawGulls() {
  ctx.strokeStyle = "#1f2f40";
  ctx.lineCap = "round";
  for (const g of gulls) {
    g.x += g.v / 60;
    if (g.x > 1.15) g.x = -0.15;
    if (g.x < -0.15) g.x = 1.15;
    const x = g.x * W, y = g.y * H + Math.sin(t * 1.3 + g.ph) * 8, s = 9 * g.s * U;
    const f = Math.sin(t * 7 + g.ph) * 0.6;
    ctx.lineWidth = 2 * g.s;
    ctx.beginPath();
    ctx.moveTo(x - s, y - s * f);
    ctx.quadraticCurveTo(x - s * 0.4, y - s * 0.5 - s * f * 0.4, x, y);
    ctx.quadraticCurveTo(x + s * 0.4, y - s * 0.5 - s * f * 0.4, x + s, y - s * f);
    ctx.stroke();
  }
}

// ---------- disegno: mondo ----------
function drawPylon(p: Pylon, first: boolean) {
  const x0 = sx(p.x), w = p.w * S, y0 = topY;
  if (x0 > W + 10 || x0 + w < -10) return;
  // fusto
  const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
  g.addColorStop(0, "#d8d0bf");
  g.addColorStop(0.45, "#efe9dc");
  g.addColorStop(1, "#b9b09c");
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, w, H - y0);
  // giunti del calcestruzzo
  ctx.fillStyle = "#00000014";
  for (let y = y0 + 22 * S; y < H; y += 26 * S) ctx.fillRect(x0, y, w, 2);
  ctx.fillRect(x0 + w * 0.72, y0, 2, H - y0);
  // pulvino con strisce di cantiere
  const capH = 8 * S;
  ctx.fillStyle = "#2b2b2b";
  ctx.fillRect(x0 - 2 * S, y0, w + 4 * S, capH);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0 - 2 * S, y0 + 2 * S, w + 4 * S, capH - 4 * S);
  ctx.clip();
  ctx.fillStyle = "#ffcc00";
  for (let k = -10; k < w + 20; k += 10 * S) {
    ctx.beginPath();
    ctx.moveTo(x0 + k, y0 + capH);
    ctx.lineTo(x0 + k + 5 * S, y0 + capH);
    ctx.lineTo(x0 + k + 10 * S, y0);
    ctx.lineTo(x0 + k + 5 * S, y0);
    ctx.fill();
  }
  ctx.restore();
  // centro "perfetto"
  ctx.fillStyle = "#e3342f";
  ctx.fillRect(x0 + w / 2 - PERF * S, y0 - 1, PERF * 2 * S, 3.5 * S);
  if (first) {
    // cartello di cantiere
    const bx = x0 + w * 0.12, by = y0 + 26 * S, bw = w * 0.76, bh = 34 * S;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = "#e3342f";
    ctx.lineWidth = 2;
    ctx.strokeRect(bx + 2, by + 2, bw - 4, bh - 4);
    ctx.fillStyle = "#1b2a3a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${9 * S}px ${FONT}`;
    ctx.fillText("CANTIERE", bx + bw / 2, by + bh * 0.33);
    ctx.font = `600 ${7.5 * S}px ${FONT}`;
    ctx.fillText(`fine lavori: ${2032 + lap * 7}`, bx + bw / 2, by + bh * 0.7);
  }
}

function drawSpan(s: Span) {
  const bx = sx(s.x), by = topY;
  if (bx > W + 800 || bx < -s.len * S - 50) return;
  ctx.save();
  ctx.translate(bx, by);
  ctx.rotate(s.a);
  const L = s.len * S, T = STICK * S;
  // rect locale: x [0,T], y [-L,0] -> orizzontale: x [0,L], y [0,T]
  ctx.fillStyle = "#d9472b";
  ctx.fillRect(0, -L, T, L);
  ctx.fillStyle = "#a8321c";
  ctx.fillRect(T * 0.7, -L, T * 0.3, L);
  // traliccio
  if (L > 12) {
    ctx.strokeStyle = "#ffffff55";
    ctx.lineWidth = 1;
    ctx.beginPath();
    const step = 9 * S;
    for (let y = 0; y > -L + step; y -= step) {
      ctx.moveTo(1, y);
      ctx.lineTo(T - 1, y - step / 2);
      ctx.lineTo(1, y - step);
    }
    ctx.stroke();
  }
  ctx.fillStyle = "#ffe2c4";
  ctx.fillRect(0, -L, 1.5, L);
  ctx.restore();
}

function drawWalker(kind: Kind, x: number, y: number, step: number, moving: boolean, rot = 0, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(S * scale, S * scale);
  ctx.rotate(rot);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (kind === "auto") {
    // utilitaria di collaudo
    const bob = moving ? Math.sin(step * 3) * 0.5 : 0;
    ctx.fillStyle = "#3aa3e8";
    ctx.beginPath();
    ctx.moveTo(-17, -4 + bob);
    ctx.lineTo(-17, -10 + bob);
    ctx.quadraticCurveTo(-14, -20 + bob, -2, -20 + bob);
    ctx.quadraticCurveTo(10, -20 + bob, 13, -11 + bob);
    ctx.lineTo(17, -9 + bob);
    ctx.lineTo(17, -4 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#d8f1ff";
    ctx.beginPath();
    ctx.moveTo(-12, -11 + bob);
    ctx.quadraticCurveTo(-10, -18 + bob, -2, -18 + bob);
    ctx.lineTo(-2, -11 + bob);
    ctx.closePath();
    ctx.moveTo(1, -11 + bob);
    ctx.lineTo(1, -18 + bob);
    ctx.quadraticCurveTo(8, -18 + bob, 11, -11 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff59a";
    ctx.fillRect(14, -9 + bob, 3, 2.5);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-14, -8 + bob, 26, 1.4);
    for (const wx of [-10, 10]) {
      ctx.fillStyle = "#1c1c1c";
      ctx.beginPath();
      ctx.arc(wx, -4, 4.2, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "#bdbdbd";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const a = step * 4;
      ctx.moveTo(wx + Math.cos(a) * 2.4, -4 + Math.sin(a) * 2.4);
      ctx.lineTo(wx - Math.cos(a) * 2.4, -4 - Math.sin(a) * 2.4);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }
  const eng = kind === "ingegnere";
  const sw = moving ? Math.sin(step * Math.PI) * 0.6 : 0;
  const bob = moving ? Math.abs(Math.sin(step * Math.PI)) * -1.2 : Math.sin(t * 2) * 0.3;
  // gambe
  ctx.strokeStyle = eng ? "#4a4f57" : "#27408b";
  ctx.lineWidth = 3.4;
  for (const d of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(0, -10 + bob);
    ctx.lineTo(Math.sin(sw * d) * 6, -0.5);
    ctx.stroke();
  }
  ctx.fillStyle = "#3a2a1e";
  for (const d of [1, -1]) ctx.fillRect(Math.sin(sw * d) * 6 - 1.5, -2, 4.5, 2);
  // braccio dietro
  ctx.strokeStyle = eng ? "#e9e9e9" : "#ff7a1a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -18 + bob);
  ctx.lineTo(-Math.sin(sw) * 5, -11 + bob);
  ctx.stroke();
  // busto
  ctx.fillStyle = eng ? "#f4f4f4" : "#ff7a1a";
  ctx.beginPath();
  ctx.roundRect(-5, -21 + bob, 10, 12, 3);
  ctx.fill();
  if (eng) {
    ctx.fillStyle = "#2c5aa0";
    ctx.beginPath();
    ctx.moveTo(0, -20 + bob);
    ctx.lineTo(1.4, -14 + bob);
    ctx.lineTo(0, -12 + bob);
    ctx.lineTo(-1.4, -14 + bob);
    ctx.fill();
  } else {
    ctx.fillStyle = "#e6f0f0";
    ctx.fillRect(-5, -15.5 + bob, 10, 2);
  }
  // testa
  ctx.fillStyle = "#f1c27d";
  ctx.beginPath();
  ctx.arc(0.5, -25 + bob, 4.3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#1b1b1b";
  ctx.beginPath();
  ctx.arc(2.6, -25.3 + bob, 0.8, 0, TAU);
  ctx.fill();
  if (eng) {
    ctx.strokeStyle = "#1b1b1b";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(2.6, -25.3 + bob, 1.6, 0, TAU);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#5a3a22";
    ctx.fillRect(0.5, -22.6 + bob, 4, 1.2); // baffi
  }
  // caschetto
  ctx.fillStyle = eng ? "#ffffff" : "#ffd400";
  ctx.beginPath();
  ctx.arc(0.3, -26.6 + bob, 5, Math.PI, 0);
  ctx.fill();
  ctx.fillRect(-5, -27 + bob, 12.5, 1.8);
  ctx.strokeStyle = "#00000030";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(0.3, -26.6 + bob, 5, Math.PI, 0);
  ctx.stroke();
  // braccio davanti (+ rotolo di progetti per l'ingegnere)
  ctx.strokeStyle = eng ? "#e9e9e9" : "#ff7a1a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -18 + bob);
  ctx.lineTo(Math.sin(sw) * 5 + 2, -11 + bob);
  ctx.stroke();
  if (eng) {
    ctx.fillStyle = "#4f8fe0";
    ctx.save();
    ctx.translate(Math.sin(sw) * 5 + 2, -12 + bob);
    ctx.rotate(-0.5);
    ctx.fillRect(-1.6, -7, 3.2, 12);
    ctx.restore();
  }
  ctx.restore();
}

function drawWorld() {
  // campate fatte, piloni, campata in corso
  for (const p of pylons) drawPylon(p, p.x === 0);
  for (const s of spans) drawSpan(s);
  if (span) drawSpan(span);
  // operaio
  if (!walker.gone) {
    const moving = phase === "walk" && waitT <= 0 && state === "play";
    const sc = 1 + walker.swap * 0.35 * Math.sin(walker.swap * Math.PI);
    drawWalker(walker.kind, sx(walker.x), sy(walker.y), walker.step, moving, walker.rot, sc);
  }
}

function drawFore() {
  // onde in primo piano sopra la base dei piloni
  ctx.fillStyle = foreGrad;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= W + 20; x += 20) ctx.lineTo(x, seaY + Math.sin(x * 0.03 + t * 2.2 + camX * S * 0.03) * 4);
  ctx.lineTo(W, H);
  ctx.fill();
  ctx.strokeStyle = "#ffffff80";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W + 20; x += 20) {
    const y = seaY + Math.sin(x * 0.03 + t * 2.2 + camX * S * 0.03) * 4;
    x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke();
  // schiuma ai piedi dei piloni
  ctx.fillStyle = "#ffffffaa";
  for (const p of pylons) {
    const x0 = sx(p.x), w = p.w * S;
    if (x0 > W || x0 + w < 0) continue;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.ellipse(x0 + w / 2, seaY + 3, w / 2 + 6 + Math.sin(t * 3 + k + p.x) * 3, 3 + k, 0, 0, TAU);
      ctx.globalAlpha = 0.35 - k * 0.1;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // cerchi dello splash
  for (const r of ripples) {
    if (r.life < 0) continue;
    const k = r.life / 1.4;
    ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k)})`;
    ctx.lineWidth = 3 * (1 - k) + 1;
    ctx.beginPath();
    ctx.ellipse(sx(r.x), seaY + 4, (10 + k * 70) * S, (3 + k * 12) * S, 0, 0, TAU);
    ctx.stroke();
  }
}

function drawParts() {
  for (const p of parts) {
    const a = 1 - p.life / p.max;
    const x = sx(p.x), y = sy(p.y);
    ctx.globalAlpha = Math.max(0, a);
    if (p.kind === "euro") {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size * S * 1.4, -p.size * S * 0.7, p.size * S * 2.8, p.size * S * 1.4);
      ctx.fillStyle = "#e8ffe8";
      ctx.font = `800 ${p.size * S * 1.2}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("€", 0, 0.5);
      ctx.restore();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(x, y, p.size * S, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  for (const f of floats) {
    const k = f.life / 1.1;
    const pop = f.life < 0.15 ? 0.6 + (f.life / 0.15) * 0.5 : 1.1 - Math.min(0.1, (f.life - 0.15));
    ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
    outlined(f.text, sx(f.x), sy(f.y) - k * 40 * S, f.size * U * pop, f.color);
  }
  ctx.globalAlpha = 1;
}

// ---------- HUD ----------
function txt(s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", w = 800) {
  ctx.font = `${w} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
function outlined(s: string, x: number, y: number, size: number, color: string, w = 800, align: CanvasTextAlign = "center") {
  ctx.font = `${w} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, size * 0.16);
  ctx.strokeStyle = "#0d2033";
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
function fit(s: string, size: number, maxW: number, w = 800) {
  ctx.font = `${w} ${size}px ${FONT}`;
  const m = ctx.measureText(s).width;
  return m > maxW ? size * (maxW / m) : size;
}
function wrap(s: string, maxW: number): string[] {
  const words = s.split(" "), out: string[] = [];
  let line = "";
  for (const wd of words) {
    const tryL = line ? line + " " + wd : wd;
    if (ctx.measureText(tryL).width > maxW && line) {
      out.push(line);
      line = wd;
    } else line = tryL;
  }
  if (line) out.push(line);
  return out;
}
function pill(x: number, y: number, w: number, h: number, color = "#0d2033cc") {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
}

function hudPlay() {
  const top = Math.max(10, safeT);
  // miliardi spesi (in alto a sinistra)
  const bw = 150 * U, bh = 44 * U, bx = Math.max(10, fieldX + 10);
  ctx.fillStyle = "#0d2033d8";
  ctx.beginPath();
  ctx.roundRect(bx, top, bw, bh, 12 * U);
  ctx.fill();
  txt("MILIARDI SPESI", bx + 12 * U, top + 13 * U, 10 * U, "#ffd400", "left", 800);
  txt(mld(spentShown), bx + 12 * U, top + 30 * U, 17 * U, "#ffffff", "left", 800);
  // punteggio
  const sy0 = top + 76 * U;
  const pop = 1 + scorePop * 0.25;
  outlined(String(score), W / 2, sy0, 58 * U * pop, "#ffffff");
  outlined("piloni", W / 2, sy0 + 36 * U, 13 * U, "#ffffff", 800);
  if (combo > 1) outlined(`COMBO x${combo}`, W / 2, sy0 + 56 * U, 15 * U, "#ffd400");
  // Calabria → Sicilia
  const pw = Math.min(fieldW * 0.62, 300 * U), px = W / 2 - pw / 2, py = sy0 + 80 * U;
  const prog = (built % LAP) / LAP;
  pill(px - 8 * U, py - 13 * U, pw + 16 * U, 26 * U, "#0d203399");
  ctx.fillStyle = "#ffffff40";
  ctx.fillRect(px + 52 * U, py - 1.5 * U, pw - 104 * U, 3 * U);
  ctx.fillStyle = "#ffd400";
  ctx.fillRect(px + 52 * U, py - 1.5 * U, (pw - 104 * U) * prog, 3 * U);
  ctx.beginPath();
  ctx.arc(px + 52 * U + (pw - 104 * U) * prog, py, 5 * U, 0, TAU);
  ctx.fill();
  txt("Calabria", px + 2 * U, py, 11 * U, "#ffffff", "left", 600);
  txt("Sicilia", px + pw - 2 * U, py, 11 * U, "#ffffff", "right", 600);
  const km = ((LAP - (built % LAP)) * 3.3) / LAP;
  outlined(`Messina tra ${km.toFixed(1).replace(".", ",")} km${lap ? ` · giro ${lap + 1}` : ""}`, W / 2, py + 22 * U, 11 * U, "#ffffff", 600);
  // ULTIM'ORA
  if (ticker) {
    const bandW = Math.min(W - 24, 560), bx2 = (W - bandW) / 2, by = py + 40 * U, bh2 = 26 * U;
    ctx.fillStyle = "#0d2033e0";
    ctx.fillRect(bx2, by, bandW, bh2);
    const tagW = 82 * U;
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx2 + tagW, by, bandW - tagW, bh2);
    ctx.clip();
    const x = bx2 + bandW - ticker.t * 110 * U;
    txt(ticker.text, x, by + bh2 / 2, 14 * U, "#ffffff", "left", 600);
    ctx.restore();
    ctx.fillStyle = "#e3342f";
    ctx.fillRect(bx2, by, tagW, bh2);
    txt("ULTIM'ORA", bx2 + tagW / 2, by + bh2 / 2, 11 * U, "#ffffff", "center", 800);
  }
  // aiuto alla prima mossa
  if (built === 0 && phase === "ready" && !callout) {
    const a = 0.6 + 0.4 * Math.sin(t * 5);
    ctx.globalAlpha = a;
    outlined(isTouch ? "tieni premuto" : "tieni premuto SPAZIO", W / 2, topY - 120 * S, 20 * U, "#ffffff");
    outlined("lascia quando basta", W / 2, topY - 120 * S + 24 * U, 14 * U, "#ffffff", 600);
    ctx.globalAlpha = 1;
  }
  if (callout) {
    const k = callout.life;
    const sc = k < 0.25 ? 0.4 + (k / 0.25) * 0.7 : k < 0.4 ? 1.1 - ((k - 0.25) / 0.15) * 0.1 : 1;
    ctx.globalAlpha = k > 1.4 ? Math.max(0, (1.8 - k) / 0.4) : 1;
    const y = topY - 150 * S;
    outlined(callout.text, W / 2, y, fit(callout.text, 34 * U, W * 0.9) * sc, "#ffd400");
    outlined(callout.sub, W / 2, y + 30 * U, 17 * U * sc, "#ffffff", 600);
    ctx.globalAlpha = 1;
  }
}

function boardRows(y: number, w: number, rowH: number): number {
  const x = (W - w) / 2;
  if (!lb || !lb.rows.length) {
    ctx.fillStyle = "#0d2033e0";
    ctx.beginPath();
    ctx.roundRect(x - 8 * U, y - 6 * U, w + 16 * U, rowH + 12 * U, 12 * U);
    ctx.fill();
    txt(lbLoaded ? (lb ? "Nessuno ha ancora costruito niente." : "Classifica non raggiungibile") : "Classifica…", W / 2, y + rowH / 2, 13 * U, "#ffffffb0", "center", 600);
    return y + rowH;
  }
  const rows: Row[] = lb.rows.slice(0, 5);
  const me = lb.me;
  const extra = me && me.rank && me.rank > 5 ? { rank: me.rank, tag: me.tag, name: me.name, score: me.score, floor: 0, me: true } : null;
  const n = rows.length + (extra ? 1 : 0);
  ctx.fillStyle = "#0d2033e0";
  ctx.beginPath();
  ctx.roundRect(x - 8 * U, y - 6 * U, w + 16 * U, n * rowH + 12 * U, 12 * U);
  ctx.fill();
  const all = extra ? [...rows, extra] : rows;
  all.forEach((r, i) => {
    const ry = y + i * rowH, cy = ry + rowH / 2;
    if (r.me) {
      ctx.fillStyle = "#ffd40038";
      ctx.fillRect(x - 4 * U, ry + 1, w + 8 * U, rowH - 2);
    }
    const medal = ["#f5c542", "#d6dde3", "#d08a4a"][r.rank - 1] || "#ffffffb0";
    txt(`${r.rank}°`, x + 6 * U, cy, 14 * U, medal, "left", 800);
    ctx.font = `600 ${14 * U}px ${FONT}`;
    let name = displayName(r);
    const maxN = w - 120 * U;
    while (name.length > 1 && ctx.measureText(name).width > maxN) name = name.slice(0, -2) + "…";
    txt(name, x + 42 * U, cy, 14 * U, "#ffffff", "left", 600);
    if (r.me) {
      const nx = x + 42 * U + ctx.measureText(name).width + 6 * U;
      ctx.fillStyle = "#ffd400";
      ctx.beginPath();
      ctx.roundRect(nx, cy - 8 * U, 24 * U, 16 * U, 4 * U);
      ctx.fill();
      txt("TU", nx + 12 * U, cy + 0.5, 10 * U, "#0d2033", "center", 800);
    }
    txt(String(r.score), x + w - 6 * U, cy, 15 * U, "#ffffff", "right", 800);
  });
  return y + n * rowH + 6 * U;
}

function hudMenu() {
  const top = Math.max(safeT, 10) + H * 0.03;
  const bob = Math.sin(t * 2) * 3;
  outlined("PONTE SULLO", W / 2, top + 20 * U + bob, fit("PONTE SULLO", 40 * U, W * 0.86), "#ffffff");
  outlined("STRETTO", W / 2, top + 70 * U + bob, fit("STRETTO", 66 * U, W * 0.86), "#ffd400");
  outlined("un pilone alla volta, dal 1969", W / 2, top + 112 * U, 15 * U, "#ffffff", 600);
  outlined(`record: ${best} piloni`, W / 2, top + 138 * U, 14 * U, "#ffffff", 600);
  const w = Math.min(fieldW * 0.88, 340 * U);
  outlined("CLASSIFICA", W / 2, top + 170 * U, 13 * U, "#ffd400");
  boardRows(top + 186 * U, w, 26 * U);
  const a = 1 + 0.05 * Math.sin(t * 5);
  outlined(isTouch ? "tocca per posare la prima pietra" : "SPAZIO per posare la prima pietra", W / 2, topY - 92 * S, fit("SPAZIO per posare la prima pietra", 19 * U, W * 0.92) * a, "#ffd400");
  outlined(isTouch ? "tieni premuto: il ponte cresce · lascia: cade" : "tieni premuto: il ponte cresce · lascia: cade · M audio", W / 2, topY - 92 * S + 26 * U, fit("tieni premuto: il ponte cresce · lascia: cade · M audio", 13 * U, W * 0.92, 600), "#ffffff", 600);
}

function hudDead() {
  const k = Math.min(1, deadT / 0.35);
  ctx.fillStyle = `rgba(9,22,38,${0.78 * k})`;
  ctx.fillRect(0, 0, W, H);
  if (deadT < 0.15) return;
  const top = Math.max(safeT, 10) + H * 0.07;
  const maxW = Math.min(W * 0.9, 520 * U);
  const sc = deadT < 0.4 ? 0.6 + ((deadT - 0.15) / 0.25) * 0.4 : 1;
  outlined(goMsg[0], W / 2, top + 20 * U, fit(goMsg[0], 40 * U, maxW) * sc, "#ffd400");
  ctx.font = `600 ${15 * U}px ${FONT}`;
  const lines = wrap(goMsg[1], maxW);
  lines.forEach((l, i) => txt(l, W / 2, top + 54 * U + i * 19 * U, 15 * U, "#ffffffd8", "center", 600));
  let y = top + 60 * U + lines.length * 19 * U;
  outlined(String(score), W / 2, y + 34 * U, 64 * U, "#ffffff");
  y += 76 * U;
  txt(newBest ? "piloni · NUOVO RECORD!" : `piloni · record ${best}`, W / 2, y, 15 * U, newBest ? "#ffd400" : "#ffffffd0", "center", 800);
  y += 22 * U;
  txt(`Spesi ${mld(spent)} · combo max x${maxCombo}`, W / 2, y, 13 * U, "#ffffffb0", "center", 600);
  y += 30 * U;
  txt("CLASSIFICA", W / 2, y, 13 * U, "#ffd400", "center", 800);
  y = boardRows(y + 14 * U, Math.min(maxW, 340 * U), 26 * U);
  if (deadT > 0.6) {
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 4);
    txt(isTouch ? "tocca per riprovare" : "SPAZIO per riprovare · ESC menu", W / 2, y + 26 * U, 17 * U, "#ffffff", "center", 800);
    ctx.globalAlpha = 1;
  }
}

// ---------- frame ----------
function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSky();
  drawCoasts();
  drawSea();
  drawGulls();
  ctx.save();
  if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 12, (Math.random() - 0.5) * shake * 12);
  drawWorld();
  drawParts();
  drawFore();
  ctx.restore();
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${flash * 0.35})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (state === "play") hudPlay();
  else if (state === "menu") hudMenu();
  else hudDead();
}

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  A.musicTick();
  draw();
  requestAnimationFrame(frame);
}
resetWorld();
addEventListener("resize", () => {
  if (phase === "ready" || state !== "play") fillAhead();
});
showNick(true);
requestAnimationFrame(frame);

// stato in sola lettura per i test automatici
(window as unknown as { __ponte: () => unknown }).__ponte = () => {
  const p = pylons[cur], n = pylons[cur + 1];
  return { state, phase, score, built, combo, need: n ? n.x + n.w / 2 - (p.x + p.w) : 0, speed: growSpeed(), spent };
};
