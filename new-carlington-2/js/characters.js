'use strict';
// ============================================================
// Characters: 2D billboard sprites in the 3D city, the combat
// system (combos, block, dodge, stamina, knockback) and NPC AI
// (pedestrians, gang members, fighters, allies).
// ============================================================
G.ATTACKS = {
  jab: { dur: 0.26, hit: 0.11, dmg: 7, range: 1.9, knock: 2.5, cost: 5, col: 9 },
  cross: { dur: 0.3, hit: 0.13, dmg: 9, range: 2.0, knock: 3.5, cost: 6, col: 10 },
  hook: { dur: 0.44, hit: 0.22, dmg: 15, range: 2.0, knock: 7, cost: 10, col: 11, down: true },
  kick: { dur: 0.56, hit: 0.3, dmg: 16, range: 2.3, knock: 9, cost: 16, col: 13, wind: 0.24, breaks: true },
};

G.Character = class {
  constructor(app, o = {}) {
    this.app = app; this.kind = o.kind || 'ped'; this.faction = o.faction || null; this.name = o.name || null; this.cast = o.cast || null;
    this.team = o.team !== undefined ? o.team : (o.faction || null);
    this.x = o.x || 0; this.z = o.z || 0; this.vx = 0; this.vz = 0; this.face = o.face || Math.PI / 2; this.r = 0.45;
    this.health = o.health || 100; this.maxHealth = this.health; this.down = 0; this.talkT = 0;
    this.stamina = 100; this.maxStamina = 100; this.stamT = 0; this.power = o.power || 1; this.armor = o.armor || 0;
    this.atk = null; this.combo = 0; this.comboT = 0; this.queued = null; this.hitT = 0; this.dodgeT = 0; this.blockT = 0; this.blocking = false; this.barT = 0;
    this.walkDist = 0; this.vehicle = null; this.ride = null; this.grid = o.grid || G.world.grid; this.space = o.space || 'world';
    this.isChar = true; this.ai = null; this.persist = !!o.persist; this.mission = !!o.mission; this.want = { x: 0, z: 0 };
    this.hostileT = 0; this.sitting = !!o.sit; this.lockOn = null; this.aggro = new Map();
    this.sheet = G.Sprites.create(app);
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sheet.texture, transparent: true, alphaTest: 0.35 }));
    this.sprite.center.set(0.5, 0.02); this.sprite.scale.set(1.6, 2.4, 1);
    if (!G.Character.shadowGeo) {
      const c = G.Tex.canvas(32, 32), x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 2, 16, 16, 16);
      g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
      G.Character.shadowGeo = new THREE.PlaneGeometry(1.5, 1.1);
      G.Character.shadowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
    }
    this.shadow = new THREE.Mesh(G.Character.shadowGeo, G.Character.shadowMat); this.shadow.rotation.x = -Math.PI / 2;
    G.scene.add(this.sprite); G.scene.add(this.shadow);
    this.row = 0; this.col = 0; this.sync();
  }
  static rowFor(dx, dz) {
    const cy = G.camYaw || 0;
    const sr = dx * Math.cos(cy) - dz * Math.sin(cy), sd = dx * Math.sin(cy) + dz * Math.cos(cy);
    if (Math.abs(sd) >= Math.abs(sr)) return sd > 0 ? 0 : 3;
    return sr > 0 ? 2 : 1;
  }
  setApp(app) { this.app = app; G.Sprites.redraw(this.sheet, app); }
  place(x, z) { this.x = x; this.z = z; this.vx = this.vz = 0; this.sync(); }
  moveToward(tx, tz, speed) {
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { this.want.x = this.want.z = 0; return d; }
    const s = Math.min(speed, d * 4);
    this.want.x = dx / d * s; this.want.z = dz / d * s; return d;
  }
  moveDir(dx, dz, speed) { const d = Math.hypot(dx, dz) || 1; this.want.x = dx / d * speed; this.want.z = dz / d * speed; }
  stop() { this.want.x = this.want.z = 0; }
  faceTo(x, z) { this.face = Math.atan2(z - this.z, x - this.x); }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get ko() { return this.health <= 0; }
  busy() { return this.down > 0 || this.hitT > 0 || this.dodgeT > 0 || !!this.atk || !!this.vehicle || !!this.ride; }
  useStamina(n) { this.stamina = Math.max(0, this.stamina - n); this.stamT = 0.7; }
  update(dt) {
    if (this.vehicle || this.ride) { this.sprite.visible = false; this.shadow.visible = false; return; }
    this.sprite.visible = true; this.shadow.visible = true;
    if (this.hostileT > 0) this.hostileT -= dt;
    if (this.barT > 0) this.barT -= dt;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (this.stamT > 0) this.stamT -= dt; else this.stamina = Math.min(this.maxStamina, this.stamina + dt * (this.blocking ? 6 : 32));
    if (this.blockT > 0) { this.blockT -= dt; this.blocking = true; } else if (this !== G.player) this.blocking = false;
    for (const [k, t] of this.aggro) { if (t - dt <= 0 || k.removed) this.aggro.delete(k); else this.aggro.set(k, t - dt); }
    if (this.down > 0) {
      this.down -= dt; this.vx *= Math.exp(-5 * dt); this.vz *= Math.exp(-5 * dt);
      if (this.health <= 0 && Math.random() < dt * 2) G.FX.spawn('spark', this.x, 1.0, this.z, { spread: 0.3, vy: 0.5, life: 1.2 });
      if (this.down <= 0) { this.down = 0; if (this.health <= 0) this.health = Math.round(this.maxHealth * 0.4); this.atk = null; }
    } else if (this.hitT > 0) {
      this.hitT -= dt; this.vx *= Math.exp(-7 * dt); this.vz *= Math.exp(-7 * dt);
    } else if (this.dodgeT > 0) {
      this.dodgeT -= dt; if (Math.random() < dt * 20) G.FX.spawn('dust', this.x, 0.3, this.z, { life: 0.4 });
    } else {
      const k = Math.min(1, dt * 12);
      let mul = this.blocking ? 0.35 : 1;
      if (this.atk) mul = 0.15;
      this.vx += (this.want.x * mul - this.vx) * k; this.vz += (this.want.z * mul - this.vz) * k;
    }
    this.x += this.vx * dt; this.z += this.vz * dt;
    const res = this.grid.collideCircle(this.x, this.z, this.r);
    this.x = res.x; this.z = res.z;
    this.blocked = res.hit;
    const sp = this.speed;
    if (this.lockOn && !this.lockOn.removed && this.down <= 0 && this.dodgeT <= 0) this.faceTo(this.lockOn.x, this.lockOn.z);
    else if (sp > 0.3 && this.down <= 0 && this.hitT <= 0 && this.dodgeT <= 0) this.face = Math.atan2(this.vz, this.vx);
    this.walkDist += sp * dt;
    // attacks
    if (this.atk) {
      const a = this.atk; a.t += dt;
      if (!a.done && a.t >= a.hitAt) {
        a.done = true; this.resolveAttack(a);
        // lunge
        this.vx += Math.cos(this.face) * 3; this.vz += Math.sin(this.face) * 3;
      }
      if (a.t >= a.dur) {
        this.atk = null;
        if (this.queued) { const q = this.queued; this.queued = null; this.attack(q); }
      }
    }
    if (this.talkT > 0) this.talkT -= dt;
    this.animate(sp);
    this.sync();
  }
  animate(sp) {
    let col = 0;
    if (this.down > 0) col = 16;
    else if (this.sitting) col = 18;
    else if (this.dodgeT > 0) col = 19;
    else if (this.hitT > 0) col = 15;
    else if (this.atk) { const a = this.atk, d = G.ATTACKS[a.type]; col = d.wind && a.t < d.wind ? 12 : (a.t < a.hitAt * 0.5 && a.type !== 'kick' ? 0 : d.col); }
    else if (this.blocking) col = 14;
    else if (sp > 6) col = 5 + Math.floor(this.walkDist / 1.1) % 4;
    else if (sp > 0.4) col = 1 + Math.floor(this.walkDist / 0.75) % 4;
    else if (this.talkT > 0) col = Math.floor(G.simTime * 4) % 2 ? 17 : 0;
    const row = this.down > 0 ? 0 : G.Character.rowFor(Math.cos(this.face), Math.sin(this.face));
    if (this === G.player && col !== this.col && (col === 2 || col === 4 || col === 6 || col === 8)) G.Audio.play('step', sp > 6 ? 1.3 : 0.8);
    if (row !== this.row || col !== this.col) { this.row = row; this.col = col; G.Sprites.setFrame(this.sheet, row, col); }
    if (G.charTint) this.sprite.material.color.copy(G.charTint);
  }
  sync() { const h = G.hAt(this.x, this.z); this.sprite.position.set(this.x, h, this.z); this.shadow.position.set(this.x, h + 0.08, this.z); }

  // ---------- combat ----------
  punch() { // light attack, advances the combo
    if (this.down > 0 || this.vehicle || this.hitT > 0 || this.dodgeT > 0) return false;
    const seq = ['jab', 'cross', 'hook'];
    const type = seq[this.combo % 3];
    if (this.atk) { if (this.atk.t > this.atk.dur * 0.45 && !this.queued) this.queued = type; return false; }
    return this.attack(type);
  }
  kick() {
    if (this.down > 0 || this.vehicle || this.hitT > 0 || this.dodgeT > 0) return false;
    if (this.atk) { if (this.atk.t > this.atk.dur * 0.5 && !this.queued) this.queued = 'kick'; return false; }
    return this.attack('kick');
  }
  attack(type) {
    const d = G.ATTACKS[type];
    if (this.stamina < d.cost * 0.6) { if (this === G.player) { G.UI.bubble(this, '*huff*', 0.8); } this.combo = 0; return false; }
    this.useStamina(d.cost);
    const slow = this === G.player ? 1 : (this.ai && this.ai.slow) || 1.25;
    this.atk = { type, t: 0, dur: d.dur * slow, hitAt: d.hit * slow, done: false };
    if (type === 'kick') this.combo = 0; else { this.combo = (this.combo + 1) % 3; this.comboT = 0.75; }
    this.blocking = false;
    G.Audio.play(type === 'kick' ? 'kickWhoosh' : 'whoosh', type === 'hook' ? 0.8 : 1.1);
    return true;
  }
  dodge(dx, dz) {
    if (this.down > 0 || this.vehicle || this.dodgeT > 0 || this.hitT > 0) return false;
    if (this.stamina < 18) return false;
    if (!dx && !dz) { dx = -Math.cos(this.face); dz = -Math.sin(this.face); }
    const d = Math.hypot(dx, dz) || 1;
    this.useStamina(20); this.atk = null; this.queued = null;
    this.dodgeT = 0.36; this.vx = dx / d * 11; this.vz = dz / d * 11;
    G.Audio.play('dodge');
    return true;
  }
  block(t) { if (this.down > 0 || this.atk) return; this.blockT = Math.max(this.blockT, t); this.blocking = true; }
  resolveAttack(a) {
    const d = G.ATTACKS[a.type];
    const fx = Math.cos(this.face), fz = Math.sin(this.face);
    let best = null, bd = d.range;
    const cands = this.space === 'world' ? G.Peds.all().concat(G.player ? [G.player] : []) : (G.Interiors.chars || []).concat([G.player]);
    for (const c of cands) {
      if (c === this || c.vehicle || c.ride || c.down > 0 || c.space !== this.space || !G.Combat.canHit(this, c)) continue;
      const dx = c.x - this.x, dz = c.z - this.z, dd = Math.hypot(dx, dz);
      if (dd > bd || dd < 0.01) continue;
      if ((dx * fx + dz * fz) / dd < 0.25) continue;
      best = c; bd = dd;
    }
    if (best) best.takeHit(this, a.type);
    else if (this === G.player) G.Events.emit('whiff', this, a.type);
  }
  takeHit(by, type) {
    const d = G.ATTACKS[type] || G.ATTACKS.jab;
    if (this.dodgeT > 0.08) { if (this === G.player) G.UI.bubble(this, 'Too slow!', 0.8); return; }
    let dmg = d.dmg * (by.power || 1);
    // the player hits hard; enemies hit the player softer (combat tuning)
    if (by === G.player) dmg *= this.kind === 'ped' ? 2.4 : 1.8;
    if (this === G.player) dmg *= (G.Game.diffMul ? G.Game.diffMul() : 1) * 0.6;
    dmg *= 1 - (this.armor || 0);
    this.barT = 6; this.aggro.set(by, 10);
    const dx = this.x - by.x, dz = this.z - by.z, dist = Math.hypot(dx, dz) || 1, nx = dx / dist, nz = dz / dist;
    const front = (Math.cos(this.face) * -nx + Math.sin(this.face) * -nz) > 0.1;
    if (this.blocking && front) {
      if (d.breaks || this.stamina < 12) {
        // guard break
        this.blocking = false; this.blockT = 0; this.hitT = 0.65; this.vx = nx * d.knock; this.vz = nz * d.knock;
        this.health -= dmg * 0.5; G.Audio.play('guardBreak'); G.FX.burst('spark', this.x, 1.7, this.z, 8, { spread: 3 });
        G.UI.bubble(this, 'GUARD BROKEN', 0.9);
      } else {
        this.useStamina(10 + dmg * 0.6); this.health -= dmg * 0.15; this.vx = nx * d.knock * 0.4; this.vz = nz * d.knock * 0.4;
        G.Audio.play('block'); G.FX.burst('spark', this.x + nx * -0.5, 1.6, this.z + nz * -0.5, 3, { spread: 1.5 });
        if (by.atk) { by.hitT = 0.12; } // recoil
      }
    } else {
      this.health -= dmg;
      G.Audio.play(type === 'hook' || type === 'kick' ? 'punchHeavy' : 'punch');
      G.FX.burst('spark', this.x, 1.7, this.z, type === 'jab' ? 3 : 6, { spread: 2.5 });
      G.FX.spawn('hitflash', this.x, 1.6, this.z, { life: 0.12 });
      this.atk = null; this.queued = null; this.blocking = false; this.blockT = 0;
      if (this.health <= 0 || d.down || (type === 'cross' && this.kind === 'ped' && Math.random() < 0.4)) {
        this.knockDown(this.kind === 'ped' ? 3.0 : (this === G.player ? 1.1 : 1.5), by.x, by.z, 0, d.knock);
      } else {
        this.hitT = 0.28; this.vx = nx * d.knock; this.vz = nz * d.knock;
      }
      if (this === G.player) G.shake = Math.min(1, (G.shake || 0) + (type === 'jab' ? 0.15 : 0.35));
      if (by === G.player) G.hitStop = type === 'hook' || type === 'kick' ? 0.07 : 0.03;
    }
    if (this.ai && this.ai.onHit) this.ai.onHit(by.x, by.z, by);
    G.Events.emit('punched', this, by, type);
    if (this.health <= 0) {
      if (this === G.player) { this.down = Math.max(this.down, 3); G.Game.wasted(); }
      else { this.down = Math.max(this.down, this.kind === 'ped' ? 12 : 10); G.Events.emit('ko', this, by); }
    }
  }
  // legacy entry point (vehicles, explosions)
  punched(by) { this.takeHit(by, 'cross'); }
  knockDown(t, fx, fz, dmg = 0, force = 6) {
    if (this.vehicle || this.ride) return;
    if (this.down <= 0) G.FX.spawn('dust', this.x, 0.4, this.z);
    this.down = Math.max(this.down, t); this.atk = null; this.hitT = 0; this.blocking = false;
    const dx = this.x - fx, dz = this.z - fz, d = Math.hypot(dx, dz) || 1;
    this.vx = dx / d * force; this.vz = dz / d * force;
    this.health -= dmg; this.barT = 6;
    if (this.health <= 0 && this !== G.player) { this.down = Math.max(this.down, 10); }
    if (dmg > 0 && this.ai && this.ai.onHit) this.ai.onHit(fx, fz);
  }
  enterVehicle(v) {
    this.vehicle = v; v.driver = this; v.parked = false;
    this.sprite.visible = false; this.shadow.visible = false;
    if (v.type.bike) v.setRider(this.sheet);
  }
  exitVehicle(v) {
    if (v.riderSprite) v.setRider(null);
    v.driver = null; this.vehicle = null;
    this.placeBeside(v, 0);
  }
  placeBeside(v, pref) {
    const ca = Math.cos(v.a), sa = Math.sin(v.a), off = v.type.wid / 2 + 0.9;
    let tries = [[sa * off, -ca * off], [-sa * off, ca * off], [ca * (v.type.len / 2 + 1), sa * (v.type.len / 2 + 1)], [-ca * (v.type.len / 2 + 1), -sa * (v.type.len / 2 + 1)]];
    if (pref) tries = tries.slice(pref).concat(tries.slice(0, pref));
    let px = v.x + tries[0][0], pz = v.z + tries[0][1];
    for (const [dx, dz] of tries) {
      const x = v.x + dx, z = v.z + dz;
      if (G.world.grid.freeAt(x, z, 0.45) && !G.Vehicles.list.some((o) => o !== v && G.U.dist(o.x, o.z, x, z) < o.type.wid / 2 + 0.6)) { px = x; pz = z; break; }
    }
    const res = G.world.grid.collideCircle(px, pz, 0.45);
    this.place(res.x, res.z); this.face = v.a;
    this.sprite.visible = true; this.shadow.visible = true;
  }
  // passengers (Dre and other companions ride along)
  board(v) { this.ride = v; (v.passengers || (v.passengers = [])).push(this); this.stop(); this.sprite.visible = false; this.shadow.visible = false; }
  unboard() { const v = this.ride; if (!v) return; v.passengers = (v.passengers || []).filter((c) => c !== this); this.ride = null; this.placeBeside(v, 1); }
  remove() { if (this.ride) this.unboard(); G.scene.remove(this.sprite); G.scene.remove(this.shadow); this.sheet.texture.dispose(); this.sprite.material.dispose(); this.removed = true; G.Combat.release(this); }
};

