// Pixel renderer: everything is drawn on a small canvas (game pixels) and blown up with an integer factor,
// nearest neighbour, onto the screen canvas. Sprites come from one atlas (tools/pack.py), text from a bitmap font
// (tools/font.py) with outlined/coloured variants baked once at load.
import ATLAS from "./atlas.json";
import FONT from "./font.json";

export const SP = ATLAS as unknown as Record<string, [number, number, number, number, number, number]>;
type Glyph = [number, number, number, number, number, number, number]; // x y w h ox oy adv
type FontMeta = { asc: number; lh: number; g: Record<string, Glyph> };
const FM = FONT as unknown as Record<"s" | "m", FontMeta>;

export const cv = document.getElementById("c") as HTMLCanvasElement;
const mctx = cv.getContext("2d", { alpha: false })!;
export const buf = document.createElement("canvas");
export const ctx = buf.getContext("2d")!;
let T: CanvasRenderingContext2D = ctx; // contesto su cui disegnano spr/nine/text
/** Cambia il contesto di destinazione (il layer del mondo o lo schermo); restituisce il precedente. */
export function target(c: CanvasRenderingContext2D) {
  const o = T;
  T = c;
  return o;
}
export let iw = 200, ih = 400, K = 1, DPR = 1;

/** Integer scale so that the game is ~225 px wide on a phone and ~470 px tall on a desktop. */
export function resize() {
  DPR = Math.min(3, devicePixelRatio || 1);
  const dw = Math.round(cv.clientWidth * DPR), dh = Math.round(cv.clientHeight * DPR);
  cv.width = dw;
  cv.height = dh;
  K = Math.max(1, Math.round(Math.min(dw / 225, dh / 470)));
  iw = Math.ceil(dw / K);
  ih = Math.ceil(dh / K);
  buf.width = iw;
  buf.height = ih;
  ctx.imageSmoothingEnabled = false;
  mctx.imageSmoothingEnabled = false;
}
export function present() {
  mctx.drawImage(buf, 0, 0, iw * K, ih * K);
}
/** CSS px -> game px */
export const fromCss = (v: number) => (v * DPR) / K;

// ---------- images ----------
let atlas: HTMLImageElement;
let fontImg: HTMLImageElement;
function img(src: string) {
  return new Promise<HTMLImageElement>((ok, ko) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = ko;
    i.src = src;
  });
}
export async function load() {
  [atlas, fontImg] = await Promise.all([img("atlas.png"), img("font.png")]);
}
export const has = (n: string) => n in SP;
// nomi dei fotogrammi "pre" + i senza creare stringhe nel loop
const names = new Map<string, string[]>();
export function nm(pre: string, i: number): string {
  let a = names.get(pre);
  if (!a) names.set(pre, (a = []));
  return a[i] ?? (a[i] = pre + i);
}

