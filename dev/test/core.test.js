const P = require('../src/core.js');
const { Table, ACT, STREET, evalBest, handName } = P;
let fails = 0;
const expect = (cond, msg) => { if (!cond) { fails++; console.log('FAIL', msg); } };
const C = s => ({ r: '23456789TJQKA'.indexOf(s[0]) + 2, s: 'cdhs'.indexOf(s[1]) });
const H = (...cs) => evalBest(cs.map(C));

// Układy
expect(handName(H('As','Ks','Qs','Js','Ts','2c','3d')) === 'Poker królewski', 'royal');
expect(handName(H('Ah','2s','3d','4c','5h','9c','Kd')) === 'Strit', 'wheel straight');
expect(H('Ah','2s','3d','4c','5h') < H('6h','2s','3d','4c','5h'), 'wheel < 6-high');
expect(handName(H('Kh','Kd','Ks','2c','2d','9h','9s')) === 'Full', 'full');
expect(H('Kh','Kd','Ks','2c','2d','9h','9s') > H('Kh','Kd','Ks','2c','2d','8h','8s'), 'full K on 9 > K on 8');
expect(handName(H('7h','7d','7s','7c','2d','9h','As')) === 'Kareta', 'quads');
expect(handName(H('2h','9h','Jh','4h','Kh','Ac','Ad')) === 'Kolor', 'flush');
expect(handName(H('Qh','Qd','5s','5c','2d','2h','As')) === 'Dwie pary', 'two pair');
expect(H('Qh','Qd','5s','5c','2d','2h','As') > H('Qh','Qd','5s','5c','2d','2h','Ks'), 'kicker A beats K');
expect(handName(H('Qh','Jd','5s','8c','2d','3h','As')) === 'Wysoka karta', 'high');
expect(H('Ah','Kd','9s','7c','3d') === H('As','Kc','9h','7d','3c'), 'tie');
expect(H('As','Ac','Qs','8h','2c') < H('Ah','Ad','Ks','8c','2d'), 'pair kicker');

// Pule boczne
{
  const T = new Table(5, 10, 42);
  T.addPlayer('A', 100); T.addPlayer('B', 300); T.addPlayer('C', 1000); T.addPlayer('D', 1000);
  expect(T.startHand(), 'start');
  expect(T.dealer === 0 && T.current === 3, 'dealer/current');
  expect(T.act(ACT.CALL), 'D call');
  expect(T.act(ACT.RAISE, 100), 'A allin');
  expect(T.act(ACT.RAISE, 1000), 'B allin');
  expect(T.act(ACT.CALL), 'C call');
  expect(T.act(ACT.CALL), 'D call');
  expect(T.street === STREET.FLOP, 'flop');
  expect(T.act(ACT.CHECK), 'C check');
  expect(T.act(ACT.RAISE, 200), 'D bet');
  expect(T.act(ACT.FOLD), 'C fold');
  const R = T.result;
  expect(R.showdown && R.pots.length === 3, 'three pots');
  expect(R.pots[0].amount === 400 && R.pots[1].amount === 600 && R.pots[2].amount === 200, 'pot sizes');
  expect(R.pots[2].winners[0] === 3, 'uncalled back to D');
  expect(T.players.reduce((a, p) => a + p.chips, 0) === 2400, 'conservation');
}

// Ręczne ciemne
{
  const T = new Table(10, 20, 5);
  T.manualBlinds = true;
  T.addPlayer('A', 1000); T.addPlayer('B', 1000); T.addPlayer('C', 1000);
  T.startHand();
  expect(T.blindStage === 1 && T.current === 1, 'SB first');
  let L = T.legal();
  expect(L.postBlind && !L.fold && !L.call && L.blindAmount === 10, 'only post SB');
  expect(!T.act(ACT.FOLD), 'cannot fold blind');
  expect(T.act(ACT.POST_BLIND), 'post SB');
  expect(T.blindStage === 2 && T.current === 2 && T.legal().blindAmount === 20, 'BB next');
  expect(T.act(ACT.POST_BLIND), 'post BB');
  expect(T.current === 0 && T.currentBet === 20, 'UTG to act');
  L = T.legal();
  expect(L.call && L.callAmount === 20 && L.minRaiseTo === 40, 'call 20 / min 40');
  expect(T.act(ACT.RAISE, 50), 'raise 50');
  expect(T.act(ACT.CALL) && T.players[1].bet === 50, 'SB calls to 50');
  expect(T.act(ACT.CALL) && T.street === STREET.FLOP, 'BB calls -> flop');
  expect(T.potTotal() === 150, 'pot 150');
}

// Losowe gry: boty i losowe ruchy, zachowanie żetonów
{
  let seed = 1;
  const rnd = P.makeRng(123);
  for (let g = 0; g < 200; g++) {
    const n = 2 + (g % 6);
    const T = new Table(5, 10, 1000 + g);
    T.manualBlinds = g % 2 === 0;
    let total = 0;
    for (let i = 0; i < n; i++) { const c = 20 + Math.floor(rnd() * 2000); T.addPlayer('P' + i, c, true); total += c; }
    for (let h = 0; h < 30 && T.startHand(); h++) {
      let steps = 0;
      while (T.street !== STREET.HANDOVER) {
        if (++steps > 500) { expect(false, 'stuck'); break; }
        let d;
        if (g % 3 === 0) d = T.botDecide(30);
        else {
          const L = T.legal(); const pick = Math.floor(rnd() * 4);
          if (L.postBlind) d = { action: ACT.POST_BLIND };
          else if (pick === 0) d = { action: ACT.FOLD };
          else if (pick === 2 && L.raise) d = { action: ACT.RAISE, raiseTo: L.minRaiseTo + Math.floor(rnd() * (L.maxRaiseTo - L.minRaiseTo + 1)) };
          else d = { action: L.check ? ACT.CHECK : ACT.CALL };
        }
        const ok = T.act(d.action, d.raiseTo);
        if (!ok) { expect(false, 'illegal ' + JSON.stringify(d) + ' ' + JSON.stringify(T.legal())); break; }
      }
      const now = T.players.reduce((a, p) => a + p.chips, 0);
      expect(now === total, 'conservation game ' + g);
      if (now !== total) break;
      expect(!T.result.showdown || T.board.length === 5, 'board 5 at showdown');
    }
  }
}
console.log(fails === 0 ? 'ALL TESTS PASSED' : fails + ' FAILURES');
process.exit(fails ? 1 : 0);
