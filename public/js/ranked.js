// Ranked play: ratings, and the record of ranked matches. There are no accounts, so the record lives in this browser.
// A match is written down as open when it starts. One that is walked out on is still there next time, and counts as a loss.
export const START = 1200, TURN_MS = 45000, AWAY_MS = 60000;
const FLOOR = 100, CEILING = 4000, NEW_GAMES = 10, KEY = 'skystones.ranked';
/** An open match nobody has looked at for this long was abandoned. Hidden tabs may only wake once a minute. */
export const STALE_MS = 100000;

const whole = (v, low, high, other) => (Number.isInteger(v) ? Math.min(high, Math.max(low, v)) : other);
/** What a player says about themselves before a match, limited to sensible values. */
export const card = c => ({ rating: whole(c?.rating, FLOOR, CEILING, START), games: whole(c?.games, 0, 1e6, 0), id: typeof c?.id === 'string' ? c.id.slice(0, 32) : '' });

/** Elo: how far a rating moves for a score of 1 (win), 0.5 (stalemate) or 0. New players move faster. */
export function change(mine, foe, score) {
  const expected = 1 / (1 + 10 ** ((foe.rating - mine.rating) / 400)), k = mine.games < NEW_GAMES ? 40 : 24;
  return Math.max(FLOOR, mine.rating + Math.round(k * (score - expected))) - mine.rating;
}
/** How many rating points apart two players may be once the longer wait has lasted this long. server.py has the same sum. */
export const reach = ms => 150 + 20 * Math.floor(Math.max(0, ms) / 1000);

// ------------------------------------------------------------ the record (plain objects, so tests can use them)
export const blank = id => ({ id, rating: START, games: 0, wins: 0, peak: START, recent: [], open: {} });
export function openIn(r, code, game, now) {
  if (!Object.hasOwn(r.open, code) && !r.recent.some(x => x.code === code)) r.open[code] = { ...game, seen: now };
}
/** Settles an open match once. Asking again returns the same result. */
export function settleIn(r, code, score, unseen = false) {
  if (!Object.hasOwn(r.open, code)) return r.recent.find(x => x.code === code) || null;
  const before = r.rating;
  r.rating += change(r, r.open[code].foe, score); r.games++; r.wins += score === 1 ? 1 : 0; r.peak = Math.max(r.peak, r.rating);
  delete r.open[code];
  const entry = { code, score, before, after: r.rating, unseen };
  r.recent = [entry, ...r.recent].slice(0, 20);
  return entry;
}
export function touchIn(r, code, now) {
  const g = Object.hasOwn(r.open, code) && r.open[code]; if (!g) return;
  if (now - g.seen > STALE_MS) g.lapsed = true; // this device was gone too long, whatever it hears later
  g.seen = now;
}
/** One side gave the match up: `lost` is their seat. */
export function forfeitIn(r, code, lost, now, unseen = false) {
  touchIn(r, code, now);
  const g = r.open[code];
  return settleIn(r, code, g && (g.lapsed || g.seat === lost) ? 0 : 1, unseen);
}
export function sweepIn(r, now) {
  for (const code of Object.keys(r.open)) if (now - r.open[code].seen > STALE_MS) settleIn(r, code, 0, true);
}

// ------------------------------------------------------------ kept in this browser
let memory = null; // used when storage is off
function read() {
  let r = memory;
  try { r = JSON.parse(localStorage.getItem(KEY)) || memory; } catch { /* storage may be off */ }
  if (r && typeof r.id === 'string' && Number.isInteger(r.rating) && Array.isArray(r.recent) && r.open) return r;
  return blank([...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join(''));
}
/** Always works from the stored copy, since another tab may have changed it. */
function update(fn) {
  const r = read(), out = fn(r);
  memory = r; try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* kept in memory */ }
  return out;
}
export const record = () => update(r => { sweepIn(r, Date.now()); return r; });
export const myCard = () => card(record());
export const open = (code, game) => update(r => openIn(r, code, game, Date.now()));
export const touch = code => update(r => touchIn(r, code, Date.now()));
export const settle = (code, score, unseen) => update(r => settleIn(r, code, score, unseen));
export const forfeit = (code, lost, unseen) => update(r => forfeitIn(r, code, lost, Date.now(), unseen));
export const cancel = code => update(r => { delete r.open[code]; });
export const seen = () => update(r => { for (const x of r.recent) x.unseen = false; });