/** Draws a sprite with its anchor (feet / centre, see pack.py) at x,y. */
export function spr(n: string, x: number, y: number, flip = false) {
  const s = SP[n];
  if (!s) return;
  const dx = Math.round(x) - (flip ? s[2] - s[4] : s[4]);
  const dy = Math.round(y) - s[5];
  if (flip) {
    T.save();
    T.translate(dx + s[2], dy);
    T.scale(-1, 1);
    T.drawImage(atlas, s[0], s[1], s[2], s[3], 0, 0, s[2], s[3]);
    T.restore();
  } else T.drawImage(atlas, s[0], s[1], s[2], s[3], dx, dy, s[2], s[3]);
}
/** Top-left placement, optional integer-ish scale. */
export function sprTL(n: string, x: number, y: number, sc = 1) {
  const s = SP[n];
  if (!s) return;
  T.drawImage(atlas, s[0], s[1], s[2], s[3], Math.round(x), Math.round(y), Math.round(s[2] * sc), Math.round(s[3] * sc));
}
/** Sprite stretched to w x h (top-left). */
export function sprWH(n: string, x: number, y: number, w: number, h: number) {
  const s = SP[n];
  if (!s) return;
  T.drawImage(atlas, s[0], s[1], s[2], s[3], Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
/** Part of a sprite (sx,sy,w,h relative to the sprite) at x,y. */
export function sprPart(n: string, sx: number, sy: number, w: number, h: number, x: number, y: number, dw = w, dh = h) {
  const s = SP[n];
  if (!s || w <= 0 || h <= 0 || dw <= 0 || dh <= 0) return;
  T.drawImage(atlas, s[0] + sx, s[1] + sy, w, h, Math.round(x), Math.round(y), Math.round(dw), Math.round(dh));
}
export const sw = (n: string) => SP[n]?.[2] ?? 0;
export const shh = (n: string) => SP[n]?.[3] ?? 0;

/** 9-slice panel with border b (game px). */
export function nine(n: string, x: number, y: number, w: number, h: number, b: number, bx = b) {
  const s = SP[n];
  if (!s) return;
  x = Math.round(x);
  y = Math.round(y);
  w = Math.round(w);
  h = Math.round(h);
  const [ax, ay, aw, ah] = s;
  const mw = aw - bx * 2, mh = ah - b * 2, tw = w - bx * 2, th = h - b * 2;
  const d = (sx: number, sy: number, sw_: number, sh_: number, dx: number, dy: number, dw: number, dh: number) => {
    if (dw > 0 && dh > 0) T.drawImage(atlas, ax + sx, ay + sy, sw_, sh_, dx, dy, dw, dh);
  };
  d(0, 0, bx, b, x, y, bx, b);
  d(bx, 0, mw, b, x + bx, y, tw, b);
  d(aw - bx, 0, bx, b, x + w - bx, y, bx, b);
  d(0, b, bx, mh, x, y + b, bx, th);
  d(bx, b, mw, mh, x + bx, y + b, tw, th);
  d(aw - bx, b, bx, mh, x + w - bx, y + b, bx, th);
  d(0, ah - b, bx, b, x, y + h - b, bx, b);
  d(bx, ah - b, mw, b, x + bx, y + h - b, tw, b);
  d(aw - bx, ah - b, bx, b, x + w - bx, y + h - b, bx, b);
}

// ---------- text ----------
const variants = new Map<string, HTMLCanvasElement>();
function tinted(color: string) {
  const c = document.createElement("canvas");
  c.width = fontImg.width;
  c.height = fontImg.height;
  const x = c.getContext("2d")!;
  x.drawImage(fontImg, 0, 0);
  x.globalCompositeOperation = "source-in";
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}
function variant(fill: string, outline: string, shadow: string) {
  const key = fill + outline + shadow;
  let v = variants.get(key);
  if (v) return v;
  v = document.createElement("canvas");
  v.width = fontImg.width;
  v.height = fontImg.height;
  const x = v.getContext("2d")!;
  if (shadow) {
    const sh = tinted(shadow);
    for (const [dx, dy] of [[-1, 2], [0, 2], [1, 2], [-1, 1], [1, 1]]) x.drawImage(sh, dx, dy);
  }
  if (outline) {
    const o = tinted(outline);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) x.drawImage(o, dx, dy);
  }
  x.drawImage(tinted(fill), 0, 0);
  variants.set(key, v);
  return v;
}
export type TextStyle = { f?: "s" | "m"; c?: string; o?: string; sh?: string; sc?: number; al?: "l" | "c" | "r" };
export function measure(s: string, f: "s" | "m" = "s", sc = 1) {
  const g = FM[f].g;
  let w = 0;
  for (let i = 0; i < s.length; i++) w += (g[s[i]] ?? g["?"])[6];
  return w * sc;
}
export const lineH = (f: "s" | "m" = "s", sc = 1) => (f === "s" ? 12 : 15) * sc;
/** Text with its vertical middle at y. */
export function text(s: string, x: number, y: number, st: TextStyle = {}) {
  const f = st.f ?? "s", sc = st.sc ?? 1;
  const meta = FM[f];
  const v = variant(st.c ?? "#ffffff", st.o ?? "", st.sh ?? "");
  const w = measure(s, f, sc);
  let cx = Math.round(st.al === "l" ? x : st.al === "r" ? x - w : x - w / 2);
  // capitals centred on y
  const H = meta.g["H"];
  const top = Math.round(y - (H[5] + H[3] / 2) * sc);
  for (let i = 0; i < s.length; i++) {
    const g = meta.g[s[i]] ?? meta.g["?"];
    if (s[i] !== " ") {
      T.drawImage(v, g[0] - 1, g[1] - 1, g[2] + 2, g[3] + 3, cx + (g[4] - 1) * sc, top + (g[5] - 1) * sc, (g[2] + 2) * sc, (g[3] + 3) * sc);
    }
    cx += g[6] * sc;
  }
  return w;
}
/** Word wrap (allocates: call on state changes, not every frame). */
export function wrap(s: string, maxW: number, f: "s" | "m" = "s", sc = 1): string[] {
  const out: string[] = [];
  let line = "";
  for (const wd of s.split(" ")) {
    const t = line ? line + " " + wd : wd;
    if (measure(t, f, sc) > maxW && line) {
      out.push(line);
      line = wd;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}
