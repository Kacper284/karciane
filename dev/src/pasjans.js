// pasjans.js — interfejs Pasjansa (Klondike): przeciąganie, klik = automatyczny ruch, cofanie.
(function () {
  'use strict';
  const UI = window.CardUI, S = window.SolCore, Snd = window.Snd;
  const { h } = UI;
  const G = { k: null, els: new Map(), draw3: false, seed: undefined, start: 0, timer: null, won: false, drag: null, busy: false };
  window.PasjansGame = G;
  UI.game = G;

  let slotEls = [], stockSlot, autoBtn, undoBtn;

  function layout(portrait, vw, vh) {
    if (!portrait) return { W: 1600, H: 900, cw: 116, colX: i => 800 + (i - 3) * 172, topY: 195, tabY: 380, down: 18, upOff: 38, bottom: 880, logo: [800, 860] };
    const W = 560, H = Math.round(Math.min(1300, Math.max(900, W * vh / vw)));
    return { W, H, cw: 72, colX: i => 280 + (i - 3) * 77, topY: 200, tabY: 330, down: 12, upOff: 30, bottom: H - 20, logo: [280, H - 60] };
  }
  function onRelayout() { if (G.k) { buildSlots(); render(false); } }

  // ------------------------------------------------------------ Pozycje
  const stockPos = () => [UI.L.colX(0), UI.L.topY];
  const wastePos = () => [UI.L.colX(1), UI.L.topY];
  const foundPos = s => [UI.L.colX(3 + s), UI.L.topY];
  function colOffsets(col) {
    const L = UI.L, t = G.k.tab[col];
    let down = L.down, up = L.upOff;
    const nd = t.filter(x => !x.up).length, nu = Math.max(0, t.filter(x => x.up).length - 1);
    const avail = L.bottom - L.cw * 1.414 - L.tabY;
    const need = nd * down + nu * up;
    if (need > avail && need > 0) { const f = avail / need; down *= f; up *= f; }
    return { down, up };
  }
  function tabPos(col, idx) {
    const L = UI.L, t = G.k.tab[col], o = colOffsets(col);
    let y = L.tabY;
    for (let i = 0; i < idx; i++) y += t[i].up ? o.up : o.down;
    return [L.colX(col), y];
  }

  function buildSlots() {
    const L = UI.L;
    slotEls.forEach(e => e.remove()); slotEls = [];
    const mk = (x, y, label) => {
      const s = h('div', 'slot'); s.style.setProperty('--cw', L.cw + 'px');
      s.style.left = (x - L.cw / 2) + 'px'; s.style.top = (y - L.cw * 0.707) + 'px';
      if (label) { s.textContent = label; s.style.cssText += `;display:flex;align-items:center;justify-content:center;font-size:${L.cw * 0.45}px;color:rgba(255,255,255,.16)`; }
      UI.under.append(s); slotEls.push(s); return s;
    };
    stockSlot = mk(...stockPos(), '↻');
    stockSlot.style.cursor = 'pointer';
    stockSlot.onclick = () => onStock();
    for (let s = 0; s < 4; s++) mk(...foundPos(s), UI.SUITS[s]);
    for (let c = 0; c < 7; c++) mk(UI.L.colX(c), UI.L.tabY, '');
  }

  // ------------------------------------------------------------ Rysowanie
  function elFor(c) {
    let el = G.els.get(c);
    if (!el) {
      el = UI.makeCard(c, UI.L.cw);
      el.addEventListener('pointerdown', e => onDown(e, c));
      UI.cards.append(el); G.els.set(c, el);
    }
    el.style.setProperty('--cw', UI.L.cw + 'px');
    return el;
  }
  // wylicza miejsce każdej karty i przesuwa ją (z animacją albo bez)
  function render(animate, skip) {
    const k = G.k, L = UI.L, moves = [];
    let z = 1;
    const put = (c, x, y, up, zi) => {
      const el = elFor(c);
      if (skip && skip.has(c)) return;
      el.classList.toggle('up', up);
      el.style.zIndex = zi;
      const t = UI.tf(x, y, 0, 1, L.cw);
      if (animate && el.style.transform && el.style.transform !== t) moves.push(UI.tween(el, t, 260));
      else el.style.transform = t;
    };
    const [sx, sy] = stockPos();
    k.stock.forEach((c, i) => put(c, sx - Math.min(i, 8) * 0.4, sy - Math.min(i, 8) * 0.6, false, z++));
    const [wx, wy] = wastePos();
    const fanN = k.draw3 ? 3 : 1;
    k.waste.forEach((c, i) => {
      const fromTop = k.waste.length - 1 - i;
      const shown = Math.min(fanN, k.waste.length);
      const off = fromTop < shown ? (shown - 1 - fromTop) * (L.portrait ? 16 : 28) : 0;
      put(c, wx + off, wy, true, 100 + i);
    });
    for (let s = 0; s < 4; s++) { const [fx, fy] = foundPos(s); k.found[s].forEach((c, i) => put(c, fx, fy, true, 200 + i)); }
    for (let col = 0; col < 7; col++) k.tab[col].forEach((x, i) => { const [tx, ty] = tabPos(col, i); put(x.c, tx, ty, x.up, 300 + i); });
    updateHud();
    return Promise.all(moves);
  }
  function updateHud() {
    const k = G.k;
    const sec = G.start ? Math.floor((Date.now() - G.start) / 1000) : 0;
    const t = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    UI.hudSub.textContent = `Ruchy: ${k.moves} · Czas: ${t} · ${k.draw3 ? 'po 3 karty' : 'po 1 karcie'}`;
    if (autoBtn) autoBtn.style.display = k.canAutoFinish() ? '' : 'none';
    if (undoBtn) undoBtn.disabled = !k.history.length || G.won;
  }

  // ------------------------------------------------------------ Gdzie leży karta
  function locate(c) {
    const k = G.k;
    if (k.waste.length && k.waste[k.waste.length - 1] === c) return { type: 'waste' };
    for (let s = 0; s < 4; s++) { const f = k.found[s]; if (f.length && f[f.length - 1] === c) return { type: 'found', s }; }
    for (let col = 0; col < 7; col++) { const i = k.tab[col].findIndex(x => x.c === c); if (i >= 0) return k.tab[col][i].up ? { type: 'tab', col, idx: i } : null; }
    if (k.stock.includes(c)) return { type: 'stock' };
    return null;
  }

  // ------------------------------------------------------------ Mysz i dotyk
  function onDown(e, c) {
    if (G.won || G.busy) return;
    const src = locate(c);
    if (!src) return;
    if (src.type === 'stock') { onStock(); return; }
    e.preventDefault();
    const cards = G.k.cardsAt(src);
    if (!cards.length) return;
    const [px, py] = UI.pointer(e);
    const els = cards.map(x => G.els.get(x));
    const base = els.map(el => el.style.transform);
    G.drag = { src, cards, els, base, sx: px, sy: py, moved: false, id: e.pointerId };
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* brak */ }
  }
  window.addEventListener('pointermove', e => {
    const d = G.drag; if (!d) return;
    const [px, py] = UI.pointer(e);
    const dx = px - d.sx, dy = py - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    if (!d.moved) { d.moved = true; d.els.forEach((el, i) => { el.style.zIndex = 1000 + i; el.classList.add('dragging'); }); }
    d.els.forEach((el, i) => { el.style.transform = d.base[i] + ` translate(${dx}px, ${dy}px)`; });
  });
  window.addEventListener('pointerup', e => {
    const d = G.drag; if (!d) return;
    G.drag = null;
    d.els.forEach(el => el.classList.remove('dragging'));
    if (!d.moved) { clickMove(d.src); return; }
    const [px, py] = UI.pointer(e);
    const dst = dropTarget(px - d.sx, py - d.sy, d);
    if (dst && G.k.canMove(d.src, dst)) doMove(d.src, dst, true);
    else { Snd.play('fold', 0.4); d.els.forEach((el, i) => { el.style.transform = d.base[i]; }); render(true); }
  });
  // cel upuszczenia: najbliższe miejsce pod środkiem przeciąganej karty
  function dropTarget(dx, dy, d) {
    const L = UI.L;
    const first = d.els[0];
    const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(d.base[0]);
    const cx = +m[1] + L.cw / 2 + dx, cy = +m[2] + L.cw * 0.707 + dy;
    void first;
    let best = null, bestD = 1e9;
    const consider = (dst, x, y) => { const dd = Math.hypot(cx - x, cy - y); if (dd < bestD && dd < L.cw * 1.1) { bestD = dd; best = dst; } };
    if (d.cards.length === 1) for (let s = 0; s < 4; s++) consider({ type: 'found' }, ...foundPos(s));
    for (let col = 0; col < 7; col++) {
      const t = G.k.tab[col];
      const [x, y] = t.length ? tabPos(col, t.length - 1) : [L.colX(col), L.tabY];
      consider({ type: 'tab', col }, x, y);
      // pozwól upuścić także nad całą kolumną
      if (Math.abs(cx - x) < L.cw * 0.6 && cy > L.tabY - L.cw * 0.5 && cy < y + L.cw * 1.2 && bestD > 20) { const dd = Math.abs(cx - x); if (dd < bestD) { bestD = dd; best = { type: 'tab', col }; } }
    }
    if (best && best.type === 'found' && !G.k.canMove(d.src, best)) {
      // spróbuj kolumny, jeśli stos końcowy nie pasuje
      return null;
    }
    return best;
  }
  function clickMove(src) {
    const dst = G.k.bestTarget(src);
    if (!dst) {
      const c = G.k.cardsAt(src)[0], el = c && G.els.get(c);
      if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
      Snd.play('fold', 0.3);
      return;
    }
    doMove(src, dst, false);
  }
  async function doMove(src, dst, dropped) {
    const res = G.k.move(src, dst);
    if (!res) return;
    if (!G.start) startTimer();
    Snd.play(dst.type === 'found' ? 'chips' : 'deal', dst.type === 'found' ? 0.6 : 0.7);
    await render(!dropped || true);
    if (res.flipped) Snd.play('flip', 0.6);
    if (dst.type === 'found') {
      const [fx, fy] = foundPos(res.cards[0].s);
      UI.burst(fx, fy, 10, { speed: 3 });
    }
    checkWin();
  }
  async function onStock() {
    if (G.won || G.busy) return;
    if (!G.k.stock.length && !G.k.waste.length) return;
    const recycle = !G.k.stock.length;
    G.k.drawStock();
    if (!G.start) startTimer();
    Snd.play(recycle ? 'shuffle' : 'flip', 0.6);
    await render(true);
  }

  // ------------------------------------------------------------ Gra
  function startTimer() {
    G.start = Date.now();
    clearInterval(G.timer);
    G.timer = setInterval(() => { if (!G.won) updateHud(); }, 1000);
  }
  function newGame() {
    UI.overlay.innerHTML = '';
    G.els.forEach(el => el.remove()); G.els.clear();
    G.k = new S.Klondike(G.seed, G.draw3);
    G.won = false; G.start = 0; clearInterval(G.timer);
    buildSlots();
    dealAnim();
  }
  async function dealAnim() {
    G.busy = true;
    const k = G.k, L = UI.L;
    render(false);
    const order = [];
    for (let row = 0; row < 7; row++) for (let col = row; col < 7; col++) order.push(k.tab[col][row]);
    const [sx, sy] = stockPos();
    order.forEach(x => { const el = G.els.get(x.c); el.dataset.final = el.style.transform; el.classList.remove('up'); el.style.transform = UI.tf(sx, sy, 0, 1, L.cw); });
    Snd.play('shuffle', 0.7);
    for (let i = 0; i < order.length; i++) {
      const x = order[i], el = G.els.get(x.c);
      UI.tween(el, el.dataset.final, 260).then(() => { if (x.up) { el.classList.add('up'); } });
      if (i % 3 === 0) Snd.play('deal', 0.4);
      await UI.sleep(45);
    }
    await UI.sleep(300);
    Snd.play('flip', 0.6);
    G.busy = false;
    render(false);
  }
  function undo() {
    if (G.won || G.busy || !G.k.undo()) return;
    Snd.play('click', 0.6);
    render(true);
  }
  async function autoFinish() {
    if (!G.k.canAutoFinish()) return;
    G.busy = true;
    while (!G.k.isWon()) {
      if (!G.k.autoStep()) break;
      Snd.play('chips', 0.4);
      render(true);
      await UI.sleep(90);
    }
    G.busy = false;
    await UI.sleep(300);
    checkWin();
  }
  function hint() {
    const hnt = G.k.hint();
    if (!hnt) { UI.flash('BRAK RUCHÓW', '#ff7a8a', 'rgba(255,60,90,.9)', 1200); return; }
    let el;
    if (hnt.src.type === 'stock') el = G.k.stock.length ? G.els.get(G.k.stock[G.k.stock.length - 1]) : stockSlot;
    else el = G.els.get(G.k.cardsAt(hnt.src)[0]);
    if (el) {
      el.animate([{ filter: 'none' }, { filter: 'drop-shadow(0 0 14px #ffd24d) brightness(1.15)' }, { filter: 'none' }], { duration: UI.dur(900), iterations: 2 });
    }
    Snd.play('turn', 0.4);
  }
  function checkWin() {
    if (!G.k.isWon() || G.won) { updateHud(); return; }
    G.won = true; clearInterval(G.timer);
    const sec = Math.floor((Date.now() - G.start) / 1000);
    const st = UI.store.get('pasjansStats', { won: 0, best: 0 });
    st.won++; if (!st.best || sec < st.best) st.best = sec;
    UI.store.set('pasjansStats', st);
    Snd.play('win'); UI.confetti();
    UI.flash('WYGRAŁEŚ!', '#ffd24d', 'rgba(255,200,60,.95)', 1800);
    // karty podskakują po kolei
    G.k.found.forEach((f, s) => f.forEach((c, i) => {
      const el = G.els.get(c);
      setTimeout(() => el.animate([{ transform: el.style.transform }, { transform: el.style.transform + ' translateY(-40px) rotate(8deg)' }, { transform: el.style.transform }], { duration: UI.dur(500) }), UI.dur((s * 13 + i) * 25));
    }));
    const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    setTimeout(() => UI.dialog({
      title: 'PASJANS UŁOŻONY!', big: `Czas ${fmt(sec)} · ${G.k.moves} ruchów`,
      text: `Ułożone pasjanse: ${st.won} · najlepszy czas: ${fmt(st.best)}`,
      buttons: [['Nowa gra', 'gold', newGame]],
    }), UI.dur(2200));
  }

  function start() {
    UI.hudButton('Nowa gra', () => { Snd.play('click'); newGame(); });
    undoBtn = UI.hudButton('Cofnij', undo);
    UI.hudButton('Podpowiedź', hint);
    autoBtn = UI.hudButton('Dokończ', autoFinish); autoBtn.classList.add('gold'); autoBtn.style.display = 'none';
    UI.hudButton('Zasady', () => UI.rulesPanel('Zasady Pasjansa (Klondike)', [
      ['Cel', 'Ułóż wszystkie karty na 4 stosach końcowych (u góry po prawej) — od asa do króla, każdy kolor osobno.'],
      ['Kolumny', 'W kolumnach układasz karty malejąco, na zmianę kolorami: czerwona na czarną, czarna na czerwoną.'],
      ['Puste', 'Na pustą kolumnę możesz położyć tylko króla (razem z kartami pod nim).'],
      ['Talia', 'Kliknij talię (lewy górny róg), aby odkryć kartę. Gdy się skończy — kliknij znowu, a karty wrócą.'],
      ['Ruch', 'Przeciągnij kartę albo po prostu ją kliknij — sama poleci w najlepsze miejsce.'],
      ['Skróty', 'Ctrl+Z / Backspace – cofnij · H – podpowiedź · N – nowa gra'],
    ]));
    document.addEventListener('keydown', e => {
      if (e.target && e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if ((k === 'z' && (e.ctrlKey || e.metaKey)) || k === 'backspace') { e.preventDefault(); undo(); }
      if (k === 'h') hint();
      if (k === 'n') newGame();
      if (k === ' ') { e.preventDefault(); onStock(); }
    });
    UI.relayout();
    newGame();
  }

  UI.init({ title: 'PASJANS', sub: '', layout, onRelayout, backdrop: 'felt', logo: 'PASJANS' });
  UI.menu({
    title: 'PASJANS', subtitle: 'KLONDIKE · DLA JEDNEJ OSOBY', button: 'Rozłóż karty', askName: false,
    extra(d) {
      d.append(h('label', '', 'Dobieranie z talii'));
      const row = h('div', 'btnrow'); row.style.justifyContent = 'center';
      const opts = [['Po 1 karcie (łatwiej)', false], ['Po 3 karty (trudniej)', true]];
      const btns = opts.map(([label, v]) => {
        const b = h('button', 'small', label);
        b.onclick = () => { G.draw3 = v; btns.forEach((x, i) => x.classList.toggle('gold', opts[i][1] === v)); };
        row.append(b); return b;
      });
      btns[0].classList.add('gold');
      d.append(row);
      const st = UI.store.get('pasjansStats', { won: 0, best: 0 });
      if (st.won) d.append(h('div', 'note', `Ułożone pasjanse: ${st.won}`));
    },
    notes: ['Ułóż wszystkie karty od asa do króla na stosach końcowych. Przeciągaj karty albo je klikaj — same polecą w dobre miejsce.'],
    onStart: start,
  });
})();
