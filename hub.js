// Treehouse hub (added 2026-12-20). The list of games lives HERE (one source
// of truth): add a game by adding an entry to GAMES. Cover art is original SVG.

const PANDA = '<circle cx="20" cy="21" r="13" fill="#fff"/><circle cx="11" cy="10" r="5" fill="#262422"/><circle cx="29" cy="10" r="5" fill="#262422"/><ellipse cx="14" cy="19" rx="3.6" ry="4.6" fill="#262422"/><ellipse cx="26" cy="19" rx="3.6" ry="4.6" fill="#262422"/><circle cx="14.4" cy="20" r="1.3" fill="#fff"/><circle cx="26.4" cy="20" r="1.3" fill="#fff"/><ellipse cx="20" cy="25" rx="2" ry="1.4" fill="#262422"/><path d="M17 27.5 Q20 29.5 23 27.5" stroke="#262422" stroke-width="1.2" fill="none" stroke-linecap="round"/>';
const CAT = '<path d="M12 14 L8 4 L18 10 Z" fill="#D98A3D"/><path d="M28 14 L32 4 L22 10 Z" fill="#D98A3D"/><path d="M12.5 11 L10.5 6 L15.5 9.5 Z" fill="#F2B9C4"/><path d="M27.5 11 L29.5 6 L24.5 9.5 Z" fill="#F2B9C4"/><ellipse cx="20" cy="22" rx="14" ry="12" fill="#D98A3D"/><circle cx="15" cy="20" r="1.7" fill="#2E2630"/><circle cx="25" cy="20" r="1.7" fill="#2E2630"/><path d="M19 24 L21 24 L20 25.6 Z" fill="#F2B9C4"/><path d="M20 25.6 Q17.5 28 15 27 M20 25.6 Q22.5 28 25 27" stroke="#2E2630" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M9 23 L2 21.5 M9 26 L2 26.5 M31 23 L38 21.5 M31 26 L38 26.5" stroke="#8A5A26" stroke-width="1" stroke-linecap="round"/>';
const CHECK = (x, y) => `<rect x="${x}" y="${y}" width="30" height="30" rx="8" fill="#7FD1A8"/><path d="M${x + 8} ${y + 15.5} l5 5 l10 -11" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
const CROSS = (x, y) => `<rect x="${x}" y="${y}" width="30" height="30" rx="8" fill="#F7A9A9"/><path d="M${x + 10} ${y + 10} l10 10 M${x + 20} ${y + 10} l-10 10" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`;
const BLANK = (x, y) => `<rect x="${x}" y="${y}" width="30" height="30" rx="8" fill="#fff" opacity="0.85"/>`;

const COVER_LOGIC = `<svg viewBox="0 0 320 180" aria-hidden="true">
  <defs><linearGradient id="cvL" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7C6DC"/><stop offset="1" stop-color="#B9E0F2"/></linearGradient></defs>
  <rect width="320" height="180" fill="url(#cvL)"/>
  <g opacity="0.35" fill="#fff"><circle cx="40" cy="30" r="22"/><circle cx="290" cy="150" r="30"/></g>
  <g transform="translate(112 34)">${CHECK(0, 0)}${CROSS(36, 0)}${BLANK(72, 0)}${CROSS(0, 36)}${BLANK(36, 36)}${CHECK(72, 36)}${BLANK(0, 72)}${CHECK(36, 72)}${CROSS(72, 72)}</g>
  <g transform="translate(26 58) scale(1.9)">${PANDA}</g>
  <g transform="translate(222 58) scale(1.9)">${CAT}</g>
  <g transform="translate(250 18) rotate(20)"><circle cx="16" cy="16" r="12" fill="#fff" opacity="0.6" stroke="#6E6E82" stroke-width="4"/><path d="M25 25 L36 36" stroke="#6E6E82" stroke-width="6" stroke-linecap="round"/></g>
</svg>`;

const COVER_CODES = `<svg viewBox="0 0 320 180" aria-hidden="true">
  <defs><linearGradient id="cvC" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C9B6EE"/><stop offset="1" stop-color="#9EE0CF"/></linearGradient></defs>
  <rect width="320" height="180" fill="url(#cvC)"/>
  <g font-family="Quicksand, sans-serif" font-weight="700" fill="#fff" opacity="0.85">
    <text x="22" y="44" font-size="26" transform="rotate(-12 22 44)">K</text><text x="58" y="150" font-size="22" transform="rotate(10 58 150)">Q</text>
    <text x="272" y="52" font-size="24" transform="rotate(14 272 52)">Z</text><text x="284" y="150" font-size="20" transform="rotate(-8 284 150)">?</text>
  </g>
  <!-- decoder wheel peeking out behind the envelope -->
  <g transform="translate(222 120)"><circle r="56" fill="#fff" stroke="#7B5FC7" stroke-width="4"/><circle r="36" fill="#F3EEFF" stroke="#B49CE0" stroke-width="3"/><circle r="6" fill="#7B5FC7"/>
    <g font-family="Quicksand, sans-serif" font-weight="700" font-size="12" fill="#4B3A86" text-anchor="middle"><text x="0" y="-41">A</text><text x="41" y="4">D</text><text x="0" y="50">G</text><text x="-41" y="4">J</text></g>
    <g font-family="Quicksand, sans-serif" font-weight="700" font-size="10" fill="#8A73C9" text-anchor="middle"><text x="0" y="-21">D</text><text x="22" y="4">G</text><text x="-22" y="4">M</text></g>
  </g>
  <!-- envelope -->
  <g transform="translate(78 46) rotate(-6)">
    <rect width="150" height="100" rx="10" fill="#FFF8EC" stroke="#E2C79C" stroke-width="2"/>
    <path d="M4 8 L75 58 L146 8" fill="none" stroke="#E2C79C" stroke-width="3" stroke-linejoin="round"/>
    <g font-family="Quicksand, sans-serif" font-weight="700" font-size="15" fill="#B08A57"><text x="30" y="86" letter-spacing="2">JI&#160;&#160;KBOB!</text></g>
    <!-- paw-print seal -->
    <g transform="translate(75 56)"><circle r="17" fill="#E5604F"/><ellipse cx="0" cy="4" rx="7" ry="6" fill="#fff"/><circle cx="-7" cy="-5" r="3" fill="#fff"/><circle cx="0" cy="-8" r="3" fill="#fff"/><circle cx="7" cy="-5" r="3" fill="#fff"/></g>
  </g>
