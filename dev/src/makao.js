// makao.js — interfejs i animacje Makao (styl strony z grami).
(function () {
  'use strict';
  const M = window.MakaoCore;
  const Snd = window.Snd;

  const G = {
    speed: 1, auto: false, seed: undefined,
    L: null, scale: 1, g: null, name: 'Gracz', first: 0, games: 0,
    sel: [], els: new Map(), hidden: new Set(), resolve: null, busy: false,
    hubUrl: (window.MK_HUB_URL !== undefined ? window.MK_HUB_URL : 'index.html'),
  };
  window.MakaoGame = G;

  const BOTS = ['Marek', 'Ania', 'Kuba'];
  const AVATAR = [['#6fb4ff', '#1d4f9c'], ['#ff8a5c', '#a3321a'], ['#ff7ab8', '#9c1f63'], ['#7be08a', '#1d7a37']];
  const SUITS = ['♣', '♦', '♥', '♠'];
  const SUIT_NAME = ['trefl', 'karo', 'kier', 'pik'];
  const RANKS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

  // ------------------------------------------------------------ Narzędzia
  const $ = (s, el) => (el || document).querySelector(s);
  function h(tag, cls, text) { const el = document.createElement(tag); if (cls) el.className = cls; if (text !== undefined) el.textContent = text; return el; }
  const sleep = ms => new Promise(r => setTimeout(r, ms * G.speed));
  const dur = ms => Math.max(1, ms * G.speed);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rankStr = r => RANKS[r] || String(r);
  const cardName = c => rankStr(c.r) + SUITS[c.s];
  function at(el, x, y) { el.style.left = x + 'px'; el.style.top = y + 'px'; }
  function tween(el, to, ms, easing) {
    const from = el.style.transform || 'none';
    el.style.transform = to;
    return el.animate([{ transform: from }, { transform: to }], { duration: dur(ms), easing: easing || 'cubic-bezier(.25,.8,.3,1)' }).finished.catch(() => {});
  }
  function fade(el, frames, ms) { return el.animate(frames, { duration: dur(ms), easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}); }
  const tf = (x, y, rot, s, cw) => `translate(${(x - cw / 2).toFixed(1)}px, ${(y - cw * 0.707).toFixed(1)}px) rotate(${rot || 0}deg) scale(${s || 1})`;

  // ------------------------------------------------------------ DOM
  let stage, bgCanvas, fxCanvas, seatsLayer, midLayer, pileLayer, cardsLayer, uiLayer, overlayHost, menuEl;
  let panel, hud, side, statusEl, drawEl, meEl;
  const seatEls = [], fans = [];

  function buildDom() {
    const vp = h('div'); vp.id = 'viewport';
    bgCanvas = h('canvas'); bgCanvas.id = 'bg';
    stage = h('div'); stage.id = 'stage';
    seatsLayer = h('div', 'layer'); midLayer = h('div', 'layer'); pileLayer = h('div', 'layer'); cardsLayer = h('div', 'layer');
    fxCanvas = h('canvas'); fxCanvas.id = 'fx';
    uiLayer = h('div', 'layer'); uiLayer.style.zIndex = 65;
    overlayHost = h('div', 'layer'); overlayHost.style.zIndex = 70;
    menuEl = h('div'); menuEl.id = 'menu';
    pileLayer.style.zIndex = 2; cardsLayer.style.zIndex = 3;
    stage.append(seatsLayer, midLayer, pileLayer, cardsLayer, fxCanvas, uiLayer, overlayHost, menuEl);
    vp.append(bgCanvas, stage); document.body.append(vp);

    drawEl = h('div', 'drawpile');
    drawEl.onclick = () => { if (G.resolve && canDrawNow()) act('draw'); };
    statusEl = h('div', 'status');
    midLayer.append(drawEl, statusEl);

    hud = h('div'); hud.id = 'hudTop';
    const row = h('div', 'btnrow');
    const bRules = h('button', 'small', 'Zasady'); bRules.onclick = () => toggleSide();
    row.append(bRules);
    hud.append(h('h1', '', 'MAKAO'), h('div', 'sub', 'Ty + 3 boty · 5 kart na start'), row);
    hud.children[1].id = 'hudSub';
    const right = h('div'); right.id = 'hudRight';
    const bSound = h('button', 'small', 'Dźwięki: wł.'); bSound.id = 'soundBtn';
    bSound.onclick = () => { Snd.init(); const on = Snd.toggle(); bSound.textContent = 'Dźwięki: ' + (on ? 'wł.' : 'wył.'); };
    right.append(bSound);
    if (G.hubUrl) { const b = h('button', 'small', '← Wszystkie gry'); b.onclick = () => { location.href = G.hubUrl; }; right.append(b); }
    meEl = h('div', 'seat me'); meEl.id = 'me';
    panel = h('div'); panel.id = 'panel'; panel.className = 'hidden';
    side = h('div', 'side'); side.style.display = 'none';
    uiLayer.append(hud, right, meEl, panel, side);
    hud.style.display = 'none'; right.style.display = 'none'; meEl.style.display = 'none';
    window.addEventListener('resize', relayout);
    document.addEventListener('pointerdown', () => Snd.init());
    document.addEventListener('keydown', e => {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (e.key.toLowerCase() === 'm' && G.resolve) sayMakao();
      if ((e.key === 'Enter' || e.key === ' ') && G.resolve && G.sel.length) { e.preventDefault(); playSelected(); }
    });
  }

  // ------------------------------------------------------------ Układ
  function computeLayout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const portrait = vw / vh < 0.8;
    let L;
    if (!portrait) {
      L = { W: 1600, H: 900, cx: 800, cy: 380, rx: 570, ry: 250, cwPile: 92, cwHand: 92, cwBot: 44,
        seats: [null, [205, 400], [800, 80], [1395, 400]], fans: [null, [205, 300], [800, 175], [1395, 300]],
        draw: [700, 370], discard: [880, 370], status: [800, 525], handY: 740, handX: 680, handW: 860, logo: [800, 265] };
    } else {
      const W = 560, H = Math.round(Math.min(1300, Math.max(900, W * vh / vw)));
      L = { W, H, cx: 280, cy: Math.round(H * 0.4), rx: 262, ry: Math.round(H * 0.3), cwPile: 70, cwHand: 70, cwBot: 32,
        seats: [null, [74, Math.round(H * 0.33)], [280, Math.round(H * 0.12)], [486, Math.round(H * 0.33)]],
        fans: [null, [74, Math.round(H * 0.33) - 74], [280, Math.round(H * 0.12) + 62], [486, Math.round(H * 0.33) - 74]],
        draw: [205, Math.round(H * 0.41)], discard: [355, Math.round(H * 0.41)], status: [280, Math.round(H * 0.51)],
        handY: Math.round(H * 0.655), handX: 280, handW: 520, logo: [280, Math.round(H * 0.3)] };
    }
    L.portrait = portrait;
    const s = Math.min(vw / L.W, vh / L.H);
    L.scale = s; L.offX = (vw - L.W * s) / 2; L.offY = (vh - L.H * s) / 2;
    return L;
  }
  function relayout() {
    const L = computeLayout();
    G.L = L; G.scale = L.scale;
    document.body.classList.toggle('portrait', L.portrait);
    stage.style.width = L.W + 'px'; stage.style.height = L.H + 'px';
    stage.style.transform = `translate(${L.offX}px, ${L.offY}px) scale(${L.scale})`;
    drawBackdrop(); sizeFx();
    at(statusEl, L.status[0], L.status[1]);
    meEl.style.top = L.portrait ? (L.H - 290) + 'px' : '';
    seatEls.forEach((el, i) => { if (el && L.seats[i]) at(el, L.seats[i][0], L.seats[i][1]); });
    if (G.g) { renderDrawPile(); placeDiscard(); renderFans(); layoutHand(false); }
  }

  // ------------------------------------------------------------ Tło
  function drawBackdrop() {
    const L = G.L, dpr = Math.min(window.devicePixelRatio || 1, 2), k = L.scale * dpr;
    const vw = window.innerWidth, vh = window.innerHeight;
    bgCanvas.width = Math.round(vw * dpr); bgCanvas.height = Math.round(vh * dpr);
    bgCanvas.style.width = vw + 'px'; bgCanvas.style.height = vh + 'px';
    const c = bgCanvas.getContext('2d');
    c.setTransform(k, 0, 0, k, L.offX * dpr, L.offY * dpr);
    const X0 = -L.offX / L.scale, Y0 = -L.offY / L.scale, W = vw / L.scale, H = vh / L.scale;
    let g = c.createRadialGradient(L.cx, L.cy - L.ry * 0.3, 50, L.cx, L.cy, Math.max(W, H) * 0.8);
    g.addColorStop(0, '#4a0d1a'); g.addColorStop(0.45, '#22060f'); g.addColorStop(1, '#060208');
    c.fillStyle = g; c.fillRect(X0, Y0, W, H);
    c.save(); c.translate(X0 + W / 2, Y0 + H / 2); c.rotate(-0.35);
    c.font = '28px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const D = Math.max(W, H) * 1.2; let n = 0;
    for (let y = -D / 2; y < D / 2; y += 70) for (let x = -D / 2; x < D / 2; x += 70) {
      c.fillStyle = (n % 4 === 1 || n % 4 === 2) ? 'rgba(255,90,110,.045)' : 'rgba(255,215,140,.04)';
      c.fillText(SUITS[n % 4], x + ((y / 70) % 2 ? 35 : 0), y); n++;
    }
    c.restore();
    const rng = M.makeRng(23);
    for (let i = 0; i < 46; i++) {
      const x = X0 + rng() * W, y = Y0 + rng() * H, r = 18 + rng() * 70, a = 0.03 + rng() * 0.08, gold = rng() < 0.7;
      g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, gold ? `rgba(255,200,110,${a})` : `rgba(255,80,110,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    const ell = (rx, ry) => { c.beginPath(); c.ellipse(L.cx, L.cy, rx, ry, 0, 0, Math.PI * 2); };
    c.save(); c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = 60; c.shadowOffsetY = 25;
    ell(L.rx + 46, L.ry + 46); c.fillStyle = '#1a0b04'; c.fill(); c.restore();
    g = c.createLinearGradient(0, L.cy - L.ry - 46, 0, L.cy + L.ry + 46);
    g.addColorStop(0, '#7a4420'); g.addColorStop(0.5, '#4a230d'); g.addColorStop(1, '#2a1206');
    ell(L.rx + 46, L.ry + 46); c.fillStyle = g; c.fill();
    c.save(); ell(L.rx + 46, L.ry + 46); c.clip(); c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 1;
    for (let i = 0; i < 9; i++) { ell(L.rx + 6 + i * 4.5, L.ry + 6 + i * 4.5); c.stroke(); }
    c.restore();
    ell(L.rx + 14, L.ry + 14); c.fillStyle = '#16090a'; c.fill();
    ell(L.rx + 12, L.ry + 12); c.strokeStyle = 'rgba(255,210,77,.55)'; c.lineWidth = 2; c.stroke();
    g = c.createRadialGradient(L.cx, L.cy - L.ry * 0.25, 30, L.cx, L.cy, Math.max(L.rx, L.ry));
    g.addColorStop(0, '#2a9a5a'); g.addColorStop(0.6, '#17693c'); g.addColorStop(1, '#0b3f23');
    ell(L.rx, L.ry); c.fillStyle = g; c.fill();
    c.save(); ell(L.rx, L.ry); c.clip();
    for (let i = 0; i < 8000; i++) {
      const x = L.cx + (rng() * 2 - 1) * L.rx, y = L.cy + (rng() * 2 - 1) * L.ry;
      c.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.035)'; c.fillRect(x, y, 1.4, 1.4);
    }
    g = c.createRadialGradient(L.cx, L.cy, Math.min(L.rx, L.ry) * 0.7, L.cx, L.cy, Math.max(L.rx, L.ry));
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
    c.fillStyle = g; c.fillRect(X0, Y0, W, H);
    c.restore();
    ell(L.rx - 40, L.ry - 40); c.strokeStyle = 'rgba(255,215,120,.2)'; c.lineWidth = 2; c.setLineDash([10, 8]); c.stroke(); c.setLineDash([]);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `bold ${L.portrait ? 34 : 44}px Georgia, serif`; c.fillStyle = 'rgba(255,230,160,.13)';
    c.fillText('MAKAO', L.logo[0], L.logo[1]);
  }

  // ------------------------------------------------------------ Cząsteczki
  const parts = []; let fxRunning = false;
  function sizeFx() {
    const L = G.L, dpr = Math.min(window.devicePixelRatio || 1, 2);
    fxCanvas.width = Math.round(L.W * L.scale * dpr); fxCanvas.height = Math.round(L.H * L.scale * dpr);
    fxCanvas.getContext('2d').setTransform(L.scale * dpr, 0, 0, L.scale * dpr, 0, 0);
  }
  function burst(x, y, n, opts) {
    opts = opts || {};
    const colors = opts.colors || ['#ffd966', '#fff2b0', '#ffb733'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (opts.speed || 5) * (0.3 + Math.random());
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0.1, life: 1, decay: 0.015 + Math.random() * 0.02, color: colors[i % colors.length], size: 2 + Math.random() * 2.5, shape: 'dot', rot: 0, vr: 0 });
    }
    if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxTick); }
  }
  function confetti() {
    const L = G.L, cols = ['#ffd24d', '#ff4d6a', '#4dc3ff', '#7dff7a', '#ffffff', '#c77dff'];
    for (let i = 0; i < 160; i++) parts.push({ x: Math.random() * L.W, y: -20 - Math.random() * 200, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3,
      g: 0.05, life: 1, decay: 0.004 + Math.random() * 0.004, color: cols[i % cols.length], size: 6 + Math.random() * 6, shape: 'rect', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3 });
    if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxTick); }
  }
  function fxTick() {
    const c = fxCanvas.getContext('2d'), L = G.L;
    c.clearRect(0, 0, L.W, L.H);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.985; p.rot += p.vr; p.life -= p.decay;
      if (p.life <= 0 || p.y > L.H + 30) { parts.splice(i, 1); continue; }
      c.globalAlpha = Math.min(1, p.life * 1.5); c.fillStyle = p.color;
      if (p.shape === 'rect') { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); c.restore(); }
      else { c.beginPath(); c.arc(p.x, p.y, p.size, 0, Math.PI * 2); c.fill(); }
    }
    c.globalAlpha = 1;
    if (parts.length) requestAnimationFrame(fxTick); else fxRunning = false;
  }

  // ------------------------------------------------------------ Karty
  function makeCardEl(card, cw) {
    const el = h('div', 'card');
    el.style.setProperty('--cw', cw + 'px');
    const inner = h('div', 'inner'), back = h('div', 'back'), face = h('div', 'face');
    if (card) {
      if (card.s === 1 || card.s === 2) face.classList.add('red');
      const mk = (cls) => { const d = h('div', cls); d.append(document.createTextNode(rankStr(card.r)), h('small', '', SUITS[card.s])); return d; };
      face.append(mk('corner'), h('div', 'pip', SUITS[card.s]), mk('corner br'));
    }
    inner.append(back, face); el.append(inner);
    return el;
  }

  // stos do dobierania
  function renderDrawPile() {
    const L = G.L, cw = L.cwPile, n = G.g ? G.g.draw.length : 0;
    drawEl.innerHTML = '';
    const layers = Math.min(5, Math.ceil(n / 8));
    for (let i = 0; i < layers; i++) {
      const c = makeCardEl(null, cw);
      c.style.transform = tf(L.draw[0] - i * 1.2, L.draw[1] - i * 1.8, 0, 1, cw);
      drawEl.append(c);
    }
    const lab = h('div', 'label', n ? `Talia: ${n}` : 'Talia pusta');
    lab.style.left = L.draw[0] + 'px'; lab.style.top = (L.draw[1] + cw * 0.707 + 8) + 'px';
    drawEl.append(lab);
  }
  // stos odrzuconych: ostatnie karty, lekko rozrzucone
  const discardEls = [];
  function discardSpot(k) {
    const L = G.L;
    const seed = (k * 9301 + 49297) % 233280 / 233280;
    return { x: L.discard[0] + (seed - 0.5) * 14, y: L.discard[1] + ((seed * 7) % 1 - 0.5) * 10, rot: (seed - 0.5) * 24 };
  }
  function placeDiscard() {
    discardEls.forEach(d => { const p = discardSpot(d.k); d.el.style.transform = tf(p.x, p.y, p.rot, 1, G.L.cwPile); });
  }
  function resetDiscard() {
    discardEls.forEach(d => d.el.remove()); discardEls.length = 0;
    const top = G.g.top();
    addDiscardEl(top, null);
  }
  let discardCounter = 0;
  function addDiscardEl(card, el) {
    const L = G.L, cw = L.cwPile;
    if (!el) { el = makeCardEl(card, cw); el.classList.add('up'); }
    el.classList.remove('mine', 'can', 'sel', 'no');
    el.style.setProperty('--cw', cw + 'px');
    el.onclick = null;
    const o = el.querySelector('.order'); if (o) o.remove();
    const k = discardCounter++;
    const p = discardSpot(k);
    el.style.transform = tf(p.x, p.y, p.rot, 1, cw);
    pileLayer.append(el);
    discardEls.push({ el, k, card });
    while (discardEls.length > 7) discardEls.shift().el.remove();
    return p;
  }

  // wachlarze botów (koszulki)
  function renderFans() {
    const L = G.L, g = G.g;
    fans.forEach(f => f && f.remove());
    for (let i = 1; i < 4; i++) {
      const f = h('div', 'layer');
      const n = g.players[i].hand.length, cw = L.cwBot;
      const show = Math.min(n, 12);
      const spread = Math.min(cw * 0.34, (L.portrait ? 120 : 180) / Math.max(1, show));
      for (let k = 0; k < show; k++) {
        const c = makeCardEl(null, cw);
        const off = (k - (show - 1) / 2);
        c.style.transform = tf(L.fans[i][0] + off * spread, L.fans[i][1] + Math.abs(off) * 1.5, off * 5, 1, cw);
        f.append(c);
      }
      cardsLayer.prepend(f); fans[i] = f;
      const cnt = seatEls[i] && seatEls[i].querySelector('.count');
      if (cnt) cnt.textContent = n === 1 ? '1 karta' : (n >= 2 && n <= 4 ? `${n} karty` : `${n} kart`);
    }
  }

  // moja ręka
  function handPos(k, n) {
    const L = G.L, cw = L.cwHand;
    let spacing = Math.min(cw * 0.78, (L.handW - cw) / Math.max(1, n - 1));
    if (L.portrait && n > 7) {
      // dwa rzędy na telefonie
      const perRow = Math.ceil(n / 2), row = k < perRow ? 0 : 1, kk = row ? k - perRow : k, nn = row ? n - perRow : perRow;
      spacing = Math.min(cw * 0.78, (L.handW - cw) / Math.max(1, nn - 1));
      return { x: L.handX + (kk - (nn - 1) / 2) * spacing, y: L.handY + row * cw * 0.95, rot: 0 };
    }
    const off = k - (n - 1) / 2;
    return { x: L.handX + off * spacing, y: L.handY + Math.abs(off) * Math.abs(off) * 0.6, rot: off * 1.8 };
  }
  function sortHand() {
    const hand = G.g.players[0].hand;
    hand.sort((a, b) => a.s - b.s || a.r - b.r);
  }
  function layoutHand(animate) {
    const hand = G.g.players[0].hand, n = hand.length, cw = G.L.cwHand;
    const moves = [];
    hand.forEach((c, k) => {
      if (G.hidden.has(c)) return;
      let el = G.els.get(c);
      if (!el) { el = makeMineEl(c); G.els.set(c, el); cardsLayer.append(el); }
      el.style.zIndex = 10 + k;
      el.style.setProperty('--cw', cw + 'px');
      const p = handPos(k, n);
      const t = tf(p.x, p.y, p.rot, 1, cw);
      if (animate) moves.push(tween(el, t, 320)); else el.style.transform = t;
    });
    return Promise.all(moves);
  }
  function makeMineEl(c) {
    const el = makeCardEl(c, G.L.cwHand);
    el.classList.add('mine', 'up');
    el.onclick = () => onCardClick(c, el);
    return el;
  }
  function markPlayable() {
    const g = G.g, mine = g.cur === 0 && G.resolve && !g.winner >= 0;
    const play = mine ? g.playableCards() : [];
    const selRank = G.sel.length ? G.sel[0].r : null;
    g.players[0].hand.forEach(c => {
      const el = G.els.get(c); if (!el) return;
      const sel = G.sel.includes(c);
      const can = mine && (selRank === null ? play.includes(c) : (c.r === selRank && !sel && !g.drawn && selRank !== 13));
      el.classList.toggle('sel', sel);
      el.classList.toggle('can', can && !sel);
      el.classList.toggle('no', mine && !can && !sel);
      let o = el.querySelector('.order');
      if (sel) { if (!o) { o = h('div', 'order'); el.append(o); } o.textContent = G.sel.indexOf(c) + 1; } else if (o) o.remove();
    });
  }

  // ------------------------------------------------------------ Miejsca graczy
  function plate(i, name) {
    const pl = h('div', 'plate');
    const av = h('div', 'avatar', name.charAt(0).toUpperCase());
    const [c1, c2] = AVATAR[i % AVATAR.length];
    av.style.background = `radial-gradient(circle at 35% 30%, ${c1}, ${c2})`;
    const info = h('div', 'info');
    info.append(h('div', 'top', name), h('div', 'count'));
    pl.append(av, info);
    return pl;
  }
  function buildSeats() {
    seatsLayer.innerHTML = ''; seatEls.length = 0;
    seatEls.push(null);
    for (let i = 1; i < 4; i++) {
      const el = h('div', 'seat');
      el.style.width = G.L.portrait ? '148px' : '200px';
      el.append(plate(i, G.g.players[i].name), h('div', 'pill'));
      seatsLayer.append(el); seatEls.push(el);
      at(el, G.L.seats[i][0], G.L.seats[i][1]);
    }
    meEl.innerHTML = '';
    meEl.append(plate(0, G.name), h('div', 'pill'));
    meEl.querySelector('.pill').style.display = 'none';
  }
  const PILL = { play: '#24a046', draw: '#4d5966', attack: '#a32a24', wait: '#e8891c', makao: '#c89b1a', demand: '#2b6cb3', suit: '#7a4fb3' };
  function setPill(i, text, kind) {
    const el = i === 0 ? meEl : seatEls[i]; if (!el) return;
    const pill = el.querySelector('.pill');
    pill.textContent = text; pill.style.display = text ? '' : 'none';
    pill.className = 'pill' + (kind === 'turn' ? ' turn' : '');
    pill.style.background = kind === 'turn' ? '' : (PILL[kind] || '#444');
    if (text) { void pill.offsetWidth; pill.classList.add('pop'); }
  }
  function renderTurn() {
    const g = G.g;
    for (let i = 0; i < 4; i++) {
      const el = i === 0 ? meEl : seatEls[i]; if (!el) continue;
      const t = g.cur === i && g.winner < 0;
      el.classList.toggle('turn', t);
      if (t) setPill(i, i === 0 ? 'TWÓJ RUCH' : 'Myśli…', 'turn');
      else if (g.players[i].wait > 0) setPill(i, `Czeka (${g.players[i].wait})`, 'wait');
    }
    const me = g.players[0].hand.length;
    $('.count', meEl).textContent = me === 1 ? '1 karta' : (me >= 2 && me <= 4 ? `${me} karty` : `${me} kart`);
  }
  function renderStatus() {
    const g = G.g;
    statusEl.innerHTML = '';
    const add = (cls, text) => statusEl.append(h('div', 'st ' + cls, text));
    if (g.pending && g.pending.type === 'draw') add('attack', `Atak: +${g.pending.amount} ${g.pending.amount < 5 ? 'karty' : 'kart'}${g.pending.back ? ' (do tyłu)' : ''}`);
    if (g.pending && g.pending.type === 'skip') add('stop', `Stop: czekanie ×${g.pending.amount}`);
    if (g.demand) add('demand', `Żądanie: ${g.demand.rank}`);
    if (g.suitReq !== null) add('suit' + (g.suitReq === 1 || g.suitReq === 2 ? ' red' : ''), `Kolor: ${SUITS[g.suitReq]} ${SUIT_NAME[g.suitReq]}`);
    if (g.top().r === 12 && !g.pending && !g.demand && g.suitReq === null) add('info', 'Dama — wszystko na damę');
  }

  // ------------------------------------------------------------ Napisy
  function flash(text, color, glow, ms) {
    const f = h('div', 'flash', text);
    f.style.color = color || '#ffd24d';
    f.style.textShadow = `0 0 24px ${glow || 'rgba(255,200,60,.8)'}, 0 4px 10px rgba(0,0,0,.85)`;
    f.style.top = G.L.portrait ? '24%' : '30%';
    if (G.L.portrait) f.style.fontSize = '34px';
    uiLayer.append(f);
    return f.animate([
      { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1.12)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.32 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.78 },
      { transform: 'translate(-50%,-60%) scale(1.05)', opacity: 0 },
    ], { duration: dur(ms || 1100), easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => f.remove());
  }
  function seatPos(i) {
    if (i === 0) { const r = $('.avatar', meEl).getBoundingClientRect(), sr = stage.getBoundingClientRect(); return [(r.left + r.width / 2 - sr.left) / G.scale, (r.top + r.height / 2 - sr.top) / G.scale]; }
    return G.L.seats[i];
  }
  function bubble(i, text, kind) {
    const [x, y] = i === 0 ? [G.L.handX, G.L.handY - G.L.cwHand * 0.9] : seatPos(i);
    const b = h('div', 'bubble', text);
    b.style.background = PILL[kind] || '#333';
    at(b, x, y - (i === 0 ? 30 : 62));
    uiLayer.append(b);
    b.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1.12)', opacity: 1, offset: 0.15 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%,-80%) scale(1)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%,-110%) scale(.95)', opacity: 0 },
    ], { duration: dur(1600), easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => b.remove());
  }

  // ------------------------------------------------------------ Zasady
  function toggleSide() {
    if (side.style.display !== 'none') { side.style.display = 'none'; return; }
    side.style.display = ''; side.innerHTML = '';
    side.append(h('h3', '', 'Zasady Makao'));
    const rules = [
      ['Cel', 'Pozbądź się wszystkich kart jako pierwszy.'],
      ['Ruch', 'Połóż kartę w tym samym kolorze albo tej samej figurze. Możesz położyć kilka kart tej samej figury naraz (klikaj po kolei).'],
      ['Brak', 'Nie masz czym zagrać? Dobierz kartę z talii — jeśli pasuje, możesz ją od razu zagrać.'],
      ['2, 3', 'Następny gracz bierze 2 / 3 karty, chyba że przebije kartą bojową.'],
      ['K♥', 'Następny gracz bierze 5 kart.'],
      ['K♠', 'Poprzedni gracz bierze 5 kart.'],
      ['Przebicie', 'Atak przebijasz kartą bojową (2, 3, K♥, K♠) w tym samym kolorze albo tej samej figurze — kary się sumują.'],
      ['4', 'Stop: następny gracz czeka kolejkę (można przebić czwórką).'],
      ['J', 'Żądanie: wybierasz figurę 5–10, wszyscy muszą ją dać (albo waleta). Trwa, aż kolejka wróci do ciebie.'],
      ['A', 'Zmiana koloru na wybrany (można przebić asem).'],
      ['Q', 'Dama na wszystko, wszystko na damę.'],
      ['Makao', 'Gdy zostaje ci jedna karta, kliknij MAKAO (albo klawisz M) przed zagraniem — inaczej bierzesz 5 kart karnych!'],
    ];
    rules.forEach(([k, v]) => { const d = h('div', 'rule'); d.append(h('b', '', k), document.createTextNode(' ' + v)); side.append(d); });
  }

  // ------------------------------------------------------------ Menu
  function showMenu() {
    menuEl.innerHTML = ''; menuEl.style.display = '';
    const d = h('div', 'dialog');
    d.append(h('div', 'suits', '♠ ♥ ♦ ♣'), h('h1', '', 'MAKAO'), h('div', 'subtitle', 'POLSKA KLASYKA'));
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
    d.append(lab, inp, go,
      h('div', 'note', 'Ty i 3 boty, po 5 kart. Pozbądź się kart jako pierwszy. Karty funkcyjne: 2, 3, 4, J, Q, A, K♥, K♠ — zasady znajdziesz w grze pod przyciskiem „Zasady”.'),
      h('div', 'note', 'Nie zapomnij powiedzieć MAKAO przy ostatniej karcie!'));
    if (G.hubUrl) { const a = h('a', '', '← Wszystkie gry'); a.href = G.hubUrl; a.style.cssText = 'display:inline-block;margin-top:14px;font-weight:700'; d.append(a); }
    menuEl.append(d);
  }
  function loadWins() { try { return JSON.parse(localStorage.getItem('makaoWins') || '{}') || {}; } catch (e) { return {}; } }
  function saveWins(w) { try { localStorage.setItem('makaoWins', JSON.stringify(w)); } catch (e) { /* brak */ } }

  function startGame(name) {
    G.name = name;
    menuEl.style.display = 'none';
    hud.style.display = ''; $('#hudRight').style.display = ''; meEl.style.display = '';
    $('#soundBtn').textContent = 'Dźwięki: ' + (Snd.on ? 'wł.' : 'wył.');
    newGame();
  }

  async function newGame() {
    overlayHost.innerHTML = '';
    G.els.forEach(el => el.remove()); G.els.clear(); G.hidden.clear();
    G.sel = [];
    const players = [{ name: G.name }].concat(BOTS.map(n => ({ name: n, isBot: true })));
    G.g = new M.Game(players, G.seed === undefined ? undefined : G.seed + G.games, G.first);
    G.games++;
    G.first = (G.first + 1) % 4;
    G.g.events = [];
    buildSeats();
    discardEls.forEach(d => d.el.remove()); discardEls.length = 0;
    renderDrawPile();
    statusEl.innerHTML = '';
    for (let i = 0; i < 4; i++) setPill(i, '', '');
    await dealAnimation();
    await loop();
  }

  async function dealAnimation() {
    const g = G.g, L = G.L;
    G.busy = true;
    Snd.play('shuffle');
    flash('ROZDANIE', '#ffd24d', 'rgba(255,190,60,.9)', 1200);
    // talia tasuje się na środku
    const tmp = [];
    sortHand();
    const myHand = g.players[0].hand;
    myHand.forEach(c => G.hidden.add(c));
    // na czas rozdania boty mają puste wachlarze
    for (let k = 0; k < 5; k++) {
      for (let i = 0; i < 4; i++) {
        Snd.play('deal', 0.6);
        if (i === 0) {
          const c = myHand[k];
          const el = makeMineEl(c);
          el.classList.remove('up');
          el.style.transform = tf(L.draw[0], L.draw[1], 0, L.cwPile / L.cwHand, L.cwHand);
          cardsLayer.append(el);
          G.els.set(c, el); G.hidden.delete(c);
          await layoutHand(true);
          el.classList.add('up');
        } else {
          const el = makeCardEl(null, L.cwBot);
          el.style.transform = tf(L.draw[0], L.draw[1], 0, L.cwPile / L.cwBot, L.cwBot);
          cardsLayer.append(el);
          await tween(el, tf(L.fans[i][0], L.fans[i][1], 0, 1, L.cwBot), 200);
          tmp.push(el);
        }
      }
    }
    tmp.forEach(e => e.remove());
    renderFans(); layoutHand(false);
    // pierwsza karta na stół
    const top = g.top();
    const el = makeCardEl(top, L.cwPile);
    el.style.transform = tf(L.draw[0], L.draw[1], 0, 1, L.cwPile);
    pileLayer.append(el);
    const p = discardSpot(discardCounter);
    await tween(el, tf(p.x, p.y, p.rot, 1, L.cwPile), 380);
    el.classList.add('up'); Snd.play('flip');
    addDiscardEl(top, el);
    renderDrawPile();
    burst(L.discard[0], L.discard[1], 16, { speed: 4 });
    await sleep(400);
    G.busy = false;
  }

  // ------------------------------------------------------------ Pętla
  async function loop() {
    const g = G.g;
    while (g.winner < 0) {
      renderTurn(); renderStatus(); markPlayable();
      const p = g.cur;
      if (p === 0 && !G.auto) {
        await humanTurn();
      } else {
        await sleep(p === 0 ? 250 : 800 + Math.random() * 500);
        await botAct();
      }
      await processEvents();
    }
    await finish();
  }

  async function botAct() {
    const g = G.g;
    const m = g.botMove();
    if (m.type === 'draw') {
      g.drawCard();
      await processEvents();
      if (g.drawn) {
        await sleep(450);
        const m2 = g.botMove();
        if (m2.type === 'play') { if (m2.makao) g.declareMakao(g.cur); g.play(m2.cards, m2.choice); } else g.pass();
      }
    } else if (m.type === 'take') g.takePenalty();
    else if (m.type === 'pass') g.pass();
    else {
      if (m.makao) g.declareMakao(g.cur);
      if (!g.play(m.cards, m.choice)) { if (!g.play([m.cards[0]], m.choice)) { if (g.pending) g.takePenalty(); else g.drawCard(); } }
    }
  }

  // przetwarzanie zdarzeń silnika jako animacje
  async function processEvents() {
    const g = G.g, L = G.L;
    G.busy = true;
    while (g.events.length) {
      const e = g.events.shift();
      switch (e.t) {
        case 'play': await animPlay(e); break;
        case 'draw': await animDraw(e); break;
        case 'attack':
          Snd.play('allin', 0.7);
          flash(`+${e.amount} ${e.amount < 5 ? 'KARTY' : 'KART'}`, '#ff7a6a', 'rgba(255,60,40,.9)', 1000);
          if (e.back) bubble(e.p, 'Do tyłu!', 'attack');
          break;
        case 'stop':
          Snd.play('check');
          flash('STOP!', '#ffb347', 'rgba(255,140,40,.9)', 900);
          break;
        case 'demand':
          Snd.play('turn', 0.6);
          if (e.rank) { flash(`ŻĄDANIE: ${e.rank}`, '#7ec3ff', 'rgba(60,140,255,.9)', 1200); bubble(e.p, `Żądam ${e.rank}!`, 'demand'); }
          else bubble(e.p, 'Bez żądania', 'demand');
          break;
        case 'demandEnd': break;
        case 'suit':
          Snd.play('turn', 0.6);
          if (e.suit !== null) { flash(`KOLOR: ${SUITS[e.suit]}`, e.suit === 1 || e.suit === 2 ? '#ff6a7a' : '#ffffff', 'rgba(255,255,255,.6)', 1200); bubble(e.p, `Zmieniam na ${SUITS[e.suit]}`, 'suit'); }
          break;
        case 'wait':
          Snd.play('check');
          bubble(e.p, e.turns > 1 ? `Czekam ${e.turns} kolejki` : 'Czekam', 'wait');
          await sleep(500);
          break;
        case 'skip':
          bubble(e.p, 'Czeka…', 'wait'); setPill(e.p, e.left > 0 ? `Czeka (${e.left})` : '', e.left > 0 ? 'wait' : '');
          await sleep(600);
          break;
        case 'makao':
          Snd.play('win', 0.5);
          bubble(e.p, 'MAKAO!', 'makao');
          if (e.p === 0) updatePanelMakao();
          break;
        case 'makaoPenalty':
          Snd.play('fold');
          flash(e.p === 0 ? 'ZAPOMNIAŁEŚ O MAKAO!' : `${g.players[e.p].name.toUpperCase()} BEZ MAKAO!`, '#ff7a6a', 'rgba(255,60,40,.9)', 1500);
          bubble(e.p, '+5 kart kary', 'attack');
          await sleep(500);
          break;
        case 'reshuffle':
          Snd.play('shuffle');
          flash('TASOWANIE', '#7ee0ff', 'rgba(60,180,255,.9)', 1000);
          { const keep = discardEls.pop(); discardEls.forEach(d => d.el.remove()); discardEls.length = 0; if (keep) discardEls.push(keep); }
          renderDrawPile();
          await sleep(500);
          break;
        case 'turn':
          renderTurn(); renderStatus();
          break;
        case 'win': break;
      }
    }
    G.busy = false;
    renderTurn(); renderStatus(); renderFans();
  }

  async function animPlay(e) {
    const g = G.g, L = G.L;
    const names = e.cards.map(cardName).join(' ');
    for (let k = 0; k < e.cards.length; k++) {
      const c = e.cards[k];
      let el;
      if (e.p === 0) {
        el = G.els.get(c); G.els.delete(c);
        if (!el) el = makeCardEl(c, L.cwHand);
        el.classList.remove('can', 'sel', 'no');
      } else {
        el = makeCardEl(c, L.cwPile);
        el.style.transform = tf(L.fans[e.p][0], L.fans[e.p][1], 0, L.cwBot / L.cwPile, L.cwPile);
        cardsLayer.append(el);
        // bot ma o kartę mniej w wachlarzu
        renderFansCount(e.p, -1 - k);
      }
      el.style.zIndex = 200;
      const p = discardSpot(discardCounter);
      const cw = e.p === 0 ? L.cwHand : L.cwPile;
      const sc = L.cwPile / cw;
      Snd.play('deal', 0.8);
      await tween(el, tf(p.x, p.y, p.rot + 360, sc, cw), 360, 'cubic-bezier(.3,.7,.3,1)');
      if (e.p !== 0) { el.classList.add('up'); Snd.play('flip', 0.7); await sleep(120); }
      addDiscardEl(c, e.p === 0 ? replaceSized(el, c) : el);
      burst(p.x, p.y, 8, { speed: 3 });
      await sleep(80);
    }
    G.sel = [];
    if (e.p === 0) layoutHand(true);
    setPill(e.p, names, 'play');
    renderFans();
    await sleep(150);
  }
  // karta z ręki ma inny rozmiar niż stos — podmień na kartę w rozmiarze stosu
  function replaceSized(el, c) {
    el.remove();
    const n = makeCardEl(c, G.L.cwPile); n.classList.add('up');
    return n;
  }
  function renderFansCount(i, delta) {
    const f = fans[i]; if (!f) return;
    const n = Math.max(0, f.children.length + delta);
    while (f.children.length > n) f.lastChild.remove();
  }
  async function animDraw(e) {
    const g = G.g, L = G.L;
    if (e.p === 0) { sortHand(); e.cards.forEach(c => G.hidden.add(c)); }
    for (let k = 0; k < e.cards.length; k++) {
      const c = e.cards[k];
      Snd.play('deal', 0.7);
      if (e.p === 0) {
        const el = makeMineEl(c);
        el.classList.remove('up');
        el.style.transform = tf(L.draw[0], L.draw[1], 0, L.cwPile / L.cwHand, L.cwHand);
        cardsLayer.append(el);
        G.els.set(c, el); G.hidden.delete(c);
        await layoutHand(true);
        el.classList.add('up');
      } else {
        const el = makeCardEl(null, L.cwBot);
        el.style.transform = tf(L.draw[0], L.draw[1], 0, L.cwPile / L.cwBot, L.cwBot);
        cardsLayer.append(el);
        await tween(el, tf(L.fans[e.p][0], L.fans[e.p][1], 0, 1, L.cwBot), e.cards.length > 2 ? 180 : 280);
        el.remove();
      }
      renderDrawPile();
    }
    if (e.p !== 0) { renderFans(); setPill(e.p, e.cards.length > 1 ? `Bierze ${e.cards.length}` : 'Dobiera', 'draw'); }
    else { layoutHand(true); setPill(0, '', ''); }
    await sleep(120);
  }

  // ------------------------------------------------------------ Ruch gracza
  function canDrawNow() { const g = G.g; return g.cur === 0 && !g.pending && !g.drawn && g.winner < 0; }
  function humanTurn() {
    return new Promise(resolve => {
      G.resolve = resolve;
      G.sel = [];
      const g = G.g;
      if (!g.drawn) { Snd.play('turn', 0.7); }
      showPanel(); markPlayable();
    });
  }
  function done() { const r = G.resolve; G.resolve = null; panel.className = 'hidden'; markPlayable(); if (r) r(); }
  function act(kind) {
    const g = G.g;
    if (!G.resolve) return;
    Snd.play('click');
    if (kind === 'draw') { g.drawCard(); }
    else if (kind === 'take') { g.takePenalty(); }
    else if (kind === 'pass') { g.pass(); }
    done();
  }
  function sayMakao() {
    const g = G.g;
    if (!G.resolve || g.players[0].saidMakao) return;
    g.declareMakao(0);
    // zdarzenie pokażemy od razu
    const e = g.events.pop();
    if (e) { Snd.play('win', 0.5); bubble(0, 'MAKAO!', 'makao'); }
    updatePanelMakao();
  }
  function updatePanelMakao() {
    const b = panel.querySelector('.makaoBtn');
    if (!b) return;
    const said = G.g.players[0].saidMakao;
    b.classList.toggle('said', said);
    b.textContent = said ? 'MAKAO! ✓' : 'MAKAO! (M)';
    b.disabled = said;
  }
  function showPanel() {
    const g = G.g, me = g.players[0];
    panel.innerHTML = ''; panel.className = 'myturn';
    let title = 'TWÓJ RUCH';
    let msg = 'Kliknij kartę, którą chcesz zagrać.';
    const play = g.playableCards();
    if (g.pending && g.pending.type === 'draw') { title = `ATAK! +${g.pending.amount}`; msg = play.length ? 'Przebij kartą bojową albo weź karty.' : 'Nie masz czym przebić — musisz wziąć karty.'; }
    else if (g.pending && g.pending.type === 'skip') { title = 'STOP!'; msg = play.length ? 'Przebij czwórką albo czekaj.' : 'Nie masz czwórki — czekasz.'; }
    else if (g.drawn) { title = 'DOBRANA KARTA PASUJE'; msg = `Możesz zagrać ${cardName(g.drawn)} albo spasować.`; }
    else if (g.demand) msg = `Żądanie: ${g.demand.rank}. Daj ${g.demand.rank}, waleta albo dobierz.`;
    else if (g.suitReq !== null) msg = `Kolor: ${SUITS[g.suitReq]}. Daj ${SUIT_NAME[g.suitReq]} albo asa.`;
    else if (!play.length) msg = 'Nie masz pasującej karty — dobierz z talii.';
    panel.append(h('div', 'title', title), h('div', 'msg', msg));
    const row = h('div', 'row');
    if (g.pending) {
      const b = h('button', 'fold', g.pending.type === 'draw' ? `Weź ${g.pending.amount} ${g.pending.amount < 5 ? 'karty' : 'kart'}` : `Czekaj ${g.pending.amount === 1 ? 'kolejkę' : g.pending.amount + ' kolejki'}`);
      b.onclick = () => act('take'); row.append(b);
    } else if (g.drawn) {
      const b = h('button', 'fold', 'Pas'); b.onclick = () => act('pass'); row.append(b);
    } else {
      const b = h('button', 'call', 'Dobierz kartę'); b.onclick = () => act('draw'); row.append(b);
    }
    const pb = h('button', 'raise', 'Zagraj'); pb.id = 'playBtn'; pb.style.display = 'none';
    pb.onclick = () => playSelected();
    row.append(pb);
    if (me.hand.length <= 2) {
      const mb = h('button', 'makaoBtn', 'MAKAO! (M)'); mb.onclick = () => sayMakao(); row.append(mb);
    }
    panel.append(row);
    if (me.hand.length === 2 && !me.saidMakao) panel.append(h('div', 'rules', 'Zostaną ci 1 karta? Najpierw kliknij MAKAO!'));
    updatePanelMakao();
  }
  function updatePlayBtn() {
    const b = $('#playBtn'); if (!b) return;
    b.style.display = G.sel.length ? '' : 'none';
    b.textContent = G.sel.length > 1 ? `Zagraj (${G.sel.length})` : 'Zagraj';
  }
  function onCardClick(c, el) {
    const g = G.g;
    if (!G.resolve || g.cur !== 0) return;
    if (G.sel.includes(c)) {
      const i = G.sel.indexOf(c);
      G.sel = i === 0 ? [] : G.sel.slice(0, i);
      Snd.play('click', 0.5); markPlayable(); updatePlayBtn(); return;
    }
    const play = g.playableCards();
    if (!G.sel.length) {
      if (!play.includes(c)) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); return; }
      const same = g.players[0].hand.filter(x => x !== c && x.r === c.r);
      if (!same.length || g.drawn || c.r === 13) { G.sel = [c]; playSelected(); return; }
      G.sel = [c];
    } else {
      if (c.r !== G.sel[0].r || c.r === 13) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); return; }
      G.sel.push(c);
      // wszystkie karty tej figury wybrane — można grać od razu
    }
    Snd.play('click', 0.5);
    markPlayable(); updatePlayBtn();
  }
  async function playSelected() {
    const g = G.g;
    if (!G.resolve || !G.sel.length) return;
    const cards = G.sel.slice();
    if (!g.canPlay(cards)) { G.sel = []; markPlayable(); updatePlayBtn(); return; }
    const choice = {};
    if (cards[0].r === 11) choice.demand = await chooseDemand();
    if (cards[0].r === 14) choice.suit = await chooseSuit(cards);
    if (!G.resolve) return;
    g.play(cards, choice);
    done();
  }
  function chooser(title, sub, buttons) {
    return new Promise(resolve => {
      const ov = h('div', 'overlay'), d = h('div', 'dialog');
      d.append(h('h2', '', title), h('div', 'line'), h('p', '', sub));
      const box = h('div', 'choose');
      buttons.forEach(([label, val, cls]) => {
        const b = h('button', cls || '', label);
        b.onclick = () => { Snd.play('click'); ov.remove(); resolve(val); };
        box.append(b);
      });
      d.append(box); ov.append(d); overlayHost.append(ov);
      requestAnimationFrame(() => ov.classList.add('show'));
    });
  }
  function chooseDemand() {
    return chooser('ŻĄDANIE', 'Jakiej figury żądasz? Wszyscy muszą ją dać (albo waleta).',
      M.DEMANDABLE.map(r => [String(r), r, 'gold']).concat([['Bez żądania', null, 'wide']]));
  }
  function chooseSuit() {
    return chooser('ZMIANA KOLORU', 'Na jaki kolor zmieniasz?',
      [0, 1, 2, 3].map(s => [SUITS[s], s, 'suitb' + (s === 1 || s === 2 ? ' red' : '')]).concat([['Bez zmiany', null, 'wide']]));
  }

  // ------------------------------------------------------------ Koniec gry
  async function finish() {
    const g = G.g, w = g.winner;
    renderTurn(); statusEl.innerHTML = '';
    const wins = loadWins();
    const key = w === 0 ? G.name : g.players[w].name;
    wins[key] = (wins[key] || 0) + 1; saveWins(wins);
    if (w === 0) { Snd.play('win'); confetti(); flash('WYGRAŁEŚ!', '#ffd24d', 'rgba(255,200,60,.95)', 1800); }
    else { Snd.play('chipsBig'); flash(`${g.players[w].name.toUpperCase()} WYGRYWA`, '#ffd24d', 'rgba(255,200,60,.95)', 1600); }
    const el = w === 0 ? meEl : seatEls[w];
    if (el) el.classList.add('winner');
    await sleep(1800);
    if (el) el.classList.remove('winner');
    overlayHost.innerHTML = '';
    const ov = h('div', 'overlay'), d = h('div', 'dialog');
    d.append(h('h2', '', 'KONIEC GRY'), h('div', 'line'));
    d.append(h('div', 'big', w === 0 ? 'Wygrywasz!' : `Wygrywa ${g.players[w].name}`));
    const sc = h('div', 'score');
    g.players.forEach((p, i) => {
      const row = h('div');
      const nm = i === 0 ? G.name + ' (Ty)' : p.name;
      row.append(h('span', '', nm), h('span', '', i === w ? 'wygrana' : `${p.hand.length} ${p.hand.length === 1 ? 'karta' : (p.hand.length < 5 ? 'karty' : 'kart')} w ręce`));
      if (i === w) row.style.color = '#ffd24d';
      sc.append(row);
    });
    d.append(sc);
    const total = [G.name].concat(BOTS).map(n => `${n}: ${wins[n] || 0}`).join(' · ');
    d.append(h('p', 'wait', 'Wygrane ogółem — ' + total));
    const b = h('button', 'gold', 'Graj dalej');
    b.onclick = () => { Snd.play('click'); b.disabled = true; ov.classList.remove('show'); fade(ov, [{ opacity: 1 }, { opacity: 0 }], 300).then(() => newGame()); };
    d.append(b); ov.append(d); overlayHost.append(ov);
    requestAnimationFrame(() => ov.classList.add('show'));
    if (G.auto) setTimeout(() => b.click(), dur(400));
  }

  // ------------------------------------------------------------ Start
  function boot() { buildDom(); relayout(); showMenu(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
