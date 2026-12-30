// Rooms without a server. The host's browser keeps the room and the guest's browser connects straight to it
// over WebRTC. PeerJS's free public service only introduces the two; no game traffic passes through it.
import { DATA, deal, legal, newGame, play, randomSet, validSet, winner } from './engine.js';
import { emit, net, seat, store } from './net.js';
import { AWAY_MS, TURN_MS, card, reach } from './ranked.js';

const BROKER = 'wss://0.peerjs.com/peerjs?key=peerjs&version=1.5.4';
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', CODE = /^[B-DF-HJ-NP-TV-XZ]{5}$/;
const GRACE = 120000, SLOTS = 3, SAVED = 'skystones.room';
const token = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');
const newCode = () => { let c = ''; while (c.length < 5) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < 240) c += LETTERS[b % 20]; } return c; };
const roomId = code => `skystones-room-${code}`;
const cleanName = v => [...(typeof v === 'string' ? v : '').normalize('NFC').replace(/\p{C}/gu, '').trim().replace(/\s+/g, ' ')].slice(0, 14).join('') || 'Printer';
const count = v => (Number.isInteger(v) && v >= 0 && v < 1e6 ? v : 0);

// ---------------------------------------------------------------- introductions

/** A named place on the introduction service, reopened whenever it drops. */
class Line {
  constructor(id, on, key = token()) { Object.assign(this, { id, on, key, pipes: new Map(), tries: 0, up: false }); this.open(); }
  open() {
    clearTimeout(this.timer);
    const ws = (this.ws = new WebSocket(`${BROKER}&id=${this.id}&token=${this.key}`));
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === 'OPEN') { this.up = true; this.since = Date.now(); this.tries = 0; this.on.up?.(); }
      else if (m.type === 'ID-TAKEN') { this.stop(); this.on.taken?.(); }
      else if (m.type === 'EXPIRE') { for (const p of [...this.pipes.values()]) if (p.peer === m.src && !p.answered) { p.absent = true; p.close(); } }
      else if (m.payload && typeof m.src === 'string') this.signal(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws || this.stopped) return;
      const was = this.up; this.up = false; if (was || !this.tries) this.on.down?.();
      this.timer = setTimeout(() => this.open(), Math.min(10000, 700 * 2 ** this.tries++));
    };
    clearInterval(this.beat);
    this.beat = setInterval(() => { if (ws.readyState === 1) ws.send('{"type":"HEARTBEAT"}'); }, 5000);
  }
  signal(m) {
    const id = m.payload.connectionId; let p = this.pipes.get(id);
    if (m.type === 'OFFER' && !p && this.on.caller && typeof id === 'string' && this.pipes.size < 16) { p = new Pipe(this, m.src, id); this.on.caller(p); }
    if (p && p.peer === m.src) p.signal(m.type, m.payload);
  }
  post(type, dst, payload) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ type, dst, payload })); }
  nudge() { if (!this.stopped && this.ws.readyState > 1) { this.tries = 0; this.open(); } }
  stop({ keep } = {}) {
    this.stopped = true; this.up = false; clearTimeout(this.timer); clearInterval(this.beat); this.ws.close();
    for (const p of [...this.pipes.values()]) if (p !== keep) p.close();
  }
}