// ---------------- combat helpers ----------------
G.Combat = {
  tokens: new Map(), // target -> Set(attackers)
  canHit(a, b) {
    if (a === b) return false;
    const ta = a === G.player ? 'player' : a.team, tb = b === G.player ? 'player' : b.team;
    if (ta && ta === tb) return false;
    // non-hostile gang members never swing at the player by accident and vice versa only on purpose
    return true;
  },
  token(c, t) {
    let s = this.tokens.get(t); if (!s) { s = new Set(); this.tokens.set(t, s); }
    for (const k of s) if (k.removed || k.down > 0 || G.U.dist(k.x, k.z, t.x, t.z) > 6) s.delete(k);
    if (s.has(c)) return true;
    const max = t === G.player ? (G.Game.combatTokens ? G.Game.combatTokens() : 2) : 2;
    if (s.size < max) { s.add(c); return true; }
    return false;
  },
  release(c) { for (const s of this.tokens.values()) s.delete(c); },
  // shared fighting brain: approach, circle, attack with tokens, react to wind-ups
  fight(c, ai, t, dt) {
    const dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz) || 1;
    ai.cool = (ai.cool || 0) - dt; ai.react = (ai.react || 0) - dt;
    c.lockOn = d < 7 ? t : null;
    if (!ai.side) ai.side = Math.random() < 0.5 ? 1 : -1;
    if (c.busy()) return;
    const skill = ai.skill != null ? ai.skill : 0.4;
    // react to incoming attacks
    if (t.atk && !t.atk.done && d < 2.8 && ai.react <= 0) {
      ai.react = 0.7 - skill * 0.3;
      const r = Math.random();
      const vsP = t === G.player ? 0.45 : 1; // enemies defend far less against the player
      if (r < skill * 0.45 * vsP) { c.block(0.45); return; }
      if (r < skill * 0.65 * vsP && c.stamina > 30) { c.dodge(-dz * ai.side - dx * 0.6, dx * ai.side - dz * 0.6); return; }
    }
    const has = this.token(c, t);
    const want = has ? 1.3 : 3.8;
    if (d > want + 0.5) c.moveToward(t.x - dx / d * want, t.z - dz / d * want, d > 9 ? 6.4 : 4.4);
    else if (d < want - 0.8) c.moveDir(-dx, -dz, 3);
    else if (!has) { if (Math.random() < dt * 0.6) ai.side *= -1; c.moveDir(-dz * ai.side, dx * ai.side, 1.7); }
    else c.stop();
    if (has && d < 2.0 && ai.cool <= 0) {
      const r = Math.random();
      if (r < 0.18 + skill * 0.1) c.attack('kick');
      else { c.attack('jab'); if (Math.random() < 0.3 + skill * 0.5) c.queued = 'cross'; }
      ai.cool = G.U.rand(0.55, 1.3) / (0.6 + skill) * (t === G.player ? 1.5 : 1);
      if (c.stamina < 25) ai.cool += 0.8;
    }
  },
  // health bars over damaged fighters (DOM, projected)
  bars: [], barWrap: null,
  updateBars() {
    if (!this.barWrap) { this.barWrap = document.getElementById('hpbars'); if (!this.barWrap) return; }
    const list = (G.space === 'world' ? G.Peds.all() : (G.Interiors.chars || [])).filter((c) => c.barT > 0 && !c.vehicle && !c.ride && !c.removed && c !== G.player && G.U.dist2(c.x, c.z, G.player.x, G.player.z) < 900).slice(0, 10);
    while (this.bars.length < list.length) { const el = document.createElement('div'); el.className = 'hpb'; el.innerHTML = '<i></i><b></b>'; this.barWrap.appendChild(el); this.bars.push(el); }
    const v = new THREE.Vector3(), W = window.innerWidth, H = window.innerHeight;
    this.bars.forEach((el, i) => {
      const c = list[i];
      if (!c) { el.style.display = 'none'; return; }
      v.set(c.x, 2.75, c.z).project(G.camera);
      el.style.display = 'block'; el.style.transform = `translate(${((v.x + 1) / 2 * W - 24) | 0}px,${((1 - v.y) / 2 * H) | 0}px)`;
      el.firstChild.style.width = Math.max(0, c.health / c.maxHealth * 100) + '%';
      el.firstChild.style.background = c.team === 'player' ? '#3fd16a' : c.kind === 'ped' ? '#d8d8d8' : '#e0483a';
      el.lastChild.textContent = c.name || '';
    });
  },
};

