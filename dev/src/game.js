// game.js — interfejs i animacje Poker Elite (przeglądarka).
(function () {
  'use strict';
  const P = window.PokerCore;
  const Snd = window.Snd;
  const { STREET, ACT } = P;

  // ------------------------------------------------------------ Stan
  const G = {
    speed: 1,          // mnożnik czasu animacji (testy ustawiają mniej)
    auto: false,       // tryb testowy: za gracza decyduje bot
    sims: 250,
    table: null,
    me: 0,
    handNo: 0,
    L: null,           // aktualny układ (pozycje)
    portrait: false,
    scale: 1,
    cards: [],         // {el, card, cw, place:{kind:'hole'|'board'|'fold', seat, idx}}
    dispBet: [],
    potShown: 0,
    pendingWin: [],
    lastAct: [],       // {text, cls}
    folded: [],
    revealed: [],
    history: [],
    resolveHuman: null,
    busy: false,
    bestGlow: [],
    hubUrl: (window.POKER_HUB_URL !== undefined ? window.POKER_HUB_URL : 'index.html'),
  };
  window.PokerGame = G;

  const BOTS = ['Marek', 'Ania', 'Kuba', 'Ola'];
  const AVATAR = [['#6fb4ff', '#1d4f9c'], ['#ff8a5c', '#a3321a'], ['#ff7ab8', '#9c1f63'], ['#7be08a', '#1d7a37'], ['#c99bff', '#5a2aa0']];
  const START_CHIPS = 1000, SB = 10, BB = 20;
  const SUITS = ['♣', '♦', '♥', '♠'];
  const RANKS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

  // ------------------------------------------------------------ Narzędzia
  const $ = (s, el) => (el || document).querySelector(s);
  function h(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms * G.speed));
  const dur = ms => Math.max(1, ms * G.speed);
  const lerp = (a, b, t) => a + (b - a) * t;
  const fmt = n => n.toLocaleString('pl-PL');
  const rankStr = r => RANKS[r] || String(r);
  const cardText = c => rankStr(c.r) + SUITS[c.s];

  function tween(el, to, ms, easing, extra) {
    const from = el.style.transform || 'none';
    el.style.transform = to;
    const frames = extra ? extra(from, to) : [{ transform: from }, { transform: to }];
    const a = el.animate(frames, { duration: dur(ms), easing: easing || 'cubic-bezier(.25,.8,.3,1)' });
    return a.finished.catch(() => {});
  }
  function fade(el, frames, ms, easing) {
    const a = el.animate(frames, { duration: dur(ms), easing: easing || 'ease-out', fill: 'forwards' });
    return a.finished.catch(() => {});
  }

  // ------------------------------------------------------------ DOM
  let stage, bgCanvas, fxCanvas, seatsLayer, midLayer, cardsLayer, tokenLayer, uiLayer, overlayHost, menuEl;
  const seatEls = [];
  const betEls = [];
  let potEl, potPile, streetEl, myPile, ghostPile, panel, hud, sidePanel;

  function buildDom() {
    const vp = h('div'); vp.id = 'viewport';
    stage = h('div'); stage.id = 'stage';
    bgCanvas = h('canvas'); bgCanvas.id = 'bg';
    seatsLayer = h('div', 'layer'); seatsLayer.id = 'seats';
    midLayer = h('div', 'layer'); midLayer.id = 'mid';
    cardsLayer = h('div', 'layer'); cardsLayer.id = 'cards';
    tokenLayer = h('div', 'layer'); tokenLayer.id = 'tokens';
    fxCanvas = h('canvas'); fxCanvas.id = 'fx';
    uiLayer = h('div', 'layer'); uiLayer.id = 'ui'; uiLayer.style.zIndex = 65;
    overlayHost = h('div', 'layer'); overlayHost.style.zIndex = 70;
    menuEl = h('div'); menuEl.id = 'menu';
    stage.append(seatsLayer, midLayer, cardsLayer, tokenLayer, fxCanvas, uiLayer, overlayHost, menuEl);
    vp.append(bgCanvas, stage);
    document.body.append(vp);

    potEl = h('div'); potEl.id = 'pot';
    potPile = h('div', 'pile');
    streetEl = h('div'); streetEl.id = 'streetLabel';
    myPile = h('div', 'pile');
    ghostPile = h('div', 'pile'); ghostPile.style.opacity = '.75';
    midLayer.append(potPile, potEl, streetEl, myPile, ghostPile);

    // HUD
    hud = h('div'); hud.id = 'hudTop';
    const title = h('h1', '', 'POKER ELITE');
    const sub = h('div', 'sub'); sub.id = 'hudSub';
    const row = h('div', 'btnrow');
    const bHist = h('button', 'small', 'Historia ruchów');
    const bRank = h('button', 'small', 'Układy');
    bHist.onclick = () => toggleSide('history');
    bRank.onclick = () => toggleSide('ranks');
    row.append(bHist, bRank);
    hud.append(title, sub, row);
    const right = h('div'); right.id = 'hudRight';
    const bSound = h('button', 'small', 'Dźwięki: wł.'); bSound.id = 'soundBtn';
    bSound.onclick = () => { Snd.init(); const on = Snd.toggle(); bSound.textContent = 'Dźwięki: ' + (on ? 'wł.' : 'wył.'); };
    right.append(bSound);
    if (G.hubUrl) {
      const bHub = h('button', 'small', '← Wszystkie gry');
      bHub.onclick = () => { location.href = G.hubUrl; };
      right.append(bHub);
    }
    panel = h('div'); panel.id = 'panel'; panel.className = 'hidden';
    sidePanel = h('div', 'side'); sidePanel.style.display = 'none';
    uiLayer.append(hud, right, panel, sidePanel);
    hud.style.display = 'none'; right.style.display = 'none';

    window.addEventListener('resize', () => relayout());
    document.addEventListener('pointerdown', () => Snd.init(), { once: false });
  }

  // ------------------------------------------------------------ Układ
  function computeLayout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const portrait = vw / vh < 0.8;
    let L;
    if (!portrait) {
      L = { W: 1600, H: 900, cx: 800, cy: 400, rx: 600, ry: 250, cwBoard: 76, gap: 10, cwMe: 68, cwOpp: 50,
        seats: [[800, 650], [235, 500], [420, 185], [1180, 185], [1365, 500]],
        pot: [800, 292], deck: [800, 240], street: [800, 478], logo: [800, 222], pile: [580, 690], seatW: 200, meW: 230 };
    } else {
      const W = 560, H = Math.round(Math.min(1300, Math.max(900, W * vh / vw)));
      const cx = 280, cy = Math.round(H * 0.45), rx = 235, ry = Math.round(H * 0.3);
      L = { W, H, cx, cy, rx, ry, cwBoard: 50, gap: 6, cwMe: 58, cwOpp: 40,
        seats: [[cx, H - 290], [80, cy + ry * 0.52], [92, cy - ry * 0.74], [W - 92, cy - ry * 0.74], [W - 80, cy + ry * 0.52]],
        pot: [cx, cy - 78], deck: [cx, cy - 130], street: [cx, cy + 52], logo: [cx, cy - ry * 0.42], pile: [104, H - 262], seatW: 150, meW: 196 };
    }
    L.portrait = portrait;
    L.board = [];
    for (let i = 0; i < 5; i++) L.board.push([L.cx + (i - 2) * (L.cwBoard + L.gap), L.cy]);
    L.bets = L.seats.map(([x, y], i) => {
      const t = i === 0 ? 0.40 : 0.42;
      return [lerp(x, L.cx, t), lerp(y, L.cy, t)];
    });
    if (!portrait) { L.bets[0] = [L.cx + 120, L.seats[0][1] - 112]; }
    else { L.bets[0] = [L.cx + 78, L.seats[0][1] - 118]; }
    L.ghost = L.bets[0];
    const s = Math.min(vw / L.W, vh / L.H);
    L.scale = s;
    L.offX = (vw - L.W * s) / 2; L.offY = (vh - L.H * s) / 2;
    return L;
  }

  function relayout() {
    const L = computeLayout();
    const changed = true;
    G.L = L; G.scale = L.scale;
    stage.style.width = L.W + 'px'; stage.style.height = L.H + 'px';
    document.body.classList.toggle('portrait', portraitNow(L));
    stage.style.transform = `translate(${L.offX}px, ${L.offY}px) scale(${L.scale})`;
    if (changed) { drawBackdrop(); sizeFx(); }
    placeStatic();
    if (G.table) { renderSeats(); placeAllCards(); renderBets(); renderPot(); renderPiles(); }
  }

  function portraitNow(L) { return L.portrait; }
  function at(el, x, y) { el.style.left = x + 'px'; el.style.top = y + 'px'; }
  function placeStatic() {
    const L = G.L;
    at(potEl, L.pot[0], L.pot[1]);
    potPile.style.left = (L.pot[0] - 100) + 'px'; potPile.style.top = (L.pot[1] - 112) + 'px';
    at(streetEl, L.street[0], L.street[1]);
    myPile.style.left = (L.pile[0] - 100) + 'px'; myPile.style.top = (L.pile[1] - 70) + 'px';
    ghostPile.style.left = (L.ghost[0] - 100) + 'px'; ghostPile.style.top = (L.ghost[1] - 95) + 'px';
    seatEls.forEach((el, i) => {
      at(el, L.seats[i][0], L.seats[i][1]);
      el.style.width = (i === G.me ? L.meW : L.seatW) + 'px';
    });
    betEls.forEach((el, i) => at(el, L.bets[i][0], L.bets[i][1]));
    // sloty planszy
    midLayer.querySelectorAll('.slot').forEach((el, i) => {
      el.style.setProperty('--cw', L.cwBoard + 'px');
      el.style.left = (L.board[i][0] - L.cwBoard / 2) + 'px';
      el.style.top = (L.board[i][1] - L.cwBoard * 0.707) + 'px';
    });
  }

  // Pozycja punktu z ekranu w układzie sceny
  function toStage(rect) {
    const sr = stage.getBoundingClientRect();
    return [(rect.left + rect.width / 2 - sr.left) / G.scale, (rect.top + rect.height / 2 - sr.top) / G.scale];
  }

  // ------------------------------------------------------------ Tło
  function drawBackdrop() {
    const L = G.L;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const k = L.scale * dpr;
    const vw = window.innerWidth, vh = window.innerHeight;
    bgCanvas.width = Math.round(vw * dpr); bgCanvas.height = Math.round(vh * dpr);
    bgCanvas.style.width = vw + 'px'; bgCanvas.style.height = vh + 'px';
    const c = bgCanvas.getContext('2d');
    c.setTransform(k, 0, 0, k, L.offX * dpr, L.offY * dpr);
    // obszar okna w układzie sceny (tło sięga krawędzi ekranu)
    const X0 = -L.offX / L.scale, Y0 = -L.offY / L.scale;
    const W = vw / L.scale, H = vh / L.scale;
    // baza: bordowa poświata
    let g = c.createRadialGradient(L.cx, L.cy - L.ry * 0.3, 50, L.cx, L.cy, Math.max(W, H) * 0.8);
    g.addColorStop(0, '#4a0d1a'); g.addColorStop(0.45, '#22060f'); g.addColorStop(1, '#060208');
    c.fillStyle = g; c.fillRect(X0, Y0, W, H);
    // wzór kolorów kart
    c.save();
    c.translate(X0 + W / 2, Y0 + H / 2); c.rotate(-0.35);
    c.font = '28px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const D = Math.max(W, H) * 1.2;
    let n = 0;
    for (let y = -D / 2; y < D / 2; y += 70) {
      for (let x = -D / 2; x < D / 2; x += 70) {
        c.fillStyle = (n % 4 === 1 || n % 4 === 2) ? 'rgba(255,90,110,.045)' : 'rgba(255,215,140,.04)';
        c.fillText(SUITS[n % 4], x + ((y / 70) % 2 ? 35 : 0), y);
        n++;
      }
    }
    c.restore();
    // bokeh
    const rng = P.makeRng(7);
    for (let i = 0; i < 46; i++) {
      const x = X0 + rng() * W, y = Y0 + rng() * H, r = 18 + rng() * 70;
      const a = 0.03 + rng() * 0.08;
      const gold = rng() < 0.7;
      g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, gold ? `rgba(255,200,110,${a})` : `rgba(255,80,110,${a})`);
      g.addColorStop(0.7, gold ? `rgba(255,200,110,${a * 0.6})` : `rgba(255,80,110,${a * 0.6})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    // reflektor
    g = c.createRadialGradient(L.cx, L.cy - L.ry * 0.6, 20, L.cx, L.cy, Math.max(L.rx, L.ry) * 1.5);
    g.addColorStop(0, 'rgba(255,240,210,.16)'); g.addColorStop(1, 'rgba(255,240,210,0)');
    c.fillStyle = g; c.fillRect(X0, Y0, W, H);

    const ell = (rx, ry) => { c.beginPath(); c.ellipse(L.cx, L.cy, rx, ry, 0, 0, Math.PI * 2); };
    // cień stołu
    c.save(); c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = 60; c.shadowOffsetY = 25;
    ell(L.rx + 46, L.ry + 46); c.fillStyle = '#1a0b04'; c.fill(); c.restore();
    // drewniana banda
    g = c.createLinearGradient(0, L.cy - L.ry - 46, 0, L.cy + L.ry + 46);
    g.addColorStop(0, '#7a4420'); g.addColorStop(0.5, '#4a230d'); g.addColorStop(1, '#2a1206');
    ell(L.rx + 46, L.ry + 46); c.fillStyle = g; c.fill();
    // słoje drewna
    c.save(); ell(L.rx + 46, L.ry + 46); c.clip();
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 1;
    for (let i = 0; i < 9; i++) { ell(L.rx + 6 + i * 4.5, L.ry + 6 + i * 4.5); c.stroke(); }
    c.restore();
    // skórzany brzeg
    ell(L.rx + 14, L.ry + 14); c.fillStyle = '#16090a'; c.fill();
    ell(L.rx + 12, L.ry + 12); c.strokeStyle = 'rgba(255,210,77,.55)'; c.lineWidth = 2; c.stroke();
    // sukno
    g = c.createRadialGradient(L.cx, L.cy - L.ry * 0.25, 30, L.cx, L.cy, Math.max(L.rx, L.ry));
    g.addColorStop(0, '#2a9a5a'); g.addColorStop(0.6, '#17693c'); g.addColorStop(1, '#0b3f23');
    ell(L.rx, L.ry); c.fillStyle = g; c.fill();
    // faktura sukna
    c.save(); ell(L.rx, L.ry); c.clip();
    for (let i = 0; i < 9000; i++) {
      const x = L.cx + (rng() * 2 - 1) * L.rx, y = L.cy + (rng() * 2 - 1) * L.ry;
      c.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.035)';
      c.fillRect(x, y, 1.4, 1.4);
    }
    // winieta na brzegach sukna
    g = c.createRadialGradient(L.cx, L.cy, Math.min(L.rx, L.ry) * 0.7, L.cx, L.cy, Math.max(L.rx, L.ry));
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
    c.fillStyle = g; c.fillRect(X0, Y0, W, H);
    c.restore();
    // linia zakładów
    ell(L.rx - 46, L.ry - 46); c.strokeStyle = 'rgba(255,215,120,.22)'; c.lineWidth = 2; c.setLineDash([10, 8]); c.stroke(); c.setLineDash([]);
    // logo na suknie
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `bold ${L.portrait ? 40 : 46}px Georgia, serif`;
    c.fillStyle = 'rgba(255,230,160,.13)';
    c.fillText('POKER  ELITE', L.logo[0], L.logo[1]);
    c.font = `22px Georgia, serif`;
    c.fillText('♠  ♥  ♦  ♣', L.logo[0], L.logo[1] + 36);
  }

  // ------------------------------------------------------------ Efekty cząsteczkowe
  const parts = [];
  let fxRunning = false;
  function sizeFx() {
    const L = G.L;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = Math.round(L.W * L.scale * dpr); fxCanvas.height = Math.round(L.H * L.scale * dpr);
    fxCanvas.getContext('2d').setTransform(L.scale * dpr, 0, 0, L.scale * dpr, 0, 0);
  }
  function burst(x, y, n, opts) {
    opts = opts || {};
    const colors = opts.colors || ['#ffd966', '#fff2b0', '#ffb733'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (opts.speed || 5) * (0.3 + Math.random());
      parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 0),
        g: opts.gravity !== undefined ? opts.gravity : 0.12, life: 1, decay: 0.012 + Math.random() * 0.02,
        color: colors[i % colors.length], size: opts.size || (2 + Math.random() * 2.5),
        shape: opts.confetti ? 'rect' : 'dot', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4,
      });
    }
    if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxTick); }
  }
  function confetti() {
    const L = G.L;
    const cols = ['#ffd24d', '#ff4d6a', '#4dc3ff', '#7dff7a', '#ffffff', '#c77dff'];
    for (let i = 0; i < 160; i++) {
      parts.push({ x: Math.random() * L.W, y: -20 - Math.random() * 200, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3,
        g: 0.05, life: 1, decay: 0.004 + Math.random() * 0.004, color: cols[i % cols.length], size: 6 + Math.random() * 6,
        shape: 'rect', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3 });
    }
    if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxTick); }
  }
  function fxTick() {
    const c = fxCanvas.getContext('2d');
    const L = G.L;
    c.clearRect(0, 0, L.W, L.H);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.985; p.rot += p.vr;
      p.life -= p.decay;
      if (p.life <= 0 || p.y > L.H + 30) { parts.splice(i, 1); continue; }
      c.globalAlpha = Math.min(1, p.life * 1.5);
      c.fillStyle = p.color;
      if (p.shape === 'rect') {
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); c.restore();
      } else {
        c.beginPath(); c.arc(p.x, p.y, p.size, 0, Math.PI * 2); c.fill();
      }
    }
    c.globalAlpha = 1;
    if (parts.length) requestAnimationFrame(fxTick); else fxRunning = false;
  }

  // ------------------------------------------------------------ Karty
  function makeCardEl(card, cw) {
    const el = h('div', 'card');
    el.style.setProperty('--cw', cw + 'px');
    const inner = h('div', 'inner');
    const back = h('div', 'back');
    const face = h('div', 'face');
    if (card) {
      if (card.s === 1 || card.s === 2) face.classList.add('red');
      const mk = (cls) => {
        const d = h('div', cls);
        d.append(document.createTextNode(rankStr(card.r)));
        d.append(h('small', '', SUITS[card.s]));
        return d;
      };
      face.append(mk('corner'), h('div', 'pip', SUITS[card.s]), mk('corner br'));
    }
    inner.append(back, face);
    el.append(inner);
    return el;
  }
  const tf = (x, y, rot, s, cw) => `translate(${(x - cw / 2).toFixed(1)}px, ${(y - cw * 0.707).toFixed(1)}px) rotate(${rot || 0}deg) scale(${s || 1})`;

  function seatCardAnchor(seat) {
    const ph = seatEls[seat] && seatEls[seat].querySelector('.cards');
    if (!ph) return G.L.seats[seat];
    return toStage(ph.getBoundingClientRect());
  }
  function placeFor(place, cw) {
    const L = G.L;
    if (place.kind === 'board') { const [x, y] = L.board[place.idx]; return { x, y, rot: 0 }; }
    if (place.kind === 'hole') {
      const [ax, ay] = seatCardAnchor(place.seat);
      return { x: ax + (place.idx - 0.5) * cw * 0.8, y: ay - 4 + (place.idx === 0 ? 2 : 0), rot: (place.idx - 0.5) * 9 };
    }
    if (place.kind === 'fold') {
      const [sx, sy] = L.seats[place.seat];
      const t = place.seat === G.me ? 0.46 : 0.36;
      const x = lerp(sx, L.cx, t) + (place.idx - 0.5) * cw * 0.7 + (place.seat % 2 ? 14 : -14);
      const y = lerp(sy, L.cy, t) + (place.idx ? 6 : -4);
      return { x, y, rot: (place.idx ? 18 : -14) + place.seat * 7 };
    }
    return { x: L.cx, y: L.cy, rot: 0 };
  }
  function placeAllCards() {
    for (const c of G.cards) {
      const p = placeFor(c.place, c.cw);
      c.el.style.transform = tf(p.x, p.y, p.rot, 1, c.cw);
    }
  }
  function cardOf(kind, seat, idx) { return G.cards.find(c => c.place.kind === kind && (kind === 'board' ? c.place.idx === idx : (c.place.seat === seat && c.place.idx === idx))); }
  function holeCards(seat) { return G.cards.filter(c => (c.place.kind === 'hole' || c.place.kind === 'fold') && c.place.seat === seat).sort((a, b) => a.place.idx - b.place.idx); }
  function flip(c, up) { c.el.classList.toggle('up', up !== false); }

  // ------------------------------------------------------------ Żetony (stosy)
  const DENOMS = [[500, 'c500'], [100, 'c100'], [25, 'c25'], [5, 'c5'], [1, 'c1']];
  function renderPile(el, amount, opts) {
    opts = opts || {};
    el.innerHTML = '';
    if (amount <= 0) return;
    const maxPer = opts.maxPer || 10, maxStacks = opts.maxStacks || 5;
    let start = DENOMS.length - 1;
    for (let k = 0; k < DENOMS.length; k++) if (amount / DENOMS[k][0] >= 3) { start = k; break; }
    let rest = amount;
    const stacks = [];
    for (let k = start; k < DENOMS.length; k++) {
      const [v, cls] = DENOMS[k];
      let n = k === DENOMS.length - 1 ? rest : Math.floor(rest * 0.6 / v);
      if (k === start && n === 0) n = Math.floor(rest / v);
      rest -= n * v;
      while (n > 0 && stacks.length < maxStacks) { const c = Math.min(n, maxPer); stacks.push([cls, c]); n -= c; }
    }
    const w = 38, total = stacks.length;
    stacks.forEach(([cls, k], si) => {
      const x = 100 - (total * w) / 2 + si * w + 2;
      for (let i = 0; i < k; i++) {
        const chip = h('div', 'chip ' + cls);
        chip.style.left = x + 'px';
        chip.style.top = (78 - i * 4.2) + 'px';
        el.append(chip);
      }
    });
    if (opts.label) el.append(h('div', 'label', opts.label));
  }
  function renderPiles() {
    if (!G.table) return;
    const me = G.table.players[G.me];
    renderPile(myPile, Math.max(0, me.chips - (G.pendingWin[G.me] || 0)), { maxPer: 12, maxStacks: G.L.portrait ? 4 : 5 });
    renderPile(potPile, G.potShown, { maxPer: 10, maxStacks: 5 });
  }

  // Lot żetonów z punktu A do B
  async function chipsFly(from, to, amount, ms, stagger) {
    const n = Math.max(2, Math.min(9, Math.round(2 + Math.log2(1 + amount / BB) * 1.6)));
    ms = ms || 420; stagger = stagger === undefined ? 45 : stagger;
    const flights = [];
    for (let i = 0; i < n; i++) {
      const t = h('div', 'token');
      const jx = (Math.random() - 0.5) * 18, jy = (Math.random() - 0.5) * 12;
      t.style.transform = `translate(${from[0] + jx}px, ${from[1] + jy}px)`;
      tokenLayer.append(t);
      const mid = [lerp(from[0], to[0], 0.5), lerp(from[1], to[1], 0.5) - 40];
      const a = t.animate([
        { transform: `translate(${from[0] + jx}px, ${from[1] + jy}px) scale(.9)`, opacity: 0 },
        { transform: `translate(${mid[0]}px, ${mid[1]}px) scale(1.15)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${to[0] + jx * 0.4}px, ${to[1] + jy * 0.4}px) scale(1)`, opacity: 1 },
      ], { duration: dur(ms), delay: dur(i * stagger), easing: 'cubic-bezier(.3,.6,.3,1)', fill: 'forwards' });
      flights.push(a.finished.catch(() => {}).then(() => t.remove()));
    }
    await Promise.all(flights);
  }

  // ------------------------------------------------------------ Miejsca
  function buildSeats() {
    seatsLayer.innerHTML = ''; seatEls.length = 0;
    midLayer.querySelectorAll('.bet,.slot').forEach(e => e.remove());
    betEls.length = 0;
    for (let i = 0; i < 5; i++) {
      const s = h('div', 'slot'); midLayer.prepend(s);
    }
    G.table.players.forEach((p, i) => {
      const el = h('div', 'seat' + (i === G.me ? ' me' : ''));
      el.append(h('div', 'cards'));
      const plate = h('div', 'plate');
      const av = h('div', 'avatar', (p.name || '?').trim().charAt(0).toUpperCase());
      const [c1, c2] = AVATAR[i % AVATAR.length];
      av.style.background = `radial-gradient(circle at 35% 30%, ${c1}, ${c2})`;
      const info = h('div', 'info');
      info.append(h('div', 'top'), h('div', 'chips'));
      plate.append(av, info);
      el.append(plate, h('div', 'pill'));
      seatsLayer.append(el); seatEls.push(el);
      const b = h('div', 'bet'); b.style.opacity = 0; midLayer.append(b); betEls.push(b);
    });
  }

  function renderSeats() {
    const t = G.table;
    if (!t) return;
    t.players.forEach((p, i) => {
      const el = seatEls[i];
      const top = el.querySelector('.top');
      top.innerHTML = '';
      if (t.street !== STREET.WAITING) {
        if (i === t.dealer) top.append(h('span', 'badge d', 'D'));
        if (i === t.sbSeat) top.append(h('span', 'badge sb', 'MC'));
        if (i === t.bbSeat) top.append(h('span', 'badge bb', 'DC'));
      }
      top.append(document.createTextNode(i === G.me ? p.name + ' (Ty)' : p.name));
      const chips = Math.max(0, p.chips - (G.pendingWin[i] || 0));
      el.querySelector('.chips').textContent = p.inHand || p.chips > 0 ? fmt(chips) + ' żet.' : 'Bez żetonów';
      const isTurn = t.current === i && t.street !== STREET.HANDOVER && !G.busy;
      el.classList.toggle('turn', isTurn);
      el.classList.toggle('folded', !!G.folded[i]);
      el.style.opacity = (!p.inHand && t.street !== STREET.WAITING) ? 0.45 : 1;
      const pill = el.querySelector('.pill');
      let text = '', cls = '';
      if (isTurn) {
        text = t.blindStage > 0 ? (t.blindStage === 1 ? 'Wpłaca małą ciemną…' : 'Wpłaca dużą ciemną…') : (i === G.me ? 'TWÓJ RUCH' : 'Myśli…');
        cls = 'turn';
      } else if (G.lastAct[i]) { text = G.lastAct[i].text; cls = G.lastAct[i].cls; }
      if (G.handName && G.handName[i]) { text = G.handName[i]; cls = G.winnerSet && G.winnerSet.has(i) ? 'turn' : ''; }
      if (pill.dataset.t !== text) {
        pill.dataset.t = text;
        pill.textContent = text;
        pill.style.display = text ? '' : 'none';
        pill.style.background = cls === 'turn' ? '' : (PILL[cls] || '#444');
        pill.className = 'pill' + (cls === 'turn' ? ' turn' : '');
        if (text) { void pill.offsetWidth; pill.classList.add('pop'); }
      }
      let stamp = el.querySelector('.stamp');
      if (G.folded[i] && !stamp) { stamp = h('div', 'stamp', 'PAS'); el.append(stamp); }
      if (!G.folded[i] && stamp) stamp.remove();
    });
    renderHud();
  }
  const PILL = { fold: '#a32a24', check: '#4d5966', call: '#2b6cb3', raise: '#24a046', allin: '#e8891c', sb: '#3366bf', bb: '#8c40b3', win: '#c89b1a' };

  function renderBets() {
    G.dispBet.forEach((v, i) => {
      const el = betEls[i];
      if (!el) return;
      el.textContent = v > 0 ? fmt(v) : '';
      el.style.opacity = v > 0 ? 1 : 0;
    });
  }
  function renderPot() {
    const total = G.potShown;
    potEl.textContent = total > 0 ? 'Pula: ' + fmt(total) : '';
    const t = G.table;
    streetEl.textContent = t && t.street >= STREET.PREFLOP && t.street <= STREET.RIVER ? P.STREET_NAME[t.street].toUpperCase() : '';
    renderPiles();
  }
  function renderHud() {
    const sub = $('#hudSub');
    if (sub) sub.textContent = `Ciemne ${SB}/${BB} · Rozdanie #${G.handNo}`;
    if (sidePanel.style.display !== 'none') fillSide();
  }

  // ------------------------------------------------------------ Dymki i napisy
  function bubble(seat, text, cls) {
    const L = G.L;
    const [x, y] = L.seats[seat];
    const b = h('div', 'bubble', text);
    b.style.background = PILL[cls] || '#333';
    const yy = y - (seat === G.me ? 130 : 120);
    at(b, x, yy);
    uiLayer.append(b);
    b.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1.12)', opacity: 1, offset: 0.15 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%,-80%) scale(1)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%,-110%) scale(.95)', opacity: 0 },
    ], { duration: dur(1500), easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => b.remove());
  }
  function flash(text, color, glow, ms) {
    const f = h('div', 'flash', text);
    f.style.color = color || '#ffd24d';
    f.style.textShadow = `0 0 24px ${glow || 'rgba(255,200,60,.8)'}, 0 4px 10px rgba(0,0,0,.85)`;
    if (G.L.portrait) { f.style.fontSize = '44px'; f.style.top = '20%'; }
    uiLayer.append(f);
    return f.animate([
      { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0, letterSpacing: '.6em' },
      { transform: 'translate(-50%,-50%) scale(1.12)', opacity: 1, letterSpacing: '.25em', offset: 0.2 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.32 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.78 },
      { transform: 'translate(-50%,-60%) scale(1.05)', opacity: 0 },
    ], { duration: dur(ms || 1200), easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => f.remove());
  }
  function floatText(x, y, text) {
    const f = h('div', 'floatwin', text);
    at(f, x, y); uiLayer.append(f);
    f.animate([
      { transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 },
      { transform: 'translate(-50%,-70%) scale(1.15)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%,-170%) scale(1)', opacity: 0 },
    ], { duration: dur(2000), easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => f.remove());
  }
  function ring(x, y, color) {
    const r = h('div', 'ring'); r.style.borderColor = color || '#ffd966';
    r.style.left = x + 'px'; r.style.top = y + 'px';
    uiLayer.append(r);
    r.animate([{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(2.6)', opacity: 0 }], { duration: dur(650), easing: 'ease-out', fill: 'forwards' })
      .finished.catch(() => {}).then(() => r.remove());
  }

  // ------------------------------------------------------------ Dziennik
  function actionInfo(e, p) {
    if (e.action === ACT.POST_BLIND) return { text: (e.bigBlind ? 'Duża ciemna ' : 'Mała ciemna ') + fmt(e.amount), cls: e.bigBlind ? 'bb' : 'sb' };
    if (e.action === ACT.FOLD) return { text: 'Pas', cls: 'fold' };
    if (e.action === ACT.CHECK) return { text: 'Czeka', cls: 'check' };
    if (e.allIn) return { text: 'Va banque', cls: 'allin' };
    if (e.action === ACT.CALL) return { text: 'Sprawdza ' + fmt(e.amount), cls: 'call' };
    return { text: 'Podbija do ' + fmt(e.amount), cls: 'raise' };
  }
  function logLine(text) {
    G.history.push(text);
    if (G.history.length > 200) G.history.shift();
    if (sidePanel.style.display !== 'none') fillSide();
  }

  // ------------------------------------------------------------ Panele boczne
  let sideMode = null;
  function toggleSide(mode) {
    if (sideMode === mode) { sideMode = null; sidePanel.style.display = 'none'; return; }
    sideMode = mode; sidePanel.style.display = ''; fillSide();
  }
  const RANKINGS = [
    ['Poker królewski', 'A♠ K♠ Q♠ J♠ 10♠', 9], ['Poker', '9♥ 8♥ 7♥ 6♥ 5♥', 8], ['Kareta', 'K K K K 3', 7],
    ['Full', 'Q Q Q 7 7', 6], ['Kolor', '5 kart w jednym kolorze', 5], ['Strit', '8 7 6 5 4', 4],
    ['Trójka', '7 7 7 K 2', 3], ['Dwie pary', 'J J 4 4 A', 2], ['Para', '10 10 A 8 3', 1], ['Wysoka karta', 'A J 8 5 2', 0],
  ];
  function myCategory() {
    const t = G.table;
    if (!t) return -1;
    const me = t.players[G.me];
    if (!me.hole.length || G.folded[G.me]) return -1;
    const shown = t.board.slice(0, G.boardShown || 0);
    if (shown.length >= 3) return P.handCategory(P.evalBest(shown.concat(me.hole)));
    return me.hole[0].r === me.hole[1].r ? 1 : 0;
  }
  function fillSide() {
    sidePanel.innerHTML = '';
    if (sideMode === 'ranks') {
      sidePanel.append(h('h3', '', 'Układy (od najlepszego)'));
      let cat = myCategory();
      const t = G.table;
      let royal = false;
      if (cat === 8 && t) {
        const v = P.evalBest(t.board.slice(0, G.boardShown).concat(t.players[G.me].hole));
        royal = P.handName(v) === 'Poker królewski';
      }
      RANKINGS.forEach(([name, ex, k]) => {
        const row = h('div', 'rank');
        const mine = k === 9 ? royal : (k === cat && !(k === 8 && royal));
        if (mine) row.classList.add('mine');
        row.append(h('span', '', (mine ? '▶ ' : '') + name), h('span', '', ex));
        sidePanel.append(row);
      });
      sidePanel.append(h('div', '', ' '));
      sidePanel.lastChild.style.cssText = 'color:#9fb2a5;font-size:12px;margin-top:8px';
      sidePanel.lastChild.textContent = '▶ = twój obecny układ';
    } else if (sideMode === 'history') {
      sidePanel.append(h('h3', '', 'Historia ruchów'));
      const box = h('div', 'log');
      G.history.slice(-60).forEach(line => box.append(h('div', '', line)));
      sidePanel.append(box);
      sidePanel.scrollTop = sidePanel.scrollHeight;
    }
  }

  // ------------------------------------------------------------ Menu
  function showMenu() {
    menuEl.innerHTML = ''; menuEl.style.display = '';
    hud.style.display = 'none'; $('#hudRight').style.display = 'none';
    const d = h('div', 'dialog');
    d.append(h('div', 'suits', '♠ ♥ ♦ ♣'), h('h1', '', 'POKER ELITE'), h('div', 'subtitle', "TEXAS HOLD'EM · NO-LIMIT"));
    const lab = h('label', '', 'Twoje imię');
    const inp = h('input'); inp.maxLength = 14; inp.placeholder = 'np. Kacper';
    try { inp.value = localStorage.getItem('pokerName') || ''; } catch (e) { /* brak */ }
    const go = h('button', 'gold', 'Zagraj z botami');
    go.style.width = '100%'; go.style.marginTop = '18px';
    const start = () => {
      Snd.init(); Snd.play('click');
      const name = (inp.value || '').trim().slice(0, 14) || 'Gracz';
      try { localStorage.setItem('pokerName', name); } catch (e) { /* brak */ }
      startGame(name);
    };
    go.onclick = start;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') start(); });
    const note = h('div', 'note', `Stół na 5 osób: ty + 4 boty. Startujesz z ${fmt(START_CHIPS)} żetonów, ciemne ${SB}/${BB}. Tylko wirtualne żetony — bez prawdziwych pieniędzy.`);
    const note2 = h('div', 'note', 'Gra ze znajomymi online — wkrótce.');
    d.append(lab, inp, go, note, note2);
    if (G.hubUrl) {
      const back = h('a', '', '← Wszystkie gry'); back.href = G.hubUrl;
      back.style.cssText = 'display:inline-block;margin-top:14px;font-weight:700';
      d.append(back);
    }
    menuEl.append(d);
  }

  // ------------------------------------------------------------ Start
  function startGame(name) {
    menuEl.style.display = 'none';
    hud.style.display = ''; $('#hudRight').style.display = '';
    $('#soundBtn').textContent = 'Dźwięki: ' + (Snd.on ? 'wł.' : 'wył.');
    const t = new P.Table(SB, BB, G.seed);
    t.manualBlinds = true;
    t.addPlayer(name, START_CHIPS, false);
    BOTS.forEach(b => t.addPlayer(b, START_CHIPS, true));
    G.table = t; G.me = 0; G.handNo = 0; G.history = [];
    buildSeats();
    relayout();
    newHand();
  }

  function clearHandVisuals() {
    for (const c of G.cards) c.el.remove();
    G.cards = [];
    tokenLayer.innerHTML = '';
    overlayHost.innerHTML = '';
    renderPile(ghostPile, 0);
    seatEls.forEach(el => el.classList.remove('winner', 'loser', 'folded'));
  }

  async function newHand() {
    const t = G.table;
    clearHandVisuals();
    const n = t.players.length;
    t.players.forEach((p, i) => {
      if (i !== G.me && p.chips <= 0) { p.chips = START_CHIPS; G.rebuys = (G.rebuys || 0) + 1; logLine(`${p.name} dokupuje ${fmt(START_CHIPS)} żetonów`); }
    });
    G.dispBet = new Array(n).fill(0); G.pendingWin = new Array(n).fill(0);
    G.lastAct = new Array(n).fill(null); G.folded = new Array(n).fill(false); G.revealed = new Array(n).fill(false);
    G.potShown = 0; G.boardShown = 0; G.handName = null; G.winnerSet = null;
    if (!t.startHand()) { showGameOver(); return; }
    G.handNo++; G.totalHands = (G.totalHands || 0) + 1;
    logLine(`— Rozdanie #${G.handNo} — rozdaje ${t.players[t.dealer].name}`);
    G.busy = true;
    renderSeats(); renderBets(); renderPot();
    await dealIntro();
    G.busy = false;
    await loop();
  }

  // ------------------------------------------------------------ Epickie rozdanie
  async function dealIntro() {
    const t = G.table, L = G.L;
    const cwDeck = L.cwBoard;
    Snd.play('shuffle');
    flash('NOWE ROZDANIE', '#ffd24d', 'rgba(255,190,60,.9)', 1500);
    burst(L.cx, L.cy, 40, { speed: 7, gravity: 0.05 });
    ring(L.cx, L.cy, '#ffd24d');
    // talia + tasowanie
    const deck = [];
    for (let i = 0; i < 8; i++) {
      const el = makeCardEl(null, cwDeck);
      el.style.transform = tf(L.cx, L.cy - i * 0.8, 0, 1, cwDeck);
      el.style.opacity = 0;
      cardsLayer.append(el); deck.push(el);
    }
    await Promise.all(deck.map((el, i) => fade(el, [{ opacity: 0, transform: tf(L.cx, L.cy - 120, -30, 0.3, cwDeck) }, { opacity: 1, transform: el.style.transform }], 420 + i * 20, 'cubic-bezier(.3,1.4,.5,1)')));
    for (let r = 0; r < 2; r++) {
      await Promise.all(deck.map((el, i) => {
        const left = i % 2 === 0;
        const base = el.style.transform;
        const out = tf(L.cx + (left ? -1 : 1) * cwDeck * 0.75, L.cy - i * 0.8 - 6, left ? -8 : 8, 1, cwDeck);
        return el.animate([{ transform: base }, { transform: out, offset: 0.45 }, { transform: base }],
          { duration: dur(360), delay: dur(i * 18), easing: 'ease-in-out' }).finished.catch(() => {});
      }));
    }
    await sleep(120);
    // rozdawanie kart: od małej ciemnej, dwie rundy
    const order = [];
    let s = t.sbSeat;
    const inHand = t.players.filter(p => p.inHand).length;
    for (let round = 0; round < 2; round++) {
      s = t.sbSeat;
      for (let k = 0; k < inHand; k++) {
        order.push([s, round]);
        do { s = (s + 1) % t.players.length; } while (!t.players[s].inHand);
      }
    }
    const flights = [];
    order.forEach(([seat, idx], k) => {
      const p = t.players[seat];
      const cw = seat === G.me ? L.cwMe : L.cwOpp;
      const el = makeCardEl(p.hole[idx], cw);
      const c = { el, card: p.hole[idx], cw, place: { kind: 'hole', seat, idx } };
      G.cards.push(c);
      const dst = placeFor(c.place, cw);
      el.style.transform = tf(L.cx, L.cy - 8, 0, cwDeck / cw, cw);
      el.style.opacity = 0;
      cardsLayer.append(el);
      const spin = (seat % 2 ? 1 : -1) * 540;
      const a = el.animate([
        { transform: tf(L.cx, L.cy - 8, 0, cwDeck / cw, cw), opacity: 1 },
        { transform: tf(lerp(L.cx, dst.x, 0.5), lerp(L.cy, dst.y, 0.5) - 60, spin * 0.6, 1.25, cw), opacity: 1, offset: 0.5 },
        { transform: tf(dst.x, dst.y, dst.rot + spin, 1, cw), opacity: 1 },
      ], { duration: dur(380), delay: dur(k * 90), easing: 'cubic-bezier(.35,.6,.35,1)', fill: 'backwards' });
      el.style.transform = tf(dst.x, dst.y, dst.rot, 1, cw);
      flights.push(new Promise(res => {
        setTimeout(() => { el.style.opacity = 1; }, dur(k * 90));
        a.finished.catch(() => {}).then(() => {
          Snd.play('deal', 0.8);
          burst(dst.x, dst.y, 7, { speed: 3, gravity: 0.04 });
          res();
        });
      }));
    });
    await Promise.all(flights);
    // znikająca talia
    await Promise.all(deck.map(el => fade(el, [{ opacity: 1 }, { opacity: 0 }], 250)));
    deck.forEach(el => el.remove());
    // odkrycie moich kart
    const mine = holeCards(G.me);
    for (const c of mine) { flip(c); Snd.play('flip'); await sleep(140); }
    if (mine.length) {
      const [ax, ay] = seatCardAnchor(G.me);
      burst(ax, ay, 18, { speed: 4 });
    }
    await sleep(250);
  }

  // ------------------------------------------------------------ Pętla gry
  async function loop() {
    const t = G.table;
    for (;;) {
      if (t.street === STREET.HANDOVER) { await finishHand(); return; }
      const seat = t.current;
      if (seat < 0) { console.warn('brak aktywnego gracza'); return; }
      renderSeats();
      let d;
      if (seat === G.me && !G.auto) {
        d = await humanTurn();
      } else {
        const blind = t.blindStage > 0;
        await sleep(blind ? 650 : (G.me === seat ? 300 : 900 + Math.random() * 700));
        d = t.botDecide(G.sims);
      }
      await applyAction(d.action, d.raiseTo);
    }
  }

  async function applyAction(action, raiseTo) {
    const t = G.table, L = G.L;
    const seat = t.current;
    const p = t.players[seat];
    const totalBefore = p.total;
    const streetBefore = t.street, boardBefore = t.board.length;
    let e = t.act(action, raiseTo);
    if (!e) {
      console.warn('nielegalny ruch', action, raiseTo);
      const Lg = t.legal();
      e = t.act(Lg.postBlind ? ACT.POST_BLIND : Lg.check ? ACT.CHECK : ACT.FOLD, 0);
      if (!e) return;
    }
    G.busy = true;
    const put = p.total - totalBefore;
    if (t.street === STREET.HANDOVER) G.pendingWin = t.result.won.slice();
    const info = actionInfo(e, p);
    if (e.allIn && e.action !== ACT.POST_BLIND) info.text = 'Va banque ' + fmt(e.action === ACT.RAISE ? e.amount : G.dispBet[seat] + put);
    G.lastAct[seat] = info;
    logLine(`${p.name}: ${info.text}`);
    bubble(seat, info.text, info.cls);
    if (e.allIn && e.action !== ACT.POST_BLIND) Snd.play('allin');
    else if (e.action === ACT.CHECK) Snd.play('check');
    else if (e.action === ACT.FOLD) Snd.play('fold');
    if (put > 0) {
      const from = seat === G.me ? [L.pile[0], L.pile[1] - 10] : L.seats[seat];
      renderPile(ghostPile, 0);
      if (seat === G.me) { G.pendingWin[G.me] = G.pendingWin[G.me] || 0; }
      Snd.play(put >= 200 ? 'chipsBig' : 'chips');
      await chipsFly(from, L.bets[seat], put, seat === G.me ? 520 : 420, seat === G.me ? 70 : 45);
      G.dispBet[seat] += put;
      renderBets(); renderPiles();
      const b = betEls[seat];
      b.animate([{ transform: 'translate(-50%,-50%) scale(1.35)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: dur(250), easing: 'ease-out' });
    }
    if (e.action === ACT.FOLD) await foldToss(seat);
    G.busy = false;
    renderSeats();
    const changed = t.street !== streetBefore || t.board.length !== boardBefore;
    if (changed && streetBefore !== STREET.WAITING) {
      G.busy = true;
      await sleep(450);
      await collectBets();
      const contestingN = t.players.filter(q => q.inHand && !q.folded).length;
      const runout = t.street === STREET.HANDOVER && t.result.showdown && t.board.length > boardBefore && contestingN > 1;
      if (runout && t.board.length - boardBefore > 1) {
        flash('VA BANQUE!', '#ffb347', 'rgba(255,120,30,.9)', 1300);
        await sleep(300);
        await revealHands(false);
        await sleep(500);
      }
      await revealBoard(boardBefore);
      G.lastAct = G.lastAct.map((a, i) => (G.folded[i] || (t.players[i].allIn && a)) ? a : null);
      G.busy = false;
      renderSeats();
    }
  }

  async function collectBets() {
    const L = G.L;
    const fl = [];
    let any = false;
    G.dispBet.forEach((v, i) => {
      if (v > 0) { any = true; fl.push(chipsFly(L.bets[i], [L.pot[0], L.pot[1] - 40], v, 450, 30)); }
    });
    if (!any) return;
    Snd.play('chipsBig', 0.7);
    const sum = G.dispBet.reduce((a, b) => a + b, 0);
    G.dispBet.fill(0); renderBets();
    await Promise.all(fl);
    G.potShown += sum;
    renderPot();
    potEl.animate([{ transform: 'translate(-50%,-50%) scale(1.3)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: dur(300), easing: 'ease-out' });
  }

  async function revealBoard(from) {
    const t = G.table, L = G.L;
    const groups = [];
    if (from < 3 && t.board.length >= 3) groups.push([[0, 1, 2], 'FLOP', '#7ee0ff', 'rgba(60,180,255,.9)']);
    if (from < 4 && t.board.length >= 4) groups.push([[3], 'TURN', '#ffb347', 'rgba(255,140,40,.9)']);
    if (from < 5 && t.board.length >= 5) groups.push([[4], 'RIVER', '#ff7a8a', 'rgba(255,60,90,.9)']);
    for (let gi = 0; gi < groups.length; gi++) {
      const [idxs, label, col, glow] = groups[gi];
      flash(label, col, glow, 1100);
      const cw = L.cwBoard;
      const flights = idxs.map((idx, k) => {
        const el = makeCardEl(t.board[idx], cw);
        const c = { el, card: t.board[idx], cw, place: { kind: 'board', idx } };
        G.cards.push(c);
        const [x, y] = L.board[idx];
        el.style.transform = tf(L.deck[0], L.deck[1], -20, 0.6, cw);
        el.style.opacity = 0;
        cardsLayer.append(el);
        return new Promise(res => setTimeout(res, dur(k * 110))).then(() => {
          el.style.opacity = 1; Snd.play('deal', 0.7);
          return tween(el, tf(x, y, 0, 1, cw), 380, 'cubic-bezier(.3,.8,.3,1.1)');
        }).then(() => c);
      });
      const cs = await Promise.all(flights);
      await sleep(150);
      for (const c of cs) {
        flip(c); Snd.play('flip');
        const [x, y] = L.board[c.place.idx];
        burst(x, y, 12, { speed: 3.5, colors: [col, '#ffffff'] });
        await sleep(170);
      }
      G.boardShown = Math.max(...idxs) + 1;
      renderPot();
      if (sideMode === 'ranks') fillSide();
      await sleep(gi < groups.length - 1 ? 750 : 300);
    }
  }

  async function foldToss(seat) {
    const t = G.table;
    G.folded[seat] = true;
    const cs = holeCards(seat);
    renderSeats();
    await Promise.all(cs.map((c, k) => {
      c.place = { kind: 'fold', seat, idx: c.place.idx };
      const dst = placeFor(c.place, c.cw);
      const curr = c.el.style.transform;
      const to = tf(dst.x, dst.y, dst.rot, 1, c.cw);
      c.el.style.transform = to;
      const a = c.el.animate([
        { transform: curr },
        { transform: tf(dst.x, dst.y - 50, dst.rot + 200, 1.15, c.cw), offset: 0.6 },
        { transform: to },
      ], { duration: dur(520), delay: dur(k * 80), easing: 'cubic-bezier(.4,.2,.4,1)', fill: 'backwards' });
      return a.finished.catch(() => {}).then(() => {
        flip(c, true);
        c.el.classList.add('dim');
        Snd.play('flip', 0.6);
      });
    }));
    G.revealed[seat] = true;
    if (t.players[seat]) logLine(`${t.players[seat].name} miał(a): ${t.players[seat].hole.map(cardText).join(' ')}`);
    await sleep(200);
  }

  async function revealHands(withNames) {
    const t = G.table;
    for (let i = 0; i < t.players.length; i++) {
      const p = t.players[i];
      if (!p.inHand || G.folded[i] || G.revealed[i] || i === G.me) continue;
      const cs = holeCards(i);
      for (const c of cs) { flip(c); Snd.play('flip'); await sleep(140); }
      G.revealed[i] = true;
      const [ax, ay] = seatCardAnchor(i);
      burst(ax, ay, 10, { speed: 3 });
      await sleep(180);
    }
    if (withNames && t.board.length === 5) {
      G.handName = [];
      t.players.forEach((p, i) => {
        if (p.inHand && !G.folded[i]) G.handName[i] = P.handName(P.evalBest(t.board.concat(p.hole)));
      });
      renderSeats();
    }
  }

  // Najlepsze 5 kart (do podświetlenia)
  function bestFiveCards(cards) {
    let best = -1, pick = null;
    const n = cards.length;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++)
      for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
        const v = P.evalFive(cards[a], cards[b], cards[c], cards[d], cards[e]);
        if (v > best) { best = v; pick = [cards[a], cards[b], cards[c], cards[d], cards[e]]; }
      }
    return pick || [];
  }

  async function finishHand() {
    const t = G.table, L = G.L, r = t.result;
    G.busy = true;
    renderSeats();
    await collectBets();
    const winners = new Set();
    r.won.forEach((w, i) => { if (w > 0) winners.add(i); });
    G.winnerSet = winners;
    if (r.showdown) {
      await revealHands(true);
      await sleep(400);
      // podświetl najlepsze karty głównego zwycięzcy
      const main = r.pots[0].winners[0];
      const best = bestFiveCards(t.board.concat(t.players[main].hole));
      for (const c of G.cards) {
        const used = best.some(b => b.r === c.card.r && b.s === c.card.s) && (c.place.kind === 'board' || c.place.seat === main);
        if (used) c.el.classList.add('glow');
        else if (c.place.kind === 'board' || c.place.seat === main) c.el.classList.add('dim');
      }
    }
    t.players.forEach((p, i) => {
      if (winners.has(i)) seatEls[i].classList.add('winner');
      else if (p.inHand && !G.folded[i] && r.showdown) seatEls[i].classList.add('loser');
    });
    // komunikat o zwycięzcy
    const names = [...winners].map(i => t.players[i].name);
    const mainHand = r.showdown ? P.handName(r.hands[[...winners][0]]) : '';
    let msg;
    if (winners.size === 1) {
      const w = [...winners][0];
      msg = w === G.me ? 'WYGRYWASZ!' : `${names[0].toUpperCase()} WYGRYWA`;
    } else msg = 'PODZIAŁ PULI';
    flash(msg, '#ffd24d', 'rgba(255,200,60,.95)', 1800);
    if (winners.has(G.me)) { Snd.play('win'); confetti(); } else Snd.play('chipsBig');
    await sleep(500);
    // żetony do zwycięzców
    const fl = [];
    winners.forEach(i => {
      fl.push(chipsFly([L.pot[0], L.pot[1] - 40], i === G.me ? [L.pile[0], L.pile[1] - 10] : L.seats[i], r.won[i], 650, 60).then(() => {
        G.pendingWin[i] = 0;
        floatText(L.seats[i][0], L.seats[i][1] - 90, '+' + fmt(r.won[i]));
        burst(L.seats[i][0], L.seats[i][1], 30, { speed: 6 });
        renderSeats(); renderPiles();
      }));
    });
    G.potShown = 0; renderPot();
    await Promise.all(fl);
    logLine(r.pots.map((pot, k) => `${k === 0 ? 'Pula' : 'Pula boczna'} ${fmt(pot.amount)}: ${pot.winners.map(i => t.players[i].name).join(', ')}${r.showdown ? ' (' + P.handName(r.hands[pot.winners[0]]) + ')' : ''}`).join(' · '));
    await sleep(1300);
    G.busy = false;
    showEndOverlay(winners, mainHand);
  }

  // ------------------------------------------------------------ Okno końca rozdania
  function showEndOverlay(winners, mainHand) {
    const t = G.table, r = t.result;
    overlayHost.innerHTML = '';
    const ov = h('div', 'overlay');
    const d = h('div', 'dialog');
    const me = t.players[G.me];
    if (me.chips <= 0) { showGameOver(); return; }
    d.append(h('h2', '', 'KONIEC ROZDANIA'), h('div', 'line'));
    const won = r.won[G.me];
    if (winners.has(G.me) && winners.size === 1) d.append(h('div', 'big', `Wygrywasz ${fmt(won)}!`));
    else if (winners.size === 1) { const w = [...winners][0]; d.append(h('div', 'big', `${t.players[w].name} wygrywa ${fmt(r.won[w])}`)); }
    else d.append(h('div', 'big', 'Podział puli: ' + [...winners].map(i => `${t.players[i].name} ${fmt(r.won[i])}`).join(', ')));
    if (mainHand) d.append(h('div', 'hand', mainHand));
    else d.append(h('p', 'wait', 'Wszyscy inni spasowali'));
    if (r.pots.length > 1) {
      d.append(h('p', 'wait', r.pots.slice(1).map((pot) => `Pula boczna ${fmt(pot.amount)} → ${pot.winners.map(i => t.players[i].name).join(', ')}`).join('\n')));
    }
    const delta = me.chips - (G.chipsAtStart || START_CHIPS);
    d.append(h('div', 'mychips', `Twoje żetony: ${fmt(me.chips)}`));
    const btn = h('button', 'gold', 'Graj dalej');
    btn.onclick = () => { Snd.init(); Snd.play('click'); btn.disabled = true; closeOverlay().then(newHand); };
    d.append(btn);
    d.append(h('p', 'wait', 'Jesteś twórcą stołu — ty decydujesz, kiedy rusza następne rozdanie.'));
    ov.append(d); overlayHost.append(ov);
    requestAnimationFrame(() => ov.classList.add('show'));
    G.overlayBtn = btn;
    if (G.auto && G.autoNext !== false) setTimeout(() => btn.click(), dur(400));
    void delta;
  }
  function closeOverlay() {
    const ov = overlayHost.querySelector('.overlay');
    if (!ov) return Promise.resolve();
    ov.classList.remove('show');
    return fade(ov, [{ opacity: 1 }, { opacity: 0 }], 300).then(() => ov.remove());
  }
  function showGameOver() {
    overlayHost.innerHTML = '';
    const ov = h('div', 'overlay');
    const d = h('div', 'dialog');
    d.append(h('h2', '', 'KONIEC GRY'), h('div', 'line'), h('p', '', 'Skończyły ci się żetony.\nZacznij od nowa z pełnym stosem!'));
    const btn = h('button', 'gold', 'Nowa gra');
    btn.onclick = () => {
      Snd.play('click');
      G.gameOvers = (G.gameOvers || 0) + 1;
      G.table.players.forEach(p => { p.chips = START_CHIPS; });
      G.handNo = 0; G.history = [];
      closeOverlay().then(newHand);
    };
    const menu = h('button', '', 'Menu');
    menu.style.minWidth = '260px'; menu.style.marginTop = '10px';
    menu.onclick = () => { overlayHost.innerHTML = ''; clearHandVisuals(); G.table = null; seatsLayer.innerHTML = ''; midLayer.querySelectorAll('.bet,.slot').forEach(e => e.remove()); renderPile(myPile, 0); renderPile(potPile, 0); potEl.textContent = ''; streetEl.textContent = ''; panel.className = 'hidden'; showMenu(); };
    d.append(btn, h('br'), menu);
    ov.append(d); overlayHost.append(ov);
    requestAnimationFrame(() => ov.classList.add('show'));
    if (G.auto) setTimeout(() => btn.click(), dur(400));
  }

  // ------------------------------------------------------------ Ruch gracza
  function humanTurn() {
    const t = G.table;
    return new Promise(resolve => {
      G.resolveHuman = (d) => { G.resolveHuman = null; hidePanel(); resolve(d); };
      const blind = t.blindStage > 0;
      Snd.play('turn');
      flash(blind ? 'WPŁAĆ CIEMNĄ' : 'TWÓJ RUCH', '#ffd24d', 'rgba(255,200,60,.85)', 1000);
      showPanel();
    });
  }
  function hidePanel() {
    panel.className = 'hidden';
    renderPile(ghostPile, 0);
  }
  function showPanel() {
    const t = G.table;
    const Lg = t.legal();
    const me = t.players[G.me];
    panel.innerHTML = '';
    panel.className = 'myturn';
    const send = (action, raiseTo) => {
      Snd.play('click');
      panel.querySelectorAll('button,input').forEach(b => { b.disabled = true; });
      if (G.resolveHuman) G.resolveHuman({ action, raiseTo });
    };
    if (Lg.postBlind) {
      panel.append(h('div', 'title', Lg.bigBlind ? 'Twoja kolej: DUŻA CIEMNA' : 'Twoja kolej: MAŁA CIEMNA'));
      panel.append(h('div', 'msg', 'Ciemna to obowiązkowa stawka na start rozdania.'));
      const row = h('div', 'row');
      const b = h('button', Lg.bigBlind ? 'bbtn' : 'sbtn', `Wpłać ${fmt(Lg.blindAmount)}`);
      b.style.minWidth = '220px'; b.style.fontSize = '18px';
      b.onclick = () => send(ACT.POST_BLIND, 0);
      row.append(b); panel.append(row);
      renderPile(ghostPile, Lg.blindAmount);
      return;
    }
    const toCall = Lg.callAmount;
    panel.append(h('div', 'title', toCall > 0 ? `TWÓJ RUCH — do sprawdzenia ${fmt(toCall)}` : 'TWÓJ RUCH'));
    const row = h('div', 'row');
    const bFold = h('button', 'fold', 'Pas'); bFold.onclick = () => send(ACT.FOLD, 0);
    row.append(bFold);
    if (Lg.check) { const b = h('button', 'call', 'Czekaj'); b.onclick = () => send(ACT.CHECK, 0); row.append(b); }
    if (Lg.call) {
      const allIn = toCall >= me.chips;
      const b = h('button', allIn ? 'allin' : 'call', allIn ? `Va banque ${fmt(toCall)}` : `Sprawdź ${fmt(toCall)}`);
      b.onclick = () => send(ACT.CALL, 0); row.append(b);
    }
    panel.append(row);
    if (Lg.raise) {
      const row2 = h('div', 'row');
      const range = h('input'); range.type = 'range';
      range.min = Lg.minRaiseTo; range.max = Lg.maxRaiseTo; range.step = SB; range.value = Lg.minRaiseTo;
      const bRaise = h('button', 'raise');
      const bAll = h('button', 'allin', `Va banque ${fmt(Lg.maxRaiseTo)}`);
      const myBet = me.bet;
      const upd = () => {
        let v = Math.round(+range.value);
        if (+range.value >= Lg.maxRaiseTo) v = Lg.maxRaiseTo;
        v = Math.max(Lg.minRaiseTo, Math.min(Lg.maxRaiseTo, v));
        bRaise.textContent = v >= Lg.maxRaiseTo ? `Va banque ${fmt(v)}` : (t.currentBet > 0 ? `Podbij do ${fmt(v)}` : `Postaw ${fmt(v)}`);
        bRaise.dataset.v = v;
        renderPile(ghostPile, v - myBet);
      };
      range.oninput = () => { upd(); Snd.play('click', 0.5); };
      upd();
      bRaise.onclick = () => send(ACT.RAISE, +bRaise.dataset.v);
      bAll.onclick = () => send(ACT.RAISE, Lg.maxRaiseTo);
      const pot = G.potShown + G.dispBet.reduce((a, b) => a + b, 0);
      const quick = (label, val) => {
        const b = h('button', 'small', label);
        b.onclick = () => { range.value = Math.max(Lg.minRaiseTo, Math.min(Lg.maxRaiseTo, Math.round(val / SB) * SB)); upd(); };
        return b;
      };
      row2.append(range, bRaise);
      const row3 = h('div', 'row');
      row3.append(quick('Min', Lg.minRaiseTo), quick('½ puli', t.currentBet + toCall + pot / 2), quick('Pula', t.currentBet + toCall + pot), bAll);
      panel.append(row2, row3);
    }
  }

  // ------------------------------------------------------------ Uruchomienie
  function boot() {
    buildDom();
    relayout();
    showMenu();
    // ładne tło w menu: pusty stół
  }
  G.startGame = startGame;
  G.newHand = newHand;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
