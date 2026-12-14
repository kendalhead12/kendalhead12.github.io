'use strict';
// ============================================================
// Traffic: lane-following AI drivers, traffic lights, parked cars
// ============================================================
G.TrafficDriver = class {
  constructor(v, ix, iy, dir, frac = 0) {
    this.v = v; this.cruise = G.U.rand(12, 18) * (v.type.max > 40 ? 1.15 : 1) * (v.type.max < 28 ? 0.85 : 1);
    this.lane = G.R >= 4 ? G.LANE * (Math.random() < 0.5 ? 0.5 : 1.5) : G.LANE; this.path = []; this.pi = 0; this.mode = 'lane'; this.honkT = 0; this.stuckT = 0; this.revT = 0; this.ignoreT = 0; this.blockT = 0; this.lostT = 0;
    this.setSegment(ix, iy, dir, frac);
  }
  setSegment(ix, iy, dir, frac = 0) {
    const T = G.T, dx = G.DX[dir], dz = G.DZ[dir], rx = G.DX[(dir + 1) % 4], rz = G.DZ[(dir + 1) % 4];
    this.fx = ix; this.fy = iy; this.dir = dir; this.tx = ix + dx; this.ty = iy + dz;
    const ax = G.icx(ix), az = G.icx(iy), bx = G.icx(this.tx), bz = G.icx(this.ty);
    const L = this.v.type.len;
    const E = G.EDGE, LN = this.lane || G.LANE;
    const sx = ax + dx * E + rx * LN, sz = az + dz * E + rz * LN;
    const ex = bx - dx * (E + T + L / 2 + 0.3) + rx * LN, ez = bz - dz * (E + T + L / 2 + 0.3) + rz * LN;
    this.stopPt = { x: ex, z: ez };
    const len = Math.hypot(ex - sx, ez - sz), n = Math.max(2, Math.round(len / 8));
    this.path = [];
    for (let i = 1; i <= n; i++) { const f = i / n; if (f < frac) continue; this.path.push({ x: sx + (ex - sx) * f, z: sz + (ez - sz) * f }); }
    this.pi = 0; this.mode = 'lane';
  }
  lanePoint(frac) { const p = this.path, s = this.path[0], e = this.stopPt; return { x: G.U.lerp(s.x, e.x, frac), z: G.U.lerp(s.z, e.z, frac) }; }
  buildTurn() {
    const T = G.T, d = this.dir, opts = [];
    [[d, 0.5], [(d + 1) % 4, 0.25], [(d + 3) % 4, 0.25]].forEach(([nd, w]) => { if (G.Traffic.segValid(this.tx, this.ty, nd)) opts.push([nd, w]); });
    let nd = (d + 2) % 4;
    if (opts.length) { let r = Math.random() * opts.reduce((a, o) => a + o[1], 0); nd = opts[0][0]; for (const o of opts) { r -= o[1]; if (r <= 0) { nd = o[0]; break; } } }
    const Bx = G.icx(this.tx), Bz = G.icx(this.ty);
    const dx = G.DX[d], dz = G.DZ[d], rx = G.DX[(d + 1) % 4], rz = G.DZ[(d + 1) % 4];
    const d2x = G.DX[nd], d2z = G.DZ[nd], r2x = G.DX[(nd + 1) % 4], r2z = G.DZ[(nd + 1) % 4];
    const sx = this.stopPt.x, sz = this.stopPt.z;
    const E = G.EDGE, LN = this.lane || G.LANE;
    const ex = Bx + d2x * (E + T) + r2x * LN, ez = Bz + d2z * (E + T) + r2z * LN;
    let cx, cz;
    if (nd === d) { cx = (sx + ex) / 2; cz = (sz + ez) / 2; }
    else if (nd === (d + 2) % 4) { cx = Bx + dx * E * 1.2; cz = Bz + dz * E * 1.2; }
    else { const k = (r2x * dx + r2z * dz) * LN; cx = Bx + dx * k + rx * LN; cz = Bz + dz * k + rz * LN; }
    this.path = [];
    for (let i = 1; i <= 5; i++) { const t = i / 5, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t; this.path.push({ x: a * sx + b * cx + c * ex, z: a * sz + b * cz + c * ez }); }
    this.pi = 0; this.mode = 'turn'; this.nextDir = nd; this.turning = nd !== d;
  }
  reroute() {
    const v = this.v, T = G.T, P = G.P, NB = G.NB;
    const tx = Math.floor(v.x / T), ty = Math.floor(v.z / T), mx = ((tx % P) + P) % P, my = ((ty % P) + P) % P;
    const hx = Math.cos(v.a), hz = Math.sin(v.a);
    const clampI = (i) => G.U.clamp(i, 0, NB);
    let ix, iy, dir;
    if (my < G.R && mx >= G.R) { iy = clampI(Math.floor(ty / P)); dir = hx >= 0 ? 0 : 2; ix = dir === 0 ? Math.floor(tx / P) : Math.floor(tx / P) + 1; }
    else if (mx < G.R && my >= G.R) { ix = clampI(Math.floor(tx / P)); dir = hz >= 0 ? 1 : 3; iy = dir === 1 ? Math.floor(ty / P) : Math.floor(ty / P) + 1; }
    else {
      ix = clampI(Math.round((v.x / T - G.R / 2) / P)); iy = clampI(Math.round((v.z / T - G.R / 2) / P));
      dir = Math.abs(hx) > Math.abs(hz) ? (hx > 0 ? 0 : 2) : (hz > 0 ? 1 : 3);
    }
    ix = clampI(ix); iy = clampI(iy);
    if (!G.Traffic.segValid(ix, iy, dir)) { const alt = [0, 1, 2, 3].filter((d) => G.Traffic.segValid(ix, iy, d)); if (!alt.length) return; dir = G.U.pick(alt); }
    this.setSegment(ix, iy, dir, 0);
  }
  obstacle() {
    const v = this.v, ca = Math.cos(v.a), sa = Math.sin(v.a), fs = Math.max(0, v.fwdSpeed());
    const look = 6 + fs * 0.9;
    let gap = 999, blocker = null;
    for (const o of G.Vehicles.list) {
      if (o === v) continue;
      const dx = o.x - v.x, dz = o.z - v.z;
      if (dx * dx + dz * dz > (look + 8) * (look + 8)) continue;
      const along = dx * ca + dz * sa; if (along <= 0) continue;
      const lat = Math.abs(-dx * sa + dz * ca);
      if (lat < (v.type.wid + o.type.wid) / 2 + 0.4) { const g = along - (v.type.len + o.type.len) / 2; if (g < gap) { gap = g; blocker = o; } }
    }
    const chars = G.Peds.list.concat(G.player && !G.player.vehicle && !G.player.ghost ? [G.player] : []);
    for (const c of chars) {
      const dx = c.x - v.x, dz = c.z - v.z;
      if (dx * dx + dz * dz > look * look) continue;
      const along = dx * ca + dz * sa; if (along <= 0) continue;
      const lat = Math.abs(-dx * sa + dz * ca);
      if (lat < v.type.wid / 2 + 0.9) { const g = along - v.type.len / 2 - 0.6; if (g < gap) { gap = g; blocker = c; } }
    }
    return { gap, blocker };
  }
  update(dt) {
    const v = this.v;
    if (v.wrecked || !v.driver || v.driver === G.player) { v.ctl.thr = 0; v.ctl.steer = 0; return; }
    const fs = v.fwdSpeed();
    let tgt = this.path[this.pi];
    while (tgt && G.U.dist(v.x, v.z, tgt.x, tgt.z) < 3.2 + Math.abs(fs) * 0.12) { this.pi++; tgt = this.path[this.pi]; }
    let desired = this.cruise;
    if (!tgt) {
      if (this.mode === 'lane') {
        const ph = G.Traffic.phase(this.tx, this.ty)[this.dir % 2 === 0 ? 'ew' : 'ns'];
        if (ph === 'g' || this.committed) { this.committed = false; this.buildTurn(); }
        else { desired = 0; }
      } else { this.setSegment(this.tx, this.ty, this.nextDir, 0); }
      tgt = this.path[this.pi] || this.stopPt;
    }
    // approaching a red light
    if (this.mode === 'lane') {
      const ds = G.U.dist(v.x, v.z, this.stopPt.x, this.stopPt.z);
      if (ds < 20) {
        const ph = G.Traffic.phase(this.tx, this.ty)[this.dir % 2 === 0 ? 'ew' : 'ns'];
        if (ph === 'r' || (ph === 'y' && ds > 7)) desired = Math.min(desired, Math.max(0, ds - 0.6) * 0.9);
        else if (ph === 'y' && ds <= 7) this.committed = true;
      }
    } else if (this.turning) desired = Math.min(desired, 8.5);
    // obstacles
    if (this.ignoreT > 0) this.ignoreT -= dt;
    else {
      const ob = this.obstacle();
      if (ob.gap < 999) {
        desired = Math.min(desired, Math.max(0, ob.gap - 1.6) * 1.5);
        if (ob.gap < 3 && Math.abs(fs) < 1) {
          this.blockT += dt;
          const isPlayer = ob.blocker === G.player || ob.blocker === G.player.vehicle;
          if (isPlayer) {
            this.honkT -= dt;
            if (this.blockT > 1.2 && this.honkT <= 0) {
              this.honkT = G.U.rand(1.8, 3.2);
              const d = G.U.dist(v.x, v.z, G.player.x, G.player.z);
              if (d < 50) { G.Audio.play('honk', 1 - d / 50); if (Math.random() < 0.4) G.UI.bubbleAt(v.x, v.z, G.U.pick(['HONK!', 'MOVE IT!', 'COME ON!', 'BEEP BEEP!']), 1.2); }
            }
          } else if (this.blockT > 5) { this.ignoreT = 1.6; this.blockT = 0; }
        } else this.blockT = 0;
      } else this.blockT = 0;
    }
    // steering toward target
    const da = Math.atan2(tgt.z - v.z, tgt.x - v.x), diff = G.U.wrap(da - v.a);
    let steer = G.U.clamp(diff * 2.4, -1, 1), thr;
    if (fs < desired - 0.5) thr = G.U.clamp((desired - fs) * 0.35, 0.3, 1);
    else if (fs > desired + 1.0) thr = fs > 0.4 ? -G.U.clamp((fs - desired) * 0.2, 0.25, 1) : 0;
    else thr = 0.05;
    if (Math.abs(diff) > 1.2 && fs > 8) thr = -0.4;
    let hb = false;
    if (desired < 0.3 && Math.abs(fs) < 0.6) { thr = 0; hb = true; }
    // stuck recovery
    if (this.revT > 0) { this.revT -= dt; thr = -0.7; steer = -steer; hb = false; }
    else if (desired > 3 && Math.abs(fs) < 0.6) { this.stuckT += dt; if (this.stuckT > 2.5) { this.revT = 1.1; this.stuckT = 0; this.stuckCount = (this.stuckCount || 0) + 1; } }
    else this.stuckT = 0;
    v.ctl.thr = thr; v.ctl.steer = steer; v.ctl.hb = hb;
    // lost?
    if (G.U.dist(v.x, v.z, tgt.x, tgt.z) > 24) { this.lostT += dt; if (this.lostT > 1.0) { this.lostT = 0; this.reroute(); } } else this.lostT = 0;
  }
};

