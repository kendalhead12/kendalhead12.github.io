'use strict';
// ============================================================
// UI: HUD, minimap, city map, dialogue, subtitles, phone,
// menus, character creator, shops, credits
// ============================================================
G.UI = (function () {
  const $ = (id) => document.getElementById(id);
  const U = G.U;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const UI = {
    feed: [], bubbles: [], fading: false, bigT: 0, distT: 0, radioT: 0, subT: 0,
    init() {
      this.mm = $('minimap'); this.mmx = this.mm.getContext('2d');
      document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => { if (performance.now() < (this.clickGuard || 0)) return; G.Audio.init(); G.Audio.play('menu'); this.action(b.dataset.act, b); }));
      document.querySelectorAll('button').forEach((b) => b.addEventListener('mouseenter', () => G.Audio.play('menu', 0.4)));
      $('d-choices').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) this.choose(+b.dataset.i); });
      $('splash').addEventListener('pointerdown', (e) => { e.preventDefault(); if (G.Game.state === 'splash') { this.clickGuard = performance.now() + 500; G.Game.startFromSplash(); } });
      $('cine').addEventListener('pointerdown', () => { if (G.Cine) G.Cine.tapped = true; });
      $('credits').addEventListener('pointerdown', () => { this.credT = Math.max(this.credT || 0, 0); if ((this.credAge || 0) > 1.5) this.endCredits(); });
      this.buildSettings();
    },
    splash(on) { $('splash').hidden = !on; },
    // ---------- map prerender ----------
    buildMapCanvas() {
      const w = G.world, N = w.N, S = 4, TT = G.TT;
      const c = G.Tex.canvas(N * S, N * S), x = c.getContext('2d');
      const col = { 1: '#34343c', 2: '#8d8b84', 3: '#3f6d2c', 4: '#6d6a62', 5: '#55606e', 6: '#1f4f6e', 7: '#4e4a44', 8: '#3f7a35', 9: '#64625c', 10: '#6e5d42', 11: '#a8572e', 12: '#b8a888', 13: '#9a968c' };
      for (let ty = 0; ty < N; ty++) for (let tx = 0; tx < N; tx++) {
        const t = w.type[ty * N + tx];
        x.fillStyle = col[t] || '#222';
        if (t === TT.BFLOOR) { const d = w.dist[ty * N + tx]; x.fillStyle = G.Tex.mix('#55606e', G.DISTRICTS[d].color, 0.3); }
        x.fillRect(tx * S, ty * S, S, S);
      }
      x.fillStyle = '#4a4a52';
      for (let i = 0; i <= G.NB; i++) { const p = (i * G.P + G.R / 2) * S; x.fillRect(0, p, N * S, 1); x.fillRect(p, 0, 1, N * S); }
      this.mapCanvas = c; this.mapScale = S;
    },
    // ---------- HUD ----------
    update(dt) {
      const g = G.Game, p = G.player;
      $('cash').textContent = U.money(g.money);
      $('hp-fill').style.width = Math.max(0, p.health / p.maxHealth * 100) + '%';
      const sf = p.stamina / p.maxStamina; $('st-fill').style.width = (sf * 100) + '%'; $('st-fill').classList.toggle('low', sf < 0.25);
      const lvl = G.Police.level; let wh = '';
      for (let i = 0; i < 6; i++) wh += '<i class="' + (i < lvl ? 'on' : '') + (G.Police.flash > 0 && i < lvl && Math.floor(G.simTime * 8) % 2 ? ' fl' : '') + '"></i>';
      if (wh !== this._wh) { $('wanted').innerHTML = wh; this._wh = wh; }
      $('clock').textContent = U.clock(g.clock) + '  ' + (g.weather === 'clear' && g.night > 0.6 ? 'NIGHT' : g.weather.toUpperCase());
      // reputation & friendship
      ['brass', 'leon'].forEach((f) => { const r = g.rep[f] || 0, el = $('rep-' + f); el.style.width = Math.abs(r) / 2 + '%'; el.style.left = r >= 0 ? '50%' : (50 - Math.abs(r) / 2) + '%'; el.classList.toggle('neg', r < 0); });
      const tier = G.Dre.tier();
      const dk = tier.name + ' ' + Math.round(g.dre); if (dk !== this._dk) { $('dre-tier').textContent = tier.name.toUpperCase(); $('dre-fill').style.width = U.clamp(g.dre, 0, 100) + '%'; this._dk = dk; }
      const v = p.vehicle;
      $('veh').hidden = !v;
      if (v) {
        $('veh-name').textContent = v.type.name + '  ' + Math.round(v.speed * 2.6) + ' KM/H';
        const f = v.health / v.type.hp; const e = $('veh-fill'); e.style.width = (f * 100) + '%'; e.style.background = f > 0.5 ? '#3ad13a' : f > 0.2 ? '#f2c12b' : '#e0312b';
        $('veh-cond').textContent = f > 0.75 ? 'MINT' : f > 0.5 ? 'SCRATCHED' : f > 0.25 ? 'BEAT UP' : f > 0 ? 'SMOKING' : 'WRECKED';
      }
      const ctx = G.Missions.active;
      $('timer').textContent = ctx && ctx.timer !== null ? U.fmtTime(ctx.timer) : '';
      $('timer').classList.toggle('warn', !!(ctx && ctx.timer !== null && ctx.timer < 15));
      this.feed = this.feed.filter((f) => { f.t -= dt; if (f.t <= 0) { f.el.remove(); return false; } f.el.style.opacity = Math.min(1, f.t * 2); return true; });
      if (this.bigT > 0) { this.bigT -= dt; if (this.bigT <= 0) $('big').classList.remove('show'); }
      if (this.distT > 0) { this.distT -= dt; if (this.distT <= 0) $('dpopup').classList.remove('show'); }
      if (this.radioT > 0) { this.radioT -= dt; if (this.radioT <= 0) $('radio').classList.remove('show'); }
      if (this.mtT > 0) { this.mtT -= dt; if (this.mtT <= 0) $('mtitle').classList.remove('show'); }
      if (this.subT > 0) { this.subT -= dt; if (this.subT <= 0) $('subtitle').classList.remove('on'); }
      this.updateBubbles(dt);
      this.mmT = (this.mmT || 0) - dt;
      if (this.mmT <= 0) { this.mmT = 1 / 30; this.drawMinimap(); }
    },
    msg(text, color = '#fff', t = 2.5) {
      const el = document.createElement('div'); el.textContent = text; el.style.color = color; $('feed').appendChild(el);
      this.feed.push({ el, t }); if (this.feed.length > 5) { const f = this.feed.shift(); f.el.remove(); }
    },
    big(t, s = '', color = '#ffe14a', time = 3.5) { $('big-t').textContent = t; $('big-t').style.color = color; $('big-s').textContent = s; $('big').classList.add('show'); this.bigT = time; },
    objective(t) { $('objective').textContent = t || ''; $('objective').hidden = !t; },
    prompt(t) { if (t !== this._prompt) { $('prompt').textContent = t || ''; $('prompt').hidden = !t; this._prompt = t; } },
    missionTitle(t) { $('mtitle').textContent = t; $('mtitle').classList.add('show'); this.mtT = 3.5; },
    raceInfo(t) { $('raceinfo').textContent = t; },
    district(name, turf) { $('dpopup').innerHTML = esc(name) + (turf ? '<small>' + esc(turf) + '</small>' : ''); $('dpopup').classList.add('show'); this.distT = 2.8; },
    radio(name) { $('radio').textContent = '♪ ' + name; $('radio').classList.add('show'); this.radioT = 2.5; },
    subtitle(name, text, t) {
      const el = $('subtitle');
      if (!text && !name) { el.classList.remove('on'); this.subT = 0; return; }
      el.innerHTML = (name ? '<b>' + esc(name) + '</b>' : '') + esc(text || '');
      el.classList.add('on'); this.subT = t || Math.max(2.4, (text || '').length * 0.065);
    },
    phone(name) {
      const el = $('phone');
      if (!name) { el.hidden = true; return; }
      $('phone-who').textContent = name; el.hidden = false;
    },
    fade(cb) {
      if (this.fading) return; this.fading = true;
      const f = $('fade'); f.classList.add('on');
      setTimeout(() => { try { cb(); } catch (e) { console.error(e); } finally { setTimeout(() => { f.classList.remove('on'); this.fading = false; }, 120); } }, 300);
    },
    // ---------- speech bubbles ----------
    bubble(c, text, t = 2) { this.bubbles = this.bubbles.filter((b) => { if (b.c === c) { b.el.remove(); return false; } return true; }); this.addBubble({ c, text, t }); },
    bubbleAt(x, z, text, t = 1.5) { this.addBubble({ x, z, text, t }); },
    addBubble(b) {
      if (this.bubbles.length > 10) { const o = this.bubbles.shift(); o.el.remove(); }
      b.el = document.createElement('div'); b.el.className = 'bubble'; b.el.textContent = b.text; $('bubbles').appendChild(b.el); this.bubbles.push(b);
      if (b.c && (b.c.cast || b.c.faction)) b.el.classList.add(b.c.cast ? 'cast' : b.c.faction);
    },
    updateBubbles(dt) {
      const cam = G.camera, v = this._v || (this._v = new THREE.Vector3());
      const W = window.innerWidth, H = window.innerHeight;
      this.bubbles = this.bubbles.filter((b) => {
        b.t -= dt;
        if (b.t <= 0 || (b.c && b.c.removed)) { b.el.remove(); return false; }
        const x = b.c ? b.c.x : b.x, z = b.c ? b.c.z : b.z;
        v.set(x, (b.c ? 2.9 : 2.5) + G.hAt(x, z), z).project(cam);
        b.el.style.transform = 'translate(' + ((v.x + 1) / 2 * W) + 'px,' + ((1 - v.y) / 2 * H) + 'px) translate(-50%,-100%)';
        b.el.style.display = Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1 || (b.c && (b.c.vehicle || b.c.ride)) ? 'none' : '';
        return true;
      });
    },
    clearBubbles() { this.bubbles.forEach((b) => b.el.remove()); this.bubbles = []; },
    // ---------- minimap ----------
    blips() {
      const out = [], w = G.world, g = G.Game;
      [['brassHQ', 'B', 'brass'], ['leonHQ', 'L', 'leon']].forEach(([k, ch, f]) => { const l = w.locs[k]; if (l) out.push({ x: l.x, z: l.z, ch, c: G.FACTIONS[f].color, big: true, name: G.FACTIONS[f].name + ' HQ' }); });
      w.garages.forEach((gr) => {
        if (gr.kind === 'spray') out.push({ x: gr.x, z: gr.z, ch: 'S', c: gr.id === 'leonCustoms' ? '#e0a83a' : '#ff8a3a', name: gr.label + ' (repair, tune, lose cops)' });
        if (gr.kind === 'export') out.push({ x: gr.x, z: gr.z, ch: '$', c: '#3ad13a', name: 'Scrap & Export (sell cars)' });
        if (gr.kind === 'home' && g.owned[gr.id]) out.push({ x: gr.x, z: gr.z, ch: 'G', c: '#9fd8ff', name: 'Your garage' });
      });
      w.doors.forEach((d) => {
        if (d.kind === 'safehouse') out.push({ x: d.x, z: d.z, ch: 'H', c: g.owned[d.data.id] ? '#7aff7a' : '#6a8a6a', name: d.label + (g.owned[d.data.id] ? '' : ' (for sale)') });
        if (d.kind === 'store') out.push({ x: d.x, z: d.z, ch: d.data.store === 0 ? 'K' : '7', c: '#ffd23f', name: d.label });
        if (d.kind === 'clothes') out.push({ x: d.x, z: d.z, ch: 'C', c: '#ff70a6', name: d.label });
        if (d.kind === 'restaurant') out.push({ x: d.x, z: d.z, ch: 'F', c: '#ffffff', name: d.label + ' (food heals)' });
        if (d.kind === 'fightclub' && g.flags.cellarFound) out.push({ x: d.x, z: d.z, ch: 'X', c: '#ff2a2a', name: 'The Cellar (fight club)' });
        if (d.kind === 'church') out.push({ x: d.x, z: d.z, ch: '†', c: '#e8e0c8', name: d.label });
      });
      ['police1', 'police2'].forEach((k) => { const l = w.locs[k]; if (l) out.push({ x: l.x, z: l.z, ch: '*', c: '#5a8aff', name: 'Police station' }); });
      if (w.locs.hospital) out.push({ x: w.locs.hospital.x, z: w.locs.hospital.z, ch: '+', c: '#ff5a5a', name: 'Hospital' });
      const dre = G.Cast && G.Cast.live && G.Cast.live.dre;
      if (dre && !dre.removed) out.push({ x: dre.x, z: dre.z, ch: 'D', c: '#3fd16a', name: 'Dre\'Shawn (hang out)' });
      if (G.Missions.startBlips) out.push(...G.Missions.startBlips());
      return out;
    },
    drawMinimap() {
      const c = this.mmx, S = this.mapScale, W = this.mm.width, R = W / 2;
      if (!this.mapCanvas) return;
      const p = G.player, t = p.vehicle || p;
      const inWorld = G.space === 'world';
      c.save(); c.fillStyle = '#0d1a22'; c.fillRect(0, 0, W, W);
      c.beginPath(); c.arc(R, R, R - 2, 0, Math.PI * 2); c.clip();
      if (inWorld) {
        const zoom = 1.45 + (p.vehicle ? -Math.min(0.5, p.vehicle.speed / 80) : 0);
        c.translate(R, R); c.rotate(G.camYaw); c.scale(zoom, zoom);
        c.imageSmoothingEnabled = false;
        c.drawImage(this.mapCanvas, -t.x / G.T * S, -t.z / G.T * S);
        // night darkens the map a little
        if ((G.Game.night || 0) > 0.3) { c.fillStyle = 'rgba(8,12,30,' + (G.Game.night * 0.3) + ')'; c.fillRect(-W, -W, W * 2, W * 2); }
        const toM = (x, z) => [(x - t.x) / G.T * S, (z - t.z) / G.T * S];
        G.Police.units.forEach((v) => { const [x, y] = toM(v.x, v.z); c.fillStyle = Math.floor(G.simTime * 6) % 2 ? '#ff3a3a' : '#3a6aff'; c.fillRect(x - 3, y - 3, 6, 6); });
        c.restore(); c.save(); c.translate(R, R); c.rotate(G.camYaw);
        const lim = R - 10;
        const drawBlip = (x0, z0, ch, col, clamp) => {
          let [x, y] = toM(x0, z0); x *= zoom; y *= zoom;
          const d = Math.hypot(x, y);
          if (d > lim) { if (!clamp) return; x = x / d * lim; y = y / d * lim; }
          c.save(); c.translate(x, y); c.rotate(-G.camYaw);
          c.fillStyle = '#000'; c.fillRect(-6, -6, 12, 12); c.fillStyle = col; c.fillRect(-5, -5, 10, 10);
          c.fillStyle = '#000'; c.font = '8px "Press Start 2P", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 0, 1);
          c.restore();
        };
        this.blips().forEach((b) => drawBlip(b.x, b.z, b.ch, b.c, b.big));
        // gang members and allies as dots
        for (const o of G.Peds.list) {
          if (o.removed || o.ride) continue;
          let col = null;
          if (o.team === 'player') col = '#3fd16a';
          else if (o.team === 'enemy' || (o.ai && o.ai.hostile && o.ai.hostile())) col = '#ff3a3a';
          else if (o.kind === 'gang') col = G.FACTIONS[o.faction] ? G.FACTIONS[o.faction].color : null;
          if (!col) continue;
          const [x, y] = toM(o.x, o.z); if (Math.hypot(x * zoom, y * zoom) > lim) continue;
          c.fillStyle = '#000'; c.fillRect(x * zoom - 2.5, y * zoom - 2.5, 5, 5); c.fillStyle = col; c.fillRect(x * zoom - 1.5, y * zoom - 1.5, 3, 3);
        }
        const f = G.Missions.focus(); if (f) drawBlip(f.x, f.z, '!', f.color || '#ffe14a', true);
        G.Missions.markers.forEach((m) => { if (!m.blip && !m.removed && m.visible !== false) { const [x, y] = toM(m.x, m.z); c.fillStyle = m.color; c.fillRect(x * zoom - 3, y * zoom - 3, 6, 6); } });
        c.restore();
        const ha = (p.vehicle ? p.vehicle.a : p.face) + G.camYaw;
        c.save(); c.translate(R, R); c.rotate(ha + Math.PI / 2);
        c.fillStyle = '#000'; c.beginPath(); c.moveTo(0, -9); c.lineTo(7, 7); c.lineTo(-7, 7); c.closePath(); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(-5, 5); c.closePath(); c.fill();
        c.restore();
      } else {
        c.fillStyle = '#9fd8ff'; c.font = '8px "Press Start 2P", monospace'; c.textAlign = 'center'; c.fillText('INDOORS', R, R);
        c.restore();
      }
      c.strokeStyle = '#000'; c.lineWidth = 4; c.beginPath(); c.arc(R, R, R - 2, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#e8e2c8'; c.lineWidth = 2; c.beginPath(); c.arc(R, R, R - 2, 0, Math.PI * 2); c.stroke();
      const na = G.camYaw - Math.PI / 2;
      c.fillStyle = '#ff5a3a'; c.font = '8px "Press Start 2P", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('N', R + Math.cos(na) * (R - 9), R + Math.sin(na) * (R - 9));
    },
    // ---------- big map ----------
    openMap() {
      G.Game.pushState('map'); $('bigmap').hidden = false;
      const cv = $('map-canvas'), size = Math.max(240, Math.min(window.innerWidth - 32, window.innerHeight - 170, 900));
      cv.width = cv.height = 640; cv.style.width = cv.style.height = size + 'px';
      const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
      const N = G.N, k = 640 / (N * this.mapScale), MS = this.mapScale;
      c.drawImage(this.mapCanvas, 0, 0, 640, 640);
      const turf = G.Game.turf;
      G.world.blocks.forEach((b) => {
        const own = turf[b.d];
        const x = b.ox * MS * k, y = b.oy * MS * k, s = 10 * MS * k;
        if (own === 'brass' || own === 'leon') { c.fillStyle = G.FACTIONS[own].color; c.globalAlpha = 0.3; c.fillRect(x, y, s, s); }
        else if (own === 'both' || own === 'contested') {
          c.save(); c.beginPath(); c.rect(x, y, s, s); c.clip(); c.globalAlpha = own === 'both' ? 0.3 : 0.22;
          for (let i = -s; i < s * 2; i += 10) { c.fillStyle = (i / 10) % 2 ? G.FACTIONS.brass.color : (own === 'both' ? G.FACTIONS.leon.color : '#e0312b'); c.beginPath(); c.moveTo(x + i, y); c.lineTo(x + i + 5, y); c.lineTo(x + i + 5 - s, y + s); c.lineTo(x + i - s, y + s); c.fill(); }
          c.restore();
        } else { c.fillStyle = G.DISTRICTS[b.d].color; c.globalAlpha = 0.1; c.fillRect(x, y, s, s); }
        c.globalAlpha = 1;
      });
      const lab = {}; G.world.blocks.forEach((b) => { (lab[b.d] = lab[b.d] || []).push(b); });
      c.font = '9px "Press Start 2P", monospace'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      for (const d in lab) {
        const L = lab[d]; let sx = 0, sy = 0; L.forEach((b) => { sx += b.ox + 5; sy += b.oy + 5; });
        const x = sx / L.length * MS * k, y = sy / L.length * MS * k;
        c.fillStyle = '#000'; c.fillText(G.DISTRICTS[d].name.toUpperCase(), x + 1, y + 1); c.fillStyle = '#fff'; c.fillText(G.DISTRICTS[d].name.toUpperCase(), x, y);
      }
      const pt = (x, z) => [x / G.T * MS * k, z / G.T * MS * k];
      const legend = {};
      this.blips().forEach((b) => { const [x, y] = pt(b.x, b.z); c.fillStyle = '#000'; c.fillRect(x - 7, y - 7, 14, 14); c.fillStyle = b.c; c.fillRect(x - 6, y - 6, 12, 12); c.fillStyle = '#000'; c.font = '8px "Press Start 2P", monospace'; c.textBaseline = 'middle'; c.fillText(b.ch, x, y + 1); legend[b.ch + b.name] = [b.ch, b.c, b.name]; });
      const f = G.Missions.focus(); if (f) { const [x, y] = pt(f.x, f.z); c.fillStyle = f.color || '#ffe14a'; c.beginPath(); c.arc(x, y, 8, 0, Math.PI * 2); c.fill(); c.fillStyle = '#000'; c.fillText('!', x, y + 1); legend['!'] = ['!', '#ffe14a', 'Objective']; }
      const t = G.space === 'world' ? (G.player.vehicle || G.player) : (G.Interiors.door || G.player);
      const [px, py] = pt(t.x, t.z); c.fillStyle = '#fff'; c.beginPath(); c.arc(px, py, 6, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#000'; c.lineWidth = 2; c.stroke();
      legend.you = ['●', '#ffffff', 'You'];
      $('map-legend').innerHTML = Object.values(legend).map(([ch, col, n]) => '<span><b style="background:' + col + '">' + esc(ch) + '</b>' + esc(n) + '</span>').join('') +
        '<span class="terr">Turf: <b style="background:' + G.FACTIONS.brass.color + '"></b>Brass <b style="background:' + G.FACTIONS.leon.color + '"></b>Leones <b class="stripe"></b>' + (G.Game.flags.truce ? 'Shared / contested' : 'Contested') + '</span>';
    },
    closeMap() { $('bigmap').hidden = true; G.Game.popState(); },
    // ---------- dialogue ----------
    dialogue(lines, cb) {
      this.dq = lines.slice(); this.dcb = cb; this.di = -1; G.Game.pushState('dialogue'); $('dialogue').hidden = false; this.nextLine();
    },
    nextLine() {
      this.di++;
      const l = this.dq[this.di];
      if (!l) { $('dialogue').hidden = true; G.Voice.stop(); G.Game.popState(); const cb = this.dcb; this.dcb = null; if (cb) cb(); return; }
      $('d-who').textContent = l.who || '';
      const cd = l.cast && G.Sprites.CAST[l.cast];
      $('dialogue').style.setProperty('--who', l.cast === 'player' ? '#9fd8ff' : cd && cd.color ? cd.color : l.cast === 'dre' ? '#3fd16a' : '#ffd23f');
      const app = l.app || (cd && cd.app) || (l.cast === 'player' ? G.Game.app : null);
      const pc = $('portrait');
      if (app) { const p = G.Sprites.portrait(app, 3); pc.width = p.width; pc.height = p.height; pc.getContext('2d').drawImage(p, 0, 0); pc.hidden = false; } else pc.hidden = true;
      this.full = (l.text || '').replace(/\{name\}/g, G.Game.name); this.shown = 0; this.typing = true;
      $('d-text').textContent = ''; $('d-choices').innerHTML = ''; this.sel = 0;
      $('d-hint').hidden = !!l.choices;
      if (l.cast && G.settings.voices && this.full) G.Voice.say(l.cast, this.full); else G.Voice.stop();
    },
    showChoices() {
      const l = this.dq[this.di]; if (!l.choices) return;
      $('d-choices').innerHTML = l.choices.map((ch, i) => '<button data-i="' + i + '"' + (ch.disabled ? ' disabled' : '') + '>' + (i + 1) + '. ' + esc(ch.text) + '</button>').join('');
      this.sel = l.choices.findIndex((c) => !c.disabled); this.hiChoice();
    },
    hiChoice() { [...$('d-choices').children].forEach((b, i) => b.classList.toggle('sel', i === this.sel)); },
    choose(i) {
      const l = this.dq[this.di]; const ch = l.choices[i]; if (!ch || ch.disabled) return;
      G.Audio.play('select');
      this.dq = this.dq.slice(0, this.di + 1);
      $('dialogue').hidden = true; G.Voice.stop(); G.Game.popState(); this.dcb = null;
      ch.fn && ch.fn();
    },
    updateDialogue(dt) {
      const l = this.dq[this.di]; if (!l) return;
      const In = G.Input;
      if (this.typing) {
        const before = Math.floor(this.shown); this.shown += dt * 62;
        if (Math.floor(this.shown) !== before && Math.floor(this.shown) % 3 === 0 && !(G.settings.voices && G.Voice.ok)) G.Audio.play('talk');
        if (this.shown >= this.full.length) { this.shown = this.full.length; this.typing = false; this.showChoices(); }
        $('d-text').textContent = this.full.slice(0, Math.floor(this.shown));
        if (In.anyHit('KeyE', 'Space', 'Enter')) { this.shown = this.full.length; }
        return;
      }
      if (l.choices) {
        for (let i = 0; i < l.choices.length && i < 9; i++) if (In.hit('Digit' + (i + 1))) { this.choose(i); return; }
        const n = l.choices.length;
        if (In.anyHit('ArrowDown', 'KeyS')) { do { this.sel = (this.sel + 1) % n; } while (l.choices[this.sel].disabled); this.hiChoice(); G.Audio.play('menu'); }
        if (In.anyHit('ArrowUp', 'KeyW')) { do { this.sel = (this.sel + n - 1) % n; } while (l.choices[this.sel].disabled); this.hiChoice(); G.Audio.play('menu'); }
        if (In.anyHit('Enter', 'KeyE', 'Space')) this.choose(this.sel);
        return;
      }
      if (In.anyHit('KeyE', 'Space', 'Enter', 'Escape')) this.nextLine();
    },
    // ---------- credits ----------
    credits() {
      G.Game.pushState('credits'); G.Score.play('title');
      const g = G.Game, C = G.Sprites.CAST;
      const ending = { dayones: 'Day Ones', homies: 'Homies', cool: 'Cool', alone: 'Alone' }[g.flags.ending] || '';
      const cast = ['dre', 'earl', 'tasha', 'pooh', 'slick', 'prof', 'aurelio', 'sofia', 'rico', 'hector', 'paco', 'kim', 'hale'].filter((k) => C[k]).map((k) => '<p><b>' + esc(C[k].name) + '</b></p>').join('');
      $('cred-roll').innerHTML =
        '<h1 class="logo">NEW<br>CARLINGTON <span>2</span></h1>' +
        (g.flags.storyDone ? '<p class="cr-h">ENDING: ' + esc(ending.toUpperCase() || 'COMPLETE') + '</p><p>' + esc(g.name) + ' &amp; Dre\'Shawn: ' + esc(G.Dre.tier().name) + '</p>' : '') +
        '<p class="cr-h">STARRING</p><p><b>' + esc(g.name || 'You') + '</b></p>' + cast +
        '<p class="cr-h">THE BRASS KNUCKLES</p><p>Westside, since forever</p>' +
        '<p class="cr-h">THE LEONES</p><p>Eastside, since the first lowrider</p>' +
        '<p class="cr-h">MUSIC</p><p>Brass FM 88.4 &middot; KNC Neon Drive &middot; Lowrider 104.9 &middot; Red Line 93.3</p><p>(all synthesized live in your browser)</p>' +
        '<p class="cr-h">BUILT WITH</p><p>Three.js &middot; WebGL &middot; Web Audio &middot; a lot of pixels</p>' +
        '<p class="cr-h">YOUR STATS</p><p>Completion ' + g.percent() + '% &middot; Knockouts ' + (g.stats.kos || 0) + ' &middot; Tapes ' + g.packages.length + '/' + G.world.packages.length + '</p>' +
        '<p class="cr-h">THANKS FOR PLAYING</p><p>The city keeps going. So can you.</p>';
      $('credits').hidden = false; this.credT = 0; this.credAge = 0;
    },
    updateCredits(dt) {
      this.credAge += dt; this.credT += dt * 38;
      const roll = $('cred-roll'), h = roll.offsetHeight;
      roll.style.transform = 'translateY(' + (window.innerHeight - this.credT) + 'px)';
      if (this.credT > h + window.innerHeight || (this.credAge > 1.5 && G.Input.anyHit('Escape', 'Enter', 'Space', 'KeyE'))) this.endCredits();
    },
    endCredits() {
      if (G.Game.state !== 'credits') return;
      $('credits').hidden = true; G.Game.popState(); G.Score.stop(1);
      if (G.Game.state === 'title') { G.Score.play('menu'); this.screen('scr-title'); }
      else if (G.Game.flags.storyDone && !G.Game.flags.creditsSeen) { G.Game.flags.creditsSeen = 1; this.big('THE CITY IS YOURS', 'Free roam: side jobs, the Cellar, tapes, and Dre.', '#3fd16a', 5); }
    },
    // ---------- menus ----------
    screen(id) {
      document.querySelectorAll('.screen').forEach((s) => (s.hidden = s.id !== id));
      $('menu').hidden = !id;
      this.cur = id;
      if (id === 'scr-title') { $('btn-continue').disabled = !G.Save.exists(0); }
    },
    pauseInfo() {
      const g = G.Game, nx = G.Missions.storyNext && G.Missions.storyNext();
      const tier = G.Dre.tier();
      $('pause-info').innerHTML =
        '<span><b>STORY</b>' + (g.flags.storyDone ? 'Complete' : nx ? 'Ch. ' + nx.chapter + ': ' + esc(nx.title) : '-') + '</span>' +
        '<span><b>COMPLETION</b>' + g.percent() + '%</span>' +
        '<span><b>DRE\'SHAWN</b>' + esc(tier.name) + ' (' + Math.round(g.dre) + ')</span>' +
        '<span><b>BRASS</b>' + (g.rep.brass > 0 ? '+' : '') + g.rep.brass + '</span><span><b>LEONES</b>' + (g.rep.leon > 0 ? '+' : '') + g.rep.leon + '</span>' +
        '<span><b>TAPES</b>' + g.packages.length + '/' + G.world.packages.length + '</span>';
    },
    action(a) {
      const g = G.Game;
      switch (a) {
        case 'new': this.openCreator('new'); break;
        case 'continue': G.Save.load(0); break;
        case 'load': this.openSlots('load', this.cur); break;
        case 'save': this.openSlots('save', this.cur); break;
        case 'settings': this.back = this.cur; this.screen('scr-settings'); break;
        case 'help': this.back = this.cur; this.screen('scr-help'); break;
        case 'back': this.screen(this.back || (g.started ? 'scr-pause' : 'scr-title')); break;
        case 'resume': g.resume(); break;
        case 'mainmenu': g.toTitle(); break;
        case 'creator': this.openCreator('look'); break;
        case 'credits': this.screen(null); this.credits(); break;
        case 'intro': g.watchIntro(); break;
        case 'randomize': { const S = G.Sprites; this.cApp = S.random(); this.cApp.acc = U.pick(S.ACCS); this.refreshCreator(); break; }
        case 'start': {
          const name = ($('c-name').value || '').trim().slice(0, 16) || 'Nico';
          if (this.cMode === 'new') { G.settings.look = Object.assign({}, this.cApp); G.settings.lookName = name; G.saveSettings(); this.screen(null); g.newGame(name, this.cApp); }
          else if (this.cMode === 'look') { G.settings.look = Object.assign({}, this.cApp); G.settings.lookName = name; G.saveSettings(); this.msg('Look saved for your next new game.', '#3fd16a'); this.screen('scr-title'); }
          else this.finishShop();
          break;
        }
        case 'cancel-creator': if (this.cMode === 'new' || this.cMode === 'look') this.screen('scr-title'); else { G.player.setApp(G.Game.app); this.screen(null); g.popState(); } break;
        case 'shop-close': this.screen(null); g.popState(); break;
      }
    },
    openSlots(mode, back) {
      this.back = back; this.slotMode = mode;
      $('slots-title').textContent = mode === 'save' ? 'SAVE GAME' : 'LOAD GAME';
      const list = $('slot-list'); list.innerHTML = '';
      const ids = mode === 'save' ? [1, 2, 3] : [0, 1, 2, 3];
      ids.forEach((i) => {
        const info = G.Save.info(i);
        const b = document.createElement('button');
        b.innerHTML = '<b>' + (i === 0 ? 'AUTOSAVE' : 'SLOT ' + i) + '</b><span>' + (info ? esc(info.name) + ' - Ch.' + (info.ch + 1 > 10 ? 'END' : info.ch + 1) + ' - ' + U.money(info.money) + ' - ' + info.pct + '% - ' + esc(info.date) : '- empty -') + '</span>';
        b.disabled = mode === 'load' && !info;
        b.onclick = () => {
          G.Audio.play('select');
          if (mode === 'save') { if (G.Save.save(i)) { this.msg('Game saved to slot ' + i, '#7aff7a'); this.openSlots('save', back); } }
          else G.Save.load(i);
        };
        list.appendChild(b);
      });
      this.screen('scr-slots');
    },
    buildSettings() {
      const s = G.settings, el = $('settings-list');
      const rows = [
        ['Render scale', 'pixel', [1, 1.5, 2, 3], (v) => (v === 1 ? 'SHARP' : v + 'x PIXELS')],
        ['Lighting', 'lights', ['high', 'low'], (v) => (v === 'high' ? 'HIGH (street lights, headlights)' : 'LOW (faster)')],
        ['Shadows', 'shadows', [true, false], (v) => (v ? 'ON' : 'OFF')],
        ['Music volume', 'music', [0, 0.25, 0.5, 0.75, 1], (v) => Math.round(v * 100) + '%'],
        ['SFX volume', 'sfx', [0, 0.25, 0.5, 0.7, 1], (v) => Math.round(v * 100) + '%'],
        ['Character voices', 'voices', [true, false], (v) => (v ? 'ON' : 'OFF')],
        ['Camera', 'camMode', ['fixed', 'follow'], (v) => (v === 'fixed' ? 'FIXED NORTH' : 'FOLLOW CAR')],
        ['Camera tilt', 'tilt', [0.35, 0.45, 0.55, 0.7], (v) => Math.round(v * 57) + '°'],
        ['Show FPS', 'showFps', [false, true], (v) => (v ? 'ON' : 'OFF')],
        ['Touch controls', 'touch', ['auto', 'on', 'off'], (v) => v.toUpperCase()],
      ];
      el.innerHTML = '';
      rows.forEach(([label, key, opts, fmt]) => {
        const b = document.createElement('button');
        const draw = () => { b.innerHTML = '<b>' + label + '</b><span>' + fmt(s[key]) + '</span>'; };
        draw();
        b.onclick = () => { const i = opts.indexOf(s[key]); s[key] = opts[(i + 1) % opts.length]; draw(); G.saveSettings(); G.Audio.setVolumes && G.Audio.setVolumes(); G.Game.applySettings(); if (key === 'voices' && !s.voices) G.Voice.stop(); G.Audio.play('menu'); };
        el.appendChild(b);
      });
    },
    // ---------- character creator ----------
    openCreator(mode, cost = 0) {
      const S = G.Sprites;
      this.cMode = mode; this.cCost = cost;
      if (mode === 'new' || mode === 'look') this.cApp = G.settings.look ? Object.assign(S.random(), G.settings.look) : Object.assign(S.random(), { acc: 'none' });
      else this.cApp = Object.assign({}, G.Game.app);
      this.cOrig = Object.assign({}, this.cApp);
      const fresh = mode === 'new' || mode === 'look';
      $('c-name-row').hidden = !fresh;
      $('creator-title').textContent = mode === 'new' ? 'WHO ARE YOU?' : mode === 'look' ? 'CHARACTER CREATOR' : mode === 'shop' ? 'FRESH THREADS' : 'WARDROBE';
      $('creator-sub').textContent = fresh ? 'New in town. No crew, no colors, no history. Yet.' : mode === 'shop' ? 'Each change costs $60. Barbers are in the back.' : 'Your closet. Free changes.';
      $('btn-start').textContent = mode === 'new' ? 'HIT THE STREETS' : mode === 'look' ? 'SAVE LOOK' : 'CONFIRM';
      if (fresh) $('c-name').value = G.settings.lookName || '';
      const rows = [
        ['Skin', 'skin', S.SKINS, fresh, 'sw'], ['Hairstyle', 'hairStyle', S.HAIRSTYLES, true, 'cyc'], ['Hair color', 'hair', S.HAIRS, true, 'sw'],
        ['Top', 'top', S.TOPS, true, 'cyc'], ['Shirt', 'shirt', S.SHIRTS, true, 'sw'], ['Trim', 'shirt2', ['#f2f2f2', '#232323', '#d8d0c0', '#3a3a3a', '#e8c547', '#c0392b', '#2e86ab'], true, 'sw'],
        ['Pants', 'pants', S.PANTS, true, 'sw'], ['Shoes', 'shoes', S.SHOES, true, 'sw'], ['Accessory', 'acc', S.ACCS, true, 'cyc'], ['Acc. color', 'accColor', S.ACC_COLORS, true, 'sw'],
      ];
      const box = $('c-opts'); box.innerHTML = '';
      rows.forEach(([label, key, list, enabled, kind]) => {
        if (!enabled) return;
        const r = document.createElement('div'); r.className = 'c-row';
        if (kind === 'sw') {
          r.innerHTML = '<label>' + label + '</label><div class="sw"></div>';
          list.forEach((col) => { const b = document.createElement('button'); b.className = 'swatch'; b.style.background = col; b.dataset.key = key; b.dataset.val = col; b.setAttribute('aria-label', label + ' ' + col); b.onclick = () => { this.cApp[key] = col; G.Audio.play('menu'); this.refreshCreator(); }; r.querySelector('.sw').appendChild(b); });
        } else {
          r.innerHTML = '<label>' + label + '</label><div class="cyc"><button class="mini" aria-label="Previous">◀</button><span></span><button class="mini" aria-label="Next">▶</button></div>';
          const [l, , rr] = r.querySelector('.cyc').children;
          const step = (d) => { const i = list.indexOf(this.cApp[key]); this.cApp[key] = list[(i + d + list.length) % list.length]; G.Audio.play('menu'); this.refreshCreator(); };
          l.onclick = () => step(-1); rr.onclick = () => step(1);
          r.dataset.cyc = key;
        }
        box.appendChild(r);
      });
      this.screen('scr-creator');
      this.refreshCreator();
      if (!this.cAnim) this.cAnim = setInterval(() => this.drawPreview(), 90);
    },
    creatorCost() {
      if (this.cMode !== 'shop') return 0;
      let n = 0; ['hair', 'shirt', 'shirt2', 'top', 'pants', 'shoes', 'accColor', 'hairStyle', 'acc'].forEach((k) => { if (this.cApp[k] !== this.cOrig[k]) n++; });
      return n * 60;
    },
    refreshCreator() {
      document.querySelectorAll('#c-opts .swatch').forEach((b) => b.classList.toggle('sel', this.cApp[b.dataset.key] === b.dataset.val));
      document.querySelectorAll('#c-opts [data-cyc]').forEach((r) => { r.querySelector('span').textContent = String(this.cApp[r.dataset.cyc]).toUpperCase(); });
      const cost = this.creatorCost();
      $('c-cost').textContent = this.cMode === 'shop' ? 'Total: ' + U.money(cost) + '  (You have ' + U.money(G.Game.money) + ')' : '';
      this.pf = 0; this.drawPreview();
    },
    drawPreview() {
      if (this.cur !== 'scr-creator') { if (this.cAnim) { clearInterval(this.cAnim); this.cAnim = null; } return; }
      const cv = $('c-preview'), c = cv.getContext('2d');
      this.pf = (this.pf || 0) + 1;
      const W = cv.width, H = cv.height;
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1a2030'); g.addColorStop(1, '#0c0f16'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = 'rgba(63,209,106,0.08)'; for (let y = 0; y < H; y += 8) c.fillRect(0, y, W, 3);
      // little stage: rotating views, then a walk, then a combo
      const P = this.pf, seq = Math.floor(P / 28) % 6;
      const views = ['front', 'right', 'back', 'left'];
      let view = 'front', frame = 0;
      if (seq <= 1) { view = views[Math.floor(P / 7) % 4]; frame = 0; }
      else if (seq === 2) { view = 'right'; frame = 1 + Math.floor(P / 2) % 4; }
      else if (seq === 3) { view = 'front'; frame = 1 + Math.floor(P / 2) % 4; }
      else if (seq === 4) { view = 'right'; frame = [9, 9, 10, 10, 11, 11, 11, 0][Math.floor(P / 2) % 8]; }
      else { view = 'left'; frame = [12, 12, 13, 13, 13, 14, 14, 0][Math.floor(P / 2) % 8]; }
      const sc = Math.floor(Math.min(W / 32, (H - 16) / 48));
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(W / 2, H - 14, 46, 9, 0, 0, Math.PI * 2); c.fill();
      G.Sprites.preview(c, this.cApp, view, frame, (W - 32 * sc) / 2, H - 14 - 46 * sc, sc);
    },
    finishShop() {
      const cost = this.creatorCost();
      if (cost > G.Game.money) { this.msg('Not enough cash!', '#ff5a3a'); G.Audio.play('bad'); return; }
      G.Game.addMoney(-cost); G.Game.app = Object.assign({}, this.cApp); G.player.setApp(G.Game.app);
      G.Audio.play(cost ? 'cash' : 'select'); this.screen(null); G.Game.popState();
      if (cost) { this.msg('New look: -' + U.money(cost), '#ff70a6'); if (G.Dre && Math.random() < 0.5) this.msg('Dre texted: "u look different. i like it. or i don\'t. still deciding"', '#3fd16a', 4); }
    },
    openShop(kind, data) {
      if (kind === 'wardrobe' || kind === 'clothes') { G.Game.pushState('shop'); this.openCreator(kind === 'clothes' ? 'shop' : 'wardrobe'); return; }
      const items = G.Game.shopItems(kind, data);
      if (!items) return;
      G.Game.pushState('shop');
      $('shop-title').textContent = items.title; $('shop-sub').textContent = items.sub || '';
      const list = $('shop-list'); list.innerHTML = '';
      items.list.forEach((it) => {
        const b = document.createElement('button');
        b.innerHTML = '<b>' + esc(it.label) + '</b><span>' + (it.price ? U.money(it.price) : esc(it.note || '')) + '</span>';
        b.disabled = !!it.disabled || (it.price > G.Game.money);
        b.onclick = () => {
          if (it.price && it.price > G.Game.money) return;
          if (it.price) G.Game.addMoney(-it.price);
          G.Audio.play(it.price ? 'cash' : 'select');
          const keep = it.fn();
          if (keep) this.openShopRefresh(kind, data); else { this.screen(null); G.Game.popState(); }
        };
        list.appendChild(b);
      });
      this.screen('scr-shop');
    },
    openShopRefresh(kind, data) { G.Game.popState(); this.openShop(kind, data); },
  };
  return UI;
})();
