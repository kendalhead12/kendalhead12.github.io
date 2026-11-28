// Global Dominion — world data builder.
//
// Usage:  NODE_PATH=<dir with jpeg-js, pngjs> node tools/build_world.mjs <naturalEarthDir> <textureDir>
//
// Inputs (all public domain): Natural Earth 10m admin-1 (states/provinces, lakes cut out),
// 10m admin-0, 10m populated places, 10m rivers; NASA Blue Marble + topography textures.
//
// Pipeline:
//  1. Rasterize admin-1 units onto a 0.04° grid.
//  2. Evaluate historical ownership rules per cell (1914/1936/1939/2026) -> partition keys.
//  3. Split large units / merge small ones into game provinces (respecting partition keys).
//  4. Trace province boundaries into shared arcs (a TopoJSON-like topology), simplify them.
//  5. Compute adjacency, straits, sea zones, terrain, population weights, cities.
//  6. Write data/world.json.
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { SCENARIO_RULES, MODERN_SOV, NAT_FOLD, LANG_DEFAULT, LANG_RULES } from './borders.mjs';
import { SEA_ZONES } from './seazones.mjs';

const require = createRequire(import.meta.url);
const jpeg = require('jpeg-js');
const { PNG } = require('pngjs');

const NE = process.argv[2];
const TEX = process.argv[3];
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data', 'world.json');

const RES = 0.04, W = 9000, H = 4500;
const KM_PER_DEG = 111.32;
const t0 = Date.now();
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);

const readJSON = f => JSON.parse(fs.readFileSync(path.join(NE, f), 'utf8'));
const cellLon = x => -180 + (x + 0.5) * RES;
const cellLat = y => 90 - (y + 0.5) * RES;
const cellArea = new Float64Array(H);
for (let y = 0; y < H; y++) cellArea[y] = (RES * KM_PER_DEG) ** 2 * Math.cos(cellLat(y) * Math.PI / 180);

// ---------------------------------------------------------------------------
// 1. Load sources
const adm1 = readJSON('ne_10m_admin_1_states_provinces_lakes.geojson').features;
const adm0 = readJSON('ne_10m_admin_0_countries.geojson').features;
const places = readJSON('ne_10m_populated_places_simple.geojson').features;
log('loaded', adm1.length, 'admin-1 units', adm0.length, 'countries');

const adm0Info = {};
for (const f of adm0) {
  const p = f.properties;
  adm0Info[p.ADM0_A3] = { name: p.NAME, long: p.NAME_LONG, iso2: p.ISO_A2_EH, pop: p.POP_EST, gdp: p.GDP_MD, sov: p.SOV_A3,
    type: p.TYPE, continent: p.CONTINENT, subregion: p.SUBREGION, mapcolor: p.MAPCOLOR9, income: p.INCOME_GRP,
    lx: p.LABEL_X, ly: p.LABEL_Y };
}
const sovOf = a3 => (a3 in MODERN_SOV) ? MODERN_SOV[a3] : a3;
const natOf = a3 => NAT_FOLD[a3] || a3;

// units: one per admin-1 feature, plus admin-0 features without admin-1 coverage
const units = [];
const adm1Set = new Set(adm1.map(f => f.properties.adm0_a3));
for (const f of adm1) {
  const p = f.properties;
  units.push({ geom: f.geometry, a3: p.adm0_a3, name: p.name_en || p.name || p.adm0_a3, alt: p.name || '',
    lx: p.longitude, ly: p.latitude, type: p.type_en || '' });
}
for (const f of adm0) {
  const p = f.properties;
  if (!adm1Set.has(p.ADM0_A3)) units.push({ geom: f.geometry, a3: p.ADM0_A3, name: p.NAME, alt: p.NAME, lx: p.LABEL_X, ly: p.LABEL_Y, type: 'Country', fallback: true });
}
// Western Sahara overrides the Moroccan admin-1 units that overlap it: rasterize it last.
units.sort((a, b) => (a.a3 === 'SAH') - (b.a3 === 'SAH'));
units.forEach((u, i) => u.id = i);

// ---------------------------------------------------------------------------
// 2. Rasterize
const grid = new Uint16Array(W * H); // unit id + 1
function ringsOf(g) {
  if (!g) return [];
  if (g.type === 'Polygon') return g.coordinates;
  if (g.type === 'MultiPolygon') return g.coordinates.flat();
  return [];
}
function rasterize(rings, value, onlyEmpty) {
  const edges = [];
  let minLat = 90, maxLat = -90;
  for (const ring of rings) {
    for (let i = 0; i < ring.length - 1; i++) {
      const [x1, y1] = ring[i], [x2, y2] = ring[i + 1];
      if (y1 === y2) continue;
      edges.push(y1 < y2 ? [y1, y2, x1, (x2 - x1) / (y2 - y1)] : [y2, y1, x2, (x1 - x2) / (y1 - y2)]);
      minLat = Math.min(minLat, y1, y2); maxLat = Math.max(maxLat, y1, y2);
    }
  }
  if (!edges.length) return 0;
  edges.sort((a, b) => a[0] - b[0]);
  const yTop = Math.max(0, Math.floor((90 - maxLat) / RES)), yBot = Math.min(H - 1, Math.floor((90 - minLat) / RES));
  let active = [], ei = 0, filled = 0;
  // iterate rows from south (high y) to north so lat increases monotonically
  for (let y = yBot; y >= yTop; y--) {
    const lat = cellLat(y);
    while (ei < edges.length && edges[ei][0] <= lat) active.push(edges[ei++]);
    active = active.filter(e => e[1] > lat);
    const xs = [];
    for (const e of active) if (e[0] <= lat && lat < e[1]) xs.push(e[2] + (lat - e[0]) * e[3]);
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const xa = Math.max(0, Math.ceil((xs[i] + 180) / RES - 0.5)), xb = Math.min(W - 1, Math.floor((xs[i + 1] + 180) / RES - 0.5));
      const row = y * W;
      for (let x = xa; x <= xb; x++) {
        if (onlyEmpty && grid[row + x]) continue;
        grid[row + x] = value; filled++;
      }
    }
  }
  return filled;
}
for (const u of units) {
  if (sovOf(u.a3) === null) continue;
  rasterize(ringsOf(u.geom), u.id + 1, !!u.fallback);
}
log('rasterized');

// Stamp units that received no cells (microstates) at their label point.
{
  const cnt = new Uint32Array(units.length + 1);
  for (let i = 0; i < grid.length; i++) cnt[grid[i]]++;
  for (const u of units) {
    if (sovOf(u.a3) === null || cnt[u.id + 1] > 0) continue;
    if (u.lx == null || u.ly == null) continue;
    const x = Math.max(0, Math.min(W - 1, Math.floor((u.lx + 180) / RES))), y = Math.max(0, Math.min(H - 1, Math.floor((90 - u.ly) / RES)));
    const prev = grid[y * W + x];
    if (prev && cnt[prev] <= 4) continue; // never erase another microstate
    grid[y * W + x] = u.id + 1; cnt[u.id + 1]++;
    if (prev) cnt[prev]--;
  }
}
// Fill tiny water holes (slivers between polygons) with the most common neighbour.
{
  const seen = new Uint8Array(W * H);
  const stack = [];
  let filledHoles = 0;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] || seen[i]) continue;
    const comp = []; stack.push(i); seen[i] = 1;
    let big = false;
    while (stack.length) {
      const c = stack.pop(); comp.push(c);
      if (comp.length > 6) { big = true; }
      const x = c % W, y = (c / W) | 0;
      const nb = [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1];
      for (const n of nb) if (n >= 0 && !grid[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
      if (big && comp.length > 50000) { /* keep marking but no need to store */ }
    }
    if (big) continue;
    const votes = {};
    for (const c of comp) {
      const x = c % W, y = (c / W) | 0;
      for (const n of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1])
        if (n >= 0 && grid[n]) votes[grid[n]] = (votes[grid[n]] || 0) + 1;
    }
    let best = 0, bv = 0;
    for (const k in votes) if (votes[k] > bv) { bv = votes[k]; best = +k; }
    if (best) { for (const c of comp) grid[c] = best; filledHoles++; }
  }
  log('filled', filledHoles, 'tiny holes');
}

