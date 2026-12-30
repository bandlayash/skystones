// Computer opponent: alpha-beta search over a compact copy of the position.
import { DATA, neighbour, rotated } from './engine.js';

const OUT = Symbol('time');

function compile(s) {
  const n = s.board.length;
  const bonus = i => (s.kinds[i] === 'w' ? 1 : 0);
  return {
    n,
    nb: Array.from({ length: n }, (_, i) => [0, 1, 2, 3].map(d => neighbour(s, i, d))),
    wall: [...s.kinds].map(k => k === '#'), safe: [...s.kinds].map(k => k === 'v'), bonus: [...s.kinds].map((_, i) => bonus(i)),
    side: s.board.map((c, i) => c && rotated(DATA.blocks[c.b].sides, c.r).map(v => v + bonus(i))),
    own: s.board.map(c => (c ? c.o : -1)),
    turns: [...s.turns],
    hands: s.hands.map(h => h.map(x => {
      const rots = [];
      for (let r = 0; r < 4; r++) {
        const v = rotated(DATA.blocks[x.b].sides, r);
        if (!rots.some(q => q.v.join() === v.join())) rots.push({ r, v });
      }
      return { used: x.used, rots };
    })),
    left: s.board.filter((c, i) => !c && s.kinds[i] !== '#').length,
  };
}

function takes(p, cell, v, me) {
  const out = [], plus = p.bonus[cell];
  for (let d = 0; d < 4; d++) {
    const n = p.nb[cell][d];
    if (n >= 0 && p.own[n] === 1 - me && !p.safe[n] && v[d] + plus > p.side[n][(d + 2) & 3]) out.push(n);
  }
  return out;
}

function moves(p, me) {
  const list = [];
  p.hands[me].forEach((h, slot) => {
    if (h.used) return;
    for (const { r, v } of h.rots) {
      if (r > p.turns[me]) continue;
      for (let cell = 0; cell < p.n; cell++) {
        if (p.wall[cell] || p.own[cell] !== -1) continue;
        const t = takes(p, cell, v, me);
        list.push({ slot, rot: r, cell, v, t, k: t.length * 10 - r * 2 + (p.safe[cell] ? 4 : 0) + p.bonus[cell] * 3 });
      }
    }
  });
  return list.sort((a, b) => b.k - a.k);
}

function make(p, m, me) {
  p.side[m.cell] = p.bonus[m.cell] ? m.v.map(x => x + 1) : m.v;
  p.own[m.cell] = me;
  p.hands[me][m.slot].used = true; p.turns[me] -= m.rot; p.left--;
  for (const c of m.t) p.own[c] = me;
}
function undo(p, m, me) {
  for (const c of m.t) p.own[c] = 1 - me;
  p.own[m.cell] = -1; p.side[m.cell] = null;
  p.hands[me][m.slot].used = false; p.turns[me] += m.rot; p.left++;
}

function evaluate(p, me) {
  let v = 0;
  for (let i = 0; i < p.n; i++) {
    const o = p.own[i];
    if (o < 0) continue;
    let c = 10;
    if (p.left && !p.safe[i]) for (let d = 0; d < 4; d++) {
      const n = p.nb[i][d];
      if (n >= 0 && p.own[n] === -1 && !p.wall[n]) c -= Math.max(0, 4 - p.side[i][d]) * 0.8;
    }
    v += o === me ? c : -c;
  }
  return v + (p.turns[me] - p.turns[1 - me]) * 0.9;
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

/** level 0 (apprentice) to 2 (master). Returns {slot, rot, cell}. */
export function chooseMove(s, level = 1, ms = 350, rnd = Math.random) {
  const p = compile(s), me = s.turn;
  let root = moves(p, me);
  const pick = m => ({ slot: m.slot, rot: m.rot, cell: m.cell });
  if (level === 0 && rnd() < 0.3) return pick(root[Math.floor(rnd() * root.length)]);

  const end = now() + ms, maxDepth = [1, 2, 12][level], noise = [9, 4, 0.01][level];
  const stop = () => now() > end;
  let best = root[0];
  for (let depth = 1; depth <= Math.min(maxDepth, p.left); depth++) {
    let a = -Infinity, cur = null;
    try {
      for (const m of root) {
        make(p, m, me);
        // With noise in play a pruned bound would be compared as if exact, so widen the window by it.
        try { m.s = -search(p, 1 - me, depth - 1, -Infinity, -(a - noise), stop) + rnd() * noise; } finally { undo(p, m, me); }
        if (m.s > a) { a = m.s; cur = m; }
      }
    } catch (e) {
      if (e !== OUT) throw e;
      if (cur && depth > 1 && cur !== root[0]) best = cur; // root[0] was last depth's best and is searched first
      break;
    }
    best = cur;
    root = [cur, ...root.filter(m => m !== cur).sort((x, y) => y.s - x.s)];
  }
  return pick(best);
}
