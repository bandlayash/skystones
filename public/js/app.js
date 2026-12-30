import { DATA, loadData, newGame, play, legal, captures, score, winner, deal, randomSet, validSet, setCost, cost } from './engine.js';
import { chooseMove } from './ai.js';
import { blockSVG, describe } from './art.js';
import { prefs, sfx, setMusic, wake } from './audio.js';
import { connect, disconnect, listen, net, seat, send } from './net.js';
import { qrSVG } from './qr.js';

loadData(await (await fetch('data.json')).json());

const app = document.getElementById('app');
const $ = (s, el = app) => el.querySelector(s), $$ = (s, el = app) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
const wait = ms => new Promise(r => setTimeout(r, ms));
/** Resolves when an animation ends, or shortly after it should have: browsers freeze animations in pages they aren't drawing. */
const ended = (a, ms) => Promise.race([a.finished, wait(ms + 180)]).then(() => { if (a.playState !== 'finished') a.finish(); }, () => {});
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const INKS = ['Ember', 'Azure'], RANKS = ['Apprentice', 'Skylander', 'Portal Master'];
const SAYINGS = ['Well struck', 'Ouch', 'Hmm', 'Your move', 'Good game', 'Lucky'];
const TURN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.4-5.3M17 2v5h-5"/></svg>';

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
const face = (id, owner, opt = {}) => `<span class="face"><svg style="display:none"></svg>${blockSVG(id, owner, opt)}</span>`.replace('<svg style="display:none"></svg>', '')
  .replace('<svg class="block', `<svg style="rotate:${(opt.rot || 0) * 90}deg" class="block`);