G.Traffic = {
  spawnT: 0, parkT: 0, lightT: 0,
  phase(ix, iy) {
    const off = ((ix * 7 + iy * 13) % 20), t = ((G.simTime || 0) + off) % 20;
    if (t < 8) return { ew: 'g', ns: 'r' }; if (t < 10) return { ew: 'y', ns: 'r' }; if (t < 18) return { ew: 'r', ns: 'g' }; return { ew: 'r', ns: 'y' };
  },
  docksInt(ix, iy) { return ix >= 7 && iy >= 8; },
  segValid(ix, iy, dir) {
    const tx = ix + G.DX[dir], ty = iy + G.DZ[dir];
    if (tx < 0 || ty < 0 || tx > G.NB || ty > G.NB || ix < 0 || iy < 0 || ix > G.NB || iy > G.NB) return false;
    if (G.world.docksLocked && (this.docksInt(ix, iy) || this.docksInt(tx, ty))) return false;
    return true;
  },
  MIX: [
    { sedan: 33, muscle: 12, suv: 12, pickup: 10, van: 8, bike: 8, taxi: 5, lowrider: 4, sports: 8 },
    { sedan: 35, suv: 15, pickup: 12, van: 10, taxi: 10, muscle: 8, bike: 5, sports: 5 },
    { sedan: 40, van: 12, taxi: 12, muscle: 10, pickup: 10, bike: 8, lowrider: 8 },
    { sedan: 25, taxi: 22, sports: 15, limo: 8, suv: 15, van: 8, bike: 7 },
    { lowrider: 18, pickup: 22, truck: 15, van: 15, muscle: 12, chopper: 8, sedan: 10 },
    { truck: 45, van: 30, pickup: 25 },
  ],
  pickType(d, kind) {
    if (kind === 'police') return 'police';
    if (kind === 'rich') return G.U.pick(['sports', 'limo', 'sports', 'suv']);
    if (kind === 'truck') return G.U.pick(['truck', 'van', 'pickup']);
    const mix = this.MIX[d]; let r = Math.random() * 100;
    for (const k in mix) { r -= mix[k]; if (r <= 0) return k; }
    return 'sedan';
  },
  roadSpawn(px, pz, minD, maxD, needOff = true) {
    const T = G.T, P = G.P, NB = G.NB;
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2, r = G.U.rand(minD, maxD);
      const x0 = px + Math.cos(a) * r, z0 = pz + Math.sin(a) * r;
      const ix = G.U.clamp(Math.round((x0 / T - G.R / 2) / P), 0, NB), iy = G.U.clamp(Math.round((z0 / T - G.R / 2) / P), 0, NB);
      const dirs = [0, 1, 2, 3].filter((d) => this.segValid(ix, iy, d));
      if (!dirs.length) continue;
      const dir = G.U.pick(dirs), frac = G.U.rand(0.15, 0.85);
      const dx = G.DX[dir], dz = G.DZ[dir], rx = G.DX[(dir + 1) % 4], rz = G.DZ[(dir + 1) % 4];
      const len = (P - G.R - 2) * T;
      const x = G.icx(ix) + dx * (G.EDGE + len * frac) + rx * G.LANE, z = G.icx(iy) + dz * (G.EDGE + len * frac) + rz * G.LANE;
      const d = G.U.dist(x, z, px, pz);
      if (d < minD || d > maxD * 1.2) continue;
      if (needOff && G.Game.onScreen(x, z, 1.15)) continue;
      if (G.Vehicles.list.some((v) => G.U.dist2(v.x, v.z, x, z) < 100)) continue;
      return { ix, iy, dir, frac, x, z, a: Math.atan2(dz, dx) };
    }
    return null;
  },
  spawnCar(sp, typeId, drv) {
    const v = new G.Vehicle(typeId, null, sp.x, sp.z, sp.a);
    v.parked = false; v.locked = false;
    const dd = G.world.districtAt(sp.x, sp.z);
    const gangRide = (typeId === 'lowrider' || typeId === 'chopper') ? 'leon' : (dd === 0 && typeId === 'muscle' && Math.random() < 0.5) ? 'brass' : null;
    v.driver = drv || { npc: true, app: gangRide ? G.Sprites.PRESETS[gangRide]() : G.Sprites.random(), faction: gangRide };
    if (gangRide === 'brass') v.setColor(G.U.pick(['#1f8a45', '#2a6a3a', '#121212']));
    v.ai = new G.TrafficDriver(v, sp.ix, sp.iy, sp.dir, sp.frac);
    const s = v.ai.cruise * 0.7; v.vx = Math.cos(sp.a) * s; v.vz = Math.sin(sp.a) * s;
    if (v.type.bike) v.setRider(G.Sprites.create(v.driver.app));
    return v;
  },
  update(dt) {
    this.lightT -= dt;
    if (this.lightT <= 0) { this.lightT = 0.25; G.world.updateLights((ix, iy) => this.phase(ix, iy)); }
    if (G.space !== 'world') return;
    const p = G.player, px = p.x, pz = p.z;
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = 0.3;
      const d = G.world.districtAt(px, pz);
      const target = Math.round(20 * G.DISTRICTS[d].traffic * G.Game.trafficFactor());
      const ambient = G.Vehicles.list.filter((v) => v.ai instanceof G.TrafficDriver && !v.mission).length;
      if (ambient < target) {
        const sp = this.roadSpawn(px, pz, 55, 115);
        if (sp) {
          const dd = G.world.districtAt(sp.x, sp.z);
          const type = Math.random() < 0.08 ? 'police' : this.pickType(dd);
          const v = this.spawnCar(sp, type);
          if (type === 'police') v.driver = { npc: true, cop: true, app: G.Sprites.PRESETS.cop() };
        }
      }
      for (const v of G.Vehicles.list.slice()) {
        if (v.mission || v.owned || v === p.vehicle || v.persist) continue;
        const dist = G.U.dist(v.x, v.z, px, pz);
        if ((dist > 150 || (v.wrecked && dist > 90) || (v.ai && v.ai.stuckCount > 4 && dist > 60)) && !G.Game.onScreen(v.x, v.z, 1.1)) {
          if (v.spot) v.spot.vehicle = null;
          G.Vehicles.remove(v);
        }
      }
    }
    this.parkT -= dt;
    if (this.parkT <= 0) {
      this.parkT = 0.5;
      const now = G.simTime;
      for (const s of G.world.spots) {
        const d = G.U.dist(s.x, s.z, px, pz);
        if (s.vehicle) {
          if (s.vehicle.removed) s.vehicle = null;
          else if (G.U.dist(s.vehicle.x, s.vehicle.z, s.x, s.z) > 4) { s.vehicle.spot = null; s.vehicle = null; s.cool = now + 90; }
          continue;
        }
        if (d > 100 || d < 30 || s.cool > now) continue;
        if (G.world.docksLocked && G.world.districtAt(s.x, s.z) === 5) continue;
        if (G.Game.onScreen(s.x, s.z, 1.1)) continue;
        if (Math.random() > s.prob) { s.cool = now + 40; continue; }
        if (G.Vehicles.list.some((v) => G.U.dist2(v.x, v.z, s.x, s.z) < 9)) { s.cool = now + 20; continue; }
        const type = this.pickType(s.district, s.kind);
        if (type === 'bike' && Math.random() < 0.5) continue;
        const v = new G.Vehicle(type, null, s.x, s.z, s.a);
        v.parked = true; v.spot = s; s.vehicle = v;
        v.locked = type === 'police' ? false : Math.random() < (v.type.value > 2000 ? 0.7 : 0.25);
        if (type === 'bike') v.locked = false;
      }
    }
  },
};