// ---------------- pedestrian AI ----------------
G.PedAI = class {
  constructor(c, node) {
    this.c = c; this.mode = 'walk'; this.cur = node; this.prev = null;
    this.ox = G.U.rand(-1.1, 1.1); this.oz = G.U.rand(-1.1, 1.1);
    this.speed = G.U.rand(1.8, 2.8); this.t = 0; this.stuck = 0; this.lastX = c.x; this.lastZ = c.z;
    this.target = node; this.edge = null; this.tough = Math.random() < 0.22;
    this.pickNext();
  }
  static pos(n) { return G.world.corner(n.bx, n.by, n.c); }
  static valid(bx, by) { return !(bx < 0 || by < 0 || bx >= G.NB || by >= G.NB); }
  static neighbors(n) {
    const { bx, by, c } = n, out = [];
    out.push({ n: { bx, by, c: (c + 1) % 4 } }, { n: { bx, by, c: (c + 3) % 4 } });
    const X = [
      [[-1, 0, 1, 'x', 0, 0], [0, -1, 3, 'z', 0, 0]],
      [[1, 0, 0, 'x', 1, 0], [0, -1, 2, 'z', 1, 0]],
      [[1, 0, 3, 'x', 1, 1], [0, 1, 1, 'z', 1, 1]],
      [[-1, 0, 2, 'x', 0, 1], [0, 1, 0, 'z', 0, 1]],
    ][c];
    X.forEach(([dx, dy, nc, ax, ix, iy]) => { if (G.PedAI.valid(bx + dx, by + dy)) out.push({ n: { bx: bx + dx, by: by + dy, c: nc }, cross: ax, ix: bx + ix, iy: by + iy }); });
    return out;
  }
  same(a, b) { return a && b && a.bx === b.bx && a.by === b.by && a.c === b.c; }
  pickNext() {
    const nb = G.PedAI.neighbors(this.cur);
    let opts = nb.filter((e) => !this.same(e.n, this.prev));
    if (!opts.length) opts = nb;
    const w = opts.map((e) => (e.cross ? 0.7 : 1.0));
    let r = Math.random() * w.reduce((a, b) => a + b, 0), pick = opts[0];
    for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) { pick = opts[i]; break; } }
    this.edge = pick; this.target = pick.n;
    this.mode = pick.cross ? 'wait' : 'walk';
  }
  canCross() {
    const e = this.edge; if (!e || !e.cross) return true;
    const ph = G.Traffic.phase(e.ix, e.iy);
    return e.cross === 'x' ? ph.ew === 'g' : ph.ns === 'g';
  }
  goPoint(p, spd) { return this.c.moveToward(p.x + this.ox, p.z + this.oz, spd); }
  nearestNode() {
    const T = G.T, P = G.P, c = this.c;
    let best = null, bd = 1e9;
    const bx0 = Math.floor((c.x / T - G.R) / P), by0 = Math.floor((c.z / T - G.R) / P);
    for (let by = by0 - 1; by <= by0 + 1; by++) for (let bx = bx0 - 1; bx <= bx0 + 1; bx++) {
      if (!G.PedAI.valid(bx, by)) continue;
      for (let k = 0; k < 4; k++) { const p = G.world.corner(bx, by, k), d = G.U.dist2(p.x, p.z, c.x, c.z); if (d < bd) { bd = d; best = { bx, by, c: k }; } }
    }
    return best;
  }
  flee(x, z, t = 4) {
    if (this.c.down > 0 || this.mode === 'fight') return;
    this.mode = 'flee'; this.fx = x; this.fz = z; this.t = t;
    if (Math.random() < 0.3) G.UI.bubble(this.c, G.U.pick(['AAAH!', 'HELP!', 'RUN!', 'WHOA!', 'Not today!', 'Somebody call 911!']), 1.2);
  }
  onHit(x, z, by) {
    if (by && this.tough && this.c.health > 20 && this.mode !== 'fight') {
      this.mode = 'fight'; this.foe = by; this.t = 9; this.c.lockOn = by;
      G.UI.bubble(this.c, G.U.pick(['Oh, you wanna go?!', 'Big mistake!', 'Come on then!', 'I box on weekends!']), 1.6);
      return;
    }
    if (this.mode !== 'fight') this.flee(x, z, 6);
  }
  update(dt) {
    const c = this.c;
    if (c.down > 0) { c.stop(); return; }
    this.t -= dt;
    switch (this.mode) {
      case 'fight': {
        const f = this.foe;
        if (!f || f.removed || f.down > 0 || f.vehicle || this.t <= 0 || c.health < 25 || G.U.dist(f.x, f.z, c.x, c.z) > 14) {
          c.lockOn = null; G.Combat.release(c); this.flee(f ? f.x : c.x, f ? f.z : c.z, 5); if (this.mode !== 'flee') this.mode = 'return'; break;
        }
        G.Combat.fight(c, this, f, dt);
        break;
      }
      case 'walk': case 'cross': {
        const d = this.goPoint(G.PedAI.pos(this.target), this.mode === 'cross' ? this.speed * 1.35 : this.speed);
        if (this.doorTarget) {
          const dd = c.moveToward(this.doorTarget.x, this.doorTarget.z, this.speed);
          if (dd < 0.8) { this.done = true; }
          break;
        }
        if (d < 0.6) {
          this.prev = this.cur; this.cur = this.target;
          if (Math.random() < 0.07) {
            const b = G.world.blocks[this.cur.by * G.NB + this.cur.bx];
            const sides = [['n', 'w'], ['n', 'e'], ['s', 'e'], ['s', 'w']][this.cur.c];
            const doors = b.doors.filter((dr) => dr.onSide && sides.includes(dr.ring));
            if (doors.length) { this.doorTarget = G.U.pick(doors); break; }
          }
          if (Math.random() < 0.05) { this.mode = 'idle'; this.t = G.U.rand(1, 3); c.stop(); break; }
          this.pickNext();
        }
        break;
      }
      case 'wait': {
        const d = this.goPoint(G.PedAI.pos(this.cur), this.speed);
        if (d < 0.8) { c.stop(); const tp = G.PedAI.pos(this.target); c.faceTo(tp.x, tp.z); }
        if (this.canCross()) this.mode = 'cross';
        break;
      }
      case 'idle': c.stop(); if (this.t <= 0) this.pickNext(); break;
      case 'talk': c.stop(); if (this.partner) c.faceTo(this.partner.x, this.partner.z); if (this.t <= 0) { this.partner = null; this.pickNext(); } break;
      case 'flee': {
        const dx = c.x - this.fx, dz = c.z - this.fz;
        let ang = Math.atan2(dz, dx);
        if (c.blocked) this.dodge = (this.dodge || 0) + (Math.random() < 0.5 ? 1 : -1);
        ang += (this.dodge || 0) * 0.6;
        c.moveDir(Math.cos(ang), Math.sin(ang), 7.5);
        if (this.t <= 0) { this.mode = 'return'; this.dodge = 0; this.cur = this.nearestNode() || this.cur; }
        break;
      }
      case 'return': {
        const d = this.goPoint(G.PedAI.pos(this.cur), this.speed * 1.2);
        if (d < 0.8) { this.prev = null; this.pickNext(); }
        break;
      }
    }
    this.stuck += dt;
    if (this.stuck > 2.5) {
      const moved = G.U.dist(c.x, c.z, this.lastX, this.lastZ);
      if (moved < 0.8 && (this.mode === 'walk' || this.mode === 'cross' || this.mode === 'return')) {
        this.cur = this.nearestNode() || this.cur; this.prev = null; this.mode = 'return'; this.doorTarget = null;
        this.stuckCount = (this.stuckCount || 0) + 1;
      }
      this.stuck = 0; this.lastX = c.x; this.lastZ = c.z;
    }
  }
};

