// Secret Paws -- a code-breaking game in the Treehouse (built 2026-12-20).
// Product plan: secret-paws-PRD.md (Kids' Games folder). Content: content.json,
// checked by tools/codetool.py. The coded text is computed here from each
// note's plain text + cipher settings -- never stored twice.
import { ICONS } from '../shared/icons.js';
import { loadProgress, saveProgress } from './progress.js';
import { mailCipher, newestLevel } from './mail.js';

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const SENDERS = {
  panda: ['Panda', 'panda'], 'red-panda': ['Red Panda', 'red-panda'], 'sweet-potato': ['Sweet Potato', 'cat-sweet-potato'],
  'white-fluffers': ['White Fluffers', 'polar-bear'], fox: ['Fox', 'fox'], koala: ['Koala', 'koala'], otter: ['Otter', 'otter'],
  rabbit: ['Rabbit', 'rabbit'], whiskers: ['Whiskers', 'cat-whiskers'], luna: ['Luna', 'cat-luna'], bella: ['Bella', 'cat-bella'],
  mushroom: ['Mushroom', 'cat-mushroom'],
};

const state = { kid: null, content: null, progress: null, note: null, fills: {}, selected: null, step: 0, done: false, misses: {} };
const root = document.getElementById('app');

// ---------- helpers ----------
function el(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null) continue;
    if (k === 'class') n.className = v; else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c != null && c !== false) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return n;
}
const face = (id, size = 40) => `<svg viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true">${ICONS[SENDERS[id][1]] || ''}</svg>`;
const senderName = (id) => SENDERS[id][0];
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function encode(plain, c) {
  return [...plain].map(ch => {
    const i = A.indexOf(ch);
    if (i < 0) return ch;
    return c.type === 'shift' ? A[(i + c.shift) % 26] : c.key[i];
  }).join('');
}
function truePlainFor(code, c) { // the real plain letter behind one code letter
  return c.type === 'shift' ? A[(A.indexOf(code) - c.shift + 26) % 26] : A[c.key.indexOf(code)];
}
const kidName = () => (state.kid === 'hana' ? 'Hana' : 'Perry');
const instant = () => state.kid === 'hana'; // Hana: letters check as she goes; Perry: on request

const HOME_ICON = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M4 11 L12 4 L20 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.5 9.5 V19 a1 1 0 0 0 1 1 H10 V15 h4 v5 h2.5 a1 1 0 0 0 1-1 V9.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const BACK_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const PAW = '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="15" rx="5.5" ry="4.6"/><circle cx="5.5" cy="9.5" r="2.4"/><circle cx="10" cy="5.8" r="2.4"/><circle cx="14" cy="5.8" r="2.4"/><circle cx="18.5" cy="9.5" r="2.4"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 11 V8 a4 4 0 0 1 8 0 V11" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>';

// ---------- boot ----------
async function boot() {
  state.content = await (await fetch('content.json')).json();
  renderPicker();
}

function renderPicker() {
  document.documentElement.removeAttribute('data-kid');
  root.innerHTML = '';
  const kidBtn = (kid, name, icon) => el('button', { class: 'kid-btn', 'data-kid': kid, onclick: () => pickKid(kid) }, [
    el('span', { class: 'kid-face', html: `<svg viewBox="0 0 40 40" width="64" height="64">${ICONS[icon]}</svg>` }),
    el('span', {}, name)
  ]);
  root.appendChild(el('div', { class: 'picker' }, [
    el('a', { class: 'round-btn picker-home', href: '../', 'aria-label': 'Back to the Treehouse', html: HOME_ICON }),
    el('div', { class: 'picker-logo', html: PAW }),
    el('h1', {}, 'Secret Paws'),
    el('p', {}, 'Who is cracking codes today?'),
    el('div', { class: 'kid-row' }, [kidBtn('hana', 'Hana', 'panda'), kidBtn('perry', 'Perry', 'cat-whiskers')])
  ]));
}

async function pickKid(kid) {
  state.kid = kid;
  document.documentElement.setAttribute('data-kid', kid);
  state.progress = await loadProgress(kid);
  state.progress.mail = state.progress.mail || {};
  if (!state.progress.welcomed) renderWelcome(); else renderHome();
}