// ---------------------------------------------------------------------------
// 3. Selectors & predicates
const norm = s => (s || '').toLowerCase().normalize('NFC').trim();
const unitsByA3 = {};
for (const u of units) (unitsByA3[u.a3] = unitsByA3[u.a3] || []).push(u);
const unmatched = new Set();
function selectUnits(sel) {
  const [a3, names] = sel.split(':');
  const list = unitsByA3[a3] || [];
  if (!list.length) { unmatched.add(sel); return []; }
  if (names === '*') return list;
  const want = names.split('|').map(norm);
  const out = list.filter(u => want.includes(norm(u.name)) || want.includes(norm(u.alt)));
  for (const w of want) if (!list.some(u => norm(u.name) === w || norm(u.alt) === w)) unmatched.add(a3 + ':' + w);
  return out;
}
function inPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function testPred(p, lon, lat) {
  if (!p) return true;
  if (p.not) return !testPred(p.not, lon, lat);
  if (p.any) return p.any.some(q => testPred(q, lon, lat));
  if (p.lon && (lon < p.lon[0] || lon >= p.lon[1])) return false;
  if (p.lat && (lat < p.lat[0] || lat >= p.lat[1])) return false;
  if (p.poly && !inPoly(lon, lat, p.poly)) return false;
  return true;
}
// Compile a rule list into per-unit programs: [[value, pred|null], ...] in order.
function compileRules(rules) {
  const prog = new Map();
  for (const [val, sel, pred] of rules) {
    for (const u of selectUnits(sel)) {
      if (!prog.has(u.id)) prog.set(u.id, []);
      const p = prog.get(u.id);
      if (!pred) p.length = 0; // unconditional rule supersedes everything before it
      p.push([val, pred || null]);
    }
  }
  return prog;
}
function evalProg(prog, uid, base, lon, lat) {
  const p = prog.get(uid);
  if (!p) return base;
  let v = base;
  for (const [val, pred] of p) if (!pred || testPred(pred, lon, lat)) v = val;
  return v;
}
const SCEN = Object.keys(SCENARIO_RULES);
const ownerProgs = {}, ctrlProgs = {};
for (const s of SCEN) { ownerProgs[s] = compileRules(SCENARIO_RULES[s].owner); ctrlProgs[s] = compileRules(SCENARIO_RULES[s].control); }
const langProg = compileRules(LANG_RULES.map(([l, sel, pred]) => [l, sel, pred]));
if (unmatched.size) console.warn('WARNING unmatched selectors:', [...unmatched].join(', '));
const hasPred = new Set();
for (const progs of [ownerProgs, ctrlProgs]) for (const s of SCEN) for (const [uid, p] of progs[s]) if (p.some(r => r[1])) hasPred.add(uid);
for (const [uid, p] of langProg) if (p.some(r => r[1])) hasPred.add(uid);

function keyInfo(u, lon, lat) {
  const base = sovOf(u.a3);
  const info = { a3: u.a3, nat: natOf(u.a3), own: {}, ctl: {}, lang: evalProg(langProg, u.id, LANG_DEFAULT[u.a3] || 'English', lon, lat) };
  for (const s of SCEN) {
    const o = evalProg(ownerProgs[s], u.id, base, lon, lat);
    info.own[s] = o;
    info.ctl[s] = evalProg(ctrlProgs[s], u.id, o, lon, lat);
  }
  info.key = [u.a3, info.lang, ...SCEN.map(s => info.own[s] + '/' + info.ctl[s])].join('|');
  return info;
}

// Sub-units: (unit, key) pairs.
const subOf = new Int32Array(W * H).fill(-1);
const subs = []; // {unit, info, cells:[], ...}
{
  const subKey = new Map();
  const unitDefault = new Map();
  for (let y = 0; y < H; y++) {
    const lat = cellLat(y);
    for (let x = 0; x < W; x++) {
      const i = y * W + x, g = grid[i];
      if (!g) continue;
      const u = units[g - 1];
      let info;
      if (hasPred.has(u.id)) info = keyInfo(u, cellLon(x), lat);
      else {
        info = unitDefault.get(u.id);
        if (!info) { info = keyInfo(u, 0, 0); unitDefault.set(u.id, info); }
      }
      const k = u.id + '#' + info.key;
      let sid = subKey.get(k);
      if (sid === undefined) { sid = subs.length; subKey.set(k, sid); subs.push({ id: sid, unit: u, info, n: 0, area: 0 }); }
      subOf[i] = sid;
      subs[sid].n++; subs[sid].area += cellArea[y];
    }
  }
}
log(subs.length, 'sub-units');

// ---------------------------------------------------------------------------
// 4. Habitability, elevation & population estimates
function loadJPEG(f) { const d = jpeg.decode(fs.readFileSync(f), { useTArray: true, maxMemoryUsageInMB: 2048 }); return { w: d.width, h: d.height, data: d.data, ch: 4 }; }
function loadPNG(f) { const p = PNG.sync.read(fs.readFileSync(f)); return { w: p.width, h: p.height, data: p.data, ch: 4 }; }
const day = loadJPEG(path.join(TEX, 'earth-blue-marble.jpg'));
const topo = loadPNG(path.join(TEX, 'earth-topology.png'));
log('textures loaded', day.w, day.h, topo.w, topo.h);
function sample(img, lon, lat) {
  const x = Math.min(img.w - 1, Math.max(0, Math.floor((lon + 180) / 360 * img.w)));
  const y = Math.min(img.h - 1, Math.max(0, Math.floor((90 - lat) / 180 * img.h)));
  const o = (y * img.w + x) * img.ch;
  return [img.data[o], img.data[o + 1], img.data[o + 2]];
}
// classify a land colour
function landClass(r, g, b, lat) {
  const bright = (r + g + b) / 3;
  if (bright > 170 && Math.abs(r - b) < 40) return 'snow';
  const sat = Math.max(r, g, b) - Math.min(r, g, b);
  if (r > 120 && r > g * 1.08 && b < g * 0.85 && bright > 95) return 'desert';
  if (bright > 130 && sat < 60 && Math.abs(lat) < 45) return 'desert';
  if (g >= r * 0.95 && bright < 70) return Math.abs(lat) < 16 ? 'jungle' : 'forest';
  if (g >= r && bright < 95) return Math.abs(lat) < 16 ? 'jungle' : 'forest';
  return 'plains';
}
const HAB = { snow: 0.02, desert: 0.06, jungle: 0.45, forest: 0.55, plains: 1.0 };

