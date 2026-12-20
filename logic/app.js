import { ICONS } from '../shared/icons.js';
import { createCompletionsStore } from './completions-store.js';

// ---------- Helpers ----------

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function iconSvg(key, size = 28) {
  const inner = ICONS[key];
  if (!inner) {
    console.warn(`[icons] missing icon key: ${key}`);
    return `<svg viewBox="0 0 40 40" width="${size}" height="${size}"></svg>`;
  }
  return `<svg viewBox="0 0 40 40" width="${size}" height="${size}">${inner}</svg>`;
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v;
    else node.setAttribute(k, v);
  }
  for (const child of [].concat(children)) {
    if (child == null) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

// ---------- App state ----------

const state = {
  kid: null,               // 'hana' | 'perry'
  date: null,               // 'YYYY-MM-DD'
  index: null,               // parsed puzzle-index.json
  puzzle: null,               // currently loaded puzzle JSON
  docId: null,               // completions doc id for current kid+date
  cellState: new Map(),      // `${gridIdx}:${charId}:${colId}` -> 'check' | 'cross'
  attempts: 0,
  completed: false,
  completedAt: null,         // ISO string once solved, else null -- kept in state (not just
                              // written inline at solve time) because every store.set() call
                              // overwrites the whole document (see completions-store.js: no
                              // Firestore {merge:true}, no partial localStorage update), so any
                              // write that doesn't carry it forward would silently erase it.
  store: null,               // completions store (local or Firestore)
  hintStep: 0
};

const root = document.getElementById('app');

// ---------- Boot ----------

async function boot() {
  state.store = await createCompletionsStore();

  const res = await fetch('puzzle-index.json');
  state.index = await res.json();

  // Always ask who's playing on a fresh open -- two kids share this app,
  // so auto-resuming the last player is more often wrong than convenient.
  renderKidPicker();
}

function renderKidPicker() {
  root.innerHTML = '';

  const wrap = el('div', { class: 'kid-picker' }, [
    el('div', { class: 'kid-picker-glow' }),
    (() => { const h = homeButton(); h.classList.add('kid-picker-home'); return h; })(),
    el('h1', {}, "Who's playing?"),
    el('p', { class: 'kid-picker-sub' }, "Tap your picture to start today's puzzle!"),
    el('div', { class: 'kid-picker-row' }, [
      el('button', { class: 'kid-btn', 'data-kid': 'hana' }, [
        el('div', { class: 'kid-badge' }, [
          el('div', { class: 'kid-btn-icon', html: iconSvg('panda', 48) })
        ]),
        el('span', {}, 'Hana')
      ]),
      el('button', { class: 'kid-btn', 'data-kid': 'perry' }, [
        el('div', { class: 'kid-badge' }, [
          el('div', { class: 'kid-btn-icon', html: iconSvg('cat-whiskers', 48) })
        ]),
        el('span', {}, 'Perry')
      ])
    ])
  ]);
  root.appendChild(wrap);
  wrap.querySelectorAll('.kid-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      state.kid = btn.dataset.kid;
      await startApp();
    });
  });
}

async function startApp() {
  document.documentElement.setAttribute('data-kid', state.kid);
  const availableDates = Object.keys(state.index)
    .filter(d => d !== '_note' && d <= todayISO() && state.index[d] && state.index[d][state.kid]) // only dates with a puzzle for this kid (2026-12-20: Perry is taking a break)
    .sort((a, b) => b.localeCompare(a)); // most recent first

  // "Home" date: today's puzzle if it exists yet, otherwise the most recent
  // available one. This is what the app opens to by default, and what the
  // date picker treats as "back to normal" -- everything else (any older
  // date) is a deliberate, secondary look-back.
  state.defaultDate = availableDates.includes(todayISO()) ? todayISO() : (availableDates[0] || null);
  state.date = state.defaultDate;
  state.availableDates = availableDates;
  renderShell();
  if (state.date) await loadPuzzleForDate(state.date);
}

// ---------- Shell chrome (header, kid switch, date picker, status pill) ----------

// Home button back to the Treehouse hub (added 2026-12-20 when the hub moved to the site root).
const HOME_ICON = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M4 11 L12 4 L20 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.5 9.5 V19 a1 1 0 0 0 1 1 H10 V15 h4 v5 h2.5 a1 1 0 0 0 1-1 V9.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
function homeButton() {
  return el('a', { class: 'calendar-btn home-btn', href: '../', 'aria-label': 'Back to the Treehouse', html: HOME_ICON });
}

