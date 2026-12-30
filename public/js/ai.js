// Computer opponent for Skystones (Giants rules): alpha-beta search over a compact copy of the position.
import { DATA, neighbour, elementAt } from './engine.js';

const OUT = Symbol('time');

function compile(s) {
  const n = s.board.length;
  return {
    n,
    nb: Array.from({ length: n }, (_, i) => [0, 1, 2, 3].map(d => neighbour(s, i, d))),
    wall: [...s.kinds].map(k => k === '#'),
    el: Array.from({ length: n }, (_, i) => elementAt(s, i)),
    side: s.board.map(c => (c && c.o !== undefined ? DATA.blocks[c.b].sides : null)),
    own: s.board.map(c => (c ? (c.o !== undefined ? c.o : -2) : -1)), // -1 empty, -2 block, 0/1 owner
    hands: s.hands.map(h => h.map(x => ({ used: x.used, sides: DATA.blocks[x.b].sides, el: DATA.blocks[x.b].element }))),
    left: s.board.filter((c, i) => !c && s.kinds[i] !== '#').length,
  };
}

function takes(p, cell, v, me) {
  const out = [];
  for (let d = 0; d < 4; d++) {
    const n = p.nb[cell][d];
    if (n >= 0 && p.own[n] === 1 - me && v[d] > p.side[n][(d + 2) & 3]) out.push(n);
  }
  return out;
}

function moves(p, me) {
  const list = [];
  p.hands[me].forEach((h, slot) => {
    if (h.used) return;
    for (let cell = 0; cell < p.n; cell++) {
      if (p.wall[cell] || p.own[cell] !== -1) continue;
      const shatter = !!p.el[cell] && h.el !== p.el[cell];
      const t = shatter ? [] : takes(p, cell, h.sides, me);
      const k = t.length * 12 - (shatter ? 4 : 0) + (p.el[cell] && h.el === p.el[cell] ? 2 : 0);
      list.push({ slot, cell, v: h.sides, t, shatter, k });
    }
  });
  return list.sort((a, b) => b.k - a.k);
}

function make(p, m, me) {
  p.hands[me][m.slot].used = true; p.left--;
  if (m.shatter) { p.own[m.cell] = -2; return; }
  p.side[m.cell] = m.v; p.own[m.cell] = me;
  for (const c of m.t) p.own[c] = me;
}
function undo(p, m, me) {
  p.hands[me][m.slot].used = false; p.left++;
  if (m.shatter) { p.own[m.cell] = -1; return; }
  for (const c of m.t) p.own[c] = 1 - me;
  p.own[m.cell] = -1; p.side[m.cell] = null;
}

function evaluate(p, me) {
  let v = 0;
  for (let i = 0; i < p.n; i++) {
    const o = p.own[i];
    if (o < 0) continue;
    let c = 10;
    // How exposed is this stone to the rival's remaining hand?
    for (let d = 0; d < 4; d++) {
      const n = p.nb[i][d];
      if (n < 0 || p.wall[n] || p.own[n] !== -1) continue;
      if (p.el[n] && (p.el[n] !== null)) continue; // an elemental square won't capture it
      const rival = p.hands[1 - me];
      for (const h of rival) if (!h.used && h.sides[(d + 2) & 3] > p.side[i][d]) { c -= 1.2; break; }
    }
    v += o === me ? c : -c;
  }
  return v;
}

function search(p, me, depth, a, b, stop) {
  if (!depth || !p.left) return evaluate(p, me);
  if (stop()) throw OUT;
  for (const m of moves(p, me)) {
    make(p, m, me);
    let v;
    try { v = -search(p, 1 - me, depth - 1, -b, -a, stop); } finally { undo(p, m, me); }
    if (v > a) a = v;
    if (a >= b) break;
  }
  return a;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** level 0 (apprentice) to 2 (portal master). Returns {slot, rot: 0, cell}. */
export function chooseMove(s, level = 1, ms = 400, rnd = Math.random) {
  const p = compile(s), me = s.turn;
  let root = moves(p, me);
  const pick = m => ({ slot: m.slot, rot: 0, cell: m.cell });
  if (!root.length) return pick({ slot: 0, cell: 0 });
  if (level === 0 && rnd() < 0.35) return pick(root[Math.floor(rnd() * root.length)]);

  const end = now() + ms, maxDepth = [1, 2, 12][level], noise = [8, 3, 0.01][level];
  const stop = () => now() > end;
  let best = root[0];
  for (let depth = 1; depth <= Math.min(maxDepth, Math.max(1, p.left)); depth++) {
    let a = -Infinity, cur = null;
    try {
      for (const m of root) {
        make(p, m, me);
        try { m.s = -search(p, 1 - me, depth - 1, -Infinity, -(a - noise), stop) + rnd() * noise; } finally { undo(p, m, me); }
        if (m.s > a) { a = m.s; cur = m; }
      }
    } catch (e) {
      if (e !== OUT) throw e;
      if (cur && depth > 1 && cur !== root[0]) best = cur;
      break;
    }
    if (cur) { best = cur; root = [cur, ...root.filter(m => m !== cur).sort((x, y) => y.s - x.s)]; }
  }
  return pick(best);
}
