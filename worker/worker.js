/* =====================================================================
   XINGO-API · Cloudflare Worker zwischen der Seite (GitHub Pages) und dem Repo
   ---------------------------------------------------------------------
   - Hält den GitHub-Token geheim und prüft das Admin-Passwort serverseitig.
   - Alle Daten liegen als Dateien im Repo, auf dem Branch BRANCH (Standard "data"):
       kategorie.txt        Kategorien für die NÄCHSTE Runde (Admin bearbeitet sie)
       runde.json           aktive Runde: Masterliste, Fingerprint, Blätter-Index
       stempel/<id>.json    Stempel eines Blatts (eine Datei je Blatt)
   - Keine Abhängigkeiten. Die Seed-Mathematik steckt nur in index.html;
     hier werden Format, Fingerprint und Eindeutigkeit geprüft.

   Secrets: GITHUB_TOKEN, ADMIN_PASSWORT
   Vars:    REPO ("besitzer/repo"), BRANCH, ALLOWED_ORIGINS (kommagetrennt)
   ===================================================================== */

const GH_API = 'https://api.github.com';
const SLOTS = 24, JOKER_POS = 12;
const NAME_MAX = 30;          // Zeichen pro Name
const MAX_BLAETTER = 300;     // Blätter pro Runde
const KAT_MAX_BYTES = 20000;  // Größe der kategorie.txt
const KAT_MAX_LEN = 200;      // Zeichen pro Kategorie
const MASTER_MAX = 500;       // Kategorien pro Runde
const BODY_MAX = 64000;       // Größe einer Anfrage

class HttpError extends Error {
  constructor(status, code, meldung, extra) { super(meldung); this.status = status; this.code = code; this.extra = extra; }
}
class Konflikt extends Error {}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const erlaubt = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = { Vary: 'Origin' };
    if (erlaubt.includes(origin)) {
      cors['Access-Control-Allow-Origin'] = origin;
      cors['Access-Control-Allow-Methods'] = 'GET, POST, PUT, OPTIONS';
      cors['Access-Control-Allow-Headers'] = 'Content-Type, X-Admin-Passwort';
      cors['Access-Control-Max-Age'] = '86400';
    }
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      return antwort(200, await route(req, env), cors);
    } catch (e) {
      if (e instanceof HttpError) return antwort(e.status, { fehler: e.code, meldung: e.message, ...(e.extra || {}) }, cors);
      console.error(e);
      return antwort(500, { fehler: 'intern', meldung: 'Interner Fehler. Bitte gleich noch einmal versuchen.' }, cors);
    }
  },
};

