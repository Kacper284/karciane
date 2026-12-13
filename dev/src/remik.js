// remik.js — interfejs Remika (ty + 2 boty).
(function () {
  'use strict';
  const UI = window.CardUI, R = window.RummyCore, Snd = window.Snd;
  const { h } = UI;
  const G = { g: null, name: 'Gracz', els: new Map(), loc: new Map(), sel: [], pending: [], seed: undefined, busy: false, resolve: null, sortBy: 'suit', limit: 300 };
  window.RemikGame = G;
  UI.game = G;
  const BOTS = ['Marek', 'Ania'];
  const OWNER_COL = ['#6fb4ff', '#ff8a5c', '#ff7ab8'];
  let seats = [], stockEl, meldHits = [], pendBox, fans = [];

  function layout(portrait, vw, vh) {
    if (!portrait) return { W: 1600, H: 900, cx: 800, cy: 390, rx: 610, ry: 275, cw: 86, cwM: 58, cwBot: 40, cwPile: 84,
      seats: [null, [130, 420], [1470, 420]], fans: [null, [130, 320], [1470, 320]], stock: [720, 165], discard: [870, 165],
      area: [290, 255, 1310, 600], handY: 770, handX: 690, handW: 820, logo: [800, 640] };
    const W = 560, H = Math.round(Math.min(1300, Math.max(900, W * vh / vw)));
    return { W, H, cx: 280, cy: Math.round(H * 0.42), rx: 262, ry: Math.round(H * 0.31), cw: 58, cwM: 38, cwBot: 28, cwPile: 56,
      seats: [null, [74, Math.round(H * 0.17)], [486, Math.round(H * 0.17)]], fans: [null, [74, Math.round(H * 0.17) - 56], [486, Math.round(H * 0.17) - 56]],
      stock: [228, Math.round(H * 0.13)], discard: [330, Math.round(H * 0.13)],
      area: [22, Math.round(H * 0.24), 538, Math.round(H * 0.6)], handY: Math.round(H * 0.68), handX: 280, handW: 530, logo: [280, Math.round(H * 0.42)] };
  }
  function onRelayout(L) {
    seats.forEach((s, i) => { if (s && i > 0) UI.at(s, L.seats[i][0], L.seats[i][1]); });
    if (G.g) { renderStock(); renderFans(); render(false); }
  }

  // ------------------------------------------------------------ Karty
  function mkCard(c, cw) {
    if (!R.isJ(c)) return UI.makeCard(c, cw, true);
    const el = UI.makeCard(null, cw, true);
    const face = el.querySelector('.face');
    face.classList.add('joker');
    if (c.s === 1) face.classList.add('red');
    face.append(h('div', 'jk-top', 'JOKER'), h('div', 'pip', '★'), h('div', 'jk-bot', 'JOKER'));
    return el;
  }
  const label = c => (R.isJ(c) ? 'Joker' : UI.cardName(c));

  // ------------------------------------------------------------ Pozycje
  function handOrder() {
    const hand = G.g.hands[0];
    const pend = new Set(G.pending.flat());
    const list = hand.filter(c => !pend.has(c));
    const rk = c => (R.isJ(c) ? 99 : c.r);
    if (G.sortBy === 'suit') list.sort((a, b) => (R.isJ(a) - R.isJ(b)) || a.s - b.s || rk(a) - rk(b));
    else list.sort((a, b) => rk(a) - rk(b) || a.s - b.s);
    return list;
  }
  function handPos(k, n) {
    const L = UI.L, cw = L.cw;
    if (L.portrait && n > 11) {
      const per = Math.ceil(n / 2), row = k < per ? 0 : 1, kk = row ? k - per : k, nn = row ? n - per : per;
      const sp = Math.min(cw * 0.72, (L.handW - cw) / Math.max(1, nn - 1));
      return { x: L.handX + (kk - (nn - 1) / 2) * sp, y: L.handY + row * cw * 0.9, rot: 0 };
    }
    const sp = Math.min(cw * 0.72, (L.handW - cw) / Math.max(1, n - 1));
    const off = k - (n - 1) / 2;
    return { x: L.handX + off * sp, y: L.handY + off * off * 0.35, rot: off * 1.2 };
  }
  // rozkład układów na stole (wierszami)
  function meldLayout() {
    const L = UI.L, g = G.g, cw = L.cwM, step = cw * 0.42, gap = L.portrait ? 12 : 22, rowH = cw * 1.414 + (L.portrait ? 16 : 22);
    const [x0, y0, x1] = L.area;
    const groups = g.melds.map((m, i) => ({ kind: 'meld', i, cards: m.cards, owner: m.owner }))
      .concat(G.pending.map((cards, i) => ({ kind: 'pend', i, cards: (R.analyze(cards) || { cards }).cards, owner: 0 })));
    const out = [];
    let x = x0, y = y0 + cw * 0.707;
    for (const gr of groups) {
      const w = cw + step * (gr.cards.length - 1);
      if (x + w > x1 && x > x0) { x = x0; y += rowH; }
      out.push(Object.assign({ x, y, w, h: cw * 1.414, step }, gr));
      x += w + gap;
    }
    return out;
  }

  // ------------------------------------------------------------ Rysowanie
  function renderStock() {
    const L = UI.L;
    if (!stockEl) { stockEl = h('div', 'drawpile'); stockEl.onclick = () => humanDraw('stock'); UI.under.append(stockEl); }
    stockEl.innerHTML = '';
    const n = G.g ? G.g.stock.length : 0;
    for (let i = 0; i < Math.min(5, Math.ceil(n / 12)); i++) {
      const c = UI.makeCard(null, L.cwPile);
      c.style.transform = UI.tf(L.stock[0] - i * 1.2, L.stock[1] - i * 1.8, 0, 1, L.cwPile);
      stockEl.append(c);
    }
    const lab = h('div', 'label', `Talia: ${n}`);
    lab.style.left = L.stock[0] + 'px'; lab.style.top = (L.stock[1] + L.cwPile * 0.707 + 6) + 'px';
    stockEl.append(lab);
  }
  function renderFans() {
    const L = UI.L, g = G.g;
    fans.forEach(f => f && f.remove()); fans = [];
    for (let p = 1; p < 3; p++) {
      const f = h('div', 'layer');
      const n = g.hands[p].length, cw = L.cwBot, show = Math.min(n, 14);
      const spread = Math.min(cw * 0.3, (L.portrait ? 100 : 160) / Math.max(1, show));
      for (let k = 0; k < show; k++) {
        const c = UI.makeCard(null, cw), off = k - (show - 1) / 2;
        c.style.transform = UI.tf(L.fans[p][0] + off * spread, L.fans[p][1] + Math.abs(off) * 1.2, off * 4, 1, cw);
        f.append(c);
      }
      UI.cards.prepend(f); fans[p] = f;
      seats[p].querySelector('.count').textContent = `${n} ${UI.plural(n, 'karta', 'karty', 'kart')}${g.opened[p] ? ' · wyłożył' + (p === 2 ? 'a' : '') : ''}`;
    }
    if (seats[0]) seats[0].querySelector('.count').textContent = g.opened[0] ? 'Wyłożone ✓' : `Do otwarcia: ${R.OPEN} pkt`;
  }
  // gdzie jest każda karta: 'hand', 'meld', 'pend', 'disc', 'bot1', 'bot2', 'stock', 'deep'
  function locations() {
    const g = G.g, m = new Map();
    g.stock.forEach(c => m.set(c, 'stock'));
    g.discard.forEach((c, i) => m.set(c, i >= g.discard.length - 2 ? 'disc' : 'deep'));
    g.hands[1].forEach(c => m.set(c, 'bot1'));
    g.hands[2].forEach(c => m.set(c, 'bot2'));
    g.hands[0].forEach(c => m.set(c, 'hand'));
    G.pending.flat().forEach(c => m.set(c, 'pend'));
    g.melds.forEach(md => md.cards.forEach(c => m.set(c, 'meld')));
    return m;
  }
  function originOf(loc) {
    const L = UI.L;
    if (loc === 'bot1') return [L.fans[1][0], L.fans[1][1], L.cwBot / L.cw];
    if (loc === 'bot2') return [L.fans[2][0], L.fans[2][1], L.cwBot / L.cw];
    if (loc === 'disc' || loc === 'deep') return [L.discard[0], L.discard[1], L.cwPile / L.cw];
    return [L.stock[0], L.stock[1], L.cwPile / L.cw];
  }
  function render(animate) {
    const g = G.g, L = UI.L;
    const loc = locations();
    const targets = new Map(); // karta -> {x,y,rot,cw,z}
    const order = handOrder();
    order.forEach((c, k) => { const p = handPos(k, order.length); targets.set(c, { x: p.x, y: p.y, rot: p.rot, cw: L.cw, z: 100 + k, hand: true }); });
    const ml = meldLayout();
    ml.forEach(gr => gr.cards.forEach((c, i) => targets.set(c, { x: gr.x + L.cwM / 2 + i * gr.step, y: gr.y, rot: 0, cw: L.cwM, z: 10 + i })));
    g.discard.slice(-2).forEach((c, i) => targets.set(c, { x: L.discard[0] + (i ? 0 : -4), y: L.discard[1] + (i ? 0 : 3), rot: i ? 0 : -6, cw: L.cwPile, z: 50 + i, disc: true }));
    const moves = [];
    // karty, które znikają ze stołu (do botów / głębiej w stos)
    G.els.forEach((el, c) => {
      if (targets.has(c)) return;
      const to = loc.get(c);
      G.els.delete(c);
      if (animate && (to === 'bot1' || to === 'bot2')) {
        const [x, y, s] = originOf(to);
        el.classList.remove('up');
        const ecw = parseFloat(el.style.getPropertyValue('--cw')) || L.cw;
        void s;
        moves.push(UI.tween(el, UI.tf(x, y, 0, L.cwBot / ecw, ecw), 360).then(() => el.remove()));
      } else el.remove();
    });
    targets.forEach((t, c) => {
      let el = G.els.get(c);
      if (!el) {
        el = mkCard(c, t.cw);
        el.addEventListener('click', () => onCardClick(c));
        el.addEventListener('dblclick', () => onCardDbl(c));
        const prev = G.loc.get(c);
        const [ox, oy] = originOf(prev || 'stock');
        const fromBack = prev === 'stock' || prev === 'bot1' || prev === 'bot2';
        el.style.transform = UI.tf(ox, oy, 0, (prev === 'bot1' || prev === 'bot2' ? UI.L.cwBot : UI.L.cwPile) / t.cw, t.cw);
        if (fromBack && animate) { el.classList.remove('up'); setTimeout(() => el.classList.add('up'), UI.dur(160)); }
        UI.cards.append(el); G.els.set(c, el);
      }
      el.style.setProperty('--cw', t.cw + 'px');
      el.style.zIndex = t.z;
      el.classList.toggle('mine', !!t.hand);
      el.classList.toggle('sel', G.sel.includes(c));
      const tr = UI.tf(t.x, t.y, t.rot, 1, t.cw);
      if (animate && el.style.transform !== tr) moves.push(UI.tween(el, tr, 340)); else el.style.transform = tr;
    });
    G.loc = loc;
    renderMeldHits(ml);
    renderStock(); renderFans(); updatePanelInfo();
    return Promise.all(moves);
  }
  function renderMeldHits(ml) {
    meldHits.forEach(e => e.remove()); meldHits = [];
    if (pendBox) { pendBox.remove(); pendBox = null; }
    const L = UI.L;
    ml.forEach(gr => {
      const d = h('div', 'meldhit' + (gr.kind === 'pend' ? ' pend' : ''));
      d.style.left = (gr.x - 6) + 'px'; d.style.top = (gr.y - gr.h / 2 - 6) + 'px';
      d.style.width = (gr.w + 12) + 'px'; d.style.height = (gr.h + 12) + 'px';
      d.style.borderColor = gr.kind === 'pend' ? '#ffd24d' : OWNER_COL[gr.owner] + '88';
      if (gr.kind === 'meld') d.onclick = () => onMeldClick(gr.i);
      UI.mid.append(d); meldHits.push(d);
    });
    void L;
  }

  // ------------------------------------------------------------ Gra
  function start(name) {
    G.name = name;
    seats = [UI.seat(G.name, 0, true), UI.seat(BOTS[0], 1), UI.seat(BOTS[1], 2)];
    seats[0].id = 'me';
    UI.ui.append(seats[0]); UI.mid.append(seats[1], seats[2]);
    UI.hudButton('Sortuj', () => { G.sortBy = G.sortBy === 'suit' ? 'rank' : 'suit'; Snd.play('click', 0.5); render(true); });
    UI.hudButton('Wyniki', showScores);
    UI.hudButton('Zasady', () => UI.rulesPanel('Zasady Remika', [
      ['Cel', 'Pozbądź się wszystkich kart. Rundę wygrywa ten, kto odrzuci ostatnią kartę.'],
      ['Tura', 'Dobierz kartę (z talii albo ze stosu odrzuconych), wyłóż układy lub dołóż karty, na koniec odrzuć jedną kartę.'],
      ['Układy', 'Grupa: 3–4 karty tej samej figury w różnych kolorach. Sekwens: min. 3 kolejne karty w jednym kolorze (A-2-3 albo Q-K-A).'],
      ['Joker', 'Zastępuje dowolną kartę. W układzie nie więcej jokerów niż zwykłych kart. Jokera ze stołu możesz wymienić na kartę, którą zastępuje.'],
      ['Otwarcie', `Pierwsze wyłożenie musi mieć razem co najmniej ${R.OPEN} punktów. Dopiero potem możesz dokładać karty do układów na stole.`],
      ['Punkty', 'Karty 2–10 tyle, ile oczek; J, Q, K po 10; as 11 (w A-2-3 liczy się 1). Joker ma wartość karty, którą zastępuje.'],
      ['Kara', 'Po rundzie przegrani dostają punkty karne za karty w ręce (joker 25). Kto się nie wyłożył — podwójnie.'],
      ['Koniec', `Gra kończy się, gdy ktoś przekroczy ${G.limit} punktów karnych. Wygrywa ten, kto ma ich najmniej.`],
      ['Ruch', 'Zaznaczaj karty kliknięciem. Dołożenie: zaznacz kartę i kliknij układ na stole. Dwuklik na karcie = odrzuć.'],
    ]));
    UI.relayout();
    newGame();
  }
  function newGame() {
    UI.overlay.innerHTML = '';
    G.g = new R.Game([G.name, ...BOTS], G.seed, G.limit);
    nextRound();
  }
  async function nextRound() {
    const g = G.g;
    G.els.forEach(el => el.remove()); G.els.clear(); G.loc = new Map();
    G.sel = []; G.pending = [];
    g.newRound();
    g.events = [];
    seats.forEach(s => { UI.setPill(s, '', ''); s.classList.remove('turn'); });
    UI.hudSub.textContent = `Runda ${g.round} · karne: ${g.scores.join(' / ')}`;
    Snd.play('shuffle');
    UI.flash(`RUNDA ${g.round}`, '#ffd24d', 'rgba(255,190,60,.9)', 1100);
    // rozdanie: ręka gracza wjeżdża z talii
    G.busy = true;
    renderStock(); renderFans();
    const order = handOrder();
    G.loc = new Map(order.map(c => [c, 'stock']));
    await render(true);
    Snd.play('deal', 0.6);
    G.busy = false;
    await loop();
  }
  async function loop() {
    const g = G.g;
    while (g.phase !== 'done') {
      turnMark(g.turn);
      if (g.turn === 0 && !UI.auto) await humanTurn();
      else await botTurn(g.turn);
      if (g.phase === 'done') break;
    }
    turnMark(-1);
    await roundEnd();
  }
  function turnMark(p) { seats.forEach((s, i) => s.classList.toggle('turn', i === p)); }

  async function botTurn(p) {
    const g = G.g;
    await UI.sleep(p === 0 ? 250 : 700);
    g.botDraw(p);
    await processEvents(p);
    await UI.sleep(p === 0 ? 150 : 450);
    if (g.phase === 'play') { g.botPlay(p); await processEvents(p); }
  }
  async function processEvents() {
    const g = G.g, names = [G.name, ...BOTS];
    const evs = g.events.splice(0);
    for (const e of evs) {
      if (e.t === 'draw') {
        Snd.play('deal', 0.7);
        if (e.p > 0) UI.setPill(seats[e.p], e.from === 'discard' ? `Bierze ${label(e.c)}` : 'Dobiera', '#4d5966');
        await render(true);
      } else if (e.t === 'open') {
        Snd.play('win', 0.5);
        UI.flash(e.p === 0 ? `WYKŁADASZ ${e.value} PKT!` : `${names[e.p].toUpperCase()} WYKŁADA ${e.value} PKT`, '#7dff7a', 'rgba(60,220,90,.9)', 1300);
      } else if (e.t === 'meld') {
        Snd.play('chips', 0.5);
        await render(true);
        await UI.sleep(200);
      } else if (e.t === 'add') {
        Snd.play('chips', 0.4);
        if (e.p > 0) UI.setPill(seats[e.p], `Dokłada ${e.cards.map(label).join(' ')}`, '#2b6cb3');
        await render(true);
      } else if (e.t === 'swap') {
        Snd.play('turn', 0.5);
        UI.flash(e.p === 0 ? 'ZABIERASZ JOKERA!' : `${names[e.p].toUpperCase()} ZABIERA JOKERA`, '#ffd24d', 'rgba(255,200,60,.9)', 1100);
        await render(true);
      } else if (e.t === 'discard') {
        Snd.play('flip', 0.6);
        if (e.p > 0) UI.setPill(seats[e.p], `Odrzuca ${label(e.c)}`, '#a32a24');
        await render(true);
      } else if (e.t === 'reshuffle') {
        Snd.play('shuffle'); UI.flash('TASOWANIE', '#7ee0ff', 'rgba(60,180,255,.9)', 900);
        await render(true);
      }
    }
    render(false);
  }

  // ------------------------------------------------------------ Ruch gracza
  function humanTurn() {
    return new Promise(resolve => { G.resolve = resolve; G.sel = []; showPanel(); Snd.play('turn', 0.5); });
  }
  function endHuman() { const r = G.resolve; G.resolve = null; UI.panel.className = 'hidden'; if (r) r(); }
  async function humanDraw(from) {
    const g = G.g;
    if (!G.resolve || g.turn !== 0 || g.phase !== 'draw' || G.busy) return;
    G.busy = true;
    if (from === 'stock') g.drawStock(0); else g.drawDiscard(0);
    await processEvents();
    G.busy = false;
    showPanel();
  }
  function onCardClick(c) {
    const g = G.g;
    if (!G.resolve || G.busy) return;
    if (g.discard[g.discard.length - 1] === c && g.phase === 'draw') { humanDraw('discard'); return; }
    if (g.phase !== 'play' || !g.hands[0].includes(c) || G.pending.flat().includes(c)) return;
    const i = G.sel.indexOf(c);
    if (i >= 0) G.sel.splice(i, 1); else G.sel.push(c);
    Snd.play('click', 0.4);
    render(false); showPanel();
  }
  function onCardDbl(c) {
    const g = G.g;
    if (!G.resolve || g.phase !== 'play' || !g.hands[0].includes(c)) return;
    G.sel = [c];
    doDiscard();
  }
  async function onMeldClick(mi) {
    const g = G.g;
    if (!G.resolve || g.phase !== 'play' || G.busy) return;
    if (!G.sel.length) { toast('Najpierw zaznacz kartę z ręki, potem kliknij układ.'); return; }
    if (!g.opened[0]) { toast(`Najpierw musisz się wyłożyć (min. ${R.OPEN} pkt).`); return; }
    G.busy = true;
    if (g.canAdd(0, G.sel, mi)) g.add(0, G.sel.slice(), mi);
    else if (G.sel.length === 1 && g.canSwap(0, G.sel[0], mi) >= 0) g.swap(0, G.sel[0], mi);
    else { G.busy = false; toast(g.hands[0].length - G.sel.length < 1 ? 'Musi ci zostać karta do odrzucenia.' : 'Te karty nie pasują do tego układu.'); Snd.play('fold', 0.4); return; }
    G.sel = [];
    await processEvents();
    G.busy = false;
    showPanel();
  }
  function toast(t) { const m = UI.panel.querySelector('.msg'); if (m) { m.textContent = t; m.style.color = '#ff9a8a'; } }
  async function layGroup() {
    const g = G.g;
    const a = R.analyze(G.sel);
    if (!a) { toast('Zaznaczone karty nie tworzą układu.'); Snd.play('fold', 0.4); return; }
    if (g.opened[0]) {
      const chk = g.canLay(0, [G.sel.slice()]);
      if (!chk.ok) { toast(chk.why); return; }
      G.busy = true;
      g.lay(0, [G.sel.slice()]);
      G.sel = [];
      await processEvents();
      G.busy = false;
    } else {
      G.pending.push(G.sel.slice());
      G.sel = [];
      Snd.play('chips', 0.4);
      await render(true);
    }
    showPanel();
  }
  async function commitPending() {
    const g = G.g;
    const chk = g.canLay(0, G.pending);
    if (!chk.ok) { toast(chk.why); return; }
    G.busy = true;
    const groups = G.pending; G.pending = [];
    g.lay(0, groups);
    await processEvents();
    G.busy = false;
    showPanel();
  }
  async function cancelPending() { G.pending = []; G.sel = []; await render(true); showPanel(); }
  async function doDiscard() {
    const g = G.g;
    if (G.sel.length !== 1) { toast('Zaznacz jedną kartę do odrzucenia.'); return; }
    const c = G.sel[0];
    if (!g.canDiscard(0, c)) { toast('Karty wziętej ze stosu nie możesz od razu odrzucić.'); return; }
    G.busy = true;
    G.pending = [];
    G.sel = [];
    g.discardCard(0, c);
    await processEvents();
    G.busy = false;
    endHuman();
  }
  function pendingValue() { return G.pending.reduce((a, gr) => a + ((R.analyze(gr) || {}).value || 0), 0); }
  function updatePanelInfo() {
    const inf = UI.panel.querySelector('.selinfo');
    if (!inf) return;
    const a = G.sel.length >= 3 ? R.analyze(G.sel) : null;
    inf.textContent = G.sel.length ? `Zaznaczone: ${G.sel.map(label).join(' ')}${a ? ` — układ ${a.value} pkt` : G.sel.length >= 3 ? ' — to nie jest układ' : ''}` : '';
  }
  function showPanel() {
    const g = G.g, P = UI.panel;
    if (!G.resolve) return;
    P.innerHTML = ''; P.className = 'myturn';
    if (g.phase === 'draw') {
      const top = g.discard[g.discard.length - 1];
      P.append(h('div', 'title', 'TWÓJ RUCH — DOBIERZ KARTĘ'), h('div', 'msg', 'Weź kartę z talii albo ze stosu odrzuconych.'));
      const row = h('div', 'row');
      const a = h('button', 'call', 'Z talii'); a.onclick = () => humanDraw('stock');
      const b = h('button', 'raise', top ? `Ze stosu: ${label(top)}` : 'Stos pusty'); b.disabled = !top; b.onclick = () => humanDraw('discard');
      row.append(a, b); P.append(row);
      return;
    }
    const opened = g.opened[0];
    let msg = opened ? 'Wyłóż układy, dołóż karty (zaznacz i kliknij układ na stole), potem odrzuć jedną kartę.'
      : `Zaznacz karty układu i kliknij „Wyłóż”. Na otwarcie potrzebujesz ${R.OPEN} pkt.`;
    P.append(h('div', 'title', 'TWÓJ RUCH'), h('div', 'msg', msg));
    if (G.pending.length) {
      const v = pendingValue();
      P.append(h('div', 'betline', `Do wyłożenia: ${v} / ${R.OPEN} pkt`));
    }
    const row = h('div', 'row');
    const lay = h('button', 'raise', opened ? 'Wyłóż układ' : 'Dodaj układ'); lay.disabled = G.sel.length < 3; lay.onclick = () => layGroup();
    const dis = h('button', 'fold', 'Odrzuć kartę'); dis.disabled = G.sel.length !== 1; dis.onclick = () => doDiscard();
    row.append(lay, dis);
    if (G.sel.length) { const cl = h('button', 'small', 'Odznacz'); cl.onclick = () => { G.sel = []; render(false); showPanel(); }; row.append(cl); }
    P.append(row);
    if (G.pending.length) {
      const row2 = h('div', 'row');
      const ok = h('button', 'gold', 'Wyłóż się!'); ok.disabled = pendingValue() < R.OPEN; ok.onclick = () => commitPending();
      const cancel = h('button', 'small', 'Cofnij'); cancel.onclick = () => cancelPending();
      row2.append(ok, cancel); P.append(row2);
    }
    P.append(h('div', 'rules selinfo', ''));
    updatePanelInfo();
  }

  // ------------------------------------------------------------ Koniec rundy
  function scoreTable(d, pen) {
    const g = G.g, names = [G.name + ' (Ty)', ...BOTS];
    const sc = h('div', 'score');
    const head = h('div'); head.append(h('b', '', 'Gracz'), h('b', '', pen ? 'Kara' : ''), h('b', '', 'Razem'));
    sc.append(head);
    names.forEach((n, p) => {
      const row = h('div');
      row.append(h('span', '', n), h('span', '', pen ? (pen[p] ? `+${pen[p]}` : 'wygrana') : ''), h('b', '', String(g.scores[p])));
      if (pen && !pen[p]) row.style.color = '#7dff7a';
      sc.append(row);
    });
    d.append(sc);
  }
  function showScores() {
    if (!G.g) return;
    UI.dialog({ title: 'WYNIKI', text: `Punkty karne (mniej = lepiej). Gra do ${G.limit}.`, body: d => scoreTable(d, null), buttons: [['Zamknij', 'gold', null]] });
  }
  async function roundEnd() {
    const g = G.g, r = g.result, names = [G.name, ...BOTS];
    // pokaż karty botów
    UI.panel.className = 'hidden';
    if (r.winner === 0) { Snd.play('win'); UI.confetti(); UI.flash('WYGRYWASZ RUNDĘ!', '#ffd24d', 'rgba(255,200,60,.95)', 1600); }
    else { Snd.play('chipsBig'); UI.flash(`${names[r.winner].toUpperCase()} KOŃCZY!`, '#ff7a8a', 'rgba(255,60,90,.9)', 1500); }
    await UI.sleep(1700);
    const over = g.winner >= 0;
    if (over) {
      const st = UI.store.get('remikStats', { win: 0, lose: 0 });
      if (g.winner === 0) st.win++; else st.lose++;
      UI.store.set('remikStats', st);
    }
    UI.dialog({
      title: over ? 'KONIEC GRY' : 'KONIEC RUNDY',
      big: over ? (g.winner === 0 ? 'Wygrywasz Remika!' : `Wygrywa ${names[g.winner]}`) : (r.winner === 0 ? 'Wygrałeś rundę!' : `Rundę wygrywa ${names[r.winner]}`),
      body(d) {
        scoreTable(d, r.pen);
        const left = [1, 2].filter(p => g.hands[p].length).map(p => `${names[p]}: ${g.hands[p].map(label).join(' ')}`);
        if (left.length) d.append(h('p', 'wait', 'Zostało w rękach:\n' + left.join('\n')));
      },
      buttons: [[over ? 'Nowa gra' : 'Następna runda', 'gold', over ? newGame : nextRound]],
    });
  }

  UI.init({ title: 'REMIK', sub: '', layout, onRelayout, logo: 'REMIK' });
  UI.menu({
    title: 'REMIK', subtitle: 'GRUPY · SEKWENSY · JOKERY', button: 'Zagraj z botami',
    extra(d) {
      d.append(h('label', '', 'Gra do (punkty karne)'));
      const row = h('div', 'btnrow'); row.style.justifyContent = 'center';
      const opts = [['300 pkt', 300], ['150 pkt (krócej)', 150], ['500 pkt', 500]];
      const btns = opts.map(([label2, v]) => {
        const b = h('button', 'small', label2);
        b.onclick = () => { G.limit = v; btns.forEach((x, i) => x.classList.toggle('gold', opts[i][1] === v)); };
        row.append(b); return b;
      });
      btns[0].classList.add('gold');
      d.append(row);
    },
    notes: ['Ty, Marek i Ania, po 13 kart z dwóch talii z jokerami. Układaj grupy i sekwensy, pierwsze wyłożenie min. 51 pkt. Kto pierwszy pozbędzie się kart, wygrywa rundę.'],
    onStart: start,
  });
})();
