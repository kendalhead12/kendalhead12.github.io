// Global Dominion — curved country-name labels that lie on the globe surface, fitted to the
// shape of each country's largest contiguous territory (recomputed when borders change).
import { THREE } from './globe.js';
import { DEG } from '../util.js';

const measureCanvas = document.createElement('canvas').getContext('2d');
const FONT_PX = 72;
const FONT = `600 ${FONT_PX}px "Cinzel", "Trajan Pro", Georgia, "Times New Roman", serif`;

function textCanvas(text, spacing) {
  measureCanvas.font = FONT;
  const chars = [...text];
  const widths = chars.map(c => measureCanvas.measureText(c).width);
  const sp = FONT_PX * spacing;
  const total = widths.reduce((a, b) => a + b, 0) + sp * (chars.length - 1);
  const pad = 14;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(total + pad * 2); cv.height = Math.ceil(FONT_PX * 1.35 + pad * 2);
  const ctx = cv.getContext('2d');
  ctx.font = FONT; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  let x = pad;
  const y = cv.height / 2 + FONT_PX * 0.04;
  // outline pass then fill pass
  for (const pass of [0, 1]) {
    x = pad;
    chars.forEach((c, i) => {
      if (pass === 0) { ctx.strokeStyle = 'rgba(10,12,18,0.85)'; ctx.lineWidth = 9; ctx.strokeText(c, x, y); }
      else { ctx.fillStyle = 'rgba(250,246,232,0.97)'; ctx.fillText(c, x, y); }
      x += widths[i] + sp;
    });
  }
  return { canvas: cv, aspect: cv.width / cv.height, inner: (total) / (FONT_PX * 1.35) };
}

// Largest connected group of provinces (by area) among `ids`.
export function mainComponent(world, ids) {
  const set = new Set(ids), seen = new Set();
  let best = null, bestA = -1;
  const comps = [];
  for (const s of ids) {
    if (seen.has(s)) continue;
    const comp = [s]; seen.add(s);
    for (let i = 0; i < comp.length; i++) for (const n of world.provinces[comp[i]].adj) if (set.has(n) && !seen.has(n)) { seen.add(n); comp.push(n); }
    const a = comp.reduce((t, id) => t + world.provinces[id].area, 0);
    comps.push({ ids: comp, area: a });
    if (a > bestA) { bestA = a; best = comp; }
  }
  comps.sort((a, b) => b.area - a.area);
  return { main: best || [], area: bestA, comps };
}