/** One direct connection between two browsers, carrying JSON. */
class Pipe {
  constructor(line, peer, id = `dc_${token().slice(0, 12)}`, calling = false) {
    Object.assign(this, { line, peer, id, ready: false, waiting: [], heard: Date.now() });
    line.pipes.set(id, this);
    const pc = (this.pc = new RTCPeerConnection({ iceServers: ICE }));
    pc.onicecandidate = e => { if (e.candidate) line.post('CANDIDATE', peer, { candidate: e.candidate, type: 'data', connectionId: id }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') this.close(); };
    this.late = setTimeout(() => { if (!this.ready) this.close(); }, 15000);
    if (calling) {
      // The service reports a missing peer only now and then, so silence has to count as absence too.
      setTimeout(() => { if (!this.answered) { this.absent = true; this.close(); } }, 4000);
      this.bind(pc.createDataChannel(id));
      this.describe('OFFER', { label: id, reliable: true, serialization: 'json' });
    } else pc.ondatachannel = e => this.bind(e.channel);
  }
  async describe(type, extra) {
    try { await this.pc.setLocalDescription(); } catch { return this.close(); }
    const { type: t, sdp } = this.pc.localDescription;
    this.line.post(type, this.peer, { sdp: { type: t, sdp }, type: 'data', connectionId: this.id, browser: 'skystones', ...extra });
  }
  async signal(type, p) {
    try {
      if (type === 'CANDIDATE') return this.pc.remoteDescription ? await this.pc.addIceCandidate(p.candidate) : void this.waiting.push(p.candidate);
      if (type !== 'OFFER' && type !== 'ANSWER') return;
      this.answered = true;
      await this.pc.setRemoteDescription(p.sdp);
      for (const c of this.waiting.splice(0)) await this.pc.addIceCandidate(c).catch(() => {});
      if (type === 'OFFER') await this.describe('ANSWER');
    } catch { if (type !== 'CANDIDATE') this.close(); }
  }
  bind(dc) {
    this.dc = dc;
    dc.onopen = () => {
      this.ready = true; this.heard = Date.now(); clearTimeout(this.late);
      this.beat = setInterval(() => { if (Date.now() - this.heard > 13000) this.close(); else this.send({ t: 'ping' }); }, 4000);
      this.onopen?.();
    };
    dc.onmessage = e => {
      this.heard = Date.now();
      if (typeof e.data !== 'string' || e.data.length > 8192) return;
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m && typeof m === 'object' && m.t !== 'ping') this.onmessage?.(m);
    };
    dc.onclose = () => this.close();
  }
  send(m) { if (this.dc?.readyState === 'open') this.dc.send(JSON.stringify(m)); }
  /** Lets the last message leave before hanging up. */
  finish() { this.onclose = this.onmessage = null; setTimeout(() => this.close(), 400); }
  close() {
    if (this.closed) return;
    this.closed = true; this.ready = false; clearTimeout(this.late); clearInterval(this.beat);
    this.line.pipes.delete(this.id); this.pc.close(); this.onclose?.();
  }
}

// ------------------------------------------------------------------ hosting

let me = null, room = null, guest = null; // our own line, the room we host, the room we visit

const view = () => ({ t: 'room', code: room.code, you: 0, status: room.status, sheet: room.sheet, ownSets: room.ownSets, nearby: room.nearby,
  score: [...room.score], votes: [...room.votes], state: structuredClone(room.state), ranked: ratings(room), clock: left(room),
  players: [{ name: room.names[0], here: true }, room.names[1] ? { name: room.names[1], here: !!room.pipe } : null] });
const wire = () => ({ t: 'room', sheet: room.sheet, ownSets: room.ownSets, nearby: room.nearby, names: room.names, hands: room.hands, first: room.first, log: room.log, score: room.score, votes: room.votes, ranked: ratings(room), clock: left(room) });
const keep = () => { const { pipe, line, beacon, timer, bell, state, ...rest } = room; store(SAVED, rest); };
const ratings = r => r.ranked && r.ranked.map(c => c && { rating: c.rating, games: c.games });
/** Milliseconds left for this turn of a ranked match. */
const left = r => (r.ranked && r.status === 'playing' ? Math.max(0, r.turnAt + TURN_MS - Date.now()) : null);
const setUp = up => { if (net.up !== up) { net.up = up; emit({ t: up ? 'up' : 'down' }); } };

function create(m) {
  if (!DATA.sheets[m.sheet]) return;
  stopSeeking(); openRoom(m);
}
function openRoom(m) {
  hangUp();
  room = { code: newCode(), key: token(), guestToken: null, sheet: m.sheet, ownSets: !!m.ownSets, nearby: !!m.nearby, names: [cleanName(m.name), null],
    sets: [validSet(m.set) ? m.set : randomSet(), null], hands: null, first: Math.random() < 0.5 ? 0 : 1, log: [], status: 'waiting', score: [0, 0], votes: [], state: null,
    ranked: m.ranked ? [m.ranked, null] : null, turnAt: 0 };
  host();
}
function host() {
  const r = room; let named = false;
  me?.stop(); me = null; browse(false);
  r.line = new Line(roomId(r.code), {
    up() {
      if (room !== r) return;
      named = true; net.up = true;
      if (r.ranked && r.status === 'waiting') { emit({ t: 'queued' }); return lookRound(); }
      claim(); if (r.status === 'waiting') { emit(view()); announce(); }
    },
    down() { if (room === r && r.status === 'waiting') { net.up = false; emit({ t: 'down' }); } },
    taken() { if (room !== r) return; if (named || r.status !== 'waiting') return end(null); r.code = newCode(); host(); },
    caller(p) { p.onmessage = q => admit(p, q); },
  }, r.key);
  if (r.status !== 'waiting') { net.up = true; hold(r); queueMicrotask(() => room === r && emit(view())); }
}
const claim = () => { seat.set({ code: room.code, token: room.key, host: true, ranked: !!room.ranked }); keep(); };
/** Keeps an absent guest's seat for a while. A ranked host who was the one offline can't claim the match. */
function hold(r, ms = r.ranked ? AWAY_MS : GRACE) {
  clearTimeout(r.timer);
  r.timer = setTimeout(() => {
    if (room !== r) return;
    if (r.ranked && r.status === 'playing') {
      if (!r.line.up) return end(0, 'away');
      const back = Date.now() - r.line.since; if (back < 15000) return hold(r, 15000 - back);
    }
    end(1, 'away');
  }, ms);
}
/** Ranked turns are timed. The guest gets a moment more, for a slow line. */
function wind(r) {
  clearTimeout(r.bell); if (!r.ranked || r.status !== 'playing') return;
  const turn = r.state.turn;
  r.bell = setTimeout(() => { if (room === r) end(turn, 'time'); }, left(r) + (turn ? 2000 : 0));
}
function restore() {
  const saved = store(SAVED), s = seat.get();
  if (!saved || !s?.host || saved.code !== s.code) return false;
  room = saved; room.state = room.hands && replay(room);
  if (room.state?.turn === 1) room.turnAt = Math.max(room.turnAt, Date.now() - TURN_MS + 20000); // our reload shouldn't cost the guest their turn
  host(); wind(room); return true;
}
function replay(r) {
  const s = newGame({ sheet: r.sheet, hands: r.hands, first: r.first });
  for (const x of r.log) play(s, x);
  return s;
}
function start() {
  room.hands = room.ownSets ? room.sets.map(x => [...x]) : deal();
  room.first = 1 - room.first; room.log = []; room.votes = []; room.status = 'playing'; room.state = replay(room); room.turnAt = Date.now();
  claim(); wind(room); tellAll();
}
const tellAll = () => { keep(); room.pipe?.send(wire()); emit(view()); };

/** First message from someone who has connected to our room. */
function admit(p, m) {
  if (!room) return p.close();
  if (m.t === 'join' && !room.guestToken && !m.ranked === !room.ranked) {
    room.guestToken = token(); room.names[1] = cleanName(m.name); room.sets[1] = validSet(m.set) ? m.set : randomSet();
    if (room.ranked) room.ranked[1] = card(m.ranked);
    stopSeeking(); seatGuest(p); p.send({ t: 'seat', token: room.guestToken }); silence(); start();
  } else if (m.t === 'resume' && room.guestToken && m.token === room.guestToken) {
    seatGuest(p); p.send(wire()); emit({ t: 'presence', seat: 1, here: true });
  } else { p.send({ t: 'refused', why: m.t === 'join' ? 'taken' : 'missing' }); p.finish(); }
}
function seatGuest(p) {
  const r = room, old = r.pipe; r.pipe = p; clearTimeout(r.timer);
  if (old) { old.onclose = old.onmessage = null; old.send({ t: 'replaced' }); old.finish(); }
  p.onmessage = m => { if (room === r) act(1, m); };
  p.onclose = () => {
    if (room !== r || r.pipe !== p) return;
    r.pipe = null; emit({ t: 'presence', seat: 1, here: false }); hold(r);
  };
}
/** Something a player did. Seat 0 is us, seat 1 the guest; both go through the same checks. */
function act(who, m) {
  const s = room.state;
  if (m.t === 'move') {
    if (room.status !== 'playing' || s.turn !== who) return;
    const move = { slot: m.slot, rot: m.rot, cell: m.cell };
    if (m.seq !== s.seq || !legal(s, move)) return who ? room.pipe?.send(wire()) : emit(view());
    play(s, move); room.log.push(move);
    if (s.over) { room.status = 'over'; const w = winner(s); if (w >= 0) room.score[w]++; }
    room.turnAt = Date.now(); wind(room); keep(); room.pipe?.send({ t: 'move', move, score: room.score });
    emit({ t: 'move', move, state: structuredClone(s), status: room.status, score: [...room.score], clock: left(room) });
  } else if (m.t === 'rematch' && room.status === 'over' && !room.ranked) {
    if (!room.votes.includes(who)) room.votes.push(who);
    if (room.votes.length === 2) start(); else { keep(); room.pipe?.send({ t: 'votes', votes: room.votes }); emit({ t: 'votes', votes: [...room.votes] }); }
  } else if (m.t === 'react' && Number.isInteger(m.i) && m.i >= 0 && m.i < 6) {
    room.pipe?.send({ t: 'react', seat: who, i: m.i }); emit({ t: 'react', seat: who, i: m.i });
  } else if (m.t === 'leave') {
    if (who) end(1); else { room.pipe?.send({ t: 'closed', lost: 0, why: 'left' }); hangUp(); }
  }
}
/** Closes the room because of one seat (null: nobody's fault). In an unfinished ranked match that seat loses. */
function end(lost, why = 'left') {
  const { code, names, pipe } = room;
  if (why === 'time') pipe?.send({ t: 'closed', lost, why });
  hangUp(); seat.set(null); emit({ t: 'closed', code, who: lost === null ? 'Connection' : names[lost], lost, why });
}

// ----------------------------------------------------------------- visiting

function dial(code, hello, ranked = false) {
  if (guest) { guest.over = true; guest.pipe?.close(); }
  guest = { code, hello, ranked, since: Date.now(), inside: false, answered: false, pipe: null };
  if (me?.up) attempt();
}
function attempt() {
  const g = guest; if (!g || g.pipe || g.over || !me?.up) return;
  const p = (g.pipe = new Pipe(me, roomId(g.code), undefined, true));
  p.onopen = () => p.send(g.hello);
  p.onmessage = m => { if (guest === g) fromHost(g, m); };
  p.onclose = () => {
    if (guest !== g || g.over) return;
    g.pipe = null;
    if (g.inside) { g.inside = g.answered = false; g.since = Date.now(); g.hello = { t: 'resume', token: seat.get()?.token }; setUp(false); }
    else if (p.answered) g.answered = true;
    const back = g.hello.t === 'resume', spent = Date.now() - g.since;
    // Try again once in case the host's phone is just waking up. A host that answered but never connected is a network problem.
    if (back ? spent > (g.ranked ? AWAY_MS : GRACE) : !p.absent || spent > 3500) return refuse(p.absent || back ? 'missing' : 'blocked');
    setTimeout(attempt, back ? 2000 : 900);
  };
}
function refuse(why) {
  const g = guest, to = g.hello.t; g.over = true; clearTimeout(g.bell); g.pipe?.finish(); guest = null;
  if (to === 'resume') seat.set(null);
  net.up = !!me?.up;
  if (seeking && to === 'join') { seeking.skip.add(g.code); return wait(); }
  if (!g.ranked || to !== 'resume') return emit({ t: 'refused', why, to });
  // The host is gone. It is their loss only if we were reachable in time and nobody was there.
  const theirs = !g.answered && me?.up && me.since - g.since < AWAY_MS - 5000;
  emit({ t: 'closed', code: g.code, who: 'Your rival', lost: theirs ? 0 : 1, why: 'away' });
}
/** The host is another person's browser, so everything it says is rebuilt here from known parts and replayed by the rules. */
function fromHost(g, m) {
  if (m.t === 'seat' && typeof m.token === 'string') seat.set({ code: g.code, token: m.token.slice(0, 64), ranked: g.ranked });
  else if (m.t === 'room') {
    const hands = m.hands, ok = Object.hasOwn(DATA.sheets, m.sheet) && Array.isArray(hands) && hands.length === 2 && Array.isArray(m.log) && m.log.length <= 16 && Array.isArray(m.names) &&
      hands.every(h => Array.isArray(h) && h.length === DATA.hand && h.every(id => typeof id === 'string' && Object.hasOwn(DATA.blocks, id)));
    if (!ok) return;
    // In a ranked match both hands must be proper sets, and ours must be the one we brought.
    if (g.ranked && (!Array.isArray(m.ranked) || !hands.every(validSet) || (g.hello.set && g.hello.set.join() !== hands[1].join()))) return refuse('missing');
    try { g.state = replay({ sheet: m.sheet, hands, first: m.first ? 1 : 0, log: m.log }); } catch { return; }
    const ranked = g.ranked ? [0, 1].map(i => { const { rating, games } = card(m.ranked[i]); return { rating, games }; }) : null;
    stopSeeking(); g.inside = true; g.score = [count(m.score?.[0]), count(m.score?.[1])]; setUp(true);
    const clock = ranked && !g.state.over ? Math.min(TURN_MS, count(m.clock)) : null; watch(g, clock);
    emit({ t: 'room', code: g.code, you: 1, ranked, clock, status: g.state.over ? 'over' : 'playing', sheet: m.sheet, ownSets: !!m.ownSets, nearby: !!m.nearby, score: [...g.score],
      votes: (m.votes || []).filter?.(v => v === 0 || v === 1) || [], state: structuredClone(g.state), players: [0, 1].map(i => ({ name: cleanName(m.names[i]), here: true })) });
  } else if (m.t === 'move' && g.state && m.move) {
    const move = { slot: m.move.slot, rot: m.move.rot, cell: m.move.cell };
    if (!legal(g.state, move)) return g.pipe.close(); // out of step: reconnect for a fresh copy
    play(g.state, move); g.score = [count(m.score?.[0]), count(m.score?.[1])];
    const clock = g.ranked && !g.state.over ? TURN_MS : null; watch(g, clock);
    emit({ t: 'move', move, state: structuredClone(g.state), status: g.state.over ? 'over' : 'playing', score: [...g.score], clock });
  } else if (m.t === 'votes' && Array.isArray(m.votes)) emit({ t: 'votes', votes: m.votes.filter(v => v === 0 || v === 1) });
  else if (m.t === 'react' && Number.isInteger(m.i) && m.i >= 0 && m.i < 6) emit({ t: 'react', seat: m.seat ? 1 : 0, i: m.i });
  else if (m.t === 'refused') refuse(m.why === 'taken' ? 'taken' : 'missing');
  else if (m.t === 'closed' || m.t === 'replaced') {
    const late = m.lost === 1 && m.why === 'time' && g.state?.turn === 1; // the only way a host can end the match against us
    letGo(g, { t: m.t, who: 'Your friend', lost: late ? 1 : 0, why: m.why === 'time' ? 'time' : 'left' });
  }
}
function letGo(g, m) { g.over = true; clearTimeout(g.bell); g.pipe?.finish(); guest = null; seat.set(null); net.up = !!me?.up; emit({ ...m, code: g.code }); }
/** The host keeps the clock, so watch the host's own turns from here. */
function watch(g, clock) {
  clearTimeout(g.bell);
  if (clock !== null && g.state.turn === 0) g.bell = setTimeout(() => { if (guest === g) letGo(g, { t: 'closed', who: 'Your rival', lost: 0, why: 'time' }); }, clock + 8000);
}

// ------------------------------------------------------------- ranked matches

/** With no server to pair people up, everyone looking for a ranked match opens a room, puts its code on one of a few
 *  well-known tables, and calls round the other tables. Of two players in reach, one joins the other's room. */
const TABLES = 5, table = i => `skystones-ranked-${i}`;
let seeking = null;
function stopSeeking() { clearTimeout(seeking?.timer); seeking = null; }
function seek(m) {
  if (seeking) return;
  if (guest) { guest.over = true; guest.pipe?.close(); guest = null; }
  seeking = { name: m.name, set: validSet(m.set) ? m.set : randomSet(), card: card(m.card), since: Date.now(), skip: new Set(), found: new Map() };
  wait();
}
function wait() {
  const k = seeking; k.found.clear();
  openRoom({ name: k.name, set: k.set, sheet: DATA.sheetList[Math.floor(Math.random() * DATA.sheetList.length)].id, ownSets: true, ranked: k.card });
}
function lookRound() {
  const k = seeking, r = room; if (!k || r?.status !== 'waiting') return;
  clearTimeout(k.timer); k.timer = setTimeout(lookRound, 6000);
  if (!r.line.up) return;
  if (!r.beacon) takeTable();
  for (let i = 0; i < TABLES; i++) {
    const id = table(i);
    if (r.beacon?.id === id || [...r.line.pipes.values()].some(p => p.peer === id)) continue;
    const p = new Pipe(r.line, id, undefined, true);
    p.onmessage = m => {
      if (seeking !== k || m.t !== 'here' || !CODE.test(m.code)) return;
      const c = card(m.card); if (c.id === k.card.id) return; // our own other tab
      k.found.set(id, { code: m.code, rating: c.rating, since: Date.now() - count(m.waited) });
      setTimeout(choose, 700); // someone nearer may answer too
    };
    p.onclose = () => { if (seeking === k) k.found.delete(id); };
  }
  choose();
}
function takeTable(i = 0) {
  const k = seeking, r = room; if (i >= TABLES) return;
  r.beacon = new Line(table(i), {
    taken() { if (room === r && seeking === k) { r.beacon = null; takeTable(i + 1); } },
    caller(p) { p.onopen = () => p.send({ t: 'here', code: r.code, card: k.card, waited: Date.now() - k.since }); },
  });
}
function choose() {
  const k = seeking, r = room; if (!k || r?.status !== 'waiting') return;
  const now = Date.now(), gap = f => Math.abs(f.rating - k.card.rating);
  const near = [...k.found.values()].filter(f => !k.skip.has(f.code) && gap(f) <= reach(now - Math.min(k.since, f.since))).sort((a, b) => gap(a) - gap(b));
  for (const f of near) f.inReach ??= now;
  // Both of us see this, so the later code does the joining. If that hasn't happened after a while, go ourselves.
  const f = near.find(x => !r.beacon?.up || x.code < r.code || now - x.inReach > 15000); if (!f) return;
  clearTimeout(k.timer); hangUp(); connect();
  dial(f.code, { t: 'join', name: k.name, set: k.set, ranked: k.card }, true);
}

// ----------------------------------------------------------------- same Wi-Fi

/** Devices on one Wi-Fi share a public address, so a fingerprint of it works as a meeting place. */
let place = null;
function meetingPlace() {
  return (place ??= (async () => {
    const pc = new RTCPeerConnection({ iceServers: ICE }); pc.createDataChannel('x');
    const ip = await new Promise(done => {
      let six; const stop = setTimeout(() => done(six), 2500);
      pc.onicecandidate = e => {
        const a = e.candidate?.type === 'srflx' && e.candidate.address; if (!a) return;
        if (!a.includes(':')) { clearTimeout(stop); return done(a); }
        const [h, t = ''] = a.split('::'), x = h.split(':').filter(Boolean), y = t.split(':').filter(Boolean);
        six = [...x, ...Array(Math.max(0, 8 - x.length - y.length)).fill('0'), ...y].slice(0, 4).join(':');
      };
      pc.setLocalDescription().catch(() => done());
    });
    pc.close();
    if (!ip || !crypto.subtle) { place = null; return null; }
    setTimeout(() => { place = null; }, 120000); // the device may move to another network
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`skystones wifi ${ip}`)));
    return [...d.slice(0, 10)].map(b => b.toString(16).padStart(2, '0')).join('');
  })());
}
/** Answers "who's here?" for people on our network while the room is waiting. */
async function announce(slot = 0) {
  const r = room; if (!r.nearby || r.beacon || slot >= SLOTS) return;
  const at = await meetingPlace(); if (!at || room !== r || r.status !== 'waiting' || r.beacon) return;
  r.beacon = new Line(`skystones-wifi-${at}-${slot}`, {
    taken() { if (room === r) { r.beacon = null; announce(slot + 1); } },
    caller(p) { p.onopen = () => p.send({ t: 'here', code: r.code, host: r.names[0], sheet: r.sheet, ownSets: r.ownSets }); },
  });
}
function silence() { room.beacon?.stop(); room.beacon = null; }

