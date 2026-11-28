// Global Dominion — shared utilities
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);
export const DEG = Math.PI / 180;

// ---- deterministic RNG (mulberry32) ----
export function makeRng(seed) {
  let s = seed >>> 0;
  const r = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  r.range = (a, b) => a + r() * (b - a);
  r.getState = () => s;
  r.setState = v => { s = v >>> 0; };
  return r;
}
export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// ---- geometry ----
export function lonLatToVec3(lon, lat, r = 1, out = [0, 0, 0]) {
  const la = lat * DEG, lo = lon * DEG, c = Math.cos(la);
  out[0] = r * c * Math.cos(lo); out[1] = r * Math.sin(la); out[2] = -r * c * Math.sin(lo);
  return out;
}
export function vec3ToLonLat(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  return [Math.atan2(-z, x) / DEG, Math.asin(y / len) / DEG];
}
export function gcDist(lon1, lat1, lon2, lat2) { // km
  const p1 = lat1 * DEG, p2 = lat2 * DEG, dp = p2 - p1, dl = (lon2 - lon1) * DEG;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
export function pointInRing(x, y, ring) { // ring: flat [x0,y0,x1,y1,...]
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], yi = ring[i + 1], xj = ring[j], yj = ring[j + 1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---- colours ----
export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const v = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
export const rgbToHex = ([r, g, b]) => '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
export function hsl(h, s, l) { // h 0..360, s,l 0..1 -> [r,g,b] 0..255
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  let r, g, b;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255].map(Math.round);
}
export function mixRgb(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
export const css = (rgb, a = 1) => a >= 1 ? `rgb(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0})` : `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${a})`;
// colour ramps for map modes
export function ramp(stops, t) {
  t = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(t));
  return mixRgb(stops[i], stops[i + 1], t - i);
}

// ---- formatting ----
export function fmtNum(v, d = 1) {
  const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(d) + 'T';
  if (a >= 1e9) return (v / 1e9).toFixed(d) + 'B';
  if (a >= 1e6) return (v / 1e6).toFixed(d) + 'M';
  if (a >= 1e4) return (v / 1e3).toFixed(d === 0 ? 0 : Math.max(0, d - 1)) + 'k';
  if (a >= 100) return Math.round(v).toString();
  return (Math.round(v * 10 ** d) / 10 ** d).toString();
}
export const fmtMoney = v => (v < 0 ? '-$' : '$') + fmtNum(Math.abs(v));
export const fmtPct = (v, d = 1) => (v * 100).toFixed(d) + '%';
export const fmtSigned = (v, d = 1) => (v >= 0 ? '+' : '') + v.toFixed(d);
export const fmtKm2 = v => fmtNum(v, 1) + ' km²';

// ---- calendar ---- (day index = days since 1800-01-01 UTC)
const EPOCH = Date.UTC(1800, 0, 1);
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function dayIndex(y, m, d) { return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86400000); }
export function dateOf(day) { const dt = new Date(EPOCH + day * 86400000); return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }; }
export function fmtDate(day, short = false) {
  const { y, m, d } = dateOf(day);
  return short ? `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}` : `${d} ${MONTHS[m - 1]} ${y}`;
}
export const yearOf = day => dateOf(day).y;
export function parseDate(s) { const [y, m, d] = s.split('-').map(Number); return dayIndex(y, m, d); }

// ---- DOM helpers ----
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'tip') el.dataset.tip = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
export const $ = (sel, root = document) => root.querySelector(sel);

// ---- events ----
export class Emitter {
  constructor() { this._l = {}; }
  on(e, f) { (this._l[e] = this._l[e] || []).push(f); return () => this.off(e, f); }
  off(e, f) { const l = this._l[e]; if (l) { const i = l.indexOf(f); if (i >= 0) l.splice(i, 1); } }
  emit(e, ...a) { const l = this._l[e]; if (l) for (const f of [...l]) f(...a); }
}

// ---- base64 for typed arrays (save files) ----
export function taToB64(ta) {
  const bytes = new Uint8Array(ta.buffer, ta.byteOffset, ta.byteLength);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function b64ToTa(b64, Type) {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return new Type(bytes.buffer);
}

export function weightedPick(rng, items, weightFn) {
  let tot = 0;
  for (const it of items) tot += Math.max(0, weightFn(it));
  if (tot <= 0) return null;
  let r = rng() * tot;
  for (const it of items) { r -= Math.max(0, weightFn(it)); if (r <= 0) return it; }
  return items[items.length - 1];
}
export const sum = (arr, f = x => x) => arr.reduce((t, x) => t + f(x), 0);
export const roman = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][n] || String(n);
export function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
