// Run with JavaScriptCore: jsc -m tests/playouts.mjs -- <data.json text> <mode>
import { loadData, newGame, play, legal, deal, score, winner, DATA, validSet, randomSet } from '../public/js/engine.js';
import { chooseMove } from '../public/js/ai.js';
loadData(JSON.parse(read('public/data.json')));
const mode = arguments[0] || 'parity';
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

if (mode === 'parity') {
  const games = [];
  for (let g = 0; g < 400; g++) {
    const sheet = DATA.sheetList[g % DATA.sheetList.length].id, hands = deal(rnd), first = g % 2;
    const s = newGame({ sheet, hands, first }), log = [];
    while (!s.over) {
      let m; do { m = { slot: Math.floor(rnd() * DATA.hand), rot: 0, cell: Math.floor(rnd() * s.board.length) }; } while (!legal(s, m));
      log.push({ move: m, taken: play(s, m), after: JSON.parse(JSON.stringify(s)) });
    }
    games.push({ sheet, hands, first, log, winner: winner(s) });
  }
  print(JSON.stringify(games));
} else {
  const match = (la, lb, sheet, n) => {
    const r = [0, 0, 0]; let fw = 0, sw = 0;
    for (let i = 0; i < n; i++) {
      const s = newGame({ sheet, hands: deal(rnd), first: i % 2 });
      while (!s.over) { const m = chooseMove(s, s.turn ? lb : la, 40, rnd); if (!legal(s, m)) throw new Error('ai illegal'); play(s, m); }
      const w = winner(s); r[w < 0 ? 2 : w]++; if (w >= 0) (w === s.first ? fw++ : sw++);
    }
    return `${sheet} L${la} vs L${lb}: ${r[0]}-${r[1]} draws ${r[2]} | first ${fw} second ${sw}`;
  };
  for (const s of DATA.sheetList) { print(match(2, 2, s.id, 60)); print(match(2, 1, s.id, 30)); print(match(1, 0, s.id, 30)); }
  for (let i = 0; i < 200; i++) if (!validSet(randomSet(rnd))) throw new Error('bad set');
}
