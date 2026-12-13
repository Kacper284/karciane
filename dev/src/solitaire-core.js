// solitaire-core.js — Pasjans Klondike (dobieranie po 1 albo po 3 karty).
// Działa w przeglądarce (window.SolCore) i w Node (module.exports).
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
  // Karta {r: 2..14, s: 0..3}; w pasjansie as ma wartość 1
  const val = c => (c.r === 14 ? 1 : c.r);
  const red = c => c.s === 1 || c.s === 2;

  function Klondike(seed, draw3) {
    const rng = makeRng(seed);
    const d = [];
    for (let s = 0; s < 4; s++) for (let r = 2; r <= 14; r++) d.push({ r, s });
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = d[i]; d[i] = d[j]; d[j] = t; }
    this.draw3 = !!draw3;
    this.tab = [];
    for (let i = 0; i < 7; i++) {
      const col = [];
      for (let k = 0; k <= i; k++) col.push({ c: d.pop(), up: k === i });
      this.tab.push(col);
    }
    this.stock = d;          // wierzch = ostatni element
    this.waste = [];          // wierzch = ostatni element
    this.found = [[], [], [], []]; // stos według koloru karty
    this.moves = 0;
    this.history = [];
  }

  Klondike.prototype.snapshot = function () {
    return {
      stock: this.stock.slice(), waste: this.waste.slice(), found: this.found.map(f => f.slice()),
      tab: this.tab.map(col => col.map(x => ({ c: x.c, up: x.up }))), moves: this.moves,
    };
  };
  Klondike.prototype.restore = function (s) {
    this.stock = s.stock.slice(); this.waste = s.waste.slice(); this.found = s.found.map(f => f.slice());
    this.tab = s.tab.map(col => col.map(x => ({ c: x.c, up: x.up }))); this.moves = s.moves;
  };
  Klondike.prototype._save = function () { this.history.push(this.snapshot()); if (this.history.length > 300) this.history.shift(); };
  Klondike.prototype.undo = function () { const s = this.history.pop(); if (!s) return false; this.restore(s); return true; };
  Klondike.prototype.total = function () {
    return this.stock.length + this.waste.length + this.found.reduce((a, f) => a + f.length, 0) + this.tab.reduce((a, c) => a + c.length, 0);
  };

  // dobieranie z talii (pusta talia = przełożenie odkrytych z powrotem)
  Klondike.prototype.drawStock = function () {
    if (!this.stock.length && !this.waste.length) return false;
    this._save();
    if (!this.stock.length) { this.stock = this.waste.reverse(); this.waste = []; }
    else { const n = this.draw3 ? 3 : 1; for (let i = 0; i < n && this.stock.length; i++) this.waste.push(this.stock.pop()); }
    this.moves++;
    return true;
  };

  Klondike.prototype.canFound = function (c) { return this.found[c.s].length === val(c) - 1; };
  Klondike.prototype.canTab = function (c, col) {
    const t = this.tab[col];
    if (!t.length) return val(c) === 13;
    const top = t[t.length - 1];
    return top.up && red(top.c) !== red(c) && val(top.c) === val(c) + 1;
  };
  // karty, które przenosimy ze źródła; src: {type:'waste'} | {type:'found', s} | {type:'tab', col, idx}
  Klondike.prototype.cardsAt = function (src) {
    if (src.type === 'waste') return this.waste.length ? [this.waste[this.waste.length - 1]] : [];
    if (src.type === 'found') { const f = this.found[src.s]; return f.length ? [f[f.length - 1]] : []; }
    const col = this.tab[src.col];
    if (src.idx < 0 || src.idx >= col.length || !col[src.idx].up) return [];
    return col.slice(src.idx).map(x => x.c);
  };
  // dst: {type:'found'} | {type:'tab', col}
  Klondike.prototype.canMove = function (src, dst) {
    const cards = this.cardsAt(src);
    if (!cards.length) return false;
    if (dst.type === 'found') return cards.length === 1 && src.type !== 'found' && this.canFound(cards[0]);
    if (src.type === 'tab' && src.col === dst.col) return false;
    return this.canTab(cards[0], dst.col);
  };
  // wykonuje ruch; zwraca {flipped: karta odkryta w kolumnie źródłowej | null} albo null
  Klondike.prototype.move = function (src, dst) {
    if (!this.canMove(src, dst)) return null;
    this._save();
    const cards = this.cardsAt(src);
    if (src.type === 'waste') this.waste.pop();
    else if (src.type === 'found') this.found[src.s].pop();
    else this.tab[src.col].splice(src.idx);
    if (dst.type === 'found') this.found[cards[0].s].push(cards[0]);
    else cards.forEach(c => this.tab[dst.col].push({ c, up: true }));
    let flipped = null;
    if (src.type === 'tab') {
      const col = this.tab[src.col];
      if (col.length && !col[col.length - 1].up) { col[col.length - 1].up = true; flipped = col[col.length - 1].c; }
    }
    this.moves++;
    return { flipped, cards };
  };
  // najlepszy cel dla kliknięcia: stos końcowy, potem kolumna (niepusta przed pustą)
  Klondike.prototype.bestTarget = function (src) {
    const cards = this.cardsAt(src);
    if (!cards.length) return null;
    if (cards.length === 1 && src.type !== 'found' && this.canFound(cards[0])) return { type: 'found' };
    let empty = null;
    for (let k = 0; k < 7; k++) {
      const col = (src.type === 'tab' ? (src.col + 1 + k) : k) % 7;
      if (!this.canMove(src, { type: 'tab', col })) continue;
      if (!this.tab[col].length) {
        // nie przenoś króla z dołu kolumny na pustą kolumnę (bez sensu)
        if (src.type === 'tab' && src.idx === 0) continue;
        if (empty === null) empty = col;
        continue;
      }
      return { type: 'tab', col };
    }
    return empty !== null ? { type: 'tab', col: empty } : null;
  };
  Klondike.prototype.isWon = function () { return this.found.every(f => f.length === 13); };
  Klondike.prototype.canAutoFinish = function () {
    return !this.isWon() && !this.stock.length && !this.waste.length && this.tab.every(col => col.every(x => x.up));
  };
  // następny ruch auto-dokończenia (z kolumn na stosy końcowe)
  Klondike.prototype.autoStep = function () {
    let best = null;
    for (let col = 0; col < 7; col++) {
      const t = this.tab[col]; if (!t.length) continue;
      const c = t[t.length - 1].c;
      if (this.canFound(c) && (!best || val(c) < best.v)) best = { v: val(c), src: { type: 'tab', col, idx: t.length - 1 } };
    }
    return best ? this.move(best.src, { type: 'found' }) && best.src : null;
  };
  // podpowiedź: sensowny ruch albo null
  Klondike.prototype.hint = function () {
    if (this.waste.length && this.bestTarget({ type: 'waste' })) return { src: { type: 'waste' }, dst: this.bestTarget({ type: 'waste' }) };
    for (let col = 0; col < 7; col++) {
      const t = this.tab[col]; if (!t.length) continue;
      if (this.canFound(t[t.length - 1].c)) return { src: { type: 'tab', col, idx: t.length - 1 }, dst: { type: 'found' } };
    }
    for (let col = 0; col < 7; col++) {
      const t = this.tab[col];
      const idx = t.findIndex(x => x.up);
      if (idx < 0) continue;
      const src = { type: 'tab', col, idx };
      if (idx === 0 && val(t[0].c) === 13) continue;
      for (let d = 0; d < 7; d++) if (d !== col && this.tab[d].length && this.canMove(src, { type: 'tab', col: d })) return { src, dst: { type: 'tab', col: d } };
      if (idx > 0) for (let d = 0; d < 7; d++) if (!this.tab[d].length && this.canMove(src, { type: 'tab', col: d })) return { src, dst: { type: 'tab', col: d } };
    }
    if (this.stock.length || this.waste.length) return { src: { type: 'stock' } };
    return null;
  };

  const api = { Klondike, val, red, makeRng };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SolCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
