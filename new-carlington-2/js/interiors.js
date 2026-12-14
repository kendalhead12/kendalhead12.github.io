'use strict';
// ============================================================
// Building interiors: ASCII-authored rooms built in the same 3D
// pixel style, with NPCs, interactions and guard patrols
// ============================================================
G.Interiors = (function () {
  const OX = 4000, OZ = 4000, TS = 2;
  const DEFS = {
    store: { title: 'Quik-Stop 24/7', floor: 'tile', wall: 'concrete', map: [
      '############',
      '#SS..SS..FF#',
      '#..........#',
      '#SS..SS....#',
      '#....k.....#',
      '#...CRCC...#',
      '#..........#',
      '#.$.....P..#',
      '#####DD#####'] },
    gym: { title: 'Brass Knuckle Gym', floor: 'wood', wall: 'gym', faction: 'brass', npcs: { E: 'earl', t: 'tasha', u: 'pooh', p: 'prof' }, map: [
      '################',
      '#H.H.H...BB.BB.#',
      '#..............#',
      '#.OrrrrO...u.p.#',
      '#.rrrrrr.......#',
      '#.rrrrrr..E....#',
      '#.OrrrrO.......#',
      '#g......t....g.#',
      '#YY............#',
      '#######DD#######'] },
    leonHQ: { title: 'Casa Leon Customs', floor: 'concrete', wall: 'leon', faction: 'leon', npcs: { A: 'aurelio', s: 'sofia', r: 'rico', h: 'hector', c: 'paco' }, map: [
      '################',
      '#L..L...FFFF...#',
      '#L..L....A.....#',
      '#........s.r...#',
      '#..............#',
      '#.TT......h....#',
      '#.TT.......c.g.#',
      '#g.............#',
      '#######DD#######'] },
    fightclub: { title: 'The Cellar', floor: 'concrete', wall: 'brick2', map: [
      '##############',
      '#XX..k.....XX#',
      '#............#',
      '#..OrrrrrrO..#',
      '#..rrrrrrrr..#',
      '#..rrrrrrrr..#',
      '#..OrrrrrrO..#',
      '#d..........d#',
      '######DD######'] },
    safehouse: { title: 'Safehouse', floor: 'wood', wall: 'apartment', map: [
      '############',
      '#bb....WW..#',
      '#bb........#',
      '#.......TT.#',
      '#.c.....TT.#',
      '#......P...#',
      '####DD######'] },
    restaurant: { title: 'Restaurant', floor: 'checker', wall: 'stucco2', map: [
      '##############',
      '#BBBB.....k..#',
      '#............#',
      '#.TT..TT..TT.#',
      '#.TTd.TT.dTT.#',
      '#............#',
      '#.TT..TT..TT.#',
      '#dTT..TTd.TT.#',
      '#............#',
      '######DD######'] },
    warehouse: { title: 'Warehouse', floor: 'concrete', wall: 'warehouse2', map: [
      '####################',
      '#XX..XX....XX..XX..#',
      '#XX..XX....XX..XX..#',
      '#..................#',
      '#..XXXX....XXXX.x..#',
      '#..XXXX....XXXX....#',
      '#..................#',
      '#XX....XX....XX..XX#',
      '#XX....XX....XX..XX#',
      '#..................#',
      '#########DD#########'],
      guards: [[[2, 3], [17, 3], [17, 6], [2, 6]], [[9, 8.5], [9, 1]], [[1, 9], [18, 9]]] },
  };
  const SOLID = { '#': 3.2, S: 1.7, C: 1.1, R: 1.1, F: 2.3, T: 0.9, B: 1.1, b: 0.8, W: 2.3, X: 1.8, x: 1.8, L: 0.5, P: 1.2, H: 2.0, Y: 2.3, O: 1.3 };
  const COLORS = { C: '#7a5232', R: '#7a5232', F: '#c0392b', T: '#5a3a22', B: '#3a3d42', b: '#3a5a9a', W: '#6a4a2a', L: '#6a6e74', P: '#3f7a2e', H: '#8a1f1f', Y: '#2f6a45', O: '#d8d8d0' };

  const I = {
    DEFS, current: null, chars: [], inter: [], group: null, grid: null, hooks: {}, alarm: false,
    mats: {},
    mat(key, fn) { return this.mats[key] || (this.mats[key] = fn()); },
    shelfTex() {
      return this.mat('shelf', () => {
        const c = G.Tex.canvas(16, 16), x = c.getContext('2d');
        x.fillStyle = '#8a8f96'; x.fillRect(0, 0, 16, 16);
        const cols = ['#d7263d', '#ffd23f', '#2e86ab', '#1b998b', '#f46036', '#f2f2f2'];
        for (let y = 1; y < 16; y += 5) for (let i = 1; i < 15; i += 2) { x.fillStyle = cols[(i * 7 + y) % cols.length]; x.fillRect(i, y, 1, 3); }
        return new THREE.MeshLambertMaterial({ map: G.Tex.tex(c) });
      });
    },
    enter(door) {
      const def = DEFS[door.interior]; if (!def) return;
      G.UI.fade(() => {
        this.build(door.interior, def, door);
        G.space = 'interior'; G.player.grid = this.grid; G.player.space = 'interior';
        const d = this.doorTiles[0];
        G.player.place(OX + (d[0] + 0.75) * TS, OZ + (d[1] - 0.5) * TS); G.player.face = -Math.PI / 2;
        G.Game.snapCamera();
        G.UI.district(door.label || def.title);
        G.Audio.play('door'); if (G.Audio.setInterior) G.Audio.setInterior(door.interior);
        G.Events.emit('enterInterior', door.interior, door);
      });
    },
    exit() {
      const door = this.door;
      G.UI.fade(() => {
        this.dispose();
        G.space = 'world'; G.player.grid = G.world.grid; G.player.space = 'world';
        G.player.place(door.x + door.nx * 2.4, door.z + door.nz * 2.4);
        G.player.face = Math.atan2(door.nz, door.nx);
        G.Game.snapCamera(); G.Audio.play('door'); if (G.Audio.setInterior) G.Audio.setInterior(null);
        G.Events.emit('exitInterior', this.lastId, door);
      });
    },
    build(id, def, door) {
      this.dispose();
      this.current = def; this.lastId = id; this.door = door; this.alarm = false;
      const rows = def.map, h = rows.length, w = rows[0].length;
      this.w = w; this.h = h;
      const grid = this.grid = new G.Grid(w, h, TS, OX, OZ);
      const group = this.group = new THREE.Group(); G.scene.add(group);
      // floor
      const ft = G.Tex.floor(def.floor).clone(); ft.needsUpdate = true; ft.repeat.set(w, h);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w * TS, h * TS), new THREE.MeshLambertMaterial({ map: ft }));
      floor.rotation.x = -Math.PI / 2; floor.position.set(OX + w * TS / 2, 0.02, OZ + h * TS / 2); floor.receiveShadow = true; group.add(floor);
      const buckets = {};
      const add = (k, g) => (buckets[k] || (buckets[k] = [])).push(g);
      this.doorTiles = []; this.chars = []; this.inter = [];
      const spots = { K: [], g: [], k: [], d: [], $: [], r: [] };
      const npcSpots = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const ch = rows[y][x], cx = OX + (x + 0.5) * TS, cz = OZ + (y + 0.5) * TS;
        if (ch === 'D') { this.doorTiles.push([x, y]); continue; }
        if (def.npcs && def.npcs[ch]) { npcSpots.push([cx, cz, def.npcs[ch]]); continue; }
        if (spots[ch]) { spots[ch].push([cx, cz, x, y]); continue; }
        const sh = SOLID[ch]; if (!sh) continue;
        grid.solid[y * w + x] = 1;
        let hh = sh; if (ch === '#' && y === h - 1) hh = 0.7;
        const g = new THREE.BoxGeometry(ch === 'P' ? 1.0 : TS, hh, ch === 'P' ? 1.0 : TS); g.translate(cx, hh / 2, cz);
        add(ch === 'x' ? 'X' : ch, g);
        if (ch === 'x') this.target = { x: cx, z: cz };
        if (ch === 'R') this.register = { x: cx, z: cz };
        if (ch === 'W') this.wardrobe = { x: cx, z: cz };
        if (ch === 'b') this.bed = { x: cx, z: cz };
        if (ch === 'L' && !this.liftCar) this.liftCar = [cx + TS * 1.5, cz + TS * 0.5];
        if (ch === 'H') (this.bags = this.bags || []).push({ x: cx, z: cz });
      }
      const wallMap = G.Tex.wall(def.wall, 1).map;
      for (const k in buckets) {
        let m;
        if (k === '#') m = this.mat('wall' + def.wall, () => new THREE.MeshLambertMaterial({ map: wallMap }));
        else if (k === 'S') m = this.shelfTex();
        else if (k === 'X') m = this.mat('crate', () => new THREE.MeshLambertMaterial({ map: G.Tex.crate() }));
        else m = this.mat('c' + k, () => new THREE.MeshLambertMaterial({ map: G.Tex.solid(COLORS[k] || '#888') }));
        const mesh = new THREE.Mesh(G.mergeGeos(buckets[k]), m); mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
        buckets[k].forEach((g) => g.dispose());
      }
      if (this.liftCar) { const v = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.0, 2.1), new THREE.MeshPhongMaterial({ color: 0x7a1f2b, shininess: 80 })); v.position.set(this.liftCar[0], 1.2, this.liftCar[1]); group.add(v); const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.6, 1.9), new THREE.MeshPhongMaterial({ color: 0x1a1a22, shininess: 100 })); cab.position.set(this.liftCar[0] - 0.2, 2.0, this.liftCar[1]); group.add(cab); this.liftCar = null; }
      // boxing ring canvas
      if (spots.r.length) {
        const xs = spots.r.map((s) => s[0]), zs = spots.r.map((s) => s[1]);
        const x0 = Math.min(...xs) - TS / 2 - TS, x1 = Math.max(...xs) + TS / 2 + TS, z0 = Math.min(...zs) - TS / 2 - TS, z1 = Math.max(...zs) + TS / 2 + TS;
        const ring = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.3, z1 - z0), new THREE.MeshLambertMaterial({ color: id === 'gym' ? 0x2a5a8a : 0x6a1a1a }));
        ring.position.set((x0 + x1) / 2, 0.15, (z0 + z1) / 2); ring.receiveShadow = true; group.add(ring);
        [0.7, 1.1].forEach((y) => [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]].forEach(([a, b, c, d]) => {
          const len = Math.hypot(c - a, d - b), rope = new THREE.Mesh(new THREE.BoxGeometry(c - a || 0.08, 0.08, d - b || 0.08), new THREE.MeshBasicMaterial({ color: id === 'gym' ? 0x3fd16a : 0xe0a83a }));
          rope.position.set((a + c) / 2, y + 0.3, (b + d) / 2); if (len) group.add(rope);
        }));
        this.ringC = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
      }
      // warm interior light
      const pl = new THREE.PointLight(0xffd8a0, 0.6, 40, 2); pl.position.set(OX + w * TS / 2, 6, OZ + h * TS / 2); group.add(pl);
      // door glow + arrow
      this.doorTiles.forEach(([x, y]) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(TS, TS), new THREE.MeshBasicMaterial({ color: 0x8adf6a, transparent: true, opacity: 0.35 }));
        m.rotation.x = -Math.PI / 2; m.position.set(OX + (x + 0.5) * TS, 0.05, OZ + (y + 0.5) * TS); group.add(m);
      });
      // target crate glow
      if (this.target) {
        const ring = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: G.Tex.ring('#ffe14a'), transparent: true }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(this.target.x, 0.06, this.target.z); group.add(ring); this.targetRing = ring;
      }
      // named cast members
      npcSpots.forEach(([x, z, castId]) => {
        const cd = G.Sprites.CAST[castId]; if (!cd) return;
        if (G.Missions.castHere && !G.Missions.castHere(castId)) return;
        const c = this.addChar(cd.app, x, z, { name: cd.name, cast: castId, team: def.faction });
        c.face = Math.PI / 2;
        this.inter.push({ x, z, r: 3.2, label: 'Talk to ' + cd.name, fn: () => G.Missions.talk(castId, c) });
      });
      spots.k.forEach(([x, z]) => {
        const isKim = id === 'store' && door.data.store === 0;
        const c = this.addChar(isKim ? G.Sprites.CAST.kim.app : G.Sprites.PRESETS.clerk(), x, z, { name: isKim ? 'Mr. Kim' : null }); c.face = Math.PI / 2; this.clerk = c;
        if (id === 'fightclub') this.inter.push({ x, z: z + TS, r: 3.2, label: 'Talk to the bookie', fn: () => G.Missions.fightClub() });
        else if (id === 'store' && isKim) this.inter.push({ x, z: z + TS * 1.5, r: 2.4, label: 'Talk to Mr. Kim', fn: () => G.Missions.talk('kim', c) });
        else if (id !== 'store') this.inter.push({ x, z, r: 3, label: 'Order food ($15, heals)', fn: () => { if (G.Game.money < 15) { G.UI.bubble(c, 'Cash only, friend.', 2); return; } G.Game.addMoney(-15); G.player.health = Math.min(G.player.maxHealth, G.player.health + 50); G.UI.bubble(c, G.U.pick(door.data.name === 'El Rey Taqueria' ? ['¡Buen provecho!', 'Extra salsa, on the house.', 'Al pastor, best in the city.'] : ['Order up!', 'Pie\'s fresh.', 'Coffee\'s bottomless, hon.']), 2); G.Audio.play('cash'); } });
      });
      spots.g.forEach(([x, z], i) => {
        const fac = def.faction;
        const app = fac ? G.Sprites.PRESETS[fac]() : G.Sprites.PRESETS.guard();
        const c = this.addChar(app, x, z, { kind: fac ? 'gang' : 'guard', faction: fac });
        c.face = Math.PI / 2;
        const lines = fac === 'brass' ? ['Earl\'s in a mood. Good mood, though.', 'You spar? Nah? Cool.', 'Pooh been rapping all morning. Help us.', 'Green looks good on you.'] : ['Don Aurelio is busy.', 'Don\'t touch the cars.', 'Paco painted that. Badly.', 'Respect the house.'];
        if (fac) this.inter.push({ x, z, r: 2.5, label: 'Talk', fn: () => G.UI.bubble(c, G.U.pick(lines), 2.2) });
      });
      spots.d.forEach(([x, z]) => { const c = this.addChar(G.Sprites.random(), x, z, { sit: true }); c.face = Math.PI / 2; });
      spots.$.forEach(([x, z]) => {
        const key = id + (door.data.store || '') + Math.floor(G.Game.day());
        if (G.Game.flags.cash && G.Game.flags.cash[key]) return;
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.sign('$', '#3ad13a', '#0b2a0b') }));
        s.scale.set(1.2, 1.2, 1); s.position.set(x, 0.9, z); group.add(s);
        this.inter.push({ x, z, r: 1.6, auto: true, fn: () => { G.Game.addMoney(G.U.randi(40, 160)); G.Audio.play('cash'); group.remove(s); (G.Game.flags.cash = G.Game.flags.cash || {})[key] = 1; return true; } });
      });
      // guards with patrols (warehouse)
      const stealth = G.Missions.active && G.Missions.active.def.stealth === door.data.locId;
      if (!stealth) { this.target = null; if (this.targetRing) { group.remove(this.targetRing); this.targetRing = null; } }
      (def.guards && stealth ? def.guards : []).forEach((path) => {
        const pts = path.map(([x, y]) => ({ x: OX + (x + 0.5) * TS, z: OZ + (y + 0.5) * TS }));
        const c = this.addChar(G.Sprites.PRESETS.task(), pts[0].x, pts[0].z, { kind: 'guard', health: 80 });
        c.ai = new G.GuardAI(c, pts, group);
      });
      // interactions
      if (this.register) this.inter.push({ x: this.register.x, z: this.register.z + TS, r: 2.6, label: 'Rob the register', fn: () => G.Game.robStore(door.data.store) });
      if (this.wardrobe) this.inter.push({ x: this.wardrobe.x, z: this.wardrobe.z + TS, r: 2.6, label: 'Change clothes', fn: () => G.UI.openShop('wardrobe') });
      if (this.bed) this.inter.push({ x: this.bed.x, z: this.bed.z, r: 3.2, label: 'Sleep & save', fn: () => { G.Game.sleep(); } });
      (this.bags || []).forEach((b) => this.inter.push({ x: b.x, z: b.z + TS, r: 2.2, label: 'Train on the heavy bag', fn: () => G.Game.train() }));
      if (this.target) this.inter.push({ x: this.target.x, z: this.target.z + TS * 0.6, r: 2.8, label: this.hooks.crateLabel || 'Grab the crate', fn: () => { if (this.hooks.crate) this.hooks.crate(); } });
      this.doorTiles.length && this.inter.push({ x: OX + (this.doorTiles[0][0] + 1) * TS, z: OZ + (this.doorTiles[0][1] + 0.5) * TS, r: 2.4, label: 'Leave', fn: () => this.exit(), door: true });
    },
    addChar(app, x, z, o) {
      const c = new G.Character(app, Object.assign({ x, z, grid: this.grid, space: 'interior', persist: true }, o));
      this.chars.push(c); return c;
    },
    dispose() {
      this.chars.forEach((c) => { if (c.ai && c.ai.cone) this.group && this.group.remove(c.ai.cone); c.remove(); });
      this.chars = []; this.inter = []; this.target = null; this.register = null; this.wardrobe = null; this.bed = null; this.clerk = null; this.bags = null; this.ringC = null; this.targetRing = null;
      if (this.group) { G.scene.remove(this.group); this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.group = null; }
      this.current = null;
    },
    // glowing floor ring on a spot (used by missions to point at the register etc.)
    hint(x, z, color) {
      if (!this.group) return null;
      if (this.targetRing) this.group.remove(this.targetRing);
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.MeshBasicMaterial({ map: G.Tex.ring(color || '#ffe14a'), transparent: true, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.07, z); this.group.add(ring); this.targetRing = ring; return ring;
    },
    nearestInteraction() {
      const p = G.player; let best = null, bd = 1e9;
      for (const it of this.inter) { if (it.auto) continue; const d = G.U.dist(p.x, p.z, it.x, it.z); if (d < it.r && d < bd) { bd = d; best = it; } }
      return best;
    },
    update(dt) {
      if (!this.current) return;
      const p = G.player;
      for (const c of this.chars) { if (c.ai) c.ai.update(dt); else if (c.lockOn && c.down <= 0) c.stop(); c.update(dt); }
      G.Peds.separate(this.chars.concat([p]));
      for (const it of this.inter.slice()) if (it.auto && G.U.dist(p.x, p.z, it.x, it.z) < it.r) { if (it.fn()) this.inter.splice(this.inter.indexOf(it), 1); }
      if (this.targetRing) this.targetRing.rotation.z += dt;
      // walking onto the door tiles leaves
      const [tx, ty] = this.grid.tileOf(p.x, p.z);
      if (this.doorTiles.some(([x, y]) => x === tx && y === ty) && !G.UI.fading) this.exit();
    },
  };
  return I;
})();