export function buildLabel(world, ids, text, opts = {}) {
  if (!ids.length || !text) return null;
  const P = world.provinces;
  // centroid
  let cx = 0, cy = 0, cz = 0, A = 0;
  for (const id of ids) { const p = P[id]; cx += p.v[0] * p.area; cy += p.v[1] * p.area; cz += p.v[2] * p.area; A += p.area; }
  const C = new THREE.Vector3(cx, cy, cz).normalize();
  const lon = Math.atan2(-C.z, C.x), lat = Math.asin(C.y);
  const E = new THREE.Vector3(-Math.sin(lon), 0, -Math.cos(lon));
  const N = new THREE.Vector3(-Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon));
  const proj = v => { const d = v[0] * C.x + v[1] * C.y + v[2] * C.z; if (d < 0.2) return null; return [(v[0] * E.x + v[1] * E.y + v[2] * E.z) / d, (v[0] * N.x + v[1] * N.y + v[2] * N.z) / d]; };
  // weighted centres for PCA; ring samples for extents
  const centres = [], samples = [];
  const tmp = [0, 0, 0];
  for (const id of ids) {
    const p = P[id];
    const c = proj(p.v); if (c) centres.push([c[0], c[1], p.area]);
    for (const poly of p.rings) {
      const r = poly[0]; const step = Math.max(2, Math.floor(r.length / 2 / 24)) * 2;
      for (let i = 0; i < r.length; i += step) {
        const lo = r[i] * DEG, la = r[i + 1] * DEG, cl = Math.cos(la);
        tmp[0] = cl * Math.cos(lo); tmp[1] = Math.sin(la); tmp[2] = -cl * Math.sin(lo);
        const q = proj(tmp); if (q) samples.push(q);
      }
    }
  }
  if (centres.length === 0 || samples.length < 3) return null;
  let mx = 0, my = 0, W = 0;
  for (const [x, y, w] of centres) { mx += x * w; my += y * w; W += w; }
  mx /= W; my /= W;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y, w] of samples.map(s => [s[0], s[1], 1])) { sxx += (x - mx) ** 2 * w; syy += (y - my) ** 2 * w; sxy += (x - mx) * (y - my) * w; }
  let theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  // keep text readable (left-to-right, never upside down) and avoid near-vertical labels
  if (theta > Math.PI / 2) theta -= Math.PI; if (theta < -Math.PI / 2) theta += Math.PI;
  theta = Math.max(-1.05, Math.min(1.05, theta));
  const ct = Math.cos(theta), st = Math.sin(theta);
  const rot = (x, y) => [(x - mx) * ct + (y - my) * st, -(x - mx) * st + (y - my) * ct];
  const U = samples.map(s => rot(s[0], s[1]));
  let umin = Infinity, umax = -Infinity;
  for (const [u] of U) { if (u < umin) umin = u; if (u > umax) umax = u; }
  // quadratic fit v = a u^2 + b u + c through rotated centres (weighted)
  const Cr = centres.map(([x, y, w]) => [...rot(x, y), w]);
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0;
  for (const [u, v, w] of Cr) { s0 += w; s1 += w * u; s2 += w * u * u; s3 += w * u ** 3; s4 += w * u ** 4; t0 += w * v; t1 += w * u * v; t2 += w * u * u * v; }
  let a = 0, b = 0, c = 0;
  const det = s4 * (s2 * s0 - s1 * s1) - s3 * (s3 * s0 - s1 * s2) + s2 * (s3 * s1 - s2 * s2);
  if (Cr.length >= 4 && Math.abs(det) > 1e-18) {
    a = (t2 * (s2 * s0 - s1 * s1) - s3 * (t1 * s0 - s1 * t0) + s2 * (t1 * s1 - s2 * t0)) / det;
    b = (s4 * (t1 * s0 - t0 * s1) - t2 * (s3 * s0 - s1 * s2) + s2 * (s3 * t0 - t1 * s2)) / det;
    c = (s4 * (s2 * t0 - s1 * t1) - s3 * (s3 * t0 - s2 * t1) + t2 * (s3 * s1 - s2 * s2)) / det;
  } else { c = 0; }
  const span = umax - umin;
  const maxA = 1.2 / Math.max(1e-6, span);
  a = Math.max(-maxA, Math.min(maxA, a)); b = Math.max(-0.6, Math.min(0.6, b));
  // available thickness around the curve near the middle
  const ucen = (umin + umax) / 2;
  let vlo = Infinity, vhi = -Infinity;
  for (const [u, v] of U) {
    if (Math.abs(u - ucen) > span * 0.3) continue;
    const r = v - (a * u * u + b * u + c);
    if (r < vlo) vlo = r; if (r > vhi) vhi = r;
  }
  if (!isFinite(vlo)) { vlo = -span * 0.1; vhi = span * 0.1; }
  const thick = Math.max(1e-4, vhi - vlo);
  const T = textCanvas(text.toUpperCase(), opts.spacing ?? 0.28);
  let L = span * (opts.fill ?? 0.78);
  let hgt = L / T.aspect;
  if (hgt > thick * 0.8) { hgt = thick * 0.8; L = hgt * T.aspect; }
  hgt = Math.min(hgt, opts.maxH ?? 0.09);
  L = hgt * T.aspect;
  if (hgt < 0.0012) return null;
  const voff = (vlo + vhi) / 2; // centre the text vertically in the territory
  // build strip geometry
  const SEG = 28, R = opts.radius ?? 1.0018;
  const pos = [], uv = [], idx = [];
  const u0 = ucen - L / 2;
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG, u = u0 + L * t;
    const v = a * u * u + b * u + c + voff;
    const dv = 2 * a * u + b, tl = Math.hypot(1, dv);
    const nx = -dv / tl, ny = 1 / tl;
    for (const side of [-1, 1]) {
      const uu = u + nx * side * hgt / 2, vv = v + ny * side * hgt / 2;
      // un-rotate to tangent plane
      const x = mx + uu * ct - vv * st, y = my + uu * st + vv * ct;
      const p3 = C.clone().add(E.clone().multiplyScalar(x)).add(N.clone().multiplyScalar(y)).normalize().multiplyScalar(R);
      pos.push(p3.x, p3.y, p3.z); uv.push(t, side < 0 ? 0 : 1);
    }
    if (i < SEG) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const tex = new THREE.CanvasTexture(T.canvas);
  tex.anisotropy = 4; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0 });
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 7;
  mesh.userData = { center: [C.x, C.y, C.z], height: hgt, maxPx: opts.maxPx ?? 120, alpha: opts.alpha ?? 0.92 };
  return mesh;
}
