// Audio tutto sintetizzato in WebAudio: effetti + un loop da tarantella (6/8, la minore).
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
  }
  if (ac.state !== "running") void ac.resume().catch(() => {});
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
export const sfxRatchet = () => ac && tone(1700, now(), 0.025, "square", 0.03);
export const sfxThud = () => {
  if (!ac) return;
  tone(110, now(), 0.28, "sine", 0.5, 38);
  noise(now(), 0.18, 0.35, "lowpass", 900, 200);
};
export const sfxStep = (hi: boolean) => ac && tone(hi ? 900 : 760, now(), 0.04, "triangle", 0.05);
export const sfxOk = () => {
  if (!ac) return;
  tone(784, now(), 0.12, "triangle", 0.18);
  tone(1047, now() + 0.07, 0.18, "triangle", 0.18);
};
export const sfxPerfect = (combo: number) => {
  if (!ac) return;
  const b = 1 + Math.min(combo, 8) * 0.06;
  [0, 0.06, 0.12, 0.18].forEach((d, i) => tone(880 * b * [1, 1.26, 1.5, 2][i], now() + d, 0.2, "square", 0.07));
  noise(now(), 0.25, 0.08, "highpass", 7000);
};
export const sfxFall = () => ac && tone(900, now(), 0.7, "sine", 0.18, 160);
export const sfxSplash = () => {
  if (!ac) return;
  noise(now(), 0.9, 0.6, "bandpass", 1600, 250);
  noise(now() + 0.05, 0.5, 0.3, "highpass", 3000, 6000);
  tone(70, now(), 0.4, "sine", 0.45, 30);
};
export const sfxHonk = () => {
  if (!ac) return;
  tone(440, now(), 0.11, "square", 0.08);
  tone(554, now() + 0.13, 0.13, "square", 0.08);
};
export const sfxGull = () => {
  if (!ac) return;
  const v = 0.035;
  tone(1900, now(), 0.16, "sine", v, 1300);
  tone(2000, now() + 0.2, 0.2, "sine", v, 1250);
};
export const sfxGameOver = () => {
  if (!ac) return;
  [0, 0.18, 0.36, 0.6].forEach((d, i) => tone([392, 370, 349, 262][i], now() + d, i === 3 ? 0.6 : 0.2, "sawtooth", 0.08));
};
export const sfxStart = () => {
  if (!ac) return;
  tone(523, now(), 0.1, "triangle", 0.2);
  tone(659, now() + 0.08, 0.1, "triangle", 0.2);
  tone(784, now() + 0.16, 0.22, "triangle", 0.2);
};
export const sfxTap = () => ac && tone(620, now(), 0.05, "triangle", 0.12);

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
  if (!ac) return;
  noise(now(), 0.05, 0.25, "highpass", 4000);
  noise(now() + 0.09, 0.06, 0.3, "highpass", 3500);
};
export const sfxShutter = () => {
  if (!ac) return;
  noise(now(), 0.03, 0.3, "bandpass", 2500);
  noise(now() + 0.06, 0.05, 0.25, "bandpass", 1800);
};
export const sfxFanfare = () => {
  if (!ac) return;
  [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, now() + 0.12 + i * 0.1, i === 5 ? 0.4 : 0.12, "square", 0.06));
};
export const sfxBoom = () => {
  if (!ac) return;
  noise(now(), 0.5, 0.22, "lowpass", 1400, 120);
  noise(now() + 0.1, 0.4, 0.05, "highpass", 6000, 3000);
};
export const sfxFlip = () => {
  if (!ac) return;
  tone(220, now(), 0.5, "sawtooth", 0.06, 880);
  tone(880, now() + 0.25, 0.5, "sawtooth", 0.05, 220);
};