// ---------- welcome note (first visit; reopen from "How it works") ----------
function renderWelcome() {
  root.innerHTML = '';
  window.scrollTo(0, 0);
  const w = state.content[state.kid].welcome;
  root.appendChild(el('div', { class: 'screen' }, [
    header('Secret Paws', { back: state.progress.welcomed ? renderHome : null }),
    el('div', { class: 'letter welcome' }, [
      el('div', { class: 'welcome-faces', html: w.from.map(f => face(f, 58)).join('') }),
      el('strong', { class: 'welcome-title' }, 'A note from your friends'),
      ...w.lines.map(t => el('p', {}, t)),
      el('p', { class: 'welcome-sign' }, `Love, ${w.from.map(senderName).join(' & ')}`)
    ]),
    el('button', { class: 'btn-primary welcome-go', onclick: () => {
      state.progress.welcomed = true; saveProgress(state.kid, state.progress); renderHome();
    } }, state.progress.welcomed ? 'Back home' : "Let's go!")
  ]));
}

// ---------- the trail (home) ----------
function allLevelNotes() { return state.content[state.kid].levels.flatMap(l => l.notes); }
function deliveriesSoFar() {
  const d = state.content[state.kid].deliveries;
  return Object.keys(d).filter(k => k <= todayISO()).sort().map(k => ({ date: k, note: d[k] }));
}
const solved = (id) => !!state.progress.solved[id];
function levelUnlocked(i) {
  if (i === 0) return true;
  return state.content[state.kid].levels[i - 1].notes.every(n => solved(n.id));
}

function header(title, { back } = {}) {
  return el('div', { class: 'top-bar' }, [
    back ? el('button', { class: 'round-btn', 'aria-label': 'Back', html: BACK_ICON, onclick: back })
         : el('a', { class: 'round-btn', href: '../', 'aria-label': 'Back to the Treehouse', html: HOME_ICON }),
    el('h1', { class: 'top-title' }, title),
    el('button', { class: 'avatar-btn', 'aria-label': `Playing as ${kidName()}, tap to switch`, onclick: renderPicker,
      html: `<svg viewBox="0 0 40 40" width="30" height="30">${ICONS[state.kid === 'hana' ? 'panda' : 'cat-whiskers']}</svg>` })
  ]);
}

function mailDates() { return Object.keys(state.content[state.kid].deliveries).sort(); }
function nextMailDate() { return mailDates().find(d => d > todayISO()); }
function prettyDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

// A letter from a friend, resolved into a playable note: written in the newest
// code she has learned, frozen the first time she opens it.
function mailNote(date) {
  const base = state.content[state.kid].deliveries[date];
  const levels = state.content[state.kid].levels;
  let saved = state.progress.mail[base.id];
  if (!saved) {
    const li = Math.max(0, newestLevel(levels, solved));
    saved = { level: li, ...mailCipher(base, levels[li].mail, levels[li].id) };
  }
  return { ...base, cipher: saved.cipher, crib: saved.crib, mailLevel: saved.level, _mail: saved };
}
function openMail(date) {
  const n = mailNote(date);
  if (!state.progress.mail[n.id]) { // freeze it now; drop fills from any older version of this letter
    state.progress.mail[n.id] = n._mail;
    delete state.progress.fills[n.id];
    saveProgress(state.kid, state.progress);
  }
  openNote(n, { delivery: date });
}

