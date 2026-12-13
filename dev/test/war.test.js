// Testy Wojny: node dev/test/war.test.js
const W = require('../src/war-core.js');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const C = (r, s) => ({ r, s });
let g = new W.War(1);
ok(g.count(0) === 26 && g.count(1) === 26, '26/26');
g.decks = [[C(10, 0), C(5, 0)], [C(9, 1), C(6, 1)]];
let r = g.round();
ok(r.winner === 0 && g.count(0) === 3 && g.count(1) === 1, 'wyższa karta wygrywa');
g = new W.War(1);
g.decks = [[C(10, 0), C(2, 0), C(14, 0), C(3, 3)], [C(10, 1), C(3, 1), C(13, 1), C(4, 2)]];
r = g.round();
ok(r.wars === 1 && r.winner === 0 && r.pile.length === 6 && g.count(0) === 7 && g.count(1) === 1, 'wojna: 10=10, potem A>K');
g = new W.War(1);
g.decks = [[C(10, 0)], [C(10, 1), C(5, 1), C(6, 1)]];
r = g.round();
ok(g.winner === 1, 'brak kart na wojnę = przegrana');
let ended = 0, rounds = 0;
for (let s = 1; s <= 300; s++) {
  const w = new W.War(s);
  while (w.winner === -1 && w.rounds < 20000) { w.round(); if (w.count(0) + w.count(1) !== 52) { fails++; console.log('FAIL konserwacja'); break; } }
  if (w.winner >= 0) ended++;
  rounds += w.rounds;
}
ok(ended === 300, 'wszystkie gry się kończą (' + ended + ')');
console.log('średnio rund:', Math.round(rounds / 300));
const q = new W.War(5, 100);
while (q.winner === -1) q.round();
ok(q.rounds <= 100, 'szybka gra kończy się po 100 rundach');
console.log(fails ? fails + ' FAILED' : 'ALL TESTS PASSED');
process.exit(fails ? 1 : 0);
