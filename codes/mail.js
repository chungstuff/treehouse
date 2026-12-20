// Secret Paws mail ciphers (2026-12-20, v1.1).
//
// Mail from friends is written in the NEWEST code the kid has learned at Spy
// School, so every letter is crackable and training makes the mail trickier.
// Each level's "mail" style in content.json says how; this file turns a style
// + a message into concrete cipher settings. The game freezes the result the
// first time a letter is opened, so a letter never changes under her.
//
// Pure functions, no DOM: codes.js uses them in the game, and
// tools/codetool.py runs them (via node) to check every letter in every style.

export const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// Riddles whose answer is the key number (checked by codetool.py too).
export const RIDDLES = [
  [4, 'The key is how many legs a cat has.'],
  [7, 'The key is how many days are in a week.'],
  [7, 'The key is how many colors are in a rainbow.'],
  [8, 'The key is how many legs a spider has.'],
  [10, 'The key is how many fingers are on two hands.'],
  [12, 'The key is how many months are in a year.'],
];

// Small seeded random numbers, so the same letter + style always gives the same code.
function rng(seedText) {
  let h = 2166136261;
  for (const ch of seedText) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => {
    h = (h + 0x6D2B79F5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const intIn = (r, [lo, hi]) => lo + Math.floor(r() * (hi - lo + 1));
const words = (plain) => plain.split(' ').map(w => w.replace(/[^A-Z']/g, '')).filter(Boolean);

function openingWords(plain) { // first word, or first two if the first is tiny ("I", "A")
  const w = words(plain);
  return (w[0].length < 2 && w[1] ? `${w[0]} ${w[1]}` : w[0]);
}

function derangement(r) { // an A-Z shuffle that never keeps a letter in place
  for (;;) {
    const k = [...A];
    for (let i = 25; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [k[i], k[j]] = [k[j], k[i]]; }
    if (k.every((c, i) => c !== A[i])) return k.join('');
  }
}

// style: a level's "mail" object from content.json. Returns cipher settings
// in the same shape as a training note's "cipher" (+ an optional crib word).
export function mailCipher(note, style, levelId) {
  const r = rng(`${note.id}|${levelId}`);
  const distinct = [...new Set([...note.plain].filter(c => A.includes(c)))];
  if (style.type === 'shift') {
    let shift = style.shift ?? intIn(r, style.shiftRange || [1, 25]);
    const c = { type: 'shift' };
    if (style.wheelStart != null) c.wheelStart = style.wheelStart;
    if (style.hide === 'startsWith') {
      c.keyHidden = true; c.keyHint = `The note starts with ${openingWords(note.plain)}.`;
    } else if (style.hide === 'riddle') {
      const [n, hint] = pick(r, RIDDLES); shift = n; c.keyHidden = true; c.keyHint = hint;
    }
    c.shift = shift;
    return { cipher: c };
  }
  // swap (substitution) code
  const key = derangement(r);
  const howMany = style.given === 'half' ? Math.ceil(distinct.length / 2) : style.given;
  const pool = [...distinct];
  const given = [];
  while (given.length < Math.min(howMany, pool.length)) given.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  const out = { cipher: { type: 'sub', key, given: given.sort() } };
  if (style.crib) {
    const ws = words(note.plain).filter(w => w.length >= 3 && w.length <= 6 && !w.includes("'"));
    out.crib = ws.length ? pick(r, ws) : words(note.plain)[0];
  }
  return out;
}

// The newest code a kid has learned = the last Spy School level she's finished.
// Returns its index, or -1 if she hasn't finished Level 1 yet (mail stays sealed).
export function newestLevel(levels, isSolved) {
  let best = -1;
  levels.forEach((lv, i) => { if (lv.notes.every(n => isSolved(n.id))) best = i; });
  return best;
}