// Gang member: loiters on turf, greets friends, fights enemies, backs up allies
G.GangAI = class {
  constructor(c, hx, hz) { this.c = c; this.hx = hx; this.hz = hz; this.mode = 'loiter'; this.t = G.U.rand(1, 4); this.tx = hx; this.tz = hz; this.cool = 0; this.greeted = false; this.skill = c.faction === 'leon' ? 0.45 : 0.4; }
  hostile() {
    const rep = G.Game.rep[this.c.faction] || 0;
    return this.c.hostileT > 0 || rep <= -30 || this.forceHostile;
  }
  onHit(x, z, by) {
    if (by === G.player) {
      this.c.hostileT = 40;
      // friends nearby take it personally
      for (const o of G.Peds.list) if (o !== this.c && o.faction === this.c.faction && o.ai instanceof G.GangAI && G.U.dist(o.x, o.z, this.c.x, this.c.z) < 14) o.hostileT = Math.max(o.hostileT, 30);
      if (G.Game.repChange && !this.c.mission) G.Game.repChange(this.c.faction, -2, true);
    }
    if (by && by !== G.player) this.foe = by;
  }
  target() {
    const c = this.c, p = G.player;
    if (this.foe && !this.foe.removed && this.foe.down <= 0 && G.U.dist(this.foe.x, this.foe.z, c.x, c.z) < 18) return this.foe;
    if (this.hostile() && !p.vehicle && G.Game.alive && p.space === c.space && G.U.dist(c.x, c.z, p.x, p.z) < 16) return p;
    // back-up: friendly gang helps the player against attackers
    if ((G.Game.rep[c.faction] || 0) >= 40 && !p.vehicle) {
      for (const [k] of p.aggro) if (k !== c && !k.removed && k.down <= 0 && k.faction !== c.faction && G.U.dist(k.x, k.z, c.x, c.z) < 18) {
        if (!this.helping) { this.helping = true; G.UI.bubble(c, G.U.pick(['I got you!', 'Brass on deck!', 'Hands off our people!', 'Not on our block!']), 1.5); }
        return k;
      }
    }
    // rival gang members fight on sight when close
    if (!G.Game.flags.truce) for (const o of G.Peds.list) if (o.kind === 'gang' && o.faction && o.faction !== c.faction && o.down <= 0 && !o.mission && G.U.dist2(o.x, o.z, c.x, c.z) < 64) { this.foe = o; if (Math.random() < 0.5) G.UI.bubble(c, c.faction === 'leon' ? '¡Fuera de aquí, Brass!' : 'Leones on our block?!', 1.6); return o; }
    this.helping = false;
    return null;
  }
  update(dt) {
    const c = this.c, p = G.player;
    if (c.down > 0) { c.stop(); return; }
    this.t -= dt; this.cool -= dt;
    const t = this.target();
    if (t) {
      if (t === p && !this.shouted) { this.shouted = true; G.UI.bubble(c, G.U.pick(c.faction === 'leon' ? ['¡Órale! Wrong street!', 'You lost, homie?', 'Get him!', 'This is Leones land!'] : ['Wrong block, fam!', 'You done now!', 'Get him!', 'Run it!']), 1.5); }
      G.Combat.fight(c, this, t, dt);
      return;
    }
    c.lockOn = null; G.Combat.release(c);
    this.shouted = false;
    const pd = G.U.dist(c.x, c.z, p.x, p.z);
    if (!this.greeted && pd < 6 && !p.vehicle) {
      const rep = G.Game.rep[c.faction] || 0;
      if (rep >= 30) { this.greeted = true; G.UI.bubble(c, G.U.pick(c.faction === 'brass' ? ['Ayy, ' + G.Game.name + '!', 'What\'s good!', 'Brass love.', 'Dre said you cool.'] : ['Qué onda, ' + G.Game.name + '.', 'Respect.', 'The Don speaks well of you.']), 2); }
      else if (rep <= -10) { this.greeted = true; G.UI.bubble(c, G.U.pick(['Keep walkin\'.', 'I see you.', 'Not welcome here.']), 2); }
    }
    if (this.t <= 0) {
      this.t = G.U.rand(2, 5);
      const a = Math.random() * Math.PI * 2, r = Math.random() * 5;
      this.tx = this.hx + Math.cos(a) * r; this.tz = this.hz + Math.sin(a) * r;
      if (!G.world.grid.freeAt(this.tx, this.tz, 0.5)) { this.tx = this.hx; this.tz = this.hz; }
    }
    const d = c.moveToward(this.tx, this.tz, 1.8);
    if (d < 0.3) c.stop();
  }
};

