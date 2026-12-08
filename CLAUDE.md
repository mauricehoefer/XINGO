# Bingo-Kartengenerator

## Idee

Ein Generator für **5×5-Bingokarten mit Begriffen statt Zahlen** (Buzzword- oder Kategorien-Bingo).
Die Begriffe stehen in einer einfachen Textdatei (`kategorie.txt`). Die App würfelt daraus Karten:
24 Felder mit Kategorien und in der Mitte der **JOKER**.

Kernideen:

- **Jede Karte hat einen Seed**, der sie eindeutig beschreibt (z. B. `CEG53-0MALNSD0B8QAUXAB5`).
  Aus dem Seed lässt sich die Karte jederzeit exakt wiederherstellen. Die Zuordnung Seed ↔ Karte ist eineindeutig.
- **Keine Karte wird doppelt vergeben.** Jede gewürfelte oder exportierte Karte kommt ins **Register**.
  Neue Karten werden nur gezogen, wenn ihr Inhalt dort noch nicht vorkommt.
- **Versionierung über die Kategorienliste:** Der erste Teil des Seeds ist ein Fingerprint der `kategorie.txt`.
  Ändert sich die Liste, entsteht eine neue Version. Alte Seeds bleiben über das Register ladbar.
- **Export** vieler neuer Karten als eigenständige HTML-Dateien (anklickbar, druckbar) oder als PNG.
- **Keine Abhängigkeiten, kein Build, kein Server:** eine einzige HTML-Datei, die man direkt im Browser öffnet.

## Dateien

```
test/
├── bingo.html            # die komplette App: HTML, CSS und JS in einer Datei
├── kategorie.txt         # Eingabe: eine Kategorie pro Zeile (mindestens 24)
├── bingo-register.json   # wird von der App geschrieben: alle jemals vergebenen Karten
└── exporte/
    └── JJJJ-MM-TT_hh-mm-ss[_N]/     # ein Ordner pro Export-Lauf
        ├── <SEED>.html | <SEED>.png # eine Karte pro Datei, Dateiname = Seed
        └── seeds.txt                # Kopfzeile + Liste der Seeds dieses Laufs
```

`bingo-register.json` und `exporte/` werden **von der App erzeugt**. Nicht von Hand bearbeiten.
Ausnahme: Register-Dateien zusammenführen geht über „📥 laden“ in der App.

## Bedienung (Kurzfassung)

1. `bingo.html` in Chrome oder Edge öffnen und „📁 Ordner verbinden“ wählen (der Ordner mit `kategorie.txt`).
   Andere Browser: „📄 txt laden“ oder die Datei per Drag & Drop hineinziehen. Der Export kommt dann als ZIP-Download.
2. **Würfeln** (Button oder Leertaste) erzeugt eine neue, noch nie vergebene Karte.
3. In der rechten Spalte lassen sich Kategorien abwählen. Gezogen wird nur aus der Auswahl.
4. Felder anklicken setzt einen Stempel. Eine volle Reihe, Spalte oder Diagonale zeigt „BINGO!“ mit Konfetti.
5. Über das Seed-Feld lässt sich eine bestimmte Karte wieder laden.
6. **Export:** Anzahl und Format (HTML/PNG) wählen. Die Dateien landen in `exporte/<Zeitstempel>/` oder in einem ZIP.

## Aufbau von `bingo.html`