const CALENDAR_ICON = '<svg viewBox="0 0 24 24" width="19" height="19"><rect x="3.5" y="5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.5 9.5h17" stroke="currentColor" stroke-width="1.7"/><path d="M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
const CHEVRON_ICON = '<svg viewBox="0 0 24 24" width="13" height="13"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function renderShell() {
  root.innerHTML = '';

  const kidName = state.kid === 'hana' ? 'Hana' : 'Perry';
  const kidIcon = state.kid === 'hana' ? 'panda' : 'cat-whiskers';

  // Right side of the header is a small cluster, not one control: the status
  // pill (always present once a puzzle's loaded -- see buildStatusPillEl)
  // sits next to the calendar-icon button (always shown since 2026-12-12 --
  // it opens the month calendar sheet, useful even with one day of puzzles). The
  // date itself no longer lives in the header at all; it's a plain-text
  // eyebrow above the puzzle title instead (see renderPuzzle) -- never a tap
  // target there, per Chris's 2026-10-17 clarification.
  const headerRight = el('div', { class: 'header-right' }, [
    el('div', { id: 'statusPillSlot' }),
    el('button', { class: 'calendar-btn', id: 'historyBtn', 'aria-label': 'Open puzzle calendar', html: CALENDAR_ICON })
  ]);

  const header = el('div', { class: 'app-header' }, [
    homeButton(),
    el('button', { class: 'avatar-switch', id: 'kidSwitch', 'aria-label': `Playing as ${kidName} -- tap to switch` }, [
      el('span', { class: 'avatar-switch-badge', html: iconSvg(kidIcon, 24) }),
      el('span', { class: 'avatar-switch-name' }, kidName),
      el('span', { class: 'avatar-switch-chevron', html: CHEVRON_ICON })
    ]),
    headerRight
  ]);

  const puzzleHost = el('div', { id: 'puzzleHost' });

  root.appendChild(header);
  root.appendChild(puzzleHost);

  document.getElementById('kidSwitch').addEventListener('click', () => {
    document.documentElement.removeAttribute('data-kid');
    renderKidPicker();
  });

  const historyBtn = document.getElementById('historyBtn');
  if (historyBtn) {
    historyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openCalendar();
    });
  }

  refreshStatusPill();
}

// ---------- Calendar sheet (added 2026-12-12) ----------
//
// Replaces the old "Past puzzles" dropdown list. Chris picked option A from
// the Dec 12 design canvas (a month of stickers) with option B's progress
// rings for started days, shown as a slide-up sheet (option C's container)
// -- never as a permanent week strip on the main page.
//   solved      -> the kid's own animal as a tilted sticker
//   in progress -> a ring filled to the same box-filler percent the header
//                  status pill uses (marks / total cells, never correctness)
//   not started -> dashed tile with a dot; today also says NEW
//   no puzzle / future -> plain number, not tappable (future stays hidden)

let calendarEl = null;
const puzzleJsonCache = new Map();

function getPuzzleJson(path) {
  if (!puzzleJsonCache.has(path)) {
    puzzleJsonCache.set(path, fetch(path).then(r => r.json()).catch(() => null));
  }
  return puzzleJsonCache.get(path);
}

