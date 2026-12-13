// war-core.js — zasady gry w Wojnę (2 graczy, 52 karty, as najwyższy).
// Działa w przeglądarce (window.WarCore) i w Node (module.exports).
(function (root) {
  'use strict';
  function makeRng(seed) {
    if (seed === undefined || seed === null) return Math.random;
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // maxRounds: limit rund (0 = do końca). Po limicie wygrywa ten, kto ma więcej kart.
  function War(seed, maxRounds) {
    this.rng = makeRng(seed);
    const d = [];
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s });
    shuffle(d, this.rng);
    this.decks = [d.slice(0, 26), d.slice(26)]; // [0] = gracz, [1] = przeciwnik; karta na wierzchu = indeks 0
    this.rounds = 0;
    this.maxRounds = maxRounds || 0;
    this.winner = -1;
    this.wars = 0;
  }
  War.prototype.count = function (p) { return this.decks[p].length; };
  // Jedna runda. Zwraca { steps: [[kartaA, kartaB], ...] (każda {c, up}), winner, wars, pile }
  War.prototype.round = function () {
    if (this.winner >= 0) return null;
    const [A, B] = this.decks;
    const steps = [], pile = [];
    let wars = 0, winner = -1;
    for (;;) {
      if (!A.length || !B.length) { winner = A.length ? 0 : 1; break; }
      const a = A.shift(), b = B.shift();
      pile.push(a, b);
      steps.push([{ c: a, up: true }, { c: b, up: true }]);
      if (a.r !== b.r) { winner = a.r > b.r ? 0 : 1; break; }
      // wojna: każdy kładzie kartę zakrytą (jeśli ma więcej niż jedną), potem znów odkrytą
      wars++;
      const da = A.length > 1 ? A.shift() : null, db = B.length > 1 ? B.shift() : null;
      if (da) pile.push(da);
      if (db) pile.push(db);
      steps.push([da ? { c: da, up: false } : null, db ? { c: db, up: false } : null]);
    }
    // zwycięzca zabiera stos (w losowej kolejności — gra nie zapętla się)
    const won = shuffle(pile.slice(), this.rng);
    this.decks[winner].push(...won);
    this.rounds++;
    this.wars += wars;
    if (!A.length || !B.length) this.winner = A.length ? 0 : 1;
    else if (this.maxRounds && this.rounds >= this.maxRounds) this.winner = A.length === B.length ? -2 : (A.length > B.length ? 0 : 1);
    return { steps, winner, wars, pile };
  };
  const api = { War, makeRng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WarCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
