'use strict';
/*
 * Team-Synchronisierung über GitHub.
 * Die gemeinsamen Daten liegen als JSON-Datei in einem Repository (eigener Branch).
 * Jede Person verbindet sich mit einem eigenen GitHub-Token. Gleichzeitige Änderungen
 * werden eintragsweise zusammengeführt: Pro Eintrag gewinnt die neueste Änderung,
 * Löschungen werden über "deleted" weitergegeben.
 * Nutzt aus app.js: state, normalize, persist, render, snapshot, $, COLLECTIONS.
 */
(function () {
  const cfg = window.PLANNER_CONFIG || {};
  const API = (cfg.githubApi || 'https://api.github.com').replace(/\/$/, '');
  const OWNER = cfg.githubOwner;
  const REPO = cfg.githubRepo;
  const BRANCH = cfg.dataBranch || 'planner-data';
  const PATH = cfg.dataPath || 'team-daten.json';
  const TARGET = `${OWNER}/${REPO}/${BRANCH}/${PATH}`;
  const TOKEN_KEY = 'studienplaner-gh-token';
  const TARGET_KEY = 'studienplaner-sync-target';
  const POLL_MS = 20000;
  const TOMBSTONE_DAYS = 90;

  const s = {
    token: null, login: null,
    busy: false, again: false, timer: null,
    etag: null, sha: null, remote: null, // zuletzt bekannter Stand auf GitHub
    lastSync: null,
  };

  const enabled = () => Boolean(OWNER && REPO);
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* ignorieren */ } },
  };

  /* ---------- Anzeige ---------- */
  let statusText = '';
  let statusKind = '';
  function setStatus(text, kind = '') { statusText = text; statusKind = kind; updateUI(); }

  function updateUI() {
    const btn = $('#btn-sync');
    $('#footer-note').textContent = s.login
      ? `Team-Modus: Deine Änderungen werden automatisch in ${OWNER}/${REPO} gespeichert und mit allen geteilt.`
      : enabled()
        ? 'Nicht mit dem Team verbunden: Diese Daten sind nur in diesem Browser. Oben rechts „Team verbinden“, um die gemeinsamen Daten zu sehen.'
        : 'Alle Daten bleiben lokal in deinem Browser. Mit „Export“ kannst du sie sichern.';
    if (!enabled()) { btn.hidden = true; return; }
    btn.hidden = false;
    btn.className = `btn ghost sync ${s.login ? statusKind : ''}`;
    btn.textContent = s.login ? `☁ ${statusText || 'Team synchron'}` : '☁ Team verbinden';
    btn.title = s.login ? `Verbunden als @${s.login} mit ${OWNER}/${REPO}` : 'Mit den gemeinsamen Team-Daten verbinden';
    $('#sync-logged-out').hidden = Boolean(s.login);
    $('#sync-logged-in').hidden = !s.login;
    $('#sync-repo').textContent = `${OWNER}/${REPO}`;
    if (s.login) $('#sync-user').textContent = `@${s.login}`;
    $('#sync-last').textContent = s.lastSync
      ? `Zuletzt abgeglichen: ${s.lastSync.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}.`
      : '';
  }

  function dialogMsg(text, kind = '') {
    const m = $('#sync-msg');
    m.textContent = text;
    m.className = `small ${kind}`;
  }

  /* ---------- GitHub-API ---------- */
  class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

  // Fehler mit Angabe des Schritts und der Antwort von GitHub
  async function httpError(res, step) {
    let detail = '';
    try { detail = (await res.json()).message || ''; } catch (e) { /* keine JSON-Antwort */ }
    return new HttpError(res.status, `${step}: GitHub antwortet mit ${res.status}${detail ? ` („${detail}“)` : ''}`);
  }
  let lastError = '';

  async function gh(path, opts = {}) {
    const res = await fetch(API + path, {
      ...opts,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${s.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(opts.body ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.headers || {}),
      },
    });
    return res;
  }

  async function ghJson(path, opts, step = 'Anfrage') {
    const res = await gh(path, opts);
    if (!res.ok) throw await httpError(res, step);
    return res.json();
  }

  function b64encode(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function b64decode(b64) {
    const bin = atob(b64.replace(/\s/g, ''));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  }

  const contentsPath = () => `/repos/${OWNER}/${REPO}/contents/${PATH.split('/').map(encodeURIComponent).join('/')}`;

  // Liefert die Team-Daten auf GitHub oder null, wenn es sie noch nicht gibt.
  async function fetchRemote() {
    const res = await gh(`${contentsPath()}?ref=${encodeURIComponent(BRANCH)}`, {
      headers: s.etag ? { 'If-None-Match': s.etag } : {},
    });
    if (res.status === 304) return s.remote; // unverändert (zählt nicht gegen das API-Limit)
    if (res.status === 404) { s.etag = null; s.sha = null; s.remote = null; return null; }
    if (!res.ok) throw await httpError(res, 'Team-Daten lesen');
    const item = await res.json();
    s.etag = res.headers.get('ETag');
    s.sha = item.sha;
    s.remote = normalize(JSON.parse(b64decode(item.content || '')));
    return s.remote;
  }

  async function ensureBranch() {
    const repo = await ghJson(`/repos/${OWNER}/${REPO}`, undefined, 'Repository lesen');
    try {
      await ghJson(`/repos/${OWNER}/${REPO}/git/ref/heads/${encodeURIComponent(BRANCH)}`, undefined, 'Branch prüfen');
      return; // existiert schon
    } catch (e) { if (e.status !== 404) throw e; }
    const base = await ghJson(`/repos/${OWNER}/${REPO}/git/ref/heads/${encodeURIComponent(repo.default_branch)}`, undefined, 'Haupt-Branch lesen');
    await ghJson(`/repos/${OWNER}/${REPO}/git/refs`, {
      method: 'POST',
      body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha: base.object.sha }),
    }, `Branch „${BRANCH}“ anlegen`);
  }

  // Schreibt die Daten. Gibt false zurück, wenn inzwischen jemand anderes gespeichert hat.
  async function writeRemote(data) {
    const body = {
      message: `Planer: Änderungen von @${s.login}`,
      content: b64encode(JSON.stringify(shared(data), null, 1)),
      branch: BRANCH,
      ...(s.sha ? { sha: s.sha } : {}),
    };
    let res = await gh(contentsPath(), { method: 'PUT', body: JSON.stringify(body) });
    if (res.status === 404 && !s.sha) { // Branch fehlt noch
      await ensureBranch();
      res = await gh(contentsPath(), { method: 'PUT', body: JSON.stringify(body) });
    }
    if (res.status === 409 || res.status === 422) return false; // Konflikt: neu laden und zusammenführen
    if (!res.ok) throw await httpError(res, 'Team-Daten speichern');
    const out = await res.json();
    s.sha = out.content.sha;
    s.etag = null;
    s.remote = normalize(snapshot(shared(data))); // Kopie, damit spätere lokale Änderungen sie nicht mitverändern
    return true;
  }

  /* ---------- Zusammenführen ---------- */
  // Nur diese Felder werden geteilt (Design und lokale Zeitstempel bleiben pro Gerät)
  function shared(d) {
    const out = { goalHours: d.goalHours, goalU: d.goalU || 0, deleted: d.deleted || {} };
    for (const k of COLLECTIONS) out[k] = d[k];
    return out;
  }

  // Reihenfolge-unabhängige Darstellung zum Vergleichen
  function canonical(d) {
    const sh = shared(d);
    const out = { goalHours: sh.goalHours, goalU: sh.goalU, deleted: Object.keys(sh.deleted).sort().map((k) => [k, sh.deleted[k]]) };
    for (const k of COLLECTIONS) out[k] = sh[k].slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return JSON.stringify(out);
  }

  function merge(local, remote) {
    const out = { ...local };
    const deleted = { ...(local.deleted || {}) };
    for (const [id, t] of Object.entries(remote.deleted || {})) deleted[id] = Math.max(deleted[id] || 0, t);
    // Alte Lösch-Vermerke aufräumen
    const cutoff = Date.now() - TOMBSTONE_DAYS * 86400000;
    for (const id of Object.keys(deleted)) if (deleted[id] < cutoff) delete deleted[id];

    for (const k of COLLECTIONS) {
      const map = new Map();
      for (const item of [...local[k], ...remote[k]]) {
        const cur = map.get(item.id);
        if (!cur || (item.u || 0) > (cur.u || 0)) map.set(item.id, item);
      }
      out[k] = [...map.values()].filter((item) => !(deleted[item.id] >= (item.u || 0)));
    }
    if ((remote.goalU || 0) > (local.goalU || 0)) { out.goalHours = remote.goalHours; out.goalU = remote.goalU; }
    out.deleted = deleted;
    return out;
  }

  function applyLocal(data) {
    const theme = state.theme;
    const touched = state.updatedAt;
    state = normalize({ ...snapshot(data), theme, updatedAt: touched || Date.now() });
    persist();
    render();
  }

  /* ---------- Abgleich ---------- */
  async function syncNow() {
    if (!s.login) return;
    if (s.busy) { s.again = true; return; }
    s.busy = true;
    setStatus('Gleicht ab …', 'busy');
    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        let remote = await fetchRemote();

        // Erstes Verbinden auf diesem Gerät
        if (ls.get(TARGET_KEY) !== TARGET) {
          const untouched = !(state.updatedAt > 0);
          if (remote) {
            const keepLocal = !untouched && confirm(
              'Es gibt bereits gemeinsame Team-Daten.\n\n' +
              'OK = deine bisherigen Einträge von diesem Gerät zusätzlich ins Team übernehmen\n' +
              'Abbrechen = nur die Team-Daten anzeigen (deine lokalen Einträge werden verworfen)');
            if (!keepLocal) applyLocal(remote);
          } else if (untouched && !confirm('Die Team-Daten sind noch leer.\n\nOK = mit den Beispieldaten starten\nAbbrechen = leer starten')) {
            applyLocal(normalize({ goalHours: state.goalHours }));
          }
          ls.set(TARGET_KEY, TARGET);
        }

        const merged = remote ? merge(state, remote) : state;
        if (canonical(merged) !== canonical(state)) applyLocal(merged);
        if (remote && canonical(merged) === canonical(remote)) break; // alles gleich

        if (await writeRemote(state)) break;
        s.etag = null; // Konflikt: jemand war schneller – neu laden und erneut zusammenführen
      }
      s.lastSync = new Date();
      lastError = '';
      setStatus('Team synchron', 'ok');
    } catch (e) {
      console.warn('Team-Sync fehlgeschlagen:', e);
      lastError = e.status === 403 || e.status === 404
        ? `${e.message}\n\nMeist fehlt dem Token das Recht „Contents: Read and write“ für ${OWNER}/${REPO}. Token auf GitHub bearbeiten, Recht setzen, dann „Jetzt synchronisieren“.`
        : e.message || String(e);
      if (e.status === 401) { setStatus('Token ungültig', 'err'); }
      else if (e.status === 403 || e.status === 404) { setStatus('Kein Zugriff', 'err'); }
      else setStatus('Offline – nur lokal', 'err');
      if ($('#sync-dialog').open) dialogMsg(lastError, 'err');
    } finally {
      s.busy = false;
    }
    if (s.again) { s.again = false; syncNow(); }
  }

  function schedulePush() {
    if (!s.login) return;
    clearTimeout(s.timer);
    setStatus('Speichert …', 'busy');
    s.timer = setTimeout(() => { s.timer = null; syncNow(); }, 1500);
  }

  /* ---------- Verbinden / Trennen ---------- */
  async function connect(token) {
    s.token = token;
    const user = await ghJson('/user', undefined, 'Anmelden');
    let repo;
    try {
      repo = await ghJson(`/repos/${OWNER}/${REPO}`);
    } catch (e) {
      throw new Error(`Kein Zugriff auf ${OWNER}/${REPO}. Hat der Token Zugriff auf dieses Repository?`);
    }
    if (repo.permissions && !repo.permissions.push) {
      throw new Error(`Du hast keine Schreibrechte auf ${OWNER}/${REPO}. Bitte lass dich als Mitarbeiter:in hinzufügen.`);
    }
    s.login = user.login;
  }

  async function signIn(e) {
    e.preventDefault();
    const token = $('#sync-token').value.trim();
    if (!token) { dialogMsg('Bitte einen Token einfügen.', 'err'); return; }
    dialogMsg('Prüfe Zugang …');
    try {
      await connect(token);
      ls.set(TOKEN_KEY, token);
      $('#sync-token').value = '';
      dialogMsg('');
      $('#sync-dialog').close();
      updateUI();
      syncNow();
    } catch (err) {
      s.token = null; s.login = null;
      dialogMsg(err.status === 401 ? 'Der Token ist ungültig oder abgelaufen.' : err.message, 'err');
    }
  }

  function signOut() {
    ls.set(TOKEN_KEY, null);
    s.token = null; s.login = null; s.etag = null; s.sha = null; s.remote = null;
    $('#sync-dialog').close();
    setStatus('');
  }

  /* ---------- Start ---------- */
  async function init() {
    updateUI();
    if (!enabled()) return;

    $('#btn-sync').addEventListener('click', () => { dialogMsg(s.login ? lastError : '', 'err'); updateUI(); $('#sync-dialog').showModal(); });
    $('#sync-close').addEventListener('click', () => $('#sync-dialog').close());
    $('#sync-logged-out').addEventListener('submit', signIn);
    $('#sync-signout').addEventListener('click', signOut);
    $('#sync-now').addEventListener('click', async () => { dialogMsg('Gleiche ab …'); await syncNow(); updateUI(); dialogMsg(lastError || 'Alles synchron ✓', lastError ? 'err' : 'ok'); });

    const saved = ls.get(TOKEN_KEY);
    if (saved) {
      try {
        await connect(saved);
        updateUI();
        syncNow();
      } catch (e) {
        s.token = null; s.login = null;
        setStatus('');
        if (e.status === 401) ls.set(TOKEN_KEY, null);
        console.warn('Gespeicherter Token funktioniert nicht:', e);
      }
    }

    window.addEventListener('focus', () => syncNow());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
    setInterval(() => { if (!document.hidden && !s.timer) syncNow(); }, POLL_MS);
  }

  window.Sync = { init, schedulePush, pull: syncNow, _merge: merge };
})();
