# XINGO · Begriffe-Bingo in Runden

## Idee

Bingo mit **5×5-Karten aus Begriffen** (24 Kategorien + **JOKER** in der Mitte), gespielt in **Runden** über GitHub Pages
(`https://mauricehoefer.github.io/XINGO/`).

- **Startseite:** Name eingeben → neues Blatt (neue Karte mit eigenem Seed) **oder** ein bestehendes Blatt per Name wählen.
- **Mitspielende** stempeln ihr Blatt. Die Stempel werden gespeichert. Kein Neu-Würfeln, kein Export.
- **Admin** (Passwort, nur im Worker gespeichert) pflegt die Kategorien. Änderungen gelten **erst ab der nächsten Runde**.
  *Neue Runde starten* = Runde vorbei: alle Blätter und Stempel werden gelöscht, Namen sind wieder frei.
- **Alle Daten liegen im Repo** (Branch `data`). Geschrieben wird nur über einen **Cloudflare Worker**, der den GitHub-Token hält.
- Innerhalb einer Runde gibt es keine zwei Blätter mit gleichem Namen (ohne Groß/Klein) oder gleichem Karteninhalt.

## Dateien

```
main (wird von GitHub Pages ausgeliefert)
├── index.html          # die komplette Seite: HTML, CSS und JS in einer Datei
├── worker/
│   ├── worker.js       # Cloudflare Worker "xingo-api", ohne Abhängigkeiten
│   └── wrangler.toml   # Name, REPO, BRANCH, ALLOWED_ORIGINS (Secrets NICHT hier)
├── .nojekyll           # Pages ohne Jekyll ausliefern
└── README.md           # Spielanleitung + Einrichtung

data (verwaister Branch, wird nur vom Worker beschrieben)
├── kategorie.txt       # Kategorien für die NÄCHSTE Runde
├── runde.json          # laufende Runde + Blätter-Index
├── stempel/<id>.json   # Stempel je Blatt
└── LIESMICH.md
```

Das Admin-Passwort und der Token stehen **nirgends im Repo** (Repo und Pages sind öffentlich).
Sie sind Worker-Secrets (`ADMIN_PASSWORT`, `GITHUB_TOKEN`), lokal in `worker/.dev.vars` (gitignored).

## Datenformat (Branch `data`)

```json
// runde.json
{ "version": 1, "runde": 3, "start": "2026-12-08T10:00:00Z", "fp": "CEG53", "master": ["sortierte", "Masterliste"],
  "blaetter": { "<id>": { "name": "Anna", "seed": "CEG53-…", "h": "<contentHash>", "zeit": "…" } } }
// stempel/<id>.json
{ "marks": [0, 6, 12], "zeit": "…" }
```

- `master`/`fp` werden beim Rundenstart eingefroren. Seeds einer Runde bleiben dekodierbar, auch wenn `kategorie.txt` schon geändert ist.
- `id` = 8 Zeichen `[a-z0-9]`, vom Worker zufällig vergeben. Der Name ist nur ein Wert, kein Dateiname.
- Eine Stempel-Datei je Blatt, damit gleichzeitiges Stempeln verschiedener Personen nicht dieselbe Datei trifft.

## Worker-API (`worker/worker.js`)

| Route | Wer | Wirkung |
|---|---|---|
| `GET /zustand` | alle | Runde, Start, `fp`, `master`, Blätter `{id, name, h, zeit}` |
| `GET /blatt/:id` | alle | Blatt inkl. `master`, `seed`, `marks`; `410`, wenn es nicht (mehr) existiert |
| `POST /blatt` `{runde, name, seed, h}` | alle | Blatt anlegen. `409 name` (mit `id`) / `409 karte` / `410 runde` |
| `PUT /blatt/:id/stempel` `{runde, marks}` | alle | Stempel speichern (gleiche Stempel → kein Commit) |
| `POST /admin/login` | Admin | Passwort prüfen |
| `GET` / `PUT /admin/kategorien` `{text}` | Admin | `kategorie.txt` lesen/schreiben |
| `POST /admin/neue-runde` `{text, fp, master}` | Admin | **ein** Commit (Git-Data-API): `runde.json` neu, `kategorie.txt`, alle `stempel/*` löschen. Legt den Branch an, falls er fehlt |

- Admin-Routen erwarten den Header `X-Admin-Passwort` (URL-kodiert). Vergleich in konstanter Zeit.
- Fehler kommen als `{ fehler: "<code>", meldung: "<deutscher Text>" }`. Die Seite zeigt `meldung` an.
- Schreiben = Lesen-Ändern-Schreiben mit `sha`. Bei `409`/`422` (jemand war schneller, auch auf anderen Dateien desselben Branches)
  wiederholt `mitWiederholung()` mit zufälliger Wartezeit. Danach `503 beschaeftigt`; die Seite versucht es dann selbst erneut.
- Die **Seed-Mathematik steckt nur in `index.html`**. Der Worker prüft Format, Fingerprint und Eindeutigkeit, dekodiert aber nicht.
  `normName()` im Worker entspricht `normCat()` in der Seite.
