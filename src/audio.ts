// Effetti: suoni veri (Mixkit + libreria approvata, sfx-src/build.py -> public/sfx). Sintetizzati solo la musica
// (tarantella 6/8, la minore), la campata che cresce e le note intonate dei perfetti.
// L'AudioContext nasce e riprende dentro il gesto (iOS), con un buffer muto al primo tocco.

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let music: GainNode | null = null;
let muted = false;

export function initAudio(startMuted: boolean) {
  muted = startMuted;
}
export const isMuted = () => muted;

export function unlock() {
  if (!ac) {
    try {
      // @ts-ignore iOS 17+: suona anche col tasto silenzioso
      if (navigator.audioSession) navigator.audioSession.type = "playback";
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ac = new AC();
    } catch {
      return;
    }
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ac.destination);
    music = ac.createGain();
    music.gain.value = 0.5;
    music.connect(master);
    const b = ac.createBuffer(1, 1, 22050), s = ac.createBufferSource();
    s.buffer = b;
    s.connect(ac.destination);
    s.start();
    decodeAll();
  }
  if (ac.state !== "running") void ac.resume().catch(() => {});
}

// in background l'audio si ferma (iPhone: niente tarantella dalla tasca); riparte al primo tocco
document.addEventListener("visibilitychange", () => {
  if (ac && document.hidden) void ac.suspend().catch(() => {});
});