function renderHome() {
  root.innerHTML = '';
  window.scrollTo(0, 0);
  const levels = state.content[state.kid].levels;
  const deliveries = deliveriesSoFar();
  const mailOpen = newestLevel(levels, solved) >= 0;
  const parts = [header('Secret Paws')];

  // ---- My Mail: letters from friends, Sundays + Wednesdays ----
  parts.push(el('p', { class: 'section-label' }, 'My Mail'));
  const nxt = nextMailDate();
  const nextLine = nxt ? el('small', { class: 'mail-next' }, `Next mail: ${prettyDate(nxt)}`) : null;
  if (!mailOpen) {
    parts.push(el('div', { class: 'mail-sealed' }, [
      el('span', { class: 'delivery-env', html: envelopeSVG() }),
      el('span', { class: 'delivery-text' }, [
        el('strong', {}, deliveries.length ? `${deliveries.length === 1 ? 'A letter is' : `${deliveries.length} letters are`} waiting!` : 'Your mailbox is empty'),
        el('span', {}, 'Finish Level 1 at Spy School to crack your mail.'),
        nextLine
      ]),
      el('span', { class: 'lock-badge', html: LOCK })
    ]));
  } else if (!deliveries.length) {
    parts.push(el('div', { class: 'mail-sealed' }, [el('span', { class: 'delivery-text' }, [el('strong', {}, 'No mail yet'), nextLine])]));
  } else {
    const list = [...deliveries].reverse(); // newest first; unopened ones stay until cracked
    parts.push(el('div', { class: 'mail-stack' }, [
      ...list.map(d => {
        const isNew = !solved(d.note.id);
        return el('button', { class: 'delivery' + (isNew ? ' is-new' : ' is-read'), onclick: () => openMail(d.date) }, [
          el('span', { class: 'delivery-env', html: isNew ? envelopeSVG() : face(d.note.from, 40) }),
          el('span', { class: 'delivery-text' }, [
            el('strong', {}, `From ${senderName(d.note.from)}`),
            el('small', {}, isNew ? 'Secret note! Tap to crack it' : 'Cracked! Tap to read it again')
          ]),
          isNew ? el('span', { class: 'new-pill' }, 'New!') : el('span', { class: 'done-paw', html: PAW })
        ]);
      }),
      nextLine
    ]));
  }

  // ---- Spy School: the training trail, open any time ----
  parts.push(el('p', { class: 'section-label' }, 'Spy School'));
  parts.push(el('p', { class: 'section-help' }, 'Learn a new code at each level. Your mail uses the newest code you know!'));
  const trail = el('ol', { class: 'trail' });
  levels.forEach((lv, i) => {
    const open = levelUnlocked(i);
    const got = lv.notes.filter(n => solved(n.id)).length;
    const complete = got === lv.notes.length;
    const next = lv.notes.find(n => !solved(n.id)) || lv.notes[0];
    trail.appendChild(el('li', { class: 'trail-step' + (open ? '' : ' is-locked') + (complete ? ' is-done' : '') }, [
      el('button', { class: 'trail-node', disabled: open ? null : 'disabled', 'aria-label': `Level ${i + 1}: ${lv.title}${open ? '' : ' (locked)'}`,
        onclick: () => open && openNote(next, { level: i }) }, [
        el('span', { class: 'trail-num', html: open ? String(i + 1) : LOCK }),
        el('span', { class: 'trail-info' }, [
          el('strong', {}, lv.title),
          el('span', { class: 'trail-paws' }, lv.notes.map(n => el('span', { class: 'mini-paw' + (solved(n.id) ? ' is-on' : ''), html: PAW })))
        ])
      ])
    ]));
  });
  parts.push(trail);
  const count = Object.keys(state.progress.solved).length;
  parts.push(el('div', { class: 'home-foot' }, [
    el('button', { class: 'btn-ghost', onclick: renderMailbox }, `\uD83D\uDCEC Cracked notes (${count})`),
    el('button', { class: 'btn-ghost', onclick: renderWelcome }, 'How it works')
  ]));
  root.appendChild(el('div', { class: 'screen' }, parts));
}

function envelopeSVG() {
  return `<svg viewBox="0 0 64 46" width="64" height="46" aria-hidden="true"><rect x="2" y="4" width="60" height="40" rx="6" fill="#FFF8EC" stroke="#E2C79C" stroke-width="2"/><path d="M4 8 L32 28 L60 8" fill="none" stroke="#E2C79C" stroke-width="2.4" stroke-linejoin="round"/><circle cx="32" cy="27" r="9" fill="#E5604F"/><g fill="#fff" transform="translate(23 18) scale(0.75)">${PAW.replace(/<\/?svg[^>]*>/g, '')}</g></svg>`;
}

// ---------- mailbox ----------
function renderMailbox() {
  root.innerHTML = '';
  window.scrollTo(0, 0);
  const notes = [...allLevelNotes(), ...deliveriesSoFar().filter(d => solved(d.note.id)).map(d => mailNote(d.date))].filter(n => solved(n.id));
  root.appendChild(el('div', { class: 'screen' }, [
    header('Cracked notes', { back: renderHome }),
    notes.length ? el('ul', { class: 'mail-list' }, notes.map(n => el('li', {}, [
      el('button', { class: 'mail-item', onclick: () => openNote(n, { reread: true }) }, [
        el('span', { class: 'mail-face', html: face(n.from, 36) }),
        el('span', {}, [el('strong', {}, senderName(n.from)), el('span', {}, n.plain)])
      ])
    ]))) : el('p', { class: 'empty' }, 'No notes cracked yet. Start at Spy School!')
  ]));
}

