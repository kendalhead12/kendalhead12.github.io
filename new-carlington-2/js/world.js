'use strict';
// ============================================================
// World: New Carlington 2 city generation, collision grid, nav fields
// ============================================================
G.TT = { ROAD: 1, SIDE: 2, GRASS: 3, LOT: 4, BFLOOR: 5, WATER: 6, ALLEY: 7, PARK: 8, DOCK: 9, DIRT: 10, COURT: 11, PATH: 12, PLAZA: 13 };

// ---------- collision grid (used by the city and by interiors) ----------
G.Grid = class {
  constructor(w, h, tile, ox = 0, oz = 0) {
    this.w = w; this.h = h; this.tile = tile; this.ox = ox; this.oz = oz;
    this.solid = new Uint8Array(w * h); this.circles = new Map();
  }
  solidAt(tx, ty) { if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return 1; return this.solid[ty * this.w + tx]; }
  tileOf(x, z) { return [Math.floor((x - this.ox) / this.tile), Math.floor((z - this.oz) / this.tile)]; }
  addCircle(x, z, r) {
    const [tx, ty] = this.tileOf(x, z); const k = ty * this.w + tx;
    if (!this.circles.has(k)) this.circles.set(k, []);
    const c = { x, z, r }; this.circles.get(k).push(c); return c;
  }
  freeAt(x, z, r = 0.5) { const res = this.collideCircle(x, z, r); return !res.hit; }
  collideCircle(x, z, r, veh) {
    let hit = false, nx = 0, nz = 0;
    const t = this.tile, U = G.U;
    for (let iter = 0; iter < 2; iter++) {
      const tx0 = Math.floor((x - r - this.ox) / t), tx1 = Math.floor((x + r - this.ox) / t);
      const ty0 = Math.floor((z - r - this.oz) / t), ty1 = Math.floor((z + r - this.oz) / t);
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        if (!this.solidAt(tx, ty)) continue;
        const minx = this.ox + tx * t, maxx = minx + t, minz = this.oz + ty * t, maxz = minz + t;
        const cx = U.clamp(x, minx, maxx), cz = U.clamp(z, minz, maxz);
        const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        hit = true;
        if (d2 > 1e-9) { const d = Math.sqrt(d2), p = r - d; x += dx / d * p; z += dz / d * p; nx += dx / d; nz += dz / d; }
        else {
          const l = x - minx, rr = maxx - x, u = z - minz, b = maxz - z, m = Math.min(l, rr, u, b);
          if (m === l) { x = minx - r; nx -= 1; } else if (m === rr) { x = maxx + r; nx += 1; } else if (m === u) { z = minz - r; nz -= 1; } else { z = maxz + r; nz += 1; }
        }
      }
      if (this.circles.size) {
        const cx0 = Math.floor((x - r - 1 - this.ox) / t), cx1 = Math.floor((x + r + 1 - this.ox) / t);
        const cy0 = Math.floor((z - r - 1 - this.oz) / t), cy1 = Math.floor((z + r + 1 - this.oz) / t);
        for (let ty = cy0; ty <= cy1; ty++) for (let tx = cx0; tx <= cx1; tx++) {
          const list = this.circles.get(ty * this.w + tx); if (!list) continue;
          for (const c of list) {
            if (c.dead || (veh && c.brk)) continue;
            const dx = x - c.x, dz = z - c.z, d2 = dx * dx + dz * dz, rs = r + c.r;
            if (d2 < rs * rs && d2 > 1e-9) { const d = Math.sqrt(d2), p = rs - d; x += dx / d * p; z += dz / d * p; nx += dx / d; nz += dz / d; hit = true; }
          }
        }
      }
    }
    const nl = Math.hypot(nx, nz); if (nl > 0) { nx /= nl; nz /= nl; }
    return { x, z, hit, nx, nz };
  }
  los(x1, z1, x2, z2) {
    const d = Math.hypot(x2 - x1, z2 - z1), n = Math.ceil(d / (this.tile * 0.4));
    for (let i = 1; i < n; i++) {
      const x = x1 + (x2 - x1) * i / n, z = z1 + (z2 - z1) * i / n;
      const tx = Math.floor((x - this.ox) / this.tile), ty = Math.floor((z - this.oz) / this.tile);
      if (this.solidAt(tx, ty) === 1) return false;
    }
    return true;
  }
};

