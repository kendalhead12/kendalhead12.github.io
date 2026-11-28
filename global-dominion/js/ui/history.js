// Global Dominion — Territorial History Gallery (borders through time on the 3D globe, timelapse,
// comparisons, records, exports) and the World History Archive (auto-generated encyclopedia).
import { G, C, owned, provName, tagAt } from '../game/core.js';
import { h, clear, $, fmtNum, fmtMoney, fmtPct, fmtDate, fmtKm2, yearOf, css, clamp, dayIndex, mixRgb } from '../util.js';
import { flagEl, flagURL } from './flags.js';
import { ownersAt, territoryEvents, countryChronicle, summaryText, snapshotCountry } from '../game/history.js';
import { lineChart } from './charts.js';
import { IDEO_INFO } from '../data/countries.js';
import { mainComponent } from '../render/labels.js';

function everTags() {
  const st = G.state;
  return st.tags.filter(t => st.history.snaps[t]?.length || C(t).alive).sort((a, b) => (C(b).alive - C(a).alive) || (C(b).gdp || 0) - (C(a).gdp || 0));
}
function snapAt(tag, day) {
  const s = G.state.history.snaps[tag] || [];
  let best = s[0] || null;
  for (const x of s) if (x.day <= day) best = x; else break;
  return best;
}
function namesAt(day) { const out = {}; for (const t of G.state.tags) { const s = snapAt(t, day); if (s && s.day <= day + 400) out[t] = s.name; } return out; }

