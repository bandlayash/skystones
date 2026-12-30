import { DATA, loadData, newGame, play, legal, captures, score, winner, deal, randomSet, validSet, breaks, elementAt, ELEMENT_KEYS, BLOCK } from './engine.js';
import { chooseMove } from './ai.js';
import { blockSVG, describe, ELEMENT } from './art.js';
import { prefs, sfx, setMusic, wake } from './audio.js';
import { connect, disconnect, listen, net, seat, send } from './net.js';
import { qrSVG } from './qr.js';
import * as ranked from './ranked.js';

loadData(await (await fetch('data.json')).json());

const app = document.getElementById('app');
const $ = (s, el = app) => el.querySelector(s), $$ = (s, el = app) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
const wait = ms => new Promise(r => setTimeout(r, ms));
/** Resolves when an animation ends, or shortly after it should have: browsers freeze animations in pages they aren't drawing. */
const ended = (a, ms) => Promise.race([a.finished, wait(ms + 180)]).then(() => { if (a.playState !== 'finished') a.finish(); }, () => {});
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const INKS = ['Azure', 'Ember'], RANKS = ['Apprentice', 'Skylander', 'Portal Master'];
const SAYINGS = ['Well struck', 'Ouch', 'Hmm', 'Your move', 'Good game', 'Lucky'];
// Ranked decks in the spirit of the Giants NPCs: the starter Spiderlings hand, a sound mid deck, and the game's best deck.
const AI_DECKS = [
  ['moth', 'moth', 'moth', 'moth', 'cat'],
  ['enfuego-chompy-3', 'frigid-chompy-3', 'mohawk-cyclops-4', 'stag', 'arkeyan-jouster-3'],
  ['conquertron', 'axecutioner', 'chompy-bot-9000-6', 'chompy-bot-9000-5', 'arkeyan-jouster-5'],
];

const ELEM_GLYPH = {
  air: '<path d="M-5 1C-5-5 4-7 5-1C6 4 0 6-3 3M-4-2C-2-4 2-4 2-1M2 3C0 4-2 3-2 1" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>',
  water: '<path d="M0-7C3-3 6 0 5 3C4 6-4 6-5 3C-6 0-3-3 0-7Z" fill="#fff"/>',
  earth: '<path d="M-6 4L-1-5L2-1L4-3L6 4Z" fill="#fff"/>',
  fire: '<path d="M0-7C3-3 6-1 5 3C4 6 1 7-1 6C-4 5-6 3-5 0C-4-2-2-2-1-4C0-5 0-6 0-7Z" fill="#fff"/>',
  life: '<path fill-rule="evenodd" d="M-5 5C-5-2 0-7 6-6C6 1 2 6-5 5ZM-2 4L3-2L4-1L-1 5Z" fill="#fff"/>',
  undead: '<path fill-rule="evenodd" d="M-4-6C-1-8 1-8 4-6C6-4 6 0 4 2L3 2V4H-3V2L-4 2C-6 0-6-4-4-6ZM-2.5-2A1.2 1.2 0 1 0 -2.5 0A1.2 1.2 0 1 0 -2.5-2ZM2.5-2A1.2 1.2 0 1 0 2.5 0A1.2 1.2 0 1 0 2.5-2Z" fill="#fff"/>',
  magic: '<path d="M0-7L1.8-1.8L7 0L1.8 1.8L0 7L-1.8 1.8L-7 0L-1.8-1.8Z" fill="#fff"/>',
  tech: '<path fill-rule="evenodd" d="M-2-7H2V-4H4V-2H7V2H4V4H2V7H-2V4H-4V2H-7V-2H-4V-4H-2ZM-2-2H2V2H-2Z" fill="#fff"/>',
};
const BLOCK_ICON = '<span class="kind blockicon"><svg viewBox="0 0 100 100" aria-hidden="true"><rect x="14" y="14" width="72" height="72" rx="9" fill="#d8c79a" stroke="#7a5a30" stroke-width="4"/><path d="M30 24L45 41L34 55L51 64L47 78M51 64L70 58L76 40M45 41L65 31" fill="none" stroke="#7a5a30" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
const elemIcon = k => {
  const name = ELEMENT_KEYS[k], el = ELEMENT[name];
  return `<span class="kind elem" style="--ec:${el.color};--eink:${el.ink}"><svg viewBox="0 0 24 24" aria-hidden="true">`
    + `<circle cx="12" cy="12" r="10.5" fill="${el.color}" stroke="${el.ink}" stroke-width="1.6"/>`
    + `<circle cx="12" cy="12" r="7.6" fill="none" stroke="${el.ink}" stroke-width="1" opacity=".55"/>`
    + `<g transform="translate(12 12) scale(.86)">${ELEM_GLYPH[name]}</g></svg></span>`;
};
const lattice = () => {
  const p = [0, 33.333, 66.667, 100]; let lines = '', stars = '';
  for (const v of p) lines += `<line x1="0" y1="${v}" x2="100" y2="${v}"/><line x1="${v}" y1="0" x2="${v}" y2="100"/>`;
  for (const x of p) for (const y of p) stars += `<path class="star" transform="translate(${x} ${y})" d="M0-4.4L1.1-1.1L4.4 0L1.1 1.1L0 4.4L-1.1 1.1L-4.4 0L-1.1-1.1Z"/>`;
  return `<svg class="lattice" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><g class="lines">${lines}</g>${stars}</svg>`;
};

// ------------------------------------------------------------ saved settings
const me = Object.assign({ name: '', sound: true, music: false, numbers: false, set: null, rank: 1, sheet: 'broadside', own: false },
  (() => { try { return JSON.parse(localStorage.getItem('skystones')) || {}; } catch { return {}; } })());
if (!validSet(me.set)) me.set = randomSet();
if (!DATA.sheets[me.sheet]) me.sheet = 'broadside';
function save(patch = {}) {
  Object.assign(me, patch);
  prefs.sound = me.sound; setMusic(me.music); document.body.classList.toggle('numbers', me.numbers);
  try { localStorage.setItem('skystones', JSON.stringify(me)); } catch { /* storage may be off */ }
}
save();
addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);