G.World = class {
  constructor() {
    const N = G.N; this.N = N;
    this.grid = new G.Grid(N, N, G.T, 0, 0);
    this.type = new Uint8Array(N * N); this.dist = new Uint8Array(N * N); this.vari = new Uint8Array(N * N);
    this.blocks = []; this.buildings = []; this.doors = []; this.garages = []; this.spots = []; this.locs = {};
    this.trees = []; this.props = []; this.containers = []; this.stacks = []; this.cranes = []; this.canopies = [];
    this.fences = []; this.gates = []; this.packages = []; this.docksLocked = false; this.neons = []; this.courts = [];
    this.blockBuildings = [];
  }
  idx(x, y) { return y * this.N + x; }
  typeAt(tx, ty) { if (tx < 0 || ty < 0 || tx >= this.N || ty >= this.N) return 0; return this.type[ty * this.N + tx]; }
  typeAtW(x, z) { return this.typeAt(Math.floor(x / G.T), Math.floor(z / G.T)); }
  districtAt(x, z) {
    const tx = G.U.clamp(Math.floor(x / G.T), 0, this.N - 1), ty = G.U.clamp(Math.floor(z / G.T), 0, this.N - 1);
    return this.dist[ty * this.N + tx];
  }
  blockOf(x, z) {
    const bx = Math.floor((x / G.T - G.R) / G.P), by = Math.floor((z / G.T - G.R) / G.P);
    if (bx < 0 || by < 0 || bx >= G.NB || by >= G.NB) return null;
    return this.blocks[by * G.NB + bx];
  }
  isDocksBlock(bx, by) { return G.blockDistrict(bx, by) === 5; }
  unlockDocks() { }
  lockDocks() { }
  corner(bx, by, c) {
    const T = G.T, ox = bx * G.P + G.R, oy = by * G.P + G.R;
    const xs = [1, 9, 9, 1], zs = [1, 1, 9, 9]; // inside the rounded kerb
    return { x: (ox + xs[c]) * T, z: (oy + zs[c]) * T };
  }
  curb(bx, by, side) {
    const T = G.T, ox = bx * G.P + G.R, oy = by * G.P + G.R;
    if (side === 'n') return { x: (ox + 5) * T, z: (oy + 0.5) * T };
    if (side === 's') return { x: (ox + 5) * T, z: (oy + 9.5) * T };
    if (side === 'w') return { x: (ox + 0.5) * T, z: (oy + 5) * T };
    return { x: (ox + 9.5) * T, z: (oy + 5) * T };
    return { x: (ox + 9.5) * T, z: (oy + 5) * T };
  }
  loc(name) { return this.locs[name]; }

  // =============== generation ===============
  generate() {
    const N = this.N, P = G.P, NB = G.NB, TT = G.TT, U = G.U;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const road = (x % P < G.R) || (y % P < G.R);
      this.type[i] = road ? TT.ROAD : TT.LOT;
      const bx = U.clamp(Math.floor((x - G.R) / P), 0, NB - 1), by = U.clamp(Math.floor((y - G.R) / P), 0, NB - 1);
      this.dist[i] = G.blockDistrict(bx, by);
    }
    const SPECIAL = {
      // Westside (Brass Knuckles)
      '2,6': 'brassHQ', '1,7': 'court', '4,6': 'rosewood', '3,8': 'store0', '0,5': 'park', '5,8': 'spray0', '3,5': 'cutz', '1,9': 'projects', '4,9': 'park',
      // Eastside (Leones)
      '9,6': 'leonHQ', '11,7': 'leonWH', '12,5': 'crusher', '8,8': 'taqueria', '10,8': 'chopshop', '7,6': 'park',
      // Downtown
      '8,2': 'police1', '10,1': 'hotel', '7,1': 'garagePark', '11,4': 'penthouse', '9,4': 'renewal', '13,2': 'spray1', '5,2': 'diner', '12,3': 'park', '6,4': 'park',
      // Old Carlington
      '2,2': 'church', '0,3': 'oldfactory', '3,1': 'store1', '4,3': 'oldflat', '1,1': 'cellar', '0,0': 'park',
      // South Carlington
      '2,11': 'mall', '5,10': 'gas', '7,12': 'gas', '4,12': 'hospital', '1,12': 'police2', '6,11': 'store2', '1,10': 'threads', '7,10': 'park', '3,13': 'park',
      // The Docks
      '10,10': 'docksWH', '11,11': 'pier', '9,12': 'portOffice',
    };
    for (let by = 0; by < NB; by++) for (let bx = 0; bx < NB; bx++) {
      const d = G.blockDistrict(bx, by);
      const b = { bx, by, d, ox: bx * P + G.R, oy: by * P + G.R, doors: [], kind: '' };
      b.ix0 = b.ox + 1; b.iy0 = b.oy + 1;
      this.blocks.push(b); this.blockBuildings.push([]);
      const base = [TT.GRASS, TT.LOT, TT.LOT, TT.LOT, TT.DIRT, TT.DOCK][d];
      for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) {
        const ring = x === 0 || y === 0 || x === 9 || y === 9;
        this.type[(b.oy + y) * N + b.ox + x] = ring ? TT.SIDE : base;
      }
      const brng = U.rng(bx * 7919 + by * 104729 + 29);
      let kind = SPECIAL[bx + ',' + by];
      if (!kind) {
        kind = [
          () => brng.pick(['houses', 'houses', 'apartments', 'mixed', 'projects']),
          () => brng.pick(['strip', 'strip2', 'lotonly', 'houses', 'strip']),
          () => brng.pick(['row', 'club', 'cafe', 'row', 'abandoned']),
          () => brng.pick(['tower', 'twin', 'office', 'stepped', 'tower']),
          () => brng.pick(['warehouse', 'factory', 'abandoned', 'warehouse', 'yardInd']),
          () => brng.pick(['yard', 'dockwh', 'yard']),
        ][d]();
      }
      b.kind = kind;
      this.layout(b, kind, brng);
      if (d === 5 && by === NB - 1 && !this.cranes.some((c) => c.b === b)) this.crane(b, 3, 7);
    }
    // street furniture on sidewalks: hydrants, trash cans, newspaper boxes, planters
    const frng = U.rng(777);
    this.blocks.forEach((b) => {
      const n = b.d === 3 ? 4 : b.d === 5 ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const side = frng.int(0, 3), t = frng.int(2, 7);
        const tx = side === 0 || side === 2 ? b.ox + t : side === 1 ? b.ox + 9 : b.ox;
        const ty = side === 1 || side === 3 ? b.oy + t : side === 0 ? b.oy : b.oy + 9;
        const x = (tx + 0.5) * G.T + (side === 1 ? 1.2 : side === 3 ? -1.2 : 0), z = (ty + 0.5) * G.T + (side === 0 ? -1.2 : side === 2 ? 1.2 : 0);
        const kind = frng.pick(b.d === 3 ? ['planter', 'newsbox', 'trash', 'hydrant'] : b.d === 0 ? ['hydrant', 'trash', 'trash', 'mailbox'] : ['hydrant', 'trash', 'newsbox']);
        this.props.push({ x, z, kind, circle: this.grid.addCircle(x, z, 0.35) });
      }
      // street trees on residential & downtown blocks
      if ((b.d === 0 || b.d === 3 || b.d === 1) && frng() < 0.6) {
        for (let k = 0; k < 2; k++) {
          const t = frng.int(2, 7), sideN = frng() < 0.5;
          const x = (b.ox + t + 0.5) * G.T, z = (sideN ? b.oy : b.oy + 9) * G.T + (sideN ? 2.6 : 1.4);
          if (this.grid.freeAt(x, z, 1)) { this.trees.push({ x, z, s: frng.range(0.7, 0.95), c: frng.int(0, 2), circle: this.grid.addCircle(x, z, 0.4) }); }
        }
      }
    });
    // hidden cassette tapes (Lil' Pooh's lost mixtapes)
    const prng = U.rng(4242);
    const pblocks = [[0, 0], [3, 2], [8, 1], [12, 0], [2, 7], [5, 6], [10, 5], [0, 11], [4, 11], [8, 10], [12, 9], [6, 3], [13, 13], [1, 4], [11, 12]];
    pblocks.forEach(([bx, by], i) => {
      const b = this.blocks[by * NB + bx];
      for (let tries = 0; tries < 60; tries++) {
        const tx = b.ix0 + prng.int(0, 7), ty = b.iy0 + prng.int(0, 7);
        if (this.grid.solidAt(tx, ty)) continue;
        const t = this.type[ty * N + tx]; if (t === TT.WATER) continue;
        const x = (tx + 0.5) * G.T, z = (ty + 0.5) * G.T;
        if (!this.grid.freeAt(x, z, 1.2)) continue;
        this.packages.push({ id: i, x, z }); break;
      }
    });
  }

  // ---- layout helpers (local coords 0..7 inside block interior) ----
  fill(b, lx, ly, w, h, type) { for (let y = ly; y < ly + h; y++) for (let x = lx; x < lx + w; x++) this.type[(b.iy0 + y) * this.N + b.ix0 + x] = type; }
  bld(b, lx, ly, w, h, o = {}) {
    const N = this.N, T = G.T;
    for (let y = ly; y < ly + h; y++) for (let x = lx; x < lx + w; x++) { const i = (b.iy0 + y) * N + b.ix0 + x; this.type[i] = G.TT.BFLOOR; this.grid.solid[i] = 1; }
    const B = { x0: b.ix0 + lx, z0: b.iy0 + ly, w, h, height: o.h || 8, style: o.style || 'office', variant: o.variant || 0, roof: o.roof || 'concrete', pitched: !!o.pitched, sign: o.sign || null, signFg: o.signFg, signBg: o.signBg, top: o.top || null, block: b, kind: o.kind || 'generic', neon: o.neon || null, awning: o.awning || null };
    this.buildings.push(B); this.blockBuildings[b.by * G.NB + b.bx].push(B);
    const sides = o.door ? (Array.isArray(o.door) ? o.door : [o.door]) : [];
    sides.forEach((s, si) => {
      let tx, ty, nx = 0, nz = 0;
      if (s === 'n') { tx = B.x0 + Math.floor(w / 2); ty = B.z0 - 1; nz = -1; }
      if (s === 's') { tx = B.x0 + Math.floor(w / 2); ty = B.z0 + h; nz = 1; }
      if (s === 'w') { tx = B.x0 - 1; ty = B.z0 + Math.floor(h / 2); nx = -1; }
      if (s === 'e') { tx = B.x0 + w; ty = B.z0 + Math.floor(h / 2); nx = 1; }
      if (this.grid.solidAt(tx, ty)) return;
      const onSide = this.type[ty * N + tx] === G.TT.SIDE;
      const door = {
        x: (tx + 0.5) * T - nx * 1.3, z: (ty + 0.5) * T - nz * 1.3, nx, nz, side: s, onSide, kind: si === 0 || o.allDoors ? (o.kind || 'generic') : 'generic',
        interior: si === 0 || o.allDoors ? (o.interior || null) : null, label: o.label || null, data: o.data || {}, bld: B, block: b,
      };
      if (o.kind === 'safehouse') { door.kind = 'safehouse'; door.interior = o.interior; }
      if (onSide) door.ring = (ty === b.oy) ? 'n' : (ty === b.oy + 9) ? 's' : (tx === b.ox) ? 'w' : 'e';
      this.doors.push(door); b.doors.push(door);
      if (o.loc && !this.locs[o.loc]) this.locs[o.loc] = { x: door.x + nx * 2.2, z: door.z + nz * 2.2, door };
      if (o.neon && si === 0) this.neons.push({ x: door.x + nx * 1.6, z: door.z + nz * 1.6, color: o.neon });
    });
    return B;
  }
  park(b, lx, ly, w, h, orient, prob = 0.6, opt = {}) {
    const N = this.N, T = G.T;
    for (let y = ly; y < ly + h; y++) for (let x = lx; x < lx + w; x++) {
      const tx = b.ix0 + x, ty = b.iy0 + y, i = ty * N + tx;
      this.type[i] = G.TT.PARK; this.vari[i] = orient === 'v' ? 1 : 2;
      const off = orient === 'v' ? ((y - ly) % 2 ? 0.3 : -0.3) : ((x - lx) % 2 ? 0.3 : -0.3);
      this.spots.push({
        x: (tx + 0.5) * T + (orient === 'h' ? off : 0), z: (ty + 0.5) * T + (orient === 'v' ? off : 0),
        a: orient === 'v' ? (G.U.chance(0.5) ? Math.PI / 2 : -Math.PI / 2) : (G.U.chance(0.5) ? 0 : Math.PI),
        prob, district: b.d, kind: opt.kind || null, vehicle: null, cool: 0,
      });
    }
  }
  tree(b, lx, ly, rng) {
    const T = G.T, x = (b.ix0 + lx + 0.5) * T + rng.range(-0.8, 0.8), z = (b.iy0 + ly + 0.5) * T + rng.range(-0.8, 0.8);
    this.trees.push({ x, z, s: rng.range(0.8, 1.3), c: rng.int(0, 2), palm: b.d === 1 && rng() < 0.6, circle: this.grid.addCircle(x, z, 0.6) });
  }
  prop(b, lx, ly, kind, dx = 0, dz = 0, r = 0.6, rot = 0) {
    const T = G.T, x = (b.ix0 + lx + 0.5) * T + dx, z = (b.iy0 + ly + 0.5) * T + dz;
    this.props.push({ x, z, kind, rot, circle: r > 0 ? this.grid.addCircle(x, z, r) : null });
  }
  cont(b, lx, ly, horiz, stack, rng) {
    const N = this.N, T = G.T;
    const tiles = horiz ? [[lx, ly], [lx + 1, ly]] : [[lx, ly], [lx, ly + 1]];
    for (const [x, y] of tiles) { if (x > 7 || y > 7) return; }
    for (const [x, y] of tiles) { const i = (b.iy0 + y) * N + b.ix0 + x; this.grid.solid[i] = 1; }
    const cx = (b.ix0 + lx + (horiz ? 1 : 0.5)) * T, cz = (b.iy0 + ly + (horiz ? 0.5 : 1)) * T;
    const colors = [0xb83a2e, 0x2f6fb0, 0x3f8f4a, 0xd0a030, 0x7a4fa0, 0xc8642a, 0x5e6a74];
    for (let s = 0; s < stack; s++) this.containers.push({ x: cx, z: cz, y: s * 2.7, horiz, color: rng.pick(colors) });
  }
  smokestack(b, lx, ly, h) { const i = (b.iy0 + ly) * this.N + b.ix0 + lx; this.grid.solid[i] = 1; this.type[i] = G.TT.BFLOOR; this.stacks.push({ x: (b.ix0 + lx + 0.5) * G.T, z: (b.iy0 + ly + 0.5) * G.T, h }); }
  crane(b, lx, ly) {
    const T = G.T, x = (b.ix0 + lx + 0.5) * T, z = (b.iy0 + ly + 0.5) * T;
    this.cranes.push({ x, z, b });
    [[-3, -3], [3, -3], [-3, 3], [3, 3]].forEach(([dx, dz]) => this.grid.addCircle(x + dx, z + dz, 0.7));
  }
  garage(b, lx, ly, kind, id, label) {
    const T = G.T, g = { x: (b.ix0 + lx + 0.5) * T, z: (b.iy0 + ly + 0.5) * T, kind, id, label, r: 3.2 };
    this.garages.push(g); return g;
  }
  setLoc(name, b, lx, ly) { this.locs[name] = { x: (b.ix0 + lx + 0.5) * G.T, z: (b.iy0 + ly + 0.5) * G.T }; }

  layout(b, kind, r) {
    const TT = G.TT;
    const SHOPS = ['DINER', 'PAWN', 'SHOES', 'BOOKS', 'RECORDS', 'PIZZA', 'NAILS', 'VIDEO', 'WINGS', 'DELI', 'PHARMACY', 'TAILOR', 'LAUNDRY', 'CHECKS CASHED', 'TACOS', 'BBQ'];
    switch (kind) {
      case 'houses': {
        const st = () => r.pick(['house', 'house2', 'house3', 'house4']), rf = () => r.pick(['shingle', 'shingle2', 'shingle3']);
        this.bld(b, 0, 0, 3, 3, { style: st(), roof: rf(), h: r.range(4.5, 6), pitched: true, door: 'n' });
        this.bld(b, 5, 0, 3, 3, { style: st(), roof: rf(), h: r.range(4.5, 6), pitched: true, door: 'n' });
        this.bld(b, 0, 5, 3, 3, { style: st(), roof: rf(), h: r.range(4.5, 6), pitched: true, door: 's' });
        this.bld(b, 5, 5, 3, 3, { style: st(), roof: rf(), h: r.range(4.5, 6), pitched: true, door: 's' });
        this.fill(b, 3, 0, 2, 8, TT.LOT); this.park(b, 3, 3, 2, 2, 'v', 0.45);
        this.fill(b, 0, 3, 3, 2, TT.GRASS); this.fill(b, 5, 3, 3, 2, TT.GRASS);
        [[0, 3], [1, 4], [6, 3], [7, 4], [2, 3]].forEach(([x, y]) => { if (r() < 0.7) this.tree(b, x, y, r); });
        if (r() < 0.5) this.prop(b, 6, 4, 'grill', 0, 0, 0.4);
        break;
      }
      case 'apartments': case 'projects': {
        const st = kind === 'projects' ? 'projects' : r.pick(['apartment', 'apartment2', 'brick']);
        this.bld(b, 0, 0, 8, 3, { style: st, roof: r.pick(['tar', 'gravel']), h: r.range(12, 20), door: 'n' });
        this.bld(b, 0, 5, 8, 3, { style: st, roof: r.pick(['tar', 'gravel']), h: r.range(10, 18), door: 's' });
        this.fill(b, 0, 3, 8, 2, TT.LOT); this.park(b, 1, 3, 6, 2, 'v', 0.5);
        if (kind === 'projects') { this.prop(b, 0, 3, 'bench', 0, 0, 0.5); this.prop(b, 7, 4, 'trash', 0, 0, 0.4); }
        break;
      }
      case 'mixed': {
        this.bld(b, 0, 0, 3, 3, { style: 'house2', roof: 'shingle', h: 5, pitched: true, door: 'n' });
        this.bld(b, 5, 0, 3, 3, { style: 'house', roof: 'shingle3', h: 5.5, pitched: true, door: 'n' });
        this.bld(b, 0, 5, 8, 3, { style: r.pick(['apartment', 'brick2']), roof: 'tar', h: r.range(10, 15), door: 's' });
        this.fill(b, 0, 3, 8, 2, TT.LOT); this.park(b, 2, 3, 4, 1, 'h', 0.5);
        this.tree(b, 3, 1, r); this.tree(b, 4, 0, r);
        break;
      }
      case 'park': {
        this.fill(b, 0, 0, 8, 8, TT.GRASS); this.fill(b, 3, 0, 2, 8, TT.PATH); this.fill(b, 0, 3, 8, 2, TT.PATH);
        this.fill(b, 5, 5, 2, 2, TT.WATER);
        for (let y = 5; y < 7; y++) for (let x = 5; x < 7; x++) this.grid.solid[(b.iy0 + y) * this.N + b.ix0 + x] = 2;
        for (let i = 0; i < 12; i++) { const x = r.int(0, 7), y = r.int(0, 7); if ((x === 3 || x === 4 || y === 3 || y === 4) || (x >= 5 && x <= 6 && y >= 5 && y <= 6)) continue; this.tree(b, x, y, r); }
        this.prop(b, 2, 3, 'bench', 0, -1.2, 0.5); this.prop(b, 5, 4, 'bench', 0, 1.2, 0.5); this.prop(b, 3, 3, 'fountain', 2, 2, 1.4);
        break;
      }
      case 'court': { // Dre's hangout
        this.fill(b, 0, 0, 8, 8, TT.GRASS); this.fill(b, 1, 0, 6, 5, TT.COURT);
        this.courts.push({ x: (b.ix0 + 1) * G.T, z: b.iy0 * G.T, w: 6 * G.T, d: 5 * G.T });
        this.prop(b, 1, 2, 'hoop', -1.5, 0, 0.4, 0); this.prop(b, 6, 2, 'hoop', 1.5, 0, 0.4, Math.PI);
        this.fill(b, 0, 5, 8, 1, TT.PATH);
        this.prop(b, 2, 5, 'bench', 0, 0, 0.5); this.prop(b, 5, 5, 'bench', 0, 0, 0.5); this.prop(b, 7, 5, 'boombox', 0, 0, 0.3);
        this.fill(b, 0, 6, 8, 2, TT.LOT); this.park(b, 1, 6, 5, 2, 'v', 0.25);
        this.setLoc('court', b, 3, 5); this.setLoc('dreCar', b, 6, 6);
        this.tree(b, 0, 0, r); this.tree(b, 7, 0, r); this.tree(b, 0, 4, r); this.tree(b, 7, 4, r);
        break;
      }
      case 'brassHQ': {
        this.bld(b, 0, 0, 5, 5, { style: 'gym', roof: 'tar', h: 10, door: 's', sign: 'BRASS KNUCKLE GYM', signFg: '#e8c547', signBg: '#14361f', kind: 'hq', interior: 'gym', label: 'Brass Knuckle Gym', loc: 'brassHQ', neon: '#3fd16a' });
        this.bld(b, 5, 0, 3, 3, { style: 'brick', roof: 'tar', h: 13, door: 'n' });
        this.fill(b, 0, 5, 8, 3, TT.LOT); this.park(b, 0, 6, 5, 2, 'v', 0.4);
        this.fill(b, 5, 3, 3, 2, TT.ALLEY); this.prop(b, 7, 3, 'dumpster', 0, 0, 1.0);
        this.setLoc('brassCar', b, 6, 6); this.prop(b, 5, 5, 'bench', 0, 0, 0.5);
        break;
      }
      case 'rosewood': {
        this.bld(b, 0, 0, 8, 3, { style: 'apartment2', roof: 'tar', h: 15, door: ['s', 'n'], kind: 'safehouse', interior: 'safehouse', data: { id: 'rosewood' }, label: 'Rosewood Apartments', loc: 'start', sign: 'ROSEWOOD', signBg: '#2a5d2a' });
        this.fill(b, 0, 3, 8, 5, TT.LOT); this.park(b, 0, 6, 8, 2, 'v', 0.3);
        this.garage(b, 6, 4, 'home', 'rosewood', 'Rosewood Garage');
        this.setLoc('startCar', b, 2, 4);
        this.tree(b, 7, 3, r);
        break;
      }
      case 'cutz': {
        this.bld(b, 0, 0, 3, 3, { style: 'shop3', roof: 'metal', h: 5, door: 'n', sign: 'FRESH CUTZ', signFg: '#ffffff', signBg: '#1f6e3a', kind: 'clothes', label: 'Fresh Cutz Barbershop', neon: '#ff4a6a' });
        this.bld(b, 3, 0, 5, 3, { style: 'brick2', roof: 'tar', h: 11, door: 'n', sign: r.pick(SHOPS) });
        this.bld(b, 0, 5, 8, 3, { style: 'projects', roof: 'tar', h: 14, door: 's' });
        this.fill(b, 0, 3, 8, 2, TT.LOT); this.park(b, 1, 3, 6, 2, 'v', 0.45);
        break;
      }
      case 'hospital': {
        this.bld(b, 1, 0, 6, 5, { style: 'hospital', roof: 'helipad', h: 18, door: 's', sign: '+ ST. MARY HOSPITAL', signFg: '#c0392b', signBg: '#f2f2f2', loc: 'hospital' });
        this.fill(b, 0, 5, 8, 3, TT.LOT); this.park(b, 0, 6, 8, 2, 'v', 0.4);
        break;
      }
      case 'police1': case 'police2': {
        const big = kind === 'police1';
        this.bld(b, 0, 0, big ? 8 : 6, 4, { style: 'police', roof: 'concrete', h: big ? 22 : 10, door: 'n', sign: big ? 'NCPD HEADQUARTERS' : 'NCPD', signBg: '#1f3f8a', loc: kind });
        this.fill(b, 0, 4, 8, 4, TT.LOT); this.park(b, 0, 5, 8, 2, 'v', 0.7, { kind: 'police' });
        if (!big) { this.fill(b, 6, 0, 2, 4, TT.LOT); this.prop(b, 7, 1, 'bench', 0, 0, 0.5); }
        break;
      }
      case 'store0': case 'store1': case 'store2': {
        const n = +kind[5];
        this.bld(b, 0, 0, 3, 3, { style: 'shop3', roof: 'metal', h: 5, door: 'n', sign: n === 0 ? "KIM'S 24-7" : '24-7', signFg: '#ffe14a', signBg: '#1f6e3a', kind: 'store', interior: 'store', data: { store: n }, label: n === 0 ? "Kim's Corner Market" : 'Quik-Stop 24/7', loc: kind, neon: '#ffe14a' });
        this.bld(b, 3, 0, 2, 3, { style: 'shop', roof: 'metal', h: 5, door: 'n', sign: SHOPS[r.int(0, SHOPS.length - 1)] });
        this.bld(b, 5, 0, 3, 3, { style: 'shop2', roof: 'metal', h: 6, door: 'n', sign: SHOPS[r.int(0, SHOPS.length - 1)] });
        this.fill(b, 0, 3, 8, 5, TT.LOT); this.park(b, 0, 4, 8, 2, 'v', 0.5);
        if (b.d === 0) this.tree(b, 1, 7, r);
        break;
      }
      case 'spray0': case 'spray1': {
        this.bld(b, 0, 0, 4, 4, { style: 'garage', roof: 'metal', h: 7, sign: 'FRESH COAT CUSTOMS', signFg: '#ffffff', signBg: '#b8301f', neon: '#ff6a3a', door: 'e', kind: 'generic' });
        this.fill(b, 4, 0, 4, 8, TT.LOT); this.fill(b, 0, 4, 4, 4, TT.LOT);
        this.garage(b, 5, 1, 'spray', kind, 'Fresh Coat Customs');
        this.park(b, 0, 6, 4, 2, 'v', 0.4);
        break;
      }
      case 'threads': {
        this.bld(b, 0, 0, 4, 4, { style: 'shop4', roof: 'metal', h: 6, door: 'n', sign: 'THREADS', signFg: '#ffffff', signBg: '#8a2f8a', kind: 'clothes', label: 'Threads Clothing', neon: '#d26ad2' });
        this.bld(b, 4, 0, 4, 4, { style: 'shop2', roof: 'metal', h: 6, door: 'n', sign: SHOPS[r.int(0, SHOPS.length - 1)] });
        this.fill(b, 0, 4, 8, 4, TT.LOT); this.park(b, 0, 5, 8, 2, 'v', 0.5);
        break;
      }
      case 'mall': {
        this.bld(b, 0, 0, 8, 5, { style: 'shop2', roof: 'metal', h: 10, door: ['n'], sign: 'SOUTHGATE MALL', signBg: '#204a7a', neon: '#4ab4ff' });
        this.fill(b, 0, 5, 8, 3, TT.LOT); this.park(b, 0, 5, 8, 2, 'v', 0.7);
        break;
      }
      case 'strip': case 'strip2': {
        const top = kind === 'strip';
        const ly = top ? 0 : 4;
        for (let i = 0; i < 4; i++) this.bld(b, i * 2, ly, 2, 4, { style: r.pick(['shop', 'shop2', 'shop3', 'shop4']), roof: 'metal', h: r.range(4.5, 7), door: top ? 'n' : 's', sign: SHOPS[r.int(0, SHOPS.length - 1)] });
        this.fill(b, 0, top ? 4 : 0, 8, 4, TT.LOT); this.park(b, 0, top ? 5 : 1, 8, 2, 'v', 0.55);
        break;
      }
      case 'lotonly': {
        this.park(b, 0, 0, 8, 2, 'v', 0.6); this.fill(b, 0, 2, 8, 1, TT.LOT); this.park(b, 0, 3, 8, 2, 'v', 0.6);
        this.fill(b, 0, 5, 8, 1, TT.LOT); this.park(b, 0, 6, 8, 2, 'v', 0.6);
        this.prop(b, 0, 2, 'booth', 0, 0, 1.0);
        break;
      }
      case 'gas': {
        this.fill(b, 0, 0, 8, 8, TT.LOT);
        this.canopies.push({ x: (b.ix0 + 3) * G.T, z: (b.iy0 + 2.5) * G.T, w: 20, d: 12 });
        [[1, 1], [4, 1], [1, 3], [4, 3]].forEach(([x, y]) => this.prop(b, x, y, 'pump', 2, 0, 0.6));
        this.bld(b, 5, 5, 3, 3, { style: 'shop4', roof: 'metal', h: 4.5, door: 'w', sign: 'GAS', signBg: '#b8301f', neon: '#ff3a3a' });
        this.park(b, 0, 6, 4, 2, 'v', 0.3);
        break;
      }
      case 'row': {
        this.bld(b, 0, 0, 3, 8, { style: r.pick(['brick', 'stucco', 'stucco2']), roof: 'tar', h: r.range(8, 14), door: ['w', 'n'], sign: r.pick(['CAFE', 'BAR', 'DELI', 'RECORDS', null]) });
        this.bld(b, 5, 0, 3, 8, { style: r.pick(['brick2', 'stucco', 'club']), roof: 'tar', h: r.range(8, 14), door: ['e', 'n'], sign: r.pick(['CLUB', 'PAWN', 'BAKERY', null]) });
        this.fill(b, 3, 0, 2, 8, TT.ALLEY);
        this.prop(b, 3, 2, 'dumpster', -0.6, 0, 1.0); this.prop(b, 4, 5, 'dumpster', 0.6, 0, 1.0); this.prop(b, 3, 6, 'barrel', 0, 0, 0.5);
        break;
      }
      case 'cellar': { // hidden underground fight club
        this.bld(b, 0, 0, 3, 8, { style: 'brick2', roof: 'tar', h: 12, door: ['w', 'n'], sign: 'RECORDS' });
        this.bld(b, 5, 0, 3, 8, { style: 'brick', roof: 'tar', h: 10, door: ['e'], allDoors: false });
        this.fill(b, 3, 0, 2, 8, TT.ALLEY);
        const B = this.blockBuildings[b.by * G.NB + b.bx][1];
        // the cellar door faces the alley
        const tx = B.x0 - 1, ty = B.z0 + 5;
        const door = { x: (tx + 0.5) * G.T + 1.3, z: (ty + 0.5) * G.T, nx: -1, nz: 0, side: 'w', onSide: false, kind: 'fightclub', interior: 'fightclub', label: 'The Cellar', data: {}, bld: B, block: b, hidden: true };
        this.doors.push(door); b.doors.push(door); this.locs.cellar = { x: door.x - 2.2, z: door.z, door };
        this.prop(b, 3, 2, 'dumpster', -0.6, 0, 1.0); this.prop(b, 4, 6, 'barrel', 0.6, 0, 0.5);
        this.neons.push({ x: door.x - 1.4, z: door.z, color: '#ff2a2a', small: true });
        break;
      }
      case 'club': {
        this.bld(b, 0, 0, 8, 5, { style: 'club', roof: 'tar', h: 9, door: 'n', sign: r.pick(['VELVET ROOM', 'NEON NIGHTS', 'CLUB 04']), signFg: '#ff3fb4', signBg: '#14081a', neon: '#ff3fb4' });
        this.fill(b, 0, 5, 8, 3, TT.LOT); this.park(b, 0, 6, 8, 2, 'v', 0.6, { kind: 'rich' });
        break;
      }
      case 'cafe': {
        this.bld(b, 0, 0, 4, 4, { style: 'stucco', roof: 'red', h: 7, door: 'n', sign: r.pick(['CAFE', 'SOUL FOOD', 'PIZZA']) });
        this.bld(b, 4, 0, 4, 4, { style: 'stucco2', roof: 'red', h: 8, door: 'n' });
        this.bld(b, 0, 5, 8, 3, { style: 'brick', roof: 'tar', h: 13, door: 's' });
        this.fill(b, 0, 4, 8, 1, TT.ALLEY);
        break;
      }
      case 'abandoned': {
        this.bld(b, 1, 0, 6, 5, { style: 'abandoned', roof: 'tar', h: r.range(8, 13), door: 'n' });
        this.fill(b, 0, 5, 8, 3, TT.DIRT);
        this.prop(b, 2, 6, 'barrel', 0, 0, 0.5); this.prop(b, 5, 6, 'rubble', 0, 0, 0.8); this.prop(b, 6, 7, 'barrel', 0, 0, 0.5);
        break;
      }
      case 'church': {
        this.fill(b, 0, 0, 8, 8, TT.GRASS);
        this.bld(b, 2, 0, 4, 6, { style: 'stone', roof: 'slate', h: 10, pitched: true, door: 's', sign: 'ST. JUDE', signFg: '#e8e0c8', signBg: '#3a2f2a', kind: 'church', label: 'St. Jude Church', loc: 'church', top: { lx: 1, ly: 0, w: 2, h: 2, height: 12 } });
        this.fill(b, 3, 6, 2, 2, TT.PATH);
        for (let i = 0; i < 8; i++) this.prop(b, i % 2 ? 0 : 7, 1 + (i >> 1) * 2, 'grave', 0, 0, 0.3);
        this.tree(b, 1, 6, r); this.tree(b, 6, 6, r);
        break;
      }
      case 'oldfactory': {
        this.bld(b, 0, 0, 6, 5, { style: 'abandoned', roof: 'metal2', h: 12, door: 's', kind: 'factory', label: 'Carlington Textile Mill (abandoned)', loc: 'factory', sign: 'CARLINGTON TEXTILE' });
        this.smokestack(b, 6, 1, 26);
        this.fill(b, 0, 5, 8, 3, TT.DIRT); this.prop(b, 1, 6, 'rubble', 0, 0, 0.8); this.prop(b, 6, 6, 'barrel', 0, 0, 0.5); this.prop(b, 4, 7, 'barrel', 0, 0, 0.5);
        this.setLoc('factoryYard', b, 3, 6);
        break;
      }
      case 'oldflat': {
        this.bld(b, 0, 0, 8, 3, { style: 'brick', roof: 'tar', h: 12, door: ['s', 'n'], kind: 'safehouse', interior: 'safehouse', data: { id: 'oldflat' }, label: 'Old Town Flat' });
        this.fill(b, 0, 3, 8, 5, TT.LOT); this.park(b, 0, 6, 8, 2, 'v', 0.4);
        this.garage(b, 6, 4, 'home', 'oldflat', 'Old Town Garage');
        break;
      }
      case 'tower': {
        this.fill(b, 0, 0, 8, 8, TT.PLAZA);
        this.bld(b, 1, 1, 6, 6, { style: r.pick(['glass', 'glass2', 'renewal']), roof: 'helipad', h: r.range(42, 72), door: ['n', 's'] });
        this.tree(b, 0, 0, r); this.tree(b, 7, 7, r); this.prop(b, 0, 7, 'planter', 0, 0, 0.6); this.prop(b, 7, 0, 'planter', 0, 0, 0.6);
        break;
      }
      case 'hotel': {
        this.fill(b, 0, 0, 8, 8, TT.PLAZA);
        this.bld(b, 1, 0, 6, 5, { style: 'hotel', roof: 'helipad', h: 50, door: 's', sign: 'GRAND CARLINGTON', signFg: '#f2d36b', signBg: '#2a1a12', label: 'Grand Carlington Hotel', loc: 'hotel', neon: '#f2d36b' });
        this.prop(b, 1, 6, 'fountain', 2, 0, 1.4); this.park(b, 5, 6, 3, 2, 'v', 0.7, { kind: 'rich' });
        break;
      }
      case 'garagePark': {
        this.bld(b, 0, 0, 8, 5, { style: 'concrete', roof: 'concrete', h: 14, door: 's', sign: 'PARKING', signBg: '#1f4a8a' });
        this.fill(b, 0, 5, 8, 3, TT.LOT); this.park(b, 0, 6, 8, 2, 'v', 0.8);
        break;
      }
      case 'penthouse': {
        this.fill(b, 0, 0, 8, 8, TT.PLAZA);
        this.bld(b, 1, 1, 6, 5, { style: 'glass2', roof: 'garden', h: 56, door: 's', kind: 'safehouse', interior: 'safehouse', data: { id: 'penthouse' }, label: 'Skyline Penthouse', sign: 'SKYLINE', signBg: '#1a3a3a' });
        this.garage(b, 1, 7, 'home', 'penthouse', 'Penthouse Garage');
        break;
      }
      case 'renewal': {
        this.fill(b, 0, 0, 8, 8, TT.PLAZA);
        this.bld(b, 1, 0, 6, 6, { style: 'renewal', roof: 'helipad', h: 66, door: 's', sign: 'VANCE RENEWAL', signFg: '#9fd4ff', signBg: '#0f1622', kind: 'office', label: 'Vance Renewal Group', loc: 'vance', neon: '#4ab4ff' });
        this.park(b, 0, 6, 8, 2, 'v', 0.6, { kind: 'rich' });
        break;
      }
      case 'diner': {
        this.bld(b, 0, 0, 4, 3, { style: 'shop2', roof: 'metal', h: 5, door: 's', sign: 'STARLITE DINER', signFg: '#ff6ab4', signBg: '#14204a', kind: 'restaurant', interior: 'restaurant', data: { name: 'Starlite Diner' }, label: 'Starlite Diner', loc: 'diner', neon: '#ff6ab4' });
        this.bld(b, 4, 0, 4, 8, { style: 'office', roof: 'gravel', h: 30, door: 'e' });
        this.fill(b, 0, 3, 4, 5, TT.LOT); this.park(b, 0, 5, 4, 2, 'v', 0.6);
        break;
      }
      case 'twin': {
        this.bld(b, 0, 0, 8, 3, { style: r.pick(['office', 'glass', 'office2']), roof: 'concrete', h: r.range(24, 44), door: 'n' });
        this.bld(b, 0, 5, 8, 3, { style: r.pick(['office', 'glass2', 'office2']), roof: 'concrete', h: r.range(20, 40), door: 's' });
        this.fill(b, 0, 3, 8, 2, TT.LOT); this.park(b, 1, 3, 6, 2, 'v', 0.6, { kind: 'rich' });
        break;
      }
      case 'office': this.bld(b, 0, 0, 8, 8, { style: r.pick(['office', 'office2', 'concrete']), roof: 'gravel', h: r.range(20, 34), door: ['n', 's', 'e', 'w'] }); break;
      case 'stepped': this.bld(b, 0, 0, 8, 8, { style: r.pick(['office2', 'glass']), roof: 'concrete', h: 18, door: ['n', 's'], top: { lx: 2, ly: 2, w: 4, h: 4, height: r.range(18, 30) } }); break;
      case 'leonHQ': {
        this.bld(b, 0, 0, 6, 4, { style: 'leon', roof: 'red', h: 8, door: 's', sign: 'CASA LEON CUSTOMS', signFg: '#e0a83a', signBg: '#3a0f14', kind: 'hq', interior: 'leonHQ', label: 'Casa Leon Customs', loc: 'leonHQ', neon: '#e0a83a' });
        this.fill(b, 0, 4, 8, 4, TT.LOT); this.fill(b, 6, 0, 2, 4, TT.LOT);
        this.garage(b, 7, 1, 'spray', 'leonCustoms', 'Casa Leon Customs');
        this.park(b, 0, 6, 6, 2, 'v', 0.5);
        this.setLoc('leonCar', b, 7, 6); this.prop(b, 6, 5, 'tires', 0, 0, 0.5);
        break;
      }
      case 'leonWH': {
        this.bld(b, 0, 0, 8, 4, { style: 'warehouse2', roof: 'metal2', h: 9, door: 's', kind: 'warehouse', interior: 'warehouse', data: { locId: 'leonWH' }, label: 'Leones Storage', loc: 'leonWH', sign: 'LEON IMPORTS' });
        this.fill(b, 0, 4, 8, 4, TT.DIRT); this.cont(b, 0, 5, true, 2, r); this.cont(b, 3, 6, true, 3, r); this.park(b, 6, 5, 2, 2, 'v', 0.5, { kind: 'truck' });
        break;
      }
      case 'taqueria': {
        this.bld(b, 0, 0, 4, 4, { style: 'leon', roof: 'red', h: 6, door: 'n', sign: 'EL REY TAQUERIA', signFg: '#ffe14a', signBg: '#7a1f2b', kind: 'restaurant', interior: 'restaurant', data: { name: 'El Rey Taqueria' }, label: 'El Rey Taqueria', loc: 'taqueria', neon: '#ffb43a' });
        this.bld(b, 4, 0, 4, 4, { style: 'stucco2', roof: 'red', h: 8, door: 'n' });
        this.bld(b, 0, 5, 8, 3, { style: 'brick2', roof: 'tar', h: 12, door: 's' });
        this.fill(b, 0, 4, 8, 1, TT.ALLEY); this.prop(b, 1, 4, 'dumpster', 0, 0, 1.0);
        break;
      }
      case 'chopshop': {
        this.bld(b, 0, 0, 5, 4, { style: 'garage', roof: 'metal', h: 7, door: 's', sign: 'EASTSIDE AUTO', signBg: '#333', kind: 'chop', label: 'Eastside Auto', loc: 'chop' });
        this.fill(b, 0, 4, 8, 4, TT.DIRT); this.fill(b, 5, 0, 3, 4, TT.DIRT);
        this.setLoc('emerald', b, 6, 2); this.prop(b, 1, 5, 'tires', 0, 0, 0.5); this.prop(b, 3, 6, 'barrel', 0, 0, 0.5); this.prop(b, 7, 7, 'tires', 0, 0, 0.5);
        break;
      }
      case 'warehouse': case 'yardInd': {
        if (kind === 'warehouse') this.bld(b, 0, 0, 8, 4, { style: r.pick(['warehouse', 'warehouse2']), roof: r.pick(['metal', 'metal2']), h: r.range(7, 9), door: 'n' });
        else { this.bld(b, 0, 0, 3, 3, { style: 'concrete', roof: 'tar', h: 5, door: 'n' }); this.cont(b, 4, 0, true, 2, r); this.cont(b, 4, 2, true, 1, r); }
        this.cont(b, 0, 5, true, r.int(1, 2), r); this.cont(b, 0, 7, true, r.int(1, 3), r);
        this.park(b, 3, 5, 5, 1, 'h', 0.4, { kind: 'truck' });
        this.prop(b, 6, 7, 'barrel', 0, 0, 0.5);
        break;
      }
      case 'factory': {
        this.bld(b, 0, 0, 6, 6, { style: 'factory', roof: 'metal2', h: 11, door: ['w', 'n'] });
        this.smokestack(b, 6, 1, r.range(22, 30)); this.smokestack(b, 6, 4, r.range(18, 26));
        this.park(b, 0, 6, 6, 2, 'v', 0.35, { kind: 'truck' });
        break;
      }
      case 'crusher': {
        this.bld(b, 0, 0, 4, 3, { style: 'garage', roof: 'metal', h: 7, sign: 'EASTSIDE SCRAP', signFg: '#ffe14a', signBg: '#333' });
        this.fill(b, 4, 0, 4, 8, TT.DIRT);
        this.garage(b, 5, 1, 'export', 'crusher', 'Eastside Scrap & Export');
        this.cont(b, 0, 5, true, 2, r); this.cont(b, 0, 7, true, 1, r);
        break;
      }
      case 'docksWH': {
        this.bld(b, 0, 0, 8, 4, { style: 'warehouse', roof: 'metal', h: 10, door: 's', kind: 'warehouse', interior: 'warehouse', data: { locId: 'docksWH' }, label: 'Pier 9 Warehouse', loc: 'docksWH', sign: 'PIER 9' });
        this.fill(b, 0, 4, 8, 4, TT.DOCK); this.cont(b, 0, 6, true, 2, r); this.cont(b, 5, 6, true, 3, r);
        this.setLoc('docksYard', b, 3, 5);
        break;
      }
      case 'pier': {
        this.fill(b, 0, 0, 8, 8, TT.DOCK); this.crane(b, 3, 3);
        this.cont(b, 0, 7, true, 1, r); this.cont(b, 6, 0, false, 2, r);
        this.setLoc('pier', b, 3, 6);
        break;
      }
      case 'portOffice': {
        this.bld(b, 0, 0, 4, 4, { style: 'office2', roof: 'concrete', h: 10, door: 'n', sign: 'PORT AUTHORITY', signBg: '#204a5a' });
        this.fill(b, 4, 0, 4, 8, TT.DOCK); this.fill(b, 0, 4, 4, 4, TT.DOCK); this.cont(b, 4, 1, true, 2, r); this.cont(b, 4, 4, true, 1, r);
        this.park(b, 0, 5, 4, 2, 'v', 0.5, { kind: 'truck' });
        break;
      }
      case 'yard': {
        for (let x = 0; x < 8; x += 3) for (let y = 0; y < 8; y += 3) if (r() < 0.75) this.cont(b, x, y, r() < 0.5, r.int(1, 3), r);
        if (r() < 0.5) this.park(b, 2, 2, 1, 1, 'h', 0.4, { kind: 'truck' });
        break;
      }
      case 'dockwh': {
        this.bld(b, 0, 0, 8, 5, { style: r.pick(['warehouse', 'warehouse2']), roof: 'metal', h: 9, door: 'n' });
        this.cont(b, 0, 6, true, r.int(1, 3), r); this.cont(b, 3, 6, true, r.int(1, 2), r); this.cont(b, 6, 6, true, 1, r);
        break;
      }
    }
  }

  // =============== rendering ===============
  build(scene) {
    this.scene = scene;
    this.genHeights();
    const before = new Set(scene.children);
    this.buildGround(scene);
    this.buildBuildings(scene);
    this.buildProps(scene);
    // everything above was laid out on flat ground: lift it onto the terrain
    G.liftObjects(scene.children.filter((o) => !before.has(o) && !o.userData.terrain));
    this.buildings.forEach((b) => { b.baseH = G.hAt((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2); });
  }

  // ---------- terrain: a height per intersection, flat terraces per block ----------
  genHeights() {
    const NB = G.NB, M = NB + 1, U = G.U, rng = U.rng(4242);
    const BASE = [5, 1.5, 11, 3, 6.5, 0]; // west, south, old, downtown, east, docks
    let h = new Float32Array(M * M);
    for (let iy = 0; iy < M; iy++) for (let ix = 0; ix < M; ix++) {
      let sum = 0, n = 0;
      for (const [bx, by] of [[ix - 1, iy - 1], [ix, iy - 1], [ix - 1, iy], [ix, iy]]) { if (bx < 0 || by < 0 || bx >= NB || by >= NB) continue; sum += BASE[G.blockDistrict(bx, by)]; n++; }
      h[iy * M + ix] = sum / n + (rng() - 0.5) * 3.2;
    }
    // smooth, keep the shoreline low, then limit how steep any street gets
    for (let pass = 0; pass < 2; pass++) {
      const o = h.slice();
      for (let iy = 0; iy < M; iy++) for (let ix = 0; ix < M; ix++) {
        let s2 = o[iy * M + ix] * 2, n = 2;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = ix + dx, y = iy + dy; if (x < 0 || y < 0 || x >= M || y >= M) continue; s2 += o[y * M + x]; n++; }
        h[iy * M + ix] = s2 / n;
      }
    }
    for (let iy = 0; iy < M; iy++) for (let ix = 0; ix < M; ix++) {
      const edge = Math.min(ix, iy, NB - ix, NB - iy);
      const i = iy * M + ix;
      if (edge === 0) h[i] = Math.min(h[i], 0.6); else if (edge === 1) h[i] = Math.min(h[i], 4.5);
      h[i] = Math.max(0, h[i]);
      // docks and the waterfront stay at sea level for the cranes and containers
      if (ix >= 9 && iy >= 5) h[i] = Math.min(h[i], 0.4);
    }
    for (let it = 0; it < 6; it++) for (let iy = 0; iy < M; iy++) for (let ix = 0; ix < M; ix++) {
      for (const [dx, dy] of [[1, 0], [0, 1]]) { const x = ix + dx, y = iy + dy; if (x >= M || y >= M) continue; const a = iy * M + ix, c = y * M + x, d = h[c] - h[a]; if (Math.abs(d) > 4.2) { const k = (Math.abs(d) - 4.2) / 2 * Math.sign(d); h[a] += k; h[c] -= k; } }
    }
    for (let i = 0; i < h.length; i++) h[i] = Math.round(h[i] * 4) / 4;
    this.hN = h;
    // each block is a flat terrace at the average of its four corners
    this.plat = new Float32Array(NB * NB);
    for (let by = 0; by < NB; by++) for (let bx = 0; bx < NB; bx++) this.plat[by * NB + bx] = Math.round((h[by * M + bx] + h[by * M + bx + 1] + h[(by + 1) * M + bx] + h[(by + 1) * M + bx + 1]) / 4 * 2) / 2;
  }

  stamp(key, draw) {
    this._stamps = this._stamps || {};
    if (this._stamps[key]) return this._stamps[key];
    const c = G.Tex.canvas(16, 16), ctx = c.getContext('2d');
    draw(ctx, G.U.rng(key.length * 31 + key.charCodeAt(key.length - 1) * 7 + key.charCodeAt(0)));
    return (this._stamps[key] = ctx.getImageData(0, 0, 16, 16).data);
  }

  tileStamp(x, y) {
    const TT = G.TT, P = G.P, N = this.N, i = y * N + x, t = this.type[i], d = this.dist[i];
    const v = (((x * 73856093) ^ (y * 19349663)) >>> 0) % 4;
    const X = G.Tex;
    const asphalt = (ctx, r, base = '#3a3b40') => {
      X.noise(ctx, 0, 0, 16, 16, base, 0.07, r);
      for (let k = 0; k < 10; k++) { ctx.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)'; ctx.fillRect((r() * 16) | 0, (r() * 16) | 0, 1, 1); }
      if (r() < 0.3) { ctx.fillStyle = 'rgba(0,0,0,0.15)'; const a = (r() * 12) | 0, b = (r() * 12) | 0; ctx.fillRect(a, b, 3, 1); ctx.fillRect(a + 2, b + 1, 2, 1); }
      if (r() < 0.12) { ctx.fillStyle = 'rgba(20,20,24,0.5)'; ctx.fillRect(((r() * 10) | 0) + 2, ((r() * 10) | 0) + 2, 4, 3); }
    };
    switch (t) {
      case TT.ROAD: {
        const mx = x % P, my = y % P, R = G.R;
        // where the yellow centre line falls inside this tile (pixel row/col), or -1
        const cl = (m) => { const p = (R / 2 - m) * 16; return p < 0 || p > 16 ? -1 : Math.min(15, Math.max(0, Math.round(p) - (p >= 8 ? 1 : 0))); };
        // dashed white lane dividers halfway across each side of the road (R >= 4)
        const ld = (m) => { if (R < 4) return -1; for (const q of [R / 4, 3 * R / 4]) { const p = (q - m) * 16; if (p >= 0 && p <= 16) return Math.min(15, Math.max(0, Math.round(p) - (p >= 8 ? 1 : 0))); } return -1; };
        if (mx < R && my < R) return this.stamp('ri' + v, (c, r) => { asphalt(c, r); if (v === 0) { c.fillStyle = '#2e2f33'; c.fillRect(6, 6, 4, 4); c.fillStyle = '#4a4b50'; c.fillRect(7, 7, 2, 2); } });
        if (my < R) {
          if (mx === R || mx === P - 1) return this.stamp('ch' + my + v, (c, r) => { asphalt(c, r); c.fillStyle = '#dcdcd4'; for (let k = 1; k < 16; k += 4) c.fillRect(1, k, 14, 2); c.fillStyle = 'rgba(0,0,0,0.12)'; for (let k = 1; k < 16; k += 4) c.fillRect(1, k + 1, 14, 1); });
          const ly = cl(my), dy = (x % 2) ? ld(my) : -1;
          return this.stamp('rh' + my + v + (dy >= 0 ? 'd' : ''), (c, r) => { asphalt(c, r); if (dy >= 0) { c.fillStyle = '#d8d8d0'; c.fillRect(3, dy, 10, 1); } if (ly >= 0) { c.fillStyle = '#d9b43a'; c.fillRect(2, ly, 8, 1); if (R % 2) c.fillRect(2, ly + 1, 8, 1); } if (v === 1) { c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(0, my < R / 2 ? 3 : 11, 16, 2); } });
        }
        if (my === R || my === P - 1) return this.stamp('cv' + mx + v, (c, r) => { asphalt(c, r); c.fillStyle = '#dcdcd4'; for (let k = 1; k < 16; k += 4) c.fillRect(k, 1, 2, 14); c.fillStyle = 'rgba(0,0,0,0.12)'; for (let k = 1; k < 16; k += 4) c.fillRect(k + 1, 1, 1, 14); });
        const lx = cl(mx), dx = (y % 2) ? ld(mx) : -1;
        return this.stamp('rv' + mx + v + (dx >= 0 ? 'd' : ''), (c, r) => { asphalt(c, r); if (dx >= 0) { c.fillStyle = '#d8d8d0'; c.fillRect(dx, 3, 1, 10); } if (lx >= 0) { c.fillStyle = '#d9b43a'; c.fillRect(lx, 2, 1, 8); if (R % 2) c.fillRect(lx + 1, 2, 1, 8); } if (v === 1) { c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(mx < R / 2 ? 3 : 11, 0, 2, 16); } });
      }
      case TT.SIDE: {
        const isR = (a, b) => this.typeAt(a, b) === TT.ROAD;
        const m = (isR(x, y - 1) ? 1 : 0) | (isR(x + 1, y) ? 2 : 0) | (isR(x, y + 1) ? 4 : 0) | (isR(x - 1, y) ? 8 : 0);
        const base = ['#aaa79e', '#b0ab9f', '#a8978a', '#b4b2ac', '#8e8a80', '#8b8b87'][d];
        return this.stamp('sw' + m + d + v, (c, r) => {
          X.noise(c, 0, 0, 16, 16, base, 0.05, r);
          c.fillStyle = X.shade(base, 0.86); c.fillRect(0, 0, 16, 1); c.fillRect(0, 8, 16, 1); c.fillRect(0, 0, 1, 16); c.fillRect(8, 0, 1, 16);
          c.fillStyle = X.shade(base, 1.06); c.fillRect(1, 1, 7, 1); c.fillRect(9, 9, 7, 1);
          if (d === 2 || d === 3) { c.fillStyle = X.shade(base, 0.92); for (let k = 2; k < 16; k += 4) c.fillRect(k, 4, 1, 1); }
          if (r() < 0.25) { c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect((r() * 13) | 0, (r() * 13) | 0, 3, 2); }
          const curb = '#d2d0c6', k = '#4a4a4a';
          if (m & 1) { c.fillStyle = curb; c.fillRect(0, 0, 16, 2); c.fillStyle = k; c.fillRect(0, 0, 16, 1); }
          if (m & 4) { c.fillStyle = curb; c.fillRect(0, 14, 16, 2); c.fillStyle = k; c.fillRect(0, 15, 16, 1); }
          if (m & 8) { c.fillStyle = curb; c.fillRect(0, 0, 2, 16); c.fillStyle = k; c.fillRect(0, 0, 1, 16); }
          if (m & 2) { c.fillStyle = curb; c.fillRect(14, 0, 2, 16); c.fillStyle = k; c.fillRect(15, 0, 1, 16); }
        });
      }
      case TT.GRASS: return this.stamp('gr' + d + v, (c, r) => {
        const g = d === 2 ? '#5a7438' : d === 1 ? '#6a8a3a' : '#4f8034';
        X.noise(c, 0, 0, 16, 16, g, 0.16, r);
        for (let k = 0; k < 14; k++) { c.fillStyle = r() < 0.5 ? X.shade(g, 1.2) : X.shade(g, 0.8); const a = (r() * 16) | 0, b = (r() * 15) | 0; c.fillRect(a, b, 1, 2); }
        if (r() < 0.4) { c.fillStyle = r() < 0.5 ? '#e8d84a' : r() < 0.5 ? '#f2f2f2' : '#e86a8a'; c.fillRect((r() * 15) | 0, (r() * 15) | 0, 1, 1); }
      });
      case TT.LOT: return this.stamp('lt' + d + v, (c, r) => { X.noise(c, 0, 0, 16, 16, d === 4 ? '#77705f' : d === 2 ? '#7a756c' : '#828079', 0.07, r); if (r() < 0.5) { c.fillStyle = 'rgba(0,0,0,0.13)'; c.fillRect((r() * 12) | 0, (r() * 14) | 0, 4, 1); } if (r() < 0.2) { c.fillStyle = 'rgba(30,25,20,0.25)'; c.fillRect(((r() * 10) | 0) + 3, ((r() * 10) | 0) + 3, 4, 3); } });
      case TT.PLAZA: return this.stamp('pz' + v, (c, r) => { X.noise(c, 0, 0, 16, 16, '#b8b4aa', 0.04, r); c.fillStyle = '#a29e94'; for (let k = 0; k < 16; k += 8) { c.fillRect(0, k, 16, 1); c.fillRect(k, 0, 1, 16); } c.fillStyle = '#c8c4ba'; c.fillRect(4, 4, 1, 1); c.fillRect(12, 12, 1, 1); });
      case TT.PATH: return this.stamp('ph' + v, (c, r) => { X.noise(c, 0, 0, 16, 16, '#b09a78', 0.1, r); for (let k = 0; k < 8; k++) { c.fillStyle = 'rgba(80,60,40,0.25)'; c.fillRect((r() * 16) | 0, (r() * 16) | 0, 1, 1); } });
      case TT.COURT: return this.stamp('ct' + v, (c, r) => { X.noise(c, 0, 0, 16, 16, '#2f6a52', 0.04, r); });
      case TT.DIRT: return this.stamp('dt' + v, (c, r) => { X.noise(c, 0, 0, 16, 16, '#7a6648', 0.18, r); c.fillStyle = '#5a4a32'; for (let k = 0; k < 6; k++) c.fillRect((r() * 16) | 0, (r() * 16) | 0, 1, 1); if (r() < 0.3) { c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, (r() * 14) | 0, 16, 1); } });
      case TT.DOCK: return this.stamp('dk' + v, (c, r) => { X.noise(c, 0, 0, 16, 16, '#6f6d67', 0.07, r); c.fillStyle = '#5c5a55'; c.fillRect(0, 15, 16, 1); c.fillRect(15, 0, 1, 16); if (v === 0) { c.fillStyle = '#c9a32a'; c.fillRect(0, 7, 16, 1); } if (r() < 0.3) { c.fillStyle = 'rgba(90,50,30,0.3)'; c.fillRect((r() * 12) | 0, (r() * 12) | 0, 4, 2); } });
      case TT.PARK: {
        const o = this.vari[i];
        return this.stamp('pk' + o + v, (c, r) => { asphalt(c, r, '#45464b'); c.fillStyle = '#d8d8d0'; if (o === 1) { c.fillRect(0, 1, 1, 14); } else { c.fillRect(1, 0, 14, 1); } if (r() < 0.3) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(5, 5, 5, 4); } });
      }
      case TT.ALLEY: return this.stamp('al' + v, (c, r) => { X.noise(c, 0, 0, 16, 16, '#58544e', 0.14, r); if (r() < 0.5) { c.fillStyle = '#46505a'; c.fillRect(4, 6, 5, 2); c.fillRect(5, 8, 3, 1); } c.fillStyle = 'rgba(0,0,0,0.1)'; c.fillRect(7, 0, 2, 16); });
      case TT.WATER: return this.stamp('wt' + v, (c, r) => { X.noise(c, 0, 0, 16, 16, '#2a6688', 0.06, r); c.fillStyle = '#5a9abb'; c.fillRect((r() * 12) | 0, (r() * 14) | 0, 3, 1); });
      default: return this.stamp('bf', (c, r) => { X.noise(c, 0, 0, 16, 16, '#2e2e30', 0.1, r); });
    }
  }

  roundCorners(D, rowB, px0, py0, pw, ph) {
    const RC = G.CORNER * 16, TT = G.TT; // radius in pixels
    const rng = G.U.rng(px0 * 31 + py0 + 7);
    for (const bl of this.blocks) {
      const X0 = bl.ox * 16, Y0 = bl.oy * 16, X1 = (bl.ox + 10) * 16, Y1 = (bl.oy + 10) * 16;
      for (const [cxp, cyp, sx, sy, tx, ty] of [[X0, Y0, 1, 1, bl.ox, bl.oy], [X1, Y0, -1, 1, bl.ox + 9, bl.oy], [X0, Y1, 1, -1, bl.ox, bl.oy + 9], [X1, Y1, -1, -1, bl.ox + 9, bl.oy + 9]]) {
        if (this.typeAt(tx, ty) !== TT.SIDE) continue;
        const ccx = cxp + sx * RC, ccy = cyp + sy * RC;
        for (let j = 0; j < RC; j++) for (let i = 0; i < RC; i++) {
          const gx = sx > 0 ? cxp + i : cxp - 1 - i, gy = sy > 0 ? cyp + j : cyp - 1 - j;
          const lx = gx - px0, ly = gy - py0; if (lx < 0 || ly < 0 || lx >= pw || ly >= ph) continue;
          const d = Math.hypot(gx + 0.5 - ccx, gy + 0.5 - ccy); if (d < RC - 2.2) continue;
          const o = ly * rowB + lx * 4;
          let c;
          if (d >= RC) { const n = 54 + ((rng() * 9) | 0); c = [n + 4, n + 5, n + 10]; }
          else if (d >= RC - 0.9) c = [74, 74, 74];
          else c = [210, 208, 198];
          D[o] = c[0]; D[o + 1] = c[1]; D[o + 2] = c[2];
        }
      }
    }
  }
  buildGround(scene) {
    const N = this.N, CH = 64, T = G.T, TT = G.TT;
    this.groundMeshes = [];
    this.groundMat = [];
    for (let cy = 0; cy * CH < N; cy++) for (let cx = 0; cx * CH < N; cx++) {
      const w = Math.min(CH, N - cx * CH), h = Math.min(CH, N - cy * CH);
      const c = G.Tex.canvas(w * 16, h * 16), ctx = c.getContext('2d');
      const img = ctx.createImageData(w * 16, h * 16), D = img.data, rowB = w * 16 * 4;
      for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
        const s = this.tileStamp(cx * CH + tx, cy * CH + ty);
        for (let r = 0; r < 16; r++) D.set(s.subarray(r * 64, r * 64 + 64), (ty * 16 + r) * rowB + tx * 64);
      }
      // rounded kerbs: cut a quarter circle of road into each block's corners
      this.roundCorners(D, rowB, cx * CH * 16, cy * CH * 16, w * 16, h * 16);
      // baked ambient occlusion: darken ground hugging buildings and containers
      for (let ty = 0; ty < h; ty++) for (let tx = 0; tx < w; tx++) {
        const gx = cx * CH + tx, gy = cy * CH + ty;
        if (this.grid.solidAt(gx, gy) === 1) continue;
        const sol = (a, b) => this.grid.solidAt(a, b) === 1 && this.typeAt(a, b) !== 0;
        const nN = sol(gx, gy - 1), nS = sol(gx, gy + 1), nW = sol(gx - 1, gy), nE = sol(gx + 1, gy);
        const dNW = sol(gx - 1, gy - 1), dNE = sol(gx + 1, gy - 1), dSW = sol(gx - 1, gy + 1), dSE = sol(gx + 1, gy + 1);
        if (!(nN || nS || nW || nE || dNW || dNE || dSW || dSE)) continue;
        for (let py = 0; py < 16; py++) for (let qx = 0; qx < 16; qx++) {
          let a = 0;
          if (nN) a = Math.max(a, 1 - py / 7); if (nS) a = Math.max(a, 1 - (15 - py) / 7);
          if (nW) a = Math.max(a, 1 - qx / 7); if (nE) a = Math.max(a, 1 - (15 - qx) / 7);
          if (dNW) a = Math.max(a, 1 - Math.hypot(qx, py) / 7); if (dNE) a = Math.max(a, 1 - Math.hypot(15 - qx, py) / 7);
          if (dSW) a = Math.max(a, 1 - Math.hypot(qx, 15 - py) / 7); if (dSE) a = Math.max(a, 1 - Math.hypot(15 - qx, 15 - py) / 7);
          if (a <= 0) continue;
          const f = 1 - a * a * 0.42, o = (ty * 16 + py) * rowB + (tx * 16 + qx) * 4;
          D[o] *= f; D[o + 1] *= f; D[o + 2] *= f;
        }
      }
      ctx.putImageData(img, 0, 0);
      const t = G.Tex.tex(c, false); t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
      const mat = new THREE.MeshPhongMaterial({ map: t, shininess: 10, specular: 0x111111 });
      this.groundMat.push(mat);
      const geo = new THREE.PlaneGeometry(w * T, h * T, w, h);
      const ox0 = cx * CH * T + w * T / 2, oz0 = cy * CH * T + h * T / 2, gp = geo.attributes.position;
      // plane is rotated -90deg about x: local (x, y, z) -> world (x, z, -y)
      for (let k = 0; k < gp.count; k++) gp.setZ(k, G.hAt(ox0 + gp.getX(k), oz0 - gp.getY(k)));
      gp.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2; m.position.set(ox0, 0, oz0); m.userData.terrain = true;
      m.receiveShadow = true; scene.add(m); this.groundMeshes.push(m);
    }
    // sea
    const wt = G.Tex.water(); wt.repeat.set(400, 400);
    this.waterTex = wt;
    this.seaMat = new THREE.MeshPhongMaterial({ map: wt, shininess: 60, specular: 0x446688 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), this.seaMat);
    sea.rotation.x = -Math.PI / 2; sea.position.set(N * T / 2, -0.6, N * T / 2); sea.userData.terrain = true; scene.add(sea);
    const rimMat = new THREE.MeshLambertMaterial({ color: 0x55534e });
    const L = N * T;
    [[L / 2, -0.6, L + 0.6, 1.2], [L / 2, L + 0.6, L + 0.6, 1.2], [-0.6, L / 2, 1.2, L], [L + 0.6, L / 2, 1.2, L]].forEach(([x, z, w, d]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.4, d), rimMat); m.position.set(x, -0.1, z); m.userData.terrain = true; scene.add(m);
    });
    // basketball courts (painted lines)
    this.courts.forEach((ct) => {
      const c = G.Tex.canvas(96, 80), x = c.getContext('2d');
      x.fillStyle = '#2f6a52'; x.fillRect(0, 0, 96, 80); x.fillStyle = '#b8523a'; x.fillRect(6, 6, 84, 68);
      x.strokeStyle = '#f2f2f2'; x.lineWidth = 1; x.strokeRect(6.5, 6.5, 83, 67); x.beginPath(); x.moveTo(48.5, 6); x.lineTo(48.5, 74); x.stroke();
      x.beginPath(); x.arc(48.5, 40.5, 9, 0, Math.PI * 2); x.stroke();
      [[6.5, 1], [89.5, -1]].forEach(([bx, s]) => { x.fillStyle = '#2f6a52'; x.fillRect(s > 0 ? 7 : 72, 31, 17, 19); x.strokeRect(s > 0 ? 6.5 : 72.5, 30.5, 17, 20); x.beginPath(); x.arc(bx, 40.5, 26, s > 0 ? -Math.PI / 2 : Math.PI / 2, s > 0 ? Math.PI / 2 : Math.PI * 1.5); x.stroke(); });
      x.fillStyle = '#e8c547'; G.Tex.drawText(x, 'BRASS', 39, 60, '#e8c547');
      const t = G.Tex.tex(c, false); t.minFilter = THREE.LinearFilter;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(ct.w, ct.d), new THREE.MeshPhongMaterial({ map: t, shininess: 30, specular: 0x222222 }));
      m.rotation.x = -Math.PI / 2; m.position.set(ct.x + ct.w / 2, 0.03, ct.z + ct.d / 2); m.receiveShadow = true; scene.add(m);
    });
  }

  wallMat(style, variant) {
    this._wm = this._wm || {}; const k = style + variant;
    if (this._wm[k]) return this._wm[k];
    const w = G.Tex.wall(style, variant);
    const glassy = style.startsWith('glass') || style === 'renewal';
    const m = new THREE.MeshPhongMaterial({ map: w.map, emissive: 0xffffff, emissiveMap: w.em, emissiveIntensity: 0, shininess: glassy ? 60 : 6, specular: glassy ? 0x556677 : 0x0a0a0a });
    (this.nightMats = this.nightMats || []).push(m);
    return (this._wm[k] = m);
  }
  roofMat(name, dbl) {
    this._rm = this._rm || {}; const k = name + (dbl ? 'd' : '');
    if (this._rm[k]) return this._rm[k];
    return (this._rm[k] = new THREE.MeshLambertMaterial({ map: G.Tex.roof(name), side: dbl ? THREE.DoubleSide : THREE.FrontSide }));
  }
  transMat(m) {
    if (Array.isArray(m)) return m.map((x) => this.transMat(x));
    if (!m.userData.trans) { const t = m.clone(); t.transparent = true; t.opacity = 0.25; t.depthWrite = false; m.userData.trans = t; (this.nightMats || []).push(t); }
    return m.userData.trans;
  }

  prism(W, D, ph) {
    const hw = W / 2, hd = D / 2, pos = [], uv = [];
    const tri = (a, b, c, ua, ub, uc) => { pos.push(...a, ...b, ...c); uv.push(...ua, ...ub, ...uc); };
    const sl = Math.hypot(hd, ph) / 8, su = W / 8;
    tri([-hw, 0, -hd], [hw, 0, -hd], [hw, ph, 0], [0, 0], [su, 0], [su, sl]); tri([-hw, 0, -hd], [hw, ph, 0], [-hw, ph, 0], [0, 0], [su, sl], [0, sl]);
    tri([hw, 0, hd], [-hw, 0, hd], [-hw, ph, 0], [0, 0], [su, 0], [su, sl]); tri([hw, 0, hd], [-hw, ph, 0], [hw, ph, 0], [0, 0], [su, sl], [0, sl]);
    const g0 = pos.length / 3;
    tri([-hw, 0, -hd], [-hw, 0, hd], [-hw, ph, 0], [0, 0], [D / 8, 0], [D / 16, ph / 8]);
    tri([hw, 0, hd], [hw, 0, -hd], [hw, ph, 0], [0, 0], [D / 8, 0], [D / 16, ph / 8]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals(); g.addGroup(0, g0, 0); g.addGroup(g0, pos.length / 3 - g0, 1);
    return g;
  }

  buildBuildings(scene) {
    const T = G.T;
    const roofBits = []; // rooftop AC units, water towers, antennas
    const corn = [];
    this.buildings.forEach((b, n) => {
      const W = b.w * T, D = b.h * T, H = b.height;
      const wall = this.wallMat(b.style, n % 3), roof = this.roofMat(b.roof);
      const geo = G.boxUV(new THREE.BoxGeometry(W, H, D), W, H, D, 8, 8, 8);
      const mesh = new THREE.Mesh(geo, [wall, wall, roof, roof, wall, wall]);
      mesh.position.set(b.x0 * T + W / 2, H / 2, b.z0 * T + D / 2);
      mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh);
      b.meshes = [mesh]; b.top = b.top || null; let topH = H;
      b.minX = b.x0 * T; b.maxX = b.minX + W; b.minZ = b.z0 * T; b.maxZ = b.minZ + D;
      if (b.pitched) {
        const ph = 2.4 + (b.style === 'stone' ? 3 : 0), alongX = W >= D;
        const pg = alongX ? this.prism(W + 0.4, D + 0.4, ph) : this.prism(D + 0.4, W + 0.4, ph);
        const wallD = this.roofMat(b.style + '_g', true); wallD.map = wall.map;
        const pm = new THREE.Mesh(pg, [this.roofMat(b.roof, true), wallD]);
        pm.position.set(mesh.position.x, H, mesh.position.z); if (!alongX) pm.rotation.y = Math.PI / 2;
        pm.castShadow = true; pm.receiveShadow = true; scene.add(pm); b.meshes.push(pm); topH = H + ph;
      } else {
        // cornice ledge + rooftop clutter
        corn.push({ x: mesh.position.x, z: mesh.position.z, y: H, w: W + 0.5, d: D + 0.5 });
        const r = G.U.rng(n * 31 + 7);
        const k = b.style;
        const nAc = W * D > 300 ? 3 : 1 + (r() < 0.5 ? 1 : 0);
        for (let i = 0; i < nAc; i++) roofBits.push({ t: 'ac', x: b.minX + 2 + r() * (W - 4), z: b.minZ + 2 + r() * (D - 4), y: H, ry: r() < 0.5 ? 0 : Math.PI / 2 });
        if ((k === 'brick' || k === 'brick2' || k === 'apartment' || k === 'projects') && r() < 0.6) roofBits.push({ t: 'tank', x: b.minX + 3 + r() * (W - 6), z: b.minZ + 3 + r() * (D - 6), y: H });
        if (H > 40 && r() < 0.7) roofBits.push({ t: 'ant', x: b.minX + W * 0.7, z: b.minZ + D * 0.3, y: H, h: 6 + r() * 8 });
      }
      if (b.top) {
        const t = b.top, w2 = t.w * T, d2 = t.h * T;
        const g2 = G.boxUV(new THREE.BoxGeometry(w2, t.height, d2), w2, t.height, d2, 8, 8, 8);
        const m2 = new THREE.Mesh(g2, [wall, wall, roof, roof, wall, wall]);
        m2.position.set((b.x0 + t.lx) * T + w2 / 2, H + t.height / 2, (b.z0 + t.ly) * T + d2 / 2);
        m2.castShadow = true; scene.add(m2); b.meshes.push(m2); topH = Math.max(topH, H + t.height);
        if (b.style === 'stone') { // steeple spire
          const sp = new THREE.Mesh(new THREE.ConeGeometry(w2 * 0.62, 8, 4), this.roofMat('slate')); sp.rotation.y = Math.PI / 4;
          sp.position.set(m2.position.x, H + t.height + 4, m2.position.z); sp.castShadow = true; scene.add(sp); b.meshes.push(sp); topH = H + t.height + 8;
        }
      }
      b.topH = topH;
      if (b.sign) {
        const st = G.Tex.sign(b.sign, b.signFg || '#ffffff', b.signBg || '#222222');
        const tw = st.userData.w, th = st.userData.h;
        const s = Math.min(0.55, (W * 0.9) / tw, (D * 0.7) / th);
        const sm = new THREE.Mesh(new THREE.PlaneGeometry(tw * s, th * s), new THREE.MeshBasicMaterial({ map: st }));
        sm.rotation.x = -Math.PI / 2;
        sm.position.set(mesh.position.x, (b.pitched ? H + 2.5 : H) + 0.3, mesh.position.z);
        if (b.pitched) { sm.position.y = topH + 0.2; }
        scene.add(sm); b.meshes.push(sm); b.signMesh = sm;
      }
      b.meshes.forEach((m) => { m.userData.op = m.material; });
    });
    // instanced cornices
    if (corn.length) {
      const cm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x5c5a56 }), corn.length);
      const dm = new THREE.Object3D();
      corn.forEach((c, i) => { dm.position.set(c.x, c.y + 0.25, c.z); dm.scale.set(c.w, 0.5, c.d); dm.updateMatrix(); cm.setMatrixAt(i, dm.matrix); });
      cm.receiveShadow = true; scene.add(cm); this.cornices = cm;
    }
    this.roofBits = roofBits;
  }

  buildProps(scene) {
    const T = G.T, dummy = new THREE.Object3D(), col = new THREE.Color();
    const inst = (geo, mat, list, fn, shadow = true) => {
      if (!list.length) return null;
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((p, i) => { dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); const c = fn(p, i); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (c != null) m.setColorAt(i, col.setHex(c)); });
      m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m;
    };
    // trees: trunk + two-tone layered canopy; palms in South Carlington
    const leafy = this.trees.filter((t) => !t.palm), palms = this.trees.filter((t) => t.palm);
    const greens = [0x3f7a2e, 0x2f6a35, 0x5a8a2a];
    const mTrunk = inst(new THREE.CylinderGeometry(0.22, 0.32, 2.4, 6), new THREE.MeshLambertMaterial({ color: 0x5a3a22 }), leafy, (t) => { dummy.position.set(t.x, 1.2 * t.s, t.z); dummy.scale.set(1, t.s, 1); });
    const canopyGeo = new THREE.IcosahedronGeometry(1.7, 1);
    const mCan1 = inst(canopyGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), leafy, (t, i) => { dummy.position.set(t.x, 2.7 * t.s + 0.6, t.z); dummy.scale.set(t.s, t.s * 0.85, t.s); dummy.rotation.set(0, i, 0); return greens[t.c]; });
    const mCan2 = inst(new THREE.IcosahedronGeometry(1.1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), leafy, (t, i) => { dummy.position.set(t.x + 0.4, 3.9 * t.s + 0.6, t.z - 0.3); dummy.scale.set(t.s, t.s * 0.8, t.s); dummy.rotation.set(0, i * 2, 0); return G.U.lerp(0, 1, 1) && [0x5a9a3a, 0x4a8a45, 0x7aa83a][t.c]; });
    const mPalm = inst(new THREE.CylinderGeometry(0.16, 0.26, 6, 5), new THREE.MeshLambertMaterial({ color: 0x8a6a42 }), palms, (t) => { dummy.position.set(t.x, 3 * t.s, t.z); dummy.scale.set(1, t.s, 1); dummy.rotation.set(0.08, 0, 0.06); });
    const mFrond = inst(new THREE.ConeGeometry(2.4, 1.2, 7), new THREE.MeshLambertMaterial({ color: 0x4f8a2a, flatShading: true }), palms, (t, i) => { dummy.position.set(t.x, 6 * t.s, t.z); dummy.scale.set(t.s, t.s, t.s); dummy.rotation.set(Math.PI, i, 0); });
    // street lamps: arm reaching over the road
    const lamps = [];
    this.blocks.forEach((b) => {
      const { ox, oy } = b;
      lamps.push([(ox + 5) * T, oy * T + 0.5, 0, -1], [(ox + 5) * T, (oy + 10) * T - 0.5, 0, 1], [ox * T + 0.5, (oy + 5) * T, -1, 0], [(ox + 10) * T - 0.5, (oy + 5) * T, 1, 0]);
    });
    const lampCircles = [];
    this.lamps = lamps.map(([x, z, dx, dz]) => [x + dx * 1.6, z + dz * 1.6]); // light position (head)
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.16, 5.4, 6), new THREE.MeshLambertMaterial({ color: 0x3a3d42 }), lamps.length);
    const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 1.8), new THREE.MeshLambertMaterial({ color: 0x3a3d42 }), lamps.length);
    const head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.22, 0.5), new THREE.MeshLambertMaterial({ color: 0x9aa0a8, emissive: 0xffd88a, emissiveIntensity: 0 }), lamps.length);
    this.lampHeadMat = head.material;
    this.glowMat = new THREE.MeshBasicMaterial({ map: G.Tex.glow(), color: 0xffcf7a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(13, 13), this.glowMat, lamps.length);
    lamps.forEach(([x, z, dx, dz], i) => {
      const ry = Math.atan2(dx, dz);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.position.set(x, 2.7, z); dummy.updateMatrix(); pole.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x + dx * 0.8, 5.35, z + dz * 0.8); dummy.rotation.set(0, ry, 0); dummy.updateMatrix(); arm.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x + dx * 1.6, 5.25, z + dz * 1.6); dummy.updateMatrix(); head.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x + dx * 1.6, 0.07, z + dz * 1.6); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.updateMatrix(); glow.setMatrixAt(i, dummy.matrix);
      lampCircles.push(this.grid.addCircle(x, z, 0.25));
    });
    pole.castShadow = true; scene.add(pole); scene.add(arm); scene.add(head); scene.add(glow);
    // traffic lights
    const tl = [];
    for (let iy = 0; iy <= G.NB; iy++) for (let ix = 0; ix <= G.NB; ix++) {
      const cx = G.icx(ix), cz = G.icx(iy), o = G.EDGE + G.CORNER * T * 0.36;
      [[-1, -1, 'ns'], [1, -1, 'ew'], [1, 1, 'ns'], [-1, 1, 'ew']].forEach(([sx, sz, ax]) => {
        const x = cx + sx * o, z = cz + sz * o;
        const tx = Math.floor(x / T), tz = Math.floor(z / T);
        if (this.typeAt(tx, tz) !== G.TT.SIDE) return;
        tl.push({ x, z, ix, iy, ax });
      });
    }
    this.tlights = tl;
    const tpole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.13, 4.2, 6), new THREE.MeshLambertMaterial({ color: 0x2b2d31 }), tl.length);
    const tbox = new THREE.InstancedMesh(new THREE.BoxGeometry(0.75, 0.9, 0.75), new THREE.MeshLambertMaterial({ color: 0x1f2124 }), tl.length);
    const thead = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.2, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff }), tl.length);
    tl.forEach((l, i) => {
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
      dummy.position.set(l.x, 2.1, l.z); dummy.updateMatrix(); tpole.setMatrixAt(i, dummy.matrix);
      dummy.position.set(l.x, 4.4, l.z); dummy.updateMatrix(); tbox.setMatrixAt(i, dummy.matrix);
      dummy.position.set(l.x, 4.9, l.z); dummy.updateMatrix(); thead.setMatrixAt(i, dummy.matrix); thead.setColorAt(i, col.setHex(0x22aa22));
      l.circle = this.grid.addCircle(l.x, l.z, 0.22);
    });
    tpole.castShadow = true; scene.add(tpole); scene.add(tbox); scene.add(thead); this.tlHeads = thead;
    // containers
    if (this.containers.length) {
      const cm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: G.Tex.container() }), this.containers.length);
      this.containers.forEach((c, i) => {
        dummy.rotation.set(0, c.horiz ? 0 : Math.PI / 2, 0); dummy.scale.set(7.6, 2.6, 3.4);
        dummy.position.set(c.x, c.y + 1.3, c.z); dummy.updateMatrix(); cm.setMatrixAt(i, dummy.matrix); cm.setColorAt(i, col.setHex(c.color));
      });
      cm.castShadow = cm.receiveShadow = true; scene.add(cm);
    }
    // small box props
    const PR = { pump: [0.8, 1.5, 0.6, 0xc0392b], dumpster: [2.2, 1.5, 1.3, 0x2f6b3a], bench: [2, 0.6, 0.7, 0x7a5232], booth: [2.4, 2.6, 2.4, 0x8a8f96], barrel: [0.9, 1.1, 0.9, 0x3d5a8a], rubble: [1.8, 0.5, 1.6, 0x6a645a], hydrant: [0.4, 0.8, 0.4, 0xd0302a], trash: [0.6, 0.9, 0.6, 0x3a4a3a], newsbox: [0.6, 1.0, 0.5, 0x2a5aa0], mailbox: [0.6, 1.1, 0.5, 0x2a3f8a], planter: [1.4, 0.7, 1.4, 0x8a7a6a], grave: [0.8, 1.0, 0.25, 0x9a9890], grill: [0.8, 0.9, 0.6, 0x222222], boombox: [0.8, 0.5, 0.35, 0x1c1c1c], tires: [1.1, 0.7, 1.1, 0x1a1a1a] };
    const boxes = this.props.filter((p) => PR[p.kind]);
    const mBox = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), boxes, (p) => { const s = PR[p.kind]; dummy.scale.set(s[0], s[1], s[2]); dummy.position.set(p.x, s[1] / 2, p.z); dummy.rotation.set(0, p.rot || 0, 0); return s[3]; });
    // planter bushes + bench backs
    const mBush = inst(new THREE.IcosahedronGeometry(0.7, 0), new THREE.MeshLambertMaterial({ color: 0x3f7a2e, flatShading: true }), this.props.filter((p) => p.kind === 'planter'), (p) => { dummy.position.set(p.x, 1.1, p.z); });
    // ---- breakables: things a car can knock over (see breakables.js) ----
    const brk = this.breakables = [];
    const add = (kind, x, z, r, parts, circle, extra) => { if (circle) circle.brk = true; brk.push(Object.assign({ kind, x, z, r, parts: parts.filter((p) => p[0]), circle }, extra)); };
    lamps.forEach(([x, z], i) => add('lamp', x, z, 0.3, [[pole, i], [arm, i], [head, i]], lampCircles[i], { lamp: i, hide: [[glow, i]] }));
    tl.forEach((l, i) => add('tlight', l.x, l.z, 0.3, [[tpole, i], [tbox, i], [thead, i]], l.circle, {}));
    leafy.forEach((t, i) => add('tree', t.x, t.z, t.circle ? t.circle.r : 0.5, [[mTrunk, i], [mCan1, i], [mCan2, i]], t.circle, { h: 4.5 * t.s }));
    palms.forEach((t, i) => add('palm', t.x, t.z, t.circle ? t.circle.r : 0.5, [[mPalm, i], [mFrond, i]], t.circle, { h: 6.5 * t.s }));
    const SMALL = { hydrant: 1, trash: 1, newsbox: 1, mailbox: 1, bench: 1, barrel: 1, planter: 1, tires: 1, grill: 1, boombox: 1, pump: 1, dumpster: 1, booth: 1 };
    const planters = this.props.filter((p) => p.kind === 'planter');
    boxes.forEach((p, i) => { if (!SMALL[p.kind]) return; const parts = [[mBox, i]]; if (p.kind === 'planter') parts.push([mBush, planters.indexOf(p)]); add(p.kind, p.x, p.z, p.circle ? p.circle.r : 0.5, parts, p.circle, {}); });
    // basketball hoops
    this.props.filter((p) => p.kind === 'hoop').forEach((p) => {
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4, 6), new THREE.MeshLambertMaterial({ color: 0x444a52 })); post.position.y = 2; g.add(post);
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.3, 2), new THREE.MeshLambertMaterial({ color: 0xf2f2f2 })); board.position.set(0.5, 3.8, 0); g.add(board);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 4, 10), new THREE.MeshLambertMaterial({ color: 0xe0582a })); rim.rotation.x = Math.PI / 2; rim.position.set(1.0, 3.4, 0); g.add(rim);
      g.position.set(p.x, 0, p.z); g.rotation.y = p.rot || 0; g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); scene.add(g);
    });
    // fountains
    this.props.filter((p) => p.kind === 'fountain').forEach((p) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.6, 14), new THREE.MeshLambertMaterial({ color: 0xbab4a8 })); base.position.set(p.x, 0.3, p.z); scene.add(base);
      const w = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.1, 14), new THREE.MeshPhongMaterial({ color: 0x4a8ab0, shininess: 80 })); w.position.set(p.x, 0.62, p.z); scene.add(w);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 1.8, 8), new THREE.MeshLambertMaterial({ color: 0xbab4a8 })); c.position.set(p.x, 1.2, p.z); scene.add(c);
      (this.fountains = this.fountains || []).push(p);
    });
    // rooftop clutter
    const rb = this.roofBits || [];
    inst(new THREE.BoxGeometry(1.8, 1.1, 1.3), new THREE.MeshLambertMaterial({ color: 0xb8bcc0 }), rb.filter((b) => b.t === 'ac'), (b) => { dummy.position.set(b.x, b.y + 0.55, b.z); dummy.rotation.set(0, b.ry, 0); });
    const tanks = rb.filter((b) => b.t === 'tank');
    inst(new THREE.CylinderGeometry(1.2, 1.2, 2.4, 10), new THREE.MeshLambertMaterial({ color: 0x7a5a3a }), tanks, (b) => { dummy.position.set(b.x, b.y + 2.6, b.z); });
    inst(new THREE.ConeGeometry(1.3, 0.8, 10), new THREE.MeshLambertMaterial({ color: 0x5a4028 }), tanks, (b) => { dummy.position.set(b.x, b.y + 4.2, b.z); });
    inst(new THREE.BoxGeometry(2, 1.4, 2), new THREE.MeshLambertMaterial({ color: 0x3a3a3a }), tanks, (b) => { dummy.position.set(b.x, b.y + 0.7, b.z); dummy.scale.set(1, 1, 1); });
    const ants = rb.filter((b) => b.t === 'ant');
    inst(new THREE.CylinderGeometry(0.08, 0.12, 1, 5), new THREE.MeshLambertMaterial({ color: 0x9a9ea2 }), ants, (b) => { dummy.position.set(b.x, b.y + b.h / 2, b.z); dummy.scale.set(1, b.h, 1); });
    this.antTips = ants.map((b) => ({ x: b.x, y: b.y + b.h, z: b.z }));
    if (ants.length) {
      this.blinkMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
      inst(new THREE.SphereGeometry(0.3, 6, 4), this.blinkMat, ants, (b) => { dummy.position.set(b.x, b.y + b.h, b.z); }, false);
    }
    // smokestacks
    const stackTex = (() => { const c = G.Tex.canvas(8, 16), x = c.getContext('2d'); for (let y = 0; y < 16; y++) { x.fillStyle = (y >> 2) % 2 ? '#b8382a' : '#d9d4c8'; x.fillRect(0, y, 8, 1); } return G.Tex.tex(c); })();
    this.stacks.forEach((s) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, s.h, 10), new THREE.MeshLambertMaterial({ map: stackTex }));
      m.position.set(s.x, s.h / 2, s.z); m.castShadow = true; scene.add(m);
    });
    // gas canopies with under-lights
    this.canopies.forEach((c) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(c.w, 0.5, c.d), new THREE.MeshLambertMaterial({ color: 0xd8d8d0, emissive: 0xfff2d0, emissiveIntensity: 0 }));
      m.position.set(c.x + c.w / 2 - 6, 5, c.z); m.castShadow = true; scene.add(m); (this.nightMats = this.nightMats || []).push(m.material);
      const s = new THREE.Mesh(new THREE.BoxGeometry(c.w, 0.6, 0.2), new THREE.MeshLambertMaterial({ color: 0xb8301f })); s.position.set(m.position.x, 5, c.z + c.d / 2); scene.add(s);
      [[-c.w / 2 + 2, -c.d / 2 + 2], [c.w / 2 - 2, -c.d / 2 + 2], [-c.w / 2 + 2, c.d / 2 - 2], [c.w / 2 - 2, c.d / 2 - 2]].forEach(([dx, dz]) => { const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5, 0.4), s.material); p.position.set(m.position.x + dx, 2.5, c.z + dz); scene.add(p); });
      this.neons.push({ x: m.position.x, z: c.z, color: '#fff2d0', big: true });
    });
    // cranes
    const craneMat = new THREE.MeshLambertMaterial({ color: 0xd88a1e });
    this.cranes.forEach((c) => {
      const parts = [];
      [[-3, -3], [3, -3], [-3, 3], [3, 3]].forEach(([dx, dz]) => { const g = new THREE.BoxGeometry(0.8, 16, 0.8); g.translate(dx, 8, dz); parts.push(g); });
      const top = new THREE.BoxGeometry(7.6, 1.2, 7.6); top.translate(0, 16.5, 0); parts.push(top);
      const boom = new THREE.BoxGeometry(1.4, 1.2, 30); boom.translate(0, 17.6, 9); parts.push(boom);
      const cab = new THREE.BoxGeometry(3, 2.5, 3); cab.translate(0, 19, -1); parts.push(cab);
      [-2, 2].forEach((dx) => { const g = new THREE.BoxGeometry(0.3, 0.3, 7); g.translate(dx, 9, 0); parts.push(g); });
      const m = new THREE.Mesh(G.mergeGeos(parts), craneMat); m.position.set(c.x, 0, c.z); m.castShadow = true; scene.add(m);
    });
    // cargo ships moored south of the docks
    const L = this.N * T;
    const hullMat = new THREE.MeshLambertMaterial({ color: 0x2b3a4a }), deckMat = new THREE.MeshLambertMaterial({ color: 0x8a3b2d }), bridgeMat = new THREE.MeshLambertMaterial({ color: 0xe6e6e0, emissive: 0xffe0a0, emissiveIntensity: 0 });
    (this.nightMats = this.nightMats || []).push(bridgeMat);
    const cm2 = new THREE.MeshLambertMaterial({ map: G.Tex.container() });
    [[9.6, 0], [11.4, 1], [13.1, 0]].forEach(([bx, k]) => {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(60, 6, 16), hullMat); hull.position.y = 1; g.add(hull);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(58, 0.4, 15), deckMat); deck.position.y = 4.2; g.add(deck);
      const br = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 13), bridgeMat); br.position.set(-22, 8, 0); g.add(br);
      for (let i = 0; i < 8; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(6, 2.6, 2.8), cm2); c.position.set(-12 + (i % 4) * 8, 5.7 + (i > 5 ? 2.6 : 0), (i % 2 ? 3 : -3)); g.add(c); }
      g.position.set(bx * G.P * T, 0, L + 14 + k * 2); g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      scene.add(g);
    });
    // neon: coloured glow pools on the ground in front of signs, visible at night
    if (this.neons.length) {
      this.neonMat = new THREE.MeshBasicMaterial({ map: G.Tex.glow(), color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
      inst(new THREE.PlaneGeometry(1, 1), this.neonMat, this.neons, (n) => { const s = n.big ? 22 : n.small ? 6 : 11; dummy.position.set(n.x, 0.09, n.z); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.scale.set(s, s, 1); return parseInt(n.color.slice(1), 16); }, false);
    }
  }

  setNight(f) {
    (this.nightMats || []).forEach((m) => { m.emissiveIntensity = f * 0.95; });
    if (this.glowMat) this.glowMat.opacity = f * 0.5;
    if (this.neonMat) this.neonMat.opacity = f * 0.75;
    if (this.lampHeadMat) this.lampHeadMat.emissiveIntensity = f;
    if (this.blinkMat) this.blinkMat.color.setHex(Math.floor((G.simTime || 0) * 1.2) % 2 ? 0xff2a2a : 0x401010);
  }
  setWet(w) {
    (this.groundMat || []).forEach((m) => { m.shininess = 10 + w * 50; m.specular.setScalar(0.07 + w * 0.3); });
  }

  updateLights(phaseFn) {
    if (!this.tlHeads) return;
    const col = this._col || (this._col = new THREE.Color());
    const C = { g: 0x2bd12b, y: 0xf2c12b, r: 0xe0312b };
    this.tlights.forEach((l, i) => { const ph = phaseFn(l.ix, l.iy); this.tlHeads.setColorAt(i, col.setHex(C[ph[l.ax]])); });
    if (this.tlHeads.instanceColor) this.tlHeads.instanceColor.needsUpdate = true;
  }
};

