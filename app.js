'use strict';

/* ---------- Hilfsfunktionen ---------- */
const $ = (sel) => document.querySelector(sel);
const uid = () => Math.random().toString(36).slice(2, 10);
const pad = (n) => String(n).padStart(2, '0');
const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const STORAGE_KEY = 'studienplaner-v1';

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'style') Object.assign(node.style, v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const todayISO = () => toISO(new Date());
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const daysUntil = (iso) => Math.round((fromISO(iso) - fromISO(todayISO())) / 86400000);
const weekday = (d = new Date()) => (d.getDay() + 6) % 7; // 0 = Montag
const weekStart = (d = new Date()) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); return addDays(x, -weekday(x)); };
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const fmtDate = (iso) => fromISO(iso).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - yearStart) / 86400000 + 1) / 7);
}

function relDue(iso) {
  const n = daysUntil(iso);
  if (n < 0) return { text: n === -1 ? 'seit gestern' : `seit ${-n} Tagen`, cls: 'overdue' };
  if (n === 0) return { text: 'heute', cls: 'soon' };
  if (n === 1) return { text: 'morgen', cls: 'soon' };
  if (n < 7) return { text: `in ${n} Tagen`, cls: n <= 3 ? 'soon' : '' };
  return { text: fmtDate(iso), cls: '' };
}

/* ---------- Daten ---------- */
function demoData() {
  const c = [
    { id: uid(), name: 'Mathe II', color: '#4f7cff' },
    { id: uid(), name: 'Programmierung', color: '#30a46c' },
    { id: uid(), name: 'BWL', color: '#e5484d' },
    { id: uid(), name: 'Englisch', color: '#a259ff' },
  ];
  const t = new Date();
  const ws = weekStart(t);
  const iso = (n) => toISO(addDays(t, n));
  return {
    courses: c,
    tasks: [
      { id: uid(), title: 'Übungsblatt 5 abgeben', courseId: c[0].id, due: iso(1), prio: 3, done: false },
      { id: uid(), title: 'Projekt: Login-Seite bauen', courseId: c[1].id, due: iso(4), prio: 2, done: false },
      { id: uid(), title: 'Kapitel 3 zusammenfassen', courseId: c[2].id, due: iso(-1), prio: 2, done: false },
      { id: uid(), title: 'Vokabeln Unit 6', courseId: c[3].id, due: iso(0), prio: 1, done: false },
      { id: uid(), title: 'Literatur für Hausarbeit suchen', courseId: c[2].id, due: iso(9), prio: 1, done: false },
      { id: uid(), title: 'Vorlesung 4 nacharbeiten', courseId: c[0].id, due: iso(-2), prio: 2, done: true },
    ],
    slots: [
      { id: uid(), courseId: c[0].id, day: 0, start: '08:15', end: '09:45', room: 'Vorlesung · H1' },
      { id: uid(), courseId: c[1].id, day: 0, start: '12:00', end: '13:30', room: 'Labor · R204' },
      { id: uid(), courseId: c[2].id, day: 1, start: '10:00', end: '11:30', room: 'Vorlesung · H3' },
      { id: uid(), courseId: c[0].id, day: 2, start: '14:00', end: '15:30', room: 'Übung · S12' },
      { id: uid(), courseId: c[3].id, day: 3, start: '09:00', end: '10:30', room: 'Seminar · S05' },
      { id: uid(), courseId: c[1].id, day: 3, start: '13:00', end: '16:00', room: 'Praktikum · R204' },
      { id: uid(), courseId: c[2].id, day: 4, start: '10:00', end: '11:30', room: 'Tutorium · S08' },
    ],
    exams: [
      { id: uid(), courseId: c[0].id, date: iso(18), note: 'Klausur · H1' },
      { id: uid(), courseId: c[2].id, date: iso(25), note: 'Klausur' },
      { id: uid(), courseId: c[3].id, date: iso(32), note: 'Mündlich' },
    ],
    focus: [
      { id: uid(), courseId: c[0].id, date: toISO(ws), minutes: 90 },
      { id: uid(), courseId: c[1].id, date: toISO(ws), minutes: 120 },
      { id: uid(), courseId: c[2].id, date: toISO(ws), minutes: 50 },
    ],
    goalHours: 15,
    theme: null,
    updatedAt: 0, // Beispieldaten gelten als "älter" als alles Gespeicherte
  };
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch (e) { /* Speicher nicht verfügbar */ }
  return demoData();
}
function normalize(d) {
  return {
    courses: Array.isArray(d.courses) ? d.courses : [],
    tasks: Array.isArray(d.tasks) ? d.tasks : [],
    slots: Array.isArray(d.slots) ? d.slots : [],
    exams: Array.isArray(d.exams) ? d.exams : [],
    focus: Array.isArray(d.focus) ? d.focus : [],
    goalHours: Number(d.goalHours) > 0 ? Number(d.goalHours) : 15,
    theme: d.theme ?? null,
    updatedAt: Number(d.updatedAt) || 0,
    goalU: Number(d.goalU) || 0,
    deleted: d.deleted && typeof d.deleted === 'object' ? d.deleted : {},
  };
}