// sub-unit aggregates: habitability-weighted area, terrain votes, elevation stats
for (const s of subs) { s.hab = 0; s.terr = { snow: 0, desert: 0, jungle: 0, forest: 0, plains: 0 }; s.elev = 0; s.elev2 = 0; s.sx = 0; s.sy = 0; }
const STEP = 3; // sample every 3rd cell in each direction for terrain (fast & plenty)
for (let y = 0; y < H; y += 1) {
  const lat = cellLat(y), ca = cellArea[y];
  for (let x = 0; x < W; x++) {
    const sid = subOf[y * W + x];
    if (sid < 0) continue;
    const s = subs[sid];
    s.sx += x; s.sy += y;
    if ((x % STEP) || (y % STEP)) continue;
    const lon = cellLon(x);
    const [r, g, b] = sample(day, lon, lat);
    const cls = landClass(r, g, b, lat);
    const e = sample(topo, lon, lat)[0] / 255;
    s.terr[cls] += ca;
    s.hab += ca * HAB[cls] * (e > 0.55 ? 0.25 : e > 0.35 ? 0.6 : 1);
    s.elev += e; s.elev2 += e * e; s.samples = (s.samples || 0) + 1;
  }
}
for (const s of subs) { if (!s.samples) { s.samples = 1; s.hab = s.area * 0.3; } }

// cities -> cells
const cityList = [];
for (const f of places) {
  const p = f.properties;
  const lon = p.longitude, lat = p.latitude;
  let x = Math.floor((lon + 180) / RES), y = Math.floor((90 - lat) / RES);
  x = Math.max(0, Math.min(W - 1, x)); y = Math.max(0, Math.min(H - 1, y));
  let sid = subOf[y * W + x];
  if (sid < 0) { // nearest land cell within ~20 km
    let best = -1, bd = 1e9;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const s2 = subOf[yy * W + xx];
      if (s2 >= 0 && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = s2; }
    }
    sid = best;
  }
  if (sid < 0) continue;
  const pop = Math.max(p.pop_max || 0, p.pop_min || 0, 1000);
  cityList.push({ name: p.name, lon: +lon.toFixed(3), lat: +lat.toFixed(3), pop, cap: p.featurecla === 'Admin-0 capital' ? 1 : p.featurecla === 'Admin-1 capital' ? 2 : 0, sub: sid, a3: p.adm0_a3, x, y, rank: p.scalerank });
}
// population estimate per sub-unit: country pop split between rural (habitability) and urban (cities)
{
  const byNat = {};
  for (const s of subs) { const a = s.unit.a3; (byNat[a] = byNat[a] || { hab: 0, city: 0, subs: [] }).subs.push(s); byNat[a].hab += s.hab; s.city = 0; }
  for (const c of cityList) { subs[c.sub].city += c.pop; }
  for (const s of subs) byNat[s.unit.a3].city += s.city;
  for (const a in byNat) {
    const d = byNat[a];
    const pop = Math.max(adm0Info[a]?.pop || 0, 1000);
    for (const s of d.subs) {
      const rs = d.hab > 0 ? s.hab / d.hab : s.area / d.subs.reduce((t, q) => t + q.area, 0);
      const cs = d.city > 0 ? s.city / d.city : rs;
      s.pop = pop * (0.5 * rs + 0.5 * cs);
    }
  }
}
log('population estimates done');

// ---------------------------------------------------------------------------
// 5. Split large sub-units into pieces
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const s = t => t * t * (3 - 2 * t);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return (a + (b - a) * s(xf)) + ((c + (d - c) * s(xf)) - (a + (b - a) * s(xf))) * s(yf);
}
const noise = (x, y) => (vnoise(x / 30, y / 30) * 0.65 + vnoise(x / 11, y / 11) * 0.35) * 2 - 1;

function targetArea(s) {
  const dens = s.pop / Math.max(1, s.area);
  return Math.min(300000, Math.max(30000, 52000 * Math.pow(40 / Math.max(0.5, dens), 0.42)));
}
const regionOf = new Int32Array(W * H).fill(-1);
const regions = []; // {subs:[...], cells count, area, pop, info, unitName, pieceOf?}
// gather cell lists per sub only for subs needing splitting
const needSplit = new Set();
for (const s of subs) {
  const T = targetArea(s);
  const kPop = Math.min(Math.round(s.pop / 16e6), Math.floor(s.area / 12000));
  s.k = Math.max(Math.round(s.area / T), kPop, 1);
  if (s.k > 1 && (s.area > 1.5 * T || kPop > 1)) needSplit.add(s.id); else s.k = 1;
}
const subCells = new Map();
for (const sid of needSplit) subCells.set(sid, []);
for (let i = 0; i < subOf.length; i++) { const sid = subOf[i]; if (sid >= 0 && needSplit.has(sid)) subCells.get(sid).push(i); }

function components(cells, member) {
  // member: Set or typed check; returns array of arrays
  const comps = [], seen = new Set();
  for (const c0 of cells) {
    if (seen.has(c0)) continue;
    const comp = [c0]; seen.add(c0);
    for (let k = 0; k < comp.length; k++) {
      const c = comp[k], x = c % W, y = (c / W) | 0;
      if (x > 0 && member(c - 1) && !seen.has(c - 1)) { seen.add(c - 1); comp.push(c - 1); }
      if (x < W - 1 && member(c + 1) && !seen.has(c + 1)) { seen.add(c + 1); comp.push(c + 1); }
      if (y > 0 && member(c - W) && !seen.has(c - W)) { seen.add(c - W); comp.push(c - W); }
      if (y < H - 1 && member(c + W) && !seen.has(c + W)) { seen.add(c + W); comp.push(c + W); }
    }
    comps.push(comp);
  }
  return comps;
}
const areaOfCells = cells => cells.reduce((t, c) => t + cellArea[(c / W) | 0], 0);
function kmXY(c) { const x = c % W, y = (c / W) | 0; const lat = cellLat(y); return [cellLon(x) * Math.cos(lat * Math.PI / 180) * KM_PER_DEG, lat * KM_PER_DEG]; }

let rngState = 12345;
const rnd = () => { rngState = (rngState * 1103515245 + 12345) & 0x7fffffff; return rngState / 0x7fffffff; };

function newRegion(sub, extra) { const r = { id: regions.length, subs: [sub.id], info: sub.info, unit: sub.unit, area: 0, pop: 0, n: 0, ...extra }; regions.push(r); return r; }

