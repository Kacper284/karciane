// Testy zasad Makao: node dev/test/makao.test.js
const M = require('../src/makao-core.js');
let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('FAIL', msg); } };
const C = (r, s) => ({ r, s });
const P4 = [{ name: 'A' }, { name: 'B', isBot: true }, { name: 'C', isBot: true }, { name: 'D', isBot: true }];

// ustawia grę w znanym stanie
function setup(top, hands) {
  const g = new M.Game(P4, 1);
  g.discard = [top];
  g.players.forEach((p, i) => { p.hand = hands[i] || [C(5, 0), C(6, 0), C(7, 0)]; });
  g.cur = 0;
  return g;
}

let g = new M.Game(P4, 5);
ok(g.total() === 52, '52 karty');
ok(g.players.every(p => p.hand.length === 5), 'po 5 kart');
ok(M.isPlain(g.top()), 'karta startowa zwykła');

// zwykłe dopasowanie
g = setup(C(7, 2), [[C(7, 0), C(9, 2), C(10, 1), C(12, 0)]]);
ok(g.validFirst(C(7, 0)), 'ta sama figura');
ok(g.validFirst(C(9, 2)), 'ten sam kolor');
ok(!g.validFirst(C(10, 1)), 'niepasująca');
ok(g.validFirst(C(12, 0)), 'dama na wszystko');

// kilka kart naraz
g = setup(C(7, 2), [[C(9, 2), C(9, 0), C(9, 1), C(5, 3)]]);
ok(g.canPlay([g.players[0].hand[0], g.players[0].hand[1]]), 'dwie dziewiątki');
ok(!g.canPlay([g.players[0].hand[1], g.players[0].hand[0]]), 'pierwsza karta musi pasować');
g.declareMakao(0);
g.play([g.players[0].hand[0], g.players[0].hand[1], g.players[0].hand[2]]);
ok(g.top().r === 9 && g.top().s === 1 && g.players[0].hand.length === 1, 'zagrano trzy, makao bez kary');
ok(g.cur === 1, 'kolej następnego');

// zapomniane makao
g = setup(C(7, 2), [[C(9, 2), C(5, 3)]]);
g.play([g.players[0].hand[0]]);
ok(g.players[0].hand.length === 6, 'kara 5 kart za brak makao');

// atak 2 + przebicie 3 w tym samym kolorze
g = setup(C(7, 2), [[C(2, 2), C(5, 0), C(6, 0)], [C(3, 2), C(5, 1), C(8, 1)], [C(8, 0), C(9, 0), C(10, 0)]]);
g.play([g.players[0].hand[0]]);
ok(g.pending.amount === 2 && g.cur === 1, 'atak 2');
ok(!g.validFirst(C(5, 1)), 'pod atakiem zwykła karta nie wchodzi');
g.play([g.players[1].hand[0]]);
ok(g.pending.amount === 5 && g.cur === 2, 'przebicie trójką: 5 kart');
const before = g.players[2].hand.length;
g.takePenalty();
ok(g.players[2].hand.length === before + 5 && !g.pending && g.cur === 3, 'gracz bierze 5 i kolej idzie dalej');

// K♠ atakuje poprzedniego
g = setup(C(7, 3), [[C(5, 0), C(6, 0), C(8, 1)], [C(13, 3), C(5, 1), C(6, 1)]]);
g.cur = 1;
g.play([g.players[1].hand[0]]);
ok(g.pending.amount === 5 && g.pending.back && g.cur === 0, 'K♠ – poprzedni gracz');
g.takePenalty();
ok(g.players[0].hand.length === 8 && g.cur === 1, 'po karze kolej wraca do następnego');

// K♥ przebija dwójkę kier
g = setup(C(2, 2), [[C(13, 2), C(5, 0), C(6, 0)]]);
g.pending = { type: 'draw', amount: 2, back: false };
ok(g.validFirst(C(13, 2)), 'K♥ na 2♥');
ok(!g.validFirst(C(13, 1)), 'K♦ nie jest bojowy');
g.play([g.players[0].hand[0]]);
ok(g.pending.amount === 7, '2 + 5');

// czwórka: czekanie
g = setup(C(4, 0), [[C(5, 0), C(6, 0), C(8, 1)], [C(5, 1), C(6, 1), C(7, 1)]]);
g.pending = { type: 'skip', amount: 2 };
g.takePenalty();
ok(g.players[0].wait === 1 && g.cur === 1, 'czeka 2 kolejki (ta i jeszcze jedna)');
g.cur = 3; g._endTurn();
ok(g.cur === 1 && g.players[0].wait === 0, 'pominięty raz w następnej kolejce');

// walet: żądanie
g = setup(C(7, 2), [[C(11, 2), C(8, 0), C(6, 1)], [C(8, 1), C(5, 1)], [C(5, 0), C(9, 0)], [C(11, 0), C(6, 3)]]);
g.play([g.players[0].hand[0]], { demand: 8 });
ok(g.demand && g.demand.rank === 8, 'żądanie ósemek');
ok(g.validFirst(C(8, 3)) && g.validFirst(C(11, 1)) && !g.validFirst(C(7, 2)), 'pod żądaniem tylko 8 albo walet');
g.play([g.players[1].hand[0]]);
g.drawCard(); if (g.drawn) g.pass();
g.drawCard(); if (g.drawn) g.pass();
ok(g.cur === 0 && g.demand, 'żądanie trwa aż wróci do żądającego');
g.play([g.players[0].hand[0]]);
ok(!g.demand, 'żądanie kończy się po turze żądającego');

// as: zmiana koloru
g = setup(C(7, 2), [[C(14, 2), C(8, 0), C(6, 1)]]);
g.play([g.players[0].hand[0]], { suit: 0 });
ok(g.suitReq === 0 && g.validFirst(C(9, 0)) && !g.validFirst(C(7, 2)) && g.validFirst(C(14, 1)), 'as zmienia kolor na trefl');

// dobrana karta – można zagrać tylko ją
g = setup(C(7, 2), [[C(5, 0), C(6, 0)]]);
g.draw.push(C(9, 2));
const d = g.drawCard();
ok(d && g.drawn === d && g.cur === 0, 'dobrana pasuje – można zagrać');
ok(!g.canPlay([g.players[0].hand[0]]), 'tylko dobrana karta');
g.pass();
ok(g.cur === 1, 'pas po dobraniu');

// symulacje: same boty
let ended = 0, totalTurns = 0, bad = 0;
for (let seed = 1; seed <= 400; seed++) {
  const gm = new M.Game(P4, seed, seed % 4);
  let steps = 0;
  while (gm.winner < 0 && steps < 3000) {
    gm.botStep(); steps++;
    if (gm.total() !== 52) { bad++; break; }
  }
  if (gm.winner >= 0) ended++;
  totalTurns += steps;
}
ok(bad === 0, 'zawsze 52 karty w grze');
ok(ended >= 395, 'gry się kończą (' + ended + '/400)');
console.log('średnio ruchów na grę:', Math.round(totalTurns / 400));

console.log(fails ? fails + ' FAILED' : 'ALL TESTS PASSED');
process.exit(fails ? 1 : 0);
