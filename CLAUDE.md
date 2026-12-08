# XINGO · Begriffe-Bingo in Runden

## Idee

Bingo mit **5×5-Karten aus Begriffen** (24 Kategorien + **JOKER** in der Mitte), gespielt in **Runden** über GitHub Pages
(`https://mauricehoefer.github.io/XINGO/`). **Kein Server, kein Konto, kein Worker.** Alles ist statisch.

- **Startseite:** Name eingeben → neues Blatt (zufällige Karte mit eigenem Seed) **oder** „Weiter mit deinem Blatt“.
- **Mitspielende** stempeln ihr Blatt. Die Stempel liegen in `localStorage` **und im Link** (`#blatt/…`).
- **Bingo melden** teilt einen Text mit Prüf-Link über `navigator.share` (Fallback: Zwischenablage, dann `prompt`).
- **Fremder Link** (gemeldetes Bingo, Gerätewechsel): nur ansehen. „Als mein Blatt übernehmen“ macht ihn zum eigenen Blatt.
- **Admin** (`#admin`, ohne Passwort) stellt nur eine neue `runde.json` zusammen. Gespeichert wird sie auf github.com
  (Link `RUNDE_EDIT_URL`). Neue Kategorien bedeuten immer eine neue Runde.
- Es gibt **keine** gemeinsame Blattliste, keine Namensprüfung und keine automatische Bingo-Meldung an andere.
  Das geht ohne Dienst, der Schreibzugriffe annimmt, nicht. Einen solchen Dienst hat der Nutzer bewusst abgelehnt.

## Dateien

```
main (wird von GitHub Pages ausgeliefert)
├── index.html   # die komplette Seite: HTML, CSS und JS in einer Datei
├── runde.json   # laufende Runde: { "runde": 1, "kategorien": [...] }
├── .nojekyll    # Pages ohne Jekyll ausliefern
└── README.md    # Spielanleitung + Admin-Ablauf
```

Der frühere Cloudflare Worker (`worker/`) und der Branch `data` gehören zur alten Server-Version (Git-Historie bis `816e48f`).

## `runde.json`

```json
{ "runde": 3, "kategorien": ["Begriff A", "Begriff B", "…"] }
```

- `runde`: ganze Zahl ≥ 1. `kategorien`: Liste von Texten. Sie wird mit `parseCategories(kategorien.join('\n'))` eingelesen
  (Leerzeilen, `#`-Zeilen und Duplikate fallen weg), dann `buildMaster` → `fingerprint`.
- Grenzen: mindestens `SLOTS` (24), höchstens `MASTER_MAX` (500) Kategorien, je höchstens `KAT_MAX_LEN` (200) Zeichen.
- Die Seite lädt sie mit `fetch('runde.json?v=…', {cache:'no-store'})` beim Start, beim Fokus (höchstens alle 5 s) und
  auf dem Blatt jede Minute (`REFRESH_MS`). Ändern sich `runde` oder `fp`, ist das eigene Blatt ungültig.
- **Format nur abwärtskompatibel erweitern.** Eine laufende Runde muss nach einem Deploy weiter lesbar sein.

## Blatt-Link (`// @@LINK-START … @@LINK-END`)

```
#blatt/<runde>/<seed>/<stempel>/<name>      z. B. #blatt/1/CEG53-0YKJSHT3BC2BYQ7L5/V/Zo%C3%AB
```

- `stempel` = Bitmaske der 24 Kategorie-Felder in Base36 (groß), `0` = keine Stempel. Bit `p < 12 ? p : p - 1`,
  JOKER (Feld 12) fehlt immer und wird beim Einlesen ergänzt.
- `name` mit `encodeURIComponent`. Beim Parsen gehört alles nach dem 4. `/` zum Namen.
- Beim Stempeln aktualisiert `history.replaceState` die Adresse (kein `hashchange`, kein neuer Verlaufseintrag).
- Alte Links `#blatt/<8 Zeichen>` (Server-Version) führen mit Hinweis zur Startseite.
- **Link-Format nicht brechen.** Verschickte Links müssen innerhalb einer Runde gültig bleiben.

## Aufbau von `index.html`