for (const s of subs) {
  if (!needSplit.has(s.id)) { const r = newRegion(s, {}); s.region = r.id; continue; }
  const cells = subCells.get(s.id);
  const comps = components(cells, c => subOf[c] === s.id).sort((a, b) => b.length - a.length);
  const T = s.area / s.k;
  const pieceRegions = [];
  const orphan = [];
  for (const comp of comps) {
    const ca = areaOfCells(comp);
    const n = Math.round(ca / T);
    if (n < 1 && pieceRegions.length) { orphan.push(comp); continue; }
    const k = Math.max(1, n);
    if (k === 1) { const r = newRegion(s, { piece: true }); for (const c of comp) regionOf[c] = r.id; pieceRegions.push(r); continue; }
    // k-means on a sample, with noise-perturbed final assignment
    const sampleN = Math.min(comp.length, 25000);
    const samp = [];
    for (let i = 0; i < sampleN; i++) samp.push(comp[Math.floor(i * comp.length / sampleN)]);
    const pts = samp.map(kmXY);
    // k-means++ init
    const cent = [pts[Math.floor(rnd() * pts.length)]];
    const d2 = new Float64Array(pts.length).fill(Infinity);
    while (cent.length < k) {
      let tot = 0;
      const last = cent[cent.length - 1];
      for (let i = 0; i < pts.length; i++) { const dd = (pts[i][0] - last[0]) ** 2 + (pts[i][1] - last[1]) ** 2; if (dd < d2[i]) d2[i] = dd; tot += d2[i]; }
      let r = rnd() * tot, j = 0;
      for (; j < pts.length - 1; j++) { r -= d2[j]; if (r <= 0) break; }
      cent.push(pts[j]);
    }
    for (let it = 0; it < 12; it++) {
      const sx = new Float64Array(k), sy = new Float64Array(k), sn = new Float64Array(k);
      for (const p of pts) {
        let best = 0, bd = Infinity;
        for (let j = 0; j < k; j++) { const dd = (p[0] - cent[j][0]) ** 2 + (p[1] - cent[j][1]) ** 2; if (dd < bd) { bd = dd; best = j; } }
        sx[best] += p[0]; sy[best] += p[1]; sn[best]++;
      }
      for (let j = 0; j < k; j++) if (sn[j]) cent[j] = [sx[j] / sn[j], sy[j] / sn[j]];
    }
    const rs = [];
    for (let j = 0; j < k; j++) { const r = newRegion(s, { piece: true }); rs.push(r); pieceRegions.push(r); }
    for (const c of comp) {
      const p = kmXY(c), x = c % W, y = (c / W) | 0;
      let best = 0, bd = Infinity;
      for (let j = 0; j < k; j++) {
        const dd = Math.sqrt((p[0] - cent[j][0]) ** 2 + (p[1] - cent[j][1]) ** 2) * (1 + 0.22 * noise(x + j * 917, y + j * 491));
        if (dd < bd) { bd = dd; best = j; }
      }
      regionOf[c] = rs[best].id;
    }
    // connectivity: keep largest component of each piece, give fragments to neighbours
    for (const r of rs) {
      const rc = comp.filter(c => regionOf[c] === r.id);
      if (!rc.length) continue;
      const pcs = components(rc, c => regionOf[c] === r.id).sort((a, b) => b.length - a.length);
      for (let q = 1; q < pcs.length; q++) {
        const votes = {};
        for (const c of pcs[q]) { const x = c % W, y = (c / W) | 0;
          for (const nn of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1])
            if (nn >= 0 && subOf[nn] === s.id && regionOf[nn] !== r.id && regionOf[nn] >= 0) votes[regionOf[nn]] = (votes[regionOf[nn]] || 0) + 1; }
        let best = -1, bv = 0; for (const kk in votes) if (votes[kk] > bv) { bv = votes[kk]; best = +kk; }
        if (best >= 0) for (const c of pcs[q]) regionOf[c] = best;
      }
    }
  }
  // orphan small components -> nearest piece by centroid
  if (orphan.length) {
    const cents = new Map();
    for (const r of pieceRegions) cents.set(r.id, [0, 0, 0]);
    for (const c of cells) { const rid = regionOf[c]; if (rid >= 0 && cents.has(rid)) { const p = kmXY(c); const a = cents.get(rid); a[0] += p[0]; a[1] += p[1]; a[2]++; } }
    for (const comp of orphan) {
      const p = kmXY(comp[0]);
      let best = pieceRegions[0].id, bd = Infinity;
      for (const [rid, a] of cents) { if (!a[2]) continue; const dd = (p[0] - a[0] / a[2]) ** 2 + (p[1] - a[1] / a[2]) ** 2; if (dd < bd) { bd = dd; best = rid; } }
      for (const c of comp) regionOf[c] = best;
    }
  }
}
// assign non-split subs
for (let i = 0; i < subOf.length; i++) { const sid = subOf[i]; if (sid >= 0 && regionOf[i] < 0) regionOf[i] = subs[sid].region; }
subCells.clear();
log(regions.length, 'regions after split');

// region stats
function regionStats() {
  for (const r of regions) { r.area = 0; r.n = 0; r.pop = 0; r.sx = 0; r.sy = 0; r.hab = 0; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const rid = regionOf[y * W + x]; if (rid < 0) continue;
    const r = regions[rid]; r.area += cellArea[y]; r.n++; r.sx += cellLon(x) * Math.cos(cellLat(y) * Math.PI / 180); r.sy += cellLat(y);
  }
  // distribute sub pop over region area share
  const subArea = new Map();
  for (const r of regions) if (r.n) subArea.set(r.subs[0], (subArea.get(r.subs[0]) || 0) + r.area);
}
regionStats();
// pop by area share within the parent sub (pieces) — refined later with cities
for (const r of regions) { const s = subs[r.subs[0]]; r.pop = s.pop * (r.area / Math.max(1, s.area)); }

// ---------------------------------------------------------------------------
// 6. Merge small regions with same-key neighbours
function adjacency() {
  const adj = new Map();
  const add = (a, b) => {
    if (a === b || a < 0 || b < 0) return;
    let m = adj.get(a); if (!m) adj.set(a, m = new Map()); m.set(b, (m.get(b) || 0) + 1);
    let n = adj.get(b); if (!n) adj.set(b, n = new Map()); n.set(a, (n.get(a) || 0) + 1);
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, a = regionOf[i]; if (a < 0) continue;
    if (x < W - 1) { const b = regionOf[i + 1]; if (b >= 0 && b !== a) add(a, b); }
    if (y < H - 1) { const b = regionOf[i + W]; if (b >= 0 && b !== a) add(a, b); }
  }
  return adj;
}
{
  let adj = adjacency();
  const alive = regions.map(() => true);
  const parent = regions.map((r, i) => i);
  const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const minArea = r => Math.min(20000, Math.max(7000, targetArea({ pop: r.pop, area: r.area }) * 0.42));
  const score = r => r.area < 2500 ? r.area / minArea(r) : Math.max(r.area / minArea(r), r.pop / 2.6e6);
  const keyOf = r => r.info.key.replace(/^[^|]*\|/, r.info.nat + '|'); // same nationality, language & scenario owners
  let merged = 0;
  for (let pass = 0; pass < 6; pass++) {
    const order = regions.filter(r => alive[r.id] && score(r) < 1).sort((a, b) => score(a) - score(b));
    let changed = 0;
    for (const r0 of order) {
      if (!alive[r0.id]) continue;
      const r = regions[find(r0.id)];
      if (score(r) >= 1) continue;
      // candidate neighbours (resolved through union-find)
      const cand = new Map();
      for (const rid of r.members || [r.id]) {
        const m = adj.get(rid); if (!m) continue;
        for (const [nb, len] of m) { const q = find(nb); if (q !== r.id && alive[q]) cand.set(q, (cand.get(q) || 0) + len); }
      }
      let best = -1, bs = Infinity;
      for (const [q, len] of cand) {
        const rq = regions[q];
        if (keyOf(rq) !== keyOf(r)) continue;
        if (rq.piece && score(rq) > 1.6) continue;
        const sc = score(rq) - Math.min(0.3, len / 400);
        if (sc < bs) { bs = sc; best = q; }
      }
      if (best < 0) continue;
      const a = regions[best];
      // merge r into a (keep the larger name later)
      parent[r.id] = a.id; alive[r.id] = false;
      a.members = [...(a.members || [a.id]), ...(r.members || [r.id])];
      a.subs = [...a.subs, ...r.subs];
      a.area += r.area; a.pop += r.pop; a.n += r.n; a.sx += r.sx; a.sy += r.sy;
      a.mergedNames = [...(a.mergedNames || [{ n: a.unit.name, p: a.pop - r.pop }]), ...(r.mergedNames || [{ n: r.unit.name, p: r.pop }])];
      merged++; changed++;
    }
    if (!changed) break;
  }
  // tiny isolated islands: merge into nearest same-key region within 300 km
  const cent = r => [r.sx / Math.max(1, r.n) * KM_PER_DEG, r.sy / Math.max(1, r.n) * KM_PER_DEG];
  const live = regions.filter(r => alive[r.id]);
  for (const r of live) {
    if (!alive[r.id] || score(r) >= 0.25) continue;
    const c = cent(r);
    let best = -1, bd = 300 * 300;
    for (const q of live) {
      if (q.id === r.id || !alive[q.id] || keyOf(q) !== keyOf(r)) continue;
      const cq = cent(q), dd = (c[0] - cq[0]) ** 2 + (c[1] - cq[1]) ** 2;
      if (dd < bd) { bd = dd; best = q.id; }
    }
    if (best < 0) continue;
    const a = regions[best];
    parent[r.id] = a.id; alive[r.id] = false;
    a.members = [...(a.members || [a.id]), ...(r.members || [r.id])];
    a.subs = [...a.subs, ...r.subs]; a.area += r.area; a.pop += r.pop; a.n += r.n; a.sx += r.sx; a.sy += r.sy;
    a.mergedNames = [...(a.mergedNames || [{ n: a.unit.name, p: a.pop - r.pop }]), ...(r.mergedNames || [{ n: r.unit.name, p: r.pop }])];
    merged++;
  }
  for (let i = 0; i < regionOf.length; i++) if (regionOf[i] >= 0) regionOf[i] = find(regionOf[i]);
  log('merged', merged, 'regions');
}