// ---------- decoding a note ----------
function openNote(note, ctx = {}) {
  state.note = note; state.ctx = ctx;
  const c = note.cipher;
  const saved = state.progress.fills[note.id];
  state.fills = {};
  state.locked = new Set();
  if (solved(note.id)) {
    for (const ch of new Set(encode(note.plain, c))) if (A.includes(ch)) { state.fills[ch] = truePlainFor(ch, c); state.locked.add(ch); }
  } else {
    if (saved) Object.assign(state.fills, saved);
    if (c.type === 'sub') for (const p of c.given || []) { const code = c.key[A.indexOf(p)]; state.fills[code] = p; state.locked.add(code); }
  }
  state.step = solved(note.id) ? c.shift || 0 : (c.startStep ?? 0);
  // the key starts locked when it's handed to her (or the note is done); otherwise she sets it first
  state.keyLocked = solved(note.id) || c.startStep != null;
  state.stripScroll = null; state.stripCentered = null; // a new note re-centers the strip
  state.done = solved(note.id);
  state.misses = {};
  // crossword-style: the first empty box is ready for typing
  state.selected = state.done ? null : (codeLettersInOrder().find(x => !state.fills[x] && !state.locked.has(x)) || null);
  renderNote();
}

function codeLettersInOrder() {
  const code = encode(state.note.plain, state.note.cipher);
  return [...code].filter(ch => A.includes(ch));
}

function renderNote() {
  const note = state.note, c = note.cipher;
  root.innerHTML = '';
  const code = encode(note.plain, c);

  const words = code.split(' ').map(w => el('span', { class: 'word' }, [...w].map(ch => {
    if (!A.includes(ch)) return el('span', { class: 'punct' }, ch);
    const fill = state.fills[ch];
    const ok = fill && fill === truePlainFor(ch, c);
    const cls = 'tile' + (state.selected === ch ? ' is-selected' : '') + (fill ? ' is-filled' : '') +
      ((state.locked.has(ch) || (fill && ok && (instant() || state.done))) ? ' is-right' : '');
    return el('button', { class: cls, 'data-code': ch, 'aria-label': `Code letter ${ch}${fill ? `, your letter ${fill}` : ', empty'}`,
      onclick: () => selectTile(ch) }, [el('span', { class: 'tile-code' }, ch), el('span', { class: 'tile-plain' }, fill || '')]);
  })));

  const keyLine = c.type === 'shift'
    ? (c.keyHidden ? el('div', { class: 'key-chip is-secret' }, [el('strong', {}, 'Key: ?'), ` ${c.keyHint}`])
                   : el('div', { class: 'key-chip' }, [el('strong', {}, `Key: ${c.shift}`), ' Set the key to this number, then lock it in.']))
    : el('div', { class: 'key-chip' }, [el('strong', {}, 'Swap code!'), note.crib ? ` Clue word: ${note.crib}` : ' Use the key card below.']);

  const parts = [
    header(state.ctx.delivery ? 'My Mail' : state.ctx.level != null ? `Spy School \u00B7 Level ${state.ctx.level + 1}` : 'Cracked notes', { back: renderHome }),
    el('div', { class: 'letter' }, [
      el('div', { class: 'letter-head' }, [
        el('span', { class: 'letter-face', html: face(note.from, 46) }),
        el('div', {}, [el('strong', {}, `A secret note from ${senderName(note.from)}`),
          state.ctx.level != null ? el('span', {}, state.content[state.kid].levels[state.ctx.level].teach)
            : note.mailLevel != null ? el('span', {}, `Written in a code from Spy School: ${state.content[state.kid].levels[note.mailLevel].title} (Level ${note.mailLevel + 1}).`) : null])
      ]),
      keyLine,
      (() => { // tiles shrink so the longest word always fits the screen (2026-12-20: CATNAPPER! overflowed)
        const longest = Math.max(...code.split(' ').map(w => w.length));
        const avail = Math.min(560, window.innerWidth) - 32 - 34;
        const w = Math.max(22, Math.min(34, Math.floor((avail - (longest - 1) * 4) / longest)));
        return el('div', { class: 'message', role: 'group', 'aria-label': 'The coded note', style: `--tile-w:${w}px` }, words);
      })()
    ]),
    c.type === 'shift' ? stripBlock() : keyCard(),
    state.done ? null : keyboard(),
    state.done ? el('div', { class: 'done-row' }, [
      el('p', { class: 'reply' }, [el('span', { html: face(note.from, 30) }), `${senderName(note.from)}: \u201C${note.after}\u201D`]),
      nextButton()
    ]) : (instant() ? null : el('button', { class: 'btn-primary check-btn', onclick: checkNote }, 'Check my note')),
    el('p', { class: 'feedback', id: 'feedback', 'aria-live': 'polite' })
  ];
  root.appendChild(el('div', { class: 'screen note-screen' }, parts));
  if (c.type === 'shift') placeStrip();
}

function selectTile(ch) {
  if (state.done) return;
  state.selected = state.locked.has(ch) ? null : ch;
  renderNote();
}

