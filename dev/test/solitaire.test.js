// Testy Pasjansa: node dev/test/solitaire.test.js
const S = require('../src/solitaire-core.js');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };
const C = (r, s) => ({ r, s });

let g = new S.Klondike(1);
ok(g.total() === 52, '52 karty');
ok(g.tab.map(c => c.length).join() === '1,2,3,4,5,6,7', 'rozkład kolumn');
ok(g.tab.every(c => c[c.length - 1].up && c.slice(0, -1).every(x => !x.up)), 'tylko wierzchnie odkryte');
ok(g.stock.length === 24, '24 w talii');

// reguły kolumn
g.tab = [[{ c: C(9, 3), up: true }], [{ c: C(8, 2), up: true }], [{ c: C(8, 0), up: true }], [], [], [], []];
ok(g.canTab(C(8, 2), 0), 'czerwona 8 na czarną 9');
ok(!g.canTab(C(8, 0), 0), 'czarna 8 na czarną 9 — nie');
ok(!g.canTab(C(12, 2), 3) && g.canTab(C(13, 2), 3), 'na pustą kolumnę tylko król');
ok(g.move({ type: 'tab', col: 1, idx: 0 }, { type: 'tab', col: 0 }), 'ruch wykonany');
ok(g.tab[0].length === 2 && g.tab[1].length === 0, 'karta przeniesiona');
ok(g.undo() && g.tab[0].length === 1 && g.tab[1].length === 1, 'cofnij');

// stosy końcowe
g.found = [[], [], [], []];
ok(g.canFound(C(14, 2)) && !g.canFound(C(2, 2)), 'na stos najpierw as');
g.found[2] = [C(14, 2)];
ok(g.canFound(C(2, 2)) && !g.canFound(C(2, 1)), 'potem dwójka w tym samym kolorze');

// odkrycie karty po ruchu
g = new S.Klondike(3);
g.tab[1] = [{ c: C(5, 0), up: false }, { c: C(7, 2), up: true }];
g.tab[0] = [{ c: C(8, 3), up: true }];
const r = g.move({ type: 'tab', col: 1, idx: 1 }, { type: 'tab', col: 0 });
ok(r && r.flipped && g.tab[1][0].up, 'odkrycie zakrytej karty');

// talia: dobieranie i przełożenie
g = new S.Klondike(4, true);
g.drawStock();
ok(g.waste.length === 3 && g.stock.length === 21, 'dobieranie po 3');
while (g.stock.length) g.drawStock();
g.drawStock();
ok(g.stock.length === 24 && !g.waste.length, 'przełożenie talii');

// symulacja: zachłanne granie nie gubi kart, część gier wygrana
let won = 0;
for (let seed = 1; seed <= 300; seed++) {
  const k = new S.Klondike(seed, false);
  let idle = 0, steps = 0;
  while (!k.isWon() && idle < 60 && steps < 4000) {
    steps++;
    if (k.canAutoFinish()) { k.autoStep(); continue; }
    const h = k.hint();
    if (!h) break;
    if (h.src.type === 'stock') { k.drawStock(); idle++; }
    else { k.move(h.src, h.dst); idle = 0; }
    if (k.total() !== 52) { fails++; console.log('FAIL konserwacja', seed); break; }
  }
  if (k.isWon()) won++;
}
console.log('wygrane przez prostego bota:', won, '/ 300');
ok(won > 10, 'bot czasem wygrywa (sprawdza wygraną i auto-dokończenie)');

console.log(fails ? fails + ' FAILED' : 'ALL TESTS PASSED');
process.exit(fails ? 1 : 0);