/* Für die Team-Synchronisierung: Jeder geänderte Eintrag bekommt einen Zeitstempel (u),
   gelöschte Einträge werden in "deleted" vermerkt. So lassen sich gleichzeitige
   Änderungen mehrerer Personen zusammenführen. */
const COLLECTIONS = ['courses', 'tasks', 'slots', 'exams', 'focus'];
const snapshot = (d) => JSON.parse(JSON.stringify(d));
function stampChanges(before, after) {
  const now = Date.now();
  for (const k of COLLECTIONS) {
    const old = new Map(before[k].map((x) => [x.id, JSON.stringify(x)]));
    const ids = new Set();
    for (const item of after[k]) {
      ids.add(item.id);
      if (old.get(item.id) !== JSON.stringify(item)) item.u = now;
    }
    for (const id of old.keys()) if (!ids.has(id)) after.deleted[id] = now;
  }
  if (before.goalHours !== after.goalHours) after.goalU = now;
}
// Nur lokal speichern (ohne Änderungszeitpunkt zu setzen)
function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignorieren */ }
}
// Inhaltliche Änderung: lokal speichern und mit der Cloud synchronisieren
function save() {
  state.updatedAt = Date.now();
  persist();
  if (window.Sync) Sync.schedulePush();
}

let state = load();
let taskFilter = 'open';

const course = (id) => state.courses.find((c) => c.id === id) || { name: 'Ohne Kurs', color: '#9aa1ad' };
const dot = (c) => el('span', { class: 'dot', style: { background: c.color } });

function update(fn) { const before = snapshot(state); fn(state); stampChanges(before, state); save(); render(); }

/* ---------- Rendering ---------- */
function render() {
  renderHeader();
  renderCourseSelects();
  renderStats();
  renderToday();
  renderTasks();
  renderExams();
  renderFocus();
  renderSchedule();
  renderCourses();
}

function renderHeader() {
  const now = new Date();
  const h = now.getHours();
  $('#greeting').textContent = h < 11 ? 'Guten Morgen!' : h < 18 ? 'Hallo!' : 'Guten Abend!';
  $('#today-label').textContent =
    now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) +
    ` · KW ${isoWeek(now)}`;
}

function renderCourseSelects() {
  for (const id of ['#task-course', '#exam-course', '#slot-course', '#timer-course', '#focus-course']) {
    const sel = $(id);
    const prev = sel.value;
    sel.replaceChildren(
      ...(id === '#task-course' ? [el('option', { value: '' }, 'Ohne Kurs')] : []),
      ...state.courses.map((c) => el('option', { value: c.id }, c.name)),
    );
    if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
  }
}

function weekFocusMinutes() {
  const start = toISO(weekStart());
  const end = toISO(addDays(weekStart(), 7));
  return state.focus.filter((f) => f.date >= start && f.date < end);
}

function renderStats() {
  const open = state.tasks.filter((t) => !t.done);
  const overdue = open.filter((t) => t.due && daysUntil(t.due) < 0);
  $('#stat-open').textContent = open.length;
  $('#stat-overdue').textContent = overdue.length;
  $('#stat-overdue').classList.toggle('bad', overdue.length > 0);
  const mins = weekFocusMinutes().reduce((s, f) => s + f.minutes, 0);
  $('#stat-focus').textContent = `${(mins / 60).toFixed(1).replace('.', ',')} h`;
  const next = upcomingExams()[0];
  if (next) {
    const n = daysUntil(next.date);
    $('#stat-exam').textContent = n === 0 ? 'heute' : `${n} T`;
    $('#stat-exam-label').textContent = `bis ${course(next.courseId).name}`;
  } else {
    $('#stat-exam').textContent = '–';
    $('#stat-exam-label').textContent = 'nächste Prüfung';
  }
}