// Mission enemy: always hostile to the player (and the player's allies)
G.FighterAI = class {
  constructor(c, o = {}) { this.c = c; this.skill = o.skill != null ? o.skill : 0.45; this.slow = o.slow || 1.2; this.aggroR = o.range || 18; this.home = { x: c.x, z: c.z }; this.leash = o.leash || 40; this.idle = !!o.idle; c.team = o.team || c.team || 'enemy'; }
  onHit(x, z, by) { this.idle = false; if (by && by !== G.player) this.foe = by; }
  update(dt) {
    const c = this.c, p = G.player;
    if (c.down > 0) { c.stop(); return; }
    let t = null;
    if (this.foe && !this.foe.removed && this.foe.down <= 0 && G.U.dist(this.foe.x, this.foe.z, c.x, c.z) < 14) t = this.foe;
    if (!t && !this.idle && G.Game.alive && !p.vehicle && p.space === c.space && G.U.dist(p.x, p.z, c.x, c.z) < this.aggroR) t = p;
    if (!t) {
      // allies of the player are fair game too
      for (const o of G.Peds.list) if (o.team === 'player' && o.down <= 0 && !o.ride && G.U.dist2(o.x, o.z, c.x, c.z) < 100) { t = o; break; }
    }
    if (t) { G.Combat.fight(c, this, t, dt); return; }
    c.lockOn = null; G.Combat.release(c);
    if (G.U.dist(c.x, c.z, this.home.x, this.home.z) > 2) c.moveToward(this.home.x, this.home.z, 2.5); else c.stop();
  }
};