- CORS nur für `ALLOWED_ORIGINS`. Neue Origins (z. B. eigene Domain) dort eintragen.

## Aufbau von `index.html`

| Bereich | Inhalt |
|---|---|
| `<style id="cardCss">` | **Karten-Design**, Größen in `cqw`, skaliert mit der Kartenbreite |
| zweites `<style>` | App-Design: Kopfzeile, Startseite, Blatt, Admin, Toast, Handy-Layout (`max-width:640px`) |
| Markup | Kopfzeile, Ansichten `#vMsg` (Laden/Fehler), `#vStart`, `#vSheet`, `#vAdmin` |
| `// @@API-URL` | Adresse des Workers. Auf `localhost`/`127.0.0.1` automatisch `http://<host>:8787` |
| `// @@SEED-START … @@SEED-END` | Seed-Mathematik: Parsen, Masterliste, Fingerprint, Rang/Unrang, Inhalts-Hash, Zufall |
| Zustand `S` | Runde (`zustand`), offenes Blatt, Karte, Stempel, Admin-Passwort (sessionStorage) |
| `api()` | `fetch` zum Worker, wirft `ApiError` mit `status`, `code`, deutscher Meldung |
| Ansichten | `route()` per Hash: `#start` (Standard), `#blatt/<id>`, `#admin`. `S.nav` verwirft verspätete Antworten |
| Blatt | `openSheet()`, `cardMarkup()`, `fitFor()`, `evalWins()`, Konfetti |
| Stempel speichern | `queueMarks()` → `localStorage bingo.pending` → `saveNow()` nach 1,5 s Ruhe; Retry 5/15/30 s, bei `503` nach 2–6 s |
| Admin | `openAdmin()`, `renderKatInfo()` (Zähler, Duplikate, Unterschied zur laufenden Runde), `saveKat()`, `newRound()` |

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

Beim Anlegen zieht die Seite mit `newUniqueCard(fp, master, used)` aus der **ganzen** Masterliste der Runde,
bis der `contentHash` in der Runde noch nicht vorkommt. Der Worker prüft das noch einmal atomar.

## Weitere Speicherorte im Browser

| Schlüssel | Inhalt |
|---|---|
| `localStorage bingo.blatt` | zuletzt geöffnetes Blatt `{runde, id, name}` → „Weiter mit …“ auf der Startseite |
| `localStorage bingo.pending` | noch nicht gesendete Stempel `{"<runde>/<id>": [marks]}` |
| `sessionStorage bingo.admin` | Admin-Passwort für die laufende Sitzung |

## Regeln für Änderungen

- **Seed-Kompatibilität nicht brechen.** Diese Teile bestimmen jeden Seed:
  Sortierung der Masterliste, `normCat`/`catKey`, `cyrb53`, Fingerprint-Länge und -Format, Rang-Kodierung, `SLOTS = 24`, `JOKER_POS = 12`.
  Laufende Runden speichern Seeds. Eine Änderung braucht ein neues Seed-Format und eine neue `runde.json`-Version.
- **`contentHash` nicht ändern.** Sonst greift die Duplikatprüfung innerhalb einer Runde nicht mehr.
- **Grenzen an beiden Stellen gleich halten:** `NAME_MAX`, `KAT_MAX_LEN`, `MASTER_MAX` stehen in `index.html` und `worker/worker.js`.
- **Format von `runde.json`/`stempel/*.json` nur abwärtskompatibel erweitern.** Eine laufende Runde muss nach einem Deploy weiter lesbar sein.
- **Keine Geheimnisse ins Repo.** Passwort und Token nur als Worker-Secrets bzw. in `worker/.dev.vars`.
- **Schreibzugriffe sparsam halten:** GitHub erlaubt ca. 80 schreibende Aufrufe pro Minute und 500 pro Stunde. Stempel bleiben gebündelt.
  Neue Funktionen nicht pro Klick committen lassen.
- **Cloudflare-Free-Plan:** höchstens 50 Subrequests pro Anfrage. Deshalb sind die Versuche in `mitWiederholung` begrenzt,
  und es gibt keine Schleifen über alle Stempel-Dateien.
- **Einzeldatei beibehalten:** `index.html` ohne externe Bibliotheken, CDN-Links oder Build-Schritt. Der Worker ebenfalls ohne Abhängigkeiten.
- **Sprache:** Oberfläche, Fehlermeldungen, Commit-Nachrichten des Workers und Code-Kommentare sind auf Deutsch.

## Testen

- **Lokal mit echtem GitHub:** `cd worker && npx wrangler dev` (Zugangsdaten in `.dev.vars`, am besten `BRANCH=data-test`),
  dazu `python3 -m http.server 8000` im Hauptordner → `http://localhost:8000`.
- **Ohne Zugangsdaten:** `worker.js` lässt sich in Node (≥ 18) importieren. `globalThis.fetch` für `api.github.com` durch einen
  In-Memory-Nachbau der Contents- und Git-Data-Endpunkte ersetzen und `worker.fetch(new Request(…), env)` aufrufen.
