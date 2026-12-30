// Run with JavaScriptCore: jsc -m tests/ranked.mjs. Prints "ok", or throws.
import { STALE_MS, blank, card, change, forfeitIn, openIn, reach, settleIn, sweepIn, touchIn } from '../public/js/ranked.js';
const same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`); };
const at = (rating, games = 50) => ({ rating, games });

same([1, 0.5, 0].map(s => change(at(1200), at(1200), s)), [12, 0, -12], 'even match');
same([1, 0].map(s => change(at(1200, 0), at(1200), s)), [20, -20], 'new players move faster');
same([change(at(1200), at(1600), 1), change(at(1600), at(1200), 1)], [22, 2], 'upsets pay more');
for (const [a, b] of [[1200, 1350], [900, 2000]]) same(change(at(a), at(b), 1) + change(at(b), at(a), 0), 0, 'nothing is created');
same(change(at(100), at(100), 0), 0, 'ratings have a floor');
same(card({ rating: 9e9, games: -4, id: 7 }), { rating: 4000, games: 0, id: '' }, 'strange cards');
same([card(null).rating, card({ rating: 'x' }).rating], [1200, 1200], 'missing cards');

const game = seat => ({ seat, foe: at(1200) }), r = blank('me');
openIn(r, 'AAAAA', game(0), 0);
same(settleIn(r, 'AAAAA', 1).after, 1220, 'win');
openIn(r, 'AAAAA', game(0), 5); settleIn(r, 'AAAAA', 1);
same([r.rating, r.games, r.wins, r.peak, r.open], [1220, 1, 1, 1220, {}], 'a match counts once');
same(settleIn(r, 'ZZZZZ', 1), null, 'unknown match');

openIn(r, 'BBBBB', game(1), 0);
same(forfeitIn(r, 'BBBBB', 0, 1000).score, 1, 'the other seat gave up');
openIn(r, 'CCCCC', game(1), 0);
same(forfeitIn(r, 'CCCCC', 1, 1000).score, 0, 'our seat gave up');
openIn(r, 'DDDDD', game(1), 0); touchIn(r, 'DDDDD', STALE_MS + 1);
same(forfeitIn(r, 'DDDDD', 0, STALE_MS + 2).score, 0, 'asleep too long to claim a win');

openIn(r, 'FFFFF', game(0), 0); sweepIn(r, STALE_MS); same(Object.keys(r.open), ['FFFFF'], 'a recent match is left alone');
const before = r.games; sweepIn(r, STALE_MS + 1);
same([Object.keys(r.open), r.games - before, r.recent[0].score, r.recent[0].unseen], [[], 1, 0, true], 'an abandoned match is a loss');
same([0, 999, 1000, 30500].map(reach), JSON.parse(arguments[0] || '[150,150,170,750]'), 'reach');
print('ok');