function isoOf(year, month0, day) {
  return `${year}-${String(month0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

async function dayStatus(date) {
  const entry = state.index[date];
  if (date > todayISO()) return { kind: 'future' };
  if (!entry || !entry[state.kid]) return { kind: 'none' };
  const [puzzle, record] = await Promise.all([
    getPuzzleJson(entry[state.kid]),
    state.store.get(`${state.kid}-${date}`)
  ]);
  if (record && record.completed) return { kind: 'solved' };
  const valid = new Set();
  if (puzzle) puzzle.grids.forEach((g, gi) => puzzle.characters.forEach(ch => g.cols.forEach(col => valid.add(`${gi}:${ch.id}:${col.id}`))));
  const marked = record && record.marks ? Object.keys(record.marks).filter(k => valid.has(k)).length : 0;
  if (!marked || !puzzle) return { kind: 'open' };
  const total = puzzle.grids.reduce((sum, g) => sum + puzzle.characters.length * g.cols.length, 0);
  const percent = Math.min(99, Math.max(1, Math.round((marked / total) * 100)));
  return { kind: 'progress', percent };
}

function closeCalendar() {
  if (!calendarEl) return;
  calendarEl.remove();
  calendarEl = null;
  document.body.classList.remove('sheet-open');
  document.removeEventListener('keydown', onCalendarKey);
}

function onCalendarKey(e) {
  if (e.key === 'Escape') closeCalendar();
}

// Months you can page between: the month of the oldest puzzle up to this month.
function calendarBounds() {
  const oldest = state.availableDates[state.availableDates.length - 1] || todayISO();
  const [oy, om] = oldest.split('-').map(Number);
  const [ty, tm] = todayISO().split('-').map(Number);
  return { min: oy * 12 + (om - 1), max: ty * 12 + (tm - 1) };
}

async function openCalendar(year, month0) {
  // Make sure the puzzle on screen has its latest taps saved, so its day
  // in the calendar shows the right progress.
  if (saveDebounceTimer) await flushSave();
  if (year == null) {
    const [y, m] = (state.date || todayISO()).split('-').map(Number);
    year = y; month0 = m - 1;
  }

  const daysInMonth = new Date(year, month0 + 1, 0).getDate();
  const dates = Array.from({ length: daysInMonth }, (_, i) => isoOf(year, month0, i + 1));
  const statuses = await Promise.all(dates.map(dayStatus));

  const wasOpen = !!calendarEl;
  closeCalendar();
  calendarEl = buildCalendar(year, month0, dates, statuses, wasOpen);
  document.body.appendChild(calendarEl);
  document.body.classList.add('sheet-open');
  document.addEventListener('keydown', onCalendarKey);
  const closeBtn = calendarEl.querySelector('.cal-close');
  if (closeBtn && !wasOpen) closeBtn.focus({ preventScroll: true });
}

const CLOSE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
const ARROW_LEFT = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ARROW_RIGHT = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const RING_C = 100.53; // circumference of r=16

function buildCalendar(year, month0, dates, statuses, skipAnimation) {
  const kidName = state.kid === 'hana' ? 'Hana' : 'Perry';
  const kidIcon = state.kid === 'hana' ? 'panda' : 'cat-whiskers';
  const today = todayISO();
  const { min, max } = calendarBounds();
  const here = year * 12 + month0;
  const monthLabel = new Date(year, month0, 1).toLocaleDateString(undefined,
    { month: 'long', ...(year !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
  const tilts = [-8, 5, -3, 7, -6, 4, 9, -5];

  const cells = [];
  const lead = new Date(year, month0, 1).getDay();
  for (let i = 0; i < lead; i++) cells.push(el('span', { class: 'cal-day is-blank' }));

  dates.forEach((date, i) => {
    const n = i + 1;
    const s = statuses[i];
    const isToday = date === today;
    const current = date === state.date ? ' is-current' : '';
    const longDate = formatDateLabel(date);
    if (s.kind === 'future' || s.kind === 'none') {
      cells.push(el('span', { class: `cal-day is-${s.kind}` }, String(n)));
      return;
    }
    let cls = `cal-day is-${s.kind}${isToday ? ' is-today' : ''}${current}`;
    let label, inner;
    if (s.kind === 'solved') {
      label = `${longDate}, solved`;
      inner = [
        el('span', { class: 'cal-sticker', style: `--tilt:${tilts[n % tilts.length]}deg`, html: iconSvg(kidIcon, 30) }),
        el('span', { class: 'cal-num' }, String(n))
      ];
    } else if (s.kind === 'progress') {
      label = `${longDate}, ${s.percent}% filled in`;
      inner = [
        el('span', { class: 'cal-ring', html:
          `<svg viewBox="0 0 40 40" width="44" height="44" aria-hidden="true"><circle cx="20" cy="20" r="16" class="cal-ring-track"/><circle cx="20" cy="20" r="16" class="cal-ring-fill" stroke-dasharray="${(RING_C * s.percent / 100).toFixed(1)} ${RING_C}"/></svg>` }),
        el('span', { class: 'cal-ring-num' }, String(n))
      ];
    } else {
      label = `${longDate}, ${isToday ? 'new puzzle' : 'not started'}`;
      inner = [
        el('span', { class: 'cal-num-big' }, String(n)),
        isToday ? el('span', { class: 'cal-new' }, 'NEW') : el('span', { class: 'cal-dot' })
      ];
    }
    const btn = el('button', { class: cls, 'aria-label': isToday ? `Today, ${label}` : label }, inner);
    btn.addEventListener('click', async () => {
      closeCalendar();
      state.date = date;
      await loadPuzzleForDate(date);
      window.scrollTo({ top: 0 });
    });
    cells.push(btn);
  });

  const prev = el('button', { class: 'cal-nav', 'aria-label': 'Previous month', html: ARROW_LEFT });
  const next = el('button', { class: 'cal-nav', 'aria-label': 'Next month', html: ARROW_RIGHT });
  if (here <= min) prev.disabled = true;
  if (here >= max) next.disabled = true;
  prev.addEventListener('click', () => { const m = here - 1; openCalendar(Math.floor(m / 12), m % 12); });
  next.addEventListener('click', () => { const m = here + 1; openCalendar(Math.floor(m / 12), m % 12); });

  const closeBtn = el('button', { class: 'cal-close', 'aria-label': 'Close calendar', html: CLOSE_ICON });
  closeBtn.addEventListener('click', closeCalendar);

  const sheet = el('div', { class: 'cal-sheet' + (skipAnimation ? ' no-anim' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': `${kidName}'s puzzle calendar` }, [
    el('span', { class: 'cal-handle', 'aria-hidden': 'true' }),
    el('div', { class: 'cal-top' }, [
      el('p', { class: 'cal-title' }, `${kidName}'s puzzles`),
      closeBtn
    ]),
    el('div', { class: 'cal-month' }, [prev, el('h3', {}, monthLabel), next]),
    el('div', { class: 'cal-weekdays', 'aria-hidden': 'true' },
      ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => el('span', {}, d))),
    el('div', { class: 'cal-grid' }, cells),
    el('div', { class: 'cal-legend' }, [
      el('span', {}, [el('span', { class: 'cal-key cal-key-solved', html: iconSvg(kidIcon, 14) }), 'Solved']),
      el('span', {}, [el('span', { class: 'cal-key cal-key-ring' }), 'Started']),
      el('span', {}, [el('span', { class: 'cal-key cal-key-open' }), 'Not started'])
    ])
  ]);

  const overlay = el('div', { class: 'cal-overlay' + (skipAnimation ? ' no-anim' : '') }, [sheet]);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeCalendar(); });
  return overlay;
}