| Bereich | Inhalt |
|---|---|
| `<style id="cardCss">` | **Karten-Design.** Wird 1:1 in jede exportierte HTML-Karte kopiert. Größen in `cqw`, damit die Karte mit ihrer Breite skaliert. |
| zweites `<style>` | App-Design: Layout, Panels, Dialog, Toast, Druckansicht |
| Markup | Kopfzeile, Startbildschirm (`#empty`), linke Spalte (Würfel, Seed, Statistik), Karte (`#stage`), rechte Spalte (Kategorien, Register), Export-Dialog |
| `// @@SEED-START … @@SEED-END` | Seed-Mathematik: Parsen, Masterliste, Fingerprint, Rang/Unrang, Inhalts-Hash, Zufall |
| `// @@ZIP-START … @@ZIP-END` | Minimaler ZIP-Writer (ohne Kompression, mit CRC32) für den Export ohne Ordnerzugriff |
| Zustand `S` | Kategorien, Masterliste, Fingerprint, aktuelle Karte, Markierungen, Ordner-Handle |
| Register | `REG` / `REG_H`, laden, zusammenführen, hinzufügen, speichern |
| Ordnerzugriff | File System Access API. Das Ordner-Handle wird in IndexedDB gespeichert. |
| Darstellung | `cardMarkup()` (gleiches Markup für App und Export), automatische Schriftgröße `fitFor()` |
| Export | `cardHtmlDoc()`, `drawCardCanvas()` (PNG), `runExport()` |
| Start | `bindEvents()`, `init()` |

Die Marker `@@…-START/END` grenzen in sich geschlossene Blöcke ab. Sie bleiben stehen.

## Wie die Seeds funktionieren (die wichtigste Logik)

1. **Einlesen** (`parseCategories`): Leerzeilen und Zeilen mit `#` am Anfang werden ignoriert, Leerraum wird normalisiert (NFC).
   Duplikate (ohne Groß-/Kleinschreibung) fallen weg. Die Kodierung wird erkannt: UTF-8, UTF-16 oder Windows-1252.
2. **Masterliste** (`buildMaster`): Die Kategorien werden **nach Code-Units sortiert** (nicht `localeCompare`).
   So ist das Ergebnis in jedem Browser und jeder Sprache gleich. Die Reihenfolge in der txt spielt deshalb keine Rolle.
3. **Fingerprint** (`fingerprint`): `cyrb53(master.join('\n'))`, in Base36 umgerechnet, die letzten 5 Zeichen, groß geschrieben → z. B. `CEG53`.
4. **Karte** = eine *geordnete* Auswahl von 24 Indizes aus der Masterliste (n Einträge).
   Es gibt n·(n−1)·…·(n−23) mögliche Karten (`fallingFactorial`).
5. **Rang** (`rankPerm`): Die Anordnung wird als Zahl im gemischten Stellenwertsystem kodiert (Lehmer-Code).
   Die Zahl wird als BigInt berechnet, in Base36 umgewandelt und auf eine feste Länge (`rankLength(n, 24)`) mit Nullen aufgefüllt.
   `unrankPerm` ist die Umkehrfunktion.
6. **Seed** = `<Fingerprint>-<Rang>`. Beim Einlesen (`parseSeed`) ist Groß-/Kleinschreibung egal.
   Leerzeichen und eine Endung `.html`/`.png` werden entfernt. Man kann also einen Dateinamen direkt einfügen.
7. **Position auf der Karte:** `texts[0..23]` füllen die Felder 0–24 der Reihe nach und überspringen Feld 12 (`JOKER_POS`).
   Zuordnung: `p < 12 ? p : p - 1`.

Die **Auswahl** in der rechten Spalte schränkt nur ein, aus welchen Kategorien *gezogen* wird.
Der Seed bezieht sich immer auf die vollständige Masterliste. Eine Karte bleibt also gültig, egal was gerade ausgewählt ist.

## Register (Duplikatschutz)

Das Register wird an zwei Orten gespeichert:

- im `localStorage` unter `bingo.register.v1`
- als `bingo-register.json` im verbundenen Ordner (verzögert um 300 ms, Schreibvorgänge laufen nacheinander über `regChain`)

Aufbau:

```json
{
  "version": 1,
  "listen": { "<FP>": ["sortierte", "Masterliste", "…"] },
  "karten": { "<SEED>": { "h": "<Inhalts-Hash>", "art": "wurf|export", "zeit": "JJJJ-MM-TT hh:mm:ss", "ordner": "exporte/…" } }
}
```

- `listen` hält die Masterliste jeder Version fest. Ohne diesen Eintrag lassen sich Seeds alter Versionen nicht mehr dekodieren.
- `h` (`contentHash`) wird aus dem Kartentext berechnet, nicht aus dem Seed. Die Duplikatprüfung erkennt deshalb
  gleiche Karten auch über verschiedene Versionen der txt hinweg.