function keyboard() {
  // QWERTY, like a real keyboard -- both girls know one (2026-12-20 beta feedback)
  const key = (k) => el('button', { class: 'key', onclick: () => fill(k), 'aria-label': `Letter ${k}` }, k);
  const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map((r, i) => el('div', { class: 'key-row' }, [
    ...[...r].map(key),
    i === 2 ? el('button', { class: 'key key-erase', onclick: () => fill(null), 'aria-label': 'Erase' }, '\u232B') : null
  ]));
  const waiting = state.note.cipher.type === 'shift' && !state.keyLocked;
  return el('div', { class: 'keyboard' + (state.selected && !waiting ? '' : ' is-idle') }, [
    el('p', { class: 'keyboard-hint' }, waiting ? 'Lock in the key first \uD83D\uDD12' : state.selected ? `Type the real letter for ${state.selected}` : 'Tap a box in the note, then type its real letter.'),
    el('div', { class: 'keys' }, rows)
  ]);
}

function fill(letter) {
  const ch = state.selected;
  if (!ch || state.locked.has(ch)) return;
  const c = state.note.cipher;
  if (c.type === 'shift' && !state.keyLocked) { wiggleLock(); return; } // set + lock the key first
  if (letter == null) { delete state.fills[ch]; }
  else {
    // one real letter can only stand for one code letter: clear it elsewhere
    for (const [k, v] of Object.entries(state.fills)) if (v === letter && k !== ch && !state.locked.has(k)) delete state.fills[k];
    state.fills[ch] = letter;
    if (instant()) {
      if (letter === truePlainFor(ch, c)) { state.locked.add(ch); cheer(); }
      else {
        state.misses[ch] = (state.misses[ch] || 0) + 1;
        wiggle(ch); setTimeout(() => { if (state.fills[ch] === letter) { delete state.fills[ch]; renderNote(); showNudge(ch); } }, 650);
      }
    }
  }
  // move on to the next empty tile
  const order = codeLettersInOrder();
  const nextEmpty = order.find(x => !state.fills[x]);
  const wrongNow = letter && instant() && !state.locked.has(ch);
  state.selected = !letter || wrongNow ? ch : (nextEmpty || null); // a wrong guess keeps her on the same letter
  persistFills();
  renderNote();
  if (letter && instant() && state.locked.has(ch)) wiggle(ch, 'pop');
  if (isComplete()) finish();
}

// After two misses on the same letter, point her at the tool -- never the answer.
function showNudge(ch) {
  if ((state.misses[ch] || 0) < 2) return;
  const c = state.note.cipher, f = document.getElementById('feedback');
  if (!f) return;
  if (c.type !== 'shift') { f.textContent = `Look at the words around ${ch}. What letter would make them real words?`; return; }
  if (c.keyHidden) f.textContent = `Tip: try another key -- unlock, drag the bottom row, lock it in. ${c.keyHint}`;
  else if (state.step !== c.shift) f.textContent = `Tip: is the key set to ${c.shift}? Unlock it and drag the bottom row.`;
  else f.textContent = `Tip: find ${ch} on the inside ring. Read the letter right outside it!`;
}

function moveSelection(dir) {
  const order = [...new Set(codeLettersInOrder())].filter(x => !state.locked.has(x));
  if (!order.length) return;
  const i = order.indexOf(state.selected);
  state.selected = order[(i + dir + order.length) % order.length];
  renderNote();
}

// A real keyboard (Mac, iPad keyboard) works too: letters fill, Backspace erases, arrows move.
document.addEventListener('keydown', (e) => {
  if (!state.note || state.done || !document.querySelector('.note-screen') || document.querySelector('.overlay')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toUpperCase();
  if (k.length === 1 && A.includes(k)) { e.preventDefault(); fill(k); }
  else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); fill(null); }
  else if (e.key === 'ArrowRight' || e.key === 'Tab') { e.preventDefault(); moveSelection(e.shiftKey ? -1 : 1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); moveSelection(-1); }
});

function persistFills() {
  state.progress.fills[state.note.id] = state.fills;
  saveProgress(state.kid, state.progress);
}

function wiggle(ch, kind = 'shake') {
  requestAnimationFrame(() => document.querySelectorAll(`.tile[data-code="${ch}"]`).forEach(t => {
    t.classList.remove('anim-shake', 'anim-pop'); void t.offsetWidth; t.classList.add(kind === 'pop' ? 'anim-pop' : 'anim-shake');
    if (kind !== 'pop') t.classList.add('is-wrong');
  }));
}
function cheer() { /* a tiny sparkle hook -- the pop animation does the work */ }