| Bereich | Inhalt |
|---|---|
| `<style id="cardCss">` | **Karten-Design**, Größen in `cqw`, skaliert mit der Kartenbreite |
| zweites `<style>` | App-Design: Kopfzeile, Startseite, Blatt, Admin, Toast, Handy-Layout (`max-width:640px`), Druck |
| Markup | Kopfzeile, Ansichten `#vMsg` (Laden/Fehler/andere Runde), `#vStart`, `#vSheet`, `#vAdmin` |
| `// @@REPO` | `REPO` und `RUNDE_EDIT_URL` (GitHub-Bearbeiten-Link für `runde.json`) |
| `// @@SEED-START … @@SEED-END` | Seed-Mathematik: Parsen, Masterliste, Fingerprint, Rang/Unrang, Inhalts-Hash, Zufall |
| Zustand `S` | `spiel` (aus `runde.json`), offenes `blatt {runde, seed, name, own}`, `card`, `marks`, `wins` |
| `loadSpiel()`/`checkSpiel()`/`katFehler()` | `runde.json` laden und prüfen, wirft `SpielError` mit deutscher Meldung |
| `// @@LINK-START … @@LINK-END` | `marksToCode`, `codeToMarks`, `sheetHash`, `parseSheetHash` |
| Eigenes Blatt | `ownSheet()` (nur gültig bei passender `runde` + `fp`), `saveOwn()`, `clearOwn()`, `dropStaleSheet()` |
| Ansichten | `route()` per Hash: `#start` (Standard), `#blatt/…`, `#admin`. `S.nav` verwirft verspätete Antworten |
| Blatt | `openSheet()`, `renderSheet()`, `storeMarks()`, `adoptSheet()`, `copyLink()`, `reportBingo()`, `cardMarkup()`, `fitFor()`, `evalWins()`, Konfetti |
| Admin | `openAdmin()`, `renderKatInfo()` (Zähler, Duplikate, Unterschied zur laufenden Runde), `generateRunde()` |

Die Marker `@@…` bleiben stehen.

## Wie die Seeds funktionieren (die wichtigste Logik)

1. **Einlesen** (`parseCategories`): Leerzeilen und Zeilen mit `#` am Anfang werden ignoriert, Leerraum wird normalisiert (NFC).
   Duplikate (ohne Groß-/Kleinschreibung) fallen weg.
2. **Masterliste** (`buildMaster`): Die Kategorien werden **nach Code-Units sortiert** (nicht `localeCompare`).
   So ist das Ergebnis in jedem Browser und jeder Sprache gleich.
3. **Fingerprint** (`fingerprint`): `cyrb53(master.join('\n'))`, Base36, die letzten 5 Zeichen, groß → z. B. `CEG53`.
4. **Karte** = eine *geordnete* Auswahl von 24 Indizes aus der Masterliste (n Einträge), `fallingFactorial(n, 24)` Möglichkeiten.
5. **Rang** (`rankPerm`): Lehmer-Code als BigInt, Base36, mit Nullen auf `rankLength(n, 24)` aufgefüllt. `unrankPerm` ist die Umkehrung.
6. **Seed** = `<Fingerprint>-<Rang>`. `parseSeed` ignoriert Groß-/Kleinschreibung, Leerzeichen und eine Endung `.html`/`.png`.
7. **Position auf der Karte:** `texts[0..23]` füllen die Felder 0–24 der Reihe nach und überspringen Feld 12 (`JOKER_POS`):
   `p < 12 ? p : p - 1`.

Beim Anlegen zieht die Seite mit `makeCard(fp, randomPick(pool, SLOTS), master)` aus der **ganzen** Masterliste der Runde.

## Speicherorte im Browser

| Schlüssel | Inhalt |
|---|---|
| `localStorage bingo.blatt` | eigenes Blatt `{runde, seed, name, marks:[…], zeit}`, eins je Gerät |

`bingo.pending`, `sessionStorage bingo.admin` und ein altes `bingo.blatt` mit `id` (Server-Version) werden beim Start gelöscht.
Darf der Browser nichts speichern, hält `S.ownMem` das Blatt im Speicher und der Status zeigt „nur im Link gespeichert“.

## Regeln für Änderungen

- **Seed-Kompatibilität nicht brechen.** Diese Teile bestimmen jeden Seed:
  Sortierung der Masterliste, `normCat`/`catKey`, `cyrb53`, Fingerprint-Länge und -Format, Rang-Kodierung, `SLOTS = 24`, `JOKER_POS = 12`.
  Verschickte Links enthalten Seeds. Eine Änderung braucht ein neues Seed- und Link-Format.
- **`contentHash` nicht ändern** (Teil des Seed-Blocks, steckt in `makeCard` als `h`).
- **Kein Server, keine Geheimnisse.** Keine Tokens oder Passwörter in die Seite: Repo und Pages sind öffentlich.
- **Einzeldatei beibehalten:** `index.html` ohne externe Bibliotheken, CDN-Links oder Build-Schritt.
- **Sprache:** Oberfläche, Fehlermeldungen und Code-Kommentare sind auf Deutsch.

## Testen

- **Lokal:** `python3 -m http.server 8000` im Hauptordner → `http://localhost:8000`. Rundenwechsel: `runde.json` lokal ändern,
  Fenster neu fokussieren (nach > 5 s).
- **Logik ohne Browser:** Die Blöcke `@@SEED` und `@@LINK` aus `index.html` herausschneiden und in Node (≥ 18) per
  `new Function(…)` ausführen. Prüfen: Rundreise `marksToCode`/`codeToMarks`, `sheetHash`/`parseSheetHash` mit Sondernamen,
  `decodeSeed(makeSeed(…))`, Fingerprint der Platzhalterliste in `runde.json` = `CEG53`.
- **Im Browser automatisiert:** Ein Headless-Chromium liegt unter `~/Library/Caches/ms-playwright/chromium_headless_shell-*`.
  Er lässt sich mit `--remote-debugging-port` über das DevTools-Protokoll (Nodes eingebautes `WebSocket`) steuern.
