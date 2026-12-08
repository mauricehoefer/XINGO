# XINGO · Begriffe-Bingo

Bingo mit Begriffen statt Zahlen, gespielt in Runden. Alle spielen gleichzeitig im Browser, auch auf dem Handy:
**https://mauricehoefer.github.io/XINGO/**

Die Seite braucht keinen Server und kein Konto. Sie läuft komplett auf GitHub Pages.

## Mitspielen

1. Seite öffnen, **Namen eingeben** und *Blatt erstellen*: Du bekommst eine eigene 5×5-Karte mit 24 Begriffen und dem JOKER in der Mitte.
2. Fällt ein Begriff, **Feld antippen**. Die Stempel werden auf deinem Gerät gespeichert, du kannst die Seite also schließen und später weiterspielen.
3. Fünf in einer Reihe, Spalte oder Diagonale ergeben **BINGO!** Dann auf **🎉 Bingo melden** tippen: Das öffnet WhatsApp, Teams, Mail …
   mit einer fertigen Nachricht samt Link, über den man dein Blatt prüfen kann.
4. **Anderes Gerät?** Auf deinem Blatt **🔗 Link kopieren** und den Link auf dem anderen Gerät öffnen. Dort *Als mein Blatt übernehmen* tippen.

Der Link enthält deine Karte und deine Stempel. Wer ihn öffnet, sieht dein Blatt, kann aber nicht stempeln, solange er es nicht übernimmt.

## Admin: neue Runde starten

Die laufende Runde steht in [`runde.json`](runde.json):

```json
{
  "runde": 1,
  "kategorien": ["Kategorie 1", "Kategorie 2", "…"]
}
```

1. Auf der Seite oben rechts **⚙️ Admin** öffnen, die Kategorien eintragen (eine pro Zeile, mindestens 24) und
   *runde.json für Runde N erzeugen* klicken.
2. **📋 Kopieren**, dann **✏️ runde.json bearbeiten** (öffnet GitHub), den ganzen Inhalt ersetzen und *Commit changes* klicken.
3. Nach 1–2 Minuten läuft die neue Runde. Wer die Seite offen hat, bekommt den Hinweis und legt sich ein neues Blatt an.

Ändern kann `runde.json` nur, wer auf GitHub Schreibrechte am Repo hat. Neue Kategorien bedeuten immer eine neue Runde.

## So funktioniert es

```
GitHub Pages (Branch main)
├── index.html   die ganze Seite: HTML, CSS und JS in einer Datei, ohne Bibliotheken
└── runde.json   Rundennummer + Kategorien (liest die Seite, ändern nur auf GitHub)

Browser jedes Mitspielers
├── localStorage   eigenes Blatt + Stempel
└── Link           #blatt/<runde>/<seed>/<stempel>/<name>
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

Dann **http://localhost:8000** öffnen. Um einen Rundenwechsel zu testen, `runde.json` lokal ändern und das Fenster neu fokussieren.

## Grenzen

- Es gibt keine gemeinsame Liste der Blätter. Jeder sieht nur sein eigenes Blatt und Links, die ihm geschickt werden.
- Ein Bingo erfahren die anderen nur über *Bingo melden* (oder durch Rufen).
- Namen werden nicht auf Eindeutigkeit geprüft. Gleiche Karten sind bei zufälliger Auswahl praktisch ausgeschlossen.
- Stempel stehen im Link und lassen sich daher von Hand ändern. Wie beim echten Bingo prüft der Admin, ob die
  gestempelten Begriffe wirklich gefallen sind.
- Wer die Browserdaten löscht und den Link nicht gespeichert hat, verliert sein Blatt.
