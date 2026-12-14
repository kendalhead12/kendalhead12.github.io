'use strict';
// ============================================================
// NEW CARLINGTON 2 - core: constants, utilities, input, events
// ============================================================
window.G = {};
(function () {
  G.T = 4;          // world units per tile
  G.R = 4;          // road width in tiles (two lanes each way)
  G.P = G.R + 10;   // tiles per block pitch (road + 10 block)
  G.NB = 14;        // blocks per side (the city grew)
  G.N = G.NB * G.P + G.R; // tiles per side (closing road)

  const U = G.U = {
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    lerp: (a, b, t) => a + (b - a) * t,
    rand: (a, b) => a + Math.random() * (b - a),
    randi: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    chance: (p) => Math.random() < p,
    dist: (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz),
    dist2: (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz),
    wrap: (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; },
    angLerp: (a, b, t) => a + U.wrap(b - a) * t,
    rng(seed) {
      let s = (seed >>> 0) || 1;
      const f = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
      f.int = (a, b) => Math.floor(a + f() * (b - a + 1));
      f.pick = (arr) => arr[Math.floor(f() * arr.length)];
      f.range = (a, b) => a + f() * (b - a);
      return f;
    },
    money: (n) => '$' + Math.floor(n).toLocaleString('en-US'),
    fmtTime: (s) => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); },
    clock: (mins) => { const h = Math.floor(mins / 60) % 24, m = Math.floor(mins % 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); },
  };

  // Directions: 0=E(+x) 1=S(+z) 2=W(-x) 3=N(-z)
  G.DX = [1, 0, -1, 0];
  G.DZ = [0, 1, 0, -1];
  G.icx = (i) => (i * G.P + G.R / 2) * G.T;
  G.EDGE = G.R * G.T / 2; // intersection center to road edge
  G.LANE = G.R * G.T / 4; // road center line to lane center
  G.CORNER = 1.75;        // kerb corner radius in tiles // intersection center coordinate

  // ---------- districts ----------
  // id order keeps the base ground types: 0 res/grass, 1 shop/lot, 2 old/lot, 3 down/lot, 4 ind/dirt, 5 docks/dock
  G.DISTRICTS = [
    { id: 0, key: 'west', name: 'Westside', color: '#3f9a4a', ped: 1.0, traffic: 0.8, blurb: 'Apartments, courts and corner stores. Brass Knuckles country.' },
    { id: 1, key: 'south', name: 'South Carlington', color: '#d0a62a', ped: 1.2, traffic: 1.0, blurb: 'Strip malls, gas stations and quiet streets.' },
    { id: 2, key: 'old', name: 'Old Carlington', color: '#8a6a9a', ped: 0.7, traffic: 0.6, blurb: 'Narrow streets, old brick, and buildings nobody owns anymore.' },
    { id: 3, key: 'down', name: 'Downtown', color: '#4f78b0', ped: 1.5, traffic: 1.35, blurb: 'Glass towers, hotels and the money.' },
    { id: 4, key: 'east', name: 'Eastside', color: '#a8423a', ped: 0.7, traffic: 0.8, blurb: 'Warehouses, auto shops and Leones turf.' },
    { id: 5, key: 'docks', name: 'The Docks', color: '#2f6a7a', ped: 0.4, traffic: 0.6, blurb: 'Shipping yards, cranes and cargo ships.' },
  ];
  G.blockDistrict = (bx, by) => {
    if (by <= 4) return bx <= 4 ? 2 : 3;
    if (by <= 9 && bx <= 5) return 0;
    if (by <= 8 && bx >= 6) return 4;
    if (bx >= 9) return 5;
    return 1;
  };

  G.FACTIONS = {
    brass: { id: 'brass', name: 'Brass Knuckles', short: 'Brass', leader: 'Big Earl Mason', color: '#3fd16a', hq: 'brassHQ' },
    leon: { id: 'leon', name: 'The Leones', short: 'Leones', leader: 'Don Aurelio Leon', color: '#e0a83a', hq: 'leonHQ' },
  };
  G.FACTION_IDS = ['brass', 'leon'];

  // ---------- input ----------
  const Input = G.Input = {
    keys: {}, hits: {},
    down(c) { return !!this.keys[c]; },
    hit(c) { return !!this.hits[c]; },
    anyHit(...c) { return c.some((k) => this.hits[k]); },
    consume(c) { delete this.hits[c]; },
    clearHits() { this.hits = {}; },
    axis() { // screen-space movement axis
      let x = 0, y = 0;
      if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
      if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
      if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
      if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
      return { x, y };
    },
  };
  const block = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
  window.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (!Input.keys[e.code]) Input.hits[e.code] = true;
    Input.keys[e.code] = true;
    if (block.includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { Input.keys[e.code] = false; });
  window.addEventListener('blur', () => { Input.keys = {}; });

  // ---------- events ----------
  G.Events = {
    h: {},
    on(n, f) { (this.h[n] || (this.h[n] = [])).push(f); },
    emit(n, ...a) { (this.h[n] || []).forEach((f) => f(...a)); },
  };

  // ---------- geometry merge helper (r128 core has no BufferGeometryUtils) ----------
  G.mergeGeos = function (geos) {
    let vcount = 0, icount = 0;
    geos.forEach((g) => { vcount += g.attributes.position.count; icount += g.index ? g.index.count : g.attributes.position.count; });
    const pos = new Float32Array(vcount * 3), nor = new Float32Array(vcount * 3), uv = new Float32Array(vcount * 2);
    const idx = new Uint32Array(icount);
    let vo = 0, io = 0;
    geos.forEach((g) => {
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      pos.set(p.array, vo * 3); nor.set(n.array, vo * 3); if (u) uv.set(u.array, vo * 2);
      if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.array[i] + vo; io += g.index.count; }
      else { for (let i = 0; i < p.count; i++) idx[io + i] = i + vo; io += p.count; }
      vo += p.count;
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
  };

  // scale box UVs so textures tile by world units
  G.boxUV = function (geo, sx, sy, sz, wallU, wallV, roofU) {
    const uv = geo.attributes.uv;
    for (let f = 0; f < 6; f++) {
      let ru, rv;
      if (f < 2) { ru = sz / wallU; rv = sy / wallV; }
      else if (f < 4) { ru = sx / roofU; rv = sz / roofU; }
      else { ru = sx / wallU; rv = sy / wallV; }
      for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * ru, uv.getY(k) * rv); }
    }
    uv.needsUpdate = true;
    return geo;
  };

  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  G.settings = {
    pixel: coarse ? 1.5 : 1, shadows: true, lights: coarse ? 'low' : 'high', music: 0.5, sfx: 0.7, voices: true, camMode: 'fixed', showFps: false, tilt: 0.55, touch: 'auto', introSeen: false,
  };
  try {
    const s = JSON.parse(localStorage.getItem('nc2_settings') || 'null');
    if (s) Object.assign(G.settings, s);
  } catch (e) { /* storage unavailable */ }
  G.saveSettings = () => { try { localStorage.setItem('nc2_settings', JSON.stringify(G.settings)); } catch (e) { } };
})();
