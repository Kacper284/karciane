// wojna.js — interfejs gry w Wojnę.
(function () {
  'use strict';
  const UI = window.CardUI, W = window.WarCore, Snd = window.Snd;
  const { h } = UI;
  const G = { war: null, name: 'Gracz', mode: 100, auto: false, busy: false, pile: [], seed: undefined, rate: 1 };
  window.WojnaGame = G;
  window.CardUI.game = G;

  let seats = [], deckEls = [[], []], counters = [], autoBtn, panel;

  function layout(portrait, vw, vh) {
    if (!portrait) return { W: 1600, H: 900, cx: 800, cy: 420, rx: 560, ry: 300, cw: 104,
      seat: [[800, 815], [800, 70]], deck: [[520, 600], [520, 240]], battle: [[800, 560], [800, 280]], counter: [[520, 705], [520, 135]], logo: [1080, 420] };
    const W2 = 560, H = Math.round(Math.min(1300, Math.max(900, W2 * vh / vw)));
    return { W: W2, H, cx: 280, cy: Math.round(H * 0.44), rx: 262, ry: Math.round(H * 0.33), cw: 76,
      seat: [[280, H - 300], [280, Math.round(H * 0.08)]],
      deck: [[110, Math.round(H * 0.6)], [110, Math.round(H * 0.24)]],
      battle: [[310, Math.round(H * 0.56)], [310, Math.round(H * 0.3)]],
      counter: [[110, Math.round(H * 0.6) + 76], [110, Math.round(H * 0.24) - 76]], logo: [280, Math.round(H * 0.43)] };
  }
  function onRelayout(L) {
    seats.forEach((s, i) => UI.at(s, L.seat[i][0], L.seat[i][1]));
    counters.forEach((c, i) => UI.at(c, L.counter[i][0], L.counter[i][1]));
    if (G.war) { renderDecks(); placePile(); }
  }

  function renderDecks() {
    const L = UI.L;
    for (let p = 0; p < 2; p++) {
      deckEls[p].forEach(e => e.remove()); deckEls[p] = [];
      const n = G.shown ? G.shown[p] : G.war.count(p);
      const layers = Math.min(6, Math.ceil(n / 6));
      for (let i = 0; i < layers; i++) {
        const c = UI.makeCard(null, L.cw);
        c.style.transform = UI.tf(L.deck[p][0] - i * 1.3, L.deck[p][1] - i * 2, 0, 1, L.cw);
        if (p === 0) { c.style.cursor = 'pointer'; c.onclick = () => flip(); }
        UI.under.append(c); deckEls[p].push(c);
      }
      counters[p].textContent = `${n} ${UI.plural(n, 'karta', 'karty', 'kart')}`;
    }
    UI.hudSub.textContent = `Runda ${G.war.rounds}${G.mode ? ' z ' + G.mode : ''} · wojen: ${G.war.wars}`;
  }
  function pilePos(p, k) {
    const L = UI.L;
    const off = L.portrait ? 26 : 38;
    return { x: L.battle[p][0] + k * off, y: L.battle[p][1] + (p === 0 ? 1 : -1) * k * 3, rot: (k % 2 ? 4 : -3) * (p ? -1 : 1) };
  }
  function placePile() {
    G.pile.forEach(o => { const q = pilePos(o.p, o.k); o.el.style.transform = UI.tf(q.x, q.y, q.rot, 1, UI.L.cw); });
  }

  function start(name) {
    G.name = name;
    seats = [UI.seat(name + ' (Ty)', 0, true), UI.seat('Bartek', 1)];
    seats.forEach(s => UI.mid.append(s));
    counters = [h('div', 'counter'), h('div', 'counter')];
    counters.forEach(c => UI.mid.append(c));
    panel = UI.panel;
    UI.hudButton('Zasady', () => UI.rulesPanel('Zasady Wojny', [
      ['Cel', 'Zdobądź wszystkie karty przeciwnika (w szybkiej grze: miej więcej kart po limicie rund).'],
      ['Runda', 'Obaj odkrywacie wierzchnią kartę. Wyższa bierze obie (as najwyższy, potem K, Q, J, 10…2).'],
      ['Wojna', 'Gdy karty są równe — WOJNA! Każdy kładzie jedną kartę zakrytą i jedną odkrytą. Wyższa odkryta bierze cały stos.'],
      ['Koniec', 'Kto nie ma kart na wojnę albo straci wszystkie, przegrywa.'],
    ]));
    document.addEventListener('keydown', e => {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
      if (e.key.toLowerCase() === 'a') toggleAuto();
    });
    UI.relayout();
    newGame();
  }

  function showPanel() {
    panel.innerHTML = ''; panel.className = 'myturn';
    panel.append(h('div', 'title', 'TWOJA KOLEJ'), h('div', 'msg', 'Kliknij swoją talię albo przycisk (Spacja).'));
    const row = h('div', 'row');
    const b = h('button', 'raise', 'Odkryj kartę'); b.style.minWidth = '170px'; b.onclick = () => flip();
    autoBtn = h('button', 'call', ''); autoBtn.onclick = () => toggleAuto();
    const sp = h('button', 'small', ''); sp.onclick = () => { G.rate = G.rate === 1 ? 2 : G.rate === 2 ? 4 : 1; UI.speed = 1 / G.rate; sp.textContent = `Tempo ×${G.rate}`; };
    sp.textContent = `Tempo ×${G.rate}`;
    row.append(b, autoBtn); panel.append(row);
    const row2 = h('div', 'row'); row2.append(sp); panel.append(row2);
    updateAuto();
  }
  function updateAuto() { if (autoBtn) autoBtn.textContent = G.auto ? 'Auto: wł. (A)' : 'Auto: wył. (A)'; }
  function toggleAuto() { G.auto = !G.auto; updateAuto(); if (G.auto) flip(); }

  function newGame() {
    UI.overlay.innerHTML = '';
    G.pile.forEach(o => o.el.remove()); G.pile = [];
    G.war = new W.War(G.seed, G.mode);
    renderDecks(); showPanel();
    UI.setPill(seats[0], '', ''); UI.setPill(seats[1], '', '');
    UI.flash('WOJNA!', '#ffd24d', 'rgba(255,190,60,.9)', 1200);
    Snd.play('shuffle');
    if (G.auto || UI.auto) setTimeout(flip, UI.dur(900));
  }

  async function flip() {
    if (G.busy || !G.war || G.war.winner !== -1) return;
    G.busy = true;
    const L = UI.L, war = G.war;
    const before = [war.count(0), war.count(1)];
    const res = war.round();
    // talie na ekranie pokazują stan sprzed rundy, dopóki karty nie wrócą
    G.shown = before.slice();
    const used = [0, 0];
    let warCount = 0;
    for (let si = 0; si < res.steps.length; si++) {
      const step = res.steps[si];
      const flights = [];
      step.forEach((e, p) => {
        if (!e) return;
        const k = used[p]++;
        G.shown[p]--;
        const el = UI.makeCard(e.c, L.cw);
        el.style.transform = UI.tf(L.deck[p][0], L.deck[p][1], 0, 1, L.cw);
        el.style.zIndex = 10 + k;
        UI.cards.append(el);
        const q = pilePos(p, k);
        G.pile.push({ el, p, k, c: e.c });
        flights.push(UI.tween(el, UI.tf(q.x, q.y, q.rot, 1, L.cw), 340, 'cubic-bezier(.3,.7,.3,1.1)').then(() => {
          if (e.up) { el.classList.add('up'); }
        }));
      });
      showCounts();
      Snd.play('deal', 0.8);
      await Promise.all(flights);
      if (step[0] && step[0].up) { Snd.play('flip'); await UI.sleep(420); }
      // remis -> wojna
      if (step[0] && step[1] && step[0].up && step[1].up && step[0].c.r === step[1].c.r) {
        warCount++;
        Snd.play('allin');
        UI.flash(warCount > 1 ? `WOJNA ×${warCount}!` : 'WOJNA!', '#ff7a6a', 'rgba(255,60,40,.95)', 1200);
        UI.burst(L.battle[0][0], (L.battle[0][1] + L.battle[1][1]) / 2, 40, { speed: 7, colors: ['#ff7a6a', '#ffd24d', '#fff'] });
        await UI.sleep(800);
      }
    }
    // zwycięzca rundy
    const w = res.winner;
    const last = G.pile.filter(o => o.el.classList.contains('up'));
    const lastW = last.filter(o => o.p === w).pop();
    if (lastW) lastW.el.classList.add('glow');
    UI.setPill(seats[w], `Bierze ${res.pile.length}`, w === 0 ? '#24a046' : '#a32a24');
    UI.setPill(seats[1 - w], '', '');
    if (res.wars) { Snd.play(w === 0 ? 'win' : 'chipsBig'); if (w === 0) UI.burst(L.battle[0][0], L.battle[0][1], 30, { speed: 6 }); }
    await UI.sleep(res.wars ? 900 : 520);
    // karty lecą do talii zwycięzcy
    Snd.play('chips', 0.5);
    await Promise.all(G.pile.map((o, i) => new Promise(r => setTimeout(r, UI.dur(i * 25))).then(() => {
      o.el.classList.remove('up', 'glow');
      return UI.tween(o.el, UI.tf(L.deck[w][0], L.deck[w][1], 0, 1, L.cw), 360);
    })));
    G.pile.forEach(o => o.el.remove()); G.pile = [];
    G.shown = null;
    renderDecks();
    G.busy = false;
    if (war.winner !== -1) return finish();
    if (G.auto || UI.auto) setTimeout(flip, UI.dur(250));
  }
  function showCounts() {
    if (!G.shown) return;
    for (let p = 0; p < 2; p++) counters[p].textContent = `${G.shown[p]} ${UI.plural(G.shown[p], 'karta', 'karty', 'kart')}`;
  }

  function finish() {
    const war = G.war, w = war.winner;
    G.auto = false; updateAuto();
    UI.panel.className = 'hidden';
    const stats = UI.store.get('wojnaStats', { win: 0, lose: 0 });
    if (w === 0) { stats.win++; Snd.play('win'); UI.confetti(); UI.flash('WYGRAŁEŚ!', '#ffd24d', 'rgba(255,200,60,.95)', 1800); }
    else if (w === 1) { stats.lose++; Snd.play('chipsBig'); UI.flash('BARTEK WYGRYWA', '#ff7a8a', 'rgba(255,60,90,.9)', 1600); }
    else UI.flash('REMIS', '#c8d4e0', 'rgba(150,180,210,.8)', 1500);
    UI.store.set('wojnaStats', stats);
    setTimeout(() => {
      UI.dialog({
        title: 'KONIEC GRY',
        big: w === 0 ? 'Wygrywasz!' : w === 1 ? 'Wygrywa Bartek' : 'Remis!',
        text: `Rund: ${war.rounds} · wojen: ${war.wars}\nTy: ${war.count(0)} kart · Bartek: ${war.count(1)} kart\nTwój bilans: ${stats.win} wygranych, ${stats.lose} przegranych`,
        buttons: [['Graj dalej', 'gold', newGame]],
      });
    }, UI.dur(1600));
  }

  UI.init({ title: 'WOJNA', sub: '', layout, onRelayout, logo: 'WOJNA' });
  UI.menu({
    title: 'WOJNA', subtitle: 'NAJPROSTSZA GRA NA ŚWIECIE', button: 'Zagraj',
    extra(d) {
      d.append(h('label', '', 'Długość gry'));
      const row = h('div', 'btnrow'); row.style.justifyContent = 'center';
      const opts = [['Szybka (100 rund)', 100], ['Do końca', 0]];
      const btns = opts.map(([label, v]) => {
        const b = h('button', 'small', label);
        b.onclick = () => { G.mode = v; btns.forEach((x, i) => x.classList.toggle('gold', opts[i][1] === v)); };
        row.append(b); return b;
      });
      btns[0].classList.add('gold');
      d.append(row);
    },
    notes: ['Ty kontra Bartek, po 26 kart. Wyższa karta bierze obie, przy remisie — WOJNA!', 'Spacja – odkryj kartę · A – gra automatyczna'],
    onStart: start,
  });
})();
