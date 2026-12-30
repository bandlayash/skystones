// Rules of Skystones (Unofficial). rules.py is the same logic for the server; tests/parity checks they agree.
export const DATA = { blocks: {}, blockList: [], sheets: {}, sheetList: [], hand: 6, budget: 52 };

export function loadData(json) {
  DATA.blockList = json.blocks;
  DATA.sheetList = json.sheets;
  DATA.blocks = Object.fromEntries(json.blocks.map(b => [b.id, b]));
  DATA.sheets = Object.fromEntries(json.sheets.map(s => [s.id, s]));
  DATA.hand = json.hand; DATA.budget = json.budget;
}

export const cost = id => DATA.blocks[id].sides.reduce((a, b) => a + b, 0);
export const setCost = ids => ids.reduce((a, id) => a + cost(id), 0);

/** Edge order is north, east, south, west. A quarter-turn is clockwise. */
export const rotated = (sides, rot) => [0, 1, 2, 3].map(d => sides[(d - rot + 4) % 4]);

export function neighbour(s, cell, dir) {
  const x = cell % s.w, y = Math.floor(cell / s.w);
  const nx = x + [0, 1, 0, -1][dir], ny = y + [-1, 0, 1, 0][dir];
  return nx < 0 || ny < 0 || nx >= s.w || ny >= s.h ? -1 : ny * s.w + nx;
}

export function newGame({ sheet, hands, first = 0 }) {
  const { rows, turns } = DATA.sheets[sheet];
  return {
    sheet, w: rows[0].length, h: rows.length, kinds: rows.join(''),
    board: Array(rows.length * rows[0].length).fill(null),
    hands: hands.map(h => h.map(b => ({ b, used: false }))),
    turns: first ? [turns[1], turns[0]] : [...turns], turn: first, first, seq: 0, over: false,
  };
}

/** Strength of each edge of a block once it sits on a given square. */
export function edges(s, cell, b, rot) {
  const plus = s.kinds[cell] === 'w' ? 1 : 0;
  return rotated(DATA.blocks[b].sides, rot).map(n => n + plus);
}

/** Which blocks `owner` would take by placing b here: [{cell, dir}]. */
export function captures(s, cell, b, rot, owner) {
  const mine = edges(s, cell, b, rot), out = [];
  for (let dir = 0; dir < 4; dir++) {
    const n = neighbour(s, cell, dir);
    const t = n >= 0 && s.board[n];
    if (!t || t.o === owner || s.kinds[n] === 'v') continue;
    if (mine[dir] > edges(s, n, t.b, t.r)[(dir + 2) % 4]) out.push({ cell: n, dir });
  }
  return out;
}

export function legal(s, { slot, rot, cell }) {
  const h = s.hands[s.turn][slot];
  return !s.over && !!h && !h.used && Number.isInteger(rot) && rot >= 0 && rot <= 3 &&
    rot <= s.turns[s.turn] && Number.isInteger(cell) && cell >= 0 && cell < s.board.length &&
    !s.board[cell] && s.kinds[cell] !== '#';
}

/** Applies a move in place and returns the captures it made. */
export function play(s, move) {
  if (!legal(s, move)) throw new Error('illegal move');
  const me = s.turn, h = s.hands[me][move.slot];
  const taken = captures(s, move.cell, h.b, move.rot, me);
  s.board[move.cell] = { b: h.b, r: move.rot, o: me };
  h.used = true;
  s.turns[me] -= move.rot;
  for (const t of taken) s.board[t.cell].o = me;
  s.seq++;
  s.turn = 1 - me;
  s.over = s.board.every((c, i) => c || s.kinds[i] === '#');
  return taken;
}

export function score(s) {
  const n = [0, 0];
  for (const c of s.board) if (c) n[c.o]++;
  return n;
}
/** 0 or 1 for a winner, -1 for a draw. Unspent quarter-turns settle a level count. */
export function winner(s) {
  const [a, b] = score(s), [x, y] = s.turns;
  return a !== b ? (a > b ? 0 : 1) : x !== y ? (x > y ? 0 : 1) : -1;
}

const shuffle = (a, rnd) => {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
/** Two different hands with the same total number of cuts. */
export function deal(rnd = Math.random) {
  const ids = DATA.blockList.map(b => b.id), k = DATA.hand;
  for (;;) {
    shuffle(ids, rnd);
    const a = ids.slice(0, k), b = ids.slice(k, 2 * k);
    if (setCost(a) === setCost(b)) return [a, b];
  }
}
export function validSet(ids) {
  return Array.isArray(ids) && ids.length === DATA.hand && new Set(ids).size === ids.length &&
    ids.every(id => Object.hasOwn(DATA.blocks, id)) && setCost(ids) <= DATA.budget;
}
export function randomSet(rnd = Math.random) {
  const ids = DATA.blockList.map(b => b.id);
  for (;;) {
    const a = shuffle(ids, rnd).slice(0, DATA.hand), c = setCost(a);
    if (c <= DATA.budget && c >= DATA.budget - 2) return a;
  }
}
