# /// script
# dependencies = ["numpy"]
# ///
# Ponte sullo Stretto. Taglia, normalizza e codifica i suoni del gioco in public/sfx/*.mp3 (mono).
# Sorgenti: Mixkit (licenza free, uso commerciale, senza attribuzione) scaricate in sfx-src/raw/<id>.mp3,
# e la libreria meme approvata (Remotion sfx). `uv run sfx-src/build.py` le riscarica se mancano.
import os, subprocess, numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "..", "public", "sfx")
MEME = os.path.expanduser("~/personal/dacoder/video/videogiochi/giorno-03/reel/public/sfx/meme")
SR = 44100

def src(s):
    s = str(s)
    if s.startswith("meme:"):
        return os.path.join(MEME, s[5:] + ".wav")
    if s.startswith("design:"):
        return os.path.join(MEME, "..", "design", s[7:] + ".mp3")
    p = os.path.join(RAW, f"{s}.mp3")
    if not os.path.exists(p):
        os.makedirs(RAW, exist_ok=True)
        subprocess.run(["curl", "-sfL", "-A", "Mozilla/5.0", "-o", p,
                        f"https://assets.mixkit.co/active_storage/sfx/{s}/{s}-preview.mp3"], check=True)
    return p

def load(s):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src(s), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()

def fade(x, fi, fo):
    n = len(x)
    a = int(fi * SR); b = int(fo * SR)
    if a: x[:a] *= np.linspace(0, 1, a) ** 2
    if b: x[n - b:] *= np.linspace(1, 0, b) ** 2
    return x

def cut(name, s, start, dur, fi=0.004, fo=0.05, peak=-1.0, loop=0.0, hp=0, clip=False):
    x = load(s)
    # `start` conta dall'attacco del suono (primo campione sopra -40 dBFS), non dall'inizio del file
    on = int(np.argmax(np.abs(x) > 0.01))
    a = max(0, on + int(start * SR) - int(0.004 * SR))
    n = int(dur * SR) if dur else len(x) - a
    if loop:
        L = int(loop * SR)
        seg = x[a:a + n + L].copy()
        body = seg[:n].copy()
        tail = seg[n:n + L]
        # la coda sfuma dentro l'inizio: il loop non clicca
        w = np.linspace(0, 1, L)
        body[:L] = body[:L] * np.sqrt(w) + tail * np.sqrt(1 - w)
        y = body
    else:
        y = fade(x[a:a + n].copy(), fi, fo)
    # niente DC; i colpi brevi vanno a pari energia (RMS della finestra di 50 ms più forte = -14 dBFS),
    # così le varianti dello stesso suono pesano uguale; il picco resta sotto `peak` dBFS
    y -= y.mean()
    m = np.max(np.abs(y)) or 1
    if loop or len(y) > 3.2 * SR:
        y *= (10 ** (peak / 20)) / m
    else:
        win = int(0.05 * SR)
        e = np.sqrt(np.convolve(y ** 2, np.ones(win) / win, mode="valid").max() + 1e-12)
        if clip:
            # rumori con un attacco secchissimo (crunch, coltello): il picco si ammorbidisce, l'energia sale
            y *= (10 ** (-14 / 20)) / e
            c = 10 ** (peak / 20)
            y = np.tanh(y / c) * c
        else:
            y *= min((10 ** (-14 / 20)) / e, (10 ** (peak / 20)) / m)
    tmp = os.path.join(OUT, f".{name}.f32")
    y.astype(np.float32).tofile(tmp)
    af = ["-af", f"highpass=f={hp}"] if hp else []
    br = "64k" if loop or dur and dur > 3 else "96k"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", tmp, *af,
                    "-codec:a", "libmp3lame", "-b:a", br, os.path.join(OUT, f"{name}.mp3")], check=True)
    os.remove(tmp)
    print(f"{name:14s} {len(y)/SR:5.2f}s  <- {s}")

os.makedirs(OUT, exist_ok=True)
# strati che atterrano

def steps(name, s, n=2, dur=0.16):
    """I primi n passi di una camminata: picchi dell'inviluppo a più di 0,25 s l'uno dall'altro."""
    x = load(s)
    win = int(0.01 * SR)
    env = np.convolve(np.abs(x), np.ones(win) / win, mode="same")
    found, i = [], 0
    while len(found) < n and i < len(env):
        j = i + int(np.argmax(env[i:i + int(0.6 * SR)]))
        found.append(j)
        i = j + int(0.25 * SR)
    for k, j in enumerate(found):
        cut(f"{name}{k + 1}", s, (j - int(np.argmax(np.abs(x) > 0.01))) / SR - 0.02, dur, fo=0.06)

os.makedirs(OUT, exist_ok=True)
# campata: cresce (sintetizzata, intonata), si abbatte sul pilone
cut("thud1", 2933, 0.0, 0.5, fo=0.2)          # legno
cut("thud2", 2934, 0.0, 0.5, fo=0.2)
cut("tick", 2568, 0.0, 0.08, fo=0.03)         # cricchetto mentre cresce
cut("pop", 2358, 0.0, 0.45, fo=0.12)          # campata giusta
cut("sparkle", 871, 0.15, 1.1, fo=0.4)        # perfetto (sopra le note)
steps("step", 1274, 2)
# chi attraversa
cut("honk", 717, 0.0, 0.9, fo=0.3)            # la 500 di collaudo
cut("fall", 395, 0.1, 1.2, fo=0.4)            # fischio di caduta
cut("splash", 1311, 0.0, 1.4, fo=0.6)
# satira
cut("shutter", 1133, 0.0, 0.5, fo=0.15)       # selfie del ministro
cut("snip", 2378, 0.0, 0.7, fo=0.2)           # taglio del nastro
cut("applause", 518, 0.0, 3.4, fo=1.2)
cut("fanfare", 2293, 0.0, 3.0, fo=0.9)        # Messina
cut("boom1", 3104, 0.0, 1.6, fo=0.6)          # fuochi
cut("boom2", 2994, 0.0, 1.8, fo=0.6)
cut("flip", "design:glitch-rewind", 0.0, 1.4, fo=0.4)
cut("gameover", "design:trombone-disappoint", 0.0, 2.6, fo=0.6)
cut("click", 2568, 0.0, 0.2, fo=0.06)
# ambiente: mare e gabbiani in loop
cut("amb-sea", 1185, 2.0, 14.0, loop=1.5, peak=-3)