function isComplete() {
  const c = state.note.cipher;
  return codeLettersInOrder().every(ch => state.fills[ch] === truePlainFor(ch, c));
}

function checkNote() {
  const c = state.note.cipher;
  let right = 0, wrong = 0;
  const distinct = [...new Set(codeLettersInOrder())];
  for (const ch of distinct) {
    if (!state.fills[ch]) continue;
    if (state.fills[ch] === truePlainFor(ch, c)) { state.locked.add(ch); right++; }
    else { wrong++; }
  }
  const empty = distinct.filter(ch => !state.fills[ch]).length;
  renderNote();
  const fb = document.getElementById('feedback');
  if (isComplete()) return finish();
  distinct.filter(ch => state.fills[ch] && state.fills[ch] !== truePlainFor(ch, c)).forEach(ch => wiggle(ch));
  setTimeout(() => {
    for (const ch of distinct) if (state.fills[ch] && state.fills[ch] !== truePlainFor(ch, c)) delete state.fills[ch];
    persistFills(); renderNote();
    const f = document.getElementById('feedback');
    f.textContent = wrong ? `${right} letters locked in! ${wrong} didn't fit yet \u2014 they've been cleared. ${empty ? `${empty} still to go.` : ''}`
                          : `${right} letters locked in! ${empty} still to go.`;
  }, 700);
  fb.textContent = 'Checking...';
}

function finish() {
  const note = state.note;
  state.done = true;
  state.progress.solved[note.id] = new Date().toISOString();
  delete state.progress.fills[note.id];
  saveProgress(state.kid, state.progress);
  renderNote();
  showCelebration(note);
}

function nextNoteAfter(note) {
  const notes = allLevelNotes();
  const i = notes.findIndex(n => n.id === note.id);
  if (i < 0) return null;
  for (let j = i + 1; j < notes.length; j++) {
    const lvIndex = state.content[state.kid].levels.findIndex(l => l.notes.some(n => n.id === notes[j].id));
    if (!solved(notes[j].id) && levelUnlocked(lvIndex)) return { note: notes[j], level: lvIndex };
  }
  return null;
}
function nextButton() {
  const nxt = nextNoteAfter(state.note);
  return nxt ? el('button', { class: 'btn-primary', onclick: () => openNote(nxt.note, { level: nxt.level }) }, 'Next note \u2192')
             : el('button', { class: 'btn-primary', onclick: renderHome }, 'Back home');
}

function showCelebration(note) {
  const overlay = el('div', { class: 'overlay' }, [
    el('div', { class: 'celebrate' }, [
      el('div', { class: 'stamp', html: face(note.from, 70) }),
      el('h2', {}, 'You cracked it!'),
      el('div', { class: 'paper' }, note.plain),
      el('p', { class: 'reply' }, `${senderName(note.from)}: \u201C${note.after}\u201D`),
      el('div', { class: 'celebrate-row' }, [
        (() => { const nxt = nextNoteAfter(note);
          return nxt ? el('button', { class: 'btn-primary', onclick: () => { overlay.remove(); openNote(nxt.note, { level: nxt.level }); } }, 'Next note \u2192')
                     : el('button', { class: 'btn-primary', onclick: () => { overlay.remove(); renderHome(); } }, 'Back home'); })(),
        el('button', { class: 'btn-ghost', onclick: () => overlay.remove() }, 'Stay here')
      ])
    ])
  ]);
  document.body.appendChild(overlay);
  confetti();
}

function confetti() {
  const colors = ['#FF8FB1', '#FFD66B', '#7FD1A8', '#8EC5FF', '#B49CE0'];
  for (let i = 0; i < 60; i++) {
    const p = el('span', { class: 'confetti' });
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = Math.random() * 0.4 + 's';
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 3200);
  }
}

