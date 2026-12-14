'use strict';
// ============================================================
// Arcade minigames (all fictional / abstract):
//  lock   - "Tumbler" timing dial for locked cars
//  rob    - "Intimidate" timing bar for store hold-ups
//  keypad - "Signal Match" memory sequence for warehouse doors
//  mash   - rapid E presses to pull a driver out
// ============================================================
G.Mini = (function () {
  const W = 320, H = 180;
  let canvas, ctx;
  const U = G.U;
  const txt = (s, x, y, col = '#fff', size = 8, align = 'center') => { ctx.fillStyle = col; ctx.font = size + 'px "Press Start 2P", monospace'; ctx.textAlign = align; ctx.fillText(s, x, y); };
  const box = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, w | 0, h | 0); };

  const GAMES = {
    lock: class {
      constructor(o) { this.diff = o.diff || 1; this.ang = 0; this.spd = 2.3 + this.diff * 0.5; this.need = 3; this.hits = 0; this.miss = 0; this.time = 12; this.newTarget(); this.flash = 0; }
      newTarget() { this.tc = Math.random() * Math.PI * 2; this.tw = Math.max(0.3, 0.62 - this.diff * 0.08 - this.hits * 0.04); }
      update(dt) {
        this.ang = (this.ang + this.spd * dt + Math.PI * 2) % (Math.PI * 2); this.time -= dt; this.flash -= dt;
        if (G.Input.hit('Space') || G.Input.hit('KeyE')) {
          const d = Math.abs(U.wrap(this.ang - this.tc));
          if (d < this.tw / 2) { this.hits++; G.Audio.play('unlock'); this.spd = -this.spd * 1.12; this.newTarget(); this.flash = 0.2; }
          else { this.miss++; G.Audio.play('bad'); }
        }
        if (this.hits >= this.need) this.result = { ok: true };
        else if (this.miss >= 3 || this.time <= 0) this.result = { ok: false };
      }
      draw() {
        txt('TUMBLER LOCK', W / 2, 18, '#ffe14a', 10);
        const cx = W / 2, cy = 98, R = 52;
        for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI * 2, inArc = Math.abs(U.wrap(t - this.tc)) < this.tw / 2; box(cx + Math.cos(t) * R - 2, cy + Math.sin(t) * R - 2, 4, 4, inArc ? '#3ad13a' : '#444a52'); }
        box(cx - 6, cy - 6, 12, 12, this.flash > 0 ? '#3ad13a' : '#8a8f96');
        for (let r = 0; r < R - 6; r += 3) box(cx + Math.cos(this.ang) * r - 1, cy + Math.sin(this.ang) * r - 1, 3, 3, '#ffe14a');
        for (let i = 0; i < this.need; i++) box(W / 2 - 30 + i * 22, 158, 14, 8, i < this.hits ? '#3ad13a' : '#2a2f36');
        for (let i = 0; i < 3; i++) box(W - 40 + i * 10, 158, 6, 8, i < this.miss ? '#e0312b' : '#2a2f36');
        txt('SPACE IN THE GREEN', W / 2, 176, '#cfd6d8', 7);
        txt(Math.ceil(this.time) + '', 24, 30, '#fff', 10, 'left');
      }
    },
    rob: class {
      constructor() { this.x = 0; this.v = 1.1; this.hits = 0; this.alarm = 0; this.need = 4; this.zone(); this.line = 'Pop the drawer before the clerk reaches the alarm.'; this.flash = 0; }
      zone() { this.zw = Math.max(0.1, 0.24 - this.hits * 0.035); this.zx = U.rand(0.05, 0.95 - this.zw); }
      update(dt) {
        this.x += this.v * dt * (1 + this.hits * 0.28); if (this.x > 1) { this.x = 1; this.v = -Math.abs(this.v); } if (this.x < 0) { this.x = 0; this.v = Math.abs(this.v); }
        this.flash -= dt;
        if (G.Input.hit('Space') || G.Input.hit('KeyE')) {
          if (this.x >= this.zx && this.x <= this.zx + this.zw) { this.hits++; G.Audio.play('cash'); this.flash = 0.25; this.line = U.pick(['Okay okay! Here!', 'Th-there\'s more!', 'Take it, take it!', 'That\'s all of it!']); this.zone(); }
          else { this.alarm += 0.34; G.Audio.play('bad'); this.line = U.pick(['*reaches for the alarm*', 'Security!', 'I\'m pressing the button!']); }
        }
        if (this.hits >= this.need) this.result = { ok: true, score: 1 };
        else if (this.alarm >= 1) this.result = { ok: this.hits > 0, score: this.hits / this.need };
      }
      draw() {
        txt('STORE HOLD-UP', W / 2, 18, '#ffe14a', 10);
        txt('"' + this.line + '"', W / 2, 44, '#cfd6d8', 7);
        const bx = 30, by = 80, bw = W - 60;
        box(bx - 2, by - 2, bw + 4, 24, '#111'); box(bx, by, bw, 20, '#2a2f36');
        box(bx + this.zx * bw, by, this.zw * bw, 20, this.flash > 0 ? '#9aff7a' : '#3ad13a');
        box(bx + this.x * bw - 2, by - 6, 4, 32, '#ffe14a');
        txt('CASH', 50, 130, '#3ad13a', 7, 'left'); for (let i = 0; i < this.need; i++) box(100 + i * 18, 122, 14, 10, i < this.hits ? '#3ad13a' : '#2a2f36');
        txt('ALARM', 50, 150, '#e0312b', 7, 'left'); box(100, 143, 70, 9, '#2a2f36'); box(100, 143, 70 * Math.min(1, this.alarm), 9, '#e0312b');
        txt('SPACE IN THE GREEN ZONE', W / 2, 174, '#cfd6d8', 7);
      }
    },
    keypad: class {
      constructor(o) { this.n = 4 + (o.diff || 1); this.seq = []; for (let i = 0; i < this.n; i++) this.seq.push(U.randi(0, 3)); this.phase = 'show'; this.t = 0; this.i = 0; this.mist = 0; this.input = 0; this.flash = -1; this.flashT = 0; }
      update(dt) {
        this.t += dt; this.flashT -= dt;
        if (this.phase === 'show') {
          const k = Math.floor(this.t / 0.6);
          if (k < this.n) { if (k !== this.shown) { this.shown = k; G.Audio.play('tick'); } this.flash = (this.t % 0.6) < 0.42 ? this.seq[k] : -1; }
          else { this.phase = 'input'; this.flash = -1; }
        } else {
          const keys = [['ArrowUp', 'KeyW'], ['ArrowRight', 'KeyD'], ['ArrowDown', 'KeyS'], ['ArrowLeft', 'KeyA']];
          keys.forEach((ks, d) => {
            if (!ks.some((k) => G.Input.hit(k))) return;
            this.flash = d; this.flashT = 0.15;
            if (d === this.seq[this.input]) { this.input++; G.Audio.play('tick'); if (this.input >= this.n) { this.result = { ok: true }; G.Audio.play('ok'); } }
            else { this.mist++; G.Audio.play('bad'); this.input = 0; if (this.mist >= 2) this.result = { ok: false }; else { this.phase = 'show'; this.t = -0.4; this.shown = -1; } }
          });
          if (this.flashT <= 0) this.flash = -1;
        }
      }
      draw() {
        txt('SIGNAL MATCH', W / 2, 18, '#ffe14a', 10);
        txt(this.phase === 'show' ? 'WATCH THE SIGNAL...' : 'REPEAT IT WITH THE ARROWS', W / 2, 36, '#cfd6d8', 7);
        const cx = W / 2, cy = 100, pos = [[0, -34], [34, 0], [0, 34], [-34, 0]], cols = ['#3ad13a', '#ffe14a', '#2a6aff', '#e0312b'];
        pos.forEach(([dx, dy], d) => { box(cx + dx - 14, cy + dy - 14, 28, 28, this.flash === d ? cols[d] : '#2a2f36'); box(cx + dx - 3, cy + dy - 3, 6, 6, cols[d]); });
        for (let i = 0; i < this.n; i++) box(W / 2 - this.n * 7 + i * 14, 150, 10, 6, i < this.input ? '#3ad13a' : '#2a2f36');
        txt('MISTAKES ' + this.mist + '/2', W / 2, 172, '#e0312b', 7);
      }
    },
    train: class {
      constructor(o) { this.p = 0; this.d = 1; this.hits = 0; this.tries = 0; this.need = o.need || 4; this.max = o.max || 6; this.spd = o.speed || 1.3; this.zone = [0.42, 0.58]; this.flash = 0; this.msg = ''; this.title = o.title || 'HEAVY BAG'; this.hint = o.hint || 'PRESS E / SPACE IN THE GREEN ZONE'; if (o.zone) this.zone = o.zone; }
      update(dt) {
        this.p += this.d * dt * this.spd; if (this.p > 1) { this.p = 1; this.d = -1; } if (this.p < 0) { this.p = 0; this.d = 1; }
        if (this.flash > 0) this.flash -= dt;
        if (G.Input.hit('KeyE') || G.Input.hit('Space')) {
          this.tries++;
          const ok = this.p >= this.zone[0] && this.p <= this.zone[1];
          if (ok) { this.hits++; G.Audio.play('punchHeavy'); this.msg = G.U.pick(['BOOM!', 'CLEAN!', 'NICE!']); this.spd *= 1.12; } else { G.Audio.play('whoosh'); this.msg = 'MISS'; }
          this.flash = 0.4;
          if (this.hits >= this.need) this.result = { ok: true, hits: this.hits };
          else if (this.tries >= this.max) this.result = { ok: false, hits: this.hits };
        }
      }
      draw() {
        txt(this.title, W / 2, 30, '#3fd16a', 12);
        txt(this.hint, W / 2, 56, '#cfd6d8', 7);
        box(30, 88, W - 60, 18, '#111'); box(30 + (W - 60) * this.zone[0], 88, (W - 60) * (this.zone[1] - this.zone[0]), 18, '#1f6a3a');
        box(30 + (W - 60) * this.p - 2, 84, 4, 26, '#ffe14a');
        txt('HITS ' + this.hits + '/' + this.need + '   TRIES ' + this.tries + '/' + this.max, W / 2, 130, '#fff', 8);
        if (this.flash > 0) txt(this.msg, W / 2, 158, this.msg === 'MISS' ? '#e0312b' : '#3fd16a', 12);
      }
    },
    mash: class {
      constructor(o) { this.f = 0.15; this.t = 2.6; this.title = o.title || 'CARJACK!'; this.hint = o.hint || 'MASH  E  TO PULL THE DRIVER OUT'; }
      update(dt) {
        this.t -= dt; this.f -= dt * 0.38;
        if (G.Input.hit('KeyE') || G.Input.hit('Space')) { this.f += 0.13; G.Audio.play('tick'); }
        this.f = Math.max(0, this.f);
        if (this.f >= 1) this.result = { ok: true }; else if (this.t <= 0) this.result = { ok: false };
      }
      draw() {
        txt(this.title, W / 2, 30, '#ffe14a', 12);
        txt(this.hint, W / 2, 60, '#cfd6d8', 7);
        box(40, 90, W - 80, 22, '#111'); box(42, 92, (W - 84) * Math.min(1, this.f), 18, '#ffe14a');
        txt(this.t.toFixed(1), W / 2, 140, '#fff', 10);
      }
    },
  };

  return {
    active: null,
    init() {
      canvas = document.getElementById('mini-canvas'); canvas.width = W; canvas.height = H; ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
    },
    start(kind, opts, cb) {
      this.active = new GAMES[kind](opts || {}); this.cb = cb; this.kind = kind;
      G.Input.clearHits();
      document.getElementById('minigame').hidden = false;
      G.Game.pushState('minigame');
    },
    update(dt) {
      const g = this.active; if (!g) return;
      if (G.Input.hit('Escape')) g.result = { ok: false, cancel: true };
      if (!g.result) g.update(dt);
      ctx.fillStyle = '#0d0f14'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#1a1e26'; for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
      g.draw();
      if (g.result) {
        const r = g.result; this.active = null;
        document.getElementById('minigame').hidden = true;
        G.Game.popState();
        G.Input.clearHits();
        if (this.cb) this.cb(r);
      }
    },
  };
})();