function renderToday() {
  const wd = weekday();
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const classes = state.slots.filter((s) => s.day === wd).sort((a, b) => a.start.localeCompare(b.start));
  $('#today-classes').replaceChildren(
    ...(classes.length
      ? classes.map((s) => {
          const c = course(s.courseId);
          const running = toMin(s.start) <= nowMin && nowMin < toMin(s.end);
          const past = toMin(s.end) <= nowMin;
          return el('li', { style: past ? { opacity: .55 } : {} },
            dot(c),
            el('div', { class: 'grow' }, el('div', { class: 'title' }, c.name), el('div', { class: 'meta' }, s.room || '')),
            running ? el('span', { class: 'badge soon' }, 'läuft') : null,
            el('span', { class: 'meta' }, `${s.start}–${s.end}`));
        })
      : [el('li', { class: 'empty' }, wd > 5 ? 'Wochenende – genieß es!' : 'Keine Veranstaltungen heute.')]),
  );

  const due = state.tasks.filter((t) => !t.done && t.due && daysUntil(t.due) <= 0)
    .sort((a, b) => a.due.localeCompare(b.due));
  $('#today-tasks').replaceChildren(
    ...(due.length ? due.map(taskItem) : [el('li', { class: 'empty' }, 'Nichts fällig. 🎉')]),
  );
}

function taskItem(t) {
  const c = course(t.courseId);
  const rel = t.due ? relDue(t.due) : null;
  return el('li', { class: t.done ? 'done' : '' },
    el('input', {
      type: 'checkbox', checked: t.done, 'aria-label': 'Erledigt',
      onchange: () => update((s) => { const x = s.tasks.find((y) => y.id === t.id); x.done = !x.done; }),
    }),
    dot(c),
    el('div', { class: 'grow' },
      el('div', { class: 'title' }, t.title),
      el('div', { class: 'meta' }, c.name)),
    t.prio === 3 ? el('span', { class: 'prio p3', title: 'Hohe Priorität' }, '!!') : null,
    rel && !t.done ? el('span', { class: `badge ${rel.cls}` }, rel.text) : null,
    el('button', {
      class: 'icon-btn', title: 'Löschen', 'aria-label': 'Aufgabe löschen',
      onclick: () => update((s) => { s.tasks = s.tasks.filter((y) => y.id !== t.id); }),
    }, '✕'));
}

function renderTasks() {
  let list = state.tasks.slice();
  if (taskFilter === 'open') list = list.filter((t) => !t.done);
  if (taskFilter === 'done') list = list.filter((t) => t.done);
  list.sort((a, b) =>
    (a.done - b.done) ||
    ((a.due || '9999') .localeCompare(b.due || '9999')) ||
    (b.prio - a.prio));
  $('#task-list').replaceChildren(
    ...(list.length ? list.map(taskItem)
      : [el('li', { class: 'empty' }, taskFilter === 'done' ? 'Noch nichts erledigt.' : 'Keine Aufgaben – trag oben eine ein.')]),
  );
  for (const b of document.querySelectorAll('#task-filter button')) b.classList.toggle('active', b.dataset.filter === taskFilter);
}

