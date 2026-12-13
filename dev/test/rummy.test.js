// Testy Remika: node dev/test/rummy.test.js
const R = require('../src/rummy-core.js');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const C = (r, s) => ({ r, s });
const J = () => ({ joker: true, r: 0, s: 0 });

// grupy
let m = R.analyze([C(7, 0), C(7, 1), C(7, 2)]);
ok(m && m.type === 'set' && m.value === 21, 'grupa 7-7-7 = 21 pkt');
ok(!R.analyze([C(7, 0), C(7, 0), C(7, 2)]), 'grupa — kolory muszą być różne');
ok(!R.analyze([C(7, 0), C(7, 1), C(7, 2), C(7, 3), J()]), 'grupa najwyżej 4 karty');
m = R.analyze([C(13, 0), C(13, 1), J()]);
ok(m && m.value === 30, 'grupa z jokerem K-K-J = 30');
// sekwensy
m = R.analyze([C(5, 2), C(3, 2), C(4, 2)]);
ok(m && m.type === 'run' && m.ranks.join() === '3,4,5' && m.value === 12, 'sekwens 3-4-5');
ok(!R.analyze([C(5, 2), C(3, 2), C(4, 1)]), 'sekwens w jednym kolorze');
m = R.analyze([C(14, 1), C(2, 1), C(3, 1)]);
ok(m && m.ranks.join() === '1,2,3' && m.value === 6, 'as nisko A-2-3');
m = R.analyze([C(12, 1), C(13, 1), C(14, 1)]);
ok(m && m.ranks.join() === '12,13,14' && m.value === 31, 'as wysoko Q-K-A');
ok(!R.analyze([C(13, 1), C(14, 1), C(2, 1)]), 'bez zawijania K-A-2');
m = R.analyze([C(9, 3), J(), C(11, 3)]);
ok(m && m.ranks.join() === '9,10,11' && R.isJ(m.cards[1]), 'joker w środku sekwensu');
m = R.analyze([C(13, 3), C(14, 3), J()]);
ok(m && m.ranks.join() === '12,13,14', 'joker na początku, gdy brak miejsca na końcu');
ok(!R.analyze([C(9, 3), J(), J()]), 'nie więcej jokerów niż zwykłych kart');
ok(!R.analyze([C(9, 3), C(10, 3)]), 'minimum 3 karty');

// otwarcie 51
const g = new R.Game(['A', 'B', 'C'], 1);
g.newRound();
ok(g.total() === 108, '108 kart');
ok(g.hands.every(h => h.length === 13), 'po 13 kart');
g.turn = 0; g.phase = 'play';
g.hands[0] = [C(5, 0), C(5, 1), C(5, 2), C(9, 3), C(10, 3), C(11, 3), C(2, 0)];
let chk = g.canLay(0, [g.hands[0].slice(0, 3)]);
ok(!chk.ok && /51/.test(chk.why), 'za mało na otwarcie');
chk = g.canLay(0, [g.hands[0].slice(0, 3), g.hands[0].slice(3, 6)]);
ok(!chk.ok, '15 + 29 = 44 < 51');
g.hands[0] = [C(14, 0), C(14, 1), C(14, 2), C(12, 3), C(13, 3), C(14, 3), C(2, 0)];
chk = g.lay(0, [g.hands[0].slice(0, 3), g.hands[0].slice(3, 6)]);
ok(chk.ok && g.opened[0] && g.melds.length === 2 && g.hands[0].length === 1, 'otwarcie 33 + 31 = 64');
// dokładanie wymaga zostawienia karty
ok(!g.canAdd(0, [g.hands[0][0]], 0), 'nie można dołożyć ostatniej karty');
g.hands[0].push(C(14, 3));
ok(g.canAdd(0, [g.hands[0][1]], 0), 'czwarty as do grupy');
g.add(0, [g.hands[0][1]], 0);
ok(g.melds[0].cards.length === 4, 'dołożony');
// odrzucenie kończy rundę
ok(g.discardCard(0, g.hands[0][0]) && g.phase === 'done' && g.result.winner === 0, 'koniec rundy po odrzuceniu ostatniej karty');

// wymiana jokera
const g2 = new R.Game(['A', 'B', 'C'], 2); g2.newRound();
g2.turn = 0; g2.phase = 'play'; g2.opened[0] = true;
const jk = J();
g2.melds = [Object.assign({ owner: 1 }, R.analyze([C(9, 3), jk, C(11, 3)]))];
g2.hands[0] = [C(10, 3), C(2, 1), C(3, 1)];
ok(g2.canSwap(0, g2.hands[0][0], 0) === 1 && g2.swap(0, g2.hands[0][0], 0), 'wymiana jokera');
ok(g2.hands[0].includes(jk) && !g2.melds[0].cards.some(R.isJ), 'joker w ręce');

// karta ze stosu nie może wrócić od razu
const g3 = new R.Game(['A', 'B', 'C'], 3); g3.newRound();
const top = g3.discard[0];
g3.drawDiscard(g3.turn);
ok(!g3.canDiscard(g3.turn, top), 'nie odrzucasz karty wziętej ze stosu');

// symulacje botów
let rounds = 0, bad = 0, ends = 0;
for (let seed = 1; seed <= 200; seed++) {
  const gm = new R.Game(['A', 'B', 'C'], seed);
  gm.newRound();
  let steps = 0;
  while (gm.phase !== 'done' && steps < 2000) {
    gm.botStep(gm.turn); steps++;
    if (gm.total() !== 108) { bad++; break; }
    for (const ml of gm.melds) if (!R.analyze(ml.cards)) { bad++; break; }
  }
  if (gm.phase === 'done') ends++;
  rounds += steps;
}
ok(bad === 0, 'zawsze 108 kart i poprawne układy (' + bad + ')');
ok(ends >= 190, 'rundy botów się kończą (' + ends + '/200)');
console.log('średnio ruchów na rundę:', Math.round(rounds / 200));
console.log(fails ? fails + ' FAILED' : 'ALL TESTS PASSED');
process.exit(fails ? 1 : 0);
