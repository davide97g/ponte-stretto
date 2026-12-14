# Suoni di Ponte sullo Stretto

Tutti in `public/sfx/`, mono mp3, tagliati e normalizzati da `sfx-src/build.py` (`uv run sfx-src/build.py`: riscarica
le sorgenti in `sfx-src/raw/` se mancano). I colpi brevi sono a pari energia (finestra di 50 ms a -14 dBFS), il loop
del mare a -3 dBFS con la coda sfumata nell'inizio. Campata che cresce, jingle di partenza e note dei perfetti sono
sintetizzati in `src/audio.ts`.

- **Mixkit** (https://mixkit.co/license/#sfxFree): uso commerciale libero, senza attribuzione. Numero = id Mixkit
  (`assets.mixkit.co/active_storage/sfx/<id>`): thud 2933, 2934 · tick/click 2568 · pop 2358 · sparkle 871 ·
  step 1274 · honk 717 · fall 395 · splash 1311 · shutter 1133 · snip 2378 · applause 518 · fanfare 2293 ·
  boom 3104, 2994 · amb-sea 1185.
- **Libreria SFX approvata dei reel** (`design/`, anche questa Mixkit): flip (glitch-rewind), gameover
  (trombone-disappoint).
- **Colonna sonora dell'easter egg** (`ost.mp3`, oltre 20 punti): un giro di 123 s da "2 hours of Salvini che elenca
  cose lo-fi" (YouTube `mNyethAqJzk`, canale Lo-Fi Goliardica, musica di LAKEY INSPIRED), tagliato da `ost()` in
  `build.py`. Nessuna licenza esplicita: scelta di Davide.
- **Tema del gioco** (`tema.mp3`): brano generato da Davide con Suno ("Ponte sullo Stretto", tarantella chiptune),
  sorgente in `sfx-src/raw/tema-suno.mp3` (non versionata; `tema()` in `build.py` ripiega su `~/Downloads`). Intro una
  volta, poi loop di 64 battute 24,65-80,70 s con giuntura sfumata.