// ------------------------------------------------------------------------------------------------ gallery
export function openGallery(app, opts = {}) {
  const st = G.state, mv = app.mapView;
  const fs = $('#fullscreen'); fs.classList.add('gallery'); document.body.classList.add('gallery-open');
  $('#fsTitle').textContent = 'Territorial History Gallery';
  const body = $('#fsBody');
  let tag = opts.tag || st.player || everTags()[0];
  let day = st.day;
  let mode = 'normal'; // normal | diff
  let playing = null;
  const start = st.history.start;
  const side = h('div', { class: 'gal-side' });
  body.append(side);
  const prevMode = mv.mode;
  mv.setMode('political');
  const apply = () => {
    const ow = ownersAt(day);
    ow.names = namesAt(day);
    mv.historyOwners = ow;
    if (mode === 'diff') {
      const idx = C(tag).idx, init = st.history.initialOwners;
      mv.customColor = p => { const was = init[p] === idx, is = ow.owner[p] === idx; if (was && is) return [C(tag).color, 0.95]; if (is) return [[70, 200, 90], 0.95]; if (was) return [[210, 60, 50], 0.95]; return [[90, 90, 88], 0.55]; };
    } else mv.customColor = null;
    mv.allDirty = true; mv.bordersDirty = true;
    for (const t of st.tags) mv.labelDirty.add(t);
    renderSide();
  };
  app.onFullscreenClose = () => { stop(); mv.historyOwners = null; mv.customColor = null; mv.setMode(prevMode); mv.invalidateAll(); $('#fullscreen').classList.remove('gallery'); document.body.classList.remove('gallery-open'); };
  // timeline in the header tools
  const tools = $('#fsTools');
  const slider = h('input', { type: 'range', min: start, max: st.day, step: 1, value: day, style: { width: 'min(40vw, 520px)' } });
  const dateLbl = h('b', { style: { minWidth: '140px', fontFamily: 'var(--title)', color: 'var(--gold2)' } }, fmtDate(day));
  slider.addEventListener('input', () => { day = +slider.value; dateLbl.textContent = fmtDate(day); clearTimeout(slider._t); slider._t = setTimeout(apply, 60); });
  const playBtn = h('button', { class: 'btn small', onclick: () => playing ? stop() : play() }, '▶ Timelapse');
  const speedSel = h('select', null, [['30', '1 month/frame'], ['91', '1 season/frame'], ['365', '1 year/frame']].map(([v, n]) => h('option', { value: v }, n)));
  speedSel.value = '91';
  function play() {
    if (day >= st.day) day = start;
    playBtn.textContent = '⏸ Pause';
    playing = setInterval(() => { day = Math.min(st.day, day + +speedSel.value); slider.value = day; dateLbl.textContent = fmtDate(day); apply(); if (day >= st.day) stop(); }, 450);
  }
  function stop() { if (playing) clearInterval(playing); playing = null; playBtn.textContent = '▶ Timelapse'; }
  tools.append(dateLbl, slider, playBtn, speedSel,
    h('button', { class: 'btn small', onclick: () => { day = start; slider.value = day; dateLbl.textContent = fmtDate(day); apply(); } }, '⏮ Start'),
    h('button', { class: 'btn small', onclick: () => { day = st.day; slider.value = day; dateLbl.textContent = fmtDate(day); apply(); } }, 'Today ⏭'));
  function renderSide() {
    clear(side);
    const sel = h('select', { style: { width: '100%' }, onchange: e => { tag = e.target.value; apply(); } }, everTags().map(t => { const o = h('option', { value: t }, `${C(t).name}${C(t).alive ? '' : ' (defunct)'}`); if (t === tag) o.selected = true; return o; }));
    side.append(sel);
    const c = C(tag);
    const snap = day >= st.day - 1 && c.alive ? snapshotCountry(c) : snapAt(tag, day);
    const idx = c.idx;
    const ow = mv.historyOwners.owner;
    let area = 0, n = 0; for (let p = 0; p < ow.length; p++) if (ow[p] === idx) { area += G.world.provinces[p].area; n++; }
    const rec = st.history.records[tag] || {};
    const startArea = rec.startArea || (st.history.snaps[tag]?.[0]?.area) || area;
    if (snap) {
      const fake = { ...c, name: snap.name, gov: snap.gov, flag: snap.flag || c.flag, color: snap.color || c.color, tag };
      side.append(h('div', { class: 'row', style: { margin: '8px 0' } }, flagEl(fake, 'flag big'), h('div', null, h('div', { style: { fontFamily: 'var(--title)', fontSize: '17px', color: 'var(--gold2)' } }, snap.name), h('div', { class: 'muted' }, `${IDEO_INFO[snap.gov]?.name || ''} · ${snap.leader || ''}`), h('div', { class: 'muted' }, `Snapshot of ${fmtDate(snap.day)}`))));
      side.append(h('div', { class: 'kv' },
        h('span', null, 'Territory at date'), h('span', null, `${fmtKm2(area)} (${n} provinces)`),
        h('span', null, 'Population'), h('span', null, fmtNum(snap.pop)), h('span', null, 'GDP'), h('span', null, fmtMoney(snap.gdp)), h('span', null, 'GDP per capita'), h('span', null, fmtMoney(snap.gdp / Math.max(1, snap.pop))),
        h('span', null, 'Military strength'), h('span', null, fmtNum(snap.mil)), h('span', null, 'Technologies'), h('span', null, snap.techs), h('span', null, 'Stability'), h('span', null, fmtPct(snap.stab, 0)),
        h('span', null, 'Faction'), h('span', null, snap.faction || '—'), h('span', null, 'Overlord'), h('span', null, snap.overlord ? C(snap.overlord)?.name : '—')));
    } else side.append(h('div', { class: 'muted', style: { margin: '8px 0' } }, `${c.name} did not exist at this date.`));
    const growth = startArea ? (area / startArea - 1) : 0;
    side.append(h('h3', null, 'Records'));
    side.append(h('div', { class: 'kv' },
      h('span', null, 'Growth since start'), h('span', { class: growth >= 0 ? 'good' : 'bad' }, `${growth >= 0 ? '+' : ''}${(growth * 100).toFixed(1)}%`),
      h('span', null, 'Largest extent'), h('span', { class: 'click', style: { cursor: 'pointer' }, onclick: () => jump(rec.maxAreaDay) }, rec.maxArea ? `${fmtKm2(rec.maxArea)} · ${fmtDate(rec.maxAreaDay, true)}` : '—'),
      h('span', null, 'Smallest extent'), h('span', { style: { cursor: 'pointer' }, onclick: () => jump(rec.minAreaDay) }, rec.minArea && isFinite(rec.minArea) ? `${fmtKm2(rec.minArea)} · ${fmtDate(rec.minAreaDay, true)}` : '—'),
      h('span', null, 'Original territory'), h('span', null, fmtKm2(startArea))));
    side.append(h('div', { class: 'row wrap', style: { margin: '8px 0' } },
      h('button', { class: 'btn small' + (mode === 'diff' ? ' on' : ''), tip: 'Colour provinces kept (national colour), gained (green) and lost (red) compared with the start of the game.', onclick: () => { mode = mode === 'diff' ? 'normal' : 'diff'; apply(); } }, 'Original vs. selected date'),
      h('button', { class: 'btn small', onclick: () => compareDialog(app, tag, start, day) }, '⇄ Compare two dates'),
      h('button', { class: 'btn small', onclick: () => exportMap(app, day, tag) }, '🖼 Export flat map'),
      h('button', { class: 'btn small', onclick: () => exportGlobe(app, day) }, '📷 Export globe view'),
      h('button', { class: 'btn small', onclick: () => { const ids = []; for (let p = 0; p < ow.length; p++) if (ow[p] === idx) ids.push(p); if (ids.length) { const m = mainComponent(G.world, ids).main; const P = G.world.provinces; let lo = 0, la = 0; for (const p of m) { lo += P[p].lon; la += P[p].lat; } app.globe.flyTo(lo / m.length, la / m.length, 1.2); } } }, '◎ Centre')));
    // area history chart
    const s = st.history.series[tag];
    if (s?.day.length > 1) { const cv = h('canvas', { class: 'chart', style: { height: '150px' } }); side.append(h('h3', null, 'Territory over time'), cv); requestAnimationFrame(() => lineChart(cv, [{ name: 'Area km²', color: css(c.color), xs: s.day, ys: s.area }])); }
    side.append(h('h3', null, 'Territorial changes'));
    const ev = territoryEvents(tag).filter(e => e.day <= day).slice(-200).reverse();
    if (!ev.length) side.append(h('div', { class: 'muted' }, 'No changes recorded yet.'));
    const causeTxt = { war: 'conquered', peace: 'by peace treaty', treaty: 'by treaty', purchase: 'peacefully (exchange/purchase)', independence: 'independence', civilwar: 'civil war', annex: 'annexation', editor: 'editor', released: 'released' };
    for (const e of ev) side.append(h('div', { class: 'listrow click', onclick: () => { jump(e.day); app.flyToProv(e.pid, 0.9); } },
      h('span', { class: e.type === 'gain' ? 'good' : 'bad', style: { width: '16px' } }, e.type === 'gain' ? '+' : '−'), h('span', { class: 'grow' }, provName(e.pid)),
      h('span', { class: 'muted', style: { fontSize: '11px' } }, `${fmtDate(e.day, true)} · ${causeTxt[e.cause] || e.cause}${e.type === 'gain' && e.from ? ' from ' + (C(e.from)?.name || '') : e.type === 'loss' && e.to ? ' to ' + (C(e.to)?.name || '') : ''}`)));
  }
  function jump(d) { if (!d) return; day = d; slider.value = d; dateLbl.textContent = fmtDate(d); apply(); }
  apply();
}

