// Rules of Skystones (Unofficial), following Skylanders: Giants: a 3x3 board, a hand of five stones,
// the rival places first (unless the board says otherwise), stones are never turned, and an elemental
// square breaks any stone whose element doesn't match. rules.py is the same logic for the server.
export const DATA = { blocks: {}, blockList: [], sheets: {}, sheetList: [], hand: 5, budget: 0 };
export const ELEMENTS = ['a', 'e', 'f', 'l', 'm', 't', 'u', 'w']; // air earth fire life magic tech undead water
export const ELEMENT_KEYS = { a: 'air', e: 'earth', f: 'fire', l: 'life', m: 'magic', t: 'tech', u: 'undead', w: 'water' };
export const BLOCK = '#';

export function loadData(json) {
  DATA.blockList = json.blocks;
  DATA.sheetList = json.sheets;
  DATA.blocks = Object.fromEntries(json.blocks.map(b => [b.id, b]));
  DATA.sheets = Object.fromEntries(json.sheets.map(s => [s.id, s]));
  DATA.hand = json.hand; DATA.budget = json.budget || 0;
}

export const cost = id => DATA.blocks[id].sides.reduce((a, b) => a + b, 0);
export const setCost = ids => ids.reduce((a, id) => a + cost(id), 0);
export const elementAt = (s, cell) => ELEMENT_KEYS[s.kinds[cell]] || null;

/** Edge order is north, east, south, west; kept for callers that pass a rotation (always 0 in Giants). */
export const rotated = (sides, rot = 0) => [0, 1, 2, 3].map(d => sides[(d - rot + 4) % 4]);

export function neighbour(s, cell, dir) {
  const x = cell % s.w, y = Math.floor(cell / s.w);
  const nx = x + [0, 1, 0, -1][dir], ny = y + [-1, 0, 1, 0][dir];
  return nx < 0 || ny < 0 || nx >= s.w || ny >= s.h ? -1 : ny * s.w + nx;
}

export function newGame({ sheet, hands, first }) {
  const { rows, first: seat } = DATA.sheets[sheet];
  const start = Number.isInteger(first) ? first : (Number.isInteger(seat) ? seat : 1);
  return {
    sheet, w: rows[0].length, h: rows.length, kinds: rows.join(''),
    board: Array(rows.length * rows[0].length).fill(null),
    hands: hands.map(h => h.map(b => ({ b, used: false }))),
    turn: start, first: start, seq: 0, over: false,
  };
}

/** True if this stone shatters on that square's element. */
export function breaks(s, cell, b) {
  const el = elementAt(s, cell);
  return !!el && DATA.blocks[b].element !== el;
}

/** Strength of each edge of a stone sitting on a square (element wells no longer add blades). */
export const edges = (s, cell, b) => DATA.blocks[b].sides;

/** Rival stones this placement would capture: [{cell, dir}]. */
export function captures(s, cell, b, rot, owner) {
  const mine = DATA.blocks[b].sides, out = [];
  if (breaks(s, cell, b)) return out;
  for (let dir = 0; dir < 4; dir++) {
    const n = neighbour(s, cell, dir), t = n >= 0 && s.board[n];
    if (!t || t.o === undefined || t.o === owner) continue;
    if (mine[dir] > DATA.blocks[t.b].sides[(dir + 2) % 4]) out.push({ cell: n, dir });
  }
  return out;
}

export function legal(s, { slot, rot = 0, cell }) {
  const h = s.hands[s.turn] && s.hands[s.turn][slot];
  return !s.over && !!h && !h.used && rot === 0 && Number.isInteger(cell) &&
    cell >= 0 && cell < s.board.length && !s.board[cell] && s.kinds[cell] !== BLOCK;
}

/** Applies a move in place and returns the captures it made ([] if the stone shattered). */
export function play(s, move) {
  if (!legal(s, move)) throw new Error('illegal move');
  const me = s.turn, h = s.hands[me][move.slot];
  h.used = true;
  let taken = [];
  if (breaks(s, move.cell, h.b)) {
    s.board[move.cell] = { block: true };
  } else {
    taken = captures(s, move.cell, h.b, 0, me);
    s.board[move.cell] = { b: h.b, o: me };
    for (const t of taken) s.board[t.cell].o = me;
  }
  s.seq++;
  s.turn = 1 - me;
  s.over = s.board.every((c, i) => c || s.kinds[i] === BLOCK);
  return taken;
}

/** Stones owned by each seat; shattered squares (blocks) count for nobody. */
export function score(s) {
  const n = [0, 0];
  for (const c of s.board) if (c && c.o !== undefined) n[c.o]++;
  return n;
}
/** 0 or 1 for the seat with more stones on the board, -1 for a draw. */
export function winner(s) {
  const [a, b] = score(s);
  return a === b ? -1 : a > b ? 0 : 1;
}

const shuffle = (a, rnd) => {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
/** Two hands of five different stones. */
export function deal(rnd = Math.random) {
  const ids = shuffle(DATA.blockList.map(b => b.id), rnd), k = DATA.hand;
  return [ids.slice(0, k), ids.slice(k, 2 * k)];
}
export function validSet(ids) {
  return Array.isArray(ids) && ids.length === DATA.hand && new Set(ids).size === ids.length &&
    ids.every(id => Object.hasOwn(DATA.blocks, id));
}
export function randomSet(rnd = Math.random) {
  return shuffle(DATA.blockList.map(b => b.id), rnd).slice(0, DATA.hand);
}