// ---------- the code strip (shift codes) ----------
// A "cipher slide": replaced the decoder wheel on 2026-12-20 (the wheel took most
// of a phone screen). Top row: real letters, fixed. Bottom row: code letters,
// moved by state.step, so the code letter under real letter i is A[(i + step) % 26].
// Two modes, shown by a padlock (decided with Chris 2026-12-20):
//   unlocked -- SET THE KEY: dragging the bottom row moves it, snapping step by
//               step (the number counts live); the keyboard waits.
//   locked   -- the key is locked in: a swipe moves the whole tape together to
//               look around (it wraps after Z), and the selected code letter glides
//               to the middle. Tap the lock to change the key again.
// It shows no answers: the selected code letter glows, never the real letter above it.
const COL = 32;          // px per letter column (matches .strip-col in codes.css)
const COPIES = 3;        // columns: 3 alphabets, so there is always more to swipe to
const mod = (n) => ((n % 26) + 26) % 26;
const PADLOCK = (open) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor"/><path d="${open ? 'M8 11 V7 a4 4 0 0 1 7.6 -1.7' : 'M8 11 V8 a4 4 0 0 1 8 0 V11'}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>`;

function stripBlock() {
  const s = state.step, sel = state.selected, lockedIn = state.keyLocked;
  const cols = [];
  for (let k = 0; k < 26 * COPIES; k++) cols.push(el('div', { class: 'strip-col' }, [el('span', {}, A[k % 26])]));
  // bottom track runs from column -26 to 26*(COPIES+1), so any step of -1..26 is covered
  const cells = [];
  for (let k = -26; k < 26 * (COPIES + 1); k++) {
    const L = A[mod(k)];
    cells.push(el('div', { class: 'strip-cell' + (sel === L ? ' is-hit' : '') }, [el('span', {}, L)]));
  }
  const track = el('div', { class: 'strip-track', style: `transform: translateX(${-(26 + (state.stepFrom ?? s)) * COL}px)` }, cells);
  const turn = (d) => { if (state.keyLocked || state.done) return; state.stepFrom = state.step; state.stepTo = state.step + d; state.step = mod(state.step + d); renderNote(); };
  const toggle = () => {
    if (state.done) return;
    state.keyLocked = !state.keyLocked; state.stripCentered = null; renderNote();
  };
  const readout = el('div', { class: 'readout is-idle' }, state.done ? 'Cracked!' :
    !lockedIn ? 'Drag the bottom row to set the key. Then tap the lock!' :
    sel ? `Find ${sel} on the bottom row. Which letter is right above it?` : 'Tap a box in the note to start.');
  return el('div', { class: 'tool' + (lockedIn ? ' is-locked' : ' is-setting') }, [
    el('div', { class: 'strip-head' }, [
      el('button', { class: 'round-btn', 'aria-label': 'Key one step back', disabled: lockedIn ? 'disabled' : null, onclick: () => turn(-1) }, '\u25C0'),
      el('span', { class: 'strip-num' }, [el('span', { class: 'strip-num-label' }, 'Key'), el('strong', { id: 'strip-step' }, String(s))]),
      el('button', { class: 'round-btn', 'aria-label': 'Key one step forward', disabled: lockedIn ? 'disabled' : null, onclick: () => turn(1) }, '\u25B6'),
      el('button', { class: 'lock-btn' + (lockedIn ? ' is-locked' : ''), id: 'key-lock', disabled: state.done ? 'disabled' : null,
        'aria-label': lockedIn ? 'Key locked in. Tap to change the key' : 'Lock in the key', 'aria-pressed': lockedIn ? 'true' : 'false', onclick: toggle },
        [el('span', { html: PADLOCK(!lockedIn) }), el('span', {}, lockedIn ? 'Locked' : 'Lock it')])
    ]),
    el('div', { class: 'strip', role: 'img', 'aria-label': `Code strip, key ${s}, ${lockedIn ? 'locked' : 'unlocked'}` }, [
      el('div', { class: 'strip-scroll', id: 'strip-scroll' }, [
        el('div', { class: 'strip-inner', style: `width:${26 * COPIES * COL}px` }, [
          el('div', { class: 'strip-row strip-real' }, cols),
          el('div', { class: 'strip-row strip-code', id: 'strip-code' }, [track])
        ])
      ])
    ]),
    el('p', { class: 'tool-help' }, 'Top = real letters \u00B7 Bottom = code letters'),
    readout
  ]);
}

function wiggleLock() {
  const b = document.getElementById('key-lock');
  if (!b) return;
  b.classList.remove('anim-shake'); void b.offsetWidth; b.classList.add('anim-shake');
  const f = document.getElementById('feedback');
  if (f) f.textContent = 'Set the key and lock it in first!';
}

// After each render: keep where she had swiped to, animate a step-button press,
// glide her selected code letter to the middle (locked), or wire up dragging (unlocked).
function placeStrip() {
  const sc = document.getElementById('strip-scroll');
  if (!sc) return;
  const one = 26 * COL;
  sc.scrollLeft = state.stripScroll ?? one; // start on the middle alphabet
  const track = sc.querySelector('.strip-track');
  if (state.stepTo != null) {
    const to = state.stepTo;
    state.stepFrom = state.stepTo = null;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      track.classList.add('is-sliding');
      track.style.transform = `translateX(${-(26 + to) * COL}px)`;
    }));
    // 25 -> 26 or 0 -> -1 is drawn as a real one-step slide, then quietly reset to 0 / 25
    let settled = false;
    const settle = () => {
      if (settled || !sc.isConnected) return; settled = true; // a newer render replaced this strip
      track.classList.remove('is-sliding');
      track.style.transform = `translateX(${-(26 + mod(to)) * COL}px)`;
    };
    track.addEventListener('transitionend', settle, { once: true });
    setTimeout(settle, 500); // reduced motion: no transition, so no transitionend
  } else if (state.keyLocked) {
    centerSelected(sc, state.stripCentered != null);
  }
  if (!state.keyLocked && !state.done) dragToSetKey(sc, track);
  let t;
  sc.onscroll = () => {
    state.stripScroll = sc.scrollLeft;
    clearTimeout(t);
    t = setTimeout(() => { // wrap: stay in the middle alphabet so there is always more to swipe
      if (sc.scrollLeft < one * 0.5) sc.scrollLeft += one;
      else if (sc.scrollLeft > one * 1.5) sc.scrollLeft -= one;
      state.stripScroll = sc.scrollLeft;
    }, 150);
  };
}

// Unlocked: drag the bottom row. Dragging left by one column = one step more.
function dragToSetKey(sc, track) {
  const row = document.getElementById('strip-code'), num = document.getElementById('strip-step');
  let x0 = null, start = 0, id = null;
  const show = (dx) => {
    const raw = start - dx / COL; // fractional step while dragging
    track.style.transform = `translateX(${-(26 + raw) * COL}px)`;
    num.textContent = String(mod(Math.round(raw)));
  };
  row.addEventListener('pointerdown', (e) => {
    x0 = e.clientX; start = state.step; id = e.pointerId;
    row.setPointerCapture(id); track.classList.remove('is-sliding'); row.classList.add('is-grabbed');
  });
  row.addEventListener('pointermove', (e) => { if (x0 != null && e.pointerId === id) show(e.clientX - x0); });
  const end = (e) => {
    if (x0 == null || e.pointerId !== id) return;
    const raw = start - (e.clientX - x0) / COL, snap = Math.round(raw);
    x0 = null; row.classList.remove('is-grabbed');
    // snap from where the finger let go to the nearest step, then settle into 0..25
    state.stepFrom = raw; state.stepTo = snap; state.step = mod(snap);
    if (Math.abs(raw - snap) < 0.02 && snap === mod(snap)) { state.stepFrom = state.stepTo = null; }
    renderNote();
  };
  row.addEventListener('pointerup', end);
  row.addEventListener('pointercancel', end);
}

function centerSelected(sc, smooth) {
  const ch = state.selected;
  if (!ch || !sc.isConnected) return;
  const key = `${ch}:${state.step}`;
  if (state.stripCentered === key) return;
  state.stripCentered = key;
  const col = mod(A.indexOf(ch) - state.step); // the column the code letter sits in
  const view = sc.clientWidth, cur = sc.scrollLeft + view / 2;
  let best = null;
  for (let m = 0; m < COPIES; m++) {
    const x = (col + 26 * m) * COL + COL / 2;
    if (best == null || Math.abs(x - cur) < Math.abs(best - cur)) best = x;
  }
  const target = Math.max(0, best - view / 2);
  if (Math.abs(target - sc.scrollLeft) < 1) return;
  sc.scrollTo({ left: target, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
}

// ---------- the key card (swap codes) ----------
function keyCard() {
  const c = state.note.cipher;
  const used = [...new Set(codeLettersInOrder())].sort();
  return el('div', { class: 'tool' }, [
    el('p', { class: 'tool-title' }, 'Key card'),
    el('p', { class: 'tool-help' }, 'Top = code letter. Bottom = the real letter you think it is.'),
    el('div', { class: 'keycard' }, used.map(ch => el('button', {
      class: 'kc' + (state.locked.has(ch) ? ' is-given' : '') + (state.selected === ch ? ' is-selected' : ''),
      onclick: () => selectTile(ch), 'aria-label': `Code ${ch}${state.fills[ch] ? ` is ${state.fills[ch]}` : ''}`
    }, [el('span', { class: 'kc-code' }, ch), el('span', { class: 'kc-plain' }, state.fills[ch] || '\u00B7')]))),
    el('ul', { class: 'tips' }, [
      el('li', {}, 'E is the most common letter in English. Look for the code letter that shows up most!'),
      el('li', {}, 'A one-letter word is almost always A or I.'),
      state.note.crib ? el('li', {}, `The word ${state.note.crib} is hiding in this note. Where could it fit?`) : null
    ])
  ]);
}

boot();
