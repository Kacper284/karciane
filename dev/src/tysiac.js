// tysiac.js — interfejs Tysiąca (ty + 2 boty).
(function () {
  'use strict';
  const UI = window.CardUI, T = window.ThousandCore, Snd = window.Snd;
  const { h } = UI;
  const G = { g: null, name: 'Gracz', els: new Map(), fans: [], seed: undefined, resolve: null, busy: false, musikEls: [], trickEls: [], target: 1000 };
  window.TysiacGame = G;
  UI.game = G;
  const BOTS = ['Marek', 'Ania'];
  const SUIT_NAME = ['trefl', 'karo', 'kier', 'pik'];
  let seats = [], scoreBox;

  function layout(portrait, vw, vh) {
    if (!portrait) return { W: 1600, H: 900, cx: 760, cy: 380, rx: 560, ry: 250, cwHand: 96, cwTrick: 96, cwMusik: 84, cwBot: 44,
      seats: [null, [190, 420], [1330, 420]], fans: [null, [190, 318], [1330, 318]], trick: [[760, 470], [640, 360], [880, 360]],
      musik: [760, 380], status: [760, 575], handY: 765, handX: 640, handW: 820, logo: [760, 250] };
    const W = 560, H = Math.round(Math.min(1300, Math.max(900, W * vh / vw)));
    const cy = Math.round(H * 0.42);
    return { W, H, cx: 280, cy, rx: 262, ry: Math.round(H * 0.3), cwHand: 64, cwTrick: 68, cwMusik: 60, cwBot: 32,
      seats: [null, [76, Math.round(H * 0.33)], [484, Math.round(H * 0.33)]], fans: [null, [76, Math.round(H * 0.33) - 72], [484, Math.round(H * 0.33) - 72]],
      trick: [[280, cy + 80], [200, cy], [360, cy]], musik: [280, cy], status: [280, cy + 175], handY: Math.round(H * 0.68), handX: 280, handW: 530, logo: [280, Math.round(H * 0.24)] };
  }
  function onRelayout(L) {
    seats.forEach((s, i) => { if (s && i > 0) UI.at(s, L.seats[i][0], L.seats[i][1]); });
    if (seats[0]) seats[0].style.top = L.portrait ? (L.H - 290) + 'px' : '';
    if (G.status) UI.at(G.status, L.status[0], L.status[1]);
    if (G.g) { renderFans(); layoutHand(false); placeMusik(); placeTrick(); }
  }

  // ------------------------------------------------------------ Elementy
  function buildSeats() {
    seats.forEach(s => s && s.remove());
    seats = [UI.seat(G.name, 0, true), UI.seat(BOTS[0], 1), UI.seat(BOTS[1], 2)];
    seats[0].id = 'me';
    UI.ui.append(seats[0]);
    UI.mid.append(seats[1], seats[2]);
    G.status = h('div', 'status'); UI.mid.append(G.status);
    if (!scoreBox) { scoreBox = h('div'); scoreBox.id = 'scores'; UI.ui.append(scoreBox); }
    UI.relayout();
  }
  function renderScores() {
    const g = G.g;
    scoreBox.innerHTML = '';
    scoreBox.append(h('div', 'sh', `Wyniki (do ${G.target})`));
    const names = [G.name, BOTS[0], BOTS[1]];
    names.forEach((n, p) => {
      const row = h('div', 'srow');
      const now = g.phase === 'play' || g.phase === 'done' ? g.cardPoints(p) + g.meld[p] : null;
      row.append(h('span', '', (g.declarer === p && g.phase !== 'bid' ? '★ ' : '') + n), h('b', '', String(g.scores[p])));
      if (now !== null) row.append(h('small', '', `+${now} w rozd.`));
      if (g.scores[p] >= 800) row.classList.add('hot');
      scoreBox.append(row);
    });
    const info = [];
    if (g.phase === 'bid') info.push(`Licytacja: ${g.bid.value} (${names[g.bid.player]})`);
    else if (g.declarer !== undefined) info.push(`Gra: ${names[g.declarer]} za ${g.bid.value}`);
    if (g.trump !== null && g.trump !== undefined) info.push(`Atut: ${UI.SUITS[g.trump]} ${SUIT_NAME[g.trump]}`);
    info.forEach(t => scoreBox.append(h('div', 'sinfo', t)));
    for (let p = 1; p < 3; p++) {
      const n = g.hands[p].length;
      seats[p].querySelector('.count').textContent = `${n} ${UI.plural(n, 'karta', 'karty', 'kart')}`;
    }
    seats[0].querySelector('.count').textContent = `Wynik: ${g.scores[0]}`;
  }
  function renderStatus() {
    const g = G.g;
    G.status.innerHTML = '';
    if (g.trump !== null && g.trump !== undefined) G.status.append(h('div', 'st suit' + (g.trump === 1 || g.trump === 2 ? ' red' : ''), `Atut: ${UI.SUITS[g.trump]}`));
  }
  function renderFans() {
    const L = UI.L, g = G.g;
    G.fans.forEach(f => f && f.remove()); G.fans = [];
    for (let p = 1; p < 3; p++) {
      const f = h('div', 'layer');
      const n = g.hands[p].length, cw = L.cwBot;
      const spread = Math.min(cw * 0.34, (L.portrait ? 110 : 170) / Math.max(1, n));
      for (let k = 0; k < n; k++) {
        const c = UI.makeCard(null, cw), off = k - (n - 1) / 2;
        c.style.transform = UI.tf(L.fans[p][0] + off * spread, L.fans[p][1] + Math.abs(off) * 1.5, off * 5, 1, cw);
        f.append(c);
      }
      UI.cards.prepend(f); G.fans[p] = f;
    }
  }
  function sortHand() {
    const order = { 14: 6, 10: 5, 13: 4, 12: 3, 11: 2, 9: 1 };
    G.g.hands[0].sort((a, b) => a.s - b.s || order[b.r] - order[a.r]);
  }
  function handPos(k, n) {
    const L = UI.L, cw = L.cwHand;
    const spacing = Math.min(cw * 0.8, (L.handW - cw) / Math.max(1, n - 1));
    const off = k - (n - 1) / 2;
    return { x: L.handX + off * spacing, y: L.handY + off * off * 0.6, rot: off * 1.8 };
  }
  function elFor(c) {
    let el = G.els.get(c);
    if (!el) {
      el = UI.makeCard(c, UI.L.cwHand, true); el.classList.add('mine');
      el.onclick = () => onCard(c, el);
      UI.cards.append(el); G.els.set(c, el);
    }
    return el;
  }
  function layoutHand(animate) {
    const hand = G.g.hands[0], cw = UI.L.cwHand, moves = [];
    hand.forEach((c, k) => {
      const el = elFor(c);
      el.style.setProperty('--cw', cw + 'px');
      el.style.zIndex = 10 + k;
      const p = handPos(k, hand.length), t = UI.tf(p.x, p.y, p.rot, 1, cw);
      if (animate) moves.push(UI.tween(el, t, 300)); else el.style.transform = t;
    });
    return Promise.all(moves);
  }
  function mark(list) {
    G.g.hands[0].forEach(c => {
      const el = G.els.get(c); if (!el) return;
      const can = list ? list.includes(c) : false;
      el.classList.toggle('can', !!list && can);
      el.classList.toggle('no', !!list && !can);
    });
  }
  function musikPos(i) { const L = UI.L, cw = L.cwMusik; return [L.musik[0] + (i - 1) * cw * 1.05, L.musik[1]]; }
  function placeMusik() { G.musikEls.forEach((el, i) => { const [x, y] = musikPos(i); el.style.transform = UI.tf(x, y, 0, 1, UI.L.cwMusik); }); }
  function placeTrick() { G.trickEls.forEach(o => { const [x, y] = UI.L.trick[o.p]; o.el.style.transform = UI.tf(x, y, o.rot, 1, UI.L.cwTrick); }); }
  function seatPoint(p) {
    if (p === 0) return [UI.L.handX, UI.L.handY];
    return UI.L.fans[p];
  }
  function say(p, text, color) {
    const [x, y] = p === 0 ? [UI.L.handX, UI.L.handY - UI.L.cwHand * 1.05] : [UI.L.seats[p][0], UI.L.seats[p][1] - 66];
    UI.bubble(x, y, text, color);
    if (p > 0) UI.setPill(seats[p], text, color);
  }

  // ------------------------------------------------------------ Przebieg gry
  function start(name) {
    G.name = name;
    UI.hudButton('Zasady', () => UI.rulesPanel('Zasady Tysiąca', [
      ['Cel', `Pierwszy, kto zdobędzie ${G.target} punktów, wygrywa.`],
      ['Karty', '24 karty: A (11 pkt), 10 (10), K (4), Q (3), J (2), 9 (0). W rozdaniu jest 120 punktów.'],
      ['Licytacja', 'Gracz po rozdającym musi dać 100. Potem podbijacie o 10 albo pasujecie. Powyżej 120 można licytować tylko mając meldunek.'],
      ['Musik', 'Zwycięzca licytacji bierze 3 karty z musiku i oddaje po jednej każdemu przeciwnikowi. Może jeszcze podnieść swoją grę.'],
      ['Lewy', 'Trzeba dołożyć do koloru i przebić, jeśli się da. Bez koloru trzeba dać atut. Lewę bierze najwyższy atut albo najwyższa karta koloru.'],
      ['Meldunek', 'Para K+Q w kolorze: ♥ 100, ♦ 80, ♣ 60, ♠ 40. Melduje się, wychodząc K albo Q (nie w pierwszej lewie) — ten kolor staje się atutem.'],
      ['Wynik', 'Grający dostaje swoją grę, jeśli ją ugrał, albo traci tyle samo. Pozostali dostają swoje punkty zaokrąglone do 10.'],
      ['Uproszczenia', 'Gramy bez „beczki” i bez bomb.'],
    ]));
    buildSeats();
    newGame();
  }
  function newGame() {
    UI.overlay.innerHTML = '';
    G.g = new T.Game([G.name, BOTS[0], BOTS[1]], G.seed, G.target);
    nextDeal();
  }
  async function nextDeal() {
    const g = G.g, L = UI.L;
    G.els.forEach(el => el.remove()); G.els.clear();
    G.musikEls.forEach(e => e.remove()); G.musikEls = [];
    G.trickEls.forEach(o => o.el.remove()); G.trickEls = [];
    seats.forEach(s => { UI.setPill(s, '', ''); s.classList.remove('turn', 'winner'); });
    g.newDeal();
    sortHand();
    renderScores(); renderStatus();
    UI.hudSub.textContent = `Rozdanie ${g.deals} · rozdaje ${[G.name, ...BOTS][g.dealer]}`;
    // rozdanie
    G.busy = true;
    Snd.play('shuffle');
    UI.flash(`ROZDANIE ${g.deals}`, '#ffd24d', 'rgba(255,190,60,.9)', 1100);
    G.fans = [];
    const hidden = g.hands[0].slice();
    g.hands[0].forEach(c => { const el = elFor(c); el.classList.remove('up'); el.style.transform = UI.tf(L.musik[0], L.musik[1], 0, 0.7, L.cwHand); });
    const saved = [g.hands[1].slice(), g.hands[2].slice()];
    g.hands[1].length = 0; g.hands[2].length = 0;
    for (let k = 0; k < 7; k++) {
      for (let p = 0; p < 3; p++) {
        Snd.play('deal', 0.5);
        if (p === 0) { const c = hidden[k], el = G.els.get(c); const q = handPos(k, 7); UI.tween(el, UI.tf(q.x, q.y, q.rot, 1, L.cwHand), 260).then(() => el.classList.add('up')); }
        else { g.hands[p].push(saved[p - 1][k]); renderFans(); }
        await UI.sleep(55);
      }
    }
    // musik
    for (let i = 0; i < 3; i++) {
      const el = UI.makeCard(g.musik[i], L.cwMusik);
      const [x, y] = musikPos(i);
      el.style.transform = UI.tf(L.musik[0], L.musik[1] - 120, 0, 0.6, L.cwMusik);
      UI.cards.append(el); G.musikEls.push(el);
      UI.tween(el, UI.tf(x, y, 0, 1, L.cwMusik), 300);
      await UI.sleep(90);
    }
    await UI.sleep(350);
    layoutHand(false);
    G.busy = false;
    const first = g.bid.player;
    say(first, 'Daję 100', '#2b6cb3');
    await UI.sleep(700);
    await bidding();
  }

  async function bidding() {
    const g = G.g;
    while (g.phase === 'bid') {
      renderScores(); turnMark(g.turn);
      const p = g.turn;
      if (p === 0 && !UI.auto) {
        const act = await askBid();
        if (act.pass) { g.pass(0); say(0, 'Pas', '#4d5966'); } else { g.raise(0, act.raise); say(0, String(act.raise), '#24a046'); Snd.play('chips', 0.6); }
      } else {
        await UI.sleep(800);
        const b = g.botBid(p);
        if (b.raise && g.raise(p, b.raise)) { say(p, String(b.raise), '#24a046'); Snd.play('chips', 0.6); }
        else { g.pass(p); say(p, 'Pas', '#4d5966'); Snd.play('check', 0.6); }
      }
      await UI.sleep(350);
    }
    turnMark(-1);
    await musikPhase();
  }
  function askBid() {
    const g = G.g;
    return new Promise(resolve => {
      const P = UI.panel;
      P.innerHTML = ''; P.className = 'myturn';
      P.append(h('div', 'title', `LICYTACJA — teraz ${g.bid.value}`));
      const max = g.maxBid(0);
      P.append(h('div', 'msg', max > 120 ? 'Masz meldunek — możesz licytować wyżej niż 120.' : 'Bez meldunku możesz licytować najwyżej do 120.'));
      const row = h('div', 'row');
      const done = (v) => { P.className = 'hidden'; resolve(v); };
      [10, 20, 30].forEach(step => {
        const v = g.bid.value + step;
        const b = h('button', step === 10 ? 'raise' : 'call', `Daję ${v}`);
        b.disabled = v > max;
        b.onclick = () => done({ raise: v });
        row.append(b);
      });
      const ps = h('button', 'fold', 'Pas'); ps.onclick = () => done({ pass: true });
      row.append(ps); P.append(row);
      const est = Math.floor((g.estimate(0) - 22) / 10) * 10;
      P.append(h('div', 'rules', `Twoja ręka: ok. ${Math.max(0, est)} pkt bez musiku`));
      Snd.play('turn', 0.6);
    });
  }
  function turnMark(p) {
    seats.forEach((s, i) => s.classList.toggle('turn', i === p));
  }

  async function musikPhase() {
    const g = G.g, L = UI.L, d = g.declarer;
    const names = [G.name, ...BOTS];
    renderScores();
    UI.flash(d === 0 ? `GRASZ ZA ${g.bid.value}` : `${names[d].toUpperCase()} GRA ZA ${g.bid.value}`, '#ffd24d', 'rgba(255,190,60,.9)', 1400);
    // odkrycie musiku
    for (const el of G.musikEls) { el.classList.add('up'); Snd.play('flip', 0.7); await UI.sleep(220); }
    await UI.sleep(900);
    const m = g.takeMusik();
    if (d === 0) {
      // karty z musiku do mojej ręki
      m.forEach((c, i) => { const el = G.musikEls[i]; el.remove(); });
      G.musikEls = [];
      sortHand();
      m.forEach(c => { const el = elFor(c); const [x, y] = musikPos(m.indexOf(c)); el.style.transform = UI.tf(x, y, 0, 1, L.cwHand); });
      await layoutHand(true);
      if (!UI.auto) {
        for (const to of [1, 2]) {
          const card = await askGive(to);
          g.give(card, to);
          await flyToBot(card, to);
        }
      } else {
        while (g.phase === 'give') { const x = g.botGive(); g.give(x.card, x.to); await flyToBot(x.card, x.to); }
      }
      const value = UI.auto ? g.botDeclare() : await askDeclare();
      g.declare(value);
      say(0, `Gram ${g.bid.value}`, '#c89b1a');
    } else {
      await Promise.all(G.musikEls.map(el => { el.classList.remove('up'); return UI.tween(el, UI.tf(L.fans[d][0], L.fans[d][1], 0, 0.5, L.cwMusik), 380); }));
      G.musikEls.forEach(el => el.remove()); G.musikEls = [];
      renderFans();
      await UI.sleep(600);
      while (g.phase === 'give') {
        const x = g.botGive();
        g.give(x.card, x.to);
        await flyFromBot(d, x.card, x.to);
        await UI.sleep(300);
      }
      const value = g.botDeclare();
      g.declare(value);
      say(d, `Gram ${g.bid.value}`, '#c89b1a');
      if (value > 100) Snd.play('allin', 0.6);
    }
    renderScores();
    await UI.sleep(900);
    await playPhase();
  }
  function askGive(to) {
    return new Promise(resolve => {
      const P = UI.panel;
      P.innerHTML = ''; P.className = 'myturn';
      P.append(h('div', 'title', `ODDAJ KARTĘ — ${BOTS[to - 1]}`), h('div', 'msg', `Kliknij kartę, którą oddajesz graczowi ${BOTS[to - 1]}.`));
      mark(G.g.hands[0]);
      G.pick = (c) => { G.pick = null; P.className = 'hidden'; mark(null); resolve(c); };
      Snd.play('turn', 0.5);
    });
  }
  async function flyToBot(card, to) {
    const el = G.els.get(card), L = UI.L;
    G.els.delete(card);
    el.classList.remove('up', 'can', 'no');
    await UI.tween(el, UI.tf(L.fans[to][0], L.fans[to][1], 0, L.cwBot / L.cwHand, L.cwHand), 380);
    el.remove();
    renderFans(); renderScores(); layoutHand(true);
    say(to, 'Dostaje kartę', '#4d5966');
  }
  async function flyFromBot(from, card, to) {
    const L = UI.L;
    renderFans();
    if (to === 0) {
      sortHand();
      const el = elFor(card);
      el.classList.remove('up');
      el.style.transform = UI.tf(L.fans[from][0], L.fans[from][1], 0, L.cwBot / L.cwHand, L.cwHand);
      await layoutHand(true);
      el.classList.add('up'); Snd.play('flip', 0.6);
      say(0, 'Dostajesz kartę', '#4d5966');
    } else {
      const el = UI.makeCard(null, L.cwBot);
      el.style.transform = UI.tf(L.fans[from][0], L.fans[from][1], 0, 1, L.cwBot);
      UI.cards.append(el);
      await UI.tween(el, UI.tf(L.fans[to][0], L.fans[to][1], 0, 1, L.cwBot), 380);
      el.remove(); renderFans();
    }
    renderScores();
  }
  function askDeclare() {
    const g = G.g;
    return new Promise(resolve => {
      const P = UI.panel;
      let v = g.bid.value;
      const max = g.maxBid(0);
      P.innerHTML = ''; P.className = 'myturn';
      const title = h('div', 'title', '');
      const upd = () => { title.textContent = `TWOJA GRA: ${v}`; minus.disabled = v <= g.bid.value; plus.disabled = v + 10 > max; };
      const row = h('div', 'row');
      const minus = h('button', 'call', '−10'); minus.onclick = () => { v -= 10; upd(); };
      const plus = h('button', 'call', '+10'); plus.onclick = () => { v += 10; upd(); };
      const ok = h('button', 'gold', 'Gram!'); ok.onclick = () => { P.className = 'hidden'; resolve(v); };
      row.append(minus, plus, ok);
      P.append(title, h('div', 'msg', 'Możesz jeszcze podnieść swoją grę (nie obniżyć).'), row);
      upd();
    });
  }

  async function playPhase() {
    const g = G.g, L = UI.L;
    while (g.phase === 'play') {
      const p = g.turn;
      turnMark(p);
      let card;
      if (p === 0 && !UI.auto) card = await askPlay();
      else { await UI.sleep(p === 0 ? 250 : 750); card = g.botPlay(p); }
      const meld = g.meldFor(p, card);
      const res = g.play(p, card);
      if (!res) { console.warn('nielegalna karta'); continue; }
      // karta leci na stół
      let el;
      if (p === 0) { el = G.els.get(card); G.els.delete(card); el.classList.remove('can', 'no', 'mine'); el.onclick = null; el.style.setProperty('--cw', L.cwTrick + 'px'); }
      else {
        el = UI.makeCard(card, L.cwTrick);
        el.style.transform = UI.tf(L.fans[p][0], L.fans[p][1], 0, L.cwBot / L.cwTrick, L.cwTrick);
        UI.cards.append(el); renderFans();
      }
      el.style.zIndex = 400 + G.trickEls.length;
      const rot = (Math.random() - 0.5) * 14;
      const [tx, ty] = L.trick[p];
      G.trickEls.push({ el, p, rot, c: card });
      Snd.play('deal', 0.8);
      const fl = UI.tween(el, UI.tf(tx, ty, rot, 1, L.cwTrick), 330);
      if (p === 0) layoutHand(true);
      await fl;
      if (p !== 0) { el.classList.add('up'); Snd.play('flip', 0.6); }
      if (meld) {
        Snd.play('win', 0.6);
        UI.flash(`MELDUNEK ${UI.SUITS[card.s]} +${meld}`, card.s === 1 || card.s === 2 ? '#ff7a8a' : '#ffffff', 'rgba(255,200,60,.9)', 1500);
        say(p, `Meldunek ${meld}!`, '#c89b1a');
        UI.burst(tx, ty, 30, { speed: 6 });
        renderStatus();
        await UI.sleep(700);
      }
      renderScores();
      if (res.trickDone) {
        await UI.sleep(650);
        const w = res.winner;
        const best = G.trickEls.find(o => o.p === w && o.c === g.lastTrick.find(t => t.p === w).c);
        if (best) best.el.classList.add('glow');
        say(w, w === 0 ? 'Twoja lewa' : 'Bierze', w === 0 ? '#24a046' : '#4d5966');
        await UI.sleep(600);
        const [sx, sy] = seatPoint(w);
        Snd.play('fold', 0.5);
        await Promise.all(G.trickEls.map(o => { o.el.classList.remove('up', 'glow'); return UI.tween(o.el, UI.tf(sx, sy - (w === 0 ? 40 : 0), 0, 0.5, L.cwTrick), 380); }));
        G.trickEls.forEach(o => o.el.remove()); G.trickEls = [];
        renderScores();
      }
    }
    turnMark(-1);
    await endDeal();
  }
  function askPlay() {
    const g = G.g;
    return new Promise(resolve => {
      const legal = g.legal(0);
      mark(legal);
      const P = UI.panel;
      P.innerHTML = ''; P.className = 'myturn';
      let msg = 'Kliknij kartę, którą zagrywasz.';
      if (g.trick.length) {
        const led = g.trick[0].c.s;
        msg = g.hands[0].some(c => c.s === led) ? `Dołóż ${UI.SUITS[led]} (przebij, jeśli możesz).` : (g.trump !== null && g.hands[0].some(c => c.s === g.trump) ? `Brak ${UI.SUITS[led]} — musisz dać atut.` : 'Nie masz koloru ani atutu — dowolna karta.');
      } else {
        const melds = T.marriages(g.hands[0]).filter(s => g.tricksPlayed > 0);
        if (melds.length) msg = `Wyjdź K albo Q, aby zameldować: ${melds.map(s => UI.SUITS[s] + ' ' + T.MELD[s]).join(', ')}.`;
        else if (g.tricksPlayed === 0 && T.marriages(g.hands[0]).length) msg = 'W pierwszej lewie nie można meldować.';
      }
      P.append(h('div', 'title', 'TWÓJ RUCH'), h('div', 'msg', msg));
      G.pick = (c) => {
        if (!legal.includes(c)) return false;
        G.pick = null; P.className = 'hidden'; mark(null); resolve(c); return true;
      };
      Snd.play('turn', 0.4);
    });
  }
  function onCard(c, el) {
    if (!G.pick) return;
    const r = G.pick(c);
    if (r === false) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); Snd.play('fold', 0.3); }
    else Snd.play('click', 0.5);
  }

  async function endDeal() {
    const g = G.g, r = g.result, names = [G.name, ...BOTS];
    renderScores();
    const d = r.declarer;
    if (r.made) { UI.flash(d === 0 ? 'UGRANE!' : `${names[d].toUpperCase()} UGRAŁ(A)`, '#7dff7a', 'rgba(60,220,90,.9)', 1400); if (d === 0) { Snd.play('win'); UI.confetti(); } else Snd.play('chipsBig'); }
    else { UI.flash(d === 0 ? 'NIE UGRANE…' : `${names[d].toUpperCase()} NIE UGRAŁ(A)`, '#ff7a8a', 'rgba(255,60,90,.9)', 1400); Snd.play(d === 0 ? 'fold' : 'win'); }
    await UI.sleep(1500);
    const over = g.winner >= 0;
    if (over) {
      const st = UI.store.get('tysiacStats', { win: 0, lose: 0 });
      if (g.winner === 0) st.win++; else st.lose++;
      UI.store.set('tysiacStats', st);
      if (g.winner === 0) { UI.confetti(); Snd.play('win'); }
    }
    UI.dialog({
      title: over ? 'KONIEC GRY' : 'KONIEC ROZDANIA',
      big: over ? (g.winner === 0 ? 'Wygrywasz Tysiąca!' : `Wygrywa ${names[g.winner]}`) : (d === 0 ? `Grałeś za ${r.bid} — ${r.made ? 'ugrane!' : 'nie ugrane'}` : `${names[d]} grał(a) za ${r.bid} — ${r.made ? 'ugrane' : 'nie ugrane'}`),
      body(dl) {
        const sc = h('div', 'score');
        const head = h('div'); head.append(h('b', '', 'Gracz'), h('b', '', 'Punkty'), h('b', '', 'Zmiana'), h('b', '', 'Razem'));
        sc.append(head);
        names.forEach((n, p) => {
          const row = h('div');
          row.append(h('span', '', (p === d ? '★ ' : '') + n), h('span', '', String(r.raw[p]) + (g.meld[p] ? ` (meld. ${g.meld[p]})` : '')),
            h('span', '', (r.delta[p] > 0 ? '+' : '') + r.delta[p]), h('b', '', String(g.scores[p])));
          if (r.delta[p] < 0) row.style.color = '#ff8a80'; else if (p === d) row.style.color = '#7dff7a';
          sc.append(row);
        });
        dl.append(sc);
      },
      buttons: [[over ? 'Nowa gra' : 'Następne rozdanie', 'gold', over ? newGame : nextDeal]],
    });
  }

  UI.init({ title: 'TYSIĄC', sub: '', layout, onRelayout, logo: 'TYSIĄC' });
  UI.menu({
    title: 'TYSIĄC', subtitle: 'LICYTACJA · MUSIK · MELDUNKI', button: 'Zagraj z botami',
    extra(d) {
      d.append(h('label', '', 'Gra do'));
      const row = h('div', 'btnrow'); row.style.justifyContent = 'center';
      const opts = [['1000 pkt', 1000], ['500 pkt (krócej)', 500]];
      const btns = opts.map(([label, v]) => {
        const b = h('button', 'small', label);
        b.onclick = () => { G.target = v; btns.forEach((x, i) => x.classList.toggle('gold', opts[i][1] === v)); };
        row.append(b); return b;
      });
      btns[0].classList.add('gold');
      d.append(row);
    },
    notes: ['Ty, Marek i Ania. Licytuj, weź musik, melduj pary K+Q i zbieraj punkty w lewach. Zasady znajdziesz w grze.'],
    onStart: start,
  });
})();