- Jeder Wurf wird registriert, auch der, der nach dem Laden einer Liste automatisch entsteht. Exporte werden mit `art: "export"` eingetragen.
- Zusammenführen (`regMerge`): Unbekannte Seeds kommen hinzu, `export` hat Vorrang vor `wurf`, unbekannte `listen` werden übernommen.
- `newUniqueCard()` versucht bis zu 10 000 Zufallsziehungen (crypto-Zufall, partieller Fisher-Yates).

## Weitere Speicherorte im Browser

| Schlüssel | Inhalt |
|---|---|
| `localStorage bingo.cats` | zuletzt geladene Kategorien und ihre Herkunft |
| `localStorage bingo.deselected` | abgewählte Kategorien (`catKey`) |
| `localStorage bingo.last` | Seed der zuletzt angezeigten Karte |
| `localStorage bingo.marks` | Stempel je Seed (höchstens 40 Karten) |
| IndexedDB `bingo-generator` / `kv` / `dir` | Ordner-Handle, damit die App nach einem Neustart wieder verbinden kann |

Ist der Ordner verbunden, liest die App `kategorie.txt` neu ein, sobald das Fenster wieder den Fokus bekommt
und die Datei sich geändert hat (`lastModified`).

## Export

- **HTML:** `cardHtmlDoc()` baut eine eigenständige Datei aus dem Inhalt von `#cardCss`, `EXPORT_CSS`, `cardMarkup()`
  und `exportCardScript.toString()`. Diese Datei kann man stempeln, Bingo erkennen lassen und drucken (A4).
- **PNG:** `drawCardCanvas()` zeichnet die Karte **unabhängig vom CSS** direkt auf ein Canvas (1200 px breit).
- **Ziel:** Mit verbundenem Ordner landen die Dateien in `exporte/<Zeitstempel>/`, sonst in `bingo-export_<Zeitstempel>.zip`.
  Das ZIP enthält auch `seeds.txt` und eine Kopie des Registers.
- Pro Lauf sind höchstens 1000 Karten möglich. Exportiert werden nur Karten, die noch nicht im Register stehen
  und auch innerhalb des Laufs nicht doppelt vorkommen.

## Regeln für Änderungen

- **Seed-Kompatibilität nicht brechen.** Die folgenden Teile bestimmen jeden bisher vergebenen Seed:
  - Sortierung der Masterliste
  - `normCat`/`catKey`
  - `cyrb53`
  - Fingerprint-Länge und -Format
  - Rang-Kodierung
  - `SLOTS = 24`
  - `JOKER_POS = 12`

  Wer hier etwas ändert, macht alle Seeds und das Register ungültig. Wenn eine Änderung unumgänglich ist,
  braucht sie ein neues Seed-Format und eine neue Register-Version.
- **`contentHash` nicht ändern.** Sonst erkennt die Duplikatprüfung bestehende Karten nicht mehr.
- **Das Register-Format bleibt abwärtskompatibel.** `regMerge` muss alte Dateien weiterhin einlesen können.
- **Design-Änderungen an der Karte an zwei Stellen nachziehen:** in `#cardCss` (App und HTML-Export) und in `drawCardCanvas()` (PNG).
  Farben stehen dort doppelt (`COLS`, `RAINBOW`).
- **`exportCardScript` muss in sich geschlossen bleiben.** Die Funktion wird als Quelltext in die Exportdateien kopiert.
  Sie darf deshalb keine Variablen oder Hilfsfunktionen von außen verwenden und ist bewusst im ES5-Stil geschrieben.
- **Einzeldatei beibehalten:** keine externen Bibliotheken, keine CDN-Links, kein Build-Schritt.
- **Sprache:** Oberfläche, Code-Kommentare und Meldungen sind auf Deutsch.
- Ordnerzugriff gibt es nur in Chrome/Edge (`showDirectoryPicker`). Der Weg ohne Ordner (Dateiauswahl und ZIP) muss weiter funktionieren.
