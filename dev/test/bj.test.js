// Testy zasad Blackjacka: node dev/test/bj.test.js
const B = require('../src/bj-core.js');
let fails = 0;
const eq = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) { fails++; console.log('FAIL', msg, a, b); } };
const C = (r, s) => ({ r, s: s || 0 });

eq(B.handValue([C(14), C(13)]), { total: 21, soft: true }, 'A+K');
eq(B.handValue([C(14), C(14)]), { total: 12, soft: true }, 'A+A');
eq(B.handValue([C(14), C(6), C(10)]), { total: 17, soft: false }, 'A+6+10 twarde');
eq(B.handValue([C(14), C(14), C(14), C(8)]), { total: 21, soft: true }, '3 asy + 8');
eq(B.handValue([C(10), C(12), C(5)]), { total: 25, soft: false }, 'fura');
eq(B.isBlackjack([C(14), C(11)]), true, 'BJ');
eq(B.isBlackjack([C(14), C(11)], true), false, 'BJ po rozdzieleniu to tylko 21');
eq(B.isBlackjack([C(7), C(7), C(7)]), false, '7-7-7 to nie BJ');
eq(B.dealerShouldHit([C(10), C(6)]), true, '16 dobiera');
eq(B.dealerShouldHit([C(14), C(6)]), false, 'miękkie 17 stoi');
eq(B.dealerPeeks(C(14)), true, 'as — sprawdza');
eq(B.dealerPeeks(C(12)), true, 'dama — sprawdza');
eq(B.dealerPeeks(C(9)), false, '9 — nie sprawdza');

const H = (cards, bet, extra) => Object.assign({ cards, bet: bet || 10 }, extra || {});
eq(B.settle(H([C(14), C(13)], 10), [C(10), C(8)]), { result: 'bj', payout: 25 }, 'BJ 3:2');
eq(B.settle(H([C(14), C(13)], 5), [C(10), C(8)]), { result: 'bj', payout: 12 }, 'BJ 3:2 z zaokrągleniem w dół');
eq(B.settle(H([C(14), C(13)], 10), [C(14), C(10)]), { result: 'push', payout: 10 }, 'BJ vs BJ');
eq(B.settle(H([C(10), C(10)], 10), [C(14), C(10)]), { result: 'lose', payout: 0 }, 'krupier BJ');
eq(B.settle(H([C(10), C(10)], 10), [C(10), C(6), C(9)]), { result: 'win', payout: 20 }, 'krupier fura');
eq(B.settle(H([C(10), C(5), C(9)], 10), [C(10), C(6), C(9)]), { result: 'bust', payout: 0 }, 'gracz fura przegrywa nawet gdy krupier też');
eq(B.settle(H([C(10), C(8)], 10), [C(10), C(8)]), { result: 'push', payout: 10 }, 'remis');
eq(B.settle(H([C(10), C(7)], 10), [C(10), C(8)]), { result: 'lose', payout: 0 }, 'mniej');
eq(B.settle(H([C(14), C(13)], 10, { fromSplit: true }), [C(10), C(10)]), { result: 'win', payout: 20 }, '21 po rozdzieleniu płaci 1:1');
eq(B.canSplit(H([C(8), C(8)], 10), 10, 1), true, 'para 8');
eq(B.canSplit(H([C(10), C(13)], 10), 10, 1), true, '10 i K (ta sama wartość)');
eq(B.canSplit(H([C(8), C(8)], 10), 5, 1), false, 'za mało żetonów');
eq(B.canSplit(H([C(8), C(8)], 10), 50, 4), false, 'max 4 ręce');
eq(B.canDouble(H([C(5), C(6)], 10), 10), true, 'podwojenie');
eq(B.canDouble(H([C(5), C(6), C(2)], 10), 10), false, 'podwojenie tylko na 2 kartach');

const shoe = new B.Shoe(6, 42);
eq(shoe.cards.length, 312, '6 talii');
let n = 0; while (!shoe.needsShuffle()) { shoe.draw(); n++; }
eq(n > 230 && n < 240, true, 'tasowanie po ~75%');

// symulacja: prosta strategia, sprawdzamy brak błędów i rozsądną przewagę kasyna
const s2 = new B.Shoe(6, 7);
let money = 0;
for (let i = 0; i < 20000; i++) {
  if (s2.needsShuffle()) s2.shuffle();
  const p = [s2.draw()], d = [s2.draw()]; p.push(s2.draw()); d.push(s2.draw());
  while (B.handValue(p).total < 17) p.push(s2.draw());
  if (!B.isBust(p) && !B.isBlackjack(p)) while (B.dealerShouldHit(d)) d.push(s2.draw());
  money += B.settle({ cards: p, bet: 10 }, d).payout - 10;
}
const edge = -money / (20000 * 10);
eq(edge > 0 && edge < 0.12, true, 'przewaga kasyna dla prostej strategii w rozsądnym zakresie (' + edge.toFixed(3) + ')');

console.log(fails ? fails + ' FAILED' : 'ALL TESTS PASSED');
process.exit(fails ? 1 : 0);
