// thousand-core.js — zasady Tysiąca dla 3 graczy (wersja uproszczona: bez „beczki”).
// Talia 24 karty (9, 10, J, Q, K, A). Wartości: A 11, 10 10, K 4, Q 3, J 2, 9 0 — razem 120.
// Meldunki (para K+Q w kolorze): ♥ 100, ♦ 80, ♣ 60, ♠ 40 — melduje się przy wyjściu, kolor zostaje atutem.
// Działa w przeglądarce (window.ThousandCore) i w Node (module.exports).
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
  const POINTS = { 14: 11, 10: 10, 13: 4, 12: 3, 11: 2, 9: 0 };
  const STRENGTH = { 14: 6, 10: 5, 13: 4, 12: 3, 11: 2, 9: 1 };
  const MELD = [60, 80, 100, 40]; // ♣ ♦ ♥ ♠
  const RANKS = [9, 10, 11, 12, 13, 14];
  const pts = c => POINTS[c.r];
  const str = c => STRENGTH[c.r];
  const roundTen = x => Math.floor((x + 5) / 10) * 10;
  const hasMarriage = (hand, s) => hand.some(c => c.s === s && c.r === 13) && hand.some(c => c.s === s && c.r === 12);
  const marriages = hand => [0, 1, 2, 3].filter(s => hasMarriage(hand, s));

  function Game(names, seed, target) {
    this.rng = makeRng(seed);
    this.players = names.map((n, i) => ({ name: n, isBot: i > 0 }));
    this.scores = [0, 0, 0];
    this.target = target || 1000;
    this.dealer = 2;
    this.deals = 0;
    this.winner = -1;
    this.log = [];
  }
  Game.prototype.newDeal = function () {
    const d = [];
    for (let s = 0; s < 4; s++) for (const r of RANKS) d.push({ r, s });
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); const t = d[i]; d[i] = d[j]; d[j] = t; }
    this.dealer = (this.dealer + 1) % 3;
    this.hands = [[], [], []];
    for (let k = 0; k < 7; k++) for (let p = 0; p < 3; p++) this.hands[(this.dealer + 1 + p) % 3].push(d.pop());
    this.musik = d.splice(0, 3);
    this.phase = 'bid';
    this.passed = [false, false, false];
    const first = (this.dealer + 1) % 3;
    this.bid = { value: 100, player: first };      // pierwszy gracz musi dać 100
    this.turn = (first + 1) % 3;
    this.trump = null;
    this.trick = []; this.lastTrick = null;
    this.tricksPlayed = 0;
    this.taken = [[], [], []];
    this.meld = [0, 0, 0];
    this.melds = [];
    this.given = 0;
    this.result = null;
    this.deals++;
  };
  Game.prototype.next = function (p) { return (p + 1) % 3; };
  Game.prototype.maxBid = function (p) { return marriages(this.hands[p]).length ? 360 : 120; };

  // ------------------------------------------------------------ Licytacja
  Game.prototype.canRaise = function (p, value) {
    return this.phase === 'bid' && this.turn === p && !this.passed[p] && value % 10 === 0 && value > this.bid.value && value <= this.maxBid(p);
  };
  Game.prototype.raise = function (p, value) {
    if (!this.canRaise(p, value)) return false;
    this.bid = { value, player: p };
    this._nextBidder();
    return true;
  };
  Game.prototype.pass = function (p) {
    if (this.phase !== 'bid' || this.turn !== p) return false;
    this.passed[p] = true;
    this._nextBidder();
    return true;
  };
  Game.prototype._nextBidder = function () {
    // licytacja kończy się, gdy wszyscy poza najwyżej licytującym spasowali
    const others = [0, 1, 2].filter(i => !this.passed[i] && i !== this.bid.player);
    if (!others.length) return this._endBidding();
    let t = this.next(this.turn);
    while (this.passed[t]) t = this.next(t);
    this.turn = t;
  };
  Game.prototype._endBidding = function () {
    this.phase = 'musik';
    this.declarer = this.bid.player;
    this.turn = this.declarer;
  };
  // zwycięzca licytacji bierze musik do ręki
  Game.prototype.takeMusik = function () {
    if (this.phase !== 'musik') return null;
    const m = this.musik.slice();
    this.hands[this.declarer].push(...m);
    this.musik = [];
    this.phase = 'give';
    return m;
  };
  // oddanie karty przeciwnikowi (po jednej każdemu)
  Game.prototype.give = function (card, to) {
    const d = this.declarer;
    if (this.phase !== 'give' || to === d) return false;
    if (this.hands[to].length !== 7) return false;
    const i = this.hands[d].indexOf(card);
    if (i < 0) return false;
    this.hands[d].splice(i, 1);
    this.hands[to].push(card);
    this.given++;
    if (this.given === 2) this.phase = 'declare';
    return true;
  };
  // ostateczna deklaracja (można podnieść stawkę)
  Game.prototype.declare = function (value) {
    if (this.phase !== 'declare') return false;
    if (value < this.bid.value || value % 10 || value > this.maxBid(this.declarer)) value = this.bid.value;
    this.bid.value = value;
    this.phase = 'play';
    this.turn = this.declarer;
    this.leader = this.declarer;
    return true;
  };

  // ------------------------------------------------------------ Rozgrywka
  Game.prototype.bestInTrick = function () {
    let best = this.trick[0];
    for (const t of this.trick.slice(1)) {
      const bTrump = this.trump !== null && best.c.s === this.trump;
      const tTrump = this.trump !== null && t.c.s === this.trump;
      if (tTrump && !bTrump) best = t;
      else if (t.c.s === best.c.s && str(t.c) > str(best.c)) best = t;
    }
    return best;
  };
  Game.prototype.legal = function (p) {
    const hand = this.hands[p];
    if (this.phase !== 'play' || this.turn !== p) return [];
    if (!this.trick.length) return hand.slice();
    const led = this.trick[0].c.s, best = this.bestInTrick();
    const bestTrump = this.trump !== null && best.c.s === this.trump && led !== this.trump;
    const same = hand.filter(c => c.s === led);
    if (same.length) {
      if (bestTrump) return same;
      const higher = same.filter(c => str(c) > str(best.c));
      return higher.length ? higher : same;
    }
    if (this.trump !== null) {
      const trumps = hand.filter(c => c.s === this.trump);
      if (trumps.length) {
        if (bestTrump) { const hi = trumps.filter(c => str(c) > str(best.c)); return hi.length ? hi : trumps; }
        return trumps;
      }
    }
    return hand.slice();
  };
  // czy zagranie tej karty to meldunek (wyjście K albo Q z parą, nie w pierwszej lewie)
  Game.prototype.meldFor = function (p, c) {
    if (this.trick.length || this.tricksPlayed === 0) return 0;
    if (c.r !== 12 && c.r !== 13) return 0;
    return hasMarriage(this.hands[p], c.s) ? MELD[c.s] : 0;
  };
  // zagranie karty; zwraca { meld, trickDone, winner, points } albo null
  Game.prototype.play = function (p, c) {
    if (!this.legal(p).includes(c)) return null;
    const res = { meld: 0, trickDone: false, winner: -1 };
    const m = this.meldFor(p, c);
    if (m) { this.meld[p] += m; this.trump = c.s; this.melds.push({ p, s: c.s, value: m }); res.meld = m; }
    this.hands[p].splice(this.hands[p].indexOf(c), 1);
    this.trick.push({ p, c });
    if (this.trick.length < 3) { this.turn = this.next(p); return res; }
    const w = this.bestInTrick().p;
    this.taken[w].push(...this.trick.map(t => t.c));
    this.lastTrick = this.trick;
    this.trick = [];
    this.tricksPlayed++;
    res.trickDone = true; res.winner = w;
    this.turn = w; this.leader = w;
    if (this.tricksPlayed === 8) this._endDeal();
    return res;
  };
  Game.prototype.cardPoints = function (p) { return this.taken[p].reduce((a, c) => a + pts(c), 0); };
  Game.prototype._endDeal = function () {
    const d = this.declarer, bid = this.bid.value;
    const raw = [0, 1, 2].map(p => this.cardPoints(p) + this.meld[p]);
    const delta = raw.map((v, p) => p === d ? (v >= bid ? bid : -bid) : roundTen(v));
    delta.forEach((v, p) => { this.scores[p] += v; });
    this.result = { raw, delta, made: raw[d] >= bid, declarer: d, bid };
    this.phase = 'done';
    const top = Math.max(...this.scores);
    if (top >= this.target) {
      // przy remisie wygrywa ten, kto grał
      const best = [0, 1, 2].filter(p => this.scores[p] === top);
      this.winner = best.includes(d) ? d : best[0];
    }
  };

  // ------------------------------------------------------------ Boty
  Game.prototype.estimate = function (p) {
    const hand = this.hands[p];
    let e = 0;
    for (const c of hand) { if (c.r === 14) e += 14; else if (c.r === 10) e += hand.some(x => x.s === c.s && x.r === 14) ? 10 : 5; else e += pts(c) * 0.5; }
    for (const s of marriages(hand)) e += MELD[s] * 0.9;
    return e + 22; // średni zysk z musiku i zebranych kart przeciwników
  };
  Game.prototype.botBid = function (p) {
    const est = Math.min(this.maxBid(p), Math.floor(this.estimate(p) / 10) * 10);
    const nextVal = this.bid.value + 10;
    if (nextVal <= est && this.rng() < 0.92) return { raise: nextVal };
    return { pass: true };
  };
  Game.prototype.botGive = function () {
    const d = this.declarer, hand = this.hands[d];
    const keep = new Set();
    for (const s of marriages(hand)) hand.forEach(c => { if (c.s === s && (c.r === 12 || c.r === 13)) keep.add(c); });
    const cand = hand.filter(c => !keep.has(c) && c.r !== 14).sort((a, b) => pts(a) - pts(b) || str(a) - str(b));
    const list = cand.length >= 2 ? cand : hand.slice().sort((a, b) => pts(a) - pts(b));
    const targets = [0, 1, 2].filter(p => p !== d && this.hands[p].length === 7);
    return { card: list[0], to: targets[0] };
  };
  Game.prototype.botDeclare = function () {
    const d = this.declarer;
    const est = Math.floor((this.estimate(d) - 22) / 10) * 10;
    return Math.max(this.bid.value, Math.min(est, this.maxBid(d)));
  };
  Game.prototype.botPlay = function (p) {
    const opts = this.legal(p);
    if (!this.trick.length) {
      // wyjście: meldunek, potem asy, potem najsłabsza karta
      const melds = opts.filter(c => this.meldFor(p, c)).sort((a, b) => this.meldFor(p, b) - this.meldFor(p, a) || b.r - a.r);
      if (melds.length) return melds.find(c => c.r === 13) || melds[0];
      const aces = opts.filter(c => c.r === 14);
      if (aces.length) return aces[0];
      const tens = opts.filter(c => c.r === 10 && this._played(c.s, 14));
      if (tens.length) return tens[0];
      return opts.slice().sort((a, b) => pts(a) - pts(b) || str(a) - str(b))[0];
    }
    const best = this.bestInTrick();
    const wins = opts.filter(c => this._beats(c, best.c));
    const partnerWinning = this.declarer !== p && best.p !== this.declarer && this.trick.length === 2;
    if (partnerWinning) return opts.slice().sort((a, b) => pts(b) - pts(a))[0]; // dorzuć punkty sojusznikowi
    if (wins.length) {
      if (this.trick.length === 2) return wins.sort((a, b) => str(a) - str(b))[0];
      return wins.sort((a, b) => str(b) - str(a))[0];
    }
    return opts.slice().sort((a, b) => pts(a) - pts(b) || str(a) - str(b))[0];
  };
  Game.prototype._beats = function (c, b) {
    const ct = this.trump !== null && c.s === this.trump, bt = this.trump !== null && b.s === this.trump;
    if (ct && !bt) return true;
    if (c.s === b.s) return str(c) > str(b);
    return false;
  };
  Game.prototype._played = function (s, r) {
    return [0, 1, 2].some(p => this.taken[p].some(c => c.s === s && c.r === r));
  };

  const api = { Game, POINTS, STRENGTH, MELD, pts, str, roundTen, hasMarriage, marriages, makeRng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ThousandCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