function upcomingExams() {
  return state.exams.filter((e) => daysUntil(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
}

function renderExams() {
  const list = upcomingExams();
  $('#exam-list').replaceChildren(
    ...(list.length
      ? list.map((e) => {
          const c = course(e.courseId);
          const n = daysUntil(e.date);
          return el('li', {},
            dot(c),
            el('div', { class: 'grow' },
              el('div', { class: 'title' }, c.name),
              el('div', { class: 'meta' }, [fmtDate(e.date), e.note].filter(Boolean).join(' · '))),
            el('span', { class: `countdown ${n <= 7 ? 'soon' : ''}` }, n === 0 ? 'heute' : `${n} T`),
            el('button', {
              class: 'icon-btn', title: 'Löschen', 'aria-label': 'Prüfung löschen',
              onclick: () => update((s) => { s.exams = s.exams.filter((x) => x.id !== e.id); }),
            }, '✕'));
        })
      : [el('li', { class: 'empty' }, 'Keine anstehenden Prüfungen.')]),
  );
}

function renderFocus() {
  const entries = weekFocusMinutes();
  const total = entries.reduce((s, f) => s + f.minutes, 0);
  const goalMin = state.goalHours * 60;
  $('#goal-done').textContent = (total / 60).toFixed(1).replace('.', ',');
  if (document.activeElement !== $('#goal-input')) $('#goal-input').value = state.goalHours;
  $('#goal-progress').style.width = `${Math.min(100, (total / goalMin) * 100)}%`;
  $('#goal-progress').style.background = total >= goalMin ? 'var(--ok)' : 'var(--accent)';

  const per = new Map();
  for (const f of entries) per.set(f.courseId, (per.get(f.courseId) || 0) + f.minutes);
  const rows = [...per.entries()].sort((a, b) => b[1] - a[1]);
  const max = Math.max(60, ...rows.map((r) => r[1]));
  $('#focus-bars').replaceChildren(
    ...(rows.length
      ? rows.map(([id, m]) => {
          const c = course(id);
          return el('li', {},
            el('span', { class: 'label', title: c.name }, c.name),
            el('span', { class: 'track' }, el('span', { class: 'fill', style: { width: `${(m / max) * 100}%`, background: c.color, display: 'block' } })),
            el('span', { class: 'val' }, m >= 60 ? `${(m / 60).toFixed(1).replace('.', ',')} h` : `${m} min`));
        })
      : [el('li', { class: 'muted small' }, 'Diese Woche noch keine Lernzeit erfasst.')]),
  );
}

const SCH_START = 8 * 60;
const SCH_END = 20 * 60;
const PX_PER_MIN = 0.9;

function renderSchedule() {
  const root = $('#schedule');
  const height = (SCH_END - SCH_START) * PX_PER_MIN;
  const wd = weekday();
  const nodes = [el('div')];
  DAYS.forEach((d, i) => {
    const date = addDays(weekStart(), i);
    nodes.push(el('div', { class: `sch-head ${i === wd ? 'today' : ''}` }, `${d} ${pad(date.getDate())}.${pad(date.getMonth() + 1)}.`));
  });

  const times = el('div', { class: 'sch-times', style: { height: `${height}px` } });
  for (let m = SCH_START; m <= SCH_END; m += 60) {
    times.append(el('span', { class: 'sch-time', style: { top: `${(m - SCH_START) * PX_PER_MIN}px` } }, `${m / 60}:00`));
  }
  nodes.push(times);

  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  DAYS.forEach((_, i) => {
    const col = el('div', { class: `sch-col ${i === wd ? 'today' : ''}`, style: { height: `${height}px` } });
    for (let m = SCH_START; m <= SCH_END; m += 60) {
      col.append(el('div', { class: 'sch-line', style: { top: `${(m - SCH_START) * PX_PER_MIN}px` } }));
    }
    for (const s of state.slots.filter((x) => x.day === i)) {
      const c = course(s.courseId);
      const top = Math.max(0, toMin(s.start) - SCH_START) * PX_PER_MIN;
      const h = Math.max(18, (Math.min(SCH_END, toMin(s.end)) - Math.max(SCH_START, toMin(s.start))) * PX_PER_MIN);
      col.append(el('div', { class: 'sch-event', style: { top: `${top}px`, height: `${h}px`, background: c.color }, title: `${c.name} ${s.start}–${s.end} ${s.room || ''}` },
        el('strong', {}, c.name),
        el('span', {}, `${s.start}–${s.end}`), el('br'),
        el('span', {}, s.room || ''),
        el('button', {
          class: 'icon-btn', title: 'Termin löschen', 'aria-label': 'Termin löschen',
          onclick: () => update((st) => { st.slots = st.slots.filter((x) => x.id !== s.id); }),
        }, '✕')));
    }
    if (i === wd && nowMin >= SCH_START && nowMin <= SCH_END) {
      col.append(el('div', { class: 'sch-now', style: { top: `${(nowMin - SCH_START) * PX_PER_MIN}px` } }));
    }
    nodes.push(col);
  });
  root.replaceChildren(...nodes);
}

function renderCourses() {
  $('#course-list').replaceChildren(
    ...(state.courses.length
      ? state.courses.map((c) => el('li', {},
          el('input', {
            type: 'color', value: c.color, title: 'Farbe ändern', 'aria-label': `Farbe ${c.name}`,
            style: { width: '22px', height: '22px' },
            onchange: (e) => update((s) => { s.courses.find((x) => x.id === c.id).color = e.target.value; }),
          }),
          el('span', {}, c.name),
          el('button', {
            class: 'icon-btn', title: 'Kurs löschen', 'aria-label': `Kurs ${c.name} löschen`,
            onclick: () => {
              const used = state.slots.some((x) => x.courseId === c.id) || state.exams.some((x) => x.courseId === c.id);
              if (used && !confirm(`„${c.name}“ löschen? Zugehörige Termine und Prüfungen werden ebenfalls entfernt.`)) return;
              update((s) => {
                s.courses = s.courses.filter((x) => x.id !== c.id);
                s.slots = s.slots.filter((x) => x.courseId !== c.id);
                s.exams = s.exams.filter((x) => x.courseId !== c.id);
              });
            },
          }, '✕')))
      : [el('li', { class: 'muted small', style: { background: 'none' } }, 'Lege zuerst deine Kurse an.')]),
  );
}

/* ---------- Formulare ---------- */
$('#form-task').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = $('#task-title').value.trim();
  if (!title) return;
  update((s) => s.tasks.push({
    id: uid(), title, courseId: $('#task-course').value || null,
    due: $('#task-due').value || null, prio: Number($('#task-prio').value), done: false,
  }));
  $('#task-title').value = '';
  $('#task-title').focus();
});