// Patrolling guard with a vision cone (warehouse break-in)
G.GuardAI = class {
  constructor(c, pts, group) {
    this.c = c; this.pts = pts; this.i = 1; this.dir = 1; this.alert = false;
    const segs = 10, R = 8, A = 0.6, pos = [0, 0, 0];
    for (let k = 0; k <= segs; k++) { const a = -A + 2 * A * k / segs; pos.push(Math.cos(a) * R, 0, Math.sin(a) * R); }
    const idx = []; for (let k = 1; k <= segs; k++) idx.push(0, k + 1, k);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.coneMat = new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
    this.cone = new THREE.Mesh(g, this.coneMat); this.cone.position.y = 0.08; group.add(this.cone);
    this.R = R; this.A = A;
  }
  onHit() { if (!this.alert) { this.alert = true; this.coneMat.color.setHex(0xff3a2a); if (G.Interiors.hooks.spotted) G.Interiors.hooks.spotted(); } }
  update(dt) {
    const c = this.c, p = G.player;
    if (c.down > 0) { c.stop(); this.cone.visible = false; return; }
    this.cone.visible = true;
    if (this.alert) { this.skill = 0.5; G.Combat.fight(c, this, p, dt); }
    else {
      const t = this.pts[this.i];
      if (c.moveToward(t.x, t.z, 2.4) < 0.4) {
        if (this.pts.length === 2) { this.i = this.i ? 0 : 1; } else this.i = (this.i + 1) % this.pts.length;
      }
    }
    this.cone.position.x = c.x; this.cone.position.z = c.z; this.cone.rotation.y = -c.face;
    // detection
    if (!this.alert && p.down <= 0) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
      if (d < this.R) {
        const ang = Math.abs(G.U.wrap(Math.atan2(dz, dx) - c.face));
        if ((ang < this.A || d < 1.6) && c.grid.los(c.x, c.z, p.x, p.z) && !(G.player.crouch && d > 3.5)) {
          this.alert = true; this.coneMat.color.setHex(0xff3a2a);
          G.UI.bubble(c, 'INTRUDER!', 2);
          if (G.Interiors.hooks.spotted) G.Interiors.hooks.spotted();
          G.Interiors.chars.forEach((o) => { if (o.ai instanceof G.GuardAI && !o.ai.alert) { o.ai.alert = true; o.ai.coneMat.color.setHex(0xff3a2a); } });
        }
      }
    }
  }
};