// Companion: follows the player on foot, rides along in cars, joins fights
G.AllyAI = class {
  constructor(c, o = {}) { this.c = c; this.skill = o.skill != null ? o.skill : 0.55; this.slow = 1.05; this.follow = o.follow !== false; this.chatT = G.U.rand(8, 14); c.team = 'player'; this.lines = o.lines || null; }
  onHit(x, z, by) { if (by && by !== G.player) this.foe = by; }
  update(dt) {
    const c = this.c, p = G.player;
    if (c.ride) { if (!p.vehicle || p.vehicle !== c.ride) c.unboard(); return; }
    if (c.down > 0) { c.stop(); return; }
    // ride along
    if (this.follow && p.vehicle && !p.vehicle.type.bike && !p.vehicle.wrecked) {
      const v = p.vehicle, d = G.U.dist(v.x, v.z, c.x, c.z);
      if (d < 4.5 && v.speed < 3 && (v.passengers || []).length < (v.type.seats || 3)) { c.board(v); return; }
      if (d < 40) { c.moveToward(v.x, v.z, 7); return; }
    }
    // pick a fight target
    let t = null, bd = 1e9;
    if (this.foe && !this.foe.removed && this.foe.down <= 0 && G.U.dist(this.foe.x, this.foe.z, c.x, c.z) < 14) t = this.foe;
    if (!t) for (const o of G.Peds.list) {
      if (o === c || o.down > 0 || o.removed || o.ride) continue;
      const threat = (o.ai instanceof G.FighterAI) || (o.ai instanceof G.GangAI && o.ai.target && o.ai.hostile()) || (p.aggro.has(o) && o.team !== 'player');
      if (!threat) continue;
      const d = G.U.dist2(o.x, o.z, c.x, c.z);
      if (d < bd && d < 200) { bd = d; t = o; }
    }
    if (t) { G.Combat.fight(c, this, t, dt); return; }
    c.lockOn = null; G.Combat.release(c);
    if (!this.follow) { c.stop(); return; }
    const d = G.U.dist(c.x, c.z, p.x, p.z);
    if (d > 60) { c.place(p.x - 1.5, p.z + 1); return; }
    if (d > 2.6) c.moveToward(p.x - Math.cos(p.face) * 1.6, p.z - Math.sin(p.face) * 1.6, d > 8 ? 7.4 : p.speed > 4 ? 6.5 : 3);
    else c.stop();
    this.chatT -= dt;
    if (this.chatT <= 0 && d < 5 && this.lines) { this.chatT = G.U.rand(14, 24); G.UI.bubble(c, G.U.pick(this.lines), 2.6); }
  }
};