let toastTimer;
function toast(text) { const t = document.getElementById('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600); }
const announce = text => { document.getElementById('say').textContent = text; };

// ------------------------------------------------------------ screens
let game = null, leaveScreen = null;
function show(html, after) {
  leaveScreen?.(); leaveScreen = null;
  $$('dialog', document).forEach(d => { d.close(); d.remove(); });
  app.innerHTML = html; scrollTo(0, 0);
  after?.();
}
function dialog(html, { stay = false } = {}) {
  const d = document.createElement('dialog');
  d.innerHTML = `<div class="paper">${html}</div>`;
  document.body.append(d); d.showModal();
  d.addEventListener('close', () => d.remove());
  if (stay) d.addEventListener('cancel', e => e.preventDefault());
  else d.addEventListener('click', e => { if (e.target === d) d.close(); });
  $$('[data-close]', d).forEach(b => b.addEventListener('click', () => d.close()));
  return d;
}
const on = (sel, fn, el = app) => $$(sel, el).forEach(b => b.addEventListener('click', () => fn(b)));
const face = (id, owner, opt = {}) => `<span class="face">${blockSVG(id, owner, opt)}</span>`;

const mini = s => {
  const k = s.rows.join('');
  return `<svg class="miniboard" viewBox="0 0 34 34" aria-hidden="true">${[...k].map((c, i) => {
    const x = (i % 3) * 11 + 1, y = Math.floor(i / 3) * 11 + 1;
    if (c === '#') return `<rect x="${x}" y="${y + 1}" width="9" height="9" rx="2" fill="#cbb684" stroke="#6b4a22" stroke-width="1.2"/><path d="M${x + 3} ${y + 3}L${x + 5} ${y + 5}L${x + 4} ${y + 7}L${x + 6} ${y + 8}" stroke="#6b4a22" fill="none" stroke-width="1"/>`;
    if (ELEMENT_KEYS[c]) { const el = ELEMENT[ELEMENT_KEYS[c]]; return `<circle cx="${x + 4.5}" cy="${y + 5.5}" r="4" fill="${el.color}" stroke="${el.ink}" stroke-width="1.2"/>`; }
    return `<rect x="${x}" y="${y + 1}" width="9" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="1" opacity=".45"/>`;
  }).join('')}</svg>`;
};

function home() {
  if (location.hash) history.replaceState(null, '', location.pathname);
  game = null; disconnect();
  const rating = ranked.record();
  show(`<section class="page home"><div class="paper homepaper">
    <div><h1 class="logo" aria-label="Skystones (Unofficial)"><span class="a" aria-hidden="true">SKY</span><span class="b" aria-hidden="true">STONES</span></h1>
      <span class="uno" aria-hidden="true">Unofficial</span>
      <p class="lede">Set a skystone. Beat the blade beside it. Claim their stone and flip it to your colours.</p>
      <div class="strip o0" aria-hidden="true"><span class="cell"></span><span class="cell"></span><span class="cell"></span></div></div>
    <nav class="menu">
      <button data-go="solo"><b>Play the computer</b><small>Three ranks, from apprentice to portal master</small></button>
      <button data-go="ranked"><b>Ranked match</b><small>${rating.games ? `Rating ${rating.rating}` : 'Near your rating'}, and it moves</small></button>
      <button data-go="online"><b>Play a friend</b><small>Private room code, or on the same Wi-Fi</small></button>
      <button data-go="table"><b>Share this screen</b><small>Two players, one device</small></button>
      <button data-go="case"><b>Your stones</b><small>Choose the five skystones you bring</small></button>
      <button data-go="help"><b>How to play</b><small>One minute</small></button>
    </nav>
    <div class="prefs"><button class="link" data-go="settings">Sound and settings</button></div>
  </div></section>`, () => {
    on('[data-go]', b => ({ solo: () => setup('solo'), table: () => setup('table'), ranked: rankedScreen, online, case: () => deckScreen('builder'), help, settings })[b.dataset.go]());
    leaveScreen = demo($$('.strip .cell'));
  });
}
/** The three stones on the poster keep flipping to one another's colours. */
function demo(cells) {
  let live = true, step = 0; const ids = ['fox', 'whale', 'owl'], own = [1, 0, 0];
  cells.forEach((el, i) => { el.innerHTML = `<span class="stack o${own[i]}">${face(ids[i], own[i])}</span>`; });
  (async () => {
    while (live) {
      await wait(1500); if (!live) return; if (document.hidden) continue;
      const i = [0, 1, 2, 1][step++ % 4], dir = step % 4 === 1 || step % 4 === 2 ? 1 : 3;
      own[i] = 1 - own[i]; await overprint(cells[i], ids[i], own[i], dir);
    }
  })();
  return () => { live = false; };
}

function settings() {
  const row = (k, label) => `<button data-k="${k}" aria-pressed="${me[k]}">${label}</button>`;
  const d = dialog(`<h2>Settings</h2><div class="toggles">${row('sound', 'Sound effects')}${row('music', 'Skystones tune')}${row('numbers', 'Numbers instead of blades')}</div><br><button class="go alt" data-close>Done</button>`);
  on('[data-k]', b => { const v = !me[b.dataset.k]; save({ [b.dataset.k]: v }); b.setAttribute('aria-pressed', v); sfx.lift(); }, d);
}

function help() {
  const cell = (id, o, opt, cls = '') => `<span class="cell o${o} ${cls}">${face(id, o, opt)}</span>`;
  dialog(`<h2>How to play</h2><div class="scroll"><ol class="steps">
    <li><div class="duo">${cell('fox', 0)}${cell('hare', 1)}</div><p><b>Fill the board</b>Skystones is played on a 3x3 board. You and your rival each bring a hand of five stones. When every square is filled, the player with the most stones on the board wins.</p></li>
    <li><div class="duo">${cell('fox', 0)}${cell('hare', 0)}</div><p><b>Beat the blade</b>Every stone shows 0 to 4 crystal blades on its sides. Set yours beside a rival stone: a stronger touching side claims it, and the stone flips to your colour.</p></li>
    <li><div class="duo">${cell('wasp', 1)}${cell('cat', 1)}</div><p><b>Claimed, not chained</b>Equal blades change nothing, and a stone you claim never goes on to claim another. Stones are played as they are — you can't turn them.</p></li>
    <li><div class="duo"><span class="cell exkind">${elemIcon('f')}</span><span class="cell exkind">${BLOCK_ICON}</span></div><p><b>Read the board</b>Your rival usually places first, unless the board has broken squares. An elemental square breaks any stone of another element into a block: it scores for nobody, captures nothing and can't be played on.</p></li>
    <li><div class="duo one">${cell('stag', 0)}</div><p><b>Change stones</b>Before a match, preview the board and swap any of your five stones from your collection. Bring stones that match the board's elemental squares.</p></li>
  </ol></div><button class="go" data-close>Got it</button>`);
}

/** kind: solo, table, private or wifi */
function setup(kind) {
  const title = { solo: 'Play the computer', table: 'Share this screen', private: 'Private room', wifi: 'Wi-Fi room' }[kind];
  const pick = (key, value, html) => `<button data-key="${key}" data-value="${value}" aria-pressed="${String(me[key]) === String(value)}">${html}</button>`;
  show(`<section class="page"><div class="paper"><div class="top"><h2>${title}</h2><button class="link" data-back>Back</button></div>
    ${kind === 'private' ? '<p class="quiet">Only people with the code or link can join.</p>' : kind === 'wifi' ? '<p class="quiet">People on your Wi-Fi will see this room in their list. The code works too.</p>' : ''}
    ${kind === 'solo' ? `<h3>Opponent</h3><div class="pick" style="--n:3">${RANKS.map((r, i) => pick('rank', i, `<b>${r}</b>${['The starter Spiderlings hand', 'A sound hand of five', "The game's best deck"][i]}`)).join('')}</div>` : ''}
    <h3>Board</h3><div class="pick boards">${DATA.sheetList.map(s => pick('sheet', s.id, `${mini(s)}<b>${s.name}</b>${s.note}`)).join('')}</div>
    ${kind === 'private' || kind === 'wifi' ? `<h3>Stones</h3><div class="pick">${pick('own', false, '<b>Dealt</b>Random hands of five')}${pick('own', true, `<b>Your stones</b>Your saved hand against theirs`)}</div>` : ''}
    <br><button class="go beg" data-start>${kind === 'private' || kind === 'wifi' ? 'Open the room' : 'Change stones'}</button></div></section>`, () => {
    on('[data-back]', () => (kind === 'private' || kind === 'wifi' ? online() : home()));
    on('[data-key]', b => {
      const v = JSON.parse(b.dataset.key === 'sheet' ? `"${b.dataset.value}"` : b.dataset.value);
      save({ [b.dataset.key]: v }); $$(`[data-key=${b.dataset.key}]`).forEach(x => x.setAttribute('aria-pressed', x === b)); sfx.lift();
      if (b.dataset.key === 'sheet') { const bp = $('.boardpreview'); if (bp) bp.innerHTML = `${mini(DATA.sheets[me.sheet])}<p class="quiet">${DATA.sheets[me.sheet].note}</p>`; }
    });
    on('[data-start]', () => {
      if (kind === 'solo' || kind === 'table') return deckScreen(kind);
      send({ t: 'create', name: me.name, sheet: me.sheet, ownSets: me.own, nearby: kind === 'wifi', set: me.set });
    });
    if (kind === 'private' || kind === 'wifi') leaveScreen = listen(roomTraffic);
  });
}

/** Change Stones / Your Stones: preview the board, swap stones between the five-stone hand and the collection. */
function deckScreen(kind) {
  const board = DATA.sheets[me.sheet], saving = kind === 'builder' || kind === 'ranked', back = kind === 'ranked' ? rankedScreen : home;
  let hand = validSet(me.set) ? [...me.set] : randomSet();
  let slot = null, pick = null;
  show(`<section class="page wide deckpage"><div class="paper deckpaper">
    <div class="top"><h2>${saving ? 'Your Stones' : 'Change Stones'}</h2><button class="link" data-back>Back</button></div>
    <p class="quiet decklead">${saving ? 'Choose the hand of five skystones you bring to a match. Swap stones any time before you begin.' : 'Preview the board, then tap a stone in your hand and a stone in your collection to swap them.'}</p>
    <div class="deckgrid">
      <div class="boardpreview">${kind === 'ranked' ? '<h3>Random board</h3><p class="quiet">One of the nine boards, drawn when the match starts.</p>' : `<h3>${esc(board.name)}</h3>${mini(board)}<p class="quiet">${board.note}</p>`}</div>
      <div class="handtray"><h3>Your hand</h3><div class="tray" data-tray></div><p class="quiet trayhint" data-trayhint></p></div>
    </div>
    <div class="case deckcase" data-case>${DATA.blockList.map(b => `<button data-id="${b.id}" aria-pressed="false" aria-label="${describe(b.id)}"><span class="slot">${face(b.id, null, { plain: true })}</span><span class="sname">${b.name}</span></button>`).join('')}</div>
    <div class="deckbar"><p class="quiet" data-picked></p>${saving ? '<button class="go" data-save>Save stones</button>' : '<button class="go beg" data-begin>Begin</button>'}</div>
  </div></section>`, () => {
    const redraw = () => {
      $('[data-tray]').innerHTML = hand.map((id, i) => `<button data-slot="${i}" class="traycell ${slot === i ? 'picked' : ''}" aria-pressed="${slot === i}" aria-label="${describe(id)}">${face(id, 0)}</button>`).join('');
      $$('[data-case] [data-id]').forEach(b => { b.setAttribute('aria-pressed', hand.includes(b.dataset.id)); b.classList.toggle('picked', pick === b.dataset.id); });
      $('[data-trayhint]').textContent = pick ? `Now choose the hand slot where ${DATA.blocks[pick].name} goes.` : slot !== null ? 'Now choose a stone from your collection to put in that slot.' : 'Tap a stone in your hand, then a stone in your collection (or the other way round).';
      $('[data-picked]').textContent = pick ? describe(pick) : `${hand.length} of ${DATA.hand} stones chosen`;
      const s = $('[data-save]'); if (s) s.disabled = !validSet(hand);
    };
    const swapInto = i => {
      if (pick === null) return;
      const old = hand[i], at = hand.indexOf(pick);
      if (at >= 0) hand[at] = old;
      hand[i] = pick; pick = null; slot = null; sfx.lift();
    };
    $('[data-case]').addEventListener('click', e => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      const id = b.dataset.id;
      if (slot !== null) { pick = id; swapInto(slot); }
      else if (hand.includes(id)) { slot = hand.indexOf(id); pick = null; sfx.lift(); }
      else { pick = pick === id ? null : id; slot = null; sfx.lift(); }
      redraw();
    });
    $('[data-tray]').addEventListener('click', e => {
      const b = e.target.closest('[data-slot]'); if (!b) return;
      const i = +b.dataset.slot;
      if (pick !== null) swapInto(i);
      else { slot = slot === i ? null : i; sfx.lift(); }
      redraw();
    });
    on('[data-back]', () => saving ? back() : setup(kind));
    on('[data-save]', () => { save({ set: hand }); toast('Stones saved'); back(); });
    on('[data-begin]', () => { save({ set: hand }); startLocal(kind); });
    redraw();
  });
}

// ------------------------------------------------------------ ranked
const signed = n => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : '\u00b10');
const delta = n => `<i class="${n > 0 ? 'up' : n < 0 ? 'down' : ''}">${signed(n)}</i>`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function rankedScreen(go) {
  const returning = seat.get(); let since = 0; // since: when the search began, 0 if there isn't one
  connect();
  show(`<section class="page"><div class="paper"><div class="top"><h2>Ranked match</h2><button class="link" data-back>Back</button></div>
    <div data-rating></div><p class="note bad" data-bad hidden></p>
    <div data-form>
      <label for="name">Your name</label><input type="text" id="name" maxlength="14" autocomplete="nickname" value="${esc(me.name)}" placeholder="Portal Master">
      <h3>Your stones</h3><div class="tray" aria-label="Your five stones">${me.set.map(id => `<span class="traycell" role="img" aria-label="${describe(id)}">${face(id, 0)}</span>`).join('')}</div>
      <button class="link" data-stones>Change stones</button>
      <button class="go beg" data-find>Find a match</button>
      <p class="quiet ranknote">You bring your own five stones to a random board. Each turn has ${ranked.TURN_MS / 1000} seconds. Leaving, running out of time or staying offline for a minute loses the match.</p>
      <p class="quiet ranknote">Your rating is saved in this browser.<span data-direct></span></p>
    </div>
    <div data-search hidden><p class="waiting"><i></i><span data-status></span></p><p class="quiet ranknote" data-range></p><button class="go alt" data-cancel>Cancel</button></div></div></section>`, () => {
    const ask = () => send({ t: 'queue', name: me.name || 'Portal Master', set: me.set, card: ranked.myCard() });
    const status = t => { $('[data-status]').textContent = t; };
    const draw = () => {
      const r = ranked.record(), open = Object.keys(r.open).length > 0, wait = Math.floor((Date.now() - since) / 1000);
      const html = `<div class="rating"><b>${r.rating}</b><span>${r.games ? `${plural(r.games, 'ranked game')} \u00b7 ${plural(r.wins, 'win')} \u00b7 best ${r.peak}` : 'Everyone starts here'}</span></div>`
        + r.recent.filter(x => x.unseen).map(x => `<p class="note ranknews">Previous ranked game: ${delta(x.after - x.before)}</p>`).join('')
        + (open ? `<p class="note ranknews">${returning ? 'Returning to your match\u2026' : 'Updating your rating\u2026 Your last ranked game is still being settled, or is open in another tab.'}</p>` : '');
      if ($('[data-rating]').innerHTML !== html) $('[data-rating]').innerHTML = html;
      $('[data-find]').disabled = open;
      if (since) $('[data-range]').textContent = `${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, '0')} \u00b7 looking within ${ranked.reach(Date.now() - since)} points of ${r.rating}`;
    };
    const searching = yes => { since = yes ? Date.now() : 0; $('[data-form]').hidden = yes; $('[data-search]').hidden = !yes; $('[data-bad]').hidden = true; if (yes) status('Finding a match. Keep this page open.'); draw(); };
    const find = () => { if ($('[data-find]').disabled) return; ranked.seen(); searching(true); ask(); };
    const direct = () => { if (net.direct) $('[data-direct]').textContent = ' Players connect directly to each other, so people looking for a match can see your device\u2019s IP address.'; };
    $('#name').addEventListener('input', () => save({ name: $('#name').value.trim() }));
    const timer = setInterval(draw, 1000);
    const stop = listen(m => {
      if (m.t === 'up' || m.t === 'hello') direct();
      if (m.t === 'up' && since) { status('Finding a match. Keep this page open.'); ask(); }
      if (m.t === 'queued' && since) status('Finding a match. Keep this page open.');
      if (m.t === 'down' && since) status('Can\u2019t connect right now. Trying again\u2026');
      if (m.t === 'refused' && m.to === 'queue') { searching(false); const b = $('[data-bad]'); b.textContent = WHY[m.why] || 'That didn\u2019t work. Try again.'; b.hidden = false; }
      if (m.t === 'closed' && m.code) { if (m.lost === null) ranked.cancel(m.code); else ranked.forfeit(m.code, m.lost, true); draw(); }
      if (m.t === 'refused' && m.to === 'resume' && returning) { ranked.cancel(returning.code); draw(); } // the server restarted: nobody's loss
      roomTraffic(m);
    });
    leaveScreen = () => { stop(); clearInterval(timer); };
    on('[data-back]', () => { ranked.seen(); if (since) send({ t: 'unqueue' }); home(); });
    on('[data-stones]', () => deckScreen('ranked')); on('[data-find]', find);
    on('[data-cancel]', () => { send({ t: 'unqueue' }); searching(false); });
    direct(); draw(); if (go === true) find();
  });
}