$('#task-filter').addEventListener('click', (e) => {
  const f = e.target.dataset.filter;
  if (f) { taskFilter = f; renderTasks(); }
});

$('#form-exam').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!$('#exam-course').value) return alert('Bitte zuerst einen Kurs anlegen.');
  update((s) => s.exams.push({ id: uid(), courseId: $('#exam-course').value, date: $('#exam-date').value, note: $('#exam-note').value.trim() }));
  $('#exam-note').value = '';
});

$('#form-slot').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!$('#slot-course').value) return alert('Bitte zuerst einen Kurs anlegen.');
  const start = $('#slot-start').value, end = $('#slot-end').value;
  if (toMin(end) <= toMin(start)) return alert('Das Ende muss nach dem Beginn liegen.');
  update((s) => s.slots.push({
    id: uid(), courseId: $('#slot-course').value, day: Number($('#slot-day').value), start, end, room: $('#slot-room').value.trim(),
  }));
  $('#slot-room').value = '';
});

$('#form-course').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#course-name').value.trim();
  if (!name) return;
  update((s) => s.courses.push({ id: uid(), name, color: $('#course-color').value }));
  $('#course-name').value = '';
  const palette = ['#4f7cff', '#30a46c', '#e5484d', '#a259ff', '#f5a524', '#0ea5b7', '#d6409f'];
  $('#course-color').value = palette[state.courses.length % palette.length];
});

$('#form-focus').addEventListener('submit', (e) => {
  e.preventDefault();
  const minutes = Number($('#focus-min').value);
  if (!$('#focus-course').value || !(minutes > 0)) return;
  logFocus($('#focus-course').value, minutes);
  $('#focus-min').value = '';
});

$('#goal-input').addEventListener('change', (e) => {
  const v = Number(e.target.value);
  if (v > 0) update((s) => { s.goalHours = v; });
});

function logFocus(courseId, minutes) {
  update((s) => s.focus.push({ id: uid(), courseId, date: todayISO(), minutes }));
}

/* ---------- Pomodoro ---------- */
const MODES = { focus: { label: 'Fokus', min: 25 }, short: { label: 'Kurze Pause', min: 5 }, long: { label: 'Lange Pause', min: 15 } };
const timer = { mode: 'focus', remaining: 25 * 60, endAt: null, rounds: 0, handle: null };

