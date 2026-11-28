// Global Dominion — small canvas charts (line charts with hover readout, bars).
import { fmtNum, fmtMoney, fmtPct, yearOf, dateOf, MONTHS } from '../util.js';

export function lineChart(canvas, series, opts = {}) {
  // series: [{ name, color, xs:[day], ys:[value] }]
  const dpr = window.devicePixelRatio || 1;
  const W = canvas.clientWidth || 600, H = canvas.clientHeight || 260;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pad = { l: 62, r: 12, t: 14, b: 26 };
  const fmt = opts.fmt === 'money' ? fmtMoney : opts.fmt === 'pct' ? (v => fmtPct(v, 0)) : (v => fmtNum(v));
  let x0 = Infinity, x1 = -Infinity, y0 = opts.zero === false ? Infinity : 0, y1 = -Infinity;
  for (const s of series) for (let i = 0; i < s.xs.length; i++) { const x = s.xs[i], y = s.ys[i]; if (!isFinite(y)) continue; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const draw = (hover) => {
    ctx.clearRect(0, 0, W, H);
    if (!isFinite(x0) || x1 === x0) { ctx.fillStyle = '#9a958a'; ctx.font = '13px sans-serif'; ctx.fillText('Not enough history yet — let time pass.', pad.l, H / 2); return; }
    const yr = y1 - y0 || 1;
    const X = x => pad.l + (x - x0) / (x1 - x0) * (W - pad.l - pad.r);
    const Y = y => H - pad.b - (y - y0) / yr * (H - pad.t - pad.b);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.fillStyle = '#9a958a'; ctx.font = '11px "Roboto Condensed", sans-serif'; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { const v = y0 + yr * i / 4, y = Y(v); ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(W - pad.r, y); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(fmt(v), pad.l - 6, y + 4); }
    const yA = yearOf(x0), yB = yearOf(x1); const step = Math.max(1, Math.ceil((yB - yA) / 8));
    ctx.textAlign = 'center';
    for (let yy = yA; yy <= yB; yy += step) { const d = Math.round((Date.UTC(yy, 0, 1) - Date.UTC(1800, 0, 1)) / 864e5); if (d < x0) continue; ctx.fillText(yy, X(d), H - 8); }
    for (const s of series) {
      ctx.strokeStyle = s.color; ctx.lineWidth = s.width || 2; ctx.beginPath();
      let first = true;
      for (let i = 0; i < s.xs.length; i++) { const y = s.ys[i]; if (!isFinite(y)) continue; const px = X(s.xs[i]), py = Y(y); if (first) { ctx.moveTo(px, py); first = false; } else ctx.lineTo(px, py); }
      ctx.stroke();
    }
    if (hover != null) {
      const d = x0 + (hover - pad.l) / (W - pad.l - pad.r) * (x1 - x0);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.moveTo(hover, pad.t); ctx.lineTo(hover, H - pad.b); ctx.stroke();
      const { y, m } = dateOf(Math.round(d));
      const lines = [`${MONTHS[m - 1].slice(0, 3)} ${y}`];
      for (const s of series) { let bi = 0, bd = Infinity; for (let i = 0; i < s.xs.length; i++) { const dd = Math.abs(s.xs[i] - d); if (dd < bd) { bd = dd; bi = i; } } if (s.xs.length) lines.push([s.color, `${s.name}: ${fmt(s.ys[bi])}`]); }
      const bw = 170, bh = lines.length * 15 + 8, bx = Math.min(W - bw - 4, hover + 10), by = pad.t;
      ctx.fillStyle = 'rgba(10,12,16,0.92)'; ctx.fillRect(bx, by, bw, bh); ctx.strokeStyle = 'rgba(217,180,90,0.4)'; ctx.strokeRect(bx, by, bw, bh);
      ctx.textAlign = 'left';
      lines.forEach((l, i) => { if (typeof l === 'string') { ctx.fillStyle = '#f1d58a'; ctx.fillText(l, bx + 6, by + 14); } else { ctx.fillStyle = l[0]; ctx.fillRect(bx + 6, by + 6 + i * 15, 8, 8); ctx.fillStyle = '#e9e4d6'; ctx.fillText(l[1], bx + 18, by + 14 + i * 15); } });
    }
  };
  draw();
  canvas.onmousemove = e => { const r = canvas.getBoundingClientRect(); draw(e.clientX - r.left); };
  canvas.onmouseleave = () => draw();
}
export function barList(container, rows, opts = {}) {
  // rows: [{label, value, color, text}]
  const max = Math.max(1e-9, ...rows.map(r => r.value));
  container.innerHTML = '';
  for (const r of rows) {
    const d = document.createElement('div');
    d.style.cssText = 'display:grid;grid-template-columns:120px 1fr 70px;gap:6px;align-items:center;margin:2px 0;font-size:12px';
    d.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${r.label}</span><div class="bar"><i style="width:${Math.max(0, r.value / max * 100)}%;background:${r.color || 'var(--gold)'}"></i></div><span style="text-align:right">${r.text ?? fmtNum(r.value)}</span>`;
    container.appendChild(d);
  }
}
export function pie(canvas, parts) {
  const dpr = window.devicePixelRatio || 1, S = canvas.clientWidth || 140;
  canvas.width = S * dpr; canvas.height = S * dpr;
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const tot = parts.reduce((t, p) => t + p.v, 0) || 1;
  let a = -Math.PI / 2;
  for (const p of parts) { const da = p.v / tot * Math.PI * 2; ctx.fillStyle = p.c; ctx.beginPath(); ctx.moveTo(S / 2, S / 2); ctx.arc(S / 2, S / 2, S / 2 - 2, a, a + da); ctx.fill(); a += da; }
  ctx.fillStyle = 'rgba(14,17,22,1)'; ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.27, 0, 7); ctx.fill();
}