// ------------------------------------------------------------ online lobby
const WHY = { missing: 'No open room has that code. Check it, and ask your friend to keep the game open on their screen.', blocked: 'Found the room, but your two networks won’t connect. Try the same Wi-Fi, or switch one of you to another network.', taken: 'That room already has two players.', slow: 'Too many wrong codes. Wait a minute, then try again.', full: 'The server is full right now. Try again shortly.' };
const here = location.origin + location.pathname.replace(/\/(index\.html)?$/, '');
const linkBase = () => (/^(localhost|127\.|\[::1\])/.test(location.hostname) && net.origins[0]) || here;

function online(problem = '', code = '') {
  if (typeof problem !== 'string') problem = '';
  connect();
  show(`<section class="page"><div class="paper"><div class="top"><h2>Play a friend</h2><button class="link" data-back>Back</button></div>
    <p class="note bad" data-bad ${problem ? '' : 'hidden'}>${esc(problem)}</p>
    <label for="name">Your name</label><input type="text" id="name" maxlength="14" autocomplete="nickname" value="${esc(me.name)}" placeholder="Portal Master">
    <h3>Join with a code</h3><form class="row" data-join><input type="text" class="code" aria-label="Room code" maxlength="5" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="BCDFG" value="${esc(code)}"><button class="go alt" style="flex:0 0 116px">Join</button></form>
    <h3>On your Wi-Fi</h3><ul class="rooms" data-rooms></ul>
    <h3>Host a game</h3><button class="go" data-host="private">Private room</button><button class="go alt" data-host="wifi">Wi-Fi room</button>
    <div data-other></div></div></section>`, () => {
    const name = $('#name'), field = $('.code');
    name.addEventListener('input', () => save({ name: name.value.trim() }));
    field.addEventListener('input', () => { field.value = field.value.toUpperCase().replace(/[^A-Z]/g, ''); });
    const joining = on => { const b = $('[data-join] .go'); b.disabled = on; b.textContent = on ? 'Joining' : 'Join'; $$('[data-code]').forEach(x => { x.disabled = on; }); };
    const join = c => { $('[data-bad]').hidden = true; joining(true); send({ t: 'join', code: c, name: me.name, set: me.set }); };
    $('[data-join]').addEventListener('submit', e => { e.preventDefault(); if (field.value.length === 5) join(field.value); else { field.focus(); bad('Room codes have five letters.'); } });
    const bad = t => { const b = $('[data-bad]'); b.textContent = t; b.hidden = false; sfx.nope(); };
    const rooms = (list, text = 'No open rooms yet. Host one and it appears on nearby devices.') => {
      $('[data-rooms]').innerHTML = list.map(r => `<li><button data-code="${esc(r.code)}"><span><b>${esc(r.host)}</b>${esc(DATA.sheets[r.sheet].name)}</span><span>Join</span></button></li>`).join('') || `<li class="note">${text}</li>`;
      on('[data-code]', b => join(b.dataset.code));
    };
    const other = () => { if (net.direct) $('[data-other]').innerHTML = '<br><p class="quiet">Players connect directly to each other, so each device can see the other’s IP address.</p>'; else if (linkBase() !== here) $('[data-other]').innerHTML = `<h3>Open it on another device</h3><div class="share">${qrSVG(linkBase())}<p>Scan this, or visit<br><span class="url">${esc(linkBase())}</span><br>on the same Wi-Fi.</p></div>`; };
    rooms([], net.up ? undefined : 'Connecting…'); other();
    const stop = listen(m => {
      if (m.t === 'hello') other();
      if (m.t === 'up') { other(); send({ t: 'nearby', on: true }); }
      if (m.t === 'down') rooms([], 'Can’t connect right now. Trying again…');
      if (m.t === 'nearby') rooms(m.rooms);
      if (m.t === 'refused' && m.to === 'join') { joining(false); bad(WHY[m.why] || 'That didn’t work. Try again.'); }
      roomTraffic(m);
    });
    leaveScreen = stop;
    if (net.up) send({ t: 'nearby', on: true });
    on('[data-back]', home); on('[data-host]', b => setup(b.dataset.host));
  });
}
/** Any screen that can lead into a room listens with this. */
function roomTraffic(m) { if (m.t === 'room') (m.status === 'waiting' ? lobby : startOnline)(m); }

