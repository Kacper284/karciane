// core.js — silnik Texas Hold'em No-Limit (port PokerCore z wersji Unreal).
// Działa w przeglądarce (window.PokerCore) i w Node (module.exports) — do testów.
(function (root) {
  'use strict';

  // ------------------------------------------------------------ Karty
  // Karta: { r: 2..14, s: 0..3 }  (0 trefl, 1 karo, 2 kier, 3 pik)
  const RANK_CH = '??23456789TJQKA';
  const SUIT_CH = 'cdhs';
  function cardStr(c) { return RANK_CH[c.r] + SUIT_CH[c.s]; }

  function makeRng(seed) {
    if (seed === undefined || seed === null) return Math.random;
    let a = seed >>> 0;
    return function () { // mulberry32
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function newDeck() {
    const d = [];
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s });
    return d;
  }
  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // ------------------------------------------------------------ Układy
  const CAT = { HIGH: 0, PAIR: 1, TWO_PAIR: 2, TRIPS: 3, STRAIGHT: 4, FLUSH: 5, FULL: 6, QUADS: 7, STRAIGHT_FLUSH: 8 };
  const CAT_NAME = ['Wysoka karta', 'Para', 'Dwie pary', 'Trójka', 'Strit', 'Kolor', 'Full', 'Kareta', 'Poker'];

  // Wartość układu jako liczba — większa = lepszy (kategoria + 5 kickerów po 4 bity)
  function evalFive(c0, c1, c2, c3, c4) {
    const cs = [c0, c1, c2, c3, c4];
    const counts = new Array(15).fill(0);
    let flush = true;
    for (let i = 0; i < 5; i++) {
      counts[cs[i].r]++;
      if (cs[i].s !== cs[0].s) flush = false;
    }
    const groups = [];
    for (let r = 14; r >= 2; r--) if (counts[r] > 0) groups.push([counts[r], r]);
    groups.sort((a, b) => b[0] - a[0]); // stabilne: przy równej liczności zostaje malejąco wg rangi

    let straightHigh = 0;
    if (groups.length === 5) {
      if (groups[0][1] - groups[4][1] === 4) straightHigh = groups[0][1];
      else if (groups[0][1] === 14 && groups[1][1] === 5) straightHigh = 5; // A-2-3-4-5
    }
    let cat; let kick = [0, 0, 0, 0, 0];
    if (straightHigh > 0) {
      cat = flush ? CAT.STRAIGHT_FLUSH : CAT.STRAIGHT;
      kick[0] = straightHigh;
    } else {
      for (let i = 0; i < groups.length && i < 5; i++) kick[i] = groups[i][1];
      if (groups[0][0] === 4) cat = CAT.QUADS;
      else if (groups[0][0] === 3 && groups[1][0] === 2) cat = CAT.FULL;
      else if (flush) cat = CAT.FLUSH;
      else if (groups[0][0] === 3) cat = CAT.TRIPS;
      else if (groups[0][0] === 2 && groups[1][0] === 2) cat = CAT.TWO_PAIR;
      else if (groups[0][0] === 2) cat = CAT.PAIR;
      else cat = CAT.HIGH;
    }
    let v = cat;
    for (let i = 0; i < 5; i++) v = v * 16 + kick[i];
    return v;
  }

  function evalBest(cards) {
    const n = cards.length;
    let best = -1;
    for (let a = 0; a < n; a++)
      for (let b = a + 1; b < n; b++)
        for (let c = b + 1; c < n; c++)
          for (let d = c + 1; d < n; d++)
            for (let e = d + 1; e < n; e++) {
              const v = evalFive(cards[a], cards[b], cards[c], cards[d], cards[e]);
              if (v > best) best = v;
            }
    return best;
  }

  function handCategory(v) { return Math.floor(v / Math.pow(16, 5)); }
  function handName(v) {
    const cat = handCategory(v);
    if (cat === CAT.STRAIGHT_FLUSH && Math.floor(v / Math.pow(16, 4)) % 16 === 14) return 'Poker królewski';
    return CAT_NAME[cat];
  }

  // ------------------------------------------------------------ Stół
  const STREET = { WAITING: 0, PREFLOP: 1, FLOP: 2, TURN: 3, RIVER: 4, HANDOVER: 5 };
  const STREET_NAME = ['Czekanie', 'Pre-flop', 'Flop', 'Turn', 'River', 'Koniec rozdania'];
  const ACT = { FOLD: 0, CHECK: 1, CALL: 2, RAISE: 3, POST_BLIND: 4 };

  function Table(smallBlind, bigBlind, seed) {
    this.sb = smallBlind;
    this.bb = bigBlind;
    this.rng = makeRng(seed);
    this.players = [];
    this.board = [];
    this.deck = [];
    this.street = STREET.WAITING;
    this.dealer = -1; this.sbSeat = -1; this.bbSeat = -1;
    this.current = -1;
    this.currentBet = 0;
    this.lastRaise = 0;
    this.manualBlinds = false;
    this.blindStage = 0;
    this.result = null;
    this.log = [];
  }

  Table.prototype.addPlayer = function (name, chips, isBot) {
    this.players.push({
      name, chips, isBot: !!isBot, hole: [],
      inHand: false, folded: false, allIn: false, acted: false, bet: 0, total: 0
    });
    return this.players.length - 1;
  };

  Table.prototype._next = function (from, pred) {
    const n = this.players.length;
    for (let i = 1; i <= n; i++) {
      const s = (((from + i) % n) + n) % n;
      if (pred(this.players[s])) return s;
    }
    return -1;
  };
  const canAct = p => p.inHand && !p.folded && !p.allIn;
  const contesting = p => p.inHand && !p.folded;
  const inHand = p => p.inHand;

  Table.prototype.startHand = function () {
    const withChips = this.players.filter(p => p.chips > 0).length;
    if (withChips < 2) { this.street = STREET.WAITING; return false; }
    for (const p of this.players) {
      p.inHand = p.chips > 0; p.folded = false; p.allIn = false; p.acted = false;
      p.bet = 0; p.total = 0; p.hole = [];
    }
    this.board = []; this.log = []; this.result = null; this.blindStage = 0;
    this.dealer = this._next(this.dealer, inHand);
    if (withChips === 2) { this.sbSeat = this.dealer; this.bbSeat = this._next(this.dealer, inHand); }
    else { this.sbSeat = this._next(this.dealer, inHand); this.bbSeat = this._next(this.sbSeat, inHand); }

    this.deck = shuffle(newDeck(), this.rng);
    for (let round = 0; round < 2; round++) {
      let s = this.sbSeat;
      for (let i = 0; i < withChips; i++) { this.players[s].hole.push(this.deck.pop()); s = this._next(s, inHand); }
    }
    this.street = STREET.PREFLOP;
    this.currentBet = 0;
    this.lastRaise = this.bb;
    if (this.manualBlinds) { this.blindStage = 1; this.current = this.sbSeat; return true; }
    this._postBlind(this.sbSeat, this.sb);
    this._postBlind(this.bbSeat, this.bb);
    this.current = this.bbSeat;
    this._advance();
    return true;
  };

  Table.prototype._put = function (seat, amount) {
    const p = this.players[seat];
    amount = Math.min(amount, p.chips);
    p.chips -= amount; p.bet += amount; p.total += amount;
    if (p.chips === 0) p.allIn = true;
    return amount;
  };
  Table.prototype._postBlind = function (seat, amount) {
    const put = this._put(seat, amount);
    this.currentBet = Math.max(this.currentBet, this.players[seat].bet);
    return put;
  };
  Table.prototype.potTotal = function () { return this.players.reduce((a, p) => a + p.total, 0); };
  Table.prototype._countContesting = function () { return this.players.filter(contesting).length; };
  Table.prototype._countCanAct = function () { return this.players.filter(canAct).length; };

  Table.prototype._streetComplete = function () {
    let maxBet = 0;
    for (const p of this.players) if (contesting(p)) maxBet = Math.max(maxBet, p.bet);
    const n = this._countCanAct();
    if (n === 0) return true;
    if (n === 1) { const p = this.players.find(canAct); return p.bet >= maxBet; }
    for (const p of this.players) if (canAct(p) && (!p.acted || p.bet < this.currentBet)) return false;
    return true;
  };

  Table.prototype._advance = function () {
    if (this._countContesting() === 1) { this._finish(false); return; }
    if (this._streetComplete()) {
      if (this._countCanAct() <= 1) this._runOut();
      else if (this.street === STREET.RIVER) this._finish(true);
      else this._nextStreet();
      return;
    }
    const bet = this.currentBet;
    this.current = this._next(this.current, p => canAct(p) && (!p.acted || p.bet < bet));
  };

  Table.prototype._nextStreet = function () {
    for (const p of this.players) { p.bet = 0; p.acted = false; }
    this.currentBet = 0; this.lastRaise = this.bb;
    this.deck.pop(); // spalona
    if (this.street === STREET.PREFLOP) { this.board.push(this.deck.pop(), this.deck.pop(), this.deck.pop()); this.street = STREET.FLOP; }
    else { this.board.push(this.deck.pop()); this.street = this.street === STREET.FLOP ? STREET.TURN : STREET.RIVER; }
    this.current = this._next(this.dealer, canAct);
  };

  Table.prototype._runOut = function () {
    for (const p of this.players) p.bet = 0;
    while (this.board.length < 5) {
      this.deck.pop();
      if (this.board.length === 0) this.board.push(this.deck.pop(), this.deck.pop(), this.deck.pop());
      else this.board.push(this.deck.pop());
    }
    this.street = STREET.RIVER;
    this._finish(true);
  };

  Table.prototype._finish = function (showdown) {
    const n = this.players.length;
    const res = { showdown, pots: [], won: new Array(n).fill(0), hands: new Array(n).fill(-1) };
    if (!showdown) {
      const amount = this.potTotal();
      const w = this.players.findIndex(contesting);
      res.pots.push({ amount, winners: [w], payouts: [amount] });
      res.won[w] += amount;
    } else {
      for (let s = 0; s < n; s++) {
        const p = this.players[s];
        if (contesting(p)) res.hands[s] = evalBest(this.board.concat(p.hole));
      }
      const levels = [...new Set(this.players.filter(p => contesting(p) && p.total > 0).map(p => p.total))].sort((a, b) => a - b);
      let prev = 0;
      levels.forEach((level, li) => {
        const pot = { amount: 0, winners: [], payouts: [] };
        for (const p of this.players) {
          const part = Math.min(p.total, level) - Math.min(p.total, prev);
          if (part > 0) pot.amount += part;
        }
        if (li === levels.length - 1) for (const p of this.players) if (p.total > level) pot.amount += p.total - level;
        let best = -1;
        for (let i = 1; i <= n; i++) {
          const s = (this.dealer + i) % n;
          const p = this.players[s];
          if (!contesting(p) || p.total < level) continue;
          const v = res.hands[s];
          if (v > best) { best = v; pot.winners = [s]; }
          else if (v === best) pot.winners.push(s);
        }
        const k = pot.winners.length;
        const share = Math.floor(pot.amount / k);
        let rem = pot.amount % k;
        for (const s of pot.winners) {
          let pay = share; if (rem > 0) { pay++; rem--; }
          pot.payouts.push(pay); res.won[s] += pay;
        }
        res.pots.push(pot);
        prev = level;
      });
    }
    for (let s = 0; s < n; s++) this.players[s].chips += res.won[s];
    this.result = res;
    this.street = STREET.HANDOVER;
    this.current = -1;
  };

  Table.prototype.legal = function () {
    const L = { fold: false, check: false, call: false, callAmount: 0, raise: false, minRaiseTo: 0, maxRaiseTo: 0,
      postBlind: false, blindAmount: 0, bigBlind: false };
    if (this.current < 0 || this.street === STREET.HANDOVER || this.street === STREET.WAITING) return L;
    const p = this.players[this.current];
    if (this.blindStage > 0) {
      L.postBlind = true; L.bigBlind = this.blindStage === 2;
      L.blindAmount = Math.min(L.bigBlind ? this.bb : this.sb, p.chips);
      return L;
    }
    const toCall = this.currentBet - p.bet;
    L.fold = true;
    L.check = toCall <= 0;
    L.call = toCall > 0;
    L.callAmount = Math.max(0, Math.min(toCall, p.chips));
    let others = 0;
    this.players.forEach((q, s) => { if (s !== this.current && canAct(q)) others++; });
    L.maxRaiseTo = p.bet + p.chips;
    L.raise = L.maxRaiseTo > this.currentBet && !p.acted && others > 0;
    L.minRaiseTo = Math.min(this.currentBet + this.lastRaise, L.maxRaiseTo);
    if (!L.raise) { L.minRaiseTo = 0; L.maxRaiseTo = 0; }
    return L;
  };

  // Zwraca wpis do dziennika albo null, gdy ruch niedozwolony
  Table.prototype.act = function (action, raiseTo) {
    if (this.current < 0 || this.street === STREET.HANDOVER || this.street === STREET.WAITING) return null;
    const L = this.legal();
    const seat = this.current;
    const p = this.players[seat];
    const entry = { seat, action, amount: 0, allIn: false, bigBlind: false };

    if (this.blindStage > 0 || action === ACT.POST_BLIND) {
      if (this.blindStage === 0 || action !== ACT.POST_BLIND) return null;
      const small = this.blindStage === 1;
      entry.amount = this._postBlind(seat, small ? this.sb : this.bb);
      entry.allIn = p.allIn; entry.bigBlind = !small;
      this.log.push(entry);
      if (small) { this.blindStage = 2; this.current = this.bbSeat; return entry; }
      this.blindStage = 0; this.current = this.bbSeat; this._advance();
      return entry;
    }
    switch (action) {
      case ACT.FOLD: if (!L.fold) return null; p.folded = true; break;
      case ACT.CHECK: if (!L.check) return null; break;
      case ACT.CALL: if (!L.call) return null; entry.amount = this._put(seat, L.callAmount); break;
      case ACT.RAISE: {
        if (!L.raise) return null;
        if (raiseTo >= L.maxRaiseTo) raiseTo = L.maxRaiseTo;
        if (raiseTo < L.minRaiseTo) return null;
        const inc = raiseTo - this.currentBet;
        this._put(seat, raiseTo - p.bet);
        if (inc >= this.lastRaise) {
          this.lastRaise = inc;
          this.players.forEach((q, s) => { if (s !== seat) q.acted = false; });
        }
        this.currentBet = raiseTo;
        entry.amount = raiseTo;
        break;
      }
      default: return null;
    }
    p.acted = true;
    entry.allIn = p.allIn;
    this.log.push(entry);
    this._advance();
    return entry;
  };

  // ------------------------------------------------------------ Bot
  Table.prototype.equity = function (seat, sims) {
    const known = this.board.concat(this.players[seat].hole);
    const remaining = newDeck().filter(c => !known.some(k => k.r === c.r && k.s === c.s));
    let opp = 0;
    this.players.forEach((p, s) => { if (s !== seat && contesting(p)) opp++; });
    if (opp === 0) return 1;
    const missing = 5 - this.board.length;
    const need = opp * 2 + missing;
    let score = 0;
    for (let sim = 0; sim < sims; sim++) {
      for (let i = 0; i < need; i++) {
        const j = i + Math.floor(this.rng() * (remaining.length - i));
        const t = remaining[i]; remaining[i] = remaining[j]; remaining[j] = t;
      }
      const full = this.board.slice();
      for (let i = 0; i < missing; i++) full.push(remaining[opp * 2 + i]);
      const mine = evalBest(full.concat(this.players[seat].hole));
      let lost = false, ties = 0;
      for (let o = 0; o < opp && !lost; o++) {
        const v = evalBest(full.concat([remaining[o * 2], remaining[o * 2 + 1]]));
        if (v > mine) lost = true; else if (v === mine) ties++;
      }
      if (!lost) score += 1 / (1 + ties);
    }
    return score / sims;
  };

  Table.prototype.botDecide = function (sims) {
    if (this.blindStage > 0) return { action: ACT.POST_BLIND, raiseTo: 0 };
    const L = this.legal();
    const seat = this.current;
    let opp = 0;
    this.players.forEach((p, s) => { if (s !== seat && contesting(p)) opp++; });
    const eq = this.equity(seat, sims || 250);
    const fair = 1 / (opp + 1);
    const strong = fair + (1 - fair) * 0.4;
    const pot = this.potTotal();
    const toCall = L.callAmount;
    const odds = toCall > 0 ? toCall / (pot + toCall) : 0;
    const roll = this.rng();
    const sized = (frac) => {
      if (!L.raise) return null;
      let t = this.currentBet + Math.max(this.lastRaise, Math.floor(pot * frac));
      t = Math.min(Math.max(t, L.minRaiseTo), L.maxRaiseTo);
      return { action: ACT.RAISE, raiseTo: t };
    };
    if (eq >= strong) {
      if (eq > 0.85 && roll < 0.25 && L.raise) return { action: ACT.RAISE, raiseTo: L.maxRaiseTo };
      if (roll < 0.75) { const r = sized(0.5 + 0.5 * this.rng()); if (r) return r; }
      return { action: L.check ? ACT.CHECK : ACT.CALL, raiseTo: 0 };
    }
    if (L.check) {
      if ((eq > fair * 1.2 && roll < 0.35) || roll < 0.08) { const r = sized(0.5); if (r) return r; }
      return { action: ACT.CHECK, raiseTo: 0 };
    }
    if (eq >= odds + 0.05 || (eq >= odds - 0.05 && roll < 0.3)) return { action: ACT.CALL, raiseTo: 0 };
    return { action: ACT.FOLD, raiseTo: 0 };
  };

  const api = { Table, STREET, STREET_NAME, ACT, CAT, CAT_NAME, evalBest, evalFive, handName, handCategory, cardStr, newDeck, makeRng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PokerCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
