// makao-core.js — zasady Makao (talia 52 kart, bez jokerów).
// Działa w przeglądarce (window.MakaoCore) i w Node (module.exports) — do testów.
//
// Karty funkcyjne:
//  2  – następny gracz bierze 2 karty (można przebić)       3 – bierze 3 karty
//  K♥ – następny gracz bierze 5 kart                       K♠ – poprzedni gracz bierze 5 kart
//  Atak przebija się kartą bojową (2, 3, K♥, K♠) w tym samym kolorze albo tej samej figurze.
//  4  – następny gracz czeka kolejkę (przebija się czwórką)
//  J  – żądanie figury 5–10 (aż kolejka wróci do żądającego); można przebić waletem
//  A  – zmiana koloru; można przebić asem
//  Q  – dama na wszystko, wszystko na damę
//  Kilka kart tej samej figury można zagrać naraz.
//  Przy ostatniej karcie trzeba powiedzieć „Makao”, inaczej kara 5 kart.
(function (root) {
  'use strict';

  function makeRng(seed) {
    if (seed === undefined || seed === null) return Math.random;
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // Karta: { r: 2..14, s: 0..3 } (0 trefl ♣, 1 karo ♦, 2 kier ♥, 3 pik ♠); J=11 Q=12 K=13 A=14
  const HEARTS = 2, SPADES = 3;
  const isBattle = c => c.r === 2 || c.r === 3 || (c.r === 13 && (c.s === HEARTS || c.s === SPADES));
  const isPlain = c => c.r >= 5 && c.r <= 10;
  const isSpecial = c => !isPlain(c);
  const DEMANDABLE = [5, 6, 7, 8, 9, 10];

  function Game(players, seed, firstPlayer) {
    this.rng = makeRng(seed);
    this.players = players.map(p => ({ name: p.name, isBot: !!p.isBot, hand: [], wait: 0, saidMakao: false }));
    const deck = [];
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) deck.push({ r, s });
    shuffle(deck, this.rng);
    this.draw = deck;
    this.discard = [];
    for (let k = 0; k < 5; k++) for (const p of this.players) p.hand.push(this.draw.pop());
    // karta startowa: zwykła (5–10)
    let i = this.draw.length - 1;
    while (!isPlain(this.draw[i])) i--;
    this.discard.push(this.draw.splice(i, 1)[0]);
    this.pending = null;   // {type:'draw', amount, back} | {type:'skip', amount}
    this.demand = null;    // {rank, left, fresh, by}
    this.suitReq = null;   // 0..3
    this.drawn = null;     // karta dobrana w tej turze (można ją od razu zagrać)
    this.winner = -1;
    this.cur = firstPlayer || 0;
    this.events = [];
  }

  Game.prototype.top = function () { return this.discard[this.discard.length - 1]; };
  Game.prototype._next = function (i) { return (i + 1) % this.players.length; };
  Game.prototype._prev = function (i) { return (i - 1 + this.players.length) % this.players.length; };
  Game.prototype.total = function () { return this.draw.length + this.discard.length + this.players.reduce((a, p) => a + p.hand.length, 0); };

  Game.prototype.validFirst = function (c) {
    const top = this.top();
    if (this.pending && this.pending.type === 'draw') return isBattle(c) && (c.s === top.s || c.r === top.r);
    if (this.pending && this.pending.type === 'skip') return c.r === 4;
    if (this.demand) return c.r === this.demand.rank || c.r === 11;
    if (this.suitReq !== null) return c.s === this.suitReq || c.r === 14;
    if (c.r === 12 || top.r === 12) return true;
    return c.s === top.s || c.r === top.r;
  };
  Game.prototype.canPlay = function (cards) {
    if (this.winner >= 0 || !cards.length) return false;
    const r = cards[0].r;
    if (!cards.every(c => c.r === r)) return false;
    if (r === 13 && cards.length > 1 && cards.some(isBattle)) return false;
    if (this.drawn && !(cards.length === 1 && cards[0] === this.drawn)) return false;
    const hand = this.players[this.cur].hand;
    if (!cards.every(c => hand.includes(c))) return false;
    return this.validFirst(cards[0]);
  };
  // Czy dana karta z ręki może dołączyć do już wybranych (ta sama figura)
  Game.prototype.playableCards = function () {
    const hand = this.players[this.cur].hand;
    if (this.drawn) return this.validFirst(this.drawn) ? [this.drawn] : [];
    return hand.filter(c => this.validFirst(c));
  };

  Game.prototype._ev = function (e) { this.events.push(e); };
  Game.prototype._drawN = function (pi, n) {
    const got = [];
    for (let k = 0; k < n; k++) {
      if (!this.draw.length) {
        if (this.discard.length <= 1) break;
        const top = this.discard.pop();
        this.draw = shuffle(this.discard, this.rng);
        this.discard = [top];
        this._ev({ t: 'reshuffle' });
      }
      const c = this.draw.pop();
      this.players[pi].hand.push(c);
      got.push(c);
    }
    if (got.length) this._ev({ t: 'draw', p: pi, cards: got });
    return got;
  };

  Game.prototype.declareMakao = function (pi) {
    const p = this.players[pi];
    if (!p.saidMakao) { p.saidMakao = true; this._ev({ t: 'makao', p: pi }); }
  };

  // Zagranie kart; choice: { demand: 5..10 | null } dla waleta, { suit: 0..3 | null } dla asa
  Game.prototype.play = function (cards, choice) {
    if (!this.canPlay(cards)) return false;
    choice = choice || {};
    const pi = this.cur, p = this.players[pi];
    for (const c of cards) { p.hand.splice(p.hand.indexOf(c), 1); this.discard.push(c); }
    this.drawn = null;
    this._ev({ t: 'play', p: pi, cards: cards.slice() });
    const r = cards[0].r, k = cards.length, last = cards[k - 1];
    if (r !== 14) this.suitReq = null;
    if (r === 2 || r === 3 || (r === 13 && isBattle(last))) {
      const add = r === 13 ? 5 : r * k;
      const amount = (this.pending && this.pending.type === 'draw' ? this.pending.amount : 0) + add;
      this.pending = { type: 'draw', amount, back: r === 13 && last.s === SPADES };
      this._ev({ t: 'attack', p: pi, amount, back: this.pending.back });
    } else if (r === 4) {
      const amount = (this.pending && this.pending.type === 'skip' ? this.pending.amount : 0) + k;
      this.pending = { type: 'skip', amount };
      this._ev({ t: 'stop', p: pi, amount });
    } else if (r === 11) {
      const dr = DEMANDABLE.includes(choice.demand) ? choice.demand : null;
      const active = this.players.length;
      this.demand = dr ? { rank: dr, left: active, fresh: true, by: pi } : null;
      this._ev({ t: 'demand', p: pi, rank: dr });
    } else if (r === 14) {
      this.suitReq = (choice.suit >= 0 && choice.suit <= 3) ? choice.suit : null;
      this._ev({ t: 'suit', p: pi, suit: this.suitReq });
    }
    if (!p.hand.length) {
      this.winner = pi;
      this._ev({ t: 'win', p: pi });
      return true;
    }
    this._endTurn();
    return true;
  };

  // Dobranie jednej karty, gdy nie ma ataku. Zwraca dobraną kartę; jeśli pasuje, gracz może ją zagrać (play) albo spasować (pass).
  Game.prototype.drawCard = function () {
    if (this.winner >= 0 || this.pending || this.drawn) return null;
    const got = this._drawN(this.cur, 1);
    if (!got.length) { this._endTurn(); return null; }
    const c = got[0];
    if (this.validFirst(c)) { this.drawn = c; return c; }
    this._endTurn();
    return c;
  };
  Game.prototype.pass = function () {
    if (!this.drawn) return false;
    this.drawn = null;
    this._endTurn();
    return true;
  };
  // Przyjęcie ataku (dobranie kart) albo postoju
  Game.prototype.takePenalty = function () {
    if (!this.pending || this.winner >= 0) return false;
    const pi = this.cur;
    if (this.pending.type === 'draw') {
      const n = this.pending.amount;
      this.pending = null;
      this._drawN(pi, n);
    } else {
      this.players[pi].wait = this.pending.amount - 1;
      this._ev({ t: 'wait', p: pi, turns: this.pending.amount });
      this.pending = null;
    }
    this._endTurn(true);
    return true;
  };

  Game.prototype._tickDemand = function () {
    if (!this.demand) return;
    if (this.demand.fresh) { this.demand.fresh = false; return; }
    this.demand.left--;
    if (this.demand.left <= 0) { this.demand = null; this._ev({ t: 'demandEnd' }); }
  };

  Game.prototype._endTurn = function (tookPenalty) {
    const pi = this.cur, p = this.players[pi];
    // makao: kto został z jedną kartą bez powiedzenia „Makao”, bierze 5
    if (p.hand.length === 1 && !p.saidMakao) {
      this._ev({ t: 'makaoPenalty', p: pi });
      this._drawN(pi, 5);
    }
    p.saidMakao = false;
    this._tickDemand();
    let nxt = (this.pending && this.pending.type === 'draw' && this.pending.back) ? this._prev(pi) : this._next(pi);
    void tookPenalty;
    for (let guard = 0; guard < 50; guard++) {
      const q = this.players[nxt];
      if (q.wait > 0 && !this.pending) {
        q.wait--;
        this._ev({ t: 'skip', p: nxt, left: q.wait });
        this._tickDemand();
        nxt = this._next(nxt);
        continue;
      }
      break;
    }
    this.cur = nxt;
    this._ev({ t: 'turn', p: nxt });
  };

  // ------------------------------------------------------------ Bot
  // Zwraca { type:'play', cards, choice } | { type:'take' } | { type:'draw' } | { type:'pass' }
  Game.prototype.botMove = function () {
    const pi = this.cur, me = this.players[pi], hand = me.hand;
    const opts = this.playableCards();
    if (this.drawn) return opts.length ? this._botPlay([this.drawn]) : { type: 'pass' };
    if (!opts.length) return this.pending ? { type: 'take' } : { type: 'draw' };
    const nextP = this.players[this._next(pi)];
    const score = c => {
      let s = 0;
      if (this.pending) s += isBattle(c) ? (c.r === 13 ? 30 : c.r * 5) : 10;
      if (isPlain(c)) s += 20;
      if (c.r === 12) s -= 15;            // damę trzymamy na później
      if (c.r === 14 || c.r === 11) s -= 10;
      if (isBattle(c) && !this.pending) s += nextP.hand.length <= 3 ? 40 : -5;
      if (c.r === 4 && !this.pending) s += nextP.hand.length <= 2 ? 30 : 0;
      s += hand.filter(h => h.r === c.r).length * 6; // pozbywamy się kilku naraz
      if (hand.length <= 2 && c.r === 12) s += 25;
      s += this.rng() * 8;
      return s;
    };
    opts.sort((a, b) => score(b) - score(a));
    const first = opts[0];
    let group = [first];
    if (first.r !== 13) {
      group = [first].concat(hand.filter(c => c !== first && c.r === first.r));
      // ostatnią zagraj kartę w kolorze, który najczęściej mamy
      const rest = hand.filter(c => !group.includes(c));
      const cnt = [0, 0, 0, 0]; rest.forEach(c => cnt[c.s]++);
      const tail = group.slice(1).sort((a, b) => cnt[a.s] - cnt[b.s]);
      group = [first].concat(tail);
    }
    return this._botPlay(group);
  };
  Game.prototype._botPlay = function (cards) {
    const hand = this.players[this.cur].hand;
    const rest = hand.filter(c => !cards.includes(c));
    const choice = {};
    if (cards[0].r === 11) {
      const cnt = {}; rest.forEach(c => { if (isPlain(c)) cnt[c.r] = (cnt[c.r] || 0) + 1; });
      const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      choice.demand = best ? +best : null;
    }
    if (cards[0].r === 14) {
      const cnt = [0, 0, 0, 0]; rest.forEach(c => cnt[c.s]++);
      let best = 0; for (let s = 1; s < 4; s++) if (cnt[s] > cnt[best]) best = s;
      choice.suit = rest.length ? best : null;
    }
    return { type: 'play', cards, choice, makao: rest.length === 1 && this.rng() < 0.9 };
  };
  // Wykonanie ruchu bota (przydatne w testach)
  Game.prototype.botStep = function () {
    const m = this.botMove();
    if (m.type === 'play') {
      if (m.makao) this.declareMakao(this.cur);
      if (!this.play(m.cards, m.choice)) {
        // awaryjnie: pojedyncza karta albo dobranie
        if (!this.play([m.cards[0]], m.choice)) { if (this.pending) this.takePenalty(); else if (this.drawn) this.pass(); else this.drawCard(); }
      }
    }
    else if (m.type === 'take') this.takePenalty();
    else if (m.type === 'pass') this.pass();
    else {
      const c = this.drawCard();
      if (c && this.drawn) this.botStep();
    }
    return m;
  };

  const api = { makeRng, Game, isBattle, isPlain, isSpecial, DEMANDABLE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MakaoCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