function lobby(room) {
  const url = `${linkBase()}/#${room.code}`;
  show(`<section class="page"><div class="paper"><div class="top"><h2>Room open</h2><button class="link" data-back>Close room</button></div>
    <p class="quiet">${room.nearby ? 'Listed on your Wi-Fi. Friends elsewhere can use the code or link.' : 'Send the link, show the QR code, or read out the letters.'}</p>
    <div class="codeline" role="img" aria-label="Room code ${[...room.code].join(' ')}">${[...room.code].map(x => `<span aria-hidden="true">${x}</span>`).join('')}</div>
    <div class="share">${qrSVG(url)}<div><p class="url">${esc(url)}</p><br><button class="go alt" data-share>${navigator.share ? 'Share link' : 'Copy link'}</button></div></div>
    <p class="waiting"><i></i><span data-wait>Waiting for the other portal master. Keep this page open.</span></p></div></section>`, () => {
    on('[data-back]', () => { send({ t: 'leave' }); seat.set(null); online(); });
    on('[data-share]', async () => {
      if (navigator.share) { try { await navigator.share({ title: 'Skystones (Unofficial)', text: `Join my Skystones game with code ${room.code}`, url }); } catch { /* dismissed */ } return; }
      toast((await copy(url)) ? 'Link copied' : 'Couldn’t copy. Select the link instead.');
    });
    leaveScreen = listen(m => {
      if (m.t === 'down') $('[data-wait]').textContent = 'Connection lost. Reconnecting…';
      if (m.t === 'refused' && m.to === 'resume') return online('That room has closed.');
      roomTraffic(m);
    });
  });
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* plain http on Wi-Fi has no clipboard API */ }
  const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select();
  const ok = document.execCommand('copy'); t.remove(); return ok;
}

