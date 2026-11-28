// Global Dominion — static world data: decodes data/world.json (provinces + shared-arc topology).
// The visual globe and the simulation both read from this; neither mutates it.
import earcut from '../lib/earcut.js';
import { lonLatToVec3, pointInRing, DEG } from './util.js';

const MAX_SEG = 0.45; // degrees: densify long straight edges so they follow the sphere

function chaikin(pts) { // pts: flat [lon,lat,...]; endpoints kept fixed
  const n = pts.length / 2;
  if (n < 3) return pts;
  const out = [pts[0], pts[1]];
  for (let i = 0; i < n - 1; i++) {
    const x0 = pts[i * 2], y0 = pts[i * 2 + 1], x1 = pts[i * 2 + 2], y1 = pts[i * 2 + 3];
    if (i > 0) out.push(0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1);
    if (i < n - 2) out.push(0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1);
  }
  out.push(pts[pts.length - 2], pts[pts.length - 1]);
  return out;
}
function densify(pts) {
  const out = [pts[0], pts[1]];
  for (let i = 2; i < pts.length; i += 2) {
    const x0 = pts[i - 2], y0 = pts[i - 1], x1 = pts[i], y1 = pts[i + 1];
    const L = Math.hypot(x1 - x0, y1 - y0);
    const k = Math.ceil(L / MAX_SEG);
    for (let j = 1; j < k; j++) out.push(x0 + (x1 - x0) * j / k, y0 + (y1 - y0) * j / k);
    out.push(x1, y1);
  }
  return out;
}

export async function loadWorld(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not load ' + url);
  const total = +res.headers.get('content-length') || 0;
  let text;
  if (res.body && total && onProgress) {
    const reader = res.body.getReader(); const chunks = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onProgress(Math.min(1, got / total)); }
    const all = new Uint8Array(got); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    text = new TextDecoder().decode(all);
  } else text = await res.text();
  return buildWorld(JSON.parse(text));
}

export function buildWorld(J) {
  const RES = J.res;
  const half = RES / 2;
  // ---- arcs ----
  const arcs = J.arcs.map(a => {
    let x = a[2], y = a[3];
    const raw = [-180 + x * half, 90 - y * half];
    for (let i = 4; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; raw.push(-180 + x * half, 90 - y * half); }
    const pts = Float64Array.from(densify(chaikin(raw)));
    return { left: a[0], right: a[1], pts };
  });
  // ---- provinces ----
  const scen = J.scenarios;
  const provinces = J.provinces.map((p, id) => {
    const owners = {}, ctrls = {};
    scen.forEach((s, i) => { owners[s] = p.o[i]; ctrls[s] = p.c[i] || p.o[i]; });
    const rings = p.pg.map(poly => poly.map(ring => {
      const out = [];
      for (const s of ring) {
        const a = arcs[s >= 0 ? s : ~s].pts, n = a.length / 2;
        if (s >= 0) for (let i = 0; i < n - 1; i++) out.push(a[i * 2], a[i * 2 + 1]);
        else for (let i = n - 1; i > 0; i--) out.push(a[i * 2], a[i * 2 + 1]);
      }
      return out;
    }));
    const [lon, lat] = p.ll;
    const v = lonLatToVec3(lon, lat, 1);
    // angular radius (for animations / labels)
    const [x0, y0, x1, y1] = p.bb;
    let rad = 0;
    for (const [cx, cy] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      const w = lonLatToVec3(cx, cy, 1);
      rad = Math.max(rad, Math.acos(Math.max(-1, Math.min(1, v[0] * w[0] + v[1] * w[1] + v[2] * w[2]))));
    }
    return {
      id, name: p.n, a3: p.a3, nat: p.nat, lang: p.lg, owners, ctrls, lon, lat, v, area: p.ar, basePop: p.pop,
      terrain: p.t, elev: p.el, fert: p.fe, nb: p.nb, straits: p.st, seaZones: p.sz, coastal: !!p.co,
      cities: p.ci.map(c => ({ name: c[0], lon: c[1], lat: c[2], pop: c[3], cap: c[4] })),
      rings, bbox: p.bb, radius: Math.min(rad, 0.35),
    };
  });
  // all land neighbours including straits
  for (const p of provinces) p.adj = [...new Set([...p.nb, ...p.straits])];
  // ---- spatial index (1 degree buckets) ----
  const grid = new Map();
  provinces.forEach(p => {
    const [x0, y0, x1, y1] = p.bbox;
    for (let gx = Math.floor(x0); gx <= Math.floor(x1); gx++) for (let gy = Math.floor(y0); gy <= Math.floor(y1); gy++) {
      const k = gx * 1000 + gy; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(p.id);
    }
  });
  function provinceAt(lon, lat) {
    const l = grid.get(Math.floor(lon) * 1000 + Math.floor(lat));
    if (!l) return -1;
    for (const id of l) {
      const p = provinces[id];
      const [x0, y0, x1, y1] = p.bbox;
      if (lon < x0 || lon > x1 || lat < y0 || lat > y1) continue;
      for (const poly of p.rings) {
        if (!pointInRing(lon, lat, poly[0])) continue;
        let inHole = false;
        for (let h = 1; h < poly.length; h++) if (pointInRing(lon, lat, poly[h])) { inHole = true; break; }
        if (!inHole) return id;
      }
    }
    return -1;
  }
  const seaZones = J.seaZones.map((z, i) => ({ id: i, name: z.n, lon: z.ll[0], lat: z.ll[1], adj: z.adj, v: lonLatToVec3(z.ll[0], z.ll[1], 1), provs: [] }));
  for (const p of provinces) for (const z of p.seaZones) seaZones[z].provs.push(p.id);
  return { arcs, provinces, countries: J.countries, seaZones, provinceAt, scenarios: scen };
}

