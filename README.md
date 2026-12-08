# XINGO · Begriffe-Bingo

Bingo mit Begriffen statt Zahlen, gespielt in Runden. Alle spielen gleichzeitig im Browser, auch auf dem Handy:
**https://mauricehoefer.github.io/XINGO/**

## Mitspielen

1. Seite öffnen, **Namen eingeben** und *Blatt erstellen*: Du bekommst eine eigene 5×5-Karte mit 24 Begriffen und dem JOKER in der Mitte.
2. Fällt ein Begriff, **Feld antippen**. Die Stempel werden gespeichert, du kannst die Seite also schließen und später weiterspielen.
3. Fünf in einer Reihe, Spalte oder Diagonale ergeben **BINGO!**
4. Dein Blatt findest du jederzeit auf der Startseite unter deinem Namen wieder, auch auf einem anderen Gerät.

Die Namen sind für alle sichtbar. Am besten Vornamen oder Spitznamen benutzen.

## Admin

Oben rechts auf **🔐 Admin** gehen und mit dem Admin-Passwort anmelden.

- **Kategorien für die nächste Runde:** eine pro Zeile, mindestens 24. *Speichern* ändert die laufende Runde **nicht**.
- **Runde beenden & neue Runde starten:** Alle Blätter und Stempel werden gelöscht. Die neue Runde startet mit der Liste
  aus dem Textfeld, und alle legen sich ein neues Blatt an.

## So funktioniert es

```
GitHub Pages (Branch main)        Cloudflare Worker "xingo-api"          Repo, Branch "data"
index.html  ── JSON über fetch ──► prüft Eingaben + Admin-Passwort ───►  kategorie.txt, runde.json,
                                   hält den GitHub-Token geheim           stempel/<id>.json
```

- Die Seite selbst ist eine einzige statische Datei (`index.html`) ohne Bibliotheken.
- Alle Daten liegen im Repo auf dem Branch [`data`](https://github.com/mauricehoefer/XINGO/tree/data). Jede Aktion ist dort ein Commit,
  alte Runden bleiben in der Historie.
- Schreiben darf nur der Worker (`worker/worker.js`): Eine Seite auf GitHub Pages kann keinen Token geheim halten.

## Einrichtung (einmalig)

### 1. GitHub-Token anlegen

GitHub → Settings → Developer settings → **Fine-grained tokens** → *Generate new token*

- Repository access: **Only select repositories** → `XINGO`
- Permissions → Repository permissions → **Contents: Read and write**
- Ablaufdatum setzen. Danach einen neuen Token anlegen und wie unten als Secret eintragen.

### 2. Worker bereitstellen (Cloudflare, kostenlos)

```bash
cd worker
npx wrangler login                     # öffnet den Browser für den Cloudflare-Login
npx wrangler deploy                    # zeigt am Ende die Adresse, z. B. https://xingo-api.<name>.workers.dev
npx wrangler secret put GITHUB_TOKEN   # Token aus Schritt 1 einfügen
npx wrangler secret put ADMIN_PASSWORT # Admin-Passwort festlegen
```

Repo, Branch und erlaubte Seiten-Adressen stehen in `worker/wrangler.toml`.

### 3. Worker-Adresse in die Seite eintragen

In `index.html` bei `// @@API-URL` die Adresse aus Schritt 2 eintragen und nach `main` pushen.

### 4. GitHub Pages einschalten

Repo → Settings → Pages → *Build and deployment*: **Deploy from a branch**, Branch `main`, Ordner `/ (root)`.
Für GitHub Pages im kostenlosen Tarif muss das Repo öffentlich sein.

Der Branch `data` muss existieren, sonst zeigt die Seite „Es läuft gerade keine Runde“.
Fehlt er, legt der Admin ihn mit *Erste Runde starten* an.

## Lokal testen

```bash
# Worker lokal auf Port 8787; Zugangsdaten in worker/.dev.vars (wird nicht eingecheckt):
#   GITHUB_TOKEN=github_pat_…
#   ADMIN_PASSWORT=…
#   BRANCH=data-test          # optional: eigener Test-Branch statt "data"
cd worker && npx wrangler dev

# Seite auf Port 8000 (in einem zweiten Terminal, im Hauptordner)
python3 -m http.server 8000
```

Auf `http://localhost:8000` benutzt die Seite automatisch den lokalen Worker.

## Grenzen

- GitHub erlaubt etwa 80 schreibende Zugriffe pro Minute und 500 pro Stunde. Stempel werden deshalb gebündelt
  gesendet (nach 1,5 s Ruhe). Das reicht für eine Gruppe bis etwa 30 Personen.
  Wird es knapp, speichert die Seite zuerst lokal und sendet automatisch nach.
- Das Admin-Passwort schützt nur die Admin-Funktionen. Ein Blatt kann jede Person öffnen und stempeln, die den Namen kennt.
