// Global Dominion — flags. Modern countries use the vendored flag-icons SVGs; historical states,
// revolutionary governments, rebels and custom countries get canvas-drawn flags.
import { css, hashStr, hsl, mixRgb } from '../util.js';

const cache = new Map();
const W = 120, H = 80;
function cv() { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; }
const hz = (ctx, cols) => cols.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, i * H / cols.length, W, H / cols.length + 1); });
const vt = (ctx, cols) => cols.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(i * W / cols.length, 0, W / cols.length + 1, H); });
function star(ctx, x, y, r, col, n = 5) {
  ctx.fillStyle = col; ctx.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * 0.42 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}
function crescent(ctx, x, y, r, col, bg) {
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(x + r * 0.32, y, r * 0.8, 0, Math.PI * 2); ctx.fill();
}
function disc(ctx, x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
function hammer(ctx, x, y, s, col) { // simple hammer & sickle
  ctx.strokeStyle = col; ctx.lineWidth = s * 0.16; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, s * 0.55, Math.PI * 0.15, Math.PI * 1.25); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - s * 0.45, y + s * 0.5); ctx.lineTo(x + s * 0.35, y - s * 0.3); ctx.stroke();
  ctx.lineWidth = s * 0.22; ctx.beginPath(); ctx.moveTo(x + s * 0.15, y - s * 0.5); ctx.lineTo(x + s * 0.55, y - s * 0.1); ctx.stroke();
}
function unionCanton(ctx, w = W / 2, h = H / 2) {
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  ctx.fillStyle = '#012169'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = h * 0.2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, h); ctx.moveTo(w, 0); ctx.lineTo(0, h); ctx.stroke();
  ctx.strokeStyle = '#C8102E'; ctx.lineWidth = h * 0.07; ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = h * 0.32; ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
  ctx.strokeStyle = '#C8102E'; ctx.lineWidth = h * 0.18; ctx.stroke();
  ctx.restore();
}
const DRAW = {
  'DEU@monarchy': ctx => hz(ctx, ['#000', '#fff', '#dd0000']),
  'DEU@fascist': ctx => { hz(ctx, ['#000', '#fff', '#dd0000']); },
  'DEU@authoritarian': ctx => hz(ctx, ['#000', '#fff', '#dd0000']),
  'DEU@communist': ctx => { hz(ctx, ['#000', '#dd0000', '#ffce00']); disc(ctx, W / 2, H / 2, 13, '#c8a400'); },
  'SOV@communist': ctx => { ctx.fillStyle = '#cc0000'; ctx.fillRect(0, 0, W, H); hammer(ctx, 26, 30, 30, '#ffd700'); star(ctx, 26, 8, 6, '#ffd700'); },
  'SOV@*': ctx => hz(ctx, ['#fff', '#0039a6', '#d52b1e']),
  'RUS@monarchy': ctx => hz(ctx, ['#fff', '#0039a6', '#d52b1e']),
  'RUS@communist': ctx => { ctx.fillStyle = '#cc0000'; ctx.fillRect(0, 0, W, H); hammer(ctx, 22, 26, 20, '#ffd700'); },
  AUH: ctx => { hz(ctx, ['#000', '#ffcc00']); ctx.globalAlpha = 0.9; vt(ctx, ['rgba(0,0,0,0)', 'rgba(0,0,0,0)']); ctx.fillStyle = '#c8102e'; ctx.fillRect(0, H * 0.5, W / 2, H * 0.5); ctx.fillStyle = '#fff'; ctx.fillRect(0, H * 0.66, W / 2, H * 0.17); ctx.fillStyle = '#477050'; ctx.fillRect(W / 2, H * 0.5, W / 2, H * 0.5); ctx.fillStyle = '#fff'; ctx.fillRect(W / 2, H * 0.5, W / 2, H * 0.17); ctx.globalAlpha = 1; },
  OTT: ctx => { ctx.fillStyle = '#e30a17'; ctx.fillRect(0, 0, W, H); crescent(ctx, 48, 40, 20, '#fff', '#e30a17'); star(ctx, 72, 40, 10, '#fff'); },
  RAJ: ctx => { ctx.fillStyle = '#c8102e'; ctx.fillRect(0, 0, W, H); unionCanton(ctx); star(ctx, 90, 56, 13, '#f5f0c8'); },
  NFL: ctx => { ctx.fillStyle = '#c8102e'; ctx.fillRect(0, 0, W, H); unionCanton(ctx); },
  'CAN@*': ctx => { ctx.fillStyle = '#c8102e'; ctx.fillRect(0, 0, W, H); unionCanton(ctx); disc(ctx, 88, 46, 10, '#f0e0a0'); },
  CHI: ctx => { ctx.fillStyle = '#fe0000'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#000095'; ctx.fillRect(0, 0, W / 2, H / 2); star(ctx, W / 4, H / 4, 13, '#fff', 12); disc(ctx, W / 4, H / 4, 6, '#000095'); disc(ctx, W / 4, H / 4, 5, '#fff'); },
  PRC: ctx => { ctx.fillStyle = '#de2910'; ctx.fillRect(0, 0, W, H); star(ctx, 20, 20, 12, '#ffde00'); hammer(ctx, 22, 50, 14, '#ffde00'); },
  MAN: ctx => { ctx.fillStyle = '#f4d136'; ctx.fillRect(0, 0, W, H); const c = ['#ce1126', '#002868', '#fff', '#000']; c.forEach((x, i) => { ctx.fillStyle = x; ctx.fillRect(0, i * 10, 40, 10); }); },
  MEN: ctx => hz(ctx, ['#ffd200', '#0047ab', '#fff', '#c8102e', '#fff', '#0047ab', '#ffd200']),
  GXC: ctx => { ctx.fillStyle = '#fe0000'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#000095'; ctx.fillRect(0, 0, W / 2, H / 2); star(ctx, W / 4, H / 4, 12, '#fff', 12); },
  YUN: 'GXC', SHX: 'GXC', XSM: 'GXC', SIK: 'GXC',
  TIB: ctx => { ctx.fillStyle = '#c8102e'; ctx.fillRect(0, 0, W, H); for (let i = 0; i < 12; i++) { ctx.fillStyle = i % 2 ? '#c8102e' : '#1f3b8a'; ctx.beginPath(); ctx.moveTo(W / 2, H * 0.62); const a = Math.PI + i * Math.PI / 11; ctx.lineTo(W / 2 + Math.cos(a) * 140, H * 0.62 + Math.sin(a) * 140); ctx.lineTo(W / 2 + Math.cos(a + Math.PI / 11) * 140, H * 0.62 + Math.sin(a + Math.PI / 11) * 140); ctx.fill(); } disc(ctx, W / 2, H * 0.4, 12, '#ffd200'); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(10, H); ctx.lineTo(W / 2, H * 0.62); ctx.lineTo(W - 10, H); ctx.fill(); },
  TAN: ctx => { hz(ctx, ['#2a6fdb', '#fff', '#ffd200']); },
  YUG: ctx => hz(ctx, ['#0c4076', '#fff', '#c6363c']),
  NEJ: ctx => { ctx.fillStyle = '#006c35'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.fillRect(18, 52, 84, 6); },
  'ITA@fascist': ctx => { vt(ctx, ['#009246', '#fff', '#ce2b37']); ctx.fillStyle = '#ce2b37'; ctx.fillRect(52, 28, 16, 24); ctx.fillStyle = '#fff'; ctx.fillRect(58, 30, 4, 20); ctx.fillRect(54, 38, 12, 4); },
  'ITA@monarchy': 'ITA@fascist',
  'ESP@democratic': ctx => hz(ctx, ['#c60b1e', '#ffc400', '#6c2c7d']),
  'ESP@fascist': ctx => hz(ctx, ['#c60b1e', '#ffc400', '#ffc400', '#c60b1e']),
  'ZAF@democratic': ctx => { hz(ctx, ['#ff7f00', '#fff', '#002395']); },
  'EGY@monarchy': ctx => { ctx.fillStyle = '#007a3d'; ctx.fillRect(0, 0, W, H); crescent(ctx, 50, 40, 22, '#fff', '#007a3d'); [[66, 30], [72, 40], [66, 50]].forEach(([x, y]) => star(ctx, x, y, 5, '#fff')); },
  'IRQ@monarchy': ctx => { hz(ctx, ['#000', '#fff', '#007a3d']); ctx.fillStyle = '#ce1126'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(34, 18); ctx.lineTo(34, 62); ctx.lineTo(0, H); ctx.fill(); },
  'IRN@monarchy': ctx => { hz(ctx, ['#239f40', '#fff', '#da0000']); disc(ctx, 60, 40, 9, '#e8b400'); },
  'MNG@communist': ctx => { vt(ctx, ['#c4272f', '#015197', '#c4272f']); star(ctx, 20, 18, 7, '#f9cf02'); },
  'PHL@democratic': null,
};

function generated(c) {
  // procedural flag from colour + ideology emblem (rebels, custom nations without an image)
  const [can, ctx] = cv();
  const h = hashStr(c.tag + (c.name || ''));
  const base = css(c.color);
  const alt = css(mixRgb(c.color, [255, 255, 255], 0.75));
  const dark = css(mixRgb(c.color, [0, 0, 0], 0.5));
  const pat = h % 5;
  if (pat === 0) hz(ctx, [base, alt, base]);
  else if (pat === 1) vt(ctx, [dark, alt, base]);
  else if (pat === 2) { ctx.fillStyle = base; ctx.fillRect(0, 0, W, H); ctx.fillStyle = alt; ctx.fillRect(34, 0, 14, H); ctx.fillRect(0, 33, W, 14); }
  else if (pat === 3) { hz(ctx, [base, dark]); ctx.fillStyle = alt; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(48, 40); ctx.lineTo(0, H); ctx.fill(); }
  else { ctx.fillStyle = base; ctx.fillRect(0, 0, W, H); ctx.fillStyle = alt; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W, 0); ctx.lineTo(W, 22); ctx.lineTo(22, H); ctx.fill(); }
  const ideo = c.flag?.ideo || c.gov;
  if (ideo === 'communist') { star(ctx, 22, 20, 11, '#ffd700'); }
  else if (ideo === 'fascist') { disc(ctx, W / 2, H / 2, 15, '#fff'); disc(ctx, W / 2, H / 2, 11, dark); }
  else if (ideo === 'monarchy') { ctx.fillStyle = '#e8c040'; ctx.fillRect(48, 32, 24, 12); ctx.fillRect(48, 24, 5, 10); ctx.fillRect(58, 22, 5, 12); ctx.fillRect(67, 24, 5, 10); }
  else if (ideo === 'democratic' && pat !== 2) star(ctx, W / 2, H / 2, 9, '#fff');
  return can.toDataURL();
}

// Returns an image URL for a country's current flag.
export function flagURL(c, era) {
  if (!c) return '';
  if (c.flag?.custom) return c.flag.custom;
  const key = c.tag + '@' + c.gov;
  const k2 = c.tag + '@*';
  let d = DRAW[key] !== undefined ? DRAW[key] : DRAW[k2] !== undefined ? DRAW[k2] : DRAW[c.tag];
  if (typeof d === 'string') d = DRAW[d];
  // historical era tweaks: modern flags when the government matches the modern one
  if (c.tag === 'DEU' && c.gov === 'democratic' && era >= 1940) d = undefined;
  const ck = c.tag + '|' + c.gov + '|' + (c.flag?.gen || '') + (d ? 'd' : '');
  if (cache.has(ck)) return cache.get(ck);
  let url;
  if (d) { const [can, ctx] = cv(); d(ctx); url = can.toDataURL(); }
  else if (c.flag?.iso2 && !c.flag?.gen) url = new URL(`../../img/flags/${c.flag.iso2}.svg`, import.meta.url).href;
  else url = generated(c);
  cache.set(ck, url);
  return url;
}
export function flagEl(c, cls = 'flag') {
  const img = document.createElement('img');
  img.className = cls; img.src = flagURL(c); img.alt = c?.name || ''; img.draggable = false;
  return img;
}
export function clearFlagCache() { cache.clear(); }
