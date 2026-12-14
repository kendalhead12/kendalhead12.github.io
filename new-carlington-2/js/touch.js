'use strict';
// ============================================================
// Touch controls: floating analog stick + context buttons.
// Everything feeds G.Input (virtual key codes), so the game logic
// is identical for keyboard and touch players.
// ============================================================
G.Touch = (function () {
  const In = G.Input, U = G.U;
  const $ = (id) => document.getElementById(id);
  const T = {
    seen: false, enabled: false, mode: '', held: {},
    stick: { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0, mag: 0 },
    R: 56, DEAD: 0.14,

    init() {
      const mq = (q) => window.matchMedia && window.matchMedia(q).matches;
      this.seen = mq('(hover: none) and (pointer: coarse)') || (navigator.maxTouchPoints > 0 && mq('(pointer: coarse)'));
      this.root = $('touch'); this.zone = $('t-zone'); this.base = $('t-base'); this.knob = $('t-knob');

      // analog stick feeds the movement axis on top of the keyboard
      const axis = In.axis.bind(In);
      In.axis = () => {
        const a = axis(), s = this.stick;
        if (s.active && s.mag > 0) {
          a.x = U.clamp(a.x + s.x, -1, 1);
          const pedal = this.mode === 'car' && (this.held.KeyW || this.held.KeyS);
          if (!pedal) a.y = U.clamp(a.y + s.y, -1, 1);
        }
        return a;
      };

      // on-screen prompt reads "ACT: ..." instead of "E: ..."
      const prompt = G.UI.prompt.bind(G.UI);
      G.UI.prompt = (t) => prompt(t && this.enabled ? t.replace(/^E:\s*/, 'ACT: ') : t);

      // buttons
      this.root.querySelectorAll('[data-key]').forEach((b) => {
        const code = b.dataset.key, hold = b.hasAttribute('data-hold');
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault(); e.stopPropagation();
          G.Audio.init();
          try { b.setPointerCapture(e.pointerId); } catch (err) { }
          b.classList.add('on');
          if (hold) this.press(code); else this.tap(code);
        });
        const up = (e) => { b.classList.remove('on'); if (hold) this.release(code); };
        b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
        b.addEventListener('contextmenu', (e) => e.preventDefault());
      });

      // stick
      this.zone.addEventListener('pointerdown', (e) => {
        const s = this.stick; if (s.active) return;
        e.preventDefault(); G.Audio.init();
        try { this.zone.setPointerCapture(e.pointerId); } catch (err) { }
        s.active = true; s.id = e.pointerId; s.ox = e.clientX; s.oy = e.clientY; s.x = s.y = s.mag = 0;
        this.root.classList.add('stick-on');
        this.place(s.ox, s.oy, 0, 0);
      });
      this.zone.addEventListener('pointermove', (e) => {
        const s = this.stick; if (!s.active || e.pointerId !== s.id) return;
        e.preventDefault();
        let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
        const d = Math.hypot(dx, dy);
        if (d > this.R) { dx *= this.R / d; dy *= this.R / d; }
        const m = Math.min(1, d / this.R);
        s.mag = m < this.DEAD ? 0 : (m - this.DEAD) / (1 - this.DEAD);
        s.x = d ? dx / this.R * (s.mag / m || 0) : 0; s.y = d ? dy / this.R * (s.mag / m || 0) : 0;
        if (Math.abs(s.x) < 0.04) s.x = 0; if (Math.abs(s.y) < 0.04) s.y = 0;
        this.place(s.ox, s.oy, dx, dy);
        // push the stick all the way to run on foot
        if (this.mode === 'foot' && s.mag > 0.9) this.press('ShiftRight'); else this.release('ShiftRight');
      });
      const end = (e) => { if (e.pointerId === this.stick.id) this.endStick(); };
      this.zone.addEventListener('pointerup', end); this.zone.addEventListener('pointercancel', end); this.zone.addEventListener('lostpointercapture', end);

      // taps anywhere: advance dialogue, close the map, play minigames
      window.addEventListener('pointerdown', (e) => this.screenTap(e));
      $('mini-x').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.tap('Escape'); });

      // no pinch-zoom / double-tap zoom / long-press menus during play
      ['gesturestart', 'gesturechange'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault()));
      document.addEventListener('contextmenu', (e) => { if (this.enabled && !e.target.closest('input')) e.preventDefault(); });
      window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !this.seen) { this.seen = true; this.refresh(true); } }, true);
      window.addEventListener('blur', () => this.releaseAll());

      const tick = () => { this.refresh(); requestAnimationFrame(tick); };
      this.refresh(true); requestAnimationFrame(tick);
    },

    press(code) { if (!In.keys[code]) In.hits[code] = true; In.keys[code] = true; this.held[code] = true; },
    release(code) { if (this.held[code]) { In.keys[code] = false; delete this.held[code]; } },
    tap(code) { In.hits[code] = true; },
    releaseAll() {
      Object.keys(this.held).forEach((c) => this.release(c));
      this.root.querySelectorAll('.on').forEach((b) => b.classList.remove('on'));
      this.endStick();
    },
    endStick() {
      const s = this.stick; s.active = false; s.id = null; s.x = s.y = s.mag = 0;
      this.release('ShiftRight');
      this.root.classList.remove('stick-on');
      this.base.style.transform = ''; this.knob.style.transform = '';
    },
    place(x, y, dx, dy) {
      const r = this.base.offsetWidth / 2;
      this.base.style.transform = 'translate(' + (x - r) + 'px,' + (y - r) + 'px)';
      this.knob.style.transform = 'translate(' + (x - r + dx) + 'px,' + (y - r + dy) + 'px)';
    },

    screenTap(e) {
      if (!this.enabled && e.pointerType !== 'touch') return;
      const st = G.Game && G.Game.state;
      if (e.target.closest('button, input, #touch')) return;
      if (st === 'dialogue') {
        // skip typing / next line; when choices are showing, tap the choice itself
        if (G.UI.typing || !$('d-choices').children.length) this.tap('Enter');
      } else if (st === 'map') {
        this.tap('Escape');
      } else if (st === 'minigame' && G.Mini.active) {
        if (G.Mini.kind === 'keypad') {
          const cv = $('mini-canvas'); if (e.target !== cv) return;
          const r = cv.getBoundingClientRect();
          const x = (e.clientX - r.left) / r.width * 320 - 160, y = (e.clientY - r.top) / r.height * 180 - 100;
          if (Math.hypot(x, y) < 8) return;
          const d = Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : (y > 0 ? 2 : 0);
          this.tap(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'][d]);
        } else this.tap('Space');
      }
    },

    refresh(force) {
      const pref = G.settings.touch || 'auto';
      const en = pref === 'on' || (pref === 'auto' && this.seen);
      if (en !== this.enabled || force) {
        this.enabled = en;
        document.body.classList.toggle('touch', en);
        if (!en) this.releaseAll();
        G.UI._prompt = undefined; // re-render prompt with the right wording
      }
      const g = G.Game, st = g && g.state;
      let mode = 'none';
      if (en && g && g.started && st === 'play') mode = G.player && G.player.vehicle ? 'car' : 'foot';
      if (mode !== this.mode) {
        this.releaseAll();
        this.mode = mode;
        this.root.className = 'mode-' + mode;
        this.root.hidden = mode === 'none';
      }
      if (mode === 'foot') $('t-act').classList.toggle('ready', !!G.UI._prompt);
      if (en && st === 'minigame') $('mini-hint').textContent = { keypad: 'TAP THE SQUARES IN ORDER', mash: 'TAP AS FAST AS YOU CAN!', train: 'TAP WHEN THE MARKER IS IN THE GREEN', lock: 'TAP WHEN THE PIN LINES UP' }[G.Mini.kind] || 'TAP THE SCREEN';
    },
  };
  return T;
})();
window.addEventListener('load', () => { try { G.Touch.init(); } catch (e) { console.error(e); } });
