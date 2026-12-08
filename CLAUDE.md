# XINGO

## Idee

Bingo-Spiel namens **XINGO** (in der Oberfläche heißt es überall XINGO, nie Bingo) mit **5×5-Karten aus Begriffen** (24 Kategorien + **JOKER** in der Mitte), gespielt als **ein einziges Spiel** (keine Runden) über GitHub Pages
(`https://mauricehoefer.github.io/XINGO/`). **Kein Server, kein Konto, kein Worker.** Alles ist statisch.

- **Startseite:** Name eingeben → neues Blatt (zufällige Karte mit eigenem Seed) **oder** „Weiter mit deinem Blatt“.
- **Mitspielende** stempeln ihr Blatt. Die Stempel liegen in `localStorage` **und im Link** (`#blatt/…`).
- **Fremder Link** (zum Prüfen geschickt, Gerätewechsel): nur ansehen. „Als mein Blatt übernehmen“ macht ihn zum eigenen Blatt.
- **Kein Admin-Bereich auf der Seite.** Der Admin ändert `runde.json` direkt im Repo: `beendet` umschalten
  (gleiche Kategorien, Blätter bleiben gültig) oder Kategorien ändern (neuer Fingerprint → alle Blätter ungültig, neues Spiel).
- **Beendet** (`beendet: true`): Stempeln, neue Blätter und „Übernehmen“ sind gesperrt, Blätter bleiben sichtbar.
- Es gibt **keine** gemeinsame Blattliste, keine Namensprüfung und keine Meldung eines XINGO an andere.
  Das geht ohne Dienst, der Schreibzugriffe annimmt, nicht. Einen solchen Dienst hat der Nutzer bewusst abgelehnt.

## Dateien

```
main (wird von GitHub Pages ausgeliefert)
├── index.html   # die komplette Seite: HTML, CSS und JS in einer Datei
├── runde.json   # das Spiel: { "beendet": false, "kategorien": [...] }
├── .nojekyll    # Pages ohne Jekyll ausliefern
└── README.md    # Spielanleitung + Admin-Ablauf (runde.json bearbeiten)
```

Der frühere Cloudflare Worker (`worker/`) und der Branch `data` gehören zur alten Server-Version (Git-Historie bis `816e48f`).

## `runde.json`

```json
{ "beendet": false, "kategorien": ["Begriff A", "Begriff B", "…"] }
```

- `beendet`: optional, `true`/`false` (fehlt = `false`). Ein altes Feld `runde` wird ignoriert. `kategorien`: Liste von Texten. Sie wird mit `parseCategories(kategorien.join('\n'))` eingelesen
  (Leerzeilen, `#`-Zeilen und Duplikate fallen weg), dann `buildMaster` → `fingerprint`.
- Grenzen: mindestens `SLOTS` (24), höchstens `MASTER_MAX` (500) Kategorien, je höchstens `KAT_MAX_LEN` (200) Zeichen.
- Die Seite lädt sie mit `fetch('runde.json?v=…', {cache:'no-store'})` beim Start, beim Fokus (höchstens alle 5 s) und
  auf dem Blatt jede Minute (`REFRESH_MS`). Ändert sich `fp`, ist das eigene Blatt ungültig. Ändert sich nur `beendet`, wird das Blatt gesperrt/freigegeben.
- **Format nur abwärtskompatibel erweitern.** Ein laufendes Spiel muss nach einem Deploy weiter lesbar sein.

## Blatt-Link (`// @@LINK-START … @@LINK-END`)

```
#blatt/<seed>/<stempel>/<name>      z. B. #blatt/CEG53-0YKJSHT3BC2BYQ7L5/V/Zo%C3%AB
```

- `stempel` = Bitmaske der 24 Kategorie-Felder in Base36 (groß), `0` = keine Stempel. Bit `p < 12 ? p : p - 1`,
  JOKER (Feld 12) fehlt immer und wird beim Einlesen ergänzt.
- `name` mit `encodeURIComponent`. Beim Parsen gehört alles nach dem Stempel-Teil zum Namen.
- Ältere Links `#blatt/<runde>/<seed>/<stempel>/<name>` werden weiter gelesen, die Rundennummer wird übersprungen
  (ein Seed enthält immer `-`, eine Rundennummer nie).