function formatDateLabel(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

// ---------- Status pill (final: one fixed-size capsule, fill-based) ----------

// Deliberately NOT the same definition onCheck() uses. An earlier version
// counted a row as "filled" the moment it had any single checked cell --
// which meant a kid could tap exactly one box per row (no elimination, no
// thought) and see the pill claim 100%. Caught in real use on 2026-10-18:
// a row with two conflicting checks and two still-blank cells still read
// as "done."
//
// This version is a plain box-filler: every cell the kid has marked at all
// (check OR cross) counts, divided by every cell in the puzzle (across all
// grids). It never looks at grid.solution, so it can't leak correctness the
// way a solved-based percent would -- but it also can't be faked by a
// handful of careless taps, since reaching a high percent means having
// actually gone through the grid, not just picked one answer per row.
function computeProgress() {
  const puzzle = state.puzzle;
  if (!puzzle) return { status: 'new', percent: 0 };
  if (state.completed) return { status: 'completed', percent: 100 };

  const totalBoxes = puzzle.grids.reduce((sum, grid) => sum + puzzle.characters.length * grid.cols.length, 0);
  const filled = state.cellState.size; // every marked cell, check or cross -- blank cells are never stored in the map
  const percent = totalBoxes ? Math.round((filled / totalBoxes) * 100) : 0;
  return { status: filled > 0 ? 'in-progress' : 'new', percent };
}

const CHECK_SVG_WHITE = '<svg viewBox="0 0 24 24" width="12" height="12"><path d="M5 12.5 L10 17.5 L19 6.5" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// One fixed-size capsule (same bounding box always -- see .status-capsule in
// styles.css) for all three states. A fill bar grows left-to-right inside it
// as a real, physical proportion of totalNeeded; the capsule itself never
// changes shape or size, only how much of it is colored in.
//
// Label text/icon is rendered TWICE, stacked exactly on top of itself: a
// base copy colored for legibility against the neutral empty track, and an
// identical white copy clipped (via clip-path) to only the filled portion.
// Wherever the fill has passed underneath, the white copy covers the base
// copy pixel-for-pixel, so the number (or "New"/"Solved") reads cleanly
// whether it's sitting on bare track, on the colored fill, or straddling
// the boundary between them -- verified at 6%, ~44%, 94% and 100% below.
// "New" state (2026-12-12, Chris picked the gift box from the design canvas):
// a little wrapped present that wiggles every few seconds, with sparkles --
// instead of the plain "New" text in the empty capsule. Same footprint as
// the capsule so the header doesn't jump when the kid makes a first mark.
const GIFT_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="3" y="10" width="18" height="11" rx="2" class="gift-box"/><rect x="2" y="7" width="20" height="4.5" rx="1.5" class="gift-lid"/><rect x="10.5" y="7" width="3" height="14" class="gift-ribbon"/><path d="M12 7 C9 1.5 4.5 4 8 7 Z M12 7 C15 1.5 19.5 4 16 7 Z" class="gift-ribbon"/></svg>';
const SPARKLE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z"/></svg>';

function buildNewGiftBadge() {
  return el('div', { class: 'status-pill status-gift', role: 'img', 'aria-label': 'New puzzle, not started yet' }, [
    el('span', { class: 'gift-icon', html: GIFT_SVG }),
    el('span', { class: 'gift-text' }, 'New!'),
    el('span', { class: 'gift-spark gift-spark-1', html: SPARKLE_SVG }),
    el('span', { class: 'gift-spark gift-spark-2', html: SPARKLE_SVG })
  ]);
}

function buildStatusCapsule({ status, percent }) {
  if (status === 'new') return buildNewGiftBadge();
  const pct = status === 'completed' ? 100 : percent;
  const isCompleted = status === 'completed';
  const label = isCompleted ? 'Solved' : `${percent}%`;
  const ariaLabel = isCompleted ? 'Puzzle solved' : `${percent}% filled in`;
  const checkIcon = isCompleted ? el('span', { class: 'capsule-check', html: CHECK_SVG_WHITE }) : null;

  return el('div', {
    class: 'status-pill status-capsule' + (isCompleted ? ' is-completed' : ' is-progress'),
    'aria-label': ariaLabel
  }, [
    el('div', { class: 'capsule-fill', style: `width:${pct}%` }),
    el('span', { class: 'capsule-text capsule-text-base' }, [label]),
    el('span', { class: 'capsule-text capsule-text-over', style: `clip-path: inset(0 ${100 - pct}% 0 0)` }, [
      checkIcon,
      label
    ].filter(Boolean))
  ]);
}

function buildStatusPillEl() {
  return buildStatusCapsule(computeProgress());
}

function refreshStatusPill() {
  const slot = document.getElementById('statusPillSlot');
  if (!slot) return;
  slot.innerHTML = '';
  slot.appendChild(buildStatusPillEl());
}

// ---------- Progress persistence ----------
//
// Added 2026-10-20: state.cellState used to be purely in-memory, reset to a
// blank Map on every load regardless of what was stored -- a kid who closed
// the app mid-puzzle lost every mark, and reopening an already-solved puzzle
// showed a blank grid with just the banner, not their actual answers.
//
// store.set() always overwrites the whole document (confirmed in
// completions-store.js -- no Firestore {merge:true}, no partial localStorage
// update), so every write here carries the FULL current progress --
// completed, completedAt, attempts, and marks -- never a partial object.
// completedAt lives in state (not just written inline at solve time) for the
// same reason: a later write that didn't know about it would erase it.

function serializeCellState() {
  return Object.fromEntries(state.cellState);
}

function deserializeCellState(marks) {
  return new Map(Object.entries(marks || {}));
}

function buildProgressDoc() {
  return {
    completed: state.completed,
    completedAt: state.completedAt,
    attempts: state.attempts,
    marks: serializeCellState()
  };
}

let saveDebounceTimer = null;

// Debounced: called on every single cell tap, so this avoids a store write
// per tap. onCheck()/onReset() bypass this and flush immediately instead,
// since those are already deliberate, infrequent actions.
function scheduleSave() {
  clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(flushSave, 500);
}

async function flushSave() {
  clearTimeout(saveDebounceTimer);
  saveDebounceTimer = null;
  if (!state.docId) return;
  await state.store.set(state.docId, buildProgressDoc());
}

// Best-effort safety net for "kid closes the browser/switches apps mid-tap"
// -- a debounced save still pending when the page is hidden/unloaded would
// otherwise just be lost. Fire-and-forget: can't reliably await inside these
// events, but store.set() is itself best-effort (see LocalCompletionsStore),
// so this matches the existing reliability bar rather than overpromising.
function flushPendingSaveIfAny() {
  if (saveDebounceTimer) flushSave();
}
window.addEventListener('pagehide', flushPendingSaveIfAny);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushPendingSaveIfAny();
});

