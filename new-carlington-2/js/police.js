'use strict';
// ============================================================
// Police & the six-level wanted system; pursuit AI (also used by
// rival gang chasers and street racers)
// ============================================================
G.PursuitDriver = class {
  constructor(v, o = {}) { this.v = v; this.o = o; this.revT = 0; this.stuckT = 0; this.wait = false; this.arrived = false; }
  update(dt) {
    const v = this.v, c = v.ctl;
    if (v.wrecked || !v.driver || v.driver === G.player) { c.thr = 0; c.steer = 0; return; }
    if (this.wait) { c.thr = 0; c.hb = true; c.steer = 0; return; }
    const tg = this.o.target(); if (!tg) { c.thr = 0; c.hb = true; return; }
    const d = G.U.dist(v.x, v.z, tg.x, tg.z);
    let px = tg.x, pz = tg.z;
    const direct = d < 34 && G.world.grid.los(v.x, v.z, tg.x, tg.z);
    if (direct) { const k = Math.min(0.6, d / 30); px += (tg.vx || 0) * k; pz += (tg.vz || 0) * k; }
    else { const f = G.Nav.get(this.o.field || 'pursuit', tg.x, tg.z, 'drive', this.o.static ? 1e9 : 0.4); const n = G.Nav.next(f, v.x, v.z, 3); px = n.x; pz = n.z; }
    const da = Math.atan2(pz - v.z, px - v.x), diff = G.U.wrap(da - v.a), fs = v.fwdSpeed();
    let steer = G.U.clamp(diff * 2.6, -1, 1), thr = 1, hb = false;
    if (Math.abs(diff) > 1.3 && fs > 14) { thr = -0.5; hb = Math.abs(diff) > 1.9; }
    else if (Math.abs(diff) > 0.8 && fs > 24) thr = 0.2;
    if (Math.abs(diff) > 2.3 && d < 14 && fs < 5) { thr = -1; steer = -steer; }
    this.arrived = false;
    if (this.o.stopNear && d < this.o.stopNear) { thr = fs > 0.5 ? -1 : 0; hb = true; this.arrived = true; }
    if (this.o.avoid) { // steer around vehicles that are not our target
      const ca = Math.cos(v.a), sa = Math.sin(v.a), look = 5 + Math.max(0, fs) * 0.45;
      for (const o of G.Vehicles.list) {
        if (o === v) continue;
        const dx = o.x - v.x, dz = o.z - v.z; if (dx * dx + dz * dz > (look + 6) * (look + 6)) continue;
        const along = dx * ca + dz * sa; if (along <= 0 || along > look + o.type.len / 2) continue;
        const lat = -dx * sa + dz * ca;
        if (Math.abs(lat) < (v.type.wid + o.type.wid) / 2 + 0.6) { steer = G.U.clamp(steer + (lat > 0 ? -0.9 : 0.9), -1, 1); thr = Math.min(thr, fs > 12 ? -0.3 : 0.6); break; }
      }
    }
    const cap = this.o.speedCap ? this.o.speedCap() : 0;
    if (cap && fs > cap) thr = Math.min(thr, 0);
    if (this.revT > 0) { this.revT -= dt; thr = -1; steer = -steer; hb = false; }
    else if (thr > 0.5 && Math.abs(fs) < 1.2) { this.stuckT += dt; if (this.stuckT > 1.2) { this.stuckT = 0; this.revT = 0.9; } }
    else this.stuckT = 0;
    c.thr = thr; c.steer = steer; c.hb = hb;
  }
};

