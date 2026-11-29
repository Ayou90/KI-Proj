'use strict';
/*
 * Cloud-Synchronisierung über Supabase.
 * Ohne Eintrag in config.js bleibt alles wie bisher (nur lokale Speicherung).
 * Nutzt aus app.js: state, normalize, persist, applyTheme, render, $.
 */
(function () {
  const cfg = window.PLANNER_CONFIG || {};
  const SYNCED_USER_KEY = 'studienplaner-sync-user';
  const TABLE = 'planner_state';

  const s = { client: null, user: null, pushTimer: null, pulling: false, pushing: false };

  const enabled = () => Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);

  function readSyncedUser() { try { return localStorage.getItem(SYNCED_USER_KEY); } catch (e) { return null; } }
  function writeSyncedUser(id) {
    try { id ? localStorage.setItem(SYNCED_USER_KEY, id) : localStorage.removeItem(SYNCED_USER_KEY); } catch (e) { /* ignorieren */ }
  }

  /* ---------- Anzeige ---------- */
  let statusText = '';
  let statusKind = '';
  function setStatus(text, kind = '') {
    statusText = text;
    statusKind = kind;
    updateUI();
  }

  function updateUI() {
    const btn = $('#btn-sync');
    if (!enabled()) { btn.hidden = true; return; }
    btn.hidden = false;
    btn.className = `btn ghost sync ${s.user ? statusKind : ''}`;
    btn.textContent = s.user ? `☁ ${statusText || 'Synchronisiert'}` : '☁ Anmelden';
    btn.title = s.user ? `Angemeldet als ${s.user.email}` : 'Anmelden, um zwischen Geräten zu synchronisieren';

    $('#sync-logged-out').hidden = Boolean(s.user);
    $('#sync-logged-in').hidden = !s.user;
    if (s.user) $('#sync-user').textContent = s.user.email;
  }

  function dialogMsg(text, kind = '') {
    const m = $('#sync-msg');
    m.textContent = text;
    m.className = `small ${kind}`;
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
    if (!s.user) return;
    s.pushing = true;
    setStatus('Speichert …', 'busy');
    try {
      const { error } = await s.client.from(TABLE).upsert({
        user_id: s.user.id,
        data: state,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      writeSyncedUser(s.user.id);
      setStatus('Synchronisiert', 'ok');
    } catch (e) {
      console.warn('Sync (push) fehlgeschlagen:', e);
      setStatus('Offline – nur lokal', 'err');
    } finally {
      s.pushing = false;
    }
  }

  async function pull() {
    // Nicht abrufen, solange eigene Änderungen noch hochgeladen werden
    if (!s.user || s.pulling || s.pushing || s.pushTimer) return;
    s.pulling = true;
    try {
      const { data, error } = await s.client.from(TABLE).select('data').eq('user_id', s.user.id).maybeSingle();
      if (error) throw error;

      const firstTimeHere = readSyncedUser() !== s.user.id;
      if (!data) {
        // Noch nichts in der Cloud: aktuelle Daten dieses Geräts hochladen
        s.pulling = false;
        await push();
        return;
      }
      const remoteTs = Number(data.data && data.data.updatedAt) || 0;
      if (firstTimeHere) {
        // Erstes Anmelden auf diesem Gerät: Cloud gewinnt – außer man will die lokalen Daten behalten
        const hasLocalWork = state.updatedAt > 0;
        const takeRemote = !hasLocalWork || confirm(
          'In deinem Konto sind bereits Daten gespeichert.\n\n' +
          'OK = Daten aus der Cloud laden (empfohlen)\n' +
          'Abbrechen = Daten von diesem Gerät hochladen und die Cloud-Daten ersetzen');
        if (takeRemote) {
          applyRemote(data.data);
          writeSyncedUser(s.user.id);
          setStatus('Synchronisiert', 'ok');
        } else {
          s.pulling = false;
          await push();
          return;
        }
      } else if (remoteTs > state.updatedAt) {
        applyRemote(data.data);
        setStatus('Synchronisiert', 'ok');
      } else if (remoteTs < state.updatedAt) {
        // Lokal gibt es neuere Änderungen (z. B. offline gemacht)
        s.pulling = false;
        await push();
        return;
      } else {
        setStatus('Synchronisiert', 'ok');
      }
    } catch (e) {
      console.warn('Sync (pull) fehlgeschlagen:', e);
      setStatus('Offline – nur lokal', 'err');
    } finally {
      s.pulling = false;
    }
  }

  function schedulePush() {
    if (!s.user) return;
    clearTimeout(s.pushTimer);
    setStatus('Speichert …', 'busy');
    s.pushTimer = setTimeout(() => { s.pushTimer = null; push(); }, 800);
  }

  /* ---------- Anmeldung ---------- */
  function credentials() {
    const email = $('#sync-email').value.trim();
    const password = $('#sync-password').value;
    if (!email || password.length < 6) {
      dialogMsg('Bitte E-Mail und ein Passwort mit mindestens 6 Zeichen eingeben.', 'err');
      return null;
    }
    return { email, password };
  }

  async function signIn() {
    const c = credentials();
    if (!c) return;
    dialogMsg('Melde an …');
    const { error } = await s.client.auth.signInWithPassword(c);
    if (error) {
      dialogMsg(error.message === 'Email not confirmed'
        ? 'Bitte bestätige zuerst deine E-Mail-Adresse (Link im Postfach).'
        : 'Anmeldung fehlgeschlagen: E-Mail oder Passwort falsch.', 'err');
      return;
    }
    $('#sync-password').value = '';
    dialogMsg('');
    $('#sync-dialog').close();
  }

  async function signUp() {
    const c = credentials();
    if (!c) return;
    dialogMsg('Registriere …');
    const opts = location.protocol.startsWith('http') ? { emailRedirectTo: location.origin + location.pathname } : {};
    const { data, error } = await s.client.auth.signUp({ ...c, options: opts });
    if (error) { dialogMsg(`Registrierung fehlgeschlagen: ${error.message}`, 'err'); return; }
    if (!data.session) {
      dialogMsg('Fast geschafft! Bestätige den Link in deiner E-Mail und melde dich dann hier an.', 'ok');
    } else {
      $('#sync-password').value = '';
      $('#sync-dialog').close();
    }
  }

  async function signOut() {
    await s.client.auth.signOut();
    writeSyncedUser(null);
    $('#sync-dialog').close();
  }

  /* ---------- Start ---------- */
  function init() {
    updateUI();
    if (!enabled()) return;
    s.client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

    $('#btn-sync').addEventListener('click', () => { dialogMsg(''); $('#sync-dialog').showModal(); });
    $('#sync-close').addEventListener('click', () => $('#sync-dialog').close());
    $('#sync-signin').addEventListener('click', (e) => { e.preventDefault(); signIn(); });
    $('#sync-signup').addEventListener('click', (e) => { e.preventDefault(); signUp(); });
    $('#sync-signout').addEventListener('click', signOut);
    $('#sync-now').addEventListener('click', async () => { await pull(); $('#sync-dialog').close(); });

    s.client.auth.onAuthStateChange((_event, session) => {
      const user = session ? session.user : null;
      if ((user && user.id) === (s.user && s.user.id)) return;
      s.user = user;
      updateUI();
      // Supabase empfiehlt, im Callback nicht direkt weitere Anfragen zu starten
      if (user) setTimeout(pull, 0);
    });

    // Beim Zurückkehren zum Tab und regelmäßig nach Änderungen von anderen Geräten schauen
    window.addEventListener('focus', () => pull());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
    setInterval(() => { if (!document.hidden) pull(); }, 30000);
  }

  window.Sync = { init, schedulePush, pull };
})();