// ------------------------------------------------------------ playing
function startLocal(kind) {
  const hand = validSet(me.set) ? [...me.set] : randomSet();
  const hands = kind === 'solo' ? [hand, [...AI_DECKS[me.rank]]] : [hand, randomSet()];
  const tally = game && game.kind === kind ? game.tally : [0, 0];
  begin({ kind, low: 0, rank: me.rank, names: kind === 'solo' ? [me.name || 'You', RANKS[me.rank]] : ['Azure', 'Ember'], tally, state: newGame({ sheet: me.sheet, hands }) });
}
function startOnline(room) {
  const g = game;
  if (g && g.kind === 'online' && g.code === room.code && g.state.seq === room.state.seq && g.state.first === room.state.first && room.status === g.status) {
    g.pending = false; g.here = room.players.map(x => x.here); setClock(g, room.clock); return refresh();
  }
  if (room.ranked && room.status === 'playing') ranked.open(room.code, { seat: room.you, foe: room.ranked[1 - room.you] });
  begin({ kind: 'online', low: room.you, code: room.code, names: room.players.map(x => x.name), here: room.players.map(x => x.here), tally: room.score, state: room.state, status: room.status, ranked: room.ranked, deadline: 0 });
  setClock(game, room.clock);
  if (room.status === 'over') finish(); else if (room.ranked && !room.state.seq) sfx.yourTurn(); // they may be looking at another tab
}
const setClock = (g, ms) => { g.deadline = Number.isFinite(ms) ? Date.now() + ms : 0; tick(g); };
/** Shows the time left beside whoever is to move in a ranked match. */
function tick(g) {
  if (game !== g || !g.ranked) return;
  const left = Math.max(0, Math.ceil((g.deadline - Date.now()) / 1000)), live = g.deadline && !g.state.over && !g.dead;
  $$('[data-clock]').forEach(el => {
    const on = live && +el.dataset.clock === g.state.turn; el.hidden = !on;
    if (on) { el.textContent = `0:${String(left).padStart(2, '0')}`; el.classList.toggle('low', left <= 10); }
  });
}

const mine = () => !game.state.over && !game.busy && !game.pending && (game.kind === 'table' || game.state.turn === game.low);
const label = i => {
  const c = game.state.board[i], s = game.state, at = `Row ${Math.floor(i / s.w) + 1}, column ${i % s.w + 1}`, k = s.kinds[i];
  if (k === BLOCK) return `${at}, broken block`;
  const el = elementAt(s, i);
  if (c && c.block) return `${at}, broken block`;
  if (c) return `${at}, ${INKS[c.o]} ${describe(c.b)}`;
  return `${at}, empty${el ? ` ${ELEMENT[el].name} square` : ''}`;
};

function begin(g) {
  const s = g.state, top = 1 - g.low, you = g.low;
  const stale = game; if (stale) stale.dead = true;
  game = Object.assign(g, { held: null, busy: false, pending: false, chain: Promise.resolve() });
  const side = (o, cls) => {
    const open = g.kind === 'table' || o === you;
    const hand = s.hands[o].map((h, i) => open
      ? `<button data-owner="${o}" data-slot="${i}" class="${h.used ? 'used' : ''}" aria-label="${describe(h.b)}">${face(h.b, o)}</button>`
      : `<span class="back ${h.used ? 'used' : ''}" aria-hidden="true"></span>`).join('');
    return `<div class="side ${cls} o${o}" data-side="${o}"><div class="who"><span class="name">${esc(g.names[o])}</span>${g.ranked ? `<span class="elo" data-elo="${o}" title="Rating">${g.ranked[o].rating}</span><span class="clock" data-clock="${o}" hidden></span>` : ''}</div><div class="hand">${hand}</div></div>`;
  };
  const cells = s.board.map((c, i) => {
    const k = s.kinds[i], isBlock = k === BLOCK, elem = ELEMENT_KEYS[k];
    const inner = (isBlock ? BLOCK_ICON : elem ? elemIcon(k) : '') + (c ? (c.block ? `<span class="stack broken">${BLOCK_ICON}</span>` : stack(c)) : '');
    return `<button class="cell ${isBlock ? 'void' : ''} ${elem ? 'elemcell' : ''} ${c ? 'full' : ''}" data-cell="${i}" ${isBlock ? 'disabled' : ''}>${inner}</button>`;
  }).join('');
  show(`<section class="game" data-kind="${g.kind}" style="--cols:${s.w};--rows:${s.h}">
    <header class="bar"><button class="icon" data-leave aria-label="Leave game"><svg viewBox="0 0 24 24"><path d="M15 4L7 12L15 20"/></svg></button>
      <div class="tallyline"><i class="o${g.low}" style="--from:right"></i><div class="n"><span class="o${g.low}" data-n="${g.low}">0</span><span class="o${top}" data-n="${top}">0</span></div><i class="o${top}" style="--from:left"></i></div>
      <button class="icon" data-menu aria-label="Settings and rules"><svg viewBox="0 0 24 24"><path d="M4 6H20M4 12H20M4 18H20"/></svg></button></header>
    <div class="banner"><p data-hint></p></div>
    ${side(top, 'foe')}
    <div class="bed">${lattice()}<div class="grid">${cells}</div></div>
    ${side(you, 'me')}
    <div class="tools">${g.kind === 'online' ? '<button class="btn" data-say>Say</button>' : ''}<button class="btn" data-result hidden>Result</button></div></section>`, () => {
    controls();
    if (g.kind === 'online') {
      const stop = listen(m => { const at = Date.now(); g.chain = g.chain.then(() => { if (!g.dead && game === g) return traffic(m, at); }).catch(console.error); });
      let beat = 0; const timer = g.ranked && setInterval(() => { tick(g); if (beat++ % 20 === 0 && !g.dead && !g.state.over) ranked.touch(g.code); }, 250);
      leaveScreen = () => { stop(); clearInterval(timer); };
    }
    refresh(); computer();
  });
}
const stack = c => `<span class="stack o${c.o}">${face(c.b, c.o)}</span>`;