// ---------------- pedestrian manager ----------------
G.Peds = {
  list: [], spawnT: 0, talkT: 0, gangT: 0, reactT: 0,
  PHRASES: ['You hear about the Docks?', 'Rent went up AGAIN.', 'No way!', 'Traffic\'s crazy today.', 'Ha ha ha!', 'Totally.', 'I know, right?', 'Seen my cat?', 'Those Renewal signs are everywhere.', 'My cousin got a job at the port.', 'Westside got the best tacos. Don\'t tell Eastside.', 'You goin\' to the game?'],
  all() { return this.list; },
  add(c) { this.list.push(c); return c; },
  remove(c) { const i = this.list.indexOf(c); if (i >= 0) this.list.splice(i, 1); c.remove(); },
  clear() { this.list.slice().forEach((c) => this.remove(c)); },
  spawnAt(node, app, opts = {}) {
    const p = G.PedAI.pos(node);
    const c = new G.Character(app || G.Sprites.random(), Object.assign({ x: p.x + G.U.rand(-1, 1), z: p.z + G.U.rand(-1, 1), health: 60 }, opts));
    c.ai = new G.PedAI(c, node);
    return this.add(c);
  },
  offscreen(x, z, margin = 1.15) { return !G.Game.onScreen(x, z, margin); },
  update(dt) {
    const p = G.player, px = p.x, pz = p.z, inWorld = G.space === 'world';
    if (inWorld) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = 0.2;
        const dId = G.world.districtAt(px, pz), dens = G.DISTRICTS[dId].ped * G.Game.pedFactor();
        const target = Math.round(28 * dens);
        const ambient = this.list.filter((c) => !c.persist && !c.mission && c.kind === 'ped').length;
        if (ambient < target) this.trySpawn(px, pz);
        for (const c of this.list.slice()) {
          if (c.persist || c.mission) continue;
          const d = G.U.dist(c.x, c.z, px, pz);
          if (d > 110 || (c.ai && c.ai.done && this.offscreen(c.x, c.z, 1.0)) || (c.ai && c.ai.stuckCount > 3 && this.offscreen(c.x, c.z))) this.remove(c);
          else if (c.ai && c.ai.done) { c.sprite.visible = false; this.remove(c); }
        }
        this.gangT -= 0.2;
        if (this.gangT <= 0) { this.gangT = 3; this.spawnGang(px, pz); }
      }
      this.talkT -= dt;
      if (this.talkT <= 0) {
        this.talkT = 0.6;
        const walkers = this.list.filter((c) => c.ai instanceof G.PedAI && c.ai.mode === 'walk' && c.down <= 0 && G.U.dist(c.x, c.z, px, pz) < 50);
        for (let i = 0; i < walkers.length; i++) for (let j = i + 1; j < walkers.length; j++) {
          const a = walkers[i], b = walkers[j];
          if (G.U.dist(a.x, a.z, b.x, b.z) < 2.2 && Math.random() < 0.25) {
            const t = G.U.rand(3, 6);
            [a, b].forEach((c, k) => { c.ai.mode = 'talk'; c.ai.t = t; c.ai.partner = k ? a : b; c.talkT = t; });
            G.UI.bubble(a, G.U.pick(this.PHRASES), 2.2); setTimeout(() => { if (!b.removed) G.UI.bubble(b, G.U.pick(this.PHRASES), 2.2); }, 1300);
          }
        }
      }
      // pedestrians remember the player's reputation in their part of town
      this.reactT -= dt;
      if (this.reactT <= 0 && !p.vehicle) {
        this.reactT = 4;
        const near = this.list.find((c) => c.kind === 'ped' && c.ai instanceof G.PedAI && c.ai.mode === 'walk' && G.U.dist(c.x, c.z, px, pz) < 3.5);
        if (near && Math.random() < 0.45) {
          const fame = G.Game.fame ? G.Game.fame() : 0, heat = G.Game.heat ? G.Game.heat(G.world.districtAt(px, pz)) : 0;
          let line = null;
          if (heat > 40) line = G.U.pick(['That\'s the one from the fight...', 'Don\'t look at them.', 'Keep walking, keep walking.', 'I don\'t want no trouble!']);
          else if (fame > 60) line = G.U.pick(['Yo, that\'s ' + G.Game.name + '!', 'You roll with Dre, right?', 'Can I get a picture?', 'Big things, ' + G.Game.name + '!']);
          else if (fame > 25) line = G.U.pick(['Hey, I seen you around.', 'You new around here?', 'Nice fit.']);
          if (line) { G.UI.bubble(near, line, 2.2); near.faceTo(px, pz); }
        }
      }
      for (const v of G.Vehicles.list) {
        const sp = v.speed; if (sp < 9 || !v.driver) continue;
        if (G.U.dist2(v.x, v.z, px, pz) > 90 * 90) continue;
        const fx = v.vx / sp, fz = v.vz / sp;
        for (const c of this.list) {
          if (!c.ai || !c.ai.flee || c.down > 0) continue;
          const dx = c.x - v.x, dz = c.z - v.z, along = dx * fx + dz * fz;
          if (along < 0 || along > sp * 0.6) continue;
          const lat = Math.abs(-dx * fz + dz * fx);
          if (lat < 2.5) { const side = (-dx * fz + dz * fx) > 0 ? 1 : -1; c.ai.flee(c.x - side * fz * 5 - fx * 2, c.z + side * fx * 5 - fz * 2, 1.2); }
        }
      }
    }
    const chars = inWorld ? this.list : [];
    for (const c of chars) { if (c.ai && c.ai.update) c.ai.update(dt); c.update(dt); }
    if (inWorld) {
      for (const c of chars) this.collideVehicles(c);
      if (!p.vehicle && !p.ghost) this.collideVehicles(p);
      this.separate(chars.filter((c) => !c.ride).concat(p.vehicle || p.ghost ? [] : [p]));
    }
  },
  trySpawn(px, pz) {
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2, r = G.U.rand(38, 75);
      const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      const bx = Math.floor((x / G.T - G.R) / G.P), by = Math.floor((z / G.T - G.R) / G.P);
      if (!G.PedAI.valid(bx, by)) continue;
      const node = { bx, by, c: G.U.randi(0, 3) };
      const np = G.PedAI.pos(node);
      if (!this.offscreen(np.x, np.z, 1.05)) continue;
      const b = G.world.blocks[by * G.NB + bx];
      const doors = b.doors.filter((d) => d.onSide);
      if (doors.length && Math.random() < 0.3) {
        const dr = G.U.pick(doors);
        const sides = { n: [0, 1], e: [1, 2], s: [2, 3], w: [3, 0] }[dr.ring];
        const c = this.spawnAt({ bx, by, c: G.U.pick(sides) });
        c.place(dr.x, dr.z); return;
      }
      this.spawnAt(node); return;
    }
  },
  spawnGang(px, pz) {
    const dId = G.world.districtAt(px, pz), fac = G.Game.territoryOwner(dId);
    if (!fac) return;
    const gangs = this.list.filter((c) => c.kind === 'gang' && !c.mission);
    if (gangs.length >= 6) return;
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2, r = G.U.rand(35, 60);
      const x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r;
      const t = G.world.typeAtW(x, z);
      if (t !== G.TT.SIDE && t !== G.TT.ALLEY && t !== G.TT.LOT && t !== G.TT.DIRT && t !== G.TT.DOCK && t !== G.TT.PARK) continue;
      if (!G.world.grid.freeAt(x, z, 0.6) || !this.offscreen(x, z)) continue;
      if (G.world.districtAt(x, z) !== dId) continue;
      const n = G.U.randi(1, 3);
      for (let i = 0; i < n; i++) {
        const c = this.add(new G.Character(G.Sprites.PRESETS[fac](), { kind: 'gang', faction: fac, x: x + i * 1.2, z: z + G.U.rand(-1, 1), health: 90 }));
        c.ai = new G.GangAI(c, c.x, c.z);
      }
      return;
    }
  },
  // spawn a scripted fighter (missions, ambushes)
  fighter(app, x, z, o = {}) {
    const c = this.add(new G.Character(app, Object.assign({ kind: o.kind || 'gang', x, z, mission: true, health: o.health || 90 }, o)));
    c.ai = new G.FighterAI(c, o);
    return c;
  },
  ally(app, x, z, o = {}) {
    const c = this.add(new G.Character(app, Object.assign({ kind: 'ally', x, z, mission: true, persist: true, health: o.health || 140, team: 'player' }, o)));
    c.ai = new G.AllyAI(c, o);
    return c;
  },
  disturb(x, z, r, t = 4) {
    for (const c of this.list) {
      if (!c.ai || !c.ai.flee) continue;
      if (G.U.dist2(c.x, c.z, x, z) < r * r) c.ai.flee(x, z, t * G.U.rand(0.8, 1.3));
    }
  },
  witnesses(x, z, r) { return this.list.filter((c) => c.kind === 'ped' && c.down <= 0 && G.U.dist2(c.x, c.z, x, z) < r * r).length; },
  collideVehicles(c) {
    if (c.vehicle || c.ride || c.space !== 'world') return;
    for (const v of G.Vehicles.list) {
      if (G.U.dist2(v.x, v.z, c.x, c.z) > 36) continue;
      for (const q of v.circles()) {
        const dx = c.x - q.x, dz = c.z - q.z, d = Math.hypot(dx, dz), rs = q.r + c.r;
        if (d >= rs || d < 1e-4) continue;
        const nx = dx / d, nz = dz / d, sp = v.speed;
        c.x += nx * (rs - d); c.z += nz * (rs - d);
        if (sp > 5 && c.down <= 0 && c.dodgeT <= 0.08) {
          const dmg = c === G.player ? sp * 1.6 : sp * 2.5;
          c.knockDown(c === G.player ? 1.4 : G.U.rand(3, 5), q.x - v.vx, q.z - v.vz, dmg);
          c.vx += v.vx * 0.6; c.vz += v.vz * 0.6;
          G.Audio.play('punch'); G.FX.burst('dust', c.x, 0.5, c.z, 3);
          if (c !== G.player) { v.vx *= 0.93; v.vz *= 0.93; }
          G.Events.emit('runOver', c, v);
          if (c === G.player && c.health <= 0) G.Game.wasted();
        }
        break;
      }
    }
  },
  separate(chars) {
    for (let i = 0; i < chars.length; i++) for (let j = i + 1; j < chars.length; j++) {
      const a = chars[i], b = chars[j];
      if (a.down > 0 || b.down > 0) continue;
      const dx = a.x - b.x, dz = a.z - b.z, d2 = dx * dx + dz * dz;
      if (d2 > 0.81 || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), p = (0.9 - d) / 2;
      a.x += dx / d * p; a.z += dz / d * p; b.x -= dx / d * p; b.z -= dz / d * p;
    }
  },
};