let looking = null, found = new Map();
function browse(on) {
  if (!on) { clearInterval(looking); looking = null; found.clear(); return; }
  if (looking) return emit(list());
  looking = setInterval(look, 7000); look();
}
const list = () => ({ t: 'nearby', rooms: [...new Map([...found.values()].map(r => [r.code, r])).values()] });
async function look() {
  if (!me?.up || document.hidden) return;
  const at = await meetingPlace(); if (!looking || !me?.up) return;
  if (!found.size) emit(list());
  if (!at) return;
  for (let i = 0; i < SLOTS; i++) {
    const id = `skystones-wifi-${at}-${i}`;
    if ([...me.pipes.values()].some(p => p.peer === id)) continue;
    const p = new Pipe(me, id, undefined, true);
    p.onmessage = m => {
      if (m.t !== 'here' || !CODE.test(m.code) || !Object.hasOwn(DATA.sheets, m.sheet) || !looking) return;
      found.set(id, { code: m.code, host: cleanName(m.host), sheet: m.sheet, ownSets: !!m.ownSets }); emit(list());
    };
    p.onclose = () => { if (found.delete(id) && looking) emit(list()); };
  }
}

// ------------------------------------------------------------- used by net.js

/** Lets go of the room we host, telling nobody. */
function hangUp() {
  const r = room; if (!r) return;
  room = null; store(SAVED, null); clearTimeout(r.timer); clearTimeout(r.bell); r.beacon?.stop(); net.up = false;
  if (r.pipe) { r.pipe.finish(); r.line.stop({ keep: r.pipe }); } else r.line.stop();
}
export function connect() {
  if (room || me) return;
  if (restore()) return;
  me = new Line(`skystones-visitor-${token()}`, {
    up() { if (guest) attempt(); if (!guest?.inside && !(guest?.hello.t === 'resume')) { net.up = true; emit({ t: 'up' }); } },
    down() { if (!guest) { net.up = false; emit({ t: 'down' }); } },
  });
  const s = seat.get(); if (s && !s.host) dial(s.code, { t: 'resume', token: s.token }, !!s.ranked); else if (s) seat.set(null);
}
export function send(m) {
  if (m.t === 'nearby') return browse(!!m.on);
  if (m.t === 'create') return create(m);
  if (m.t === 'queue') return seek(m);
  if (m.t === 'unqueue') { if (!seeking) return; stopSeeking(); if (guest) { guest.over = true; guest.pipe?.close(); guest = null; } return hangUp(); }
  if (m.t === 'join') { if (!CODE.test(m.code)) return emit({ t: 'refused', why: 'missing', to: 'join' }); if (!me) connect(); return dial(m.code, { t: 'join', name: m.name, set: m.set }); }
  if (room) return act(0, m);
  if (!guest) return;
  guest.pipe?.send(m);
  if (m.t === 'leave') { const g = guest; guest = null; g.over = true; clearTimeout(g.bell); g.pipe?.finish(); net.up = !!me?.up; }
}
export function disconnect() { stopSeeking(); browse(false); if (guest) { guest.over = true; clearTimeout(guest.bell); guest = null; } hangUp(); me?.stop(); me = null; net.up = false; }
export function nudge() { me?.nudge(); room?.line.nudge(); room?.beacon?.nudge(); if (guest && !guest.pipe) attempt(); }
// Hang up cleanly on reload so the other side notices at once and holds the seat.
addEventListener('pagehide', () => { room?.pipe?.pc.close(); guest?.pipe?.pc.close(); });