// Compact into final provinces
const provIndex = new Int32Array(regions.length).fill(-1);
const provs = [];
for (let i = 0; i < regionOf.length; i++) {
  const r = regionOf[i]; if (r < 0) continue;
  if (provIndex[r] < 0) { provIndex[r] = provs.length; provs.push({ region: regions[r] }); }
}
const P = new Uint16Array(W * H); // province id + 1
for (let i = 0; i < regionOf.length; i++) if (regionOf[i] >= 0) P[i] = provIndex[regionOf[i]] + 1;
// free memory
log(provs.length, 'provinces');

// ---------------------------------------------------------------------------
// 7. Diagonal fix: no province may touch itself (or another) only at a corner
{
  const count = new Int32Array(provs.length + 1);
  for (let i = 0; i < P.length; i++) count[P[i]]++;
  let total = 0;
  for (let pass = 0; pass < 12; pass++) {
    let changed = 0;
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
      const i = y * W + x;
      const a = P[i], b = P[i + 1], c = P[i + W], d = P[i + W + 1];
      if (a === d && b !== a && c !== a) {
        // set b or c to a; prefer water, else the one whose owner has more cells
        let t;
        if (b === 0) t = i + 1; else if (c === 0) t = i + W; else t = count[b] > count[c] ? i + 1 : i + W;
        if (P[t] && count[P[t]] <= 1) t = t === i + 1 ? i + W : i + 1;
        if (P[t] && count[P[t]] <= 1) continue;
        count[P[t]]--; P[t] = a; count[a]++; changed++;
      } else if (b === c && a !== b && d !== b) {
        let t;
        if (a === 0) t = i; else if (d === 0) t = i + W + 1; else t = count[a] > count[d] ? i : i + W + 1;
        if (P[t] && count[P[t]] <= 1) t = t === i ? i + W + 1 : i;
        if (P[t] && count[P[t]] <= 1) continue;
        count[P[t]]--; P[t] = b; count[b]++; changed++;
      }
    }
    total += changed;
    if (!changed) break;
  }
  log('diagonal fixes', total);
}

// ---------------------------------------------------------------------------
// 8. Province stats from final grid
for (const p of provs) { p.n = 0; p.area = 0; p.cx = 0; p.cy = 0; p.cz = 0; p.minx = W; p.maxx = 0; p.miny = H; p.maxy = 0; p.coast = 0; }
for (let y = 0; y < H; y++) {
  const lat = cellLat(y) * Math.PI / 180;
  for (let x = 0; x < W; x++) {
    const v = P[y * W + x]; if (!v) continue;
    const p = provs[v - 1];
    const lon = cellLon(x) * Math.PI / 180;
    p.n++; p.area += cellArea[y];
    p.cx += Math.cos(lat) * Math.cos(lon); p.cy += Math.sin(lat); p.cz += Math.cos(lat) * Math.sin(lon);
    if (x < p.minx) p.minx = x; if (x > p.maxx) p.maxx = x; if (y < p.miny) p.miny = y; if (y > p.maxy) p.maxy = y;
    const i = y * W + x;
    if ((x > 0 && !P[i - 1]) || (x < W - 1 && !P[i + 1]) || (y > 0 && !P[i - W]) || (y < H - 1 && !P[i + W])) p.coast++;
  }
}
// pole of inaccessibility-ish: distance transform (chamfer) inside each province, pick max near centroid
{
  const dist = new Uint16Array(W * H);
  // forward/backward chamfer passes (distance to a different label)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, v = P[i]; if (!v) continue;
    let d = 65535;
    if (x === 0 || P[i - 1] !== v) d = 1; else d = Math.min(d, dist[i - 1] + 1);
    if (y === 0 || P[i - W] !== v) d = 1; else d = Math.min(d, dist[i - W] + 1);
    dist[i] = d;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x, v = P[i]; if (!v) continue;
    let d = dist[i];
    if (x === W - 1 || P[i + 1] !== v) d = 1; else d = Math.min(d, dist[i + 1] + 1);
    if (y === H - 1 || P[i + W] !== v) d = 1; else d = Math.min(d, dist[i + W] + 1);
    dist[i] = d;
  }
  for (const p of provs) { p.best = -1; p.bestScore = -Infinity; }
  for (const p of provs) {
    const len = Math.hypot(p.cx, p.cy, p.cz);
    p.clat = Math.asin(p.cy / len) * 180 / Math.PI; p.clon = Math.atan2(p.cz, p.cx) * 180 / Math.PI;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, v = P[i]; if (!v) continue;
    const p = provs[v - 1];
    const dLon = (cellLon(x) - p.clon) * Math.cos(cellLat(y) * Math.PI / 180), dLat = cellLat(y) - p.clat;
    const sc = dist[i] * RES - 0.18 * Math.sqrt(dLon * dLon + dLat * dLat);
    if (sc > p.bestScore) { p.bestScore = sc; p.best = i; }
  }
  for (const p of provs) { const x = p.best % W, y = (p.best / W) | 0; p.lon = +cellLon(x).toFixed(3); p.lat = +cellLat(y).toFixed(3); }
}