function refresh() {
  const g = game, s = g.state, n = score(s), total = [...s.kinds].filter(x => x !== BLOCK).length;
  $$('.tallyline i').forEach((el, i) => el.style.setProperty('--v', total ? n[i ? 1 - g.low : g.low] / total : 0));
  $$('[data-n]').forEach(el => { el.textContent = n[el.dataset.n]; });
  $$('[data-side]').forEach(el => {
    const o = +el.dataset.side; el.classList.toggle('active', !s.over && s.turn === o);
    $$('.back', el).forEach((bk, i) => bk.classList.toggle('used', s.hands[o][i].used));
  });
  $$('.hand button').forEach(b => {
    const o = +b.dataset.owner, i = +b.dataset.slot, h = s.hands[o][i], held = mine() && s.turn === o && g.held === i;
    b.classList.toggle('used', h.used); b.classList.toggle('held', held);
    b.disabled = h.used || !mine() || s.turn !== o || (g.kind !== 'table' && o !== g.low);
    b.setAttribute('aria-pressed', held); b.setAttribute('aria-label', describe(h.b));
  });
  $('.grid').classList.toggle('can', g.held !== null && mine());
  $$('[data-cell]').forEach(el => el.setAttribute('aria-label', label(+el.dataset.cell)));
  const other = g.names[1 - g.low];
  $('[data-hint]').textContent = s.over ? 'The board is full.'
    : g.kind === 'online' && !net.up ? 'Connection lost. Reconnecting…'
    : g.kind === 'online' && !g.here[1 - g.low] ? `${other} lost connection. Holding their seat for ${g.ranked ? 'a minute' : 'two minutes'}.`
    : !mine() ? (g.kind === 'solo' || g.kind === 'online') && s.turn !== g.low ? `${other} is choosing…` : ''
    : g.held === null ? (g.kind === 'table' ? `${g.names[s.turn]}: play a stone.` : 'Your turn. Play a stone.') : 'Choose a square for your stone.';
}

function hold(slot) {
  const g = game; if (!mine() || g.state.turn !== g.low && g.kind !== 'table') return;
  if (g.held === slot) g.held = null; else { g.held = slot; sfx.lift(); }
  clearPreview(); refresh();
}
function clearPreview() { $$('.ghost').forEach(x => x.remove()); $$('.threat').forEach(x => x.classList.remove('threat')); }
function preview(cell) {
  const g = game; clearPreview(); g.over = cell;
  if (cell === undefined || g.held === null || !mine() || !legal(g.state, { slot: g.held, rot: 0, cell })) return;
  const s = g.state, b = s.hands[s.turn][g.held].b;
  $(`[data-cell="${cell}"]`).insertAdjacentHTML('beforeend', `<span class="ghost o${s.turn}">${face(b, s.turn)}</span>`);
  for (const t of captures(s, cell, b, 0, s.turn)) $(`[data-cell="${t.cell}"]`).classList.add('threat');
}
function setAt(cell) {
  const g = game; if (!mine()) return;
  if (g.held === null) { if (!g.state.board[cell] && g.state.kinds[cell] !== BLOCK) toast('Pick a stone from your hand first.'); return; }
  const move = { slot: g.held, rot: 0, cell };
  if (!legal(g.state, move)) { sfx.nope(); return; }
  clearPreview(); g.over = undefined;
  if (g.kind === 'online') { if (!net.up) return toast('Reconnecting. Try again in a moment.'); g.pending = true; send({ t: 'move', ...move, seq: g.state.seq }); return refresh(); }
  perform(move).then(computer);
}

