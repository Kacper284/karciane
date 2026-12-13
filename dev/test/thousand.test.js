// Testy Tysiąca: node dev/test/thousand.test.js
const T = require('../src/thousand-core.js');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const C = (r, s) => ({ r, s });

ok(T.roundTen(44) === 40 && T.roundTen(45) === 50 && T.roundTen(0) === 0, 'zaokrąglanie do 10');
let g = new T.Game(['A', 'B', 'C'], 1);
g.newDeal();
ok(g.hands.every(h => h.length === 7) && g.musik.length === 3, '7+7+7+3');
ok(g.bid.value === 100 && g.bid.player === (g.dealer + 1) % 3, 'pierwszy gracz musi dać 100');
ok([...g.hands.flat(), ...g.musik].reduce((a, c) => a + T.pts(c), 0) === 120, '120 punktów w talii');

// licytacja: dwa pasy -> koniec
g = new T.Game(['A', 'B', 'C'], 2); g.newDeal();
const first = g.bid.player;
ok(g.pass(g.turn) && g.pass(g.turn), 'dwa pasy');
ok(g.phase === 'musik' && g.declarer === first, 'gra pierwszy za 100');

// limit 120 bez meldunku
g = new T.Game(['A', 'B', 'C'], 3); g.newDeal();
g.hands[g.turn] = [C(9, 0), C(10, 0), C(11, 1), C(9, 1), C(10, 2), C(11, 3), C(9, 3)];
ok(!g.canRaise(g.turn, 130) && g.canRaise(g.turn, 110), 'bez meldunku najwyżej 120');
g.hands[g.turn] = [C(12, 2), C(13, 2), C(11, 1), C(9, 1), C(10, 2), C(11, 3), C(9, 3)];
ok(g.canRaise(g.turn, 200), 'z meldunkiem można wyżej');

// musik i oddawanie kart
g = new T.Game(['A', 'B', 'C'], 4); g.newDeal();
g.pass(g.turn); g.pass(g.turn);
const d = g.declarer;
g.takeMusik();
ok(g.hands[d].length === 10, 'musik do ręki');
const o = [0, 1, 2].filter(p => p !== d);
ok(g.give(g.hands[d][0], o[0]) && !g.give(g.hands[d][0], o[0]) && g.give(g.hands[d][0], o[1]), 'po jednej karcie każdemu');
ok(g.hands.every(h => h.length === 8) && g.phase === 'declare', 'po 8 kart');
g.declare(120);
ok(g.bid.value === 100 || g.maxBid(d) >= 120, 'deklaracja');

// obowiązek dokładania i przebijania
g.phase = 'play'; g.trump = null; g.tricksPlayed = 1;
g.hands = [[C(9, 0), C(14, 0), C(10, 1)], [C(12, 0), C(9, 2), C(14, 3)], [C(10, 2), C(13, 1), C(11, 3)]];
g.turn = 1; g.trick = [{ p: 0, c: C(10, 0) }];
let L = g.legal(1);
ok(L.length === 1 && L[0].r === 12, 'trzeba dołożyć do koloru');
g.hands[1] = [C(13, 0), C(14, 0), C(9, 2)];
L = g.legal(1);
ok(L.length === 1 && L[0].r === 14, 'trzeba przebić, jeśli się da (A > 10)');
g.hands[1] = [C(9, 2), C(14, 3)]; g.trump = 3;
L = g.legal(1);
ok(L.length === 1 && L[0].s === 3, 'brak koloru — trzeba dać atut');

// meldunek
g = new T.Game(['A', 'B', 'C'], 5); g.newDeal();
g.phase = 'play'; g.tricksPlayed = 1; g.turn = 0; g.trick = [];
g.hands[0] = [C(13, 2), C(12, 2), C(9, 0)];
ok(g.meldFor(0, g.hands[0][0]) === 100, 'meldunek kier = 100');
const r = g.play(0, g.hands[0][0]);
ok(r.meld === 100 && g.trump === 2 && g.meld[0] === 100, 'meldunek ustawia atut');
g.tricksPlayed = 0; g.hands[1] = [C(13, 3), C(12, 3)]; g.trick = []; g.turn = 1; g.trump = null;
ok(g.meldFor(1, g.hands[1][0]) === 0, 'w pierwszej lewie nie ma meldunku');

// pełne gry botów
let games = 0, bad = 0;
for (let seed = 1; seed <= 150; seed++) {
  const gm = new T.Game(['A', 'B', 'C'], seed);
  let deals = 0;
  while (gm.winner < 0 && deals < 200) {
    gm.newDeal(); deals++;
    let guard = 0;
    while (gm.phase === 'bid' && guard++ < 50) { const b = gm.botBid(gm.turn); if (b.raise) gm.raise(gm.turn, b.raise); else gm.pass(gm.turn); }
    gm.takeMusik();
    while (gm.phase === 'give') { const x = gm.botGive(); if (!gm.give(x.card, x.to)) { bad++; break; } }
    gm.declare(gm.botDeclare());
    guard = 0;
    while (gm.phase === 'play' && guard++ < 40) { const c = gm.botPlay(gm.turn); if (!gm.play(gm.turn, c)) { bad++; break; } }
    const cardsTaken = gm.taken.reduce((a, t) => a + t.length, 0);
    if (cardsTaken !== 24) bad++;
    if ([0, 1, 2].reduce((a, p) => a + gm.cardPoints(p), 0) !== 120) bad++;
  }
  if (gm.winner >= 0) games++;
}
ok(bad === 0, 'zawsze 24 karty i 120 punktów w lewach (błędy: ' + bad + ')');
ok(games === 150, 'gry kończą się na 1000 (' + games + '/150)');
console.log(fails ? fails + ' FAILED' : 'ALL TESTS PASSED');
process.exit(fails ? 1 : 0);
