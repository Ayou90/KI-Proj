'use strict';
/*
 * Synchronisierung über Microsoft 365: Anmeldung mit dem Firmenkonto (MSAL),
 * Speicherung als JSON-Datei im eigenen OneDrive (Microsoft Graph).
 * Ohne Eintrag in config.js bleibt alles wie bisher (nur lokale Speicherung).
 * Nutzt aus app.js: state, normalize, persist, applyTheme, render, $.
 */
(function () {
  const cfg = window.PLANNER_CONFIG || {};
  const SYNCED_USER_KEY = 'studienplaner-sync-user';
  const SCOPES = ['Files.ReadWrite'];
  const FILE_URL = 'https://graph.microsoft.com/v1.0/me/drive/root:/Apps/Studienplaner/studienplaner.json';

  const s = {
    msal: null, account: null, ready: false,
    pushTimer: null, pulling: false, pushing: false,
    etag: null, remoteTs: 0, // zuletzt bekannter Stand der Datei in OneDrive
  };

  const enabled = () => Boolean(cfg.msClientId && cfg.msTenantId && window.msal);
  const isFile = () => location.protocol === 'file:';
  const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, '');

  function readSyncedUser() { try { return localStorage.getItem(SYNCED_USER_KEY); } catch (e) { return null; } }
  function writeSyncedUser(id) {
    try { id ? localStorage.setItem(SYNCED_USER_KEY, id) : localStorage.removeItem(SYNCED_USER_KEY); } catch (e) { /* ignorieren */ }
  }

  /* ---------- Anzeige ---------- */
  let statusText = '';
  let statusKind = '';
  function setStatus(text, kind = '') { statusText = text; statusKind = kind; updateUI(); }

  function updateUI() {
    const btn = $('#btn-sync');
    if (!enabled()) { btn.hidden = true; return; }
    btn.hidden = false;
    btn.className = `btn ghost sync ${s.account ? statusKind : ''}`;
    btn.textContent = s.account ? `☁ ${statusText || 'Synchronisiert'}` : '☁ Anmelden';
    btn.title = s.account ? `Angemeldet als ${s.account.username}` : 'Mit dem Firmenkonto anmelden, um zwischen Geräten zu synchronisieren';

    $('#sync-logged-out').hidden = Boolean(s.account);
    $('#sync-logged-in').hidden = !s.account;
    $('#sync-file-hint').hidden = !isFile();
    $('#sync-signin').disabled = isFile() || !s.ready;
    if (s.account) $('#sync-user').textContent = s.account.name ? `${s.account.name} (${s.account.username})` : s.account.username;
  }

  function dialogMsg(text, kind = '') {
    const m = $('#sync-msg');
    m.textContent = text;
    m.className = `small ${kind}`;
  }

  /* ---------- Microsoft Graph ---------- */
  async function accessToken() {
    try {
      const r = await s.msal.acquireTokenSilent({ scopes: SCOPES, account: s.account });
      return r.accessToken;
    } catch (e) {
      if (e instanceof window.msal.InteractionRequiredAuthError) {
        // Sitzung abgelaufen: erneut anmelden (Seite wird kurz zu Microsoft umgeleitet)
        await s.msal.acquireTokenRedirect({ scopes: SCOPES, account: s.account });
      }
      throw e;
    }
  }

  async function graph(url, opts = {}) {
    const token = await accessToken();
    return fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  }

  // Liefert { exists, changed, data, ts }. Lädt den Inhalt nur, wenn sich die Datei geändert hat.
  async function remoteLoad() {
    const meta = await graph(FILE_URL);
    if (meta.status === 404) return { exists: false };
    if (!meta.ok) throw new Error(`OneDrive antwortet mit ${meta.status}`);
    const item = await meta.json();
    if (item.eTag && item.eTag === s.etag) return { exists: true, changed: false, ts: s.remoteTs };
    const res = await fetch(item['@microsoft.graph.downloadUrl']);
    if (!res.ok) throw new Error(`Download fehlgeschlagen (${res.status})`);
    const data = await res.json();
    s.etag = item.eTag;
    s.remoteTs = Number(data && data.updatedAt) || 0;
    return { exists: true, changed: true, data, ts: s.remoteTs };
  }

  async function remoteSave(data) {
    const res = await graph(`${FILE_URL}:/content`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(`Speichern fehlgeschlagen (${res.status})`);
    const item = await res.json();
    s.etag = item.eTag;
    s.remoteTs = data.updatedAt;
  }

  /* ---------- Daten abgleichen ---------- */
  function applyRemote(data) {
    const theme = state.theme; // Design bleibt pro Gerät
    state = normalize(data);
    state.theme = theme;
    persist();
    applyTheme();
    render();
  }

  async function push() {
    if (!s.account) return;
    s.pushing = true;
    setStatus('Speichert …', 'busy');
    try {
      await remoteSave(state);
      writeSyncedUser(s.account.homeAccountId);
      setStatus('Synchronisiert', 'ok');
    } catch (e) {
      console.warn('Sync (speichern) fehlgeschlagen:', e);
      setStatus('Offline – nur lokal', 'err');
    } finally {
      s.pushing = false;
    }
  }

  async function pull() {
    // Nicht abrufen, solange eigene Änderungen noch hochgeladen werden
    if (!s.account || s.pulling || s.pushing || s.pushTimer) return;
    s.pulling = true;
    let needPush = false;
    try {
      const remote = await remoteLoad();
      const firstTimeHere = readSyncedUser() !== s.account.homeAccountId;

      if (!remote.exists) {
        needPush = true; // Noch nichts in OneDrive: Daten dieses Geräts hochladen
      } else if (firstTimeHere) {
        // Erstes Anmelden auf diesem Gerät: OneDrive gewinnt – außer man will die lokalen Daten behalten
        const hasLocalWork = state.updatedAt > 0;
        const takeRemote = !hasLocalWork || confirm(
          'In deinem OneDrive sind bereits Planer-Daten gespeichert.\n\n' +
          'OK = Daten aus OneDrive laden (empfohlen)\n' +
          'Abbrechen = Daten von diesem Gerät hochladen und die OneDrive-Daten ersetzen');
        if (takeRemote) {
          const data = remote.changed ? remote.data : (await forceLoad());
          applyRemote(data);
          writeSyncedUser(s.account.homeAccountId);
          setStatus('Synchronisiert', 'ok');
        } else {
          needPush = true;
        }
      } else if (remote.ts > state.updatedAt) {
        applyRemote(remote.changed ? remote.data : await forceLoad());
        setStatus('Synchronisiert', 'ok');
      } else if (remote.ts < state.updatedAt) {
        needPush = true; // Lokal gibt es neuere Änderungen (z. B. offline gemacht)
      } else {
        setStatus('Synchronisiert', 'ok');
      }
    } catch (e) {
      console.warn('Sync (abrufen) fehlgeschlagen:', e);
      setStatus('Offline – nur lokal', 'err');
    } finally {
      s.pulling = false;
    }
    if (needPush) await push();
  }

  async function forceLoad() {
    s.etag = null;
    const r = await remoteLoad();
    return r.data;
  }

  function schedulePush() {
    if (!s.account) return;
    clearTimeout(s.pushTimer);
    setStatus('Speichert …', 'busy');
    s.pushTimer = setTimeout(() => { s.pushTimer = null; push(); }, 1000);
  }

  /* ---------- Anmeldung ---------- */
  async function signIn() {
    dialogMsg('Weiterleitung zu Microsoft …');
    try {
      await s.msal.loginRedirect({ scopes: SCOPES, prompt: 'select_account' });
    } catch (e) {
      dialogMsg(`Anmeldung nicht möglich: ${e.message}`, 'err');
    }
  }

  async function signOut() {
    const account = s.account;
    writeSyncedUser(null);
    s.account = null;
    s.etag = null;
    updateUI();
    $('#sync-dialog').close();
    // Meldet nur in dieser App ab, die lokalen Daten bleiben erhalten
    await s.msal.logoutRedirect({ account, postLogoutRedirectUri: redirectUri() });
  }

  /* ---------- Start ---------- */
  async function init() {
    updateUI();
    if (!enabled()) return;

    $('#btn-sync').addEventListener('click', () => { dialogMsg(''); $('#sync-dialog').showModal(); });
    $('#sync-close').addEventListener('click', () => $('#sync-dialog').close());
    $('#sync-signin').addEventListener('click', signIn);
    $('#sync-signout').addEventListener('click', signOut);
    $('#sync-now').addEventListener('click', async () => { await pull(); $('#sync-dialog').close(); });

    if (isFile()) return; // Microsoft-Anmeldung braucht http(s)

    try {
      s.msal = new window.msal.PublicClientApplication({
        auth: {
          clientId: cfg.msClientId,
          authority: `https://login.microsoftonline.com/${cfg.msTenantId}`,
          redirectUri: redirectUri(),
          postLogoutRedirectUri: redirectUri(),
        },
        cache: { cacheLocation: 'localStorage' },
      });
      await s.msal.initialize();
      const result = await s.msal.handleRedirectPromise();
      if (result && result.account) s.msal.setActiveAccount(result.account);
      s.account = s.msal.getActiveAccount() || s.msal.getAllAccounts()[0] || null;
      if (s.account) s.msal.setActiveAccount(s.account);
      s.ready = true;
    } catch (e) {
      console.warn('Microsoft-Anmeldung fehlgeschlagen:', e);
      s.ready = true;
      setStatus('Anmeldefehler', 'err');
      dialogMsg(`Anmeldung fehlgeschlagen: ${e.errorMessage || e.message}`, 'err');
    }
    updateUI();
    if (s.account) pull();

    // Beim Zurückkehren zum Tab und regelmäßig nach Änderungen von anderen Geräten schauen
    window.addEventListener('focus', () => pull());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
    setInterval(() => { if (!document.hidden) pull(); }, 30000);
  }

  window.Sync = { init, schedulePush, pull };
})();