// ---------------------------------------------------------------------------
// 9. Arc extraction
const OUTSIDE = -1;
const lab = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? OUTSIDE : P[y * W + x];
const isB = (a, b) => a !== b && (a > 0 || b > 0);
// edge ids: horizontal H(x,y) between (x,y-1)&(x,y): x in [0,W), y in [0,H]  -> id = y*W + x
//           vertical   V(x,y) between (x-1,y)&(x,y): x in [0,W], y in [0,H) -> id = NH + y*(W+1) + x
const NH = W * (H + 1);
const visited = new Uint8Array(NH + (W + 1) * H);
function edgeLabels(e) {
  if (e < NH) { const y = Math.floor(e / W), x = e % W; return [lab(x, y - 1), lab(x, y)]; }
  const k = e - NH, y = Math.floor(k / (W + 1)), x = k % (W + 1); return [lab(x - 1, y), lab(x, y)];
}
function edgeCorners(e) { // returns [c1, c2] as [x,y] pairs
  if (e < NH) { const y = Math.floor(e / W), x = e % W; return [[x, y], [x + 1, y]]; }
  const k = e - NH, y = Math.floor(k / (W + 1)), x = k % (W + 1); return [[x, y], [x, y + 1]];
}
function cornerEdges(cx, cy) { // incident boundary edges at a corner
  const out = [];
  // up: V(cx, cy-1), down: V(cx, cy), left: H(cx-1, cy), right: H(cx, cy)
  if (cy - 1 >= 0) { const a = lab(cx - 1, cy - 1), b = lab(cx, cy - 1); if (isB(a, b)) out.push(NH + (cy - 1) * (W + 1) + cx); }
  if (cy < H) { const a = lab(cx - 1, cy), b = lab(cx, cy); if (isB(a, b)) out.push(NH + cy * (W + 1) + cx); }
  if (cx - 1 >= 0) { const a = lab(cx - 1, cy - 1), b = lab(cx - 1, cy); if (isB(a, b)) out.push(cy * W + cx - 1); }
  if (cx < W) { const a = lab(cx, cy - 1), b = lab(cx, cy); if (isB(a, b)) out.push(cy * W + cx); }
  return out;
}
const pairKey = e => { const [a, b] = edgeLabels(e); return a < b ? a + ',' + b : b + ',' + a; };
function isJunction(cx, cy) {
  const es = cornerEdges(cx, cy);
  if (es.length !== 2) return true;
  return pairKey(es[0]) !== pairKey(es[1]);
}
const arcs = []; // {pts:[[x,y],...], left, right}
const sameC = (a, b) => a[0] === b[0] && a[1] === b[1];
function walkFrom(corner, edge) { // walk away from `corner` along `edge` until a junction; returns corner list (excluding start)
  const out = [];
  let c = corner, e = edge;
  for (;;) {
    visited[e] = 1;
    const [c1, c2] = edgeCorners(e);
    const nc = sameC(c1, c) ? c2 : c1;
    out.push(nc);
    if (isJunction(nc[0], nc[1])) return { pts: out, closed: false };
    const es = cornerEdges(nc[0], nc[1]);
    const ne = es[0] === e ? es[1] : es[0];
    if (visited[ne]) return { pts: out, closed: true };
    c = nc; e = ne;
  }
}
for (let e = 0; e < visited.length; e++) {
  if (visited[e]) continue;
  const [la, lb] = edgeLabels(e);
  if (!isB(la, lb)) continue;
  if (la === OUTSIDE && lb === OUTSIDE) continue;
  const [c1, c2] = edgeCorners(e);
  visited[e] = 1;
  // forward from c2 (unless junction), backward from c1
  let fwd = [c2], bwd = [], closed = false;
  if (!isJunction(c2[0], c2[1])) {
    const es = cornerEdges(c2[0], c2[1]); const ne = es[0] === e ? es[1] : es[0];
    if (!visited[ne]) { const r = walkFrom(c2, ne); fwd = fwd.concat(r.pts); closed = r.closed; }
    else closed = true;
  }
  if (!closed && !isJunction(c1[0], c1[1])) {
    const es = cornerEdges(c1[0], c1[1]); const ne = es[0] === e ? es[1] : es[0];
    if (!visited[ne]) bwd = walkFrom(c1, ne).pts;
  }
  const pts = [...bwd.reverse(), c1, ...fwd];
  if (closed && !sameC(pts[0], pts[pts.length - 1])) pts.push(pts[0]);
  // determine left/right labels for direction pts[0] -> pts[1] using the first edge
  const [p0, p1] = [pts[0], pts[1]];
  let left, right;
  if (p0[1] === p1[1]) { // horizontal edge at row-boundary y between cells (x,y-1) above and (x,y) below
    const x = Math.min(p0[0], p1[0]), y = p0[1];
    const up = lab(x, y - 1), dn = lab(x, y);
    if (p1[0] > p0[0]) { left = up; right = dn; } else { left = dn; right = up; }
  } else {
    const x = p0[0], y = Math.min(p0[1], p1[1]);
    const lc = lab(x - 1, y), rc = lab(x, y);
    if (p1[1] > p0[1]) { left = rc; right = lc; } else { left = lc; right = rc; }
  }
  arcs.push({ pts, left, right });
}
log(arcs.length, 'arcs traced');

// simplify: replace stair-steps by edge midpoints, then Douglas-Peucker (in half-cell units)
function dp(pts, eps) {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let md = -1, mi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > eps) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return pts.filter((p, i) => keep[i]);
}
for (const a of arcs) {
  const c = a.pts.map(p => [p[0] * 2, p[1] * 2]);
  const closed = sameC(c[0], c[c.length - 1]) && c.length > 2;
  const mids = [c[0]];
  for (let i = 0; i + 1 < c.length; i++) mids.push([(c[i][0] + c[i + 1][0]) / 2, (c[i][1] + c[i + 1][1]) / 2]);
  mids.push(c[c.length - 1]);
  let s;
  if (closed) {
    const half = Math.floor(mids.length / 2);
    const s1 = dp(mids.slice(0, half + 1), 1.15), s2 = dp(mids.slice(half), 1.15);
    s = s1.concat(s2.slice(1));
  } else s = dp(mids, 1.15);
  // drop duplicate consecutive points
  a.q = s.filter((p, i) => i === 0 || p[0] !== s[i - 1][0] || p[1] !== s[i - 1][1]).map(p => [Math.round(p[0]), Math.round(p[1])]);
}
const totalPts = arcs.reduce((t, a) => t + a.q.length, 0);
log('simplified arcs, points:', totalPts);

// ---------------------------------------------------------------------------
// 10. Province rings from arcs (province on the left)
const startMap = new Map(); // province -> Map(cornerKey -> [signed arc])
const ck = p => p[0] * 100000 + p[1];
for (let i = 0; i < arcs.length; i++) {
  const a = arcs[i];
  const s = a.pts[0], e = a.pts[a.pts.length - 1];
  if (a.left > 0) { const m = startMap.get(a.left) || new Map(); startMap.set(a.left, m); const k = ck(s); (m.get(k) || m.set(k, []).get(k)).push(i); }
  if (a.right > 0) { const m = startMap.get(a.right) || new Map(); startMap.set(a.right, m); const k = ck(e); (m.get(k) || m.set(k, []).get(k)).push(~i); }
}
const arcStart = s => s >= 0 ? arcs[s].pts[0] : arcs[~s].pts[arcs[~s].pts.length - 1];
const arcEnd = s => s >= 0 ? arcs[s].pts[arcs[s].pts.length - 1] : arcs[~s].pts[0];
function ringArea(ring) { // signed area in lon/lat (corner coords: x east, y south) -> convert y to lat
  let a = 0;
  const pts = [];
  for (const s of ring) {
    const arc = arcs[s >= 0 ? s : ~s].pts;
    const seq = s >= 0 ? arc : [...arc].reverse();
    for (let i = 0; i < seq.length - 1; i++) pts.push(seq[i]);
  }
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * (-q[1]) - q[0] * (-p[1]); }
  return { area: a / 2, pts };
}
let badRings = 0;
for (let pi = 0; pi < provs.length; pi++) {
  const m = startMap.get(pi + 1);
  const p = provs[pi];
  p.polys = [];
  if (!m) continue;
  const used = new Set();
  const rings = [];
  for (const [, list] of m) for (const s0 of list) {
    if (used.has(s0)) continue;
    const ring = [s0]; used.add(s0);
    let guard = 0;
    while (!sameC(arcEnd(ring[ring.length - 1]), arcStart(ring[0])) && guard++ < 100000) {
      const nxt = (m.get(ck(arcEnd(ring[ring.length - 1]))) || []).find(s => !used.has(s));
      if (nxt === undefined) { badRings++; console.warn('open ring in', provs[pi].region.unit.name, provs[pi].region.unit.a3); break; }
      ring.push(nxt); used.add(nxt);
    }
    rings.push(ring);
  }
  const outers = [], holes = [];
  for (const r of rings) { const ra = ringArea(r); (ra.area > 0 ? outers : holes).push({ r, ...ra }); }
  outers.sort((a, b) => a.area - b.area);
  const polys = outers.map(o => ({ o, holes: [] }));
  const pip = (pt, pts) => { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) ins = !ins; } return ins; };
  for (const h of holes) {
    const pt = [h.pts[0][0] + 0.25, h.pts[0][1] + 0.25];
    const tgt = polys.find(pl => pip(h.pts[0], pl.o.pts)) || polys.find(pl => pip(pt, pl.o.pts));
    if (tgt) tgt.holes.push(h); else badRings++; // 1-cell artifacts; dropping them is harmless
  }
  p.polys = polys.map(pl => [pl.o.r, ...pl.holes.map(h => h.r)]);
}
log('rings assembled, bad rings:', badRings);