// 2D equirectangular map at a date (for exports & comparisons)
function drawFlatMap(canvas, day, opts = {}) {
  const st = G.state, ctx = canvas.getContext('2d'), w = canvas.width, hh = canvas.height;
  const ow = ownersAt(day), names = namesAt(day);
  const z = opts.zoom || 1, cx = opts.cx ?? 0, cy = opts.cy ?? 0;
  const X = lon => ((lon + 180) / 360 * w - w / 2 - cx) * z + w / 2, Y = lat => ((90 - lat) / 180 * hh - hh / 2 - cy) * z + hh / 2;
  ctx.fillStyle = '#102236'; ctx.fillRect(0, 0, w, hh);
  const P = G.world.provinces;
  for (const p of P) {
    const o = ow.owner[p.id], c = o >= 0 ? C(st.tags[o]) : null;
    let col = c ? css(c.color) : '#555';
    if (opts.tag && opts.diff) { const idx = C(opts.tag).idx, was = st.history.initialOwners[p.id] === idx, is = o === idx; col = was && is ? css(C(opts.tag).color) : is ? '#46c85a' : was ? '#d23c32' : '#505050'; }
    ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.5;
    ctx.beginPath();
    for (const poly of p.rings) for (const r of poly) { for (let i = 0; i < r.length; i += 2) { const x = X(r[i]), y = Y(r[i + 1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); }
    ctx.fill('evenodd'); ctx.stroke();
  }
  // country borders
  ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = Math.max(1, w / 1600);
  ctx.beginPath();
  for (const a of G.world.arcs) {
    if (a.left < 0 || a.right < 0 || ow.owner[a.left] === ow.owner[a.right]) continue;
    const pts = a.pts;
    for (let i = 0; i < pts.length; i += 2) { const x = X(pts[i]), y = Y(pts[i + 1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  }
  ctx.stroke();
  // labels
  if (opts.labels !== false) {
    const by = {};
    for (let p = 0; p < ow.owner.length; p++) { const o = ow.owner[p]; if (o >= 0) (by[o] = by[o] || []).push(p); }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const o in by) {
      const t = st.tags[o]; const main = mainComponent(G.world, by[o]).main;
      let area = 0, lo = 0, la = 0; for (const p of main) { area += P[p].area; lo += P[p].lon * P[p].area; la += P[p].lat * P[p].area; }
      const fsz = clamp(Math.sqrt(area) / 120 * (w / 2048) * z, 0, 60);
      if (fsz < 7) continue;
      ctx.font = `600 ${fsz}px Cinzel, Georgia, serif`;
      const x = X(lo / area), y = Y(la / area), txt = (names[t] || C(t).name).toUpperCase();
      ctx.lineWidth = fsz / 5; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(txt, x, y); ctx.fillStyle = '#f6f0dc'; ctx.fillText(txt, x, y);
    }
  }
}
function download(canvas, name) { const a = document.createElement('a'); a.href = canvas.toDataURL('image/png'); a.download = name; a.click(); }
function exportMap(app, day, tag) {
  const cv = document.createElement('canvas'); cv.width = 3200; cv.height = 1700;
  const map = document.createElement('canvas'); map.width = 3200; map.height = 1600;
  drawFlatMap(map, day, {});
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#0b0d12'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(map, 0, 100);
  ctx.fillStyle = '#f1d58a'; ctx.font = '600 54px Cinzel, Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(`The World — ${fmtDate(day)}`, 40, 70);
  ctx.font = '28px "Roboto Condensed", Arial'; ctx.fillStyle = '#cfc6b0'; ctx.textAlign = 'right';
  ctx.fillText(`Global Dominion · ${G.state.scenarioName}`, cv.width - 40, 66);
  download(cv, `world-map-${yearOf(day)}.png`);
}
function exportGlobe(app, day) {
  const cv = app.globe.snapshot(2400, 1600);
  const ctx = cv.getContext('2d');
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, cv.width, 90);
  ctx.fillStyle = '#f1d58a'; ctx.font = '600 46px Cinzel, Georgia, serif'; ctx.fillText(fmtDate(day), 30, 60);
  download(cv, `globe-${yearOf(day)}.png`);
}
function compareDialog(app, tag, dA, dB) {
  const st = G.state;
  app.dialogs.modal((b, close) => {
    b.style.maxWidth = '96vw';
    b.append(h('h2', null, 'Compare Two Dates'));
    const mk = d => { const inp = h('input', { type: 'range', min: st.history.start, max: st.day, value: d, style: { width: '100%' } }); return inp; };
    const sA = mk(dA), sB = mk(dB);
    const lA = h('b'), lB = h('b');
    const diff = h('input', { type: 'checkbox' });
    const W = Math.min(720, (window.innerWidth - 120) / 2), H = W / 2;
    const cA = h('canvas', { width: W * 1.5, height: H * 1.5, style: { width: W + 'px', height: H + 'px', border: '1px solid var(--line2)', cursor: 'grab' } });
    const cB = h('canvas', { width: W * 1.5, height: H * 1.5, style: { width: W + 'px', height: H + 'px', border: '1px solid var(--line2)', cursor: 'grab' } });
    const view = { zoom: 1, cx: 0, cy: 0 };
    const redraw = () => { lA.textContent = fmtDate(+sA.value); lB.textContent = fmtDate(+sB.value); drawFlatMap(cA, +sA.value, { ...view, tag, diff: diff.checked }); drawFlatMap(cB, +sB.value, { ...view, tag, diff: diff.checked }); };
    for (const s of [sA, sB]) s.addEventListener('change', redraw);
    for (const cv of [cA, cB]) {
      cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); const mx = (e.clientX - r.left) / r.width * cv.width - cv.width / 2, my = (e.clientY - r.top) / r.height * cv.height - cv.height / 2; const f = e.deltaY < 0 ? 1.25 : 0.8; const nz = clamp(view.zoom * f, 1, 14); view.cx += mx / view.zoom - mx / nz; view.cy += my / view.zoom - my / nz; view.zoom = nz; redraw(); }, { passive: false });
      let drag = null;
      cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
      cv.addEventListener('pointermove', e => { if (!drag) return; const r = cv.getBoundingClientRect(); view.cx -= (e.clientX - drag.x) / r.width * cv.width / view.zoom; view.cy -= (e.clientY - drag.y) / r.height * cv.height / view.zoom; drag = { x: e.clientX, y: e.clientY }; redraw(); });
      cv.addEventListener('pointerup', () => drag = null);
    }
    diff.onchange = redraw;
    b.append(h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' } }, h('div', null, lA, sA, cA), h('div', null, lB, sB, cB)));
    b.append(h('div', { class: 'row' }, h('label', { class: 'row' }, diff, `Highlight ${C(tag).name}: kept / gained (green) / lost (red) since the start`), h('span', { class: 'spacer' }), h('span', { class: 'muted' }, 'Wheel to zoom, drag to pan (both maps move together)'),
      h('button', { class: 'btn small', onclick: () => { const cv = document.createElement('canvas'); cv.width = cA.width * 2 + 20; cv.height = cA.height + 60; const ctx = cv.getContext('2d'); ctx.fillStyle = '#0b0d12'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(cA, 0, 60); ctx.drawImage(cB, cA.width + 20, 60); ctx.fillStyle = '#f1d58a'; ctx.font = '600 30px Cinzel, Georgia'; ctx.fillText(lA.textContent, 10, 40); ctx.fillText(lB.textContent, cA.width + 30, 40); download(cv, 'comparison.png'); } }, '🖼 Export'),
      h('button', { class: 'btn', onclick: close }, 'Close')));
    redraw();
  });
}

// ------------------------------------------------------------------------------------------------ archive
const TYPES = { war: 'Wars', peace: 'Peace treaties', battle: 'Battles', government: 'Governments', election: 'Elections', civilwar: 'Civil wars', independence: 'Independence', formation: 'New nations', dissolution: 'Dissolutions', border: 'Border changes', alliance: 'Alliances', crisis: 'Crises', tech: 'Breakthroughs', focus: 'National focuses', event: 'Events' };
export function openArchive(app, opts = {}) {
  const st = G.state;
  $('#fsTitle').textContent = 'World History Archive';
  const body = $('#fsBody');
  let tag = opts.tag || null;
  const types = new Set(Object.keys(TYPES).filter(t => t !== 'focus' && t !== 'tech' || tag));
  let search = '';
  const split = h('div', { class: 'split' });
  const side = h('div', { class: 'side' }), main = h('div', { class: 'scroll', style: { overflowY: 'auto' } });
  split.append(side, main); body.append(split);
  const tools = $('#fsTools');
  tools.append(h('input', { type: 'text', placeholder: 'Search the archive…', oninput: e => { search = e.target.value.toLowerCase(); renderMain(); } }));
  for (const t in TYPES) {
    const b = h('button', { class: 'btn small' + (types.has(t) ? ' on' : ''), onclick: () => { types.has(t) ? types.delete(t) : types.add(t); b.classList.toggle('on', types.has(t)); renderMain(); } }, TYPES[t]);
    tools.append(b);
  }
  function renderSide() {
    clear(side);
    side.append(h('div', { class: 'listrow click' + (!tag ? ' sel' : ''), onclick: () => { tag = null; renderSide(); renderMain(); } }, '🌍', h('b', null, 'The World')));
    const tags = everTags();
    side.append(h('h4', null, `Nations (${tags.length})`));
    for (const t of tags) side.append(h('div', { class: 'listrow click' + (t === tag ? ' sel' : ''), onclick: () => { tag = t; renderSide(); renderMain(); } }, flagEl(C(t), 'flag small'), h('span', { class: 'grow' }, C(t).name), C(t).alive ? null : h('span', { class: 'muted' }, '†')));
  }
  function renderMain() {
    clear(main);
    if (tag) {
      const c = C(tag);
      const snaps = st.history.snaps[tag] || [];
      main.append(h('div', { class: 'row' }, flagEl(c, 'flag huge'), h('div', null, h('h2', null, `History of ${c.name}`), h('div', { class: 'muted' }, [...new Set(snaps.map(s => s.name))].join(' → ') || c.name))));
      main.append(h('p', { style: { fontSize: '14px', maxWidth: '900px' } }, summaryText(tag)));
      const s = st.history.series[tag];
      if (s?.day.length > 1) {
        const row = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '10px' } });
        for (const [k, name, fmt, col] of [['pop', 'Population', 'num', '#6aaef0'], ['gdp', 'GDP', 'money', '#d9b45a'], ['area', 'Territory (km²)', 'num', css(c.color)], ['mil', 'Military strength', 'num', '#e86a5a']]) {
          const cv = h('canvas', { class: 'chart', style: { height: '180px' } });
          row.append(h('div', null, h('h4', null, name), cv));
          requestAnimationFrame(() => lineChart(cv, [{ name, color: col, xs: s.day, ys: s[k] }], { fmt }));
        }
        main.append(row);
      }
      if (snaps.length) {
        main.append(h('h3', null, 'Yearly snapshots'));
        main.append(h('div', { class: 'scroll', style: { maxHeight: '260px' } }, h('table', { class: 't' }, h('thead', null, h('tr', null, ['Year', 'Name', 'Government', 'Leader', 'Population', 'GDP', 'Territory', 'Provinces'].map(x => h('th', null, x)))),
          h('tbody', null, snaps.slice().reverse().map(sn => h('tr', null, h('td', null, yearOf(sn.day)), h('td', null, sn.name), h('td', null, IDEO_INFO[sn.gov]?.name), h('td', null, sn.leader || ''), h('td', { class: 'num' }, fmtNum(sn.pop)), h('td', { class: 'num' }, fmtMoney(sn.gdp)), h('td', { class: 'num' }, fmtNum(sn.area)), h('td', { class: 'num' }, sn.provs)))))));
      }
      main.append(h('h3', null, 'Chronicle'));
    } else {
      const alive = st.tags.filter(t => C(t).alive).length;
      main.append(h('h2', null, 'Chronicle of the World'), h('p', { class: 'muted' }, `${fmtDate(st.history.start)} – ${fmtDate(st.day)} · ${alive} nations today · ${st.history.archive.length} recorded events · ${st.history.changes.filter(c => c[4] !== 'control').length} border changes · ${(st.pastWars || []).length} wars concluded`));
    }
    const entries = (tag ? countryChronicle(tag) : st.history.archive).filter(e => types.has(e.type) && (!search || e.text.toLowerCase().includes(search)));
    let shown = 0; const PAGE = 300;
    const list = h('div'); main.append(list);
    const more = () => {
      const chunk = entries.slice().reverse().slice(shown, shown + PAGE);
      let lastYear = null;
      for (const e of chunk) {
        const y = yearOf(e.day);
        if (y !== lastYear) { list.append(h('h3', { style: { marginTop: '14px' } }, y)); lastYear = y; }
        list.append(h('div', { class: 'archive-entry ' + e.type, onclick: () => { if (e.prov >= 0) { app.closeFullscreen(); app.flyToProv(e.prov, 0.8); } } }, h('div', { class: 'd' }, `${fmtDate(e.day)} · ${TYPES[e.type] || e.type}`), e.text));
      }
      shown += chunk.length;
      moreBtn.classList.toggle('hidden', shown >= entries.length);
    };
    const moreBtn = h('button', { class: 'btn', onclick: more }, 'Older entries…');
    main.append(moreBtn);
    if (!entries.length) list.append(h('div', { class: 'muted' }, 'Nothing recorded yet. History is being written as time passes.'));
    more();
  }
  renderSide(); renderMain();
}