function timerTotal() { return MODES[timer.mode].min * 60; }

function drawTimer() {
  const r = Math.max(0, Math.round(timer.remaining));
  const text = `${pad(Math.floor(r / 60))}:${pad(r % 60)}`;
  $('#timer-display').textContent = text;
  $('#timer-mode').textContent = MODES[timer.mode].label + (timer.mode === 'focus' ? ` · Runde ${timer.rounds + 1}` : '');
  $('#timer-mode').classList.toggle('break', timer.mode !== 'focus');
  $('#timer-progress').style.width = `${(1 - r / timerTotal()) * 100}%`;
  $('#timer-progress').style.background = timer.mode === 'focus' ? 'var(--accent)' : 'var(--ok)';
  $('#timer-start').textContent = timer.endAt ? 'Pause' : (r < timerTotal() ? 'Weiter' : 'Start');
  document.title = timer.endAt ? `${text} · ${MODES[timer.mode].label}` : 'Studienplaner';
}

function tick() {
  timer.remaining = (timer.endAt - Date.now()) / 1000;
  if (timer.remaining <= 0) finishPhase(true);
  drawTimer();
}

function stopTimer() {
  clearInterval(timer.handle);
  timer.handle = null;
  timer.endAt = null;
}

function setMode(mode) {
  stopTimer();
  timer.mode = mode;
  timer.remaining = timerTotal();
  drawTimer();
}

function finishPhase(completed) {
  if (timer.mode === 'focus') {
    const done = completed ? MODES.focus.min : Math.floor((timerTotal() - timer.remaining) / 60);
    if (done >= 1 && $('#timer-course').value) logFocus($('#timer-course').value, done);
    timer.rounds += 1;
    if (completed) beep();
    setMode(timer.rounds % 4 === 0 ? 'long' : 'short');
  } else {
    if (completed) beep();
    setMode('focus');
  }
}

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach((t) => {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = 880; g.gain.value = 0.15;
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.15);
    });
  } catch (e) { /* kein Audio */ }
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Studienplaner', { body: timer.mode === 'focus' ? 'Fokus-Phase geschafft – Zeit für eine Pause!' : 'Pause vorbei – weiter geht’s!' });
    }
  } catch (e) { /* ignorieren */ }
}

$('#timer-start').addEventListener('click', () => {
  if (timer.endAt) { // pausieren
    timer.remaining = (timer.endAt - Date.now()) / 1000;
    stopTimer();
  } else {
    try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (e) { /* ignorieren */ }
    timer.endAt = Date.now() + timer.remaining * 1000;
    timer.handle = setInterval(tick, 250);
  }
  drawTimer();
});
$('#timer-reset').addEventListener('click', () => setMode(timer.mode));
$('#timer-skip').addEventListener('click', () => finishPhase(false));

/* ---------- Theme, Export, Import ---------- */
function applyTheme() {
  if (state.theme) document.documentElement.dataset.theme = state.theme;
  else delete document.documentElement.dataset.theme;
}
$('#btn-theme').addEventListener('click', () => {
  const dark = state.theme ? state.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  state.theme = dark ? 'light' : 'dark';
  persist(); // Design ist pro Gerät und wird nicht synchronisiert
  applyTheme();
});

$('#btn-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: `studienplaner-${todayISO()}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$('#file-import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = normalize(JSON.parse(await file.text()));
    if (!confirm('Aktuelle Daten durch die importierten ersetzen?')) return;
    const before = snapshot(state);
    data.theme = state.theme;
    data.deleted = { ...state.deleted, ...data.deleted };
    state = data;
    stampChanges(before, state);
    save(); applyTheme(); render();
  } catch (err) {
    alert('Die Datei konnte nicht gelesen werden.');
  } finally {
    e.target.value = '';
  }
});

/* ---------- Start ---------- */
$('#task-due').value = todayISO();
$('#exam-date').value = toISO(addDays(new Date(), 14));
applyTheme();
render();
drawTimer();
persist();
if (window.Sync) Sync.init();
// Uhrzeit-abhängige Anzeigen (Jetzt-Linie, laufende Veranstaltung) jede Minute aktualisieren
setInterval(() => { renderHeader(); renderToday(); renderSchedule(); }, 60000);