// ============================================================
// Terrain height lookup + lifting flat-built scenery onto it
// ============================================================
G.hAt = function (x, z) {
  const w = G.world; if (!w || !w.hN) return 0;
  const T = G.T, P = G.P, R = G.R, NB = G.NB, M = NB + 1;
  const tx = x / T, tz = z / T;
  if (tx < -2 || tz < -2 || tx > G.N + 2 || tz > G.N + 2) return 0; // interiors live far outside the city
  // streets: smooth blend between the four surrounding intersections
  let u = (tx - R / 2) / P, v = (tz - R / 2) / P;
  u = u < 0 ? 0 : u > NB ? NB : u; v = v < 0 ? 0 : v > NB ? NB : v;
  let i0 = Math.floor(u), j0 = Math.floor(v); if (i0 >= NB) i0 = NB - 1; if (j0 >= NB) j0 = NB - 1;
  let fu = u - i0, fv = v - j0; fu = fu * fu * (3 - 2 * fu); fv = fv * fv * (3 - 2 * fv);
  const H = w.hN, a = H[j0 * M + i0], b = H[j0 * M + i0 + 1], c = H[(j0 + 1) * M + i0], d = H[(j0 + 1) * M + i0 + 1];
  let h = (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv;
  // blocks: flat terrace, the sidewalk ring ramps between street and terrace
  const bx = Math.floor((tx - R) / P), by = Math.floor((tz - R) / P);
  if (bx >= 0 && by >= 0 && bx < NB && by < NB) {
    const lx = tx - (bx * P + R), ly = tz - (by * P + R);
    if (lx >= 0 && ly >= 0 && lx <= 10 && ly <= 10) {
      let e = Math.min(lx, 10 - lx, ly, 10 - ly);
      if (e > 0) { e = e >= 1 ? 1 : e * e * (3 - 2 * e); h += (w.plat[by * NB + bx] - h) * e; }
    }
  }
  return h;
};
G.liftObjects = function (list) {
  const uses = new Map(), v = new THREE.Vector3(), m4 = new THREE.Matrix4();
  list.forEach((o) => o.traverse((c) => { if (c.geometry) uses.set(c.geometry, (uses.get(c.geometry) || 0) + 1); }));
  for (const o of list) {
    if (o.isInstancedMesh) {
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); m4.elements[13] += G.hAt(m4.elements[12], m4.elements[14]); o.setMatrixAt(i, m4); }
      o.instanceMatrix.needsUpdate = true; continue;
    }
    const g = o.geometry;
    if (o.isMesh && g && uses.get(g) === 1 && o.rotation.x === 0 && o.rotation.z === 0 && o.scale.x === 1 && o.scale.z === 1) {
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox;
      if (bb.max.x - bb.min.x > 14 || bb.max.z - bb.min.z > 14) {
        // big merged geometry: lift each vertex by the ground under it
        o.updateMatrixWorld(true);
        const pos = g.attributes.position, cy = Math.cos(o.rotation.y), sy = Math.sin(o.rotation.y);
        for (let k = 0; k < pos.count; k++) {
          const lx = pos.getX(k), lz = pos.getZ(k);
          const wx = o.position.x + lx * cy + lz * sy, wz = o.position.z - lx * sy + lz * cy;
          pos.setY(k, pos.getY(k) + G.hAt(wx, wz));
        }
        pos.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); continue;
      }
    }
    o.position.y += G.hAt(o.position.x, o.position.z);
  }
};