// Triangulated province fill geometry (lon/lat -> unit sphere), subdivided so big triangles hug the globe.
export function buildFillGeometry(world, radius = 1.0006) {
  const pos = [], uv = [], pid = [], idx = [];
  const MAXE = 1.6;
  let vbase = 0;
  for (const p of world.provinces) {
    for (const poly of p.rings) {
      const flat = [], holes = [];
      for (let r = 0; r < poly.length; r++) { if (r > 0) holes.push(flat.length / 2); for (const c of poly[r]) flat.push(c); }
      if (flat.length < 6) continue;
      const tri = earcut(flat, holes.length ? holes : null, 2);
      // local vertex list (lon/lat) with midpoint cache for watertight subdivision
      const vx = flat.slice();
      const mid = new Map();
      const midpoint = (a, b) => {
        const k = a < b ? a * 1048576 + b : b * 1048576 + a;
        let m = mid.get(k);
        if (m === undefined) { m = vx.length / 2; vx.push((vx[a * 2] + vx[b * 2]) / 2, (vx[a * 2 + 1] + vx[b * 2 + 1]) / 2); mid.set(k, m); }
        return m;
      };
      const d2 = (a, b) => (vx[a * 2] - vx[b * 2]) ** 2 + (vx[a * 2 + 1] - vx[b * 2 + 1]) ** 2;
      const outTri = [];
      const stack = [];
      for (let i = 0; i < tri.length; i += 3) stack.push(tri[i], tri[i + 1], tri[i + 2]);
      let guard = 0;
      while (stack.length && guard++ < 400000) {
        const c = stack.pop(), b = stack.pop(), a = stack.pop();
        const ab = d2(a, b), bc = d2(b, c), ca = d2(c, a);
        const m = Math.max(ab, bc, ca);
        if (m <= MAXE * MAXE) { outTri.push(a, b, c); continue; }
        if (m === ab) { const q = midpoint(a, b); stack.push(a, q, c, q, b, c); }
        else if (m === bc) { const q = midpoint(b, c); stack.push(a, b, q, a, q, c); }
        else { const q = midpoint(c, a); stack.push(a, b, q, q, b, c); }
      }
      const n = vx.length / 2;
      const tmp = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        const lon = vx[i * 2], lat = vx[i * 2 + 1];
        lonLatToVec3(lon, lat, radius, tmp);
        pos.push(tmp[0], tmp[1], tmp[2]);
        uv.push((lon + 180) / 360, (lat + 90) / 180);
        pid.push(p.id);
      }
      for (const t of outTri) idx.push(vbase + t);
      vbase += n;
    }
  }
  return { positions: new Float32Array(pos), uvs: new Float32Array(uv), pids: new Float32Array(pid), index: new Uint32Array(idx) };
}

// Instanced border segments: per segment endpoints A,B (unit sphere * radius) and arc index.
export function buildBorderSegments(world, radius = 1.0009) {
  let n = 0;
  for (const a of world.arcs) n += a.pts.length / 2 - 1;
  const A = new Float32Array(n * 3), B = new Float32Array(n * 3), I = new Float32Array(n);
  let k = 0;
  const t0 = [0, 0, 0], t1 = [0, 0, 0];
  world.arcs.forEach((a, ai) => {
    const p = a.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      lonLatToVec3(p[i], p[i + 1], radius, t0); lonLatToVec3(p[i + 2], p[i + 3], radius, t1);
      A.set(t0, k * 3); B.set(t1, k * 3); I[k] = ai; k++;
    }
  });
  return { A, B, I, count: n };
}
export { DEG };