</svg>`;

const COVER_SOON = `<svg viewBox="0 0 320 180" aria-hidden="true">
  <rect width="320" height="180" fill="#E9E6F2"/>
  <g transform="translate(160 92)" fill="none" stroke="#B3ADC9" stroke-width="10" stroke-linecap="round"><path d="M-46 10 A46 46 0 0 1 46 10"/></g>
  <rect x="100" y="96" width="22" height="40" rx="10" fill="#B3ADC9"/><rect x="198" y="96" width="22" height="40" rx="10" fill="#B3ADC9"/>
  <g transform="translate(160 112)"><path d="M-24 0 Q0 -16 24 0 Q0 18 -24 0 Z" fill="#E5A3B8"/><path d="M-24 0 Q0 8 24 0" stroke="#C97C95" stroke-width="2" fill="none"/></g>
  <text x="160" y="44" text-anchor="middle" font-family="Quicksand, sans-serif" font-weight="700" font-size="30" fill="#8E86AD">? ? ?</text>
</svg>`;

export const GAMES = [
  { id: 'codes', name: 'Secret Paws', tagline: 'Crack the code, read the secret note!', href: 'codes/', cover: COVER_CODES, badge: 'New!' },
  { id: 'logic', name: 'Bamboo + Whiskers', tagline: 'A panda, a cat, and a mystery to crack.', href: 'logic/', cover: COVER_LOGIC },
  { id: 'soon', name: 'Coming soon...', tagline: 'Something silly is on its way!', cover: COVER_SOON, soon: true },
];

function el(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v; else if (k === 'html') n.innerHTML = v; else n.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return n;
}

async function boot() {
  // The scene is one SVG file (shared/treehouse-scene.svg), inlined so the
  // day/night styling in hub.css can reach inside it.
  try {
    const svg = await (await fetch('shared/treehouse-scene.svg')).text();
    document.getElementById('scene').innerHTML = svg;
  } catch (e) { /* the hub still works without the picture */ }

  const track = document.getElementById('cards');
  GAMES.forEach((g, i) => {
    const inner = [
      el('div', { class: 'card-cover', html: g.cover }),
      g.badge ? el('span', { class: 'card-badge' }, g.badge) : null,
      el('div', { class: 'card-body' }, [
        el('h2', {}, g.name),
        el('p', {}, g.tagline),
        g.soon ? el('span', { class: 'card-play is-soon' }, 'Soon!') : el('span', { class: 'card-play' }, 'Play ▶')
      ])
    ];
    const card = g.soon
      ? el('div', { class: 'game-card is-soon', 'aria-label': `${g.name} ${g.tagline}` }, inner)
      : el('a', { class: 'game-card', href: g.href, 'aria-label': `Play ${g.name}` }, inner);
    card.dataset.index = i;
    track.appendChild(card);
  });

  const dots = document.getElementById('dots');
  GAMES.forEach((g, i) => {
    const d = el('button', { class: 'dot', 'aria-label': `Go to ${g.name}` });
    d.addEventListener('click', () => scrollToCard(i));
    dots.appendChild(d);
  });

  const cards = [...track.children];
  function scrollToCard(i) {
    const c = cards[Math.max(0, Math.min(cards.length - 1, i))];
    track.scrollTo({ left: c.offsetLeft - (track.clientWidth - c.clientWidth) / 2, behavior: 'smooth' });
  }
  function current() {
    const mid = track.scrollLeft + track.clientWidth / 2;
    let best = 0, bestD = Infinity;
    cards.forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.clientWidth / 2 - mid); if (d < bestD) { bestD = d; best = i; } });
    return best;
  }
  function paint() {
    const cur = current();
    [...dots.children].forEach((d, i) => d.classList.toggle('is-on', i === cur));
    cards.forEach((c, i) => c.classList.toggle('is-current', i === cur));
  }
  track.addEventListener('scroll', () => requestAnimationFrame(paint), { passive: true });
  document.getElementById('prev').addEventListener('click', () => scrollToCard(current() - 1));
  document.getElementById('next').addEventListener('click', () => scrollToCard(current() + 1));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') scrollToCard(current() + 1);
    if (e.key === 'ArrowLeft') scrollToCard(current() - 1);
  });
  paint();
}

boot();