// ============================================================
// Navigation: weighted flow fields over the tile grid (Dial's algorithm)
// ============================================================
G.Nav = {
  cache: {},
  compute(tx, ty, mode) {
    const w = G.world, N = w.N, grid = w.grid, TT = G.TT;
    const dist = new Uint16Array(N * N).fill(65535);
    const buckets = [];
    const start = G.U.clamp(ty, 0, N - 1) * N + G.U.clamp(tx, 0, N - 1);
    dist[start] = 0; buckets[0] = [start];
    for (let d = 0; d < buckets.length; d++) {
      const b = buckets[d]; if (!b) continue;
      for (let k = 0; k < b.length; k++) {
        const i = b[k]; if (dist[i] !== d) continue;
        const x = i % N, y = (i / N) | 0;
        for (let n = 0; n < 4; n++) {
          const nx = x + G.DX[n], ny = y + G.DZ[n];
          if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
          const j = ny * N + nx;
          if (grid.solid[j]) continue;
          let c = 1;
          if (mode === 'drive') { const t = w.type[j]; c = t === TT.ROAD ? 1 : t === TT.SIDE ? 3 : 4; }
          const nd = d + c;
          if (nd < dist[j]) { dist[j] = nd; (buckets[nd] || (buckets[nd] = [])).push(j); }
        }
      }
    }
    return dist;
  },
  get(key, x, z, mode, maxAge = 0.4) {
    const tx = Math.floor(x / G.T), ty = Math.floor(z / G.T);
    let f = this.cache[key];
    const now = G.simTime || 0;
    if (!f || ((f.tx !== tx || f.ty !== ty) && now - f.t > maxAge)) {
      f = this.cache[key] = { tx, ty, t: now, d: this.compute(tx, ty, mode), x, z };
    }
    return f;
  },
  next(f, x, z, steps = 3) {
    const N = G.N, T = G.T, d = f.d;
    let tx = Math.floor(x / T), ty = Math.floor(z / T);
    if (tx < 0 || ty < 0 || tx >= N || ty >= N) return { x: f.x, z: f.z, dist: 99999 };
    let cur = ty * N + tx; const startD = d[cur];
    for (let s = 0; s < steps; s++) {
      let best = cur, bd = d[cur];
      const cx = cur % N, cy = (cur / N) | 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oy) continue;
        const nx = cx + ox, ny = cy + oy; if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        if (ox && oy && (G.world.grid.solid[cy * N + nx] || G.world.grid.solid[ny * N + cx])) continue;
        const j = ny * N + nx; if (d[j] < bd) { bd = d[j]; best = j; }
      }
      if (best === cur) break;
      cur = best;
    }
    if (d[cur] === 0) return { x: f.x, z: f.z, dist: startD };
    return { x: (cur % N + 0.5) * T, z: (((cur / N) | 0) + 0.5) * T, dist: startD };
  },
};