// ---------- Puzzle loading ----------

async function loadPuzzleForDate(date) {
  const entry = state.index[date];
  const puzzleHost = document.getElementById('puzzleHost');
  if (!entry || !entry[state.kid]) {
    puzzleHost.innerHTML = '';
    puzzleHost.appendChild(el('p', { class: 'muted' }, 'No puzzle for this date yet.'));
    state.puzzle = null;
    refreshStatusPill();
    return;
  }

  // Cancel any save still pending for whatever puzzle was showing before --
  // it belongs to the old docId, not this one, and state.docId is about to
  // change out from under it.
  clearTimeout(saveDebounceTimer);
  saveDebounceTimer = null;

  const res = await fetch(entry[state.kid]);
  state.puzzle = await res.json();
  state.hintStep = 0;
  state.docId = `${state.kid}-${date}`;

  const record = await state.store.get(state.docId);
  state.completed = !!(record && record.completed);
  state.completedAt = (record && record.completedAt) || null;
  state.attempts = (record && record.attempts) || 0;
  // Restore marks from the stored document (missing entirely on a doc saved
  // before this change -- deserializeCellState(undefined) is just an empty
  // Map, identical to the old always-blank behavior).
  state.cellState = deserializeCellState(record && record.marks);
  // Drop saved marks for cells this puzzle doesn't have (added 2026-12-20:
  // e.g. a character swapped out after the kid started) so they can't skew
  // the progress percent or the calendar ring.
  const validKeys = new Set();
  state.puzzle.grids.forEach((g, gi) => state.puzzle.characters.forEach(ch => g.cols.forEach(col => validKeys.add(`${gi}:${ch.id}:${col.id}`))));
  for (const k of [...state.cellState.keys()]) if (!validKeys.has(k)) state.cellState.delete(k);

  renderPuzzle();
  refreshStatusPill();
}

// ---------- Puzzle rendering ----------

// A clue is either a plain sentence, or a witness statement
// {"text": "...", "speaker": "<character id>"} shown with that suspect's face
// (added 2026-12-19 for mystery cases; plain strings still work everywhere).
const MAGNIFIER_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="10" cy="10" r="6" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M14.5 14.5 L20 20" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/></svg>';

function clueText(clue) {
  return typeof clue === 'string' ? clue : clue.text;
}

function renderClue(puzzle, clue, i) {
  const speaker = typeof clue === 'string' ? null : puzzle.characters.find(c => c.id === clue.speaker);
  return el('div', { class: 'clue' + (speaker ? ' clue-statement' : '') }, [
    el('div', { class: 'badge' }, String(i + 1)),
    speaker ? el('span', { class: 'clue-speaker', html: iconSvg(speaker.icon, 30) }) : null,
    el('p', {}, speaker
      ? [el('strong', {}, `${speaker.label}: `), `\u201C${clue.text}\u201D`]
      : [clueText(clue)])
  ].filter(Boolean));
}