function home() {
  if (location.hash) history.replaceState(null, '', location.pathname);
  game = null; disconnect();
  show(`<section class="page home"><div class="paper">
    <div><h1 class="logo" aria-label="Skystones (Unofficial)"><span class="a" aria-hidden="true">SKY</span><span class="b" aria-hidden="true">STONES</span></h1>
      <span class="uno" aria-hidden="true">Unofficial</span>
      <p class="lede">Set a carved skystone. Beat the blade beside it. Flip their stone to your colours.</p>
      <div class="strip o0" aria-hidden="true"><span class="cell"></span><span class="cell"></span><span class="cell"></span></div></div>
    <nav class="menu">
      <button data-go="solo"><b>Play the computer</b><small>Three ranks, from apprentice to portal master</small></button>
      <button data-go="online"><b>Play a friend</b><small>Private room code, or on the same Wi-Fi</small></button>
      <button data-go="table"><b>Share this screen</b><small>Two players, one device</small></button>
      <button data-go="case"><b>Your stones</b><small>Choose the six skystones you bring</small></button>
      <button data-go="help"><b>How to play</b><small>One minute</small></button>
    </nav>
    <div class="prefs"><button class="link" data-go="settings">Sound and settings</button></div>
  </div></section>`, () => {
    on('[data-go]', b => ({ solo: () => setup('solo'), table: () => setup('table'), online, case: builder, help, settings })[b.dataset.go]());
    leaveScreen = demo($$('.strip .cell'));
  });
}
/** The three stones on the tablet keep flipping to one another's colours. */
function demo(cells) {
  let live = true, step = 0; const ids = ['fox', 'whale', 'owl'], own = [1, 0, 0];
  cells.forEach((el, i) => { el.innerHTML = `<span class="stack o${own[i]}">${face(ids[i], own[i])}</span>`; });
  (async () => {
    while (live) {
      await wait(1500); if (!live) return; if (document.hidden) continue;
      const i = [0, 1, 2, 1][step++ % 4], dir = step % 4 === 1 || step % 4 === 2 ? 1 : 3;
      own[i] = 1 - own[i]; await overprint(cells[i], ids[i], 0, own[i], dir, 0);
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
    <li><div class="duo">${cell('fox', 0)}${cell('hare', 1)}</div><p><b>Beat the blade</b>Every skystone shows 0 to 4 crystal blades on each side. Set yours beside a rival stone, and if your touching side has more blades, you take it.</p></li>
    <li><div class="duo">${cell('fox', 0)}${cell('hare', 0)}</div><p><b>Claim the stone</b>Taken stones flip to your colour. Equal blades change nothing. A stone you take doesn't go on to take others.</p></li>
    <li><div class="duo">${cell('wasp', 1)}${cell('wasp', 1, { rot: 1 })}</div><p><b>Turn before you set</b>You can spend quarter-turns to spin a stone first. The side with the harder seat gets more of them.</p></li>
    <li><div class="duo">${cell('moth', 0, { bonus: 1 })}${cell('toad', 1, {}, 'varnished')}</div><p><b>Read the board</b>A crystal well adds a blade to every side. A stone on a rune ward can't be taken. Fallen rubble blocks a square.</p></li>
    <li><div class="duo one">${cell('stag', 0)}</div><p><b>Fill the board</b>When every square is full, most stones in your colour wins. If it's level, whoever kept more quarter-turns wins.</p></li>
  </ol></div><button class="go" data-close>Got it</button>`);
}

const mini = s => `<svg viewBox="0 0 ${s.rows[0].length * 10} ${s.rows.length * 10}" aria-hidden="true">${s.rows.flatMap((r, y) => [...r].map((k, x) => `<rect class="${{ '#': 'wood', w: 'well', v: 'varn' }[k] || 'on'}" x="${x * 10 + 1.2}" y="${y * 10 + 1.2}" width="7.6" height="7.6"/>`)).join('')}</svg>`;

/** kind: solo, table, private or wifi */
function setup(kind) {
  const title = { solo: 'Play the computer', table: 'Share this screen', private: 'Private room', wifi: 'Wi-Fi room' }[kind];
  const pick = (key, value, html) => `<button data-key="${key}" data-value="${value}" aria-pressed="${String(me[key]) === String(value)}">${html}</button>`;
  show(`<section class="page"><div class="paper"><div class="top"><h2>${title}</h2><button class="link" data-back>Back</button></div>
    ${kind === 'private' ? '<p class="quiet">Only people with the code or link can join.</p>' : kind === 'wifi' ? '<p class="quiet">People on your Wi-Fi will see this room in their list. The code works too.</p>' : ''}
    ${kind === 'solo' ? `<h3>Opponent</h3><div class="pick" style="--n:3">${RANKS.map((r, i) => pick('rank', i, `<b>${r}</b>${['Makes mistakes', 'Plays soundly', 'Plans ahead'][i]}`)).join('')}</div>` : ''}
    <h3>Sheet</h3><div class="pick sheets">${DATA.sheetList.map(s => pick('sheet', s.id, `${mini(s)}<b>${s.name}</b>${s.note}`)).join('')}</div>
    <h3>Blocks</h3><div class="pick">${pick('own', false, '<b>Dealt</b>Fresh, evenly matched hands')}${pick('own', true, `<b>Own sets</b>${kind === 'table' ? 'Your set against a random one' : 'Bring the six you chose'}`)}</div>
    <br><button class="go" data-start>${kind === 'private' || kind === 'wifi' ? 'Open the room' : 'Start'}</button></div></section>`, () => {
    on('[data-back]', () => (kind === 'private' || kind === 'wifi' ? online() : home()));
    on('[data-key]', b => {
      const v = JSON.parse(b.dataset.key === 'sheet' ? `"${b.dataset.value}"` : b.dataset.value);
      save({ [b.dataset.key]: v }); $$(`[data-key=${b.dataset.key}]`).forEach(x => x.setAttribute('aria-pressed', x === b)); sfx.lift();
    });
    on('[data-start]', () => {
      if (kind === 'solo' || kind === 'table') return startLocal(kind);
      send({ t: 'create', name: me.name, sheet: me.sheet, ownSets: me.own, nearby: kind === 'wifi', set: me.set });
    });
    if (kind === 'private' || kind === 'wifi') leaveScreen = listen(roomTraffic);
  });
}

function builder() {
  let set = [...me.set];
  show(`<section class="page wide"><div class="paper"><div class="top"><h2>Your set</h2><button class="link" data-back>Back</button></div>
    <p class="quiet">Pick six skystones with no more than ${DATA.budget} blades between them. Used whenever a game is set to own sets.</p>
    <div class="case">${DATA.blockList.map(b => `<button data-id="${b.id}" aria-label="${describe(b.id)}. ${cost(b.id)} blades"><span class="slot">${face(b.id, 0)}</span>${b.name} ${cost(b.id)}</button>`).join('')}</div>
    <div class="budget"><div><div class="meter"><i></i></div><p class="quiet" data-count></p></div><button class="go" data-save>Save set</button></div></div></section>`, () => {
    const draw = () => {
      const c = setCost(set);
      $$('[data-id]').forEach(b => { const o = set.includes(b.dataset.id); if (b.getAttribute('aria-pressed') !== String(o)) { b.setAttribute('aria-pressed', o); $('.slot', b).innerHTML = face(b.dataset.id, o ? 0 : 1); $('.slot', b).className = `slot o${o ? 0 : 1}`; } });
      $('.meter i').style.transform = `scaleX(${Math.min(1, c / DATA.budget)})`; $('.meter').classList.toggle('over', c > DATA.budget);
      $('[data-count]').textContent = `${set.length} of ${DATA.hand} stones, ${c} of ${DATA.budget} blades`; $('[data-save]').disabled = !validSet(set);
    };
    on('[data-id]', b => {
      const id = b.dataset.id;
      if (set.includes(id)) set = set.filter(x => x !== id);
      else if (set.length < DATA.hand) set.push(id); else { sfx.nope(); return toast('Six is the limit. Take one out first.'); }
      sfx.lift(); draw();
    });
    on('[data-save]', () => { save({ set }); toast('Set saved'); home(); }); on('[data-back]', home); draw();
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
      $('[data-rooms]').innerHTML = list.map(r => `<li><button data-code="${esc(r.code)}"><span><b>${esc(r.host)}</b>${esc(DATA.sheets[r.sheet].name)}, ${r.ownSets ? 'own sets' : 'dealt'}</span><span>Join</span></button></li>`).join('') || `<li class="note">${text}</li>`;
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
  const hands = me.own ? [[...me.set], randomSet()] : deal();
  const first = game && game.kind === kind ? 1 - game.state.first : Math.floor(Math.random() * 2);
  const tally = game && game.kind === kind ? game.tally : [0, 0];
  begin({ kind, low: 0, rank: me.rank, names: kind === 'solo' ? [me.name || 'You', RANKS[me.rank]] : ['Ember', 'Azure'], tally, state: newGame({ sheet: me.sheet, hands, first }) });
}
function startOnline(room) {
  const g = game;
  if (g && g.kind === 'online' && g.code === room.code && g.state.seq === room.state.seq && g.state.first === room.state.first && room.status === g.status) {
    g.pending = false; g.here = room.players.map(x => x.here); return refresh();
  }
  begin({ kind: 'online', low: room.you, code: room.code, names: room.players.map(x => x.name), here: room.players.map(x => x.here), tally: room.score, state: room.state, status: room.status });
  if (room.status === 'over') finish();
}

const mine = () => !game.state.over && !game.busy && !game.pending && (game.kind === 'table' || game.state.turn === game.low);
const label = i => { const c = game.state.board[i], s = game.state, at = `Row ${Math.floor(i / s.w) + 1}, column ${i % s.w + 1}`;
  return s.kinds[i] === '#' ? `${at}, rubble` : c ? `${at}, ${INKS[c.o]} ${describe(c.b, c.r, s.kinds[i] === 'w' ? 1 : 0)}` : `${at}, empty${{ w: ' crystal well', v: ' rune ward' }[s.kinds[i]] || ''}`; };
const KIND = { w: '<svg class="kind" viewBox="0 0 100 100" aria-hidden="true"><path class="pool" d="M50 8L82 50L50 92L18 50Z"/><path class="shine" d="M50 20L50 80M36 38L64 62" fill="none"/><text x="50" y="58">+1</text></svg>',
  v: '<svg class="kind" viewBox="0 0 100 100" aria-hidden="true"><path class="shine" d="M50 16A34 34 0 1 1 49.9 16ZM50 26V74M28 40L72 60M72 40L28 60" fill="none"/></svg>' };

function begin(g) {
  const s = g.state, top = 1 - g.low;
  const stale = game; if (stale) stale.dead = true;
  game = Object.assign(g, { held: null, rot: 0, busy: false, pending: false, chain: Promise.resolve() });
  const side = (o, cls) => `<div class="side ${cls} o${o}" data-side="${o}"><div class="who"><span class="name">${esc(g.names[o])}</span><span class="turns"></span></div>
    <div class="hand">${s.hands[o].map((h, i) => `<button data-owner="${o}" data-slot="${i}" class="${h.used ? 'used' : ''}" aria-label="${describe(h.b)}">${face(h.b, o)}</button>`).join('')}</div></div>`;
  show(`<section class="game" style="--cols:${s.w};--rows:${s.h}">
    <header class="bar"><button class="icon" data-leave aria-label="Leave game"><svg viewBox="0 0 24 24"><path d="M15 4L7 12L15 20"/></svg></button>
      <div class="tallyline"><i class="o${g.low}" style="--from:right"></i><div class="n"><span class="o${g.low}" data-n="${g.low}">0</span><span class="o${top}" data-n="${top}">0</span></div><i class="o${top}" style="--from:left"></i></div>
      <button class="icon" data-menu aria-label="Settings and rules"><svg viewBox="0 0 24 24"><path d="M4 6H20M4 12H20M4 18H20"/></svg></button></header>
    ${side(top, 'foe')}
    <div class="bed"><div class="grid">${s.board.map((c, i) => `<button class="cell ${s.kinds[i] === '#' ? 'void' : ''} ${s.kinds[i] === 'v' ? 'varnished' : ''} ${c ? 'full' : ''}" data-cell="${i}" ${s.kinds[i] === '#' ? 'disabled' : ''}>${KIND[s.kinds[i]] || ''}${c ? stack(c, s.kinds[i]) : ''}</button>`).join('')}</div></div>
    ${side(g.low, 'me')}
    <div class="tools"><button class="btn" data-turn>${TURN}Turn</button><p data-hint></p>${g.kind === 'online' ? '<button class="btn" data-say>Say</button>' : ''}</div></section>`, () => {
    controls();
    if (g.kind === 'online') leaveScreen = listen(m => { g.chain = g.chain.then(() => { if (!g.dead && game === g) return traffic(m); }).catch(console.error); });
    refresh(); computer();
  });
}
const stack = (c, kind) => `<span class="stack o${c.o}">${face(c.b, c.o, { rot: c.r, bonus: kind === 'w' ? 1 : 0 })}</span>`;

function refresh() {
  const g = game, s = g.state, n = score(s), total = [...s.kinds].filter(x => x !== '#').length;
  $$('.tallyline i').forEach((el, i) => el.style.setProperty('--v', n[i ? 1 - g.low : g.low] / total));
  $$('[data-n]').forEach(el => { el.textContent = n[el.dataset.n]; });
  $$('[data-side]').forEach(el => {
    const o = +el.dataset.side, active = !s.over && s.turn === o; el.classList.toggle('active', active);
    const left = s.turns[o] - (active && g.held !== null ? g.rot : 0);
    $('.turns', el).innerHTML = `${TURN}<span>${left} turn${left === 1 ? '' : 's'} left</span>`;
  });
  $$('.hand button').forEach(b => {
    const o = +b.dataset.owner, i = +b.dataset.slot, h = s.hands[o][i], held = mine() && s.turn === o && g.held === i;
    b.classList.toggle('used', h.used); b.classList.toggle('held', held); b.disabled = h.used || !mine() || s.turn !== o;
    b.setAttribute('aria-pressed', held); b.setAttribute('aria-label', describe(h.b, held ? g.rot : 0)); $('svg', b).style.rotate = `${held ? g.rot * 90 : 0}deg`;
  });
  $('.grid').classList.toggle('can', g.held !== null && mine());
  $$('[data-cell]').forEach(el => el.setAttribute('aria-label', label(+el.dataset.cell)));
  $('[data-turn]').disabled = !mine() || g.held === null || s.turns[s.turn] === 0;
  const other = g.names[1 - g.low];
  $('[data-hint]').textContent = s.over ? 'The board is full.'
    : g.kind === 'online' && !net.up ? 'Connection lost. Reconnecting…'
    : g.kind === 'online' && !g.here[1 - g.low] ? `${other} lost connection. Holding their seat for two minutes.`
    : !mine() ? (g.kind === 'solo' || g.kind === 'online') && s.turn !== g.low ? `${other} is choosing.` : ''
    : g.held === null ? `${g.kind === 'table' ? `${INKS[s.turn]}: pick` : 'Pick'} a stone to set.` : 'Choose a square, or drag it there.';
}

function hold(slot) { const g = game; if (!mine()) return; if (g.held === slot) { g.held = null; } else { g.held = slot; sfx.lift(); } g.rot = 0; clearPreview(); refresh(); }
function turnHeld() {
  const g = game; if (!mine() || g.held === null) return;
  const max = Math.min(3, g.state.turns[g.state.turn]); if (!max) { sfx.nope(); return; }
  g.rot = g.rot >= max ? 0 : g.rot + 1; sfx.turn(); refresh(); if (g.over !== undefined) preview(g.over);
}
function clearPreview() { $$('.ghost').forEach(x => x.remove()); $$('.threat').forEach(x => x.classList.remove('threat')); }
function preview(cell) {
  const g = game; clearPreview(); g.over = cell;
  if (cell === undefined || g.held === null || !mine() || !legal(g.state, { slot: g.held, rot: g.rot, cell })) return;
  const s = g.state, b = s.hands[s.turn][g.held].b;
  $(`[data-cell="${cell}"]`).insertAdjacentHTML('beforeend', `<span class="ghost o${s.turn}">${face(b, s.turn, { rot: g.rot, bonus: s.kinds[cell] === 'w' ? 1 : 0 })}</span>`);
  for (const t of captures(s, cell, b, g.rot, s.turn)) $(`[data-cell="${t.cell}"]`).classList.add('threat');
}
function setAt(cell) {
  const g = game; if (!mine()) return;
  if (g.held === null) { if (!g.state.board[cell]) toast('Pick a stone from your hand first.'); return; }
  const move = { slot: g.held, rot: g.rot, cell };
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
        drag.ghost = document.createElement('div'); drag.ghost.className = `fly o${g.state.turn}`; drag.size = $('[data-cell]').offsetWidth * 0.92;
        drag.ghost.style.cssText = `width:${drag.size}px;height:${drag.size}px`; drag.ghost.innerHTML = face(g.state.hands[g.state.turn][drag.slot].b, g.state.turn, { rot: g.rot }); document.body.append(drag.ghost); drag.el.style.opacity = 0.25;
      }
      const lift = e.pointerType === 'mouse' ? 0.5 : 0.8; // keep the block clear of a finger
      drag.ghost.style.transform = `translate(${e.clientX - drag.size / 2}px,${e.clientY - drag.size * lift}px)`;
      const c = cellAt(e); if (c !== g.over) preview(c);
    } else if (e.pointerType === 'mouse' && g.held !== null) { const c = cellAt(e); if (c !== g.over) preview(c); }
  });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; if (!d.ghost) return;
    d.ghost.remove(); d.el.style.opacity = ''; swallow = true; setTimeout(() => { swallow = false; }, 60);
    const c = e.type === 'pointerup' ? cellAt(e) : undefined;
    if (c !== undefined && legal(g.state, { slot: d.slot, rot: g.rot, cell: c })) { g.flyFrom = d.ghostRect = { x: e.clientX, y: e.clientY, size: d.size }; setAt(c); } else preview(undefined);
  };
  root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
  root.addEventListener('focusin', e => { const c = e.target.closest('[data-cell]'); if (c && c.matches(':focus-visible')) preview(+c.dataset.cell); });
  on('[data-turn]', turnHeld); on('[data-leave]', askLeave); on('[data-menu]', menu);
  on('[data-say]', () => { const d = dialog(`<h2>Say something</h2><div class="says">${SAYINGS.map((t, i) => `<button class="btn" data-i="${i}">${t}</button>`).join('')}</div>`); on('[data-i]', b => { send({ t: 'react', i: +b.dataset.i }); d.close(); }, d); });
}
addEventListener('keydown', e => {
  if (!game || !$('.game') || document.querySelector('dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
  const s = game.state, at = document.activeElement?.dataset?.cell;
  if (e.key === 'r' || e.key === 'R') turnHeld();
  else if (e.key === 'Escape') { if (game.held !== null) hold(game.held); }
  else if (/^[1-6]$/.test(e.key) && mine()) { const i = e.key - 1; if (!s.hands[s.turn][i].used) hold(i); }
  else if (e.key.startsWith('Arrow')) {
    e.preventDefault(); const [dx, dy] = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    let x = at === undefined ? 0 : at % s.w, y = at === undefined ? 0 : Math.floor(at / s.w); if (at !== undefined) { x += dx; y += dy; }
    while (x >= 0 && y >= 0 && x < s.w && y < s.h) { const c = $(`[data-cell="${y * s.w + x}"]`); if (!c.disabled) { c.focus({ focusVisible: true }); preview(y * s.w + x); break; } x += dx || (at === undefined ? 1 : 0); y += dy; }
  }
});

/** Flips a captured stone to its new owner's colours, starting from the side it was attacked from. */
async function overprint(cell, id, rot, owner, dir, bonus) {
  const holder = $('.stack', cell); if (!holder) return;
  const next = document.createElement('span'); next.className = `o${owner}`; next.style.cssText = 'position:absolute;inset:0'; next.innerHTML = face(id, owner, { rot, bonus });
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
  const g = game, s = g.state, o = s.turn, b = s.hands[o][move.slot].b, bonus = s.kinds[move.cell] === 'w' ? 1 : 0;
  g.busy = true; const src = $(`.hand [data-owner="${o}"][data-slot="${move.slot}"]`), cell = $(`[data-cell="${move.cell}"]`);
  const a = src.getBoundingClientRect(), z = cell.getBoundingClientRect(), drop = g.flyFrom; g.flyFrom = null; g.held = null;
  const taken = play(s, move);
  const fly = document.createElement('div'); fly.className = `fly o${o}`; fly.style.cssText = `width:${z.width}px;height:${z.height}px`; fly.innerHTML = face(b, o, { rot: move.rot, bonus }); document.body.append(fly);
  src.classList.add('used'); clearPreview();
  const start = drop ? { x: drop.x - z.width / 2, y: drop.y - z.height / 2, k: 0.95 } : { x: a.x + a.width / 2 - z.width / 2, y: a.y + a.height / 2 - z.height / 2, k: a.width / z.width };
  const to = (x, y, k) => ({ transform: `translate(${x}px,${y}px) scale(${k})` });
  const time = calm.matches ? 1 : drop ? 200 : 400;
  await ended(fly.animate([to(start.x, start.y, start.k), { ...to(z.x, z.y, 1.24), offset: 0.7, easing: 'cubic-bezier(.7,0,1,1)' }, to(z.x, z.y, 1)], { duration: time, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' }), time);
  fly.remove(); if (g.dead) return;
  cell.classList.add('full'); cell.insertAdjacentHTML('beforeend', stack({ b, r: move.rot, o }, s.kinds[move.cell]));
  sfx.press(); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(14);
  if (!calm.matches) {
    $('.stack', cell).animate([{ transform: 'scale(1.06,.9)' }, { transform: 'scale(.97,1.04)' }, { transform: 'none' }], 200);
    $('.bed').animate([{ transform: 'translateY(4px)' }, { transform: 'translateY(-2px)' }, { transform: 'none' }], 170);
  }
  refresh();
  if (taken.length) {
    await wait(130);
    await Promise.all(taken.map(async (t, i) => { await wait(i * 120); const v = s.board[t.cell]; sfx.roll(i); await overprint($(`[data-cell="${t.cell}"]`), v.b, v.r, o, t.dir, s.kinds[t.cell] === 'w' ? 1 : 0); }));
  }
  if (g.dead) return;
  announce(`${g.names[o]} set ${DATA.blocks[b].name}${taken.length ? ` and took ${taken.map(t => DATA.blocks[s.board[t.cell].b].name).join(', ')}` : ''}.`);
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

async function traffic(m) {
  const g = game;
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

function finish() {
  const g = game, s = g.state, w = winner(s), n = score(s), won = w === g.low, level = n[0] === n[1];
  $$('dialog', document).forEach(d => d.close());
  const title = w < 0 ? 'Stalemate' : g.kind === 'table' ? `${INKS[w]} wins` : won ? 'You win' : `${esc(g.names[w])} wins`;
  if (w >= 0) (g.kind === 'table' || won ? sfx.win : sfx.lose)();
  announce(`${title}. ${n[g.low]} to ${n[1 - g.low]}.`);
  const d = dialog(`<div class="verdict ${w < 0 ? '' : `o${w}`}"><h2>${title}</h2><p class="count">${n[g.low]} - ${n[1 - g.low]}</p>
    <p>${level && w >= 0 ? `Level on stones. ${esc(g.names[w])} kept more quarter-turns.` : level ? 'Level on stones and on quarter-turns.' : ''}</p>
    <p class="quiet">${esc(g.names[g.low])} ${g.tally[g.low]}, ${esc(g.names[1 - g.low])} ${g.tally[1 - g.low]} this session</p><br>
    <button class="go" data-again>${g.kind === 'online' ? 'Rematch' : 'Play again'}</button><button class="go alt" data-home>${g.kind === 'online' ? 'Leave room' : 'Back to menu'}</button><br><p class="quiet" data-vote></p><button class="link" data-look>Look at the board</button></div>`, { stay: true });
  on('[data-again]', b => { if (g.kind !== 'online') return startLocal(g.kind); send({ t: 'rematch' }); b.disabled = true; $('[data-vote]', d).textContent = `Waiting for ${g.names[1 - g.low]}.`; }, d);
  on('[data-home]', quit, d);
  on('[data-look]', () => { d.close(); $('[data-hint]').textContent = 'The board is full.'; const t = $('[data-turn]'); t.outerHTML = '<button class="btn" data-result>Result</button>'; on('[data-result]', finishAgain); }, d);
}
function finishAgain() { const b = $('[data-result]'); b.outerHTML = `<button class="btn" data-turn disabled>${TURN}Turn</button>`; const s = prefs.sound; prefs.sound = false; finish(); prefs.sound = s; }

function quit() { const g = game; if (g) g.dead = true; if (g?.kind === 'online') { send({ t: 'leave' }); seat.set(null); game = null; return online(); } home(); }
function askLeave() {
  if (game.state.over || !game.state.seq && game.kind !== 'online') return quit();
  const d = dialog(`<h2>Leave this game?</h2><p>${game.kind === 'online' ? `The room closes and ${esc(game.names[1 - game.low])} goes back to the lobby.` : 'This game won’t be saved.'}</p><br><button class="go" data-yes>Leave</button><button class="go alt" data-close>Keep playing</button>`);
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
  if (seat.get()) return online();
  home();
}
addEventListener('hashchange', () => { if (/^#[A-Za-z]{5}$/.test(location.hash)) arrive(); });
arrive();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
