// rummy-core.js — zasady Remika (2 talie + 4 jokery = 108 kart, 3 graczy).
// Układy: grupa (3–4 karty tej samej figury w różnych kolorach) albo sekwens (3+ kolejne karty w jednym kolorze;
// as może być na początku A-2-3 albo na końcu Q-K-A). Joker zastępuje dowolną kartę (w układzie co najwyżej tyle
// jokerów, ile zwykłych kart). Pierwsze wyłożenie musi mieć co najmniej 51 punktów.
// Działa w przeglądarce (window.RummyCore) i w Node (module.exports).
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
  const OPEN = 51;
  const isJ = c => !!c.joker;
  // punkty karty na pozycji (r: 1 = as nisko, 14 = as wysoko)
  const posValue = r => (r === 1 ? 1 : r === 14 ? 11 : r >= 11 ? 10 : r);
  const handValue = c => (isJ(c) ? 25 : c.r === 14 ? 11 : c.r >= 11 ? 10 : c.r);

  // Sprawdza układ. Zwraca { type, cards (w kolejności), ranks (pozycje), value, suit?, rank? } albo null.
  function analyze(cards) {
    if (!cards || cards.length < 3) return null;
    const jokers = cards.filter(isJ), nat = cards.filter(c => !isJ(c));
    if (nat.length < 2 || jokers.length > nat.length) return null;
    // grupa
    if (nat.every(c => c.r === nat[0].r)) {
      const suits = new Set(nat.map(c => c.s));
      if (suits.size === nat.length && cards.length <= 4) {
        const r = nat[0].r;
        return { type: 'set', cards: nat.concat(jokers), ranks: cards.map(() => r), value: posValue(r) * cards.length, rank: r };
      }
    }
    // sekwens
    if (nat.every(c => c.s === nat[0].s)) {
      const tryRun = (aceLow) => {
        const rs = nat.map(c => (c.r === 14 && aceLow ? 1 : c.r)).sort((a, b) => a - b);
        for (let i = 1; i < rs.length; i++) if (rs[i] === rs[i - 1]) return null;
        const lo = rs[0], hi = rs[rs.length - 1];
        const span = hi - lo + 1;
        if (span > cards.length) return null;
        const minR = aceLow ? 1 : 2, maxR = aceLow ? 13 : 14;
        // rozszerz jokerami najpierw w górę, potem w dół
        let start = lo, end = lo + cards.length - 1;
        if (end > maxR) { start -= end - maxR; end = maxR; }
        if (start < minR) return null;
        const order = [], ranks = [];
        const byRank = new Map(nat.map(c => [c.r === 14 && aceLow ? 1 : c.r, c]));
        const js = jokers.slice();
        for (let r = start; r <= end; r++) {
          if (byRank.has(r)) order.push(byRank.get(r)); else order.push(js.pop());
          ranks.push(r);
        }
        if (order.some(c => !c)) return null;
        return { type: 'run', cards: order, ranks, value: ranks.reduce((a, r) => a + posValue(r), 0), suit: nat[0].s };
      };
      const hasAce = nat.some(c => c.r === 14);
      return tryRun(false) || (hasAce ? tryRun(true) : null);
    }
    return null;
  }

  function Game(names, seed, limit) {
    this.rng = makeRng(seed);
    this.players = names.map((n, i) => ({ name: n, isBot: i > 0 }));
    this.scores = names.map(() => 0);   // punkty karne (mniej = lepiej)
    this.limit = limit || 300;
    this.round = 0;
    this.starter = -1;
    this.winner = -1;
  }
  Game.prototype.newRound = function () {
    const d = [];
    let id = 0;
    for (let k = 0; k < 2; k++) for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s, id: id++ });
    for (let k = 0; k < 4; k++) d.push({ joker: true, r: 0, s: k % 2, id: id++ });
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); const t = d[i]; d[i] = d[j]; d[j] = t; }
    const n = this.players.length;
    this.hands = this.players.map(() => []);
    for (let k = 0; k < 13; k++) for (let p = 0; p < n; p++) this.hands[p].push(d.pop());
    this.stock = d;
    this.discard = [this.stock.pop()];
    this.melds = [];               // { owner, type, cards, ranks, ... }
    this.opened = this.players.map(() => false);
    this.starter = (this.starter + 1) % n;
    this.turn = this.starter;
    this.phase = 'draw';
    this.took = null;              // karta wzięta ze stosu w tej turze
    this.laidThisTurn = 0;
    this.result = null;
    this.round++;
    this.events = [];
  };
  Game.prototype.total = function () {
    return this.stock.length + this.discard.length + this.hands.reduce((a, h) => a + h.length, 0) + this.melds.reduce((a, m) => a + m.cards.length, 0);
  };
  Game.prototype._ev = function (e) { this.events.push(e); };

  // ------------------------------------------------------------ Dobieranie
  Game.prototype.drawStock = function (p) {
    if (this.turn !== p || this.phase !== 'draw') return null;
    if (!this.stock.length) {
      const top = this.discard.pop();
      this.stock = this.discard;
      for (let i = this.stock.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); const t = this.stock[i]; this.stock[i] = this.stock[j]; this.stock[j] = t; }
      this.discard = [top];
      this._ev({ t: 'reshuffle' });
      if (!this.stock.length) return null;
    }
    const c = this.stock.pop();
    this.hands[p].push(c);
    this.phase = 'play';
    this._ev({ t: 'draw', p, from: 'stock', c });
    return c;
  };
  Game.prototype.drawDiscard = function (p) {
    if (this.turn !== p || this.phase !== 'draw' || !this.discard.length) return null;
    const c = this.discard.pop();
    this.hands[p].push(c);
    this.took = c;
    this.phase = 'play';
    this._ev({ t: 'draw', p, from: 'discard', c });
    return c;
  };

  // ------------------------------------------------------------ Wykładanie
  // groups: tablica układów (tablic kart z ręki). Bez otwarcia suma musi mieć ≥ 51 pkt.
  Game.prototype.canLay = function (p, groups) {
    if (this.turn !== p || this.phase !== 'play') return { ok: false, why: 'Nie twój ruch' };
    const hand = this.hands[p], seen = new Set();
    let value = 0, count = 0;
    const metas = [];
    for (const g of groups) {
      for (const c of g) { if (!hand.includes(c) || seen.has(c)) return { ok: false, why: 'Karta nie z ręki' }; seen.add(c); }
      const m = analyze(g);
      if (!m) return { ok: false, why: 'To nie jest poprawny układ' };
      value += m.value; count += g.length; metas.push(m);
    }
    if (!this.opened[p] && value < OPEN) return { ok: false, why: `Pierwsze wyłożenie musi mieć co najmniej ${OPEN} pkt (masz ${value})`, value };
    if (hand.length - count < 1) return { ok: false, why: 'Musi zostać karta do odrzucenia' };
    return { ok: true, value, metas };
  };
  Game.prototype.lay = function (p, groups) {
    const chk = this.canLay(p, groups);
    if (!chk.ok) return chk;
    const hand = this.hands[p];
    chk.metas.forEach(m => {
      m.cards.forEach(c => hand.splice(hand.indexOf(c), 1));
      const meld = Object.assign({ owner: p }, m);
      this.melds.push(meld);
      this._ev({ t: 'meld', p, meld: this.melds.length - 1 });
    });
    if (!this.opened[p]) { this.opened[p] = true; this._ev({ t: 'open', p, value: chk.value }); }
    this.laidThisTurn += chk.value;
    return chk;
  };
  Game.prototype.canAdd = function (p, cards, mi) {
    const m = this.melds[mi];
    if (!m || this.turn !== p || this.phase !== 'play' || !this.opened[p]) return null;
    if (!cards.every(c => this.hands[p].includes(c))) return null;
    if (this.hands[p].length - cards.length < 1) return null;
    return analyze(m.cards.concat(cards));
  };
  Game.prototype.add = function (p, cards, mi) {
    const a = this.canAdd(p, cards, mi);
    if (!a) return false;
    cards.forEach(c => this.hands[p].splice(this.hands[p].indexOf(c), 1));
    Object.assign(this.melds[mi], a);
    this._ev({ t: 'add', p, meld: mi, cards: cards.slice() });
    return true;
  };
  // wymiana jokera: prawdziwa karta z ręki za jokera z układu
  Game.prototype.canSwap = function (p, card, mi) {
    const m = this.melds[mi];
    if (!m || this.turn !== p || this.phase !== 'play' || !this.opened[p] || isJ(card) || !this.hands[p].includes(card)) return -1;
    for (let i = 0; i < m.cards.length; i++) {
      if (!isJ(m.cards[i])) continue;
      const trial = m.cards.slice(); trial[i] = card;
      const a = analyze(trial);
      if (a && a.type === m.type) return i;
    }
    return -1;
  };
  Game.prototype.swap = function (p, card, mi) {
    const i = this.canSwap(p, card, mi);
    if (i < 0) return false;
    const m = this.melds[mi], joker = m.cards[i];
    const trial = m.cards.slice(); trial[i] = card;
    Object.assign(m, analyze(trial));
    const hand = this.hands[p];
    hand.splice(hand.indexOf(card), 1);
    hand.push(joker);
    this._ev({ t: 'swap', p, meld: mi, card, joker });
    return true;
  };

  // ------------------------------------------------------------ Odrzucenie i koniec rundy
  Game.prototype.canDiscard = function (p, c) {
    if (this.turn !== p || this.phase !== 'play' || !this.hands[p].includes(c)) return false;
    if (c === this.took && this.hands[p].length > 1) return false; // karty ze stosu nie odrzuca się od razu
    return true;
  };
  Game.prototype.discardCard = function (p, c) {
    if (!this.canDiscard(p, c)) return false;
    const hand = this.hands[p];
    hand.splice(hand.indexOf(c), 1);
    this.discard.push(c);
    this._ev({ t: 'discard', p, c });
    if (!hand.length) { this._endRound(p); return true; }
    this.took = null; this.laidThisTurn = 0;
    this.turn = (p + 1) % this.players.length;
    this.phase = 'draw';
    this._ev({ t: 'turn', p: this.turn });
    return true;
  };
  Game.prototype.penalty = function (p) {
    const v = this.hands[p].reduce((a, c) => a + handValue(c), 0);
    return this.opened[p] ? v : v * 2;
  };
  Game.prototype._endRound = function (w) {
    const pen = this.players.map((_, p) => (p === w ? 0 : this.penalty(p)));
    pen.forEach((v, p) => { this.scores[p] += v; });
    this.result = { winner: w, pen };
    this.phase = 'done';
    this._ev({ t: 'roundEnd', p: w });
    if (Math.max(...this.scores) >= this.limit) {
      const best = Math.min(...this.scores);
      this.winner = this.scores.indexOf(best);
    }
  };

  // ------------------------------------------------------------ Bot
  // znajduje rozłączne układy w ręce (najpierw naturalne, potem z jokerami)
  function findMelds(hand) {
    const melds = [], used = new Set();
    const free = () => hand.filter(c => !used.has(c));
    const take = arr => { arr.forEach(c => used.add(c)); melds.push(arr); };
    // sekwensy naturalne
    for (let s = 0; s < 4; s++) {
      for (const aceLow of [false, true]) {
        const cs = free().filter(c => !isJ(c) && c.s === s);
        const byR = new Map();
        cs.forEach(c => { const r = c.r === 14 && aceLow ? 1 : c.r; if (!byR.has(r)) byR.set(r, c); });
        let run = [];
        const flush = () => { if (run.length >= 3) take(run.slice()); run = []; };
        for (let r = aceLow ? 1 : 2; r <= (aceLow ? 13 : 14); r++) {
          if (byR.has(r) && !used.has(byR.get(r))) run.push(byR.get(r)); else flush();
        }
        flush();
      }
    }
    // grupy naturalne
    for (let r = 2; r <= 14; r++) {
      const cs = free().filter(c => !isJ(c) && c.r === r);
      const bySuit = new Map(); cs.forEach(c => { if (!bySuit.has(c.s)) bySuit.set(c.s, c); });
      if (bySuit.size >= 3) take([...bySuit.values()].slice(0, 4));
    }
    // z jokerem: para tej samej figury albo dwie bliskie karty w kolorze
    let jokers = free().filter(isJ);
    for (let r = 14; r >= 2 && jokers.length; r--) {
      const cs = free().filter(c => !isJ(c) && c.r === r);
      const bySuit = new Map(); cs.forEach(c => { if (!bySuit.has(c.s)) bySuit.set(c.s, c); });
      if (bySuit.size === 2) { const j = jokers.pop(); take([...bySuit.values(), j]); }
    }
    for (let s = 0; s < 4 && jokers.length; s++) {
      const cs = free().filter(c => !isJ(c) && c.s === s).sort((a, b) => a.r - b.r);
      for (let i = 0; i + 1 < cs.length && jokers.length; i++) {
        if (used.has(cs[i]) || used.has(cs[i + 1])) continue;
        const gap = cs[i + 1].r - cs[i].r;
        if (gap === 1 || gap === 2) { const j = jokers.pop(); const g = [cs[i], cs[i + 1], j]; if (analyze(g)) take(g); else jokers.push(j); }
      }
    }
    return melds;
  }
  // przydatność karty (do wyboru, co odrzucić / czy brać ze stosu)
  function usefulness(hand, c) {
    if (isJ(c)) return 100;
    let u = 0;
    for (const o of hand) {
      if (o === c || isJ(o)) continue;
      if (o.r === c.r && o.s !== c.s) u += 3;
      if (o.s === c.s && Math.abs(o.r - c.r) === 1) u += 3;
      if (o.s === c.s && Math.abs(o.r - c.r) === 2) u += 1;
    }
    return u;
  }
  Game.prototype.botDraw = function (p) {
    const top = this.discard[this.discard.length - 1];
    const hand = this.hands[p];
    if (top) {
      const before = findMelds(hand).reduce((a, g) => a + g.length, 0);
      const after = findMelds(hand.concat([top])).reduce((a, g) => a + g.length, 0);
      if (isJ(top) || after > before) return this.drawDiscard(p);
    }
    return this.drawStock(p) || this.drawDiscard(p);
  };
  Game.prototype.botPlay = function (p) {
    const hand = this.hands[p];
    let groups = findMelds(hand);
    // zostaw przynajmniej jedną kartę
    while (groups.length && groups.reduce((a, g) => a + g.length, 0) >= hand.length) groups.pop();
    if (groups.length) {
      const chk = this.canLay(p, groups);
      if (chk.ok) this.lay(p, groups);
    }
    if (this.opened[p]) {
      // wymiana jokerów i dokładanie
      for (let mi = 0; mi < this.melds.length; mi++) for (const c of hand.slice()) if (hand.length > 2 && this.canSwap(p, c, mi) >= 0) this.swap(p, c, mi);
      let changed = true;
      while (changed && hand.length > 1) {
        changed = false;
        for (const c of hand.slice()) {
          if (hand.length <= 1) break;
          for (let mi = 0; mi < this.melds.length; mi++) if (this.canAdd(p, [c], mi)) { this.add(p, [c], mi); changed = true; break; }
        }
      }
      const extra = findMelds(hand).filter(g => g.length < hand.length);
      if (extra.length) { const chk = this.canLay(p, [extra[0]]); if (chk.ok) this.lay(p, [extra[0]]); }
    }
    // odrzuć najmniej przydatną, najwyżej punktowaną kartę
    const cand = hand.filter(c => this.canDiscard(p, c) && !isJ(c));
    const pool = cand.length ? cand : hand.filter(c => this.canDiscard(p, c));
    pool.sort((a, b) => usefulness(hand, a) - usefulness(hand, b) || handValue(b) - handValue(a));
    this.discardCard(p, pool[0]);
  };
  Game.prototype.botStep = function (p) { this.botDraw(p); if (this.phase === 'play') this.botPlay(p); };

  const api = { Game, analyze, findMelds, usefulness, isJ, posValue, handValue, OPEN, makeRng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RummyCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