function renderPuzzle() {
  const host = document.getElementById('puzzleHost');
  host.innerHTML = '';

  const puzzle = state.puzzle;

  const heroIcon = (puzzle.characters && puzzle.characters[0] && puzzle.characters[0].icon) || 'stargazing';
  const heroTitle = puzzle.title || puzzle.theme || 'Today\'s Puzzle';

  if (state.date !== state.defaultDate) {
    host.appendChild(el('div', { class: 'viewing-past-banner' }, [
      el('span', {}, `📅 Viewing ${formatDateLabel(state.date)}`),
      el('button', { class: 'back-to-today-btn', id: 'backToTodayBtn' }, 'Back to today')
    ]));
  }

  host.appendChild(el('div', { class: 'mystery' }, [
    el('div', { class: 'puzzle-hero' }, [
      el('div', { class: 'puzzle-hero-badge', html: iconSvg(heroIcon, 32) }),
      el('div', { class: 'puzzle-hero-text' }, [
        // Plain static eyebrow -- never a tap target. The calendar-icon
        // button in the header is still how you get to past puzzles.
        el('p', { class: 'puzzle-date-eyebrow' }, formatDateLabel(state.date).toUpperCase()),
        el('h2', {}, heroTitle),
        puzzle.intro ? el('p', { class: 'muted' }, puzzle.intro) : null
      ])
    ]),
    state.completed ? el('div', { class: 'solved-banner' }, '✅ Already solved — tap Reset to play again.') : null,
    el('div', { class: 'clue-list' }, [
      ...puzzle.clues.map((clue, i) => renderClue(puzzle, clue, i)),
      // Mystery cases (2026-12-19): the evidence that points from the solved
      // grid to the culprit, shown from the start so the kid knows what to look for.
      puzzle.mystery ? el('div', { class: 'clue clue-evidence' }, [
        el('div', { class: 'badge evidence-badge', html: MAGNIFIER_ICON }),
        el('p', {}, [el('strong', {}, 'Evidence: '), puzzle.mystery.evidence])
      ]) : null
    ].filter(Boolean))
  ]));

  puzzle.grids.forEach((grid, gridIdx) => {
    host.appendChild(renderGrid(puzzle, grid, gridIdx));
  });

  host.appendChild(el('div', { class: 'legend' }, [
    el('span', {}, '👆 tap once: ✓'),
    el('span', {}, 'tap twice: ✗'),
    el('span', {}, 'tap again: clear')
  ]));

  host.appendChild(el('div', { class: 'controls' }, [
    el('button', { class: 'btn-ghost', id: 'hintBtn' }, '💡 Give me a hint'),
    el('button', { class: 'btn-primary', id: 'checkBtn' }, puzzle.mystery ? '\u{1F50E} Name the culprit' : 'Check my answer'),
    el('button', { class: 'btn-reset', id: 'resetBtn' }, 'Reset')
  ]));

  host.appendChild(el('div', { class: 'hint-box', id: 'hintBox' }));
  host.appendChild(el('div', { class: 'feedback neutral', id: 'feedback' }));

  document.getElementById('hintBtn').addEventListener('click', onHint);
  document.getElementById('checkBtn').addEventListener('click', onCheck);
  document.getElementById('resetBtn').addEventListener('click', showResetConfirm);
  const backBtn = document.getElementById('backToTodayBtn');
  if (backBtn) {
    backBtn.addEventListener('click', async () => {
      state.date = state.defaultDate;
      await loadPuzzleForDate(state.date);
    });
  }
}