function controls() {
  const g = game, root = $('.game'); let drag = null, swallow = false;
  root.addEventListener('click', e => {
    if (swallow) { swallow = false; return; }
    const h = e.target.closest('.hand button'), c = e.target.closest('[data-cell]');
    if (h && +h.dataset.owner === g.state.turn) hold(+h.dataset.slot); else if (c) setAt(+c.dataset.cell);
  });
  root.addEventListener('pointerdown', e => {
    swallow = false; const h = e.target.closest('.hand button');
    if (h && !h.disabled && e.button === 0 && mine() && +h.dataset.owner === g.state.turn) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, slot: +h.dataset.slot, el: h, ghost: null };
  });
  const cellAt = e => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-cell]'); return el ? +el.dataset.cell : undefined; };
  root.addEventListener('pointermove', e => {
    if (drag && e.pointerId === drag.id) {
      if (!drag.ghost) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 9) return;
        if (g.held !== drag.slot) hold(drag.slot);
        drag.ghost = document.createElement('div'); drag.ghost.className = `fly o${g.state.turn}`; drag.size = $('[data-cell]').offsetWidth * 0.86;
        drag.ghost.style.cssText = `width:${drag.size}px;height:${drag.size}px`; drag.ghost.innerHTML = face(g.state.hands[g.state.turn][drag.slot].b, g.state.turn); document.body.append(drag.ghost); drag.el.style.opacity = 0.25;
      }
      const lift = e.pointerType === 'mouse' ? 0.5 : 0.8; // keep the stone clear of a finger
      drag.ghost.style.transform = `translate(${e.clientX - drag.size / 2}px,${e.clientY - drag.size * lift}px)`;
      const c = cellAt(e); if (c !== g.over) preview(c);
    } else if (e.pointerType === 'mouse' && g.held !== null) { const c = cellAt(e); if (c !== g.over) preview(c); }
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; if (!d.ghost) return;
    d.ghost.remove(); d.el.style.opacity = ''; swallow = true; setTimeout(() => { swallow = false; }, 60);
    const c = e.type === 'pointerup' ? cellAt(e) : undefined;
    if (c !== undefined && legal(g.state, { slot: d.slot, rot: 0, cell: c })) { g.flyFrom = { x: e.clientX, y: e.clientY }; setAt(c); } else preview(undefined);
  };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
  root.addEventListener('focusin', e => { const c = e.target.closest('[data-cell]'); if (c && c.matches(':focus-visible')) preview(+c.dataset.cell); });
  on('[data-leave]', askLeave); on('[data-menu]', menu); on('[data-result]', finishAgain);
  on('[data-say]', () => { const d = dialog(`<h2>Say something</h2><div class="says">${SAYINGS.map((t, i) => `<button class="btn" data-i="${i}">${t}</button>`).join('')}</div>`); on('[data-i]', b => { send({ t: 'react', i: +b.dataset.i }); d.close(); }, d); });
}
addEventListener('keydown', e => {
  if (!game || !$('.game') || document.querySelector('dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
  const s = game.state;
  if (e.key === 'Escape') { if (game.held !== null) hold(game.held); }
  else if (/^[1-5]$/.test(e.key) && mine()) { const i = e.key - 1; const o = game.kind === 'table' ? s.turn : game.low; if (s.hands[o][i] && !s.hands[o][i].used) hold(i); }
  else if (e.key.startsWith('Arrow')) {
    e.preventDefault(); const at = document.activeElement?.dataset?.cell;
    const [dx, dy] = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    let x = at === undefined ? 0 : at % s.w, y = at === undefined ? 0 : Math.floor(at / s.w); if (at !== undefined) { x += dx; y += dy; }
    while (x >= 0 && y >= 0 && x < s.w && y < s.h) { const c = $(`[data-cell="${y * s.w + x}"]`); if (!c.disabled) { c.focus({ focusVisible: true }); preview(y * s.w + x); break; } x += dx || (at === undefined ? 1 : 0); y += dy; }
  }
});

/** Flips a captured stone to its new owner's colours, starting from the side it was attacked from. */
async function overprint(cell, id, owner, dir) {
  const holder = $('.stack', cell); if (!holder) return;
  const next = document.createElement('span'); next.className = `o${owner}`; next.style.cssText = 'position:absolute;inset:0'; next.innerHTML = face(id, owner);
  const roller = document.createElement('span'); roller.className = `roller ${dir % 2 ? 'h' : 'v'} o${owner}`;
  holder.append(next); cell.append(roller); cell.style.zIndex = 3;
  const from = ['inset(100% 0 0 0)', 'inset(0 100% 0 0)', 'inset(0 0 100% 0)', 'inset(0 0 0 100%)'][dir];
  const path = [['0,83%', '0,0'], ['0,0', '83%,0'], ['0,0', '0,83%'], ['83%,0', '0,0']][dir].map(t => ({ transform: `translate(${t})` }));
  const timing = { duration: calm.matches ? 1 : 380, easing: 'cubic-bezier(.45,.05,.4,1)', fill: 'both' };
  await Promise.all([next.animate([{ clipPath: from }, { clipPath: 'inset(0 0 0 0)' }], timing), roller.animate(path, timing)].map(a => ended(a, timing.duration)));
  holder.className = `stack o${owner}`; holder.replaceChildren(...next.childNodes);
  ended(roller.animate([{ opacity: 1 }, { opacity: 0 }], 120), 120).then(() => { roller.remove(); cell.style.zIndex = ''; });
}

/** Plays a move with its animation. `after` is the server's position, when there is one. */
async function perform(move, after, tally, status) {
  const g = game, s = g.state, o = s.turn, b = s.hands[o][move.slot].b;
  g.busy = true; const src = s.hands[o].findIndex((h, i) => i === move.slot), owner = o, cell = $(`[data-cell="${move.cell}"]`);
  const button = g.kind === 'table' || o === g.low ? $(`.hand [data-owner="${o}"][data-slot="${move.slot}"]`) : null;
  const a = (button || cell).getBoundingClientRect(), z = cell.getBoundingClientRect(), drop = g.flyFrom; g.flyFrom = null; g.held = null;
  const shatters = breaks(s, move.cell, b), squareEl = elementAt(s, move.cell);
  const taken = play(s, move);
  const fly = document.createElement('div'); fly.className = `fly o${o}`; fly.style.cssText = `width:${z.width * 0.86}px;height:${z.width * 0.86}px`; fly.innerHTML = face(b, o); document.body.append(fly);
  button?.classList.add('used'); clearPreview();
  const start = drop ? { x: drop.x - z.width * 0.43, y: drop.y - z.width * 0.43, k: 0.95 } : { x: a.x + a.width / 2 - z.width * 0.43, y: a.y + a.height / 2 - z.width * 0.43, k: a.width / (z.width * 0.86) };
  const to = (x, y, k) => ({ transform: `translate(${x}px,${y}px) scale(${k})` });
  const time = calm.matches ? 1 : drop ? 200 : 400;
  await ended(fly.animate([to(start.x, start.y, start.k), { ...to(z.x + z.width * 0.07, z.y + z.width * 0.07, 1.22), offset: 0.7, easing: 'cubic-bezier(.7,0,1,1)' }, to(z.x + z.width * 0.07, z.y + z.width * 0.07, 1)], { duration: time, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' }), time);
  fly.remove(); if (g.dead) return;
  cell.classList.add('full');
  if (shatters) {
    cell.insertAdjacentHTML('beforeend', `<span class="stack broken">${BLOCK_ICON}</span>`);
    sfx.press(); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(18);
    if (!calm.matches) { $('.stack.broken', cell).animate([{ transform: 'scale(1.1) rotate(-6deg)' }, { transform: 'scale(.94) rotate(4deg)' }, { transform: 'none' }], 260); $('.bed').animate([{ transform: 'translate(3px,2px)' }, { transform: 'translate(-3px,-1px)' }, { transform: 'none' }], 220); }
  } else {
    cell.insertAdjacentHTML('beforeend', stack({ b, o }));
    sfx.press(); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(14);
    if (!calm.matches) {
      $('.stack', cell).animate([{ transform: 'scale(1.06,.9)' }, { transform: 'scale(.97,1.04)' }, { transform: 'none' }], 200);
      $('.bed').animate([{ transform: 'translateY(4px)' }, { transform: 'translateY(-2px)' }, { transform: 'none' }], 170);
    }
  }
  refresh();
  if (taken.length) {
    await wait(130);
    await Promise.all(taken.map(async (t, i) => { await wait(i * 120); const v = s.board[t.cell]; sfx.roll(i); await overprint($(`[data-cell="${t.cell}"]`), v.b, o, t.dir); }));
  }
  if (g.dead) return;
  announce(shatters ? `${g.names[o]}'s ${DATA.blocks[b].name} shattered on the ${ELEMENT[squareEl].name} square.`
    : `${g.names[o]} set ${DATA.blocks[b].name}${taken.length ? ` and claimed ${taken.map(t => DATA.blocks[s.board[t.cell].b].name).join(', ')}` : ''}.`);
  if (after) g.state = after;
  if (status) g.status = status;
  g.busy = false; g.pending = false;
  if (g.state.over) { if (tally) g.tally = tally; else { const w = winner(g.state); if (w >= 0) g.tally[w]++; } refresh(); await wait(650); if (!g.dead) finish(); return; }
  refresh(); if (g.kind !== 'table' && g.state.turn === g.low) sfx.yourTurn();
}

async function computer() {
  const g = game; if (!g || g.kind !== 'solo' || g.state.over || g.state.turn === g.low) return;
  await wait(650); if (g.dead || game !== g) return;
  const move = chooseMove(g.state, g.rank); await wait(150);
  if (!g.dead && game === g) await perform(move);
}

async function traffic(m, at) {
  const g = game;
  if (g.ranked && g.state.over) return; // decided: the other player has just moved on
  if (g.ranked && m.t === 'move') setClock(g, Number.isFinite(m.clock) ? m.clock - (Date.now() - at) : null);
  if (g.ranked && (m.t === 'closed' || (m.t === 'refused' && m.to === 'resume'))) return forfeited(g, m);
  if (m.t === 'move') { if (m.state.seq === g.state.seq + 1) await perform(m.move, m.state, m.score, m.status); else if (m.state.seq > g.state.seq) begin({ ...g, state: m.state, tally: m.score, status: m.status, dead: false }); }
  else if (m.t === 'room') startOnline(m);
  else if (m.t === 'presence') { g.here[m.seat] = m.here; refresh(); }
  else if (m.t === 'up' || m.t === 'down') refresh();
  else if (m.t === 'react') { const w = $(`[data-side="${m.seat}"] .who`); $('.said', w)?.remove(); w.insertAdjacentHTML('beforeend', `<span class="said">${SAYINGS[m.i]}</span>`); const el = $('.said', w); setTimeout(() => el.remove(), 2200); sfx.lift(); }
  else if (m.t === 'votes') { const el = document.querySelector('[data-vote]'); if (el && !m.votes.includes(g.low)) el.textContent = `${g.names[1 - g.low]} wants a rematch.`; }
  else if (m.t === 'closed' || m.t === 'replaced' || (m.t === 'refused' && m.to === 'resume')) {
    const why = m.t === 'closed' ? `${m.who} left the game.` : m.t === 'replaced' ? 'This game is open in another tab.' : 'That game has ended.';
    g.dead = true; $$('dialog', document).forEach(d => d.close());
    const d = dialog(`<h2>Game closed</h2><p>${esc(why)}</p><br><button class="go" data-ok>Back to rooms</button>`, { stay: true }); on('[data-ok]', () => { game = null; online(); }, d);
  }
}

/** Settles a ranked match on screen: the change beside both names, and a line for the verdict. */
function rate(g, entry) {
  if (!entry) return '';
  const mine = entry.after - entry.before, theirs = ranked.change(g.ranked[1 - g.low], g.ranked[g.low], 1 - entry.score);
  $$('[data-elo]').forEach(el => { const o = +el.dataset.elo; el.innerHTML = `${g.ranked[o].rating} ${delta(o === g.low ? mine : theirs)}`; });
  tick(g);
  return `<div class="rerated"><small>Rating</small><b>${entry.after}</b>${delta(mine)}</div>`;
}
function rankedButtons(d) {
  const go = next => () => { const g = game; if (g) g.dead = true; send({ t: 'leave' }); seat.set(null); game = null; next(); };
  on('[data-again]', go(() => rankedScreen(true)), d); on('[data-home]', go(home), d);
}
const RANKED_END = '<button class="go beg" data-again>Find another match</button><button class="go alt" data-home>Back to menu</button>';
/** A ranked match that ended because someone left, ran out of time or stayed offline. */
function forfeited(g, m) {
  g.dead = true; $$('dialog', document).forEach(d => d.close());
  const entry = m.t === 'closed' && m.lost !== null ? ranked.forfeit(g.code, m.lost) : (ranked.cancel(g.code), null);
  const won = entry?.score === 1, w = won ? g.low : 1 - g.low, foe = esc(g.names[1 - g.low]);
  const why = !entry ? 'The connection was lost for both players, so your rating hasn\u2019t changed.'
    : m.why === 'time' ? (won ? `${foe} ran out of time.` : 'You ran out of time.')
    : won ? (m.why === 'away' ? `${foe} didn\u2019t come back.` : `${foe} left the match.`) : 'You were offline for too long.';
  if (entry) (won ? sfx.win : sfx.lose)();
  const title = !entry ? 'Match ended' : won ? 'You win' : `${foe} wins`;
  announce(`${title}.`);
  rankedButtons(dialog(`<div class="verdict ${entry ? `o${w}` : ''}"><h2>${title}</h2><p>${why}</p>${rate(g, entry)}<br>${RANKED_END}</div>`, { stay: true }));
}

function finish() {
  const g = game, s = g.state, w = winner(s), n = score(s), won = w === g.low, level = n[0] === n[1];
  $$('dialog', document).forEach(d => d.close());
  const title = w < 0 ? 'Stalemate' : g.kind === 'table' ? `${INKS[w]} wins` : won ? 'You win' : `${esc(g.names[w])} wins`;
  if (w >= 0) (g.kind === 'table' || won ? sfx.win : sfx.lose)();
  announce(`${title}. ${n[g.low]} to ${n[1 - g.low]}.`);
  const beaten = g.kind === 'solo' && won ? s.hands[1 - g.low].map(h => h.b)[0] : null;
  const reward = beaten && DATA.blocks[beaten] ? `<div class="reward"><span class="rw-face face">${blockSVG(beaten, 0, { plain: true })}</span><p><small>STONE COLLECTED</small><b>${esc(DATA.blocks[beaten].name)}</b></p></div>` : '';
  const d = dialog(`<div class="verdict ${w < 0 ? '' : `o${w}`}"><h2>${title}</h2><p class="count">${n[g.low]} - ${n[1 - g.low]}</p>
    ${level && w < 0 ? '<p>Level on stones.</p>' : ''}${reward}
    ${g.ranked ? rate(g, ranked.settle(g.code, w < 0 ? 0.5 : won ? 1 : 0)) : `<p class="quiet">${esc(g.names[g.low])} ${g.tally[g.low]}, ${esc(g.names[1 - g.low])} ${g.tally[1 - g.low]} this session</p>`}<br>
    ${g.ranked ? RANKED_END : `<button class="go beg" data-again>${g.kind === 'online' ? 'Rematch' : 'Play again'}</button><button class="go alt" data-home>${g.kind === 'online' ? 'Leave room' : 'Back to menu'}</button>`}<br><p class="quiet" data-vote></p><button class="link" data-look>Look at the board</button></div>`, { stay: true });
  if (g.ranked) rankedButtons(d); else on('[data-again]', b => { if (g.kind !== 'online') return startLocal(g.kind); send({ t: 'rematch' }); b.disabled = true; $('[data-vote]', d).textContent = `Waiting for ${g.names[1 - g.low]}.`; }, d);
  if (!g.ranked) on('[data-home]', quit, d);
  on('[data-look]', () => { d.close(); $('[data-hint]').textContent = 'The board is full.'; $('[data-result]').hidden = false; }, d);
}
function finishAgain() { const b = $('[data-result]'); if (b) b.hidden = true; const s = prefs.sound; prefs.sound = false; finish(); prefs.sound = s; }

function quit() { const g = game; if (g) g.dead = true; if (g?.kind === 'online') { if (g.ranked && !g.state.over) ranked.settle(g.code, 0, true); send({ t: 'leave' }); seat.set(null); game = null; return g.ranked ? rankedScreen() : online(); } home(); }
function askLeave() {
  if (game.state.over || !game.state.seq && game.kind !== 'online') return quit();
  const d = dialog(`<h2>Leave this game?</h2><p>${game.ranked ? `${esc(game.names[1 - game.low])} wins the match and your rating changes by ${signed(ranked.change(ranked.myCard(), game.ranked[1 - game.low], 0))}.` : game.kind === 'online' ? `The room closes and ${esc(game.names[1 - game.low])} goes back to the lobby.` : 'This game won’t be saved.'}</p><br><button class="go" data-yes>Leave</button><button class="go alt" data-close>Keep playing</button>`);
  on('[data-yes]', quit, d);
}
function menu() {
  const d = dialog(`<h2>${DATA.sheets[game.state.sheet].name}</h2><p>${DATA.sheets[game.state.sheet].note}</p><br><button class="go" data-h>How to play</button><button class="go alt" data-s>Settings</button><br><button class="link" data-close>Back to the game</button>`);
  on('[data-h]', () => { d.close(); help(); }, d); on('[data-s]', () => { d.close(); settings(); }, d);
}

// ------------------------------------------------------------ arriving
history.replaceState({ at: 0 }, ''); history.pushState({ at: 1 }, '');
addEventListener('popstate', e => { // the back gesture steps out of a game or page instead of closing it
  if (e.state?.at !== 0) return;
  history.pushState({ at: 1 }, '');
  const open = document.querySelector('dialog'); if (open) { if (!$('[data-again],[data-ok]', open)) open.close(); return; }
  if (game && $('.game')) askLeave(); else if ($('[data-back]')) $('[data-back]').click(); else history.go(-2);
});
function arrive() {
  const code = location.hash.slice(1).toUpperCase();
  if (/^[A-Z]{5}$/.test(code)) {
    history.replaceState({ at: 1 }, '', location.pathname);
    if (seat.get()?.code !== code) { if (seat.get()) seat.set(null); online('', code); if (me.name) $('[data-join] .go').click(); else $('#name').focus(); return; }
  }
  if (seat.get()) return seat.get().ranked ? rankedScreen() : online();
  home();
}
addEventListener('hashchange', () => { if (/^#[A-Za-z]{5}$/.test(location.hash)) arrive(); });
arrive();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
