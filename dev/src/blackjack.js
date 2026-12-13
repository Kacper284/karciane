// blackjack.js — interfejs i animacje Blackjacka (styl Poker Elite).
(function () {
  'use strict';
  const B = window.BJCore;
  const Snd = window.Snd;

  const G = {
    speed: 1, auto: false, seed: undefined,
    L: null, scale: 1,
    shoe: null, balance: 1000, shown: 1000, bet: 0, lastBet: 0,
    hands: [], active: -1, dealer: [], cards: [],
    phase: 'menu', name: 'Gracz', rounds: 0,
    hubUrl: (window.BJ_HUB_URL !== undefined ? window.BJ_HUB_URL : 'index.html'),
  };
  window.BJGame = G;

  const START = 1000, MIN_BET = 5;
  const SUITS = ['♣', '♦', '♥', '♠'];
  const RANKS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const CHIPS = [5, 25, 100, 500];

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
  function at(el, x, y) { el.style.left = x + 'px'; el.style.top = y + 'px'; }
  function tween(el, to, ms, easing) {
    const from = el.style.transform || 'none';
    el.style.transform = to;
    return el.animate([{ transform: from }, { transform: to }], { duration: dur(ms), easing: easing || 'cubic-bezier(.25,.8,.3,1)' }).finished.catch(() => {});
  }
  function fade(el, frames, ms) {
    return el.animate(frames, { duration: dur(ms), easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {});
  }
  function save() { try { localStorage.setItem('bjChips', String(G.balance)); } catch (e) { /* brak */ } }

  // ------------------------------------------------------------ DOM
  let stage, bgCanvas, fxCanvas, midLayer, cardsLayer, tokenLayer, uiLayer, overlayHost, menuEl;
  let panel, hud, balanceEl, dealerTotal, shoeEl;
  const spots = [], totals = [];

  function buildDom() {
    const vp = h('div'); vp.id = 'viewport';
    bgCanvas = h('canvas'); bgCanvas.id = 'bg';
    stage = h('div'); stage.id = 'stage';
    midLayer = h('div', 'layer');
    cardsLayer = h('div', 'layer');
    tokenLayer = h('div', 'layer');
    fxCanvas = h('canvas'); fxCanvas.id = 'fx';
    uiLayer = h('div', 'layer'); uiLayer.style.zIndex = 65;
    overlayHost = h('div', 'layer'); overlayHost.style.zIndex = 70;
    menuEl = h('div'); menuEl.id = 'menu';
    stage.append(midLayer, cardsLayer, tokenLayer, fxCanvas, uiLayer, overlayHost, menuEl);
    vp.append(bgCanvas, stage);
    document.body.append(vp);

    shoeEl = h('div', 'shoe'); shoeEl.append(h('div', 'left'));
    dealerTotal = h('div', 'total'); dealerTotal.style.opacity = 0;
    midLayer.append(shoeEl, dealerTotal);

    hud = h('div'); hud.id = 'hudTop';
    hud.append(h('h1', '', 'BLACKJACK'), h('div', 'sub', '6 talii · Blackjack płaci 3:2 · Krupier staje na 17'));
    hud.lastChild.id = 'hudSub';
    const right = h('div'); right.id = 'hudRight';
    const bSound = h('button', 'small', 'Dźwięki: wł.'); bSound.id = 'soundBtn';
    bSound.onclick = () => { Snd.init(); const on = Snd.toggle(); bSound.textContent = 'Dźwięki: ' + (on ? 'wł.' : 'wył.'); };
    right.append(bSound);
    if (G.hubUrl) { const b = h('button', 'small', '← Wszystkie gry'); b.onclick = () => { location.href = G.hubUrl; }; right.append(b); }
    balanceEl = h('div'); balanceEl.id = 'balance';
    panel = h('div'); panel.id = 'panel'; panel.className = 'hidden';
    uiLayer.append(hud, right, balanceEl, panel);
    hud.style.display = 'none'; right.style.display = 'none'; balanceEl.style.display = 'none';

    window.addEventListener('resize', relayout);
    document.addEventListener('pointerdown', () => Snd.init());
    document.addEventListener('keydown', onKey);
  }

  // ------------------------------------------------------------ Układ
  function computeLayout() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const portrait = vw / vh < 0.8;
    let L;
    if (!portrait) {
      L = { W: 1600, H: 900, cx: 800, top: 92, rx: 740, ry: 750, cw: 82,
        dealer: [800, 245], shoe: [1330, 180], discard: [270, 180], tray: [800, 60],
        py: 545, spotY: 735, spacing: 300, text1: [560, 380], text2: [500, 332], f1: 30, f2: 17 };
    } else {
      const W = 560, H = Math.round(Math.min(1300, Math.max(900, W * vh / vw)));
      const top = Math.round(H * 0.08);
      L = { W, H, cx: 280, top, rx: 268, ry: Math.round(H * 0.6), cw: 62,
        dealer: [280, Math.round(H * 0.215)], shoe: [470, Math.round(H * 0.15)], discard: [80, Math.round(H * 0.3)], tray: [280, top - 30],
        py: Math.round(H * 0.48), spotY: Math.round(H * 0.48) + 118, spacing: 150,
        text1: [300, Math.round(H * 0.33) - top + 20], text2: [262, Math.round(H * 0.33) - top - 18], f1: 21, f2: 13 };
      L.text1[0] = L.text1[1]; L.text2[0] = L.text2[1];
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
    at(shoeEl, L.shoe[0], L.shoe[1]);
    at(dealerTotal, L.dealer[0], L.dealer[1] - L.cw * 0.707 - 30);
    placeHands(false);
  }

  // ------------------------------------------------------------ Tło i stół
  function ellText(c, text, cx, cy, a, b) {
    // tekst wzdłuż dolnego łuku elipsy, czytany od lewej do prawej
    const steps = [];
    let s = 0, prev = null;
    for (let t = Math.PI / 2; t >= 0.05; t -= 0.002) {
      const p = [cx + a * Math.cos(t), cy + b * Math.sin(t)];
      if (prev) s += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      steps.push([t, s]); prev = p;
    }
    const tAt = (u) => { // u: odległość od środka po łuku, + w prawo
      const d = Math.abs(u);
      let k = 0; while (k < steps.length - 1 && steps[k][1] < d) k++;
      const t = steps[k][0];
      return u >= 0 ? t : Math.PI - t;
    };
    const total = c.measureText(text).width;
    let u = -total / 2;
    for (const ch of text) {
      const w = c.measureText(ch).width;
      const t = tAt(u + w / 2);
      const x = cx + a * Math.cos(t), y = cy + b * Math.sin(t);
      const ang = Math.atan2(-b * Math.cos(t), a * Math.sin(t));
      c.save(); c.translate(x, y); c.rotate(ang); c.fillText(ch, 0, 0); c.restore();
      u += w;
    }
  }
  function drawBackdrop() {
    const L = G.L;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const k = L.scale * dpr;
    const vw = window.innerWidth, vh = window.innerHeight;
    bgCanvas.width = Math.round(vw * dpr); bgCanvas.height = Math.round(vh * dpr);
    bgCanvas.style.width = vw + 'px'; bgCanvas.style.height = vh + 'px';
    const c = bgCanvas.getContext('2d');
    c.setTransform(k, 0, 0, k, L.offX * dpr, L.offY * dpr);
    const X0 = -L.offX / L.scale, Y0 = -L.offY / L.scale;
    const W = vw / L.scale, H = vh / L.scale;
    let g = c.createRadialGradient(L.cx, L.H * 0.35, 50, L.cx, L.H * 0.45, Math.max(W, H) * 0.8);
    g.addColorStop(0, '#4a0d1a'); g.addColorStop(0.45, '#22060f'); g.addColorStop(1, '#060208');
    c.fillStyle = g; c.fillRect(X0, Y0, W, H);
    c.save();
    c.translate(X0 + W / 2, Y0 + H / 2); c.rotate(-0.35);
    c.font = '28px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const D = Math.max(W, H) * 1.2;
    let n = 0;
    for (let y = -D / 2; y < D / 2; y += 70) for (let x = -D / 2; x < D / 2; x += 70) {
      c.fillStyle = (n % 4 === 1 || n % 4 === 2) ? 'rgba(255,90,110,.045)' : 'rgba(255,215,140,.04)';
      c.fillText(SUITS[n % 4], x + ((y / 70) % 2 ? 35 : 0), y); n++;
    }
    c.restore();
    const rng = B.makeRng(11);
    for (let i = 0; i < 46; i++) {
      const x = X0 + rng() * W, y = Y0 + rng() * H, r = 18 + rng() * 70, a = 0.03 + rng() * 0.08, gold = rng() < 0.7;
      g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, gold ? `rgba(255,200,110,${a})` : `rgba(255,80,110,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    }
    // stół: prosta krawędź krupiera u góry, łuk od strony gracza
    const shape = (pad) => {
      c.beginPath();
      c.moveTo(L.cx - L.rx - pad, L.top - pad * 0.4);
      c.ellipse(L.cx, L.top, L.rx + pad, L.ry + pad, 0, Math.PI, 0, true);
      c.closePath();
    };
    c.save(); c.shadowColor = 'rgba(0,0,0,.75)'; c.shadowBlur = 60; c.shadowOffsetY = 25;
    shape(46); c.fillStyle = '#1a0b04'; c.fill(); c.restore();
    g = c.createLinearGradient(0, L.top, 0, L.top + L.ry + 46);
    g.addColorStop(0, '#7a4420'); g.addColorStop(0.5, '#4a230d'); g.addColorStop(1, '#2a1206');
    shape(46); c.fillStyle = g; c.fill();
    c.save(); shape(46); c.clip();
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 1;
    for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(L.cx, L.top, L.rx + 6 + i * 4.5, L.ry + 6 + i * 4.5, 0, 0, Math.PI); c.stroke(); }
    c.restore();
    shape(14); c.fillStyle = '#16090a'; c.fill();
    shape(12); c.strokeStyle = 'rgba(255,210,77,.55)'; c.lineWidth = 2; c.stroke();
    g = c.createRadialGradient(L.cx, L.top + L.ry * 0.35, 30, L.cx, L.top + L.ry * 0.3, Math.max(L.rx, L.ry));
    g.addColorStop(0, '#2a9a5a'); g.addColorStop(0.6, '#17693c'); g.addColorStop(1, '#0b3f23');
    shape(0); c.fillStyle = g; c.fill();
    c.save(); shape(0); c.clip();
    for (let i = 0; i < 9000; i++) {
      const x = L.cx + (rng() * 2 - 1) * L.rx, y = L.top + rng() * L.ry;
      c.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.035)';
      c.fillRect(x, y, 1.4, 1.4);
    }
    g = c.createRadialGradient(L.cx, L.top + L.ry * 0.3, Math.min(L.rx, L.ry) * 0.6, L.cx, L.top + L.ry * 0.3, Math.max(L.rx, L.ry));
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
    c.fillStyle = g; c.fillRect(X0, Y0, W, H);
    // reflektor
    g = c.createRadialGradient(L.cx, L.top + L.ry * 0.3, 20, L.cx, L.top + L.ry * 0.3, Math.max(L.rx, L.ry));
    g.addColorStop(0, 'rgba(255,240,210,.12)'); g.addColorStop(1, 'rgba(255,240,210,0)');
    c.fillStyle = g; c.fillRect(X0, Y0, W, H);
    c.restore();
    // listwa krupiera
    c.fillStyle = '#2a1206'; c.fillRect(L.cx - L.rx - 46, L.top - 30, (L.rx + 46) * 2, 22);
    c.fillStyle = 'rgba(255,210,77,.55)'; c.fillRect(L.cx - L.rx - 12, L.top - 8, (L.rx + 12) * 2, 2);
    // napisy na suknie
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.font = `bold ${L.f1}px Georgia, serif`; c.fillStyle = 'rgba(255,215,120,.55)';
    ellText(c, 'BLACKJACK PŁACI 3 DO 2', L.cx, L.top, L.text1[0], L.text1[1]);
    c.font = `${L.f2}px Georgia, serif`; c.fillStyle = 'rgba(255,240,200,.35)';
    ellText(c, 'Krupier dobiera do 16 i staje na każdych 17', L.cx, L.top, L.text2[0], L.text2[1]);
    // tacka z żetonami krupiera
    const tw = L.portrait ? 230 : 360, th = L.portrait ? 30 : 40;
    const tx = L.tray[0] - tw / 2, ty = L.tray[1] - th / 2 + (L.portrait ? 18 : 10);
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(tx - 4, ty - 4, tw + 8, th + 8);
    const cols = ['#7f38b3', '#2b2b31', '#1f8c47', '#c72424', '#e6e6e0'];
    const cwid = tw / 10;
    for (let i = 0; i < 10; i++) {
      const col = cols[Math.floor(i / 2)];
      g = c.createLinearGradient(tx + i * cwid, 0, tx + (i + 1) * cwid, 0);
      g.addColorStop(0, col); g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.55, col); g.addColorStop(1, 'rgba(0,0,0,.6)');
      c.fillStyle = col; c.fillRect(tx + i * cwid + 2, ty, cwid - 4, th);
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(tx + i * cwid + cwid * 0.45, ty, 2, th);
    }
  }

  // ------------------------------------------------------------ Cząsteczki
  const parts = [];
  let fxRunning = false;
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
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: opts.gravity !== undefined ? opts.gravity : 0.12, life: 1,
        decay: 0.012 + Math.random() * 0.02, color: colors[i % colors.length], size: 2 + Math.random() * 2.5, shape: 'dot', rot: 0, vr: 0 });
    }
    if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxTick); }
  }
  function confetti() {
    const L = G.L, cols = ['#ffd24d', '#ff4d6a', '#4dc3ff', '#7dff7a', '#ffffff', '#c77dff'];
    for (let i = 0; i < 150; i++) parts.push({ x: Math.random() * L.W, y: -20 - Math.random() * 200, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3,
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
    if (card.s === 1 || card.s === 2) face.classList.add('red');
    const mk = (cls) => { const d = h('div', cls); d.append(document.createTextNode(rankStr(card.r)), h('small', '', SUITS[card.s])); return d; };
    face.append(mk('corner'), h('div', 'pip', SUITS[card.s]), mk('corner br'));
    inner.append(back, face); el.append(inner);
    return el;
  }
  const tf = (x, y, rot, s, cw) => `translate(${(x - cw / 2).toFixed(1)}px, ${(y - cw * 0.707).toFixed(1)}px) rotate(${rot || 0}deg) scale(${s || 1})`;

  function handLayout() {
    const L = G.L, n = Math.max(1, G.hands.length);
    const spacing = Math.min(L.spacing, (L.W - 60) / n);
    const sc = Math.min(1, spacing / (L.cw * 2.15));
    return { n, spacing, sc, x: i => L.cx + (i - (n - 1) / 2) * spacing };
  }
  function cardPos(c) {
    const L = G.L;
    if (c.owner === 'd') {
      const m = G.dealer.length, off = L.cw * 0.62;
      return { x: L.dealer[0] + (c.k - (m - 1) / 2) * off, y: L.dealer[1], rot: 0, s: 1 };
    }
    const HL = handLayout(), hand = G.hands[c.hand];
    const m = hand ? hand.cards.length : 1;
    const off = L.cw * 0.4 * HL.sc;
    const x = HL.x(c.hand) + (c.k - (m - 1) / 2) * off;
    const y = L.py - c.k * 6 * HL.sc;
    const rot = c.sideways ? 90 : (c.k - (m - 1) / 2) * 3;
    return { x, y, rot, s: HL.sc };
  }
  function placeHands(animate) {
    const L = G.L;
    const moves = [];
    for (const c of G.cards) {
      if (c.gone) continue;
      const p = cardPos(c);
      const t = tf(p.x, p.y, p.rot, p.s, c.cw);
      if (animate) moves.push(tween(c.el, t, 380)); else c.el.style.transform = t;
    }
    const HL = handLayout();
    // miejsca na zakład i sumy
    while (spots.length < Math.max(1, G.hands.length)) {
      const s = h('div', 'spot'); s.append(h('div', 'pile'), h('div', 'amt'));
      midLayer.append(s); spots.push(s);
      const t = h('div', 'total'); t.style.opacity = 0; midLayer.append(t); totals.push(t);
    }
    spots.forEach((s, i) => {
      const vis = i < Math.max(1, G.hands.length);
      s.style.display = vis ? '' : 'none';
      totals[i].style.display = vis ? '' : 'none';
      if (!vis) return;
      at(s, HL.x(i), L.spotY);
      at(totals[i], HL.x(i), L.py + L.cw * 0.707 * HL.sc + 26);
    });
    return Promise.all(moves);
  }
  function renderSpot(i, amount) {
    const s = spots[i]; if (!s) return;
    renderPile(s.querySelector('.pile'), amount);
    s.querySelector('.amt').textContent = amount > 0 ? fmt(amount) : '';
  }
  function setActive(i) {
    G.active = i;
    spots.forEach((s, k) => s.classList.toggle('active', k === i && G.hands.length > 1));
    totals.forEach((t, k) => t.classList.toggle('dim', G.hands.length > 1 && k !== i && G.phase === 'play'));
  }

  async function drawTo(owner, handIdx, faceUp, opts) {
    opts = opts || {};
    const L = G.L;
    const card = G.shoe.draw();
    updateShoe();
    const c = { el: makeCardEl(card, L.cw), card, cw: L.cw, owner, hand: handIdx, k: 0, up: false, sideways: !!opts.sideways };
    if (owner === 'd') { c.k = G.dealer.length; G.dealer.push(card); }
    else { const hd = G.hands[handIdx]; c.k = hd.cards.length; hd.cards.push(card); hd.cardObjs = hd.cardObjs || []; hd.cardObjs.push(c); }
    G.cards.push(c);
    if (owner === 'd') c.dealerObj = true;
    c.el.style.transform = tf(L.shoe[0] - 20, L.shoe[1], -30, 0.7, L.cw);
    cardsLayer.append(c.el);
    Snd.play('deal', 0.8);
    // przesuń pozostałe karty tej ręki (wachlarz) i dorzuć nową
    const others = G.cards.filter(o => o !== c && !o.gone && o.owner === owner && (owner === 'd' || o.hand === handIdx));
    others.forEach(o => { const p = cardPos(o); tween(o.el, tf(p.x, p.y, p.rot, p.s, o.cw), 300); });
    const p = cardPos(c);
    const mid = tf(lerp(L.shoe[0], p.x, 0.5), lerp(L.shoe[1], p.y, 0.5) - 40, -200, 1.1 * p.s, L.cw);
    const to = tf(p.x, p.y, p.rot, p.s, L.cw);
    c.el.style.transform = to;
    await c.el.animate([{ transform: tf(L.shoe[0] - 20, L.shoe[1], -30, 0.7, L.cw) }, { transform: mid, offset: 0.5 }, { transform: to }],
      { duration: dur(420), easing: 'cubic-bezier(.35,.6,.35,1)' }).finished.catch(() => {});
    if (faceUp) { c.el.classList.add('up'); c.up = true; Snd.play('flip', 0.7); }
    burst(p.x, p.y, 6, { speed: 2.5, gravity: 0.04 });
    return c;
  }
  function updateShoe() {
    const left = G.shoe ? G.shoe.cards.length : 0;
    shoeEl.querySelector('.left').textContent = `w sabocie: ${left}`;
  }

  // ------------------------------------------------------------ Żetony
  const DENOMS = [[500, 'c500'], [100, 'c100'], [25, 'c25'], [5, 'c5'], [1, 'c1']];
  function renderPile(el, amount) {
    el.innerHTML = '';
    if (amount <= 0) return;
    let start = DENOMS.length - 1;
    for (let k = 0; k < DENOMS.length; k++) if (amount / DENOMS[k][0] >= 4) { start = k; break; }
    let rest = amount; const stacks = [];
    for (let k = start; k < DENOMS.length && stacks.length < 4; k++) {
      const [v, cls] = DENOMS[k];
      let n = Math.floor(rest / v);
      if (n === 0) continue;
      rest -= n * v;
      while (n > 0 && stacks.length < 4) { const c = Math.min(n, 10); stacks.push([cls, c]); n -= c; }
    }
    const w = 38, total = stacks.length;
    stacks.forEach(([cls, k], si) => {
      const x = 100 - (total * w) / 2 + si * w + 2;
      for (let i = 0; i < k; i++) { const chip = h('div', 'chip ' + cls); chip.style.left = x + 'px'; chip.style.top = (78 - i * 4.2) + 'px'; el.append(chip); }
    });
  }
  async function chipsFly(from, to, amount, ms) {
    const n = Math.max(2, Math.min(8, Math.round(2 + Math.log2(1 + amount / 10) * 1.3)));
    const fl = [];
    for (let i = 0; i < n; i++) {
      const t = h('div', 'token');
      const jx = (Math.random() - 0.5) * 18, jy = (Math.random() - 0.5) * 12;
      tokenLayer.append(t);
      const mid = [lerp(from[0], to[0], 0.5), lerp(from[1], to[1], 0.5) - 50];
      fl.push(t.animate([
        { transform: `translate(${from[0] + jx}px, ${from[1] + jy}px)`, opacity: 0 },
        { transform: `translate(${mid[0]}px, ${mid[1]}px) scale(1.15)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${to[0] + jx * 0.4}px, ${to[1] + jy * 0.4}px)`, opacity: 1 },
      ], { duration: dur(ms || 450), delay: dur(i * 50), easing: 'cubic-bezier(.3,.6,.3,1)', fill: 'forwards' }).finished.catch(() => {}).then(() => t.remove()));
    }
    await Promise.all(fl);
  }
  function balancePos() {
    const r = $('.avatar', balanceEl).getBoundingClientRect(), sr = stage.getBoundingClientRect();
    return [(r.left + r.width / 2 - sr.left) / G.scale, (r.top + r.height / 2 - sr.top) / G.scale];
  }
  const trayPos = () => [G.L.tray[0], G.L.tray[1] + 20];
  function renderBalance() {
    balanceEl.innerHTML = '';
    const av = h('div', 'avatar', G.name.charAt(0).toUpperCase());
    av.style.background = 'radial-gradient(circle at 35% 30%, #6fb4ff, #1d4f9c)';
    const info = h('div');
    info.append(h('div', 'nm', G.name), h('div', 'ch', fmt(G.shown) + ' żet.'));
    balanceEl.append(av, info);
  }

  // ------------------------------------------------------------ Napisy
  function flash(text, color, glow, ms) {
    const f = h('div', 'flash', text);
    f.style.color = color || '#ffd24d';
    f.style.textShadow = `0 0 24px ${glow || 'rgba(255,200,60,.8)'}, 0 4px 10px rgba(0,0,0,.85)`;
    f.style.top = G.L.portrait ? '40%' : '41%';
    if (G.L.portrait) f.style.fontSize = '36px';
    uiLayer.append(f);
    return f.animate([
      { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0, letterSpacing: '.6em' },
      { transform: 'translate(-50%,-50%) scale(1.12)', opacity: 1, letterSpacing: '.2em', offset: 0.2 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.32 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.78 },
      { transform: 'translate(-50%,-60%) scale(1.05)', opacity: 0 },
    ], { duration: dur(ms || 1200), easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => f.remove());
  }
  function floatText(x, y, text, color) {
    const f = h('div', 'floatwin', text); if (color) f.style.color = color;
    at(f, x, y); uiLayer.append(f);
    f.animate([{ transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 }, { transform: 'translate(-50%,-70%) scale(1.15)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%,-170%) scale(1)', opacity: 0 }], { duration: dur(1800), easing: 'ease-out', fill: 'forwards' })
      .finished.catch(() => {}).then(() => f.remove());
  }
  function totalText(cards, hideHole) {
    const list = hideHole ? cards.slice(0, 1) : cards;
    const v = B.handValue(list);
    if (!hideHole && B.isBlackjack(cards)) return ['BJ', 'good'];
    if (v.total > 21) return [String(v.total), 'bust'];
    if (v.total === 21) return ['21', 'good'];
    if (v.soft) return [`${v.total - 10} / ${v.total}`, ''];
    return [String(v.total), ''];
  }
  function showTotal(el, cards, hideHole, fromSplit) {
    let [t, cls] = totalText(cards, hideHole);
    if (t === 'BJ' && fromSplit) { t = '21'; }
    el.textContent = t;
    el.className = 'total' + (cls ? ' ' + cls : '');
    el.style.opacity = cards.length ? 1 : 0;
    el.animate([{ transform: 'translate(-50%,-50%) scale(1.3)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: dur(220) });
  }
  function updateTotals(hideHole) {
    showTotal(dealerTotal, G.dealer, hideHole);
    G.hands.forEach((hd, i) => showTotal(totals[i], hd.cards, false, hd.fromSplit));
    setActive(G.active);
  }

  // ------------------------------------------------------------ Menu
  function showMenu() {
    menuEl.innerHTML = ''; menuEl.style.display = '';
    const d = h('div', 'dialog');
    d.append(h('div', 'suits', '♠ ♥ ♦ ♣'), h('h1', '', 'BLACKJACK'), h('div', 'subtitle', 'OCZKO · 21'));
    const lab = h('label', '', 'Twoje imię');
    const inp = h('input'); inp.maxLength = 14; inp.placeholder = 'np. Kacper';
    try { inp.value = localStorage.getItem('pokerName') || ''; } catch (e) { /* brak */ }
    const go = h('button', 'gold', 'Zagraj');
    go.style.width = '100%'; go.style.marginTop = '18px';
    const start = () => {
      Snd.init(); Snd.play('click');
      const name = (inp.value || '').trim().slice(0, 14) || 'Gracz';
      try { localStorage.setItem('pokerName', name); } catch (e) { /* brak */ }
      startGame(name);
    };
    go.onclick = start;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') start(); });
    let saved = START;
    try { const v = parseInt(localStorage.getItem('bjChips'), 10); if (v >= MIN_BET) saved = v; } catch (e) { /* brak */ }
    d.append(lab, inp, go,
      h('div', 'note', `Zbierz bliżej 21 niż krupier, ale nie przekrocz 21. Twoje żetony: ${fmt(saved)} (zapisują się w tej przeglądarce). Tylko wirtualne żetony.`),
      h('div', 'note', 'Skróty: D – dobierz, S – stój, P – podwój, R – rozdziel, Spacja – rozdaj'));
    if (G.hubUrl) { const a = h('a', '', '← Wszystkie gry'); a.href = G.hubUrl; a.style.cssText = 'display:inline-block;margin-top:14px;font-weight:700'; d.append(a); }
    menuEl.append(d);
  }

  function startGame(name) {
    G.name = name;
    menuEl.style.display = 'none';
    hud.style.display = ''; $('#hudRight').style.display = ''; balanceEl.style.display = '';
    $('#soundBtn').textContent = 'Dźwięki: ' + (Snd.on ? 'wł.' : 'wył.');
    let saved = START;
    try { const v = parseInt(localStorage.getItem('bjChips'), 10); if (v >= MIN_BET) saved = v; } catch (e) { /* brak */ }
    G.balance = G.shown = saved;
    G.shoe = new B.Shoe(6, G.seed);
    updateShoe(); renderBalance();
    betPhase();
  }

  // ------------------------------------------------------------ Zakłady
  function betPhase() {
    G.phase = 'bet';
    G.hands = []; G.dealer = []; G.active = -1;
    placeHands(false); setActive(-1);
    totals.forEach(t => { t.style.opacity = 0; }); dealerTotal.style.opacity = 0;
    G.bet = 0; renderSpot(0, 0);
    if (G.balance < MIN_BET) { showBroke(); return; }
    showBetPanel();
    if (G.auto) setTimeout(autoBet, dur(200));
  }
  function showBetPanel() {
    panel.innerHTML = ''; panel.className = 'myturn';
    panel.append(h('div', 'title', 'POSTAW ZAKŁAD'));
    const line = h('div', 'betline'); panel.append(line);
    const row = h('div', 'row');
    const btns = CHIPS.map(v => {
      const b = h('button', 'chipbtn c' + v, String(v));
      b.onclick = () => addChip(v, b);
      row.append(b); return b;
    });
    panel.append(row);
    const row2 = h('div', 'row');
    const clear = h('button', 'small', 'Wyczyść');
    clear.onclick = () => { if (!G.bet) return; Snd.play('chips', 0.6); chipsFly(spotCenter(0), balancePos(), G.bet, 350); G.bet = 0; refresh(); };
    const repeat = h('button', 'small', '');
    repeat.onclick = () => { if (G.lastBet && G.lastBet <= G.balance) { G.bet = G.lastBet; Snd.play('chips'); chipsFly(balancePos(), spotCenter(0), G.bet, 350); refresh(); } };
    const deal = h('button', 'gold', 'ROZDAJ'); deal.style.minWidth = '150px';
    deal.onclick = () => { if (G.bet >= MIN_BET) { Snd.play('click'); startRound(); } };
    row2.append(clear, repeat, deal);
    panel.append(row2, h('div', 'rules', `Min. zakład ${MIN_BET} · Blackjack płaci 3:2 · Spacja = rozdaj`));
    const refresh = () => {
      line.textContent = G.bet ? `Zakład: ${fmt(G.bet)}` : 'Kliknij żeton, aby postawić';
      btns.forEach((b, i) => { b.disabled = G.bet + CHIPS[i] > G.balance; });
      clear.disabled = !G.bet;
      repeat.textContent = G.lastBet ? `Powtórz ${fmt(G.lastBet)}` : 'Powtórz';
      repeat.disabled = !G.lastBet || G.lastBet > G.balance || G.bet > 0;
      deal.disabled = G.bet < MIN_BET;
      renderSpot(0, G.bet);
      G.shown = G.balance - G.bet; renderBalance();
    };
    G.refreshBet = refresh;
    refresh();
  }
  function spotCenter(i) { const HL = handLayout(); return [HL.x(i), G.L.spotY]; }
  function addChip(v, btn) {
    if (G.phase !== 'bet' || G.bet + v > G.balance) return;
    G.bet += v;
    Snd.play('chips', 0.8);
    let from = balancePos();
    if (btn) {
      const r = btn.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      from = [(r.left + r.width / 2 - sr.left) / G.scale, (r.top + r.height / 2 - sr.top) / G.scale];
    }
    chipsFly(from, spotCenter(0), v, 380);
    if (G.refreshBet) G.refreshBet();
  }
  function autoBet() {
    if (G.phase !== 'bet') return;
    const opts = [5, 10, 25, 50, 100];
    let b = opts[Math.floor(Math.random() * opts.length)];
    b = Math.min(b, G.balance);
    G.bet = b; if (G.refreshBet) G.refreshBet();
    startRound();
  }

  // ------------------------------------------------------------ Runda
  async function startRound() {
    if (G.phase !== 'bet' || G.bet < MIN_BET) return;
    G.phase = 'deal';
    panel.className = 'hidden';
    G.balance -= G.bet; G.shown = G.balance; save(); renderBalance();
    G.lastBet = G.bet;
    G.rounds++;
    G.hands = [{ cards: [], cardObjs: [], bet: G.bet, done: false, fromSplit: false, splitAces: false }];
    G.dealer = [];
    placeHands(false);
    renderSpot(0, G.bet);
    if (G.shoe.needsShuffle()) {
      flash('TASOWANIE', '#7ee0ff', 'rgba(60,180,255,.9)', 1200);
      Snd.play('shuffle');
      G.shoe.shuffle(); updateShoe();
      shoeEl.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(0)' }], { duration: dur(700) });
      await sleep(1000);
    }
    await drawTo('p', 0, true); updateTotals(true);
    await sleep(120);
    await drawTo('d', 0, true); updateTotals(true);
    await sleep(120);
    await drawTo('p', 0, true); updateTotals(true);
    await sleep(120);
    G.hole = await drawTo('d', 0, false);
    updateTotals(true);
    await sleep(300);

    const hand = G.hands[0];
    const up = G.dealer[0];
    if (B.dealerPeeks(up)) {
      // krupier zerka pod kartę
      const hc = G.hole, p = cardPos(hc);
      await tween(hc.el, tf(p.x, p.y - 14, -6, 1.04, hc.cw), 260);
      await sleep(350);
      await tween(hc.el, tf(p.x, p.y, 0, 1, hc.cw), 220);
      if (B.isBlackjack(G.dealer)) {
        await revealHole();
        flash('BLACKJACK KRUPIERA', '#ff7a8a', 'rgba(255,60,90,.9)', 1400);
        await sleep(900);
        return settleAll();
      }
    }
    if (B.isBlackjack(hand.cards)) {
      hand.done = true;
      flash('BLACKJACK!', '#ffd24d', 'rgba(255,200,60,.95)', 1500);
      Snd.play('win');
      await sleep(700);
      await revealHole();
      return settleAll();
    }
    G.phase = 'play';
    await playHands();
  }

  async function revealHole() {
    const c = G.hole;
    if (!c || c.up) return;
    c.el.classList.add('up'); c.up = true;
    Snd.play('flip');
    const p = cardPos(c); burst(p.x, p.y, 10, { speed: 3 });
    await sleep(380);
    updateTotals(false);
  }

  async function playHands() {
    for (let i = 0; i < G.hands.length; i++) {
      const hand = G.hands[i];
      setActive(i);
      if (hand.cards.length === 1) {
        await sleep(200);
        await drawTo('p', i, true); updateTotals(true);
        if (hand.splitAces) { hand.done = true; await sleep(350); continue; }
      }
      while (!hand.done) {
        const v = B.handValue(hand.cards).total;
        if (v >= 21) { hand.done = true; break; }
        const act = G.auto ? (await sleep(250), strategy(hand)) : await askPlayer(hand, i);
        if (act === 'hit') {
          await drawTo('p', i, true); updateTotals(true);
          if (B.isBust(hand.cards)) {
            hand.done = true;
            Snd.play('fold');
            showResult(i, 'bust', 'PRZEBICIE');
            await sleep(600);
          }
        } else if (act === 'stand') {
          hand.done = true; Snd.play('check');
        } else if (act === 'double') {
          G.balance -= hand.bet; save();
          Snd.play('chips');
          await chipsFly(balancePos(), spotCenter(i), hand.bet, 420);
          hand.bet *= 2; hand.doubled = true;
          G.shown = G.balance; renderBalance(); renderSpot(i, hand.bet);
          flash('PODWAJASZ', '#7dff7a', 'rgba(60,220,90,.9)', 900);
          await drawTo('p', i, true, { sideways: true }); updateTotals(true);
          hand.done = true;
          if (B.isBust(hand.cards)) { Snd.play('fold'); showResult(i, 'bust', 'PRZEBICIE'); }
          await sleep(500);
        } else if (act === 'split') {
          await doSplit(i);
        }
      }
      updateTotals(true);
    }
    setActive(-1);
    await dealerPlay();
  }

  async function doSplit(i) {
    const hand = G.hands[i];
    G.balance -= hand.bet; save();
    const moved = hand.cards.pop();
    const movedObj = hand.cardObjs.pop();
    const nh = { cards: [moved], cardObjs: [movedObj], bet: hand.bet, done: false, fromSplit: true, splitAces: moved.r === 14 };
    hand.fromSplit = true; hand.splitAces = moved.r === 14;
    G.hands.splice(i + 1, 0, nh);
    // przenumeruj karty
    G.hands.forEach((hd, hi) => hd.cardObjs.forEach((c, k) => { c.hand = hi; c.k = k; }));
    flash('ROZDZIELASZ', '#7ee0ff', 'rgba(60,180,255,.9)', 900);
    Snd.play('chips');
    await placeHands(true);
    G.hands.forEach((hd, hi) => renderSpot(hi, hd.bet));
    await chipsFly(balancePos(), spotCenter(i + 1), hand.bet, 380);
    G.shown = G.balance; renderBalance();
    updateTotals(true);
    // pierwsza ręka dostaje drugą kartę
    await drawTo('p', i, true); updateTotals(true);
    if (hand.splitAces) hand.done = true;
  }

  function askPlayer(hand, i) {
    return new Promise(resolve => {
      const v = B.handValue(hand.cards);
      panel.innerHTML = ''; panel.className = 'myturn';
      const title = (G.hands.length > 1 ? `RĘKA ${i + 1} z ${G.hands.length} — ` : 'TWÓJ RUCH — ') + (v.soft ? `${v.total - 10} / ${v.total}` : v.total);
      panel.append(h('div', 'title', title));
      const row = h('div', 'row');
      const done = (a) => { Snd.play('click'); panel.className = 'hidden'; G.pick = null; resolve(a); };
      const mk = (label, cls, a, ok) => { const b = h('button', cls, label); b.disabled = !ok; b.onclick = () => done(a); row.append(b); return b; };
      mk('Dobierz (D)', 'raise', 'hit', true);
      mk('Stój (S)', 'fold', 'stand', true);
      mk(`Podwój (P)`, 'allin', 'double', B.canDouble(hand, G.balance));
      mk('Rozdziel (R)', 'call', 'split', B.canSplit(hand, G.balance, G.hands.length));
      panel.append(row);
      const hint = h('div', 'rules', '');
      const hb = h('button', 'small', 'Podpowiedź');
      const NAMES = { hit: 'Dobierz', stand: 'Stój', double: 'Podwój', split: 'Rozdziel' };
      hb.onclick = () => { hint.textContent = 'Według strategii podstawowej: ' + NAMES[strategy(hand)]; };
      const row2 = h('div', 'row'); row2.append(hb); panel.append(row2, hint);
      G.pick = (a) => {
        const ok = { hit: true, stand: true, double: B.canDouble(hand, G.balance), split: B.canSplit(hand, G.balance, G.hands.length) };
        if (ok[a]) done(a);
      };
      Snd.play('turn', 0.6);
    });
  }

  // Strategia podstawowa (6 talii, krupier staje na miękkich 17)
  function strategy(hand) {
    const up = B.cardValue(G.dealer[0]);
    const v = B.handValue(hand.cards);
    const canD = B.canDouble(hand, G.balance), canP = B.canSplit(hand, G.balance, G.hands.length);
    const dbl = (alt) => (canD ? 'double' : alt);
    if (canP) {
      const r = B.cardValue(hand.cards[0]);
      if (r === 11 || r === 8) return 'split';
      if (r === 9 && up !== 7 && up < 10) return 'split';
      if ((r === 7 || r === 3 || r === 2) && up <= 7) return 'split';
      if (r === 6 && up <= 6) return 'split';
      if (r === 4 && (up === 5 || up === 6)) return 'split';
    }
    const t = v.total;
    if (v.soft && hand.cards.length >= 2) {
      if (t >= 19) return 'stand';
      if (t === 18) { if (up >= 3 && up <= 6) return dbl('stand'); if (up <= 8) return 'stand'; return 'hit'; }
      if (t === 17) return up >= 3 && up <= 6 ? dbl('hit') : 'hit';
      if (t >= 15) return up >= 4 && up <= 6 ? dbl('hit') : 'hit';
      return up >= 5 && up <= 6 ? dbl('hit') : 'hit';
    }
    if (t >= 17) return 'stand';
    if (t >= 13) return up <= 6 ? 'stand' : 'hit';
    if (t === 12) return up >= 4 && up <= 6 ? 'stand' : 'hit';
    if (t === 11) return up <= 10 ? dbl('hit') : 'hit';
    if (t === 10) return up <= 9 ? dbl('hit') : 'hit';
    if (t === 9) return up >= 3 && up <= 6 ? dbl('hit') : 'hit';
    return 'hit';
  }

  async function dealerPlay() {
    G.phase = 'dealer';
    await sleep(300);
    await revealHole();
    const alive = G.hands.some(hd => !B.isBust(hd.cards));
    if (alive) {
      while (B.dealerShouldHit(G.dealer)) {
        await sleep(450);
        await drawTo('d', 0, true);
        updateTotals(false);
      }
      const d = B.handValue(G.dealer).total;
      if (d > 21) { flash('KRUPIER PRZEBIŁ!', '#7dff7a', 'rgba(60,220,90,.9)', 1300); Snd.play('chipsBig'); await sleep(500); }
    }
    await sleep(350);
    await settleAll();
  }

  function showResult(i, kind, text) {
    const L = G.L, HL = handLayout();
    const old = uiLayer.querySelector(`.result[data-h="${i}"]`); if (old) old.remove();
    const r = h('div', 'result ' + kind, text); r.dataset.h = i;
    at(r, HL.x(i), L.py);
    uiLayer.append(r);
    r.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.15)', opacity: 1, offset: 0.6 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], { duration: dur(380), easing: 'ease-out' });
  }

  async function settleAll() {
    G.phase = 'settle';
    setActive(-1);
    updateTotals(false);
    let net = 0, anyBJ = false;
    const fl = [];
    G.hands.forEach((hd, i) => {
      const r = B.settle(hd, G.dealer);
      const profit = r.payout - hd.bet;
      net += profit;
      const label = { bj: `BLACKJACK +${fmt(profit)}`, win: `WYGRANA +${fmt(profit)}`, push: 'REMIS', lose: 'PRZEGRANA', bust: 'PRZEBICIE' }[r.result];
      showResult(i, r.result, label);
      if (r.result === 'bj') anyBJ = true;
      const spot = spotCenter(i);
      if (r.payout > 0) {
        fl.push((async () => {
          if (profit > 0) { await chipsFly(trayPos(), spot, profit, 500); renderSpot(i, r.payout); }
          await sleep(250);
          await chipsFly(spot, balancePos(), r.payout, 550);
          renderSpot(i, 0);
          G.shown += r.payout; renderBalance();
        })());
      } else {
        fl.push((async () => { await sleep(200); await chipsFly(spot, trayPos(), hd.bet, 520); renderSpot(i, 0); })());
      }
      G.balance += r.payout;
    });
    save();
    const totalBet = G.hands.reduce((a, hd) => a + hd.bet, 0);
    if (net > 0) {
      Snd.play('win'); confetti();
      flash(anyBJ && G.hands.length === 1 ? 'BLACKJACK!' : 'WYGRYWASZ!', '#ffd24d', 'rgba(255,200,60,.95)', 1500);
      const [bx, by] = balancePos(); setTimeout(() => floatText(bx + 60, by - 40, '+' + fmt(net)), dur(900));
    } else if (net < 0) {
      Snd.play('chips', 0.7);
      if (net <= -totalBet) flash('KRUPIER WYGRYWA', '#ff7a8a', 'rgba(255,60,90,.9)', 1300);
    } else {
      Snd.play('check');
      flash('REMIS', '#c8d4e0', 'rgba(150,180,210,.8)', 1200);
    }
    await Promise.all(fl);
    G.shown = G.balance; renderBalance();
    await sleep(1300);
    await clearTable();
    betPhase();
  }

  async function clearTable() {
    const L = G.L;
    uiLayer.querySelectorAll('.result').forEach(r => fade(r, [{ opacity: 1 }, { opacity: 0 }], 250).then(() => r.remove()));
    totals.forEach(t => { t.style.opacity = 0; }); dealerTotal.style.opacity = 0;
    const live = G.cards.filter(c => !c.gone);
    Snd.play('fold', 0.6);
    await Promise.all(live.map((c, k) => {
      c.gone = true;
      return new Promise(r => setTimeout(r, dur(k * 40))).then(() => {
        c.el.classList.remove('up');
        return tween(c.el, tf(L.discard[0] + (Math.random() - 0.5) * 8, L.discard[1] + (Math.random() - 0.5) * 6, 80 + Math.random() * 20, 0.75, c.cw), 420);
      });
    }));
    // zostaw kilka kart w stosie zużytych, resztę usuń
    G.cards.forEach((c, k) => { if (k < G.cards.length - 3) c.el.remove(); });
    G.cards = G.cards.slice(-3);
    G.cards.forEach(c => { c.owner = 'x'; });
    spots.forEach((s, i) => { if (i > 0) s.style.display = 'none'; });
  }

  function showBroke() {
    overlayHost.innerHTML = '';
    const ov = h('div', 'overlay'), d = h('div', 'dialog');
    d.append(h('h2', '', 'BRAK ŻETONÓW'), h('div', 'line'), h('p', '', 'Skończyły ci się żetony.\nWeź nowe i graj dalej!'));
    const b = h('button', 'gold', `Weź ${fmt(START)} żetonów`);
    b.onclick = () => {
      Snd.play('chipsBig');
      G.balance = G.shown = START; save(); renderBalance();
      ov.classList.remove('show');
      fade(ov, [{ opacity: 1 }, { opacity: 0 }], 300).then(() => { ov.remove(); betPhase(); });
    };
    d.append(b); ov.append(d); overlayHost.append(ov);
    requestAnimationFrame(() => ov.classList.add('show'));
    if (G.auto) setTimeout(() => b.click(), dur(300));
  }

  function onKey(e) {
    if (e.target && e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (G.phase === 'bet' && (k === ' ' || k === 'enter')) {
      e.preventDefault();
      if (G.bet < MIN_BET && G.lastBet && G.lastBet <= G.balance) { G.bet = G.lastBet; if (G.refreshBet) G.refreshBet(); }
      startRound();
      return;
    }
    if (G.pick) {
      const map = { d: 'hit', s: 'stand', p: 'double', r: 'split' };
      if (map[k]) { e.preventDefault(); G.pick(map[k]); }
    }
  }

  // ------------------------------------------------------------ Start
  function boot() { buildDom(); relayout(); showMenu(); }
  G.strategy = strategy;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
