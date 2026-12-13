// common.js — wspólny zestaw interfejsu dla gier (scena, tło, karty, efekty, menu, okna).
(function () {
  'use strict';
  const Snd = window.Snd;
  const SUITS = ['♣', '♦', '♥', '♠'];
  const RANKS = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
  const AVATAR = [['#6fb4ff', '#1d4f9c'], ['#ff8a5c', '#a3321a'], ['#ff7ab8', '#9c1f63'], ['#7be08a', '#1d7a37'], ['#c99bff', '#5a2aa0']];

  const UI = { speed: 1, auto: false, L: null, scale: 1, opts: null, SUITS, RANKS };
  window.CardUI = UI;

  // ------------------------------------------------------------ Narzędzia
  UI.$ = (s, el) => (el || document).querySelector(s);
  UI.h = function (tag, cls, text) { const el = document.createElement(tag); if (cls) el.className = cls; if (text !== undefined) el.textContent = text; return el; };
  const h = UI.h;
  UI.sleep = ms => new Promise(r => setTimeout(r, ms * UI.speed));
  UI.dur = ms => Math.max(1, ms * UI.speed);
  UI.lerp = (a, b, t) => a + (b - a) * t;
  UI.at = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
  UI.rankStr = r => RANKS[r] || String(r);
  UI.cardName = c => UI.rankStr(c.r) + SUITS[c.s];
  UI.tf = (x, y, rot, s, cw) => `translate(${(x - cw / 2).toFixed(1)}px, ${(y - cw * 0.707).toFixed(1)}px) rotate(${rot || 0}deg) scale(${s || 1})`;
  UI.tween = function (el, to, ms, easing) {
    const from = el.style.transform || 'none';
    el.style.transform = to;
    return el.animate([{ transform: from }, { transform: to }], { duration: UI.dur(ms), easing: easing || 'cubic-bezier(.25,.8,.3,1)' }).finished.catch(() => {});
  };
  UI.fade = (el, frames, ms) => el.animate(frames, { duration: UI.dur(ms), easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {});
  UI.toStage = function (rect) {
    const sr = UI.stage.getBoundingClientRect();
    return [(rect.left + rect.width / 2 - sr.left) / UI.scale, (rect.top + rect.height / 2 - sr.top) / UI.scale];
  };
  UI.pointer = function (e) {
    const sr = UI.stage.getBoundingClientRect();
    return [(e.clientX - sr.left) / UI.scale, (e.clientY - sr.top) / UI.scale];
  };
  UI.plural = (n, one, few, many) => (n === 1 ? one : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? few : many);
  UI.store = {
    get(k, def) { try { const v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* brak */ } },
  };

  // ------------------------------------------------------------ Karty
  UI.makeCard = function (card, cw, faceUp) {
    const el = h('div', 'card');
    el.style.setProperty('--cw', cw + 'px');
    const inner = h('div', 'inner'), back = h('div', 'back'), face = h('div', 'face');
    if (card) {
      if (card.s === 1 || card.s === 2) face.classList.add('red');
      const mk = (cls) => { const d = h('div', cls); d.append(document.createTextNode(UI.rankStr(card.r)), h('small', '', SUITS[card.s])); return d; };
      face.append(mk('corner'), h('div', 'pip', SUITS[card.s]), mk('corner br'));
    }
    inner.append(back, face); el.append(inner);
    if (faceUp) el.classList.add('up');
    return el;
  };

  // ------------------------------------------------------------ Scena
  UI.init = function (opts) {
    UI.opts = opts;
    const vp = h('div'); vp.id = 'viewport';
    UI.bg = h('canvas'); UI.bg.id = 'bg';
    const stage = UI.stage = h('div'); stage.id = 'stage';
    const layer = (z) => { const l = h('div', 'layer'); l.style.zIndex = z; return l; };
    UI.under = layer(1); UI.mid = layer(2); UI.cards = layer(3);
    UI.fx = h('canvas'); UI.fx.id = 'fx';
    UI.ui = layer(65); UI.overlay = layer(70);
    UI.menuEl = h('div'); UI.menuEl.id = 'menu';
    stage.append(UI.under, UI.mid, UI.cards, UI.fx, UI.ui, UI.overlay, UI.menuEl);
    vp.append(UI.bg, stage); document.body.append(vp);

    const hud = UI.hud = h('div'); hud.id = 'hudTop';
    UI.hudRow = h('div', 'btnrow');
    UI.hudSub = h('div', 'sub', opts.sub || ''); UI.hudSub.id = 'hudSub';
    hud.append(h('h1', '', opts.title), UI.hudSub, UI.hudRow);
    const right = UI.hudRight = h('div'); right.id = 'hudRight';
    const bSound = h('button', 'small', 'Dźwięki: wł.'); bSound.id = 'soundBtn';
    bSound.onclick = () => { Snd.init(); const on = Snd.toggle(); bSound.textContent = 'Dźwięki: ' + (on ? 'wł.' : 'wył.'); };
    right.append(bSound);
    UI.hubUrl = window.HUB_URL !== undefined ? window.HUB_URL : 'index.html';
    if (UI.hubUrl) { const b = h('button', 'small', '← Wszystkie gry'); b.onclick = () => { location.href = UI.hubUrl; }; right.append(b); }
    UI.panel = h('div'); UI.panel.id = 'panel'; UI.panel.className = 'hidden';
    UI.side = h('div', 'side'); UI.side.style.display = 'none';
    UI.ui.append(hud, right, UI.panel, UI.side);
    hud.style.display = 'none'; right.style.display = 'none';
    window.addEventListener('resize', UI.relayout);
    document.addEventListener('pointerdown', () => Snd.init());
    UI.relayout();
  };
  UI.showHud = function (on) {
    UI.hud.style.display = on ? '' : 'none'; UI.hudRight.style.display = on ? '' : 'none';
    UI.$('#soundBtn').textContent = 'Dźwięki: ' + (Snd.on ? 'wł.' : 'wył.');
  };
  UI.hudButton = function (label, fn) { const b = h('button', 'small', label); b.onclick = fn; UI.hudRow.append(b); return b; };
  UI.relayout = function () {
    const vw = window.innerWidth, vh = window.innerHeight;
    const portrait = vw / vh < 0.8;
    const L = UI.opts.layout(portrait, vw, vh);
    L.portrait = portrait;
    const s = Math.min(vw / L.W, vh / L.H);
    L.scale = s; L.offX = (vw - L.W * s) / 2; L.offY = (vh - L.H * s) / 2;
    UI.L = L; UI.scale = s;
    document.body.classList.toggle('portrait', portrait);
    UI.stage.style.width = L.W + 'px'; UI.stage.style.height = L.H + 'px';
    UI.stage.style.transform = `translate(${L.offX}px, ${L.offY}px) scale(${s})`;
    UI.drawBackdrop(); UI.sizeFx();
    if (UI.opts.onRelayout) UI.opts.onRelayout(L);
  };

  // ------------------------------------------------------------ Tło
  UI.drawBackdrop = function () {
    const L = UI.L, dpr = Math.min(window.devicePixelRatio || 1, 2), k = L.scale * dpr;
    const vw = window.innerWidth, vh = window.innerHeight;
    UI.bg.width = Math.round(vw * dpr); UI.bg.height = Math.round(vh * dpr);
    UI.bg.style.width = vw + 'px'; UI.bg.style.height = vh + 'px';
    const c = UI.bg.getContext('2d');
    c.setTransform(k, 0, 0, k, L.offX * dpr, L.offY * dpr);
    const X0 = -L.offX / L.scale, Y0 = -L.offY / L.scale, W = vw / L.scale, H = vh / L.scale;
    const rng = mkRng(31);
    const kind = UI.opts.backdrop || 'oval';
    let g;
    if (kind === 'felt') {
      // cały ekran to sukno
      g = c.createRadialGradient(L.W / 2, L.H * 0.4, 40, L.W / 2, L.H * 0.5, Math.max(W, H) * 0.75);
      g.addColorStop(0, '#2a9a5a'); g.addColorStop(0.55, '#17693c'); g.addColorStop(1, '#08321b');
      c.fillStyle = g; c.fillRect(X0, Y0, W, H);
      for (let i = 0; i < 14000; i++) {
        c.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.035)';
        c.fillRect(X0 + rng() * W, Y0 + rng() * H, 1.4, 1.4);
      }
      g = c.createRadialGradient(L.W / 2, L.H / 2, Math.min(W, H) * 0.35, L.W / 2, L.H / 2, Math.max(W, H) * 0.8);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.55)');
      c.fillStyle = g; c.fillRect(X0, Y0, W, H);
      if (L.logo) {
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = `bold ${L.portrait ? 34 : 52}px Georgia, serif`; c.fillStyle = 'rgba(255,230,160,.10)';
        c.fillText(UI.opts.logo || UI.opts.title, L.logo[0], L.logo[1]);
      }
      return;
    }
    g = c.createRadialGradient(L.cx, L.cy - L.ry * 0.3, 50, L.cx, L.cy, Math.max(W, H) * 0.8);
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
    if (L.logo) {
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `bold ${L.portrait ? 34 : 44}px Georgia, serif`; c.fillStyle = 'rgba(255,230,160,.13)';
      c.fillText(UI.opts.logo || UI.opts.title, L.logo[0], L.logo[1]);
    }
  };
  function mkRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0; let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  UI.mkRng = mkRng;

  // ------------------------------------------------------------ Cząsteczki
  const parts = []; let fxRunning = false;
  UI.sizeFx = function () {
    const L = UI.L, dpr = Math.min(window.devicePixelRatio || 1, 2);
    UI.fx.width = Math.round(L.W * L.scale * dpr); UI.fx.height = Math.round(L.H * L.scale * dpr);
    UI.fx.getContext('2d').setTransform(L.scale * dpr, 0, 0, L.scale * dpr, 0, 0);
  };
  UI.burst = function (x, y, n, opts) {
    opts = opts || {};
    const colors = opts.colors || ['#ffd966', '#fff2b0', '#ffb733'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (opts.speed || 5) * (0.3 + Math.random());
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: opts.gravity !== undefined ? opts.gravity : 0.1, life: 1, decay: 0.015 + Math.random() * 0.02,
        color: colors[i % colors.length], size: opts.size || (2 + Math.random() * 2.5), shape: 'dot', rot: 0, vr: 0 });
    }
    if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxTick); }
  };
  UI.confetti = function () {
    const L = UI.L, cols = ['#ffd24d', '#ff4d6a', '#4dc3ff', '#7dff7a', '#ffffff', '#c77dff'];
    for (let i = 0; i < 160; i++) parts.push({ x: Math.random() * L.W, y: -20 - Math.random() * 200, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 3,
      g: 0.05, life: 1, decay: 0.004 + Math.random() * 0.004, color: cols[i % cols.length], size: 6 + Math.random() * 6, shape: 'rect', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3 });
    if (!fxRunning) { fxRunning = true; requestAnimationFrame(fxTick); }
  };
  function fxTick() {
    const c = UI.fx.getContext('2d'), L = UI.L;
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

  // ------------------------------------------------------------ Napisy
  UI.flash = function (text, color, glow, ms, top) {
    const f = h('div', 'flash', text);
    f.style.color = color || '#ffd24d';
    f.style.textShadow = `0 0 24px ${glow || 'rgba(255,200,60,.8)'}, 0 4px 10px rgba(0,0,0,.85)`;
    if (top) f.style.top = top;
    if (UI.L.portrait) f.style.fontSize = '34px';
    UI.ui.append(f);
    return f.animate([
      { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1.12)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.32 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.78 },
      { transform: 'translate(-50%,-60%) scale(1.05)', opacity: 0 },
    ], { duration: UI.dur(ms || 1100), easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => f.remove());
  };
  UI.bubble = function (x, y, text, color) {
    const b = h('div', 'bubble', text);
    b.style.background = color || '#333';
    UI.at(b, x, y);
    UI.ui.append(b);
    b.animate([
      { transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 },
      { transform: 'translate(-50%,-50%) scale(1.12)', opacity: 1, offset: 0.15 },
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%,-80%) scale(1)', opacity: 1, offset: 0.8 },
      { transform: 'translate(-50%,-110%) scale(.95)', opacity: 0 },
    ], { duration: UI.dur(1600), easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {}).then(() => b.remove());
  };
  UI.floatText = function (x, y, text, color) {
    const f = h('div', 'floatwin', text); if (color) f.style.color = color;
    UI.at(f, x, y); UI.ui.append(f);
    f.animate([{ transform: 'translate(-50%,-50%) scale(.5)', opacity: 0 }, { transform: 'translate(-50%,-70%) scale(1.15)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%,-170%) scale(1)', opacity: 0 }], { duration: UI.dur(1800), easing: 'ease-out', fill: 'forwards' })
      .finished.catch(() => {}).then(() => f.remove());
  };

  // ------------------------------------------------------------ Tabliczki graczy
  UI.plate = function (name, colorIdx, sub) {
    const pl = h('div', 'plate');
    const av = h('div', 'avatar', (name || '?').charAt(0).toUpperCase());
    const [c1, c2] = AVATAR[colorIdx % AVATAR.length];
    av.style.background = `radial-gradient(circle at 35% 30%, ${c1}, ${c2})`;
    const info = h('div', 'info');
    info.append(h('div', 'top', name), h('div', 'count', sub || ''));
    pl.append(av, info);
    return pl;
  };
  UI.seat = function (name, colorIdx, me) {
    const el = h('div', 'seat' + (me ? ' me' : ''));
    el.append(UI.plate(name, colorIdx), h('div', 'pill'));
    el.querySelector('.pill').style.display = 'none';
    return el;
  };
  UI.setPill = function (seatEl, text, color) {
    const pill = seatEl.querySelector('.pill');
    pill.textContent = text || ''; pill.style.display = text ? '' : 'none';
    pill.className = 'pill' + (color === 'turn' ? ' turn' : '');
    pill.style.background = color === 'turn' ? '' : (color || '#444');
    if (text) { void pill.offsetWidth; pill.classList.add('pop'); }
  };

  // ------------------------------------------------------------ Menu i okna
  UI.menu = function (o) {
    const m = UI.menuEl;
    m.innerHTML = ''; m.style.display = '';
    UI.showHud(false);
    const d = h('div', 'dialog');
    d.append(h('div', 'suits', '♠ ♥ ♦ ♣'), h('h1', '', o.title), h('div', 'subtitle', o.subtitle || ''));
    let inp = null;
    if (o.askName !== false) {
      d.append(h('label', '', 'Twoje imię'));
      inp = h('input'); inp.maxLength = 14; inp.placeholder = 'np. Kacper';
      inp.value = UI.store.get('pokerName', '') || '';
      d.append(inp);
    }
    if (o.extra) o.extra(d);
    const go = h('button', 'gold', o.button || 'Zagraj');
    go.style.width = '100%'; go.style.marginTop = '18px';
    const start = () => {
      Snd.init(); Snd.play('click');
      const name = inp ? ((inp.value || '').trim().slice(0, 14) || 'Gracz') : 'Gracz';
      if (inp) UI.store.set('pokerName', name);
      m.style.display = 'none';
      UI.showHud(true);
      o.onStart(name);
    };
    go.onclick = start;
    if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') start(); });
    d.append(go);
    (o.notes || []).forEach(t => d.append(h('div', 'note', t)));
    if (UI.hubUrl) { const a = h('a', '', '← Wszystkie gry'); a.href = UI.hubUrl; a.style.cssText = 'display:inline-block;margin-top:14px;font-weight:700'; d.append(a); }
    m.append(d);
  };
  // okno w stylu kasyna; buttons: [[label, cls, fn]]
  UI.dialog = function (o) {
    const ov = h('div', 'overlay'), d = h('div', 'dialog');
    d.append(h('h2', '', o.title), h('div', 'line'));
    if (o.big) d.append(h('div', 'big', o.big));
    if (o.text) d.append(h('p', '', o.text));
    if (o.body) o.body(d);
    const close = () => { ov.classList.remove('show'); return UI.fade(ov, [{ opacity: 1 }, { opacity: 0 }], 250).then(() => ov.remove()); };
    (o.buttons || []).forEach(([label, cls, fn], i) => {
      const b = h('button', cls || '', label);
      if (i > 0) { b.style.marginTop = '10px'; }
      b.onclick = () => { Snd.play('click'); b.disabled = true; close().then(() => fn && fn()); };
      d.append(b);
      if (i < o.buttons.length - 1) d.append(h('br'));
    });
    if (o.note) d.append(h('p', 'wait', o.note));
    ov.append(d); UI.overlay.append(ov);
    requestAnimationFrame(() => ov.classList.add('show'));
    ov.close = close;
    if (UI.auto && o.buttons && o.buttons.length) setTimeout(() => { const b = d.querySelector('button'); if (b && !b.disabled) b.click(); }, UI.dur(400));
    return ov;
  };
  // ściąga z zasadami w panelu bocznym
  UI.rulesPanel = function (title, rules) {
    const side = UI.side;
    if (side.style.display !== 'none') { side.style.display = 'none'; return; }
    side.style.display = ''; side.innerHTML = '';
    side.append(h('h3', '', title));
    rules.forEach(([k, v]) => { const d = h('div', 'rule'); d.append(h('b', '', k), document.createTextNode(' ' + v)); side.append(d); });
  };
})();