function antwort(status, data, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

/* =====================================================================
   Routen
   ===================================================================== */
async function route(req, env) {
  if (!env.REPO || !env.BRANCH) throw new HttpError(500, 'konfig', 'Der Worker ist nicht fertig eingerichtet (REPO/BRANCH fehlen).');
  const pfad = new URL(req.url).pathname.replace(/\/+$/, '') || '/';
  const m = req.method;
  let t;

  if (m === 'GET' && pfad === '/') return { ok: true, dienst: 'xingo-api' };
  if (m === 'GET' && pfad === '/zustand') return zustand(env);
  if (m === 'POST' && pfad === '/blatt') return blattAnlegen(env, await leseBody(req));
  if (m === 'GET' && (t = /^\/blatt\/([a-z0-9]{8})$/.exec(pfad))) return blattLesen(env, t[1]);
  if (m === 'PUT' && (t = /^\/blatt\/([a-z0-9]{8})\/stempel$/.exec(pfad))) return stempelSpeichern(env, t[1], await leseBody(req));

  if (pfad.startsWith('/admin/')) {
    await pruefeAdmin(req, env);
    if (m === 'POST' && pfad === '/admin/login') return { ok: true };
    if (m === 'GET' && pfad === '/admin/kategorien') return kategorienLesen(env);
    if (m === 'PUT' && pfad === '/admin/kategorien') return kategorienSpeichern(env, await leseBody(req));
    if (m === 'POST' && pfad === '/admin/neue-runde') return neueRunde(env, await leseBody(req));
  }
  throw new HttpError(404, 'unbekannt', 'Diese Adresse gibt es nicht.');
}

async function leseBody(req) {
  const text = await req.text();
  if (text.length > BODY_MAX) throw new HttpError(413, 'zu-gross', 'Die Anfrage ist zu groß.');
  try { const o = JSON.parse(text); if (o && typeof o === 'object') return o; } catch { /* unten */ }
  throw new HttpError(400, 'ungueltig', 'Ungültige Anfrage.');
}

async function pruefeAdmin(req, env) {
  if (!env.ADMIN_PASSWORT) throw new HttpError(500, 'konfig', 'Im Worker ist kein Admin-Passwort eingerichtet.');
  // Die Seite schickt das Passwort URL-kodiert (Header dürfen nur ASCII enthalten)
  let pw = req.headers.get('X-Admin-Passwort') || '';
  try { pw = decodeURIComponent(pw); } catch { /* roh vergleichen */ }
  if (!(await gleich(pw, env.ADMIN_PASSWORT))) {
    throw new HttpError(401, 'passwort', 'Falsches Passwort.');
  }
}
/** Vergleich in konstanter Zeit (über SHA-256 beider Werte) */
async function gleich(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}

/* ---------- öffentlich ---------- */
async function zustand(env) {
  const { r } = await rundeLesen(env);
  return {
    runde: r.runde, start: r.start, fp: r.fp, master: r.master,
    blaetter: Object.entries(r.blaetter).map(([id, b]) => ({ id, name: b.name, h: b.h, zeit: b.zeit })),
  };
}

async function blattLesen(env, id) {
  const { r } = await rundeLesen(env);
  const b = r.blaetter[id];
  if (!b) throw new HttpError(410, 'weg', 'Dieses Blatt gibt es nicht mehr. Die Runde ist vorbei.');
  const s = await lesen(env, `stempel/${id}.json`);
  let marks = [JOKER_POS];
  if (s) { try { marks = pruefeMarks(JSON.parse(s.text).marks); } catch { /* Standard behalten */ } }
  return { runde: r.runde, fp: r.fp, master: r.master, id, name: b.name, seed: b.seed, marks };
}

async function blattAnlegen(env, body) {
  const name = normName(body.name);
  if (!name) throw new HttpError(400, 'name', 'Bitte einen Namen eingeben.');
  if ([...name].length > NAME_MAX) throw new HttpError(400, 'name', `Der Name darf höchstens ${NAME_MAX} Zeichen lang sein.`);
  const seed = String(body.seed || ''), h = String(body.h || '');
  if (!/^[0-9A-Z]{5}-[0-9A-Z]{1,60}$/.test(seed) || !/^[0-9a-z]{1,40}$/.test(h)) {
    throw new HttpError(400, 'ungueltig', 'Ungültige Karte.');
  }
  const key = name.toLowerCase();
  return mitWiederholung(async () => {
    const { sha, r } = await rundeLesen(env);
    if (body.runde !== r.runde) throw new HttpError(410, 'runde', 'Inzwischen hat eine neue Runde begonnen.');
    if (!seed.startsWith(r.fp + '-')) throw new HttpError(400, 'ungueltig', 'Die Karte passt nicht zur aktuellen Runde.');
    const liste = Object.entries(r.blaetter);
    const gleicherName = liste.find(([, b]) => b.name.toLowerCase() === key);
    if (gleicherName) throw new HttpError(409, 'name', `„${gleicherName[1].name}“ gibt es in dieser Runde schon.`, { id: gleicherName[0] });
    if (liste.some(([, b]) => b.h === h || b.seed === seed)) throw new HttpError(409, 'karte', 'Diese Karte ist schon vergeben.');
    if (liste.length >= MAX_BLAETTER) throw new HttpError(409, 'voll', `Mehr als ${MAX_BLAETTER} Blätter pro Runde sind nicht möglich.`);
    let id;
    do { id = neueId(); } while (r.blaetter[id]);
    r.blaetter[id] = { name, seed, h, zeit: jetzt() };
    await schreiben(env, 'runde.json', jsonText(r), sha, `Blatt „${name}“ angelegt (Runde ${r.runde})`);
    return { id, name, seed, runde: r.runde };
  });
}

async function stempelSpeichern(env, id, body) {
  let marks;
  try { marks = pruefeMarks(body.marks); } catch { throw new HttpError(400, 'ungueltig', 'Ungültige Stempel.'); }
  return mitWiederholung(async () => {
    const { r } = await rundeLesen(env);
    const b = r.blaetter[id];
    if (body.runde !== r.runde || !b) throw new HttpError(410, 'weg', 'Dieses Blatt gibt es nicht mehr. Die Runde ist vorbei.');
    const pfad = `stempel/${id}.json`, alt = await lesen(env, pfad);
    if (alt) {
      try { if (JSON.parse(alt.text).marks.join() === marks.join()) return { ok: true }; } catch { /* überschreiben */ }
    }
    await schreiben(env, pfad, jsonText({ marks, zeit: jetzt() }), alt && alt.sha, `Stempel: ${b.name} (Runde ${r.runde})`);
    return { ok: true };
  });
}

/* ---------- Admin ---------- */
async function kategorienLesen(env) {
  const f = await lesen(env, 'kategorie.txt');
  return { text: f ? f.text : '' };
}

async function kategorienSpeichern(env, body) {
  const text = pruefeKatText(body.text);
  return mitWiederholung(async () => {
    const alt = await lesen(env, 'kategorie.txt');
    if (alt && alt.text === text) return { ok: true };
    await schreiben(env, 'kategorie.txt', text, alt && alt.sha, 'Kategorien für die nächste Runde geändert');
    return { ok: true };
  });
}

/** Neue Runde: runde.json neu, kategorie.txt speichern, alle Stempel löschen. Ein einziger Commit. */
async function neueRunde(env, body) {
  const text = pruefeKatText(body.text);
  const fp = String(body.fp || '');
  const master = body.master;
  if (!/^[0-9A-Z]{5}$/.test(fp)) throw new HttpError(400, 'ungueltig', 'Ungültiger Fingerprint.');
  if (!Array.isArray(master) || master.length < SLOTS || master.length > MASTER_MAX
    || !master.every(t => typeof t === 'string' && t.trim() && t.length <= KAT_MAX_LEN)
    || new Set(master.map(t => t.toLowerCase())).size !== master.length) {
    throw new HttpError(400, 'ungueltig', `Es werden ${SLOTS} bis ${MASTER_MAX} verschiedene Kategorien mit höchstens ${KAT_MAX_LEN} Zeichen gebraucht.`);
  }
  const branch = encodeURIComponent(env.BRANCH);
  return mitWiederholung(async () => {
    const alt = await lesen(env, 'runde.json');
    let nr = 1;
    if (alt) { try { nr = (Number(JSON.parse(alt.text).runde) || 0) + 1; } catch { /* bleibt 1 */ } }
    const runde = { version: 1, runde: nr, start: jetzt(), fp, master, blaetter: {} };

    let parent = null, baseTree = null, loeschen = [];
    const ref = await gh(env, 'GET', `/git/ref/heads/${branch}`);
    if (ref.status === 200) {
      parent = ref.data.object.sha;
      const c = await ghOk(env, 'GET', `/git/commits/${parent}`);
      baseTree = c.tree.sha;
      const t = await ghOk(env, 'GET', `/git/trees/${baseTree}?recursive=1`);
      loeschen = t.tree.filter(e => e.type === 'blob' && e.path.startsWith('stempel/')).map(e => e.path);
    } else if (ref.status !== 404) {
      throw ghFehler(ref);
    }
    const tree = [
      { path: 'runde.json', mode: '100644', type: 'blob', content: jsonText(runde) },
      { path: 'kategorie.txt', mode: '100644', type: 'blob', content: text },
      ...loeschen.map(path => ({ path, mode: '100644', type: 'blob', sha: null })),
    ];
    const neuerTree = await ghOk(env, 'POST', '/git/trees', baseTree ? { base_tree: baseTree, tree } : { tree });
    const commit = await ghOk(env, 'POST', '/git/commits', {
      message: `Runde ${nr} gestartet (${master.length} Kategorien)`, tree: neuerTree.sha, parents: parent ? [parent] : [],
    });
    const u = parent
      ? await gh(env, 'PATCH', `/git/refs/heads/${branch}`, { sha: commit.sha, force: false })
      : await gh(env, 'POST', '/git/refs', { ref: `refs/heads/${env.BRANCH}`, sha: commit.sha });
    if (u.status === 409 || u.status === 422) throw new Konflikt();
    if (u.status !== 200 && u.status !== 201) throw ghFehler(u);
    return { runde: nr, geloescht: loeschen.length };
  }, 5);
}

/* =====================================================================
   Prüfungen und Hilfen
   ===================================================================== */
/** gleiche Regel wie normCat in index.html, zusätzlich ohne Steuerzeichen */
function normName(s) {
  return String(s == null ? '' : s).normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
}
function pruefeMarks(m) {
  if (!Array.isArray(m) || m.length > 25 || !m.every(p => Number.isInteger(p) && p >= 0 && p < 25)) throw new Error('marks');
  const s = new Set(m); s.add(JOKER_POS);
  return [...s].sort((a, b) => a - b);
}
function pruefeKatText(text) {
  if (typeof text !== 'string') throw new HttpError(400, 'ungueltig', 'Ungültige Kategorienliste.');
  if (new TextEncoder().encode(text).length > KAT_MAX_BYTES) throw new HttpError(413, 'zu-gross', 'Die Kategorienliste ist zu lang.');
  const t = text.replace(/\r\n?/g, '\n');
  return t.endsWith('\n') || !t ? t : t + '\n';
}
function neueId() {
  const a = crypto.getRandomValues(new Uint8Array(8));
  return [...a].map(b => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');
}
function jetzt() { return new Date().toISOString().replace(/\.\d+Z$/, 'Z'); }
function jsonText(o) { return JSON.stringify(o, null, 1) + '\n'; }
const pause = ms => new Promise(r => setTimeout(r, ms));

/** Lesen-Ändern-Schreiben wiederholen, wenn jemand gleichzeitig auf den Branch geschrieben hat.
    Zufällige Wartezeit verteilt gleichzeitige Anfragen. Versuche begrenzt wegen des Subrequest-Limits (50). */
async function mitWiederholung(fn, versuche = 8) {
  for (let i = 0; i < versuche; i++) {
    try { return await fn(); }
    catch (e) { if (!(e instanceof Konflikt)) throw e; await pause(200 * (i + 1) + Math.random() * 400 * (i + 1)); }
  }
  throw new HttpError(503, 'beschaeftigt', 'Gerade ist viel los. Bitte gleich noch einmal versuchen.');
}

async function rundeLesen(env) {
  const f = await lesen(env, 'runde.json');
  if (!f) throw new HttpError(503, 'keine-runde', 'Es läuft gerade keine Runde. Der Admin muss zuerst eine Runde starten.');
  let r;
  try { r = JSON.parse(f.text); } catch { throw new HttpError(500, 'kaputt', 'runde.json ist beschädigt.'); }
  if (!r || !Array.isArray(r.master) || !r.blaetter) throw new HttpError(500, 'kaputt', 'runde.json ist beschädigt.');
  return { sha: f.sha, r };
}

/* =====================================================================
   GitHub-API
   ===================================================================== */
async function gh(env, method, pfad, body) {
  const headers = {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'xingo-api',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(`${GH_API}/repos/${env.REPO}${pfad}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* kein JSON */ }
  return { status: r.status, data };
}
async function ghOk(env, method, pfad, body) {
  const r = await gh(env, method, pfad, body);
  if (r.status < 200 || r.status > 299) throw ghFehler(r);
  return r.data;
}
function ghFehler(r) {
  const msg = String((r.data && r.data.message) || '');
  if (r.status === 401) return new HttpError(500, 'token', 'Der GitHub-Token ist ungültig oder abgelaufen.');
  if (r.status === 429 || (r.status === 403 && /rate limit/i.test(msg))) {
    return new HttpError(503, 'beschaeftigt', 'GitHub bremst gerade. Bitte gleich noch einmal versuchen.');
  }
  if (r.status === 403) return new HttpError(500, 'token', 'Der GitHub-Token hat keine Schreibrechte für das Repo.');
  return new HttpError(502, 'github', `GitHub-Fehler ${r.status}${msg ? ': ' + msg : ''}`);
}

async function lesen(env, pfad) {
  const r = await gh(env, 'GET', `/contents/${pfad}?ref=${encodeURIComponent(env.BRANCH)}`);
  if (r.status === 404) return null;
  if (r.status !== 200) throw ghFehler(r);
  return { sha: r.data.sha, text: vonBase64(r.data.content || '') };
}
async function schreiben(env, pfad, text, sha, nachricht) {
  const body = { message: nachricht, content: zuBase64(text), branch: env.BRANCH };
  if (sha) body.sha = sha;
  const r = await gh(env, 'PUT', `/contents/${pfad}`, body);
  if (r.status === 200 || r.status === 201) return;
  // 409: jemand war schneller · 422 mit "sha": Datei inzwischen angelegt
  if (r.status === 409 || (r.status === 422 && /sha/i.test(String(r.data && r.data.message)))) throw new Konflikt();
  throw ghFehler(r);
}

function zuBase64(text) {
  const b = new TextEncoder().encode(text);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
function vonBase64(b64) {
  const bin = atob(String(b64).replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
