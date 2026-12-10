# Ponte sullo Stretto

Si costruisce il Ponte sullo Stretto di Messina, un pilone alla volta. Tieni premuto: la campata cresce in verticale;
lascia: cade verso il pilone dopo. Giusta, l'operaio (o l'ingegnere, o la 500 di collaudo, o il ministro in persona)
attraversa; corta o lunga, tutti in mare. Al centro del pilone (il segno rosso) è "perfetto": bonus e combo.
Piloni sempre più stretti e lontani, il contatore dei miliardi spesi che non si ferma mai, le ultim'ore dal cantiere;
il giorno diventa tramonto e poi notte avvicinandosi a Messina, e dopo 30 piloni si arriva in Sicilia: festa, fuochi,
ricorso al TAR... e si riparte dalla prima pietra (fine lavori +7 anni a ogni giro). Classifica online con i nick veri.

Punteggio: piloni costruiti + bonus dei "perfetto" (+1, +2, ... fino a +5 di fila).

Ispirato a Stick Hero (2014, Ketchapp).

## Satira

Satira politica sul governo e sui populismi italiani (c'è il diritto di satira). Bersagli: i politici e la loro
propaganda, mai i cittadini, mai i migranti.

- **Salveenee**, il ministro: barba, felpa, rosario, selfie, mojito. Ogni 5 piloni taglia il nastro (`INAUGURATO! (n. 7)`),
  si fa un selfie sui "perfetto", a 8 e 21 piloni attraversa lui come **passeggero d'onore**, al game over twitta.
- **Il Generale** e il **mondo al contrario**: al pilone 13 ribalta lo schermo per 3 piloni (si gioca a testa in giù)
  e fa pubblicità al suo libro.
- **Blocco navale**: la motovedetta insegue... un pedalò. Salveenee col binocolo: "FERMATE QUEL PEDALÒ!".
- **Papeete**: il fenicottero gonfiabile col mojito passa sullo Stretto.
- Il traghetto che fa la "fermata del ministro", l'aereo col banner di propaganda, le ultim'ore del ticker,
  il cartello "FINE LAVORI 2032\* (\*dal 2012)", i titoli del game over ("FONDI DIROTTATI", ...). Testi in `src/text.ts`.

## Comandi

```sh
bun run dev   # build + http://localhost:5451
```

Tieni premuto spazio (o ↑, Invio, il mouse) e lascia, Esc torna al menu, M audio.
Sul telefono: tieni premuto ovunque sullo schermo e lascia.

Parametri URL: `?mute` senza audio, `?touch` interfaccia da telefono, `?test` abilita `window.__ponteSkip(n)`
(salta a n piloni costruiti). `window.__ponte()` restituisce lo stato (state, phase, score, built, combo, need, speed,
spent, kind, upside, lap, prog).

Test e immagini (headless e muti, con un server che serve `dist/`; default :5451, altrimenti `PONTE_URL=...`):

- `node itch/bot.mjs [piloni]`: gioca davvero (Perfetto, passeggero d'onore, mondo al contrario, Messina), cade
  apposta, riprova; esce con errore se ci sono errori in console. Catture in `itch/out/bot/`.
- `node itch/shots.mjs`: copertina `itch/cover.png` (630x500) e screenshot in `itch/out/screenshots/`.

## Grafica

Pixel art generata con Codex (image_gen) e impacchettata in un unico atlante; il gioco disegna su un canvas a bassa
risoluzione ingrandito di un fattore intero (nearest).

- `concept/STYLE.md` stile, `concept/out/` concept approvati, `concept/prompts/` i prompt (`concept/prompts/run.sh a-operaio`
  rigenera un foglio in `concept/gen/`).
- `tools/pack.py` ritaglia i fogli di `concept/gen/` (sfondo magenta), riduce, palette a 64 colori, contorno, e scrive
  `public/atlas.png` + `src/atlas.json`:
  `uv run -q --with pillow --with numpy --with scipy python tools/pack.py [--preview]`.
- `tools/font.py` rasterizza Jersey 10 (OFL, `tools/fonts/`) in `public/font.png` + `src/font.json`.
- Piloni, mare, cielo, nuvole e fuochi sono disegnati da codice (`src/main.ts`); `src/gfx.ts` atlante, testo, 9-slice.
