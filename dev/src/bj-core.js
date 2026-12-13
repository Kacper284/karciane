// bj-core.js — zasady Blackjacka (6 talii, krupier staje na 17, blackjack płaci 3:2).
// Działa w przeglądarce (window.BJCore) i w Node (module.exports) — do testów.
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

  // Karta: { r: 2..14, s: 0..3 }, J=11 Q=12 K=13 A=14
  function Shoe(decks, seed) {
    this.decks = decks || 6;
    this.rng = makeRng(seed);
    this.shuffle();
  }
  Shoe.prototype.shuffle = function () {
    const c = [];
    for (let d = 0; d < this.decks; d++)
      for (let s = 0; s < 4; s++)
        for (let r = 2; r <= 14; r++) c.push({ r, s });
    for (let i = c.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const t = c[i]; c[i] = c[j]; c[j] = t;
    }
    this.cards = c;
    this.cut = Math.floor(c.length * 0.25); // tasowanie po zejściu do 25%
  };
  Shoe.prototype.draw = function () { return this.cards.pop(); };
  Shoe.prototype.needsShuffle = function () { return this.cards.length < this.cut; };

  const cardValue = c => (c.r === 14 ? 11 : c.r >= 10 ? 10 : c.r);

  function handValue(cards) {
    let total = 0, aces = 0;
    for (const c of cards) { total += cardValue(c); if (c.r === 14) aces++; }
    while (total > 21 && aces > 0) { total -= 10; aces--; }
    return { total, soft: aces > 0 && total <= 21 };
  }
  const isBlackjack = (cards, fromSplit) => !fromSplit && cards.length === 2 && handValue(cards).total === 21;
  const isBust = cards => handValue(cards).total > 21;

  function canSplit(hand, balance, nHands) {
    return hand.cards.length === 2 && cardValue(hand.cards[0]) === cardValue(hand.cards[1]) &&
      balance >= hand.bet && nHands < 4 && !hand.splitAces;
  }
  function canDouble(hand, balance) {
    return hand.cards.length === 2 && balance >= hand.bet && !hand.splitAces;
  }
  const dealerShouldHit = cards => handValue(cards).total < 17;
  // Krupier sprawdza zakrytą kartę, gdy odkryta to as albo dziesiątka
  const dealerPeeks = up => cardValue(up) >= 10;

  // Rozliczenie ręki: zwraca wynik i kwotę zwracaną graczowi (razem ze stawką)
  function settle(hand, dealerCards) {
    const bet = hand.bet;
    if (isBust(hand.cards)) return { result: 'bust', payout: 0 };
    const pBJ = isBlackjack(hand.cards, hand.fromSplit);
    const dBJ = isBlackjack(dealerCards, false);
    if (pBJ && dBJ) return { result: 'push', payout: bet };
    if (pBJ) return { result: 'bj', payout: bet + Math.floor(bet * 1.5) };
    if (dBJ) return { result: 'lose', payout: 0 };
    const p = handValue(hand.cards).total, d = handValue(dealerCards).total;
    if (d > 21 || p > d) return { result: 'win', payout: bet * 2 };
    if (p === d) return { result: 'push', payout: bet };
    return { result: 'lose', payout: 0 };
  }

  const api = { makeRng, Shoe, cardValue, handValue, isBlackjack, isBust, canSplit, canDouble, dealerShouldHit, dealerPeeks, settle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.BJCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