// ---------- campioni ----------
const NAMES = [
  "thud1", "thud2", "tick", "pop", "sparkle", "step1", "step2", "honk", "fall", "splash", "shutter", "snip",
  "applause", "fanfare", "boom1", "boom2", "flip", "gameover", "click", "amb-sea",
] as const;
type Name = (typeof NAMES)[number];
const bufs = new Map<Name, AudioBuffer>();
// si scaricano subito, si decodificano quando c'è l'AudioContext (dopo il primo tocco)
const raw = new Map<Name, Promise<ArrayBuffer | null>>(
  NAMES.map((n) => [n, fetch(`sfx/${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)]),
);
function decodeAll() {
  for (const n of NAMES) {
    raw.get(n)!
      .then((ab) => (ab && ac ? ac.decodeAudioData(ab) : null))
      .then((b) => {
        if (!b) return;
        bufs.set(n, b);
        if (n === "amb-sea") ambStart();
      })
      .catch(() => {});
  }
}
let lastPick = -1;
function play(name: Name | readonly Name[], vol = 1, rate = 1, jit = 0.04, at = 0) {
  if (!ac || !master) return;
  let n: Name;
  if (typeof name === "string") n = name;
  else {
    let i = Math.floor(Math.random() * name.length);
    if (name.length > 1 && i === lastPick) i = (i + 1) % name.length;
    lastPick = i;
    n = name[i];
  }
  const b = bufs.get(n);
  if (!b) return;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = b;
  src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jit);
  g.gain.value = vol;
  src.connect(g).connect(master);
  src.start(ac.currentTime + at);
}
// mare e gabbiani sempre sotto, piano
let amb: AudioBufferSourceNode | null = null;
function ambStart() {
  const b = bufs.get("amb-sea");
  if (!ac || !master || !b || amb) return;
  const g = ac.createGain();
  g.gain.value = 0.16;
  amb = ac.createBufferSource();
  amb.buffer = b;
  amb.loop = true;
  amb.connect(g).connect(master);
  amb.start();
}

export function setMuted(m: boolean) {
  muted = m;
  if (master && ac) master.gain.setTargetAtTime(m ? 0 : 0.55, ac.currentTime, 0.02);
}

export function musicLevel(v: number) {
  if (music && ac) music.gain.setTargetAtTime(v, ac.currentTime, 0.25);
}

function tone(f: number, t: number, d: number, type: OscillatorType, v: number, slide = 0, dest: AudioNode | null = master) {
  if (!ac || !dest) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(v, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + d + 0.03);
}

let noiseBuf: AudioBuffer | null = null;
function noise(t: number, d: number, v: number, type: BiquadFilterType, f0: number, f1 = f0, dest: AudioNode | null = master) {
  if (!ac || !dest) return;
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
  s.buffer = noiseBuf;
  f.type = type;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random() * 0.5, d + 0.05);
}

const now = () => (ac ? ac.currentTime : 0);
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

// ---------- effetti ----------
let growOsc: OscillatorNode | null = null;
let growGain: GainNode | null = null;
export function growStart() {
  if (!ac || !master) return;
  growStop();
  const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
  o.type = "square";
  o.frequency.value = 140;
  f.type = "lowpass";
  f.frequency.value = 900;
  g.gain.setValueAtTime(0.0001, now());
  g.gain.linearRampToValueAtTime(0.045, now() + 0.03);
  o.connect(f).connect(g).connect(master);
  o.start();
  growOsc = o;
  growGain = g;
}
export function growPitch(len: number) {
  if (growOsc && ac) growOsc.frequency.setTargetAtTime(140 + len * 1.6, ac.currentTime, 0.03);
}
export function growStop() {
  if (growOsc && growGain && ac) {
    growGain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.02);
    growOsc.stop(ac.currentTime + 0.1);
  }
  growOsc = null;
  growGain = null;
}
export const sfxRatchet = () => play("tick", 0.22, 1.25, 0.08);
export const sfxThud = () => play(["thud1", "thud2"], 0.95, 0.9, 0.06);
export const sfxStep = (hi: boolean) => play(hi ? "step1" : "step2", 0.2, 1.1, 0.1);
export const sfxOk = () => play("pop", 0.55);
export const sfxPerfect = (combo: number) => {
  if (!ac) return;
  const b = 1 + Math.min(combo, 8) * 0.06;
  [0, 0.06, 0.12, 0.18].forEach((d, i) => tone(880 * b * [1, 1.26, 1.5, 2][i], now() + d, 0.2, "square", 0.05));
  play("sparkle", 0.5, b, 0.02);
};
export const sfxFall = () => play("fall", 0.6, 1.15, 0.02);
export const sfxSplash = () => play("splash", 1, 1, 0.05);
export const sfxHonk = () => play("honk", 0.7, 1.05, 0.03);
// i gabbiani sono nel loop del mare
export const sfxGull = () => {};
export const sfxGameOver = () => play("gameover", 0.75, 1, 0, 0.35);
export const sfxStart = () => {
  if (!ac) return;
  tone(523, now(), 0.1, "triangle", 0.2);
  tone(659, now() + 0.08, 0.1, "triangle", 0.2);
  tone(784, now() + 0.16, 0.22, "triangle", 0.2);
};
export const sfxTap = () => play("click", 0.6);

// ---------- musica: tarantella originale ----------
// 24 crome = 4 battute di 6/8. La - Mi - La - Fa/Mi.
const MEL = [69, 72, 76, 81, 76, 72, 68, 71, 76, 80, 76, 71, 69, 72, 76, 81, 84, 83, 81, 79, 77, 76, 74, 71];
const MEL2 = [81, 0, 79, 77, 76, 0, 80, 0, 77, 76, 74, 0, 81, 0, 84, 83, 81, 0, 77, 76, 74, 72, 71, 68];
const BASS = [45, 52, 40, 47, 45, 52, 41, 40];
const STEP = 0.135;
let nextT = 0, step = 0, playing = false;

export function musicStart() {
  if (!ac || playing) return;
  playing = true;
  nextT = ac.currentTime + 0.08;
  step = 0;
}
export function musicStop() {
  playing = false;
}
// chiamata a ogni frame: programma le note dei prossimi 200 ms
export function musicTick() {
  if (!ac || !music || !playing || ac.state !== "running") return;
  if (nextT < ac.currentTime - 0.3) nextT = ac.currentTime + 0.05;
  while (nextT < ac.currentTime + 0.2) {
    const i = step % 24, phrase = Math.floor(step / 24) % 2;
    const n = phrase ? MEL2[i] : MEL[i];
    if (n) {
      tone(midi(n), nextT, 0.16, "triangle", 0.07, 0, music);
      tone(midi(n + 12), nextT, 0.06, "square", 0.012, 0, music);
    }
    if (i % 3 === 0) {
      tone(midi(BASS[i / 3]), nextT, 0.3, "triangle", 0.12, 0, music);
      noise(nextT, 0.04, i % 6 === 0 ? 0.05 : 0.03, "highpass", 5000, 5000, music);
    } else noise(nextT, 0.02, 0.012, "highpass", 8000, 8000, music);
    nextT += STEP;
    step++;
  }
}

// ---------- satira: forbici, selfie, fanfara, fuochi, ribaltone ----------
export const sfxSnip = () => {
  play("snip", 0.8);
  play("applause", 0.45, 1, 0.02, 0.15);
};
export const sfxShutter = () => play("shutter", 0.7);
export const sfxFanfare = () => play("fanfare", 0.6, 1, 0, 0.1);
export const sfxBoom = () => play(["boom1", "boom2"], 0.45, 1, 0.1);
export const sfxFlip = () => play("flip", 0.75, 1, 0.03);

// ---------- easter egg: la colonna sonora sbloccata (lo-fi, public/sfx/ost.mp3, un giro del brano in loop) ----------
// Si scarica solo quando serve (la partita si avvicina al traguardo), suona sul bus della musica al posto della
// tarantella: musicLevel la abbassa a fine partita come l'altra.
let ostRaw: Promise<ArrayBuffer | null> | null = null;
let ostBuf: AudioBuffer | null = null;
let ostSrc: AudioBufferSourceNode | null = null;
let ostG: GainNode | null = null;
let ostWant = false;
export function ostPrefetch() {
  if (!ostRaw) ostRaw = fetch("sfx/ost.mp3").then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
}
async function ostLoad() {
  ostPrefetch();
  if (ostBuf) return ostBuf;
  const ab = await ostRaw;
  if (!ab || !ac) return null;
  try {
    ostBuf = await ac.decodeAudioData(ab.slice(0));
  } catch {
    ostBuf = null;
  }
  return ostBuf;
}
export const ostPlaying = () => ostWant;
export async function ostPlay() {
  if (!ac || !music || ostWant) return;
  ostWant = true;
  playing = false; // via la tarantella
  const b = await ostLoad();
  if (!b || !ac || !music || !ostWant || ostSrc) return;
  ostG = ac.createGain();
  ostG.gain.setValueAtTime(0.0001, ac.currentTime);
  ostG.gain.exponentialRampToValueAtTime(1.6, ac.currentTime + 1.2);
  ostSrc = ac.createBufferSource();
  ostSrc.buffer = b;
  ostSrc.loop = true;
  // l'mp3 ha qualche ms di silenzio (encoder) in testa e in coda: il giro salta i campioni muti ai bordi
  const d = b.getChannelData(0);
  let i0 = 0, i1 = d.length - 1;
  while (i0 < d.length && Math.abs(d[i0]) < 1e-4) i0++;
  while (i1 > i0 && Math.abs(d[i1]) < 1e-4) i1--;
  ostSrc.loopStart = i0 / b.sampleRate;
  ostSrc.loopEnd = (i1 + 1) / b.sampleRate;
  ostSrc.connect(ostG).connect(music);
  ostSrc.start(0, ostSrc.loopStart);
}
/** Toglie la colonna sonora; `back` rimette la tarantella. */
export function ostStop(back = true) {
  ostWant = false;
  if (ostSrc && ostG && ac) {
    ostG.gain.setTargetAtTime(0.0001, ac.currentTime, 0.15);
    ostSrc.stop(ac.currentTime + 0.8);
  }
  ostSrc = null;
  ostG = null;
  if (back) musicStart();
}