def lufs_gain(path, ch, rate, target=-16.0):
    """Guadagno fisso (dB) per portare il file a `target` LUFS: niente compressione dinamica, il loop resta pari."""
    out = subprocess.run(["ffmpeg", "-v", "info", "-f", "f32le", "-ar", str(rate), "-ac", str(ch), "-i", path,
                          "-af", "ebur128=framelog=quiet", "-f", "null", "-"], capture_output=True, text=True).stderr
    i = float(out.split("Integrated loudness:")[1].split("I:")[1].split("LUFS")[0])
    return target - i

# ---------- easter egg: colonna sonora (oltre 20 punti) ----------
# "2 hours of Salvini che elenca cose lo-fi" (YouTube mNyethAqJzk, Lo-Fi Goliardica; musica di LAKEY INSPIRED).
# Il video è un mix di ~32,5 min ripetuto tre volte; il beat torna ogni 20,5715 s. Si tiene un giro di 6 beat
# (123,43 s) da "Non mi piace San Giovanni" a "viva la libertà e la democrazia": la fine cade nella pausa di sola
# musica e sfuma nell'inizio per 1,5 s, a tempo. Mono 96k, -16 LUFS con guadagno fisso.
def ost():
    A, L, X = 302.4, 6 * 20.5715, 1.5
    raw = os.path.join(RAW, "ost-src.wav")
    if not os.path.exists(raw):
        os.makedirs(RAW, exist_ok=True)
        subprocess.run(["yt-dlp", "-q", "--no-update", "-f", "bestaudio", "--download-sections", "*290-460", "-x",
                        "--audio-format", "wav", "-o", os.path.join(RAW, "ost-src.%(ext)s"),
                        "https://www.youtube.com/watch?v=mNyethAqJzk"], check=True)
    off = 290.0  # ost-src.wav parte da qui
    x = subprocess.run(["ffmpeg", "-v", "error", "-i", raw, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                       capture_output=True, check=True).stdout
    x = np.frombuffer(x, dtype=np.float32)
    a = int((A - off) * SR); n = int(L * SR); c = int(X * SR)
    body = x[a:a + n].copy(); tail = x[a + n:a + n + c]
    w = np.linspace(0, 1, c)
    body[:c] = body[:c] * np.sqrt(w) + tail * np.sqrt(1 - w)
    tmp = os.path.join(OUT, ".ost.f32")
    body.astype(np.float32).tofile(tmp)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", tmp,
                    "-af", f"volume={lufs_gain(tmp, 1, SR):.2f}dB,alimiter=limit=0.89:level=false", "-ar", str(SR), "-codec:a", "libmp3lame", "-b:a", "96k",
                    os.path.join(OUT, "ost.mp3")], check=True)
    os.remove(tmp)
    print(f"ost            {len(body)/SR:5.2f}s  <- YouTube mNyethAqJzk {A}s")

# ---------- tema del gioco (Suno, generato da Davide) ----------
# Il brano dura 95 s; si suona da 0 (intro) e poi in loop tra A e B: 64 battute (68,4 bpm), da capo frase a capo frase,
# trovate per somiglianza spettrale. B si raggiunge già sfumato dentro ciò che precede A (0,6 s), così il salto non
# si sente. A e B vanno anche in src/audio.ts (TEMA_LOOP). Stereo 128k, -16 LUFS con guadagno fisso.
TEMA_A, TEMA_B, TEMA_X = 24.65, 80.6975, 0.6
def tema():
    src = os.path.join(RAW, "tema-suno.mp3")
    if not os.path.exists(src):
        src = os.path.expanduser("~/Downloads/Ponte sullo Stretto.mp3")
    R = 48000
    x = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-ac", "2", "-ar", str(R), "-f", "f32le", "-"],
                       capture_output=True, check=True).stdout
    x = np.frombuffer(x, dtype=np.float32).reshape(-1, 2).copy()
    a, b, c = int(TEMA_A * R), int(TEMA_B * R), int(TEMA_X * R)
    y = x[:b].copy()
    w = np.linspace(0, 1, c)[:, None]
    y[b - c:b] = x[b - c:b] * np.sqrt(1 - w) + x[a - c:a] * np.sqrt(w)
    # coda dopo B = quello che viene dopo A: i decoder mp3 spostano tutto di qualche ms, loopEnd resta dentro il file
    y = np.concatenate([y, x[a:a + int(0.25 * R)]])
    tmp = os.path.join(OUT, ".tema.f32")
    y.astype(np.float32).tofile(tmp)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(R), "-ac", "2", "-i", tmp,
                    "-af", f"volume={lufs_gain(tmp, 2, R):.2f}dB,alimiter=limit=0.89:level=false", "-ar", str(R), "-codec:a", "libmp3lame", "-b:a", "128k",
                    os.path.join(OUT, "tema.mp3")], check=True)
    os.remove(tmp)
    print(f"tema           {len(y)/R:5.2f}s  loop {TEMA_A}-{TEMA_B}")

ost()
tema()
