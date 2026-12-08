# XINGO

Wie Bingo, aber mit Begriffen statt Zahlen. Alle spielen gleichzeitig im Browser, auch auf dem Handy:
**https://mauricehoefer.github.io/XINGO/**

Die Seite braucht keinen Server und kein Konto. Sie läuft komplett auf GitHub Pages.

## Mitspielen

1. Seite öffnen, **Namen eingeben** und *Blatt erstellen*: Du bekommst eine eigene 5×5-Karte mit 24 Begriffen und dem JOKER in der Mitte.
2. Fällt ein Begriff, **Feld antippen**. Die Stempel werden auf deinem Gerät gespeichert, du kannst die Seite also schließen und später weiterspielen.
3. Fünf in einer Reihe, Spalte oder Diagonale ergeben **XINGO!** Dann laut rufen. Wer prüfen will, bekommt deinen Link (🔗).
4. **Anderes Gerät?** Auf deinem Blatt **🔗 Link kopieren** und den Link auf dem anderen Gerät öffnen. Dort *Als mein Blatt übernehmen* tippen.

Der Link enthält deine Karte und deine Stempel. Wer ihn öffnet, sieht dein Blatt, kann aber nicht stempeln, solange er es nicht übernimmt.

## Admin: Spiel verwalten

Das Spiel steht in [`runde.json`](runde.json). Geändert wird es direkt im Repo (auf GitHub die Datei bearbeiten und *Commit changes*):

```json
{
  "beendet": false,
  "kategorien": ["Kategorie 1", "Kategorie 2", "…"]
}
```

- **Spiel beenden:** `"beendet": true` setzen. Niemand kann mehr stempeln oder ein neues Blatt anlegen,
  die Blätter bleiben aber sichtbar. Mit `false` läuft das Spiel mit allen bisherigen Stempeln weiter.
- **Kategorien ändern:** Liste bearbeiten (mindestens 24, höchstens 500, je höchstens 200 Zeichen; Duplikate werden ignoriert).
  Geänderte Kategorien starten ein neues Spiel: Alle bisherigen Blätter werden ungültig.

Nach 1–2 Minuten gilt der neue Stand. Wer die Seite offen hat, bekommt einen Hinweis.
Ist die Datei fehlerhaft (z. B. zu wenige Kategorien), zeigt die Seite eine Fehlermeldung statt des Spiels.

## So funktioniert es

```
GitHub Pages (Branch main)
├── index.html   die ganze Seite: HTML, CSS und JS in einer Datei, ohne Bibliotheken
└── runde.json   Kategorien + beendet ja/nein (liest die Seite, ändern nur auf GitHub)

Browser jedes Mitspielers
├── localStorage   eigenes Blatt + Stempel
└── Link           #blatt/<seed>/<stempel>/<name>
```

Jede Karte hat einen **Seed** (z. B. `CEG53-0YKJSHT3BC2BYQ7L5`). Aus Seed und Kategorienliste lässt sich die Karte
jederzeit genau wiederherstellen. Deshalb passt ein ganzes Blatt in einen Link.

## Einrichtung (einmalig)

Repo → Settings → Pages → *Build and deployment*: **Deploy from a branch**, Branch `main`, Ordner `/ (root)`.
Für GitHub Pages im kostenlosen Tarif muss das Repo öffentlich sein.

## Lokal testen

```bash
python3 -m http.server 8000   # im Hauptordner
```

Dann **http://localhost:8000** öffnen. Um Beenden oder neue Kategorien zu testen, `runde.json` lokal ändern und das Fenster neu fokussieren.

## Grenzen

- Es gibt keine gemeinsame Liste der Blätter. Jeder sieht nur sein eigenes Blatt und Links, die ihm geschickt werden.
- Ein XINGO erfahren die anderen nur durch Rufen oder einen geschickten Link.
- Namen werden nicht auf Eindeutigkeit geprüft. Gleiche Karten sind bei zufälliger Auswahl praktisch ausgeschlossen.
- Stempel stehen im Link und lassen sich daher von Hand ändern. Wie beim echten Bingo prüft der Admin, ob die
  gestempelten Begriffe wirklich gefallen sind.
- Wer die Browserdaten löscht und den Link nicht gespeichert hat, verliert sein Blatt.