G.FootCopAI = class {
  constructor(c, car) { this.c = c; this.car = car; this.shoutT = G.U.rand(0, 2); }
  onHit() { }
  update(dt) {
    const c = this.c, p = G.player, P = G.Police;
    if (c.down > 0) { c.stop(); return; }
    this.shoutT -= dt;
    if (P.level <= 0) { // leave the scene
      if (this.car && !this.car.wrecked && !this.car.removed) { if (c.moveToward(this.car.x, this.car.z, 4) < 2.5) this.board(); }
      else { c.moveDir(Math.cos(c.face), Math.sin(c.face), 2); }
      return;
    }
    const tgt = p.vehicle || p, d = G.U.dist(c.x, c.z, tgt.x, tgt.z);
    if (p.vehicle && this.car && !this.car.wrecked && !this.car.removed && this.car !== p.vehicle && (d > 14 || p.vehicle.speed > 8)) {
      if (c.moveToward(this.car.x, this.car.z, 7.5) < 2.6) this.board();
      return;
    }
    if (d < 30 && G.world.grid.los(c.x, c.z, tgt.x, tgt.z)) c.moveToward(tgt.x, tgt.z, 7.6);
    else { const f = G.Nav.get('copfoot', tgt.x, tgt.z, 'walk'); const n = G.Nav.next(f, c.x, c.z, 2); c.moveToward(n.x, n.z, 7.6); }
    if (this.shoutT <= 0 && d < 18) { this.shoutT = G.U.rand(3, 6); G.UI.bubble(c, G.U.pick(['FREEZE!', 'STOP! POLICE!', 'HANDS UP!', 'YOU\'RE UNDER ARREST!']), 1.5); }
    if (c.aggro.has(p) && !p.vehicle && d < 6) { this.skill = 0.5; G.Combat.fight(c, this, p, dt); }
    if (!p.vehicle && d < 1.4 && p.down <= 0) P.bustT += dt * 2;
    if (p.vehicle && p.vehicle.speed < 2.5 && d < p.vehicle.type.len / 2 + 1.6) P.bustT += dt * 1.4;
  }
  board() {
    const car = this.car; if (car && car.crew) { car.crew = car.crew.filter((x) => x !== this.c); if (!car.crew.length && car.ai) car.ai.wait = false; }
    G.Police.foot = G.Police.foot.filter((x) => x !== this.c); G.Peds.remove(this.c);
  }
};

