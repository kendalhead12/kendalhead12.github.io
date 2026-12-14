'use strict';
// ============================================================
// Vehicles: types, low-poly 3D models with pixel textures,
// arcade physics with weight transfer, damage, tuning
// ============================================================
(function () {
  const base = { hgt: 0.75, grip: 9, brake: 30, mass: 1.2, seats: 3, taper: 0.72 };
  const T = (o) => Object.assign({}, base, o);
  G.VTYPES = {
    sedan: T({ name: 'Corvan', cls: 'Sedan', len: 4.4, wid: 2.1, cab: [2.2, -0.25, 0.65], accel: 15, max: 33, turn: 2.4, hp: 100, value: 700, colors: ['#8a2b2b', '#2b4f8a', '#3a6b3a', '#c9c2b0', '#5a5a5a', '#7a5a2a', '#2a2a2a', '#b8b8b8', '#6a2b6a'] }),
    sports: T({ name: 'Vortex GT', cls: 'Sports', len: 4.5, wid: 2.1, hgt: 0.6, cab: [1.8, -0.3, 0.5], taper: 0.6, accel: 26, max: 50, turn: 2.8, brake: 36, grip: 11, mass: 1.0, hp: 75, value: 2600, seats: 1, spoiler: true, colors: ['#d81e1e', '#f2c12b', '#1e6fd8', '#f2f2f2', '#121212', '#ff7a1a'] }),
    muscle: T({ name: 'Stallion', cls: 'Muscle', len: 4.8, wid: 2.2, hgt: 0.7, cab: [1.9, -0.45, 0.58], taper: 0.68, accel: 23, max: 46, turn: 2.3, brake: 30, grip: 9, mass: 1.35, hp: 120, value: 2000, scoop: true, stripes: '#f2f2f2', colors: ['#d81e1e', '#1e3a8a', '#121212', '#f2c12b', '#e06a1a'] }),
    suv: T({ name: 'Grizzly', cls: 'SUV', len: 4.9, wid: 2.3, hgt: 1.0, cab: [3.2, -0.3, 0.85], taper: 0.88, accel: 14, max: 36, turn: 2.1, brake: 28, grip: 8.5, mass: 1.9, hp: 170, value: 1500, seats: 4, colors: ['#2a2a2a', '#f2f2f2', '#3a4a5a', '#5a3a2a', '#2a4a2a'] }),
    lowrider: T({ name: 'Bajito', cls: 'Lowrider', len: 5.2, wid: 2.2, hgt: 0.55, cab: [2.4, -0.3, 0.6], taper: 0.8, accel: 13, max: 34, turn: 2.2, brake: 26, mass: 1.6, hp: 120, value: 1800, hydraulics: true, chrome: true, colors: ['#7a1f2b', '#3a1a5a', '#1a4a6a', '#c9a03a', '#0a6a5a'] }),
    van: T({ name: 'Haulmark', cls: 'Van', len: 5.0, wid: 2.4, hgt: 0.9, cab: [4.0, -0.35, 1.1], taper: 0.95, accel: 10, max: 28, turn: 2.0, brake: 24, grip: 8, mass: 1.9, hp: 150, value: 600, seats: 4, colors: ['#e6e6e0', '#3a5a8a', '#8a8a80', '#5a3a2a'] }),
    pickup: T({ name: 'Dustrunner', cls: 'Pickup', len: 4.8, wid: 2.2, hgt: 0.8, cab: [1.6, 0.55, 0.7], taper: 0.85, bed: true, accel: 13, max: 32, turn: 2.2, brake: 26, grip: 8.5, mass: 1.5, hp: 130, value: 850, colors: ['#8a3a2a', '#3a4a3a', '#c9b28a', '#2a3a5a'] }),
    taxi: T({ name: 'Metro Cab', cls: 'Sedan', len: 4.4, wid: 2.1, cab: [2.2, -0.25, 0.65], accel: 15, max: 34, turn: 2.4, hp: 100, value: 650, taxi: true, colors: ['#f2c12b'] }),
    police: T({ name: 'Patrol Cruiser', cls: 'Police', len: 4.6, wid: 2.2, cab: [2.2, -0.25, 0.65], accel: 22, max: 45, turn: 2.6, brake: 34, grip: 10, mass: 1.4, hp: 160, value: 0, police: true, colors: ['#f2f2f2'] }),
    truck: T({ name: 'Boxer Freight', cls: 'Truck', len: 7.2, wid: 2.6, hgt: 0.9, cab: [1.8, 2.5, 1.3], taper: 0.95, cargo: [5.0, -0.9, 2.3], accel: 8, max: 25, turn: 1.6, brake: 20, grip: 8, mass: 3.0, hp: 230, value: 1300, seats: 1, colors: ['#2a5a8a', '#8a2a2a', '#e6e6e0', '#3a6a3a'] }),
    limo: T({ name: 'Regent', cls: 'Luxury', len: 7.0, wid: 2.2, cab: [4.6, -0.4, 0.65], accel: 12, max: 38, turn: 1.7, brake: 26, mass: 2.0, hp: 170, value: 3200, colors: ['#141414', '#f2f2f2'] }),
    bike: T({ name: 'Zipper 500', cls: 'Motorcycle', len: 2.2, wid: 0.9, hgt: 0.55, cab: null, accel: 30, max: 47, turn: 3.4, brake: 34, grip: 11, mass: 0.5, hp: 55, value: 1100, seats: 0, bike: true, colors: ['#d81e1e', '#1e1e1e', '#1e6fd8', '#2bd12b'] }),
    chopper: T({ name: 'Leon Chopper', cls: 'Motorcycle', len: 2.6, wid: 0.9, hgt: 0.5, cab: null, accel: 26, max: 44, turn: 3.0, brake: 30, grip: 10, mass: 0.6, hp: 65, value: 1300, seats: 0, bike: true, chrome: true, colors: ['#7a1f2b', '#111111'] }),
    swat: T({ name: 'Enforcer', cls: 'Police', len: 5.4, wid: 2.5, hgt: 1.0, cab: [4.2, -0.4, 1.2], taper: 0.95, accel: 16, max: 38, turn: 1.9, brake: 28, mass: 3.0, hp: 400, value: 0, police: true, swat: true, colors: ['#22262c'] }),
    interceptor: T({ name: 'Interceptor', cls: 'Police', len: 4.6, wid: 2.1, hgt: 0.6, cab: [1.9, -0.3, 0.5], taper: 0.6, accel: 30, max: 54, turn: 2.8, brake: 38, grip: 11, mass: 1.3, hp: 170, value: 0, police: true, spoiler: true, colors: ['#121212'] }),
    taskSUV: T({ name: 'Task Force Grizzly', cls: 'SUV', len: 5.0, wid: 2.3, hgt: 1.0, cab: [3.2, -0.3, 0.85], taper: 0.88, accel: 20, max: 44, turn: 2.2, brake: 32, grip: 9.5, mass: 2.2, hp: 260, value: 0, police: true, unmarked: true, colors: ['#0e0f12'] }),
    emerald: T({ name: '"The Emerald"', cls: 'Muscle', len: 4.9, wid: 2.2, hgt: 0.7, cab: [1.9, -0.45, 0.58], taper: 0.68, accel: 27, max: 52, turn: 2.45, brake: 34, grip: 10, mass: 1.35, hp: 170, value: 6000, scoop: true, stripes: '#e8c547', colors: ['#1f8a45'] }),
  };

  // ---------- material cache ----------
  const matCache = {};
  const X = () => G.Tex;
  function canv(w, h, fn) { const c = X().canvas(w, h); fn(c.getContext('2d')); const t = X().tex(c, false); t.minFilter = THREE.LinearFilter; return t; }
  function dmgMarks(ctx, w, h, lvl, rng) {
    if (!lvl) return;
    for (let i = 0; i < lvl * lvl * 6; i++) { ctx.fillStyle = rng() < 0.5 ? 'rgba(20,20,20,0.55)' : 'rgba(150,150,150,0.5)'; ctx.fillRect((rng() * w) | 0, (rng() * h) | 0, 1 + (rng() * 3 | 0), 1); }
    if (lvl >= 2) for (let i = 0; i < lvl * 2; i++) { ctx.fillStyle = 'rgba(90,60,40,0.6)'; ctx.fillRect((rng() * w) | 0, (rng() * h) | 0, 2, 2); }
  }
  function buildMats(id, color, dmg, tint) {
    const key = id + color + dmg + (tint || 0);
    if (matCache[key]) return matCache[key];
    const t = G.VTYPES[id], S = X().shade, M = X().mix, rng = G.U.rng(key.length * 97 + dmg * 13);
    const wreck = dmg >= 4;
    const col = wreck ? '#2b2724' : dmg >= 3 ? M(color, '#3a3530', 0.35) : color;
    const stripe = !wreck && t.stripes;
    const side = canv(32, 12, (c) => {
      c.fillStyle = col; c.fillRect(0, 0, 32, 12);
      c.fillStyle = S(col, 1.25); c.fillRect(0, 0, 32, 1); c.fillStyle = S(col, 1.1); c.fillRect(0, 1, 32, 1);
      c.fillStyle = S(col, 0.82); c.fillRect(0, 5, 32, 1); // character line
      c.fillStyle = S(col, 0.65); c.fillRect(0, 9, 32, 3);
      c.fillStyle = S(col, 0.55); c.fillRect(15, 1, 1, 8); c.fillRect(t.len > 5 ? 22 : 24, 1, 1, 8);
      c.fillStyle = S(col, 1.4); c.fillRect(11, 3, 2, 1); c.fillRect(19, 3, 2, 1); // handles
      if (t.chrome) { c.fillStyle = '#e8e8e0'; c.fillRect(0, 7, 32, 1); }
      if (stripe) { c.fillStyle = t.stripes; c.fillRect(0, 6, 32, 1); }
      if (t.taxi) { for (let x = 0; x < 32; x += 4) { c.fillStyle = x % 8 ? '#111' : '#f2f2f2'; c.fillRect(x, 6, 4, 2); } }
      if (t.police && !t.swat && !t.unmarked) { c.fillStyle = '#1b2a5a'; c.fillRect(0, 4, 32, 4); c.fillStyle = '#f2f2f2'; X().drawText(c, 'NCPD', 8, 5, '#f2f2f2'); c.fillStyle = '#e8c547'; c.fillRect(0, 8, 32, 1); }
      if (t.swat) { c.fillStyle = '#e8e8e8'; X().drawText(c, 'SWAT', 9, 4, '#e8e8e8'); }
      // wheel arches
      c.fillStyle = '#121212'; c.fillRect(3, 8, 7, 4); c.fillRect(22, 8, 7, 4); c.fillRect(4, 7, 5, 1); c.fillRect(23, 7, 5, 1);
      dmgMarks(c, 32, 12, dmg, rng);
    });
    const front = canv(16, 12, (c) => {
      c.fillStyle = col; c.fillRect(0, 0, 16, 12); c.fillStyle = S(col, 1.2); c.fillRect(0, 0, 16, 1);
      c.fillStyle = t.chrome ? '#d8d8d0' : '#1a1a1a'; c.fillRect(4, 5, 8, 4); c.fillStyle = t.chrome ? '#9a9a92' : '#333'; for (let x = 5; x < 12; x += 2) c.fillRect(x, 5, 1, 4);
      c.fillStyle = wreck ? '#333' : '#fff6c8'; c.fillRect(0, 4, 3, 3); c.fillRect(13, 4, 3, 3); c.fillStyle = wreck ? '#222' : '#ffffff'; c.fillRect(1, 4, 1, 1); c.fillRect(14, 4, 1, 1);
      c.fillStyle = '#2a2a2a'; c.fillRect(0, 10, 16, 2); dmgMarks(c, 16, 12, dmg, rng);
    });
    const back = canv(16, 12, (c) => {
      c.fillStyle = col; c.fillRect(0, 0, 16, 12); c.fillStyle = S(col, 1.2); c.fillRect(0, 0, 16, 1);
      c.fillStyle = wreck ? '#333' : '#d02020'; c.fillRect(0, 3, 3, 3); c.fillRect(13, 3, 3, 3); c.fillStyle = wreck ? '#333' : '#ff7a5a'; c.fillRect(1, 3, 1, 1); c.fillRect(14, 3, 1, 1);
      c.fillStyle = '#e8e4d0'; c.fillRect(5, 6, 6, 3); c.fillStyle = '#2a3a6a'; c.fillRect(6, 7, 4, 1);
      c.fillStyle = '#2a2a2a'; c.fillRect(0, 10, 16, 2); c.fillStyle = '#777'; c.fillRect(12, 10, 2, 1); dmgMarks(c, 16, 12, dmg, rng);
    });
    const top = canv(64, 32, (c) => {
      c.fillStyle = col; c.fillRect(0, 0, 64, 32);
      // panel shading: crowned hood, side highlight
      c.fillStyle = S(col, 1.18); c.fillRect(0, 4, 64, 2); c.fillStyle = S(col, 0.82); c.fillRect(0, 26, 64, 2);
      c.fillStyle = S(col, 1.08); c.fillRect(0, 12, 64, 8);
      c.fillStyle = S(col, 0.75); c.fillRect(0, 0, 64, 2); c.fillRect(0, 30, 64, 2); c.fillRect(0, 0, 2, 32); c.fillRect(62, 0, 2, 32);
      c.fillStyle = S(col, 0.88); c.fillRect(50, 8, 10, 1); c.fillRect(50, 23, 10, 1);
      if (stripe) { c.fillStyle = t.stripes; c.fillRect(0, 12, 64, 3); c.fillRect(0, 17, 64, 3); }
      if (t.bed) { c.fillStyle = '#2a2622'; c.fillRect(2, 4, 26, 24); c.fillStyle = '#3a342e'; for (let x = 4; x < 28; x += 5) c.fillRect(x, 5, 2, 22); }
      if (t.police && !t.swat && !wreck && !t.unmarked) { c.fillStyle = '#141414'; c.fillRect(44, 0, 20, 32); c.fillRect(0, 0, 12, 32); }
      if (t.taxi) { c.fillStyle = '#111'; for (let x = 0; x < 64; x += 8) c.fillRect(x, 14, 4, 4); }
      if (t.bike) { c.fillStyle = '#222'; c.fillRect(0, 12, 64, 8); c.fillStyle = col; c.fillRect(30, 8, 18, 16); c.fillStyle = S(col, 1.3); c.fillRect(32, 10, 10, 2); }
      dmgMarks(c, 64, 32, dmg, rng);
    });
    const glassC = wreck ? '#141414' : tint ? '#0c0e12' : '#1e2c3e';
    const glass = canv(16, 16, (c) => {
      c.fillStyle = S(col, 0.8); c.fillRect(0, 0, 16, 16); c.fillStyle = glassC; c.fillRect(1, 1, 14, 14);
      c.fillStyle = tint ? '#2a2e36' : '#5a7a9a'; c.fillRect(1, 1, 5, 1); c.fillRect(2, 2, 3, 1); c.fillStyle = 'rgba(255,255,255,0.12)'; for (let k = 0; k < 8; k++) c.fillRect(4 + k, 3 + k, 2, 1);
      if (dmg >= 2) { c.fillStyle = '#c8d8e8'; c.fillRect(5, 4, 1, 6); c.fillRect(6, 8, 4, 1); c.fillRect(8, 5, 1, 3); }
    });
    const roof = canv(32, 32, (c) => {
      c.fillStyle = col; c.fillRect(0, 0, 32, 32); c.fillStyle = S(col, 1.15); c.fillRect(4, 4, 18, 2); c.fillStyle = S(col, 0.8); c.fillRect(0, 28, 32, 4);
      c.fillStyle = glassC; c.fillRect(25, 2, 7, 28); c.fillRect(0, 4, 4, 24);
      c.fillStyle = '#4a6a8a'; c.fillRect(26, 4, 1, 8);
      if (stripe) { c.fillStyle = t.stripes; c.fillRect(4, 12, 21, 3); c.fillRect(4, 17, 21, 3); }
      if (t.police && !wreck && !t.unmarked) { c.fillStyle = '#f2f2f2'; c.fillRect(8, 10, 12, 12); X().drawText(c, '27', 10, 13, '#1b2a5a'); }
      if (dmg >= 2) { c.fillStyle = '#c8d8e8'; c.fillRect(27, 12, 1, 6); c.fillRect(28, 18, 1, 4); }
      dmgMarks(c, 32, 32, dmg, rng);
    });
    const P = (m, shine = 70) => new THREE.MeshPhongMaterial({ map: m, shininess: wreck ? 2 : shine, specular: wreck ? 0x050505 : 0x555555 });
    const sideM = P(side), glassM = P(glass, 110), roofM = P(roof);
    const out = {
      body: [P(front), P(back), P(top), sideM, sideM, sideM],
      cab: [glassM, glassM, roofM, roofM, glassM, glassM],
    };
    if (t.cargo) {
      const cargo = canv(32, 16, (c) => { c.fillStyle = wreck ? '#2b2724' : '#e8e6de'; c.fillRect(0, 0, 32, 16); c.fillStyle = S(color, 1); c.fillRect(0, 10, 32, 3); c.fillStyle = '#9a9890'; c.fillRect(0, 0, 32, 1); for (let x = 0; x < 32; x += 8) c.fillRect(x, 0, 1, 16); dmgMarks(c, 32, 16, dmg, rng); });
      const ctop = canv(32, 32, (c) => { c.fillStyle = wreck ? '#2b2724' : '#d8d6ce'; c.fillRect(0, 0, 32, 32); c.fillStyle = '#b8b6ae'; for (let x = 0; x < 32; x += 6) c.fillRect(x, 0, 1, 32); dmgMarks(c, 32, 32, dmg, rng); });
      const cm = P(cargo, 20); out.cargo = [cm, cm, P(ctop, 10), cm, cm, cm];
    }
    return (matCache[key] = out);
  }

  const geoCache = {};
  function box(w, h, d) { const k = w + ',' + h + ',' + d; return geoCache[k] || (geoCache[k] = new THREE.BoxGeometry(w, h, d)); }
  function cabGeo(l, h, w, taper) {
    const k = 'cab' + l + h + w + taper; if (geoCache[k]) return geoCache[k];
    const g = new THREE.BoxGeometry(l, h, w), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * taper); p.setZ(i, p.getZ(i) * 0.94); }
    g.computeVertexNormals();
    return (geoCache[k] = g);
  }
  function wheelGeo(t) {
    const k = 'wh' + t.len + t.wid + !!t.bike; if (geoCache[k]) return geoCache[k];
    const r = t.bike ? 0.38 : 0.42, wx = t.len / 2 - (t.bike ? 0.35 : 0.85), wz = t.wid / 2 - (t.bike ? 0.45 : 0.12);
    const pos = t.bike ? [[wx, 0], [-wx, 0]] : [[wx, wz], [wx, -wz], [-wx, wz], [-wx, -wz]];
    const tires = [], rims = [];
    pos.forEach(([x, z]) => {
      const g = new THREE.CylinderGeometry(r, r, t.bike ? 0.2 : 0.34, 12); g.rotateX(Math.PI / 2); g.translate(x, r, z); tires.push(g);
      const h = new THREE.CylinderGeometry(r * 0.58, r * 0.58, t.bike ? 0.22 : 0.36, 8); h.rotateX(Math.PI / 2); h.translate(x, r, z); rims.push(h);
    });
    return (geoCache[k] = { tire: G.mergeGeos(tires), rim: G.mergeGeos(rims) });
  }
  const wheelMat = new THREE.MeshLambertMaterial({ color: 0x141414 });
  const rimMats = {};
  const rimMat = (c) => rimMats[c] || (rimMats[c] = new THREE.MeshPhongMaterial({ color: new THREE.Color(c), shininess: 90, specular: 0x999999 }));
  const flash = { redOn: new THREE.MeshBasicMaterial({ color: 0xff2020 }), redOff: new THREE.MeshLambertMaterial({ color: 0x5a1010 }), blueOn: new THREE.MeshBasicMaterial({ color: 0x2a5aff }), blueOff: new THREE.MeshLambertMaterial({ color: 0x101a5a }) };
  const taxiMat = new THREE.MeshLambertMaterial({ color: 0xf2f2f2, emissive: 0xffe08a, emissiveIntensity: 0.3 });
  G.headMat = null; G.tailMat = null; G.brakeMat = null;

  G.Vehicle = class {
    constructor(typeId, color, x, z, a) {
      this.typeId = typeId; this.type = G.VTYPES[typeId];
      this.color = color || G.U.pick(this.type.colors);
      this.x = x; this.z = z; this.a = a || 0; this.vx = 0; this.vz = 0; this.yawRate = 0;
      this.health = this.type.hp; this.dmg = 0; this.wrecked = false; this.burn = 0;
      this.driver = null; this.ai = null; this.parked = true; this.locked = false; this.owned = false; this.mission = false; this.passengers = [];
      this.ctl = { thr: 0, steer: 0, hb: false };
      this.siren = false; this.slip = 0; this.neon = null; this.id = ++G.Vehicle.seq; this.age = 0;
      this.tune = { engine: 0, armor: 0, rims: this.type.chrome ? '#e8e8e0' : '#8a8e94', tint: 0 };
      this.roll = 0; this.pitch = 0; this.hop = 0;
      this._circ = [];
      const n = this.type.bike ? 2 : Math.max(2, Math.round(this.type.len / this.type.wid));
      for (let i = 0; i < n; i++) this._circ.push({ x: 0, z: 0, r: this.type.wid / 2, o: 0 });
      const r = this.type.wid / 2, span = this.type.len / 2 - r;
      this._circ.forEach((c, i) => { c.o = n === 1 ? 0 : -span + (2 * span) * i / (n - 1); if (this.type.bike) c.r = 0.55; });
      this.build();
      G.Vehicles.add(this);
    }
    get speed() { return Math.hypot(this.vx, this.vz); }
    fwdSpeed() { return this.vx * Math.cos(this.a) + this.vz * Math.sin(this.a); }
    build() {
      const t = this.type, g = new THREE.Group(), shell = new THREE.Group();
      const m = buildMats(this.typeId, this.color, 0, this.tune.tint);
      const clear = 0.35;
      this.body = new THREE.Mesh(box(t.len, t.hgt, t.wid), m.body); this.body.position.y = clear + t.hgt / 2; this.body.castShadow = true; shell.add(this.body);
      if (t.cab) {
        this.cab = new THREE.Mesh(cabGeo(t.cab[0], t.cab[2], t.wid * 0.9, t.taper), m.cab);
        this.cab.position.set(t.cab[1], clear + t.hgt + t.cab[2] / 2, 0); this.cab.castShadow = true; shell.add(this.cab);
      }
      if (t.cargo) { this.cargo = new THREE.Mesh(box(t.cargo[0], t.cargo[2], t.wid), m.cargo); this.cargo.position.set(t.cargo[1], clear + t.hgt + t.cargo[2] / 2, 0); this.cargo.castShadow = true; shell.add(this.cargo); }
      if (t.spoiler) { const s = new THREE.Mesh(box(0.4, 0.12, t.wid), m.body[1]); s.position.set(-t.len / 2 + 0.3, clear + t.hgt + 0.4, 0); shell.add(s); [-1, 1].forEach((k) => { const p = new THREE.Mesh(box(0.15, 0.35, 0.1), m.body[1]); p.position.set(-t.len / 2 + 0.3, clear + t.hgt + 0.18, k * t.wid * 0.35); shell.add(p); }); }
      if (t.scoop) { const s = new THREE.Mesh(box(0.9, 0.22, 0.7), m.body[2]); s.position.set(t.len * 0.22, clear + t.hgt + 0.11, 0); shell.add(s); }
      const wg = wheelGeo(t);
      g.add(new THREE.Mesh(wg.tire, wheelMat));
      this.rims = new THREE.Mesh(wg.rim, rimMat(this.tune.rims)); g.add(this.rims);
      if (t.police && t.cab && !t.unmarked) {
        const y = clear + t.hgt + t.cab[2] + 0.12;
        this.lr = new THREE.Mesh(box(0.5, 0.25, t.wid * 0.4), flash.redOff); this.lr.position.set(t.cab[1], y, -t.wid * 0.22); shell.add(this.lr);
        this.lb = new THREE.Mesh(box(0.5, 0.25, t.wid * 0.4), flash.blueOff); this.lb.position.set(t.cab[1], y, t.wid * 0.22); shell.add(this.lb);
      } else if (t.unmarked) {
        const y = clear + t.hgt - 0.1;
        this.lr = new THREE.Mesh(box(0.1, 0.2, 0.5), flash.redOff); this.lr.position.set(t.len / 2 + 0.02, y, -0.5); shell.add(this.lr);
        this.lb = new THREE.Mesh(box(0.1, 0.2, 0.5), flash.blueOff); this.lb.position.set(t.len / 2 + 0.02, y, 0.5); shell.add(this.lb);
      }
      if (t.taxi) { const s = new THREE.Mesh(box(0.5, 0.35, 1.1), taxiMat); s.position.set(t.cab[1], clear + t.hgt + t.cab[2] + 0.17, 0); shell.add(s); }
      g.add(shell); this.shell = shell;
      // light pools: headlights forward, tail/brake lights behind
      if (!G.headMat) {
        G.headMat = new THREE.MeshBasicMaterial({ map: G.Tex.glow(), color: 0xfff0b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
        G.tailMat = new THREE.MeshBasicMaterial({ map: G.Tex.glow(), color: 0xff2a1a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
        G.brakeMat = new THREE.MeshBasicMaterial({ map: G.Tex.glow(), color: 0xff2a1a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
      }
      this.head = new THREE.Mesh(G.Vehicle.headGeo || (G.Vehicle.headGeo = new THREE.PlaneGeometry(10, 7)), G.headMat);
      this.head.rotation.x = -Math.PI / 2; this.head.position.set(t.len / 2 + 4.5, 0.1, 0); this.head.visible = false; g.add(this.head);
      this.tail = new THREE.Mesh(G.Vehicle.tailGeo || (G.Vehicle.tailGeo = new THREE.PlaneGeometry(2.6, 3.4)), G.tailMat);
      this.tail.rotation.x = -Math.PI / 2; this.tail.position.set(-t.len / 2 - 0.8, 0.11, 0); this.tail.visible = false; g.add(this.tail);
      this.mesh = g; G.scene.add(g); this.syncMesh();
    }
    setNeon(color) {
      this.neon = color;
      if (this.neonMesh) { this.mesh.remove(this.neonMesh); this.neonMesh = null; }
      if (!color) return;
      const m = new THREE.MeshBasicMaterial({ map: G.Tex.glow(), color: new THREE.Color(color), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      this.neonMesh = new THREE.Mesh(new THREE.PlaneGeometry(this.type.len + 3, this.type.wid + 3), m);
      this.neonMesh.rotation.x = -Math.PI / 2; this.neonMesh.position.y = 0.12; this.mesh.add(this.neonMesh);
    }
    setColor(color) { this.color = color; this.applyMats(); }
    setTune(o) { Object.assign(this.tune, o); if (this.rims) this.rims.material = rimMat(this.tune.rims); this.applyMats(); }
    applyMats() {
      const m = buildMats(this.typeId, this.color, this.wrecked ? 4 : this.dmg, this.tune.tint);
      this.body.material = m.body; if (this.cab) this.cab.material = m.cab; if (this.cargo) this.cargo.material = m.cargo;
      this.body.scale.y = 1 - Math.min(this.dmg, 3) * 0.07; this.body.position.y = 0.35 + this.type.hgt * this.body.scale.y / 2;
    }
    syncMesh() {
      const ca = Math.cos(this.a), sa = Math.sin(this.a), hl = this.type.len * 0.4, hw = this.type.wid * 0.45;
      const hf = G.hAt(this.x + ca * hl, this.z + sa * hl), hb = G.hAt(this.x - ca * hl, this.z - sa * hl);
      const hr = G.hAt(this.x - sa * hw, this.z + ca * hw), hL = G.hAt(this.x + sa * hw, this.z - ca * hw);
      this.slopeP = Math.atan2(hf - hb, hl * 2); this.slopeR = -Math.atan2(hr - hL, hw * 2);
      this.mesh.position.set(this.x, (hf + hb + hr + hL) / 4, this.z); this.mesh.rotation.y = -this.a;
    }
    circles() {
      const ca = Math.cos(this.a), sa = Math.sin(this.a);
      for (const c of this._circ) { c.x = this.x + ca * c.o; c.z = this.z + sa * c.o; }
      return this._circ;
    }
    physics(dt) {
      const t = this.type, c = this.ctl, tu = this.tune;
      this.age += dt;
      if (this.wrecked) { c.thr = 0; c.steer = 0; c.hb = true; }
      const ca = Math.cos(this.a), sa = Math.sin(this.a);
      let vf = this.vx * ca + this.vz * sa, vl = -this.vx * sa + this.vz * ca;
      const maxS = t.max * (this.dmg >= 3 ? 0.7 : 1) * (this.boost || 1) * (1 + tu.engine * 0.06);
      const acc = t.accel * (1 + tu.engine * 0.1);
      const prevVf = vf;
      if (c.thr > 0) { if (vf < -0.5) vf += t.brake * c.thr * dt; else vf += acc * c.thr * dt * (1 - Math.max(0, vf) / maxS * 0.55); }
      else if (c.thr < 0) { if (vf > 0.5) vf += t.brake * c.thr * dt; else vf += acc * 0.6 * c.thr * dt; }
      else { const dec = 5 * dt; vf = Math.abs(vf) < dec ? 0 : vf - Math.sign(vf) * dec; }
      if (c.hb) { const dec = 11 * dt; vf = Math.abs(vf) < dec ? 0 : vf - Math.sign(vf) * dec; }
      vf -= Math.sin(this.slopeP || 0) * 9 * dt;
      vf = G.U.clamp(vf, -maxS * 0.4, maxS);
      this.braking = (c.thr < 0 && prevVf > 0.5) || (c.hb && Math.abs(prevVf) > 1);
      const sp = Math.abs(vf);
      const steerF = Math.min(1, sp / 6) * (1 - 0.35 * Math.min(1, sp / t.max));
      const yaw = c.steer * t.turn * steerF * (vf < 0 ? -1 : 1) * (c.hb ? 1.45 : 1);
      this.yawRate += (yaw - this.yawRate) * (1 - Math.exp(-10 * dt));
      this.a += this.yawRate * dt;
      let grip = t.grip * (c.hb ? 0.16 : 1) * (G.weatherGrip || 1);
      if (!c.hb) grip *= (1 - 0.35 * Math.min(1, Math.abs(c.steer) * sp / t.max));
      vl *= Math.exp(-grip * dt);
      this.slip = Math.abs(vl);
      vf -= vf * 0.12 * dt;
      // body roll / pitch (visual weight transfer)
      const accel = (vf - prevVf) / Math.max(dt, 1e-3);
      this.roll += (G.U.clamp(-this.yawRate * sp * 0.006, -0.09, 0.09) - this.roll) * Math.min(1, dt * 6);
      this.pitch += (G.U.clamp(-accel * 0.004, -0.06, 0.06) - this.pitch) * Math.min(1, dt * 6);
      const c2 = Math.cos(this.a), s2 = Math.sin(this.a);
      this.vx = vf * c2 - vl * s2; this.vz = vf * s2 + vl * c2;
      this.x += this.vx * dt; this.z += this.vz * dt;
      // tyre marks when sliding
      if (this.slip > 4.5 && sp > 5 && G.FX.skid && G.U.dist2(this.x, this.z, G.player.x, G.player.z) < 3600) G.FX.skid(this, dt);
      const circ = this.circles(); let maxImp = 0;
      for (const cc of circ) {
        const res = G.world.grid.collideCircle(cc.x, cc.z, cc.r, true);
        if (!res.hit) continue;
        const dx = res.x - cc.x, dz = res.z - cc.z;
        this.x += dx; this.z += dz; for (const o of circ) { o.x += dx; o.z += dz; }
        const vn = this.vx * res.nx + this.vz * res.nz;
        if (vn < 0) {
          this.vx -= 1.3 * vn * res.nx; this.vz -= 1.3 * vn * res.nz;
          // scrape: tangential friction
          const tx = -res.nz, tz = res.nx, vt = this.vx * tx + this.vz * tz;
          this.vx -= tx * vt * 0.15; this.vz -= tz * vt * 0.15;
          const ox = cc.x - this.x, oz = cc.z - this.z, cross = ox * res.nz - oz * res.nx;
          this.a += G.U.clamp(cross * -vn * 0.006, -0.12, 0.12);
          if (-vn > maxImp) maxImp = -vn;
        }
      }
      if (maxImp > 3) this.impact(maxImp, null);
      if (!this.wrecked && this.dmg >= 3 && Math.random() < dt * 8) G.FX.spawn(this.health <= 0 ? 'fire' : 'smoke', this.x + Math.cos(this.a) * this.type.len * 0.35, 1.2, this.z + Math.sin(this.a) * this.type.len * 0.35, { spread: 0.5 });
      if (this.wrecked && Math.random() < dt * 3 && this.age - this.wreckT < 20) G.FX.spawn('dsmoke', this.x, 1.2, this.z, { spread: 0.4 });
      if (this.burn > 0) {
        this.burn -= dt; if (Math.random() < dt * 25) G.FX.spawn('fire', this.x + G.U.rand(-1, 1), 1.2, this.z + G.U.rand(-1, 1));
        if (this.burn <= 0) this.explode();
      }
    }
    impact(imp, other) {
      const pv = G.player && G.player.vehicle;
      const near = G.player && G.U.dist(this.x, this.z, G.player.x, G.player.z) < 50;
      if (near) G.Audio.play(imp > 9 ? 'crash' : 'bump', G.U.clamp(imp / 16, 0.3, 1));
      if (imp > 6) G.FX.burst('spark', this.x + Math.cos(this.a) * this.type.len * 0.4, 0.8, this.z + Math.sin(this.a) * this.type.len * 0.4, 5, { spread: 5 });
      if (imp > 8 && near && G.FX.glass && Math.random() < 0.5) G.FX.glass(this.x, this.z);
      const ratio = other ? Math.min(2, other.type.mass / this.type.mass) : 1;
      // the player's ride is much tougher in crashes (about a third of the old damage vs cars)
      const dmg = pv === this ? (imp - 5) * (other ? 0.6 * Math.min(1.5, ratio) : 0.9) : (imp - 4) * 1.7 * ratio;
      this.damage(dmg, other);
      if (pv === this) G.shake = Math.min(1.2, (G.shake || 0) + imp * 0.04);
    }
    damage(amount, src) {
      if (this.wrecked || amount <= 0) return;
      if (this.invuln) return;
      amount *= 1 - (this.tune.armor || 0) * 0.15;
      this.health -= amount;
      const f = this.health / this.type.hp;
      const lvl = f > 0.66 ? 0 : f > 0.4 ? 1 : f > 0.15 ? 2 : 3;
      if (lvl !== this.dmg) { this.dmg = lvl; this.applyMats(); }
      if (this.health <= 0 && this.burn <= 0) {
        this.health = 0; this.burn = 3.0;
        if (G.player && G.player.vehicle === this) G.UI.msg('Your ride is on fire! Get out!', '#ff5a3a', 3);
      }
      G.Events.emit('vehicleDamage', this, amount, src);
    }
    repair() { this.health = this.type.hp; this.dmg = 0; this.burn = 0; this.wrecked = false; this.applyMats(); }
    explode() {
      if (this.wrecked) return;
      this.wrecked = true; this.burn = 0; this.wreckT = this.age; this.health = 0;
      this.vx *= 0.3; this.vz *= 0.3;
      this.applyMats(); this.head.visible = false; this.tail.visible = false;
      G.FX.explosion(this.x, this.z);
      const d = G.player ? G.U.dist(this.x, this.z, G.player.x, G.player.z) : 999;
      if (d < 80) { G.Audio.play('explode'); G.shake = Math.min(2, (G.shake || 0) + 1.5 * (1 - d / 80)); }
      G.Vehicles.list.forEach((v) => {
        if (v === this || v.wrecked) return; const dd = G.U.dist(v.x, v.z, this.x, this.z);
        if (dd < 9) { v.damage(70 * (1 - dd / 9), this); const k = (9 - dd) * 1.6 / v.type.mass; v.vx += (v.x - this.x) / (dd + 0.1) * k; v.vz += (v.z - this.z) / (dd + 0.1) * k; }
      });
      (this.passengers || []).slice().forEach((c) => { c.unboard(); c.knockDown(4, this.x, this.z, 20); });
      G.Peds.all().forEach((c) => { const dd = G.U.dist(c.x, c.z, this.x, this.z); if (dd < 8 && !c.vehicle && !c.ride) c.knockDown(4, this.x, this.z, 30 * (1 - dd / 8)); });
      if (this.driver && this.driver === G.player) { G.player.health = 0; G.Game.wasted(); }
      else if (this.driver && this.driver.isChar) { const c = this.driver; this.driver = null; this.ai = null; c.exitVehicle(this); c.knockDown(5, this.x, this.z, 100); }
      else { this.driver = null; this.ai = null; }
      if (G.Break) G.Break.blast(this.x, this.z, 9);
      G.Events.emit('vehicleExplode', this);
    }
    updateVisual(dt, night) {
      this.syncMesh();
      this.shell.rotation.x = this.roll + (this.slopeR || 0); this.shell.rotation.z = this.pitch + (this.slopeP || 0);
      if (this.type.hydraulics && !this.wrecked) {
        // lowriders bounce when parked with a driver, sit low otherwise
        this.hop = this.driver && this.speed < 0.5 && this.driver !== G.player ? Math.abs(Math.sin(G.simTime * 4 + this.id)) * 0.5 : 0;
        this.shell.position.y = this.hop;
      }
      if (this.lr) {
        const on = this.siren && !this.wrecked, ph = Math.floor(G.simTime * 6) % 2 === 0;
        this.lr.material = on && ph ? flash.redOn : flash.redOff; this.lb.material = on && !ph ? flash.blueOn : flash.blueOff;
      }
      const lit = !!this.driver && !this.wrecked;
      this.head.visible = night > 0.2 && lit;
      this.tail.visible = lit && (this.braking || night > 0.2);
      if (this.tail.visible) this.tail.material = this.braking ? G.brakeMat : G.tailMat;
      if (this.riderSprite) {
        this.riderSprite.position.set(this.x, 0.5, this.z);
        const rr = G.Character.rowFor(Math.cos(this.a), Math.sin(this.a));
        G.Sprites.setFrame(this.riderSheet, rr, 18);
      }
      if (this.driver && !this.wrecked && Math.random() < dt * 6 && Math.abs(this.ctl.thr) > 0.1) G.FX.spawn('exhaust', this.x - Math.cos(this.a) * this.type.len / 2, 0.5, this.z - Math.sin(this.a) * this.type.len / 2, { spread: 0.2, vx: -Math.cos(this.a) * 2, vz: -Math.sin(this.a) * 2 });
    }
    setRider(sheet) {
      if (this.riderSprite) { G.scene.remove(this.riderSprite); this.riderSprite = null; }
      if (!sheet) return;
      this.riderSheet = sheet;
      this.riderSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: sheet.texture, transparent: true, alphaTest: 0.35 }));
      this.riderSprite.center.set(0.5, 0); this.riderSprite.scale.set(1.6, 2.4, 1); G.scene.add(this.riderSprite);
    }
    remove() {
      (this.passengers || []).slice().forEach((c) => c.unboard());
      G.scene.remove(this.mesh); if (this.riderSprite) G.scene.remove(this.riderSprite);
      if (this.ai && this.ai.onRemove) this.ai.onRemove();
      this.removed = true;
    }
  };
  G.Vehicle.seq = 0;
  G.Vehicle.flash = flash;

  // ---------- manager ----------
  G.Vehicles = {
    list: [],
    add(v) { this.list.push(v); },
    remove(v) { const i = this.list.indexOf(v); if (i >= 0) this.list.splice(i, 1); v.remove(); },
    clear() { this.list.slice().forEach((v) => this.remove(v)); },
    nearest(x, z, r, filter) {
      let best = null, bd = r * r;
      for (const v of this.list) { const d = G.U.dist2(v.x, v.z, x, z); if (d < bd && (!filter || filter(v))) { bd = d; best = v; } }
      return best;
    },
    update(dt, cx, cz, night) {
      const L = this.list, R2 = 220 * 220;
      const active = [];
      for (const v of L) {
        if (G.U.dist2(v.x, v.z, cx, cz) > R2) continue;
        if (v.ai && v.ai.update) v.ai.update(dt);
        const moving = v.driver || v.speed > 0.05 || v.burn > 0 || (v.wrecked && v.age - v.wreckT < 20);
        if (moving) { v.physics(dt); if (G.Break) G.Break.vehicle(v); } else v.circles();
        active.push(v);
      }
      for (let i = 0; i < active.length; i++) {
        const A = active[i];
        for (let j = i + 1; j < active.length; j++) {
          const B = active[j];
          const rr = (A.type.len + B.type.len) / 2;
          if (G.U.dist2(A.x, A.z, B.x, B.z) > rr * rr) continue;
          this.collidePair(A, B);
        }
      }
      for (const v of active) v.updateVisual(dt, night);
    },
    collidePair(A, B) {
      const ca = A.circles(), cb = B.circles();
      for (const p of ca) for (const q of cb) {
        const dx = p.x - q.x, dz = p.z - q.z, d2 = dx * dx + dz * dz, rs = p.r + q.r;
        if (d2 >= rs * rs || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, ov = rs - d;
        const mA = A.type.mass * (A.wrecked ? 1.5 : 1), mB = B.type.mass * (B.wrecked ? 1.5 : 1), mt = mA + mB;
        A.x += nx * ov * mB / mt; A.z += nz * ov * mB / mt; B.x -= nx * ov * mA / mt; B.z -= nz * ov * mA / mt;
        const vr = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz;
        if (vr < 0) {
          const j = -(1.25) * vr / (1 / mA + 1 / mB);
          A.vx += j * nx / mA; A.vz += j * nz / mA; B.vx -= j * nx / mB; B.vz -= j * nz / mB;
          const imp = -vr;
          const crossA = (p.x - A.x) * nz - (p.z - A.z) * nx, crossB = (q.x - B.x) * -nz - (q.z - B.z) * -nx;
          A.a += G.U.clamp(crossA * imp * 0.004, -0.15, 0.15); B.a += G.U.clamp(crossB * imp * 0.004, -0.15, 0.15);
          if (imp > 3) { A.impact(imp, B); B.impact(imp, A); }
          if (imp > 1) { A.parked = false; B.parked = false; G.Events.emit('vehicleHit', A, B, imp); }
        }
        return;
      }
    },
  };
})();
