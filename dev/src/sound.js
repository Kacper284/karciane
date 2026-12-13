// sound.js — efekty dźwiękowe generowane na żywo (Web Audio), bez plików.
(function (root) {
  'use strict';
  const Snd = {
    ctx: null, master: null, noise: null,
    on: true,
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 1.0;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      try { this.on = localStorage.getItem('pokerSound') !== 'off'; } catch (e) { /* brak pamięci przeglądarki */ }
    },
    toggle() {
      this.on = !this.on;
      try { localStorage.setItem('pokerSound', this.on ? 'on' : 'off'); } catch (e) { /* ignoruj */ }
      return this.on;
    },
    // ---- klocki
    _env(g, t, a, peak, decay) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + decay);
    },
    _noise(t, dur, type, freq, q, peak, decay, attack) {
      const c = this.ctx;
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.playbackRate.value = 0.8 + Math.random() * 0.4;
      const f = c.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain();
      this._env(g, t, attack || 0.004, peak, decay);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t, Math.random() * 0.5, dur);
      return f;
    },
    _tone(t, freq, peak, decay, type, attack) {
      const c = this.ctx;
      const o = c.createOscillator();
      o.type = type || 'sine';
      o.frequency.value = freq;
      const g = c.createGain();
      this._env(g, t, attack || 0.003, peak, decay);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + (attack || 0.003) + decay + 0.05);
      return o;
    },
    _clink(t, vol) {
      const f0 = 2400 + Math.random() * 1200;
      [1, 1.47, 2.09, 2.71].forEach((r, k) => this._tone(t, f0 * r, 0.18 * vol / (1 + k * 0.6), 0.03 / (1 + 0.5 * k)));
      this._noise(t, 0.02, 'highpass', 3000, 0.7, 0.25 * vol, 0.004);
    },
    // ---- efekty
    play(name, vol) {
      if (!this.on || !this.ctx) return;
      vol = vol === undefined ? 1 : vol;
      const t = this.ctx.currentTime + 0.005;
      switch (name) {
        case 'deal':
          this._noise(t, 0.16, 'bandpass', 3600, 0.8, 0.55 * vol, 0.09, 0.01);
          this._noise(t, 0.03, 'bandpass', 1200, 1.2, 0.3 * vol, 0.008);
          break;
        case 'flip':
          this._noise(t, 0.05, 'highpass', 2800, 0.7, 0.5 * vol, 0.012);
          this._noise(t + 0.02, 0.07, 'bandpass', 5000, 1, 0.25 * vol, 0.035);
          this._tone(t, 520, 0.12 * vol, 0.02);
          break;
        case 'chips': {
          const n = 4;
          for (let i = 0; i < n; i++) this._clink(t + i * 0.04 + Math.random() * 0.02, vol * (0.6 + Math.random() * 0.4));
          break;
        }
        case 'chipsBig': {
          for (let i = 0; i < 12; i++) this._clink(t + Math.random() * 0.45, vol * (0.5 + Math.random() * 0.5));
          break;
        }
        case 'check':
          [0, 0.13].forEach((d, k) => {
            this._tone(t + d, 165, 0.6 * vol * (k ? 0.8 : 1), 0.06);
            this._tone(t + d, 410, 0.25 * vol, 0.03);
            this._noise(t + d, 0.02, 'lowpass', 1800, 0.7, 0.4 * vol, 0.006);
          });
          break;
        case 'fold': {
          const f = this._noise(t, 0.34, 'bandpass', 700, 0.9, 0.35 * vol, 0.22, 0.09);
          f.frequency.setValueAtTime(700, t);
          f.frequency.exponentialRampToValueAtTime(3800, t + 0.3);
          break;
        }
        case 'turn':
          [[880, 0], [1318.5, 0.11]].forEach(([f, d]) => {
            this._tone(t + d, f, 0.22 * vol, 0.6);
            this._tone(t + d, f * 2, 0.06 * vol, 0.35);
          });
          break;
        case 'win':
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            this._tone(t + i * 0.1, f, 0.22 * vol, 0.9);
            this._tone(t + i * 0.1, f * 2, 0.05 * vol, 0.5);
          });
          this._tone(t + 0.4, 1567.98, 0.08 * vol, 0.9);
          break;
        case 'allin': {
          const o = this._tone(t, 110, 0.7 * vol, 0.45);
          o.frequency.setValueAtTime(110, t);
          o.frequency.exponentialRampToValueAtTime(45, t + 0.4);
          this._noise(t, 0.2, 'lowpass', 400, 0.7, 0.4 * vol, 0.08);
          for (let i = 0; i < 9; i++) this._clink(t + 0.05 + Math.random() * 0.35, vol * 0.5);
          break;
        }
        case 'shuffle': {
          let tc = 0;
          while (tc < 0.62) {
            this._noise(t + tc, 0.02, 'highpass', 2500, 0.7, (0.25 + Math.random() * 0.2) * vol, 0.006);
            tc += Math.max(0.009, (0.03 - 0.02 * tc / 0.62) * (0.7 + Math.random() * 0.6));
          }
          this._noise(t + 0.68, 0.2, 'bandpass', 1500, 0.8, 0.3 * vol, 0.12, 0.05);
          break;
        }
        case 'click':
          this._clink(t, 0.35 * vol);
          break;
      }
    }
  };
  // ---- muzyka w tle: spokojny jazz (plik muzyka/lounge_jazz.mp3), zapętlony, z płynnym wyciszaniem
  const Music = {
    el: null, on: true, vol: 0.28, started: false, timer: null,
    init() {
      if (this.el) return;
      try { this.on = localStorage.getItem('cardMusic') !== 'off'; } catch (e) { /* brak */ }
      this.el = new Audio(root.MUSIC_URL || 'muzyka/lounge_jazz.mp3');
      this.el.loop = true; this.el.preload = 'auto'; this.el.volume = 0;
    },
    start() {
      this.init();
      if (!this.on) return;
      this.started = true;
      const p = this.el.play(); if (p && p.catch) p.catch(() => {});
      this.fadeTo(this.vol, 1800);
    },
    fadeTo(v, ms, done) {
      clearInterval(this.timer);
      const el = this.el, from = el.volume, t0 = Date.now();
      this.timer = setInterval(() => {
        const k = Math.min(1, (Date.now() - t0) / ms);
        el.volume = Math.max(0, Math.min(1, from + (v - from) * k));
        if (k >= 1) { clearInterval(this.timer); if (done) done(); }
      }, 40);
    },
    toggle() {
      this.init();
      this.on = !this.on;
      try { localStorage.setItem('cardMusic', this.on ? 'on' : 'off'); } catch (e) { /* brak */ }
      if (this.on) this.start(); else this.fadeTo(0, 500, () => this.el.pause());
      return this.on;
    },
    // przycisk „Muzyka” obok przycisku dźwięków w każdej grze
    mountButton() {
      const tryMount = () => {
        const right = document.getElementById('hudRight'), snd = document.getElementById('soundBtn');
        if (!right || !snd) { requestAnimationFrame(tryMount); return; }
        if (document.getElementById('musicBtn')) return;
        this.init();
        const b = document.createElement('button');
        b.id = 'musicBtn'; b.className = 'small';
        const label = () => { b.textContent = 'Muzyka: ' + (this.on ? 'wł.' : 'wył.'); };
        label();
        b.onclick = (e) => { e.stopPropagation(); Snd.init(); this.toggle(); label(); };
        snd.insertAdjacentElement('afterend', b);
      };
      tryMount();
    },
  };
  Snd.music = Music;
  const baseInit = Snd.init;
  Snd.init = function () { baseInit.call(Snd); if (!Music.started) Music.start(); };
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => Music.mountButton());
    document.addEventListener('visibilitychange', () => {
      if (!Music.el || !Music.started || !Music.on) return;
      if (document.hidden) Music.el.pause(); else { const p = Music.el.play(); if (p && p.catch) p.catch(() => {}); }
    });
  }
  root.Snd = Snd;
})(typeof window !== 'undefined' ? window : globalThis);