G.Police = {
  wanted: 0, unseen: 0, seen: false, lastX: 0, lastZ: 0, units: [], foot: [], spawnT: 0, reports: [], disguised: false, lastVeh: 0,
  roadblocks: [], rbT: 10, bustT: 0, boxT: 0, flash: 0, heli: null,
  TARGET: [{ c: 0, f: 0, s: 0 }, { c: 0, f: 2, s: 0 }, { c: 2, f: 2, s: 0 }, { c: 3, f: 2, s: 0 }, { c: 3, f: 3, s: 1 }, { c: 4, f: 3, s: 2 }, { c: 5, f: 4, s: 2 }],
  get level() { return Math.min(6, Math.floor(this.wanted)); },
  add(amt, minLvl = 1) {
    const before = this.level, p = G.player;
    if (G.Game.cheatNoWanted) return;
    this.wanted = Math.min(6.99, Math.max(this.wanted + amt, minLvl));
    if (before < 1 && this.wanted >= 1) { const t = p.vehicle || p; this.lastX = t.x; this.lastZ = t.z; this.unseen = 0; this.lastVeh = p.vehicle ? p.vehicle.id : 0; }
    if (this.level > before) { G.Audio.play('wanted'); this.flash = 2; this.unseen = 0; G.Events.emit('wantedUp', this.level); }
  },
  setMin(l) { if (this.wanted < l) this.add(0, l); },
  copNear(x, z, r) {
    for (const v of G.Vehicles.list) if (v.type.police && v.driver && !v.wrecked && v.driver !== G.player && G.U.dist2(v.x, v.z, x, z) < r * r && G.world.grid.los(v.x, v.z, x, z)) return true;
    for (const c of G.Peds.list) if (c.kind === 'cop' && c.down <= 0 && G.U.dist2(c.x, c.z, x, z) < r * r && G.world.grid.los(c.x, c.z, x, z)) return true;
    return false;
  },
  crime(kind, x, z) {
    const C = { theft: [1, true], carjack: [1, true], hitPed: [0.5, true], punch: [0.35, true], punchCop: [1.2, false], hitCop: [1.2, false], ramCop: [0.3, false], copCar: [1.5, false], robbery: [2.2, false, 2], alarm: [1.5, false, 2], breakin: [1, false, 1], gang: [0.4, true] };
    const [amt, wit, min] = C[kind] || [0.5, true];
    if (G.space !== 'world' && kind !== 'robbery' && kind !== 'alarm') return;
    const sees = G.space === 'world' && this.copNear(x, z, 34);
    if (!wit || sees) this.add(amt, min || 1);
    else {
      const w = G.Peds.witnesses(x, z, 20);
      if (w > 0 && Math.random() < 0.55) { this.reports.push({ t: 2.5, amt, min: min || 1 }); G.UI.msg('A witness is calling the cops!', '#ffcc33', 2); }
    }
  },
  clear(hard) {
    this.wanted = 0; this.unseen = 0; this.reports = []; this.bustT = 0; this.boxT = 0;
    this.units.forEach((v) => { if (v.removed) return; v.siren = false; v.persist = false; v.policeUnit = false; if (hard) G.Vehicles.remove(v); else if (v.driver && !v.wrecked && v.driver !== G.player) { v.ai = new G.TrafficDriver(v, 0, 0, 0); v.ai.reroute(); } });
    this.units = [];
    if (hard) { this.foot.forEach((c) => G.Peds.remove(c)); this.foot = []; this.roadblocks.forEach((rb) => this.removeRoadblock(rb, true)); this.roadblocks = []; this.heliRemove(); if (G.Audio.heli) G.Audio.heli(0); }
  },
  target(unit) {
    const p = G.player, t = p.vehicle || p, P = this;
    if (P.seen) {
      // intercept units aim for where the suspect is heading
      if (unit.role === 'intercept' && p.vehicle && p.vehicle.speed > 10 && G.U.dist(unit.x, unit.z, t.x, t.z) > 25) return { x: t.x + t.vx * 2.5, z: t.z + t.vz * 2.5, vx: 0, vz: 0 };
      return { x: t.x, z: t.z, vx: t.vx || 0, vz: t.vz || 0 };
    }
    if (G.U.dist(unit.x, unit.z, P.lastX, P.lastZ) < 10 || unit.searchPt) {
      if (!unit.searchPt || unit.searchT < G.simTime || G.U.dist(unit.x, unit.z, unit.searchPt.x, unit.searchPt.z) < 8) {
        const sp = G.Traffic.roadSpawn(P.lastX, P.lastZ, 10, 45, false);
        unit.searchPt = sp ? { x: sp.x, z: sp.z } : { x: P.lastX, z: P.lastZ }; unit.searchT = G.simTime + 7;
      }
      return { x: unit.searchPt.x, z: unit.searchPt.z };
    }
    return { x: P.lastX, z: P.lastZ };
  },
  makeUnit(v) {
    v.policeUnit = true; v.persist = true; v.siren = true; v.parked = false;
    if (!v.driver || !v.driver.npc) v.driver = { npc: true, cop: true, app: G.Sprites.PRESETS.cop() };
    v.ai = new G.PursuitDriver(v, { target: () => this.target(v), field: this.seen ? 'pursuit' : 'search', stopNear: 0, speedCap: () => (this.level <= 2 ? 34 : 0) });
    v.crew = []; v.deployT = 0;
    if (!this.units.includes(v)) this.units.push(v);
  },
  spawnCar(lvl, swat) {
    const p = G.player, t = p.vehicle || p;
    const sp = G.Traffic.roadSpawn(t.x, t.z, 65, 110);
    if (!sp) return;
    const type = swat ? (lvl >= 6 && Math.random() < 0.6 ? 'taskSUV' : 'swat') : lvl >= 5 && Math.random() < 0.5 ? 'interceptor' : 'police';
    const v = new G.Vehicle(type, null, sp.x, sp.z, sp.a);
    this.makeUnit(v);
    v.role = this.units.filter((u) => u.role === 'intercept').length < Math.floor(lvl / 2) ? 'intercept' : 'chase';
    if (type === 'taskSUV') v.driver.app = G.Sprites.PRESETS.task();
    v.vx = Math.cos(sp.a) * 12; v.vz = Math.sin(sp.a) * 12;
  },
  spawnFoot(x, z, car) {
    const c = G.Peds.add(new G.Character(G.Sprites.PRESETS[car && car.type.swat ? 'swat' : car && car.typeId === 'taskSUV' ? 'task' : 'cop'](), { kind: 'cop', x, z, persist: true, team: 'cop', health: car && (car.type.swat || car.typeId === 'taskSUV') ? 140 : 100 }));
    c.ai = new G.FootCopAI(c, car || null);
    this.foot.push(c);
    return c;
  },
  spawnFootNear() {
    const p = G.player;
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * Math.PI * 2, r = G.U.rand(30, 45);
      const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
      if (!G.world.grid.freeAt(x, z, 0.6) || G.Game.onScreen(x, z, 1.05)) continue;
      return this.spawnFoot(x, z, null);
    }
  },
  // police helicopter with a searchlight (wanted level 5+)
  heliSpawn() {
    const p = G.player, g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.6, 1.9), new THREE.MeshPhongMaterial({ color: 0x1d2747, shininess: 60 })); g.add(body);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 1.6), new THREE.MeshPhongMaterial({ color: 0x223a5a, shininess: 120 })); nose.position.set(2.4, -0.1, 0); g.add(nose);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(4, 0.4, 0.4), body.material); tail.position.set(-3.8, 0.3, 0); g.add(tail);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 0.15), body.material); fin.position.set(-5.6, 0.8, 0); g.add(fin);
    const rotor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.08, 0.5), new THREE.MeshBasicMaterial({ color: 0x111111 })); rotor.position.y = 1.1; g.add(rotor);
    const rotor2 = rotor.clone(); rotor2.rotation.y = Math.PI / 2; g.add(rotor2);
    const skid = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.15, 2.2), new THREE.MeshLambertMaterial({ color: 0x222222 })); skid.position.y = -1.1; g.add(skid);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff2020 })); beacon.position.set(-1, 0.9, 0); g.add(beacon);
    const light = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ map: G.Tex.glow(), color: 0xdfeaff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    light.rotation.x = -Math.PI / 2;
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })); shadow.rotation.x = -Math.PI / 2;
    G.scene.add(g); G.scene.add(light); G.scene.add(shadow);
    this.heli = { g, rotor, rotor2, beacon, light, shadow, x: p.x - 120, z: p.z - 120, a: 0, lx: p.x, lz: p.z };
    G.UI.msg('Police helicopter inbound!', '#5a8aff', 2.5);
  },
  heliRemove() { const h = this.heli; if (!h) return; G.scene.remove(h.g); G.scene.remove(h.light); G.scene.remove(h.shadow); this.heli = null; },
  heliUpdate(dt) {
    const h = this.heli, p = G.player, t = p.vehicle || p, lvl = this.level;
    const leaving = lvl < 5 || G.space !== 'world';
    const tx = leaving ? h.x + Math.cos(h.a) * 100 : this.seen ? t.x : this.lastX, tz = leaving ? h.z + Math.sin(h.a) * 100 : this.seen ? t.z : this.lastZ;
    const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz);
    const sp = Math.min(32, d * 0.9);
    if (d > 0.5) { h.a = G.U.angLerp(h.a, Math.atan2(dz, dx), Math.min(1, dt * 1.5)); h.x += dx / d * sp * dt; h.z += dz / d * sp * dt; }
    h.g.position.set(h.x - 6, G.hAt(h.x, h.z) + 26 + Math.sin(G.simTime * 1.3) * 0.6, h.z - 6); h.g.rotation.y = -h.a; h.g.rotation.z = -Math.min(0.25, sp * 0.008);
    h.rotor.rotation.y += dt * 40; h.rotor2.rotation.y += dt * 40;
    h.beacon.visible = Math.floor(G.simTime * 2) % 2 === 0;
    // searchlight sweeps toward the suspect
    const sx = this.seen ? t.x : this.lastX + Math.cos(G.simTime * 0.9) * 14, sz = this.seen ? t.z : this.lastZ + Math.sin(G.simTime * 1.1) * 14;
    h.lx = G.U.lerp(h.lx, sx, Math.min(1, dt * 2)); h.lz = G.U.lerp(h.lz, sz, Math.min(1, dt * 2));
    h.light.position.set(h.lx, 0.3 + G.hAt(h.lx, h.lz), h.lz); h.light.material.opacity = 0.25 + (G.nightF || 0) * 0.5;
    h.shadow.position.set(h.x + 6, 0.3 + G.hAt(h.x + 6, h.z + 6), h.z + 6);
    if (!leaving && G.U.dist(h.lx, h.lz, t.x, t.z) < 8) this.heliSees = true;
    if (G.U.dist(h.x, h.z, p.x, p.z) < 160) G.Audio.heli && G.Audio.heli(1 - G.U.dist(h.x, h.z, p.x, p.z) / 160); else G.Audio.heli && G.Audio.heli(0);
    if (leaving && G.U.dist(h.x, h.z, p.x, p.z) > 220) { this.heliRemove(); G.Audio.heli && G.Audio.heli(0); }
  },
  removeRoadblock(rb, now) {
    rb.cars.forEach((v) => { if (!v.removed && v !== G.player.vehicle) G.Vehicles.remove(v); });
    rb.cops.forEach((c) => { if (!c.removed) { G.Peds.remove(c); } this.foot = this.foot.filter((x) => x !== c); });
  },
  roadblock() {
    const p = G.player, v = p.vehicle; if (!v || v.speed < 10) return;
    const sp = v.speed, ax = v.x + v.vx / sp * 90, az = v.z + v.vz / sp * 90, T = G.T, P = G.P;
    const ix = G.U.clamp(Math.round((ax / T - G.R / 2) / P), 0, G.NB), iy = G.U.clamp(Math.round((az / T - G.R / 2) / P), 0, G.NB);
    const cx = G.icx(ix), cz = G.icx(iy);
    if (G.Game.onScreen(cx, cz, 1.2)) return;
    let best = -1, bd = -2;
    for (let d = 0; d < 4; d++) {
      if (!G.Traffic.segValid(ix, iy, d)) continue;
      const dot = (G.DX[d] * (v.x - cx) + G.DZ[d] * (v.z - cz)) / (G.U.dist(v.x, v.z, cx, cz) || 1);
      if (dot > bd) { bd = dot; best = d; }
    }
    if (best < 0) return;
    const dx = G.DX[best], dz = G.DZ[best], rx = G.DX[(best + 1) % 4], rz = G.DZ[(best + 1) % 4];
    const rb = { cars: [], cops: [], x: cx, z: cz };
    [-1, 1].forEach((s) => {
      const x = cx + dx * (G.EDGE + 1.6 * T) + rx * s * G.LANE * 1.1, z = cz + dz * (G.EDGE + 1.6 * T) + rz * s * G.LANE * 1.1;
      const car = new G.Vehicle('police', null, x, z, Math.atan2(rz, rx) + (s > 0 ? Math.PI : 0));
      car.siren = true; car.persist = true; car.parked = true; car.driver = null; rb.cars.push(car);
      const c = this.spawnFoot(x + dx * 3, z + dz * 3, null); rb.cops.push(c);
    });
    this.roadblocks.push(rb);
    G.UI.msg('Police roadblock ahead!', '#5a8aff', 2);
  },
  update(dt) {
    const p = G.player, inWorld = G.space === 'world';
    if (this.flash > 0) this.flash -= dt;
    this.reports = this.reports.filter((r) => { r.t -= dt; if (r.t <= 0) { this.add(r.amt, r.min); return false; } return true; });
    this.units = this.units.filter((v) => !v.removed && !v.wrecked && v.driver !== G.player);
    this.foot = this.foot.filter((c) => !c.removed);
    const lvl = this.level;
    // roadblock cleanup
    this.roadblocks = this.roadblocks.filter((rb) => {
      const d = G.U.dist(rb.x, rb.z, p.x, p.z);
      if ((d > 170 || lvl < 4) && !G.Game.onScreen(rb.x, rb.z, 1.2)) { this.removeRoadblock(rb); return false; }
      return true;
    });
    this.heliSees = false;
    if (this.heli) this.heliUpdate(dt);
    if (lvl <= 0) {
      this.seen = false; this.bustT = 0;
      if (this.units.length) this.clear(false);
      this.foot.forEach((c) => { if (!G.Game.onScreen(c.x, c.z, 1.2) && G.U.dist(c.x, c.z, p.x, p.z) > 40) { G.Peds.remove(c); } });
      G.Audio.siren(0);
      return;
    }
    const t = p.vehicle || p;
    // visibility
    this.seen = false;
    if (inWorld) {
      const R = this.disguised ? 13 : 38;
      for (const v of G.Vehicles.list) {
        if (!v.type.police || !v.driver || v.wrecked || v.driver === G.player) continue;
        const d2 = G.U.dist2(v.x, v.z, t.x, t.z);
        if (d2 > R * R) continue;
        if (!G.world.grid.los(v.x, v.z, t.x, t.z)) continue;
        this.seen = true;
        if (!v.policeUnit) this.makeUnit(v);
      }
      if (!this.seen) for (const c of this.foot) { if (c.down <= 0 && G.U.dist2(c.x, c.z, t.x, t.z) < R * R && G.world.grid.los(c.x, c.z, t.x, t.z)) { this.seen = true; break; } }
      if (!this.seen && this.heliSees) this.seen = true;
    }
    if (this.seen) {
      this.unseen = 0; this.lastX = t.x; this.lastZ = t.z; this.disguised = false; this.lastVeh = p.vehicle ? p.vehicle.id : 0;
      if (lvl >= 2) this.wanted = Math.min(6.99, this.wanted + dt * 0.011);
    } else {
      this.unseen += dt * (inWorld ? 1 : 0.6);
      if ((p.vehicle ? p.vehicle.id : 0) !== this.lastVeh && !this.disguised) { this.disguised = true; if (inWorld) G.UI.msg('New ride - the cops lost your description.', '#9fd8ff', 2); }
      const need = (7 + lvl * 2.6) * (lvl >= 6 ? 1.4 : 1);
      if (this.unseen > need) {
        this.wanted = lvl - 1; this.unseen = 0;
        if (this.wanted <= 0) { this.wanted = 0; G.UI.msg('You lost the cops!', '#7aff7a', 2.5); G.Audio.play('ok'); }
        else G.UI.msg('Wanted level reduced', '#9fd8ff', 1.5);
      }
    }
    if (!inWorld) { G.Audio.siren(0); return; }
    // dispatch
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 1.6;
      const tg = this.TARGET[lvl];
      const cars = this.units.filter((v) => !v.type.swat).length, swats = this.units.filter((v) => v.type.swat).length;
      if (cars < tg.c) this.spawnCar(lvl, false);
      else if (swats < tg.s) this.spawnCar(lvl, true);
      if (this.foot.filter((c) => !c.ai.car).length < tg.f && !p.vehicle) this.spawnFootNear();
      // far units reposition
      this.units.forEach((v) => { if (G.U.dist(v.x, v.z, t.x, t.z) > 190 && !G.Game.onScreen(v.x, v.z, 1.2)) { G.Vehicles.remove(v); } });
      this.foot.forEach((c) => { if (G.U.dist(c.x, c.z, p.x, p.z) > 120 && !G.Game.onScreen(c.x, c.z, 1.2)) G.Peds.remove(c); });
    }
    // deploy officers from cars when the player is on foot
    for (const v of this.units) {
      if (!v.ai || v.ai.constructor !== G.PursuitDriver) continue;
      v.ai.o.field = this.seen ? 'pursuit' : 'search' + v.id;
      const d = G.U.dist(v.x, v.z, t.x, t.z);
      v.ai.o.stopNear = !p.vehicle ? 9 : 0;
      if (!p.vehicle && d < 12 && v.speed < 3 && !v.crew.length && v.deployT < G.simTime) {
        v.deployT = G.simTime + 12; v.ai.wait = true;
        const ca = Math.cos(v.a), sa = Math.sin(v.a), n = v.type.swat ? 3 : 2;
        for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; const c = this.spawnFoot(v.x - sa * s * 2, v.z + ca * s * 2 - (i > 1 ? 1 : 0), v); v.crew.push(c); }
      }
      if (v.crew.length && v.crew.every((c) => c.removed || c.down > 0) && p.vehicle && d > 25) { v.crew = []; v.ai.wait = false; }
    }
    // roadblocks
    if (lvl >= 4) { this.rbT -= dt; if (this.rbT <= 0) { this.rbT = lvl >= 6 ? 14 : lvl >= 5 ? 20 : 28; if (this.roadblocks.length < (lvl >= 6 ? 3 : 2)) this.roadblock(); } }
    if (lvl >= 5 && !this.heli) this.heliSpawn();
    // boxed in?
    if (p.vehicle && p.vehicle.speed < 2) {
      const pv = p.vehicle;
      const boxed = this.units.some((v) => G.U.dist(v.x, v.z, pv.x, pv.z) < (v.type.len + pv.type.len) / 2 + 0.8);
      if (boxed) this.boxT += dt; else this.boxT = Math.max(0, this.boxT - dt);
      if (this.boxT > 3) this.bustT = 99;
    } else this.boxT = Math.max(0, this.boxT - dt * 2);
    this.bustT = Math.max(0, this.bustT - dt * 0.8);
    if (this.bustT > 1.4 && G.Game.alive) { this.bustT = 0; G.Game.busted(); }
    // siren
    let nd = 999; for (const v of this.units) nd = Math.min(nd, G.U.dist(v.x, v.z, p.x, p.z));
    G.Audio.siren(nd < 90 ? 1 - nd / 90 : 0);
  },
};