function renderGrid(puzzle, grid, gridIdx) {
  const wrap = el('div', { class: 'grid-section' });
  wrap.appendChild(el('h3', {}, grid.colCategory.charAt(0).toUpperCase() + grid.colCategory.slice(1)));

  const gridWrap = el('div', { class: 'grid-wrap' });
  // 5-wide grids (added 2026-12-12) use a compact layout so all five columns
  // fit a ~375px phone without sideways scrolling -- see .cols-5 in styles.css.
  const table = el('table', { class: 'puzzle-grid' + (grid.cols.length >= 5 ? ' cols-5' : '') });

  const thead = el('thead');
  const headRow = el('tr', {}, [
    el('th'),
    ...grid.cols.map(col => el('th', {}, el('div', { class: 'col-head' }, [
      el('div', { html: iconSvg(col.icon) }),
      el('span', {}, col.label)
    ])))
  ]);
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = el('tbody');
  puzzle.characters.forEach(ch => {
    const tr = el('tr');
    tr.appendChild(el('th', { class: 'row-label' }, el('div', { class: 'row-head' }, [
      el('span', {}, ch.label),
      el('div', { html: iconSvg(ch.icon) })
    ])));
    grid.cols.forEach(col => {
      const key = `${gridIdx}:${ch.id}:${col.id}`;
      const td = el('td', { class: 'cell', 'data-key': key });
      applyCellVisual(td, state.cellState.get(key));
      td.addEventListener('click', () => {
        const current = state.cellState.get(key);
        const next = current === undefined ? 'check' : current === 'check' ? 'cross' : undefined;
        if (next === undefined) state.cellState.delete(key); else state.cellState.set(key, next);
        applyCellVisual(td, next);
        clearFeedback();
        refreshStatusPill();
        scheduleSave();
      });
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  gridWrap.appendChild(table);
  wrap.appendChild(gridWrap);
  return wrap;
}

const CHECK_MARK_SVG = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M5 12.5 L10 17.5 L19 6.5" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CROSS_MARK_SVG = '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';

function applyCellVisual(td, cellState) {
  td.dataset.state = cellState || 'blank';
  td.innerHTML = cellState === 'check' ? CHECK_MARK_SVG : cellState === 'cross' ? CROSS_MARK_SVG : '';
  td.classList.remove('pop');
  if (cellState === 'check' || cellState === 'cross') {
    // restart the pop animation even if the same state is reapplied
    void td.offsetWidth;
    td.classList.add('pop');
  }
}

function clearFeedback() {
  const fb = document.getElementById('feedback');
  if (fb) { fb.textContent = ''; fb.className = 'feedback neutral'; }
}

// ---------- Hint / Check / Reset ----------

function onHint() {
  const hints = state.puzzle.hints;
  const box = document.getElementById('hintBox');
  box.textContent = hints[state.hintStep % hints.length];
  box.classList.add('show');
  state.hintStep++;
}

async function onCheck() {
  const puzzle = state.puzzle;
  let correct = 0, wrong = 0, total = 0;
  const totalNeeded = puzzle.characters.length * puzzle.grids.length;

  puzzle.grids.forEach((grid, gridIdx) => {
    puzzle.characters.forEach(ch => {
      const key = `${gridIdx}:${ch.id}`;
      // find any 'check' cell in this row for this grid
      for (const col of grid.cols) {
        const cellKey = `${gridIdx}:${ch.id}:${col.id}`;
        if (state.cellState.get(cellKey) === 'check') {
          total++;
          if (grid.solution[ch.id] === col.id) correct++; else wrong++;
        }
      }
    });
  });

  state.attempts++;
  const feedback = document.getElementById('feedback');

  if (total < totalNeeded) {
    feedback.textContent = puzzle.mystery
      ? `Finish the grid first, Detective — then name the culprit! (${correct} matched so far)`
      : `You've matched ${correct} so far — keep going!`;
    feedback.className = 'feedback neutral';
  } else if (correct === totalNeeded && wrong === 0 && puzzle.mystery && !state.completed) {
    // Mystery case: the grid is right, so now the kid makes the accusation.
    // Naming the right suspect only counts with a correct grid, so it can't be guessed.
    feedback.textContent = '';
    feedback.className = 'feedback neutral';
    await flushSave();
    showAccuse();
  } else if (correct === totalNeeded && wrong === 0) {
    feedback.innerHTML = '🎉 You solved it!';
    feedback.className = 'feedback good';
    state.completed = true;
    state.completedAt = new Date().toISOString();
    await flushSave(); // carries marks + completed + completedAt + attempts together
    showCelebration();
  } else {
    feedback.innerHTML = puzzle.mystery
      ? `The evidence doesn't add up yet — ${correct} of ${totalNeeded} are right. Keep investigating!`
      : `Not quite yet — ${correct} of ${totalNeeded} are right. Keep trying!`;
    feedback.className = 'feedback bad';
    await flushSave();
  }
  refreshStatusPill();
}

async function onReset() {
  // Cancel any debounced save first -- otherwise a save scheduled just
  // before Reset could fire after store.delete() and silently recreate the
  // very document this is meant to erase.
  clearTimeout(saveDebounceTimer);
  saveDebounceTimer = null;
  state.cellState = new Map();
  state.hintStep = 0;
  state.attempts = 0;
  state.completed = false;
  state.completedAt = null;
  await state.store.delete(state.docId);
  const entry = state.index[state.date];
  renderPuzzle(entry.theme);
  refreshStatusPill();
}

// Added 2026-10-19: Reset used to wipe progress on a single tap, no
// confirmation at all -- real risk of an accidental tap erasing real
// progress. This is a cute, non-scary confirm step (see .confirm-card in
// styles.css for why it reuses the celebrate overlay's visual language
// instead of a native confirm()), not a warning dialog -- Reset has never
// been styled as alarming here and this doesn't change that.
function showResetConfirm() {
  const overlay = el('div', {
    class: 'confirm-overlay', id: 'resetConfirmOverlay',
    role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Clear the board?'
  }, [
    el('div', { class: 'confirm-card' }, [
      el('div', { class: 'confirm-icon' }, '🧹'),
      el('h2', {}, 'Clear the board?'),
      el('p', {}, "Poof! All your checks and crosses will disappear and you'll start fresh."),
      el('div', { class: 'confirm-actions' }, [
        el('button', { class: 'btn-ghost', id: 'resetCancelBtn' }, 'Never mind!'),
        el('button', { class: 'btn-primary', id: 'resetConfirmBtn' }, 'Yes, clear it!')
      ])
    ])
  ]);
  document.body.appendChild(overlay);

  const close = () => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);

  document.getElementById('resetCancelBtn').addEventListener('click', close);
  document.getElementById('resetConfirmBtn').addEventListener('click', async () => {
    close();
    await onReset();
  });
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
}

function launchConfetti(count = 44) {
  const colors = ['#2E8C7F', '#E8923C', '#4F9BD9', '#8E4C6B'];
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + 'vw';
    piece.style.background = colors[i % colors.length];
    piece.style.animationDuration = (2 + Math.random() * 1.5) + 's';
    piece.style.animationDelay = (Math.random() * 0.4) + 's';
    document.body.appendChild(piece);
    setTimeout(() => piece.remove(), 4000);
  }
}

// ---------- Mystery accusation (added 2026-12-19) ----------
// Shown only once the grid is fully correct. Picking the wrong suspect just
// closes it with a gentle nudge; the right one finishes the puzzle.
function showAccuse() {
  const puzzle = state.puzzle;
  const overlay = el('div', { class: 'celebrate-overlay', id: 'accuseOverlay' }, [
    el('div', { class: 'celebrate-card accuse-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': puzzle.mystery.question }, [
      el('div', { class: 'accuse-icon', html: MAGNIFIER_ICON.replace(/#fff/g, 'currentColor').replace('width="16" height="16"', 'width="34" height="34"') }),
      el('h2', {}, puzzle.mystery.question),
      el('p', {}, 'Your grid is right! Now look at the evidence and tap the culprit.'),
      el('div', { class: 'accuse-list' }, puzzle.characters.map(ch => {
        const b = el('button', { class: 'accuse-btn', 'aria-label': `Accuse ${ch.label}` }, [
          el('span', { class: 'accuse-face', html: iconSvg(ch.icon, 40) }),
          el('span', {}, ch.label)
        ]);
        b.addEventListener('click', () => onAccuse(ch.id, overlay));
        return b;
      })),
      el('button', { class: 'btn-reset accuse-cancel' }, 'Not yet')
    ])
  ]);
  overlay.querySelector('.accuse-cancel').addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  document.body.appendChild(overlay);
}

async function onAccuse(suspectId, overlay) {
  const puzzle = state.puzzle;
  overlay.remove();
  const feedback = document.getElementById('feedback');
  if (suspectId !== puzzle.mystery.culprit) {
    state.attempts++;
    const name = puzzle.characters.find(c => c.id === suspectId).label;
    feedback.textContent = `Hmm, it wasn't ${name}! Read the evidence again, Detective.`;
    feedback.className = 'feedback bad';
    await flushSave();
    return;
  }
  feedback.innerHTML = '🔎 Case closed!';
  feedback.className = 'feedback good';
  state.completed = true;
  state.completedAt = new Date().toISOString();
  await flushSave();
  showCelebration();
  refreshStatusPill();
}

// ---------- Celebration / ending screen ----------
// Any puzzle may carry an optional "ending": {"title", "text", "icon"?} -- a
// short story payoff (a culprit's confession for a mystery, or any other
// kind of ending). Without one, the plain "You solved it!" card shows.
function showCelebration() {
  const kidName = state.kid === 'hana' ? 'Hana' : 'Perry';
  const kidIcon = state.kid === 'hana' ? 'panda' : 'cat-whiskers';
  const ending = state.puzzle && state.puzzle.ending;
  const endingIcon = ending && (ending.icon ||
    (state.puzzle.mystery && (state.puzzle.characters.find(c => c.id === state.puzzle.mystery.culprit) || {}).icon));

  const overlay = el('div', { class: 'celebrate-overlay', id: 'celebrateOverlay' }, [
    el('div', { class: 'celebrate-card' + (ending ? ' ending-card' : '') }, ending ? [
      el('div', { class: 'celebrate-badge', html: iconSvg(endingIcon || kidIcon, 54) }),
      el('h2', {}, ending.title),
      el('p', { class: 'ending-text' }, ending.text),
      el('p', { class: 'ending-cheer' }, state.puzzle.mystery ? `Great detective work, ${kidName}! 🎉` : `Great job, ${kidName}! 🎉`),
      el('button', { class: 'btn-primary celebrate-close', id: 'celebrateClose' }, 'Awesome!')
    ] : [
      el('div', { class: 'celebrate-badge', html: iconSvg(kidIcon, 54) }),
      el('h2', {}, 'You solved it!'),
      el('p', {}, `Great job, ${kidName}! 🎉`),
      el('button', { class: 'btn-primary celebrate-close', id: 'celebrateClose' }, 'Awesome!')
    ])
  ]);
  document.body.appendChild(overlay);
  launchConfetti(70);

  const close = () => overlay.remove();
  document.getElementById('celebrateClose').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
}

boot();