- Beim Stempeln aktualisiert `history.replaceState` die Adresse (kein `hashchange`, kein neuer Verlaufseintrag).
- Alte Links `#blatt/<8 Zeichen>` (Server-Version) führen mit Hinweis zur Startseite.
- **Link-Format nicht brechen.** Verschickte Links müssen gültig bleiben, solange sich die Kategorien nicht ändern.

## Aufbau von `index.html`

| Bereich | Inhalt |
|---|---|
| `<style id="cardCss">` | **Karten-Design**, Größen in `cqw`, skaliert mit der Kartenbreite |
| zweites `<style>` | App-Design: Kopfzeile (nur auf dem Blatt), Startseite, Blatt, Toast, Handy-Layout (`max-width:640px` oder quer mit `max-height:520px`, gleiche Abfrage wie `PHONE_MQ` im JS), Druck. Safe-Areas per `env(safe-area-inset-*)`, feste Grundfarbe `#1d1b3a` auf `html` gegen weiße Ränder auf dem iPhone |
| Markup | Kopfzeile, Ansichten `#vMsg` (Laden/Fehler/alte Kategorienliste), `#vStart`, `#vSheet` |
| `// @@SEED-START … @@SEED-END` | Seed-Mathematik: Parsen, Masterliste, Fingerprint, Rang/Unrang, Inhalts-Hash, Zufall |
| Zustand `S` | `spiel` (aus `runde.json`: `{beendet, kategorien, master, fp}`), offenes `blatt {seed, name, own}`, `card`, `marks`, `wins` |
| `loadSpiel()`/`checkSpiel()`/`katFehler()` | `runde.json` laden und prüfen, wirft `SpielError` mit deutscher Meldung |
| `// @@LINK-START … @@LINK-END` | `marksToCode`, `codeToMarks`, `sheetHash`, `parseSheetHash` |
| Eigenes Blatt | `ownSheet()` (nur gültig bei passendem `fp`), `saveOwn()`, `clearOwn()`, `dropStaleSheet()` |
| Ansichten | `route()` per Hash: `#start` (Standard, auch für alte `#admin`-Links), `#blatt/…`. `S.nav` verwirft verspätete Antworten |
| Blatt | `openSheet()`, `renderSheet()`, `storeMarks()`, `adoptSheet()`, `copyLink()`, `cardMarkup()`, `fitFor()`, `evalWins()`, Konfetti |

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

Beim Anlegen zieht die Seite mit `makeCard(fp, randomPick(pool, SLOTS), master)` aus der **ganzen** Masterliste.

## Speicherorte im Browser

| Schlüssel | Inhalt |
|---|---|
| `localStorage bingo.blatt` | eigenes Blatt `{seed, name, marks:[…], zeit, erstellt, quelle}`, eins je Gerät (altes Feld `runde` wird ignoriert). `zeit` = letzte Änderung, `erstellt` = Anlegen bzw. Übernehmen (bleibt beim selben Seed erhalten, `null` bei Blättern von vor dieser Angabe), `quelle: 'link'` = übernommen |

Die Schlüssel heißen weiter `bingo.*`: Umbenennen würde gespeicherte Blätter verlieren.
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

- **Lokal:** `python3 -m http.server 8000` im Hauptordner → `http://localhost:8000`. Beenden/neue Kategorien: `runde.json` lokal ändern,
  Fenster neu fokussieren (nach > 5 s).
- **Logik ohne Browser:** Die Blöcke `@@SEED` und `@@LINK` aus `index.html` herausschneiden und in Node (≥ 18) per
  `new Function(…)` ausführen. Prüfen: Rundreise `marksToCode`/`codeToMarks`, `sheetHash`/`parseSheetHash` mit Sondernamen,
  `decodeSeed(makeSeed(…))`, Fingerprint der Platzhalterliste in `runde.json` = `CEG53`.
- **Im Browser automatisiert:** Ein Headless-Chromium liegt unter `~/Library/Caches/ms-playwright/chromium_headless_shell-*`.
  Er lässt sich mit `--remote-debugging-port` über das DevTools-Protokoll (Nodes eingebautes `WebSocket`) steuern.
