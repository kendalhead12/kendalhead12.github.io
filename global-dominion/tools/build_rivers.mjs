// Global Dominion — rivers (Natural Earth 10m river centerlines, public domain) -> data/rivers.json
// Usage: node tools/build_rivers.mjs <naturalEarthDir>
import fs from 'fs';
import path from 'path';
const NE = process.argv[2];
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'data', 'rivers.json');
const src = JSON.parse(fs.readFileSync(path.join(NE, 'ne_10m_rivers_lake_centerlines.geojson'), 'utf8'));
function dp(pts, eps) {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let md = -1, mi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L; if (d > md) { md = d; mi = i; } }
    if (md > eps) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((p, i) => keep[i]);
}
const out = [];
let n = 0;
for (const f of src.features) {
  const r = f.properties.scalerank;
  if (r > 7 || f.properties.featurecla === 'Lake Centerline' && r > 5) continue;
  const g = f.geometry; if (!g) continue;
  const lines = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
  for (const l of lines) {
    const s = dp(l, r <= 3 ? 0.03 : 0.05);
    if (s.length < 2) continue;
    const q = [r];
    let px = 0, py = 0;
    for (const [x, y] of s) { const qx = Math.round(x * 50), qy = Math.round(y * 50); q.push(qx - px, qy - py); px = qx; py = qy; }
    out.push(q); n += s.length;
  }
}
fs.writeFileSync(OUT, JSON.stringify({ scale: 50, lines: out }));
console.log('rivers:', out.length, 'lines', n, 'points', (fs.statSync(OUT).size / 1024).toFixed(0), 'KB');