// ---------------------------------------------------------------------------
// 11. Adjacency (shared arcs) + straits
const neighbors = provs.map(() => new Map());
for (const a of arcs) {
  if (a.left > 0 && a.right > 0) {
    const len = a.pts.length;
    neighbors[a.left - 1].set(a.right - 1, (neighbors[a.left - 1].get(a.right - 1) || 0) + len);
    neighbors[a.right - 1].set(a.left - 1, (neighbors[a.right - 1].get(a.left - 1) || 0) + len);
  }
}
// antimeridian wrap adjacency
for (let y = 0; y < H; y++) { const a = P[y * W + W - 1], b = P[y * W]; if (a && b && a !== b) { neighbors[a - 1].set(b - 1, 1); neighbors[b - 1].set(a - 1, 1); } }
// straits: land cells of different provinces separated by <= 6 cells (~25 km) of water in a straight line
const straits = new Map();
{
  const R = 6;
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const a = P[y * W + x]; if (!a) continue;
    for (const [dx, dy] of dirs) {
      const nx = x + dx, ny = y + dy;
      if (nx >= W || ny < 0 || ny >= H || P[ny * W + nx]) continue; // must start into water
      for (let k = 2; k <= R; k++) {
        const xx = x + dx * k, yy = y + dy * k;
        if (xx < 0 || xx >= W || yy < 0 || yy >= H) break;
        const b = P[yy * W + xx];
        if (!b) continue;
        if (b !== a && !neighbors[a - 1].has(b - 1)) {
          const key = a < b ? a + ',' + b : b + ',' + a;
          straits.set(key, Math.min(straits.get(key) || 99, k));
        }
        break;
      }
    }
  }
}
log(straits.size, 'strait links');

// ---------------------------------------------------------------------------
// 12. Sea zones (coarse grid BFS through water from named seeds)
const CW = 1440, CH = 720, CR = 0.25;
const cWater = new Uint8Array(CW * CH);
{
  // a coarse cell is water if <= 35% of its fine cells are land; Antarctica (no provinces) via topo texture
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) {
    let land = 0, tot = 0;
    for (let yy = 0; yy < 6; yy += 2) for (let xx = 0; xx < 6; xx += 2) {
      const fx = Math.floor(cx * CR / RES) + xx, fy = Math.floor(cy * CR / RES) + yy;
      if (fx < W && fy < H) { tot++; if (P[fy * W + fx]) land++; }
    }
    const lat = 90 - (cy + 0.5) * CR;
    const isAnt = lat < -60 && sample(topo, -180 + (cx + 0.5) * CR, lat)[0] > 20;
    cWater[cy * CW + cx] = (land / tot <= 0.35 && !isAnt) ? 1 : 0;
  }
}
const zoneOf = new Int16Array(CW * CH).fill(-1);
{
  let q = [];
  SEA_ZONES.forEach((z, zi) => {
    let cx = Math.floor((z.lon + 180) / CR), cy = Math.floor((90 - z.lat) / CR);
    // find nearest water cell
    let best = -1, bd = Infinity;
    for (let dy = -40; dy <= 40; dy++) for (let dx = -40; dx <= 40; dx++) {
      const xx = (cx + dx + CW) % CW, yy = cy + dy; if (yy < 0 || yy >= CH) continue;
      if (cWater[yy * CW + xx] && zoneOf[yy * CW + xx] < 0 && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = yy * CW + xx; }
    }
    if (best < 0) { console.warn('sea zone seed on land:', z.name); return; }
    zoneOf[best] = zi; q.push(best);
  });
  while (q.length) {
    const nq = [];
    for (const c of q) {
      const x = c % CW, y = (c / CW) | 0, z = zoneOf[c];
      for (const n of [y * CW + (x + 1) % CW, y * CW + (x - 1 + CW) % CW, y > 0 ? c - CW : -1, y < CH - 1 ? c + CW : -1]) {
        if (n >= 0 && cWater[n] && zoneOf[n] < 0) { zoneOf[n] = z; nq.push(n); }
      }
    }
    q = nq;
  }
}
const zoneAdj = SEA_ZONES.map(() => new Set());
for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
  const a = zoneOf[y * CW + x]; if (a < 0) continue;
  for (const n of [y * CW + (x + 1) % CW, y < CH - 1 ? (y + 1) * CW + x : -1]) {
    if (n < 0) continue; const b = zoneOf[n]; if (b >= 0 && b !== a) { zoneAdj[a].add(b); zoneAdj[b].add(a); }
  }
}
// coastal provinces -> adjacent sea zones (sample coastal cells)
const provZones = provs.map(() => new Map());
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x, v = P[i]; if (!v) continue;
  if ((x & 1) || (y & 1)) continue;
  let coastal = false;
  for (let d = 1; d <= 2 && !coastal; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
    const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; if (!P[yy * W + xx]) coastal = true;
  }
  if (!coastal) continue;
  const cx = Math.floor(cellLon(x) + 180) / CR | 0, cy = Math.floor((90 - cellLat(y)) / CR);
  let z = -1;
  for (let r = 0; r <= 3 && z < 0; r++) for (let dy = -r; dy <= r && z < 0; dy++) for (let dx = -r; dx <= r; dx++) {
    const xx = (cx + dx + CW) % CW, yy = cy + dy; if (yy < 0 || yy >= CH) continue;
    if (zoneOf[yy * CW + xx] >= 0) { z = zoneOf[yy * CW + xx]; break; }
  }
  if (z >= 0) provZones[v - 1].set(z, (provZones[v - 1].get(z) || 0) + 1);
}
log('sea zones assigned');

// ---------------------------------------------------------------------------
// 13. Province naming, cities, terrain, final records
const subsOfRegion = r => r.subs.map(sid => subs[sid]);
// re-estimate province pop from subs: each sub's pop distributed by area share among the provinces containing it
const subProvArea = new Map();
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x, v = P[i], s = subOf[i]; if (!v || s < 0) continue;
  const k = s * 65536 + (v - 1); subProvArea.set(k, (subProvArea.get(k) || 0) + cellArea[y]);
}
for (const p of provs) { p.popRural = 0; p.cities = []; p.subVotes = new Map(); }
for (const [k, a] of subProvArea) {
  const s = subs[Math.floor(k / 65536)], pv = provs[k % 65536];
  const shareRural = s.hab / Math.max(1e-9, s.area) * a; // habitability-weighted
  pv.popRural += shareRural;
  pv.subVotes.set(s.id, (pv.subVotes.get(s.id) || 0) + a);
}
// recompute pop: country pop split 50% by rural habitability across provinces, 50% by city pops
{
  const byA3 = {};
  for (const p of provs) {
    // majority sub decides the "a3" (source entity)
    let bs = -1, ba = 0; for (const [sid, a] of p.subVotes) if (a > ba) { ba = a; bs = sid; }
    p.sub = subs[bs]; p.a3 = p.sub.unit.a3; p.info = p.sub.info;
    (byA3[p.a3] = byA3[p.a3] || { rural: 0, city: 0, list: [] }).list.push(p);
    byA3[p.a3].rural += p.popRural;
  }
  for (const c of cityList) {
    const v = P[c.y * W + c.x] || (() => { // city in water: nearest province
      for (let r = 1; r <= 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const xx = c.x + dx, yy = c.y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const vv = P[yy * W + xx]; if (vv) return vv; }
      return 0; })();
    if (!v) continue;
    const p = provs[v - 1]; p.cities.push(c);
    if (byA3[p.a3]) byA3[p.a3].city += c.pop;
  }
  for (const a in byA3) {
    const d = byA3[a]; const pop = Math.max(adm0Info[a]?.pop || 0, 500);
    for (const p of d.list) {
      const cityPop = p.cities.reduce((t, c) => t + c.pop, 0);
      const rs = d.rural > 0 ? p.popRural / d.rural : 1 / d.list.length;
      const cs = d.city > 0 ? cityPop / d.city : rs;
      p.pop = Math.round(pop * (0.55 * rs + 0.45 * cs));
    }
  }
}
const DIRS = ['East', 'North-East', 'North', 'North-West', 'West', 'South-West', 'South', 'South-East'];
const usedNames = new Map();
for (const p of provs) {
  p.cities.sort((a, b) => b.pop - a.pop);
  const r = p.region;
  let name;
  if (r.mergedNames && r.mergedNames.length > 1) {
    // merged group: largest city if it is big, else largest member unit
    const big = p.cities[0];
    const top = [...r.mergedNames].sort((a, b) => b.p - a.p)[0].n;
    name = big && big.pop > 1000000 ? big.name : top;
  } else if (r.piece) {
    const big = p.cities[0];
    if (big && big.pop >= 40000) name = big.name;
    else {
      const s = p.sub; const scx = s.sx / s.n, scy = s.sy / s.n;
      const px = (p.lon + 180) / RES, py = (90 - p.lat) / RES;
      const ang = Math.atan2(-(py - scy), px - scx);
      name = s.unit.name + ' ' + DIRS[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];
    }
  } else name = p.sub.unit.name;
  name = (name || 'Unnamed').replace(/ Voivodeship$/, '').replace(/^of /, '');
  const n = usedNames.get(p.a3 + name) || 0; usedNames.set(p.a3 + name, n + 1);
  if (n) name = name + ' ' + ['', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][Math.min(n, 7)];
  p.name = name;
  // terrain by majority vote of its subs (weighted by overlap) + elevation stats
  const tv = { snow: 0, desert: 0, jungle: 0, forest: 0, plains: 0 }; let e = 0, e2 = 0, ns = 0;
  for (const [sid, a] of p.subVotes) { const s = subs[sid]; const f = a / s.area;
    for (const k in tv) tv[k] += s.terr[k] * f; e += s.elev * f; e2 += s.elev2 * f; ns += s.samples * f; }
  const me = e / Math.max(1e-9, ns), sd = Math.sqrt(Math.max(0, e2 / Math.max(1e-9, ns) - me * me));
  let cls = 'plains', bv = -1; for (const k in tv) if (tv[k] > bv) { bv = tv[k]; cls = k; }
  let terrain = cls === 'snow' ? 'arctic' : cls;
  if (me > 0.30 || sd > 0.11) terrain = 'mountain';
  else if (me > 0.16 || sd > 0.065) terrain = terrain === 'desert' ? 'desert' : 'hills';
  const dens = p.pop / Math.max(1, p.area);
  if (dens > 900 && p.area < 12000) terrain = 'urban';
  if (Math.abs(p.lat) > 64 && terrain !== 'mountain') terrain = 'arctic';
  p.terrain = terrain; p.elev = +me.toFixed(3);
  p.fert = +((tv.plains * 1.0 + tv.forest * 0.6 + tv.jungle * 0.45 + tv.desert * 0.05 + tv.snow * 0.02) / Math.max(1, p.area) * (me > 0.3 ? 0.4 : 1)).toFixed(3);
}

// ---------------------------------------------------------------------------
// 14. Output
const enc = [];
for (const a of arcs) {
  const out = [a.left > 0 ? a.left - 1 : a.left === 0 ? -1 : -2, a.right > 0 ? a.right - 1 : a.right === 0 ? -1 : -2, a.q[0][0], a.q[0][1]];
  for (let i = 1; i < a.q.length; i++) out.push(a.q[i][0] - a.q[i - 1][0], a.q[i][1] - a.q[i - 1][1]);
  enc.push(out);
}
const provOut = provs.map((p, i) => {
  const nb = [...neighbors[i].keys()];
  const st = [];
  for (const [k, d] of straits) { const [a, b] = k.split(',').map(Number); if (a - 1 === i) st.push(b - 1); else if (b - 1 === i) st.push(a - 1); }
  const zones = [...provZones[i].entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]);
  return {
    n: p.name, a3: p.a3, nat: p.info.nat, lg: p.info.lang,
    o: SCEN.map(s => p.info.own[s]), c: SCEN.map(s => p.info.ctl[s] === p.info.own[s] ? 0 : p.info.ctl[s]),
    ll: [p.lon, p.lat], ar: Math.round(p.area), pop: p.pop, t: p.terrain, el: p.elev, fe: p.fert,
    nb, st, sz: zones, co: p.coast > 0 ? 1 : 0,
    ci: p.cities.slice(0, 8).map(c => [c.name, c.lon, c.lat, Math.round(c.pop), c.cap]),
    pg: p.polys, bb: [+(cellLon(p.minx) - RES / 2).toFixed(2), +(cellLat(p.maxy) - RES / 2).toFixed(2), +(cellLon(p.maxx) + RES / 2).toFixed(2), +(cellLat(p.miny) + RES / 2).toFixed(2)],
  };
});
const countries = {};
for (const a3 in adm0Info) { const c = adm0Info[a3]; countries[a3] = { n: c.name, l: c.long, i2: c.iso2, pop: c.pop, gdp: c.gdp, sov: sovOf(a3), ct: c.continent, sr: c.subregion, mc: c.mapcolor, ig: c.income, lb: [c.lx, c.ly] }; }
const world = {
  version: 1, res: RES, w: W, h: H, scenarios: SCEN,
  arcs: enc, provinces: provOut, countries,
  seaZones: SEA_ZONES.map((z, i) => ({ n: z.name, ll: [z.lon, z.lat], adj: [...zoneAdj[i]] })),
};
fs.writeFileSync(OUT, JSON.stringify(world));
log('wrote', OUT, (fs.statSync(OUT).size / 1e6).toFixed(2), 'MB');
// quick report
const per = {};
for (const p of provOut) per[p.a3] = (per[p.a3] || 0) + 1;
console.log('provinces per country (top 40):', Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 40).map(e => e.join(':')).join(' '));
const ar = provOut.map(p => p.ar).sort((a, b) => a - b);
console.log('area quantiles', [0.05, 0.25, 0.5, 0.75, 0.95, 1].map(q => ar[Math.min(ar.length - 1, Math.floor(q * ar.length))]).join(' '));
