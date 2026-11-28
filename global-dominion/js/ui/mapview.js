// Global Dominion — map view: connects the game state to the globe (map modes, borders, labels,
// unit counters, battles, fleets, selection and the minimap).
import { G, C, owned, tagAt, atWar, allied, factionOf, enemiesOf, provName } from '../game/core.js';
import { buildLabel, mainComponent } from '../render/labels.js';
import { divStats, tplOf, fleetPower } from '../game/military.js';
import { cityPop } from '../game/population.js';
import { opinion } from '../game/diplomacy.js';
import { ideologyShares } from '../game/politics.js';
import { ownersAt } from '../game/history.js';
import { LANG_FAMILY, FAMILY_COLORS, SPHERE_COLORS, IDEO_INFO } from '../data/countries.js';
import { RESOURCES, RES_INFO, TERRAIN } from '../data/rules.js';
import { clamp, ramp, hexToRgb, css, mixRgb, lonLatToVec3, hashStr, hsl, yearOf, gcDist, fmtNum } from '../util.js';

export const MAP_MODES = [
  { id: 'political', name: 'Political', icon: '🗺', key: '1', desc: 'Countries and their borders. Striped provinces are occupied.' },
  { id: 'terrain', name: 'Terrain', icon: '⛰', key: '2', desc: 'Satellite terrain: mountains, deserts, forests, rivers.' },
  { id: 'population', name: 'Population Density', icon: '👥', key: '3', desc: 'People per km².' },
  { id: 'economy', name: 'Economic Development', icon: '💰', key: '4', desc: 'Income per person.' },
  { id: 'diplomacy', name: 'Diplomatic Relations', icon: '🤝', key: '5', desc: 'Relations with the selected country.' },
  { id: 'alliances', name: 'Alliances', icon: '🛡', key: '6', desc: 'Military factions and alliances.' },
  { id: 'infrastructure', name: 'Infrastructure', icon: '🛣', key: '7', desc: 'Roads, railways and utilities.' },
  { id: 'resources', name: 'Resources', icon: '⛏', key: '8', desc: 'Most important natural resource of each province.' },
  { id: 'languages', name: 'Languages', icon: '🗣', key: '9', desc: 'Language families.' },
  { id: 'culture', name: 'Culture', icon: '🎭', key: '0', desc: 'Cultural spheres.' },
  { id: 'history', name: 'Historical Borders', icon: '📜', desc: 'Borders at the start of the game; current borders drawn on top.' },
  { id: 'ideology', name: 'Government Type', icon: '⚖', desc: 'Ruling ideology of each country.' },
  { id: 'industry', name: 'Industry', icon: '🏭', desc: 'Factories per province.' },
  { id: 'unrest', name: 'Unrest', icon: '🔥', desc: 'Separatism and civil discontent.' },
];
const GRAY = [120, 120, 118];
const POP_RAMP = [[40, 50, 70], [60, 110, 160], [120, 190, 120], [240, 220, 90], [240, 120, 50], [200, 30, 40]].map(x => x);
const ECO_RAMP = [[120, 40, 40], [200, 110, 50], [230, 210, 90], [120, 190, 100], [40, 140, 180], [80, 70, 200]];
const INF_RAMP = [[90, 40, 40], [200, 120, 50], [220, 210, 100], [100, 180, 110], [40, 120, 200]];
const UNREST_RAMP = [[70, 140, 80], [220, 210, 90], [230, 120, 50], [190, 30, 30]];

export class MapView {
  constructor(globe, ui) {
    this.globe = globe; this.ui = ui;
    this.mode = 'political';
    this.focusTag = null; // country used by the diplomacy map mode / highlights
    this.selProv = -1; this.selDivs = new Set(); this.selFleet = null;
    this.labelDirty = new Set(); this.allDirty = true; this.bordersDirty = true; this.miniDirty = true;
    this.counterRects = []; this.fleetRects = [];
    this.historyOwners = null; // override for the history gallery
    const W = G.world;
    this.arcsOf = W.provinces.map(() => []);
    W.arcs.forEach((a, i) => { if (a.left >= 0) this.arcsOf[a.left].push(i); if (a.right >= 0) this.arcsOf[a.right].push(i); });
    this.arcBuf = globe.arcTypeBuffer();
    this.mini = document.createElement('canvas'); this.mini.width = 360; this.mini.height = 180;
    globe.on('overlay', ctx => this.drawOverlay(ctx));
  }
  // ---------------------------------------------------------------- state access with history override
  ownerIdx(p) { return this.historyOwners ? this.historyOwners.owner[p] : G.state.prov.owner[p]; }
  ctrlIdx(p) { return this.historyOwners ? this.historyOwners.ctrl[p] : G.state.prov.ctrl[p]; }
  setMode(m) { this.mode = m; this.allDirty = true; this.bordersDirty = true; this.miniDirty = true; this.globe.settings.terrainMix = m === 'terrain' ? 0.85 : 0; this.ui?.onModeChange?.(m); }
  invalidateAll() { this.allDirty = true; this.bordersDirty = true; this.miniDirty = true; for (const t of G.state.tags) this.labelDirty.add(t); }

  // ---------------------------------------------------------------- colours
  countryRgb(idx) { const t = G.state.tags[idx]; return t ? C(t).color : GRAY; }
  colorFor(p) {
    const st = G.state, pr = st.prov, W = G.world.provinces[p];
    if (this.customColor) return this.customColor(p);
    const o = this.ownerIdx(p), ct = this.ctrlIdx(p);
    if (o < 0) return [GRAY, 0.25];
    const oc = C(G.state.tags[o]);
    switch (this.mode) {
      case 'political': case 'terrain': return [this.countryRgb(ct >= 0 ? ct : o), this.mode === 'terrain' ? 0.15 : 0.92];
      case 'history': { const io = st.history.initialOwners[p]; return [io >= 0 ? this.countryRgb(io) : GRAY, 0.9]; }
      case 'population': { const d = pr.pop[p] / Math.max(1, W.area); return [ramp(POP_RAMP, Math.log10(d + 1) / 3.3), 0.95]; }
      case 'economy': { const pc = oc.gdp / Math.max(1, oc.pop) * (0.55 + pr.urban[p] * 0.9); const lo = st.era === 2026 ? 2.6 : 2.4; return [ramp(ECO_RAMP, (Math.log10(Math.max(100, pc)) - lo) / 2.2), 0.95]; }
      case 'infrastructure': return [ramp(INF_RAMP, (pr.infra[p] + pr.rail[p] * 0.8) / 14), 0.95];
      case 'industry': { const f = pr.civ[p] + pr.mil[p] + pr.dock[p]; return [f === 0 ? [70, 70, 75] : ramp([[120, 110, 80], [220, 180, 60], [240, 110, 40], [200, 40, 40]], Math.log2(f + 1) / 5), 0.95]; }
      case 'unrest': return [ramp(UNREST_RAMP, pr.unrest[p] * 1.4), 0.95];
      case 'resources': {
        let best = -1, bv = 0;
        for (let r = 0; r < RESOURCES.length; r++) { const v = pr.res[p * RESOURCES.length + r]; if (v > bv) { bv = v; best = r; } }
        if (best < 0) return [[85, 85, 80], 0.85];
        return [mixRgb([70, 70, 70], hexToRgb(RES_COLORS[RESOURCES[best]]), clamp(0.35 + bv / 8, 0, 1)), 0.95];
      }
      case 'languages': { const lg = pr.lang?.[p] || W.lang; const fam = LANG_FAMILY[lg] || 'Other'; const base = hexToRgb(FAMILY_COLORS[fam] || '#888888'); const h = (hashStr(lg) % 40) / 100 - 0.2; return [mixRgb(base, h > 0 ? [255, 255, 255] : [0, 0, 0], Math.abs(h)), 0.95]; }
      case 'culture': { const cu = st.cultures[pr.cult[p]]; const sph = st.cultureInfo[cu]?.sphere || 'Other'; const base = hexToRgb(SPHERE_COLORS[sph] || '#888888'); const h = (hashStr(cu) % 30) / 100 - 0.15; return [mixRgb(base, h > 0 ? [255, 255, 255] : [0, 0, 0], Math.abs(h)), 0.95]; }
      case 'ideology': return [hexToRgb(IDEO_INFO[oc.gov].color), 0.92];
      case 'alliances': {
        const f = factionOf(oc.tag) || (oc.overlord ? factionOf(oc.overlord) : null);
        if (f) return [hexToRgb(f.color), 0.95];
        if (oc.overlord) return [mixRgb(C(oc.overlord).color, [255, 255, 255], 0.3), 0.85];
        return [[95, 95, 92], 0.7];
      }
      case 'diplomacy': {
        const ft = this.focusTag;
        if (!ft) return [this.countryRgb(o), 0.6];
        const t = oc.tag;
        if (t === ft) return [[230, 190, 60], 1];
        if (atWar(t, ft)) return [[200, 40, 40], 1];
        if (oc.overlord === ft || C(ft).overlord === t) return [[60, 170, 170], 1];
        if (allied(t, ft)) return [[60, 160, 70], 1];
        const v = opinion(t, ft);
        return [v >= 0 ? mixRgb([150, 150, 140], [90, 200, 110], clamp(v / 100, 0, 1)) : mixRgb([150, 150, 140], [210, 90, 60], clamp(-v / 100, 0, 1)), 0.95];
      }
    }
    return [this.countryRgb(o), 0.9];
  }
  legend() {
    const st = G.state;
    switch (this.mode) {
      case 'population': return { gradient: POP_RAMP, labels: ['1', '30', '300', '2000+ /km²'] };
      case 'economy': return { gradient: ECO_RAMP, labels: ['Poor', 'Developing', 'Middle', 'Rich'] };
      case 'infrastructure': return { gradient: INF_RAMP, labels: ['None', 'Basic', 'Good', 'Excellent'] };
      case 'industry': return { gradient: [[120, 110, 80], [220, 180, 60], [240, 110, 40], [200, 40, 40]], labels: ['1', '4', '12', '30+ factories'] };
      case 'unrest': return { gradient: UNREST_RAMP, labels: ['Calm', 'Tense', 'Unrest', 'Revolt'] };
      case 'resources': return { items: RESOURCES.map(r => [RES_COLORS[r], RES_INFO[r].name]) };
      case 'languages': return { items: Object.entries(FAMILY_COLORS).filter(([f]) => f !== 'Other').map(([f, c]) => [c, f]) };
      case 'culture': return { items: Object.entries(SPHERE_COLORS).filter(([f]) => f !== 'Other').map(([f, c]) => [c, f]) };
      case 'ideology': return { items: Object.entries(IDEO_INFO).map(([k, v]) => [v.color, v.name]) };
      case 'alliances': return { items: st.factions.filter(f => f.type === 'military').map(f => [f.color, f.name]).concat([['#5f5f5c', 'Unaligned']]) };
      case 'diplomacy': return { items: [['#e6be3c', 'Selected country'], ['#3ca046', 'Allies'], ['#3caaaa', 'Subjects / overlord'], ['#5ac86e', 'Friendly'], ['#96968c', 'Neutral'], ['#d25a3c', 'Hostile'], ['#c82828', 'At war']] };
      case 'history': return { text: `Colours: owners on ${new Date(Date.UTC(1800, 0, 1) + st.history.start * 864e5).getUTCFullYear()} start date. Lines: today's borders.` };
      case 'terrain': return { items: Object.values(TERRAIN).map(t => [t.color, t.name]) };
      default: return { text: 'Hatched provinces are occupied by another country.' };
    }
  }
  recolorAll() {
    const g = this.globe, N = G.world.provinces.length;
    for (let p = 0; p < N; p++) this.recolor(p);
    this.allDirty = false;
  }
  recolor(p) {
    const [rgb, a] = this.colorFor(p);
    this.globe.setProvinceColor(p, rgb, Math.round(a * 255));
    const o = this.ownerIdx(p), ct = this.ctrlIdx(p);
    const occ = (this.mode === 'political') && o >= 0 && ct >= 0 && o !== ct;
    this.globe.setOwnerStripe(p, occ ? this.countryRgb(o) : [0, 0, 0], occ);
    // night-light intensity follows development
    const st = G.state, pr = st.prov;
    const c = o >= 0 ? C(st.tags[o]) : null;
    const pc = c ? c.gdp / Math.max(1, c.pop) : 500;
    const dev = clamp((Math.log10(Math.max(300, pc)) - 2.6) / 1.8, 0.05, 1) * clamp(0.3 + pr.urban[p] * 1.2, 0, 1.3) * (1 - pr.dev[p]);
    this.globe.setDevelopment(p, dev);
  }
  // ---------------------------------------------------------------- borders
  updateBorders() {
    const W = G.world, buf = this.arcBuf;
    const sel = this.focusTag ? C(this.focusTag)?.idx : -1;
    W.arcs.forEach((a, i) => {
      let t = 0;
      if (a.left >= 0 && a.right >= 0) {
        const ol = this.ownerIdx(a.left), or = this.ownerIdx(a.right);
        if (ol !== or) t = (sel >= 0 && (ol === sel || or === sel)) ? 4 : 2; else t = 1;
      } else if (a.left === -2 || a.right === -2) t = 0;
      else t = 3;
      if (this.selProv >= 0 && (a.left === this.selProv || a.right === this.selProv)) t = 5;
      buf[i * 4] = t;
    });
    this.globe.setArcTypes(buf);
    this.bordersDirty = false;
  }
  // ---------------------------------------------------------------- labels
  updateLabels(max = 12) {
    let n = 0;
    for (const t of this.labelDirty) {
      this.labelDirty.delete(t);
      const c = C(t);
      for (let k = 0; k < 3; k++) this.globe.setLabel(t + '#' + k, null);
      if (!c || (!c.alive && !this.historyOwners)) continue;
      const ids = this.historyOwners ? this.ownedAt(c.idx) : owned(t);
      if (!ids.length) continue;
      const { comps } = mainComponent(G.world, ids);
      const name = this.historyOwners?.names?.[t] || c.name;
      comps.slice(0, 3).forEach((comp, k) => {
        if (k > 0 && (comp.area < comps[0].area * 0.18 || comp.area < 150000)) return;
        const m = buildLabel(G.world, comp.ids, name, { maxPx: 110 });
        if (m) this.globe.setLabel(t + '#' + k, m);
      });
      if (++n >= max) break;
    }
  }
  ownedAt(idx) { const out = []; const o = this.historyOwners.owner; for (let p = 0; p < o.length; p++) if (o[p] === idx) out.push(p); return out; }
  // ---------------------------------------------------------------- events
  onTerritory(e) {
    const p = e.pid;
    const prev = this.globe.getProvinceColor(p);
    this.recolor(p);
    const W = G.world.provinces;
    let origin = W[p].v;
    if (e.from >= 0) origin = W[e.from].v;
    else { const ci = this.ctrlIdx(p); const nb = W[p].adj.find(n => this.ctrlIdx(n) === ci); if (nb != null) origin = W[nb].v; }
    this.globe.animateProvince(p, prev, origin);
    this.bordersDirty = true; this.miniDirty = true;
    if (e.owner) this.labelDirty.add(e.owner);
    if (e.oldOwner) this.labelDirty.add(e.oldOwner);
  }
  setSelectedProvince(p) {
    if (this.selProv >= 0) this.globe.setHighlight(this.selProv, 2, 0);
    this.selProv = p;
    if (p >= 0) this.globe.setHighlight(p, 2, 1);
    this.bordersDirty = true;
  }
  setFocusTag(t) { this.focusTag = t; this.bordersDirty = true; if (this.mode === 'diplomacy') this.allDirty = true; }
  update() {
    if (this.allDirty) this.recolorAll();
    if (this.bordersDirty) this.updateBorders();
    if (this.labelDirty.size) this.updateLabels();
  }
  // ---------------------------------------------------------------- overlay (units, battles, fleets, names)
  drawOverlay(ctx) {
    const st = G.state; if (!st) return;
    const g = this.globe, W = G.world.provinces, alt = g.cam.alt;
    const tmp = {};
    this.counterRects = []; this.fleetRects = [];
    if (this.historyOwners) return;
    const player = st.player;
    // city names
    if (alt < 0.55 && g.settings.cityLights !== false) {
      ctx.font = '600 11px "Roboto Condensed", Arial, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      const thr = alt > 0.35 ? 1.5e6 : alt > 0.18 ? 3e5 : 4e4;
      for (const c of g.cityList) {
        if ((c.cur || 0) < thr) continue;
        const s = g.project(c.v, tmp); if (!s || s.x < -50 || s.y < -20 || s.x > g.w + 50 || s.y > g.h + 20) continue;
        const nm = st.prov.cityNames[c.prov + ':' + c.idx] || c.name;
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(nm, s.x + 6, s.y + 1);
        ctx.fillStyle = c.cap === 1 ? '#ffe7a0' : '#f2efe6'; ctx.fillText(nm, s.x + 5, s.y);
        if (c.cap === 1) { ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(s.x, s.y, 2.6, 0, 7); ctx.fill(); }
      }
    }
    // infrastructure when zoomed in: railways between provinces, ports, airports, factories
    if (alt < 0.32 && this.mode !== 'terrain') {
      const pr = st.prov, vis = new Map();
      for (const p of W) { const s = g.project(p.v, {}); if (s && s.x > -80 && s.y > -80 && s.x < g.w + 80 && s.y < g.h + 80) vis.set(p.id, s); }
      ctx.lineCap = 'round';
      for (const [pid, s] of vis) {
        if (pr.rail[pid] < 1) continue;
        for (const n of W[pid].nb) {
          if (n < pid || pr.rail[n] < 1 || pr.owner[n] !== pr.owner[pid]) continue;
          const t2 = vis.get(n); if (!t2) continue;
          const lvl = Math.min(pr.rail[pid], pr.rail[n]);
          ctx.strokeStyle = 'rgba(20,20,22,0.75)'; ctx.lineWidth = 1 + lvl * 0.6; ctx.setLineDash([]);
          ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(t2.x, t2.y); ctx.stroke();
          ctx.strokeStyle = 'rgba(230,220,190,0.8)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
          ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(t2.x, t2.y); ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      if (alt < 0.24) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const [pid, s] of vis) {
          const items = [];
          const f = pr.civ[pid] + pr.mil[pid];
          if (f > 0) items.push(['\u{1F3ED}' + f, '#f1d58a']);
          if (pr.port[pid] > 0) items.push(['\u2693', '#9fd0ff']);
          if (pr.air[pid] > 0) items.push(['\u2708', '#d8e4f0']);
          if (pr.power[pid] > 2) items.push(['\u26A1', '#ffe066']);
          if (!items.length) continue;
          ctx.font = '600 10px "Roboto Condensed", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
          const ws = items.map(([t]) => ctx.measureText(t).width + 6);
          let x = s.x - ws.reduce((a, b) => a + b, 0) / 2;
          const y = s.y + 40;
          ctx.fillStyle = 'rgba(10,12,16,0.6)'; ctx.fillRect(x - 2, y - 7, ws.reduce((a, b) => a + b, 0) + 4, 14);
          items.forEach(([t, col], i) => { ctx.fillStyle = col; ctx.fillText(t, x + ws[i] / 2, y + 0.5); x += ws[i]; });
        }
      }
    }
    // province names when very close
    if (alt < 0.22) {
      ctx.font = 'italic 600 12px Georgia, serif'; ctx.textAlign = 'center';
      for (const p of W) {
        const s = g.project(p.v, tmp); if (!s || s.x < 0 || s.y < 0 || s.x > g.w || s.y > g.h) continue;
        const nm = provName(p.id);
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText(nm, s.x + 1, s.y + 27);
        ctx.fillStyle = 'rgba(255,248,225,0.85)'; ctx.fillText(nm, s.x, s.y + 26);
      }
    }
    // sea zone names
    if ((this.mode === 'terrain' || this.selFleet) && alt < 1.4) {
      ctx.font = 'italic 12px Georgia, serif'; ctx.textAlign = 'center';
      for (const z of G.world.seaZones) { const s = g.project(z.v, tmp); if (!s) continue; ctx.fillStyle = 'rgba(160,200,255,0.75)'; ctx.fillText(z.name, s.x, s.y + 18); }
    }
    if (this.ui?.ui?.showUnits === false || alt > 1.9) return;
    // group divisions per province & country
    const groups = new Map();
    for (const id in st.divisions) {
      const d = st.divisions[id];
      const k = d.prov * 1000 + C(d.tag).idx;
      let gr = groups.get(k); if (!gr) groups.set(k, gr = { prov: d.prov, tag: d.tag, divs: [] });
      gr.divs.push(d);
    }
    const perProv = new Map();
    // movement paths of selected / player units
    ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
    for (const id of this.selDivs) {
      const d = st.divisions[id]; if (!d || !d.path?.length) continue;
      const pts = [W[d.prov].v, ...d.path.map(p => W[p].v)].map(v => g.project(v, {})).filter(Boolean);
      if (pts.length < 2) continue;
      ctx.strokeStyle = d.state === 'attack' ? 'rgba(255,90,60,0.95)' : 'rgba(120,230,120,0.95)';
      ctx.beginPath(); pts.forEach((s, i) => i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y)); ctx.stroke();
      const a = pts[pts.length - 1], b = pts[pts.length - 2]; const ang = Math.atan2(a.y - b.y, a.x - b.x);
      ctx.setLineDash([]); ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(a.x - 10 * Math.cos(ang - 0.4), a.y - 10 * Math.sin(ang - 0.4)); ctx.lineTo(a.x - 10 * Math.cos(ang + 0.4), a.y - 10 * Math.sin(ang + 0.4)); ctx.fill(); ctx.setLineDash([6, 4]);
    }
    ctx.setLineDash([]);
    const showAll = alt < 1.1;
    for (const gr of groups.values()) {
      if (!showAll && gr.tag !== player && gr.divs.length < 6) continue;
      const s = g.project(W[gr.prov].v, tmp); if (!s || s.x < -40 || s.y < -30 || s.x > g.w + 40 || s.y > g.h + 30) continue;
      const k = perProv.get(gr.prov) || 0; perProv.set(gr.prov, k + 1);
      const moving = gr.divs.find(d => d.state === 'move' || d.state === 'attack' || d.state === 'retreat');
      let ox = 0, oy = k * 20 - 6;
      if (moving && moving.path?.length) { // slide towards the next province
        const n = g.project(W[moving.path[0]].v, {});
        if (n) { const f = clamp(moving.moveProg, 0, 1) * 0.45; ox = (n.x - s.x) * f; oy += (n.y - s.y) * f; }
      }
      this.drawCounter(ctx, s.x + ox, s.y + oy, gr);
    }
    // battles
    const t = performance.now() / 1000;
    for (const k in st.battles) {
      const b = st.battles[k];
      const s = g.project(W[b.prov].v, tmp); if (!s) continue;
      const pulse = 1 + Math.sin(t * 5) * 0.12;
      ctx.save(); ctx.translate(s.x, s.y - 26); ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(30,10,5,0.85)'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffcc66'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-6, -6); ctx.lineTo(6, 6); ctx.moveTo(6, -6); ctx.lineTo(-6, 6); ctx.stroke();
      ctx.restore();
      // battle balance bar
      const att = b.att.map(id => st.divisions[id]).filter(Boolean), def = [];
      for (const d of Object.values(st.divisions)) if (d.prov === b.prov && att[0] && atWar(d.tag, att[0].tag)) def.push(d);
      const ao = att.reduce((a, d) => a + d.org * d.str, 0), dO = def.reduce((a, d) => a + d.org * d.str, 0);
      const f = ao + dO > 0 ? ao / (ao + dO) : 0.5;
      ctx.fillStyle = css(C(b.attTag)?.color || GRAY); ctx.fillRect(s.x - 16, s.y - 12, 32 * f, 4);
      ctx.fillStyle = css(C(b.defTag)?.color || GRAY); ctx.fillRect(s.x - 16 + 32 * f, s.y - 12, 32 * (1 - f), 4);
    }
    // fleets
    const zcount = new Map();
    for (const id in st.fleets) {
      const fl = st.fleets[id]; const z = G.world.seaZones[fl.zone]; if (!z) continue;
      let v = z.v;
      if (fl.path?.length) { const n = G.world.seaZones[fl.path[0]]; const f = fl.moveProg; v = [v[0] + (n.v[0] - v[0]) * f, v[1] + (n.v[1] - v[1]) * f, v[2] + (n.v[2] - v[2]) * f]; }
      const s = g.project(v, tmp); if (!s) continue;
      const k = zcount.get(fl.zone) || 0; zcount.set(fl.zone, k + 1);
      const x = s.x + (k % 3) * 34 - 30, y = s.y + Math.floor(k / 3) * 18;
      const n = Object.values(fl.ships).reduce((a, b) => a + b, 0);
      ctx.fillStyle = css(C(fl.tag).color); ctx.strokeStyle = this.selFleet === fl.id ? '#ffd34d' : fl.tag === player ? '#fff' : 'rgba(0,0,0,0.7)'; ctx.lineWidth = this.selFleet === fl.id ? 2.4 : 1.2;
      ctx.beginPath(); ctx.moveTo(x - 14, y - 4); ctx.lineTo(x + 14, y - 4); ctx.lineTo(x + 10, y + 5); ctx.lineTo(x - 10, y + 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center'; ctx.fillText(n, x, y + 2);
      if (fl.mission === 'raid') { ctx.fillStyle = '#ff8866'; ctx.fillRect(x + 12, y - 8, 4, 4); }
      this.fleetRects.push({ x: x - 15, y: y - 8, w: 30, h: 16, id: fl.id });
    }
  }
  drawCounter(ctx, x, y, gr) {
    const st = G.state, c = C(gr.tag);
    const w = 34, h = 17;
    const sel = gr.divs.some(d => this.selDivs.has(d.id));
    const mine = gr.tag === st.player;
    const rgb = c.color;
    ctx.fillStyle = css(mixRgb(rgb, [0, 0, 0], 0.25), 0.95);
    ctx.strokeStyle = sel ? '#ffd34d' : mine ? '#ffffff' : 'rgba(0,0,0,0.8)'; ctx.lineWidth = sel ? 2.4 : 1;
    ctx.fillRect(x - w / 2, y - h / 2, w, h); ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    // NATO-style symbol box
    const icon = tplOf(c, gr.divs[0].tpl)?.icon || 'inf';
    ctx.fillStyle = '#f4f0e4'; ctx.fillRect(x - w / 2 + 2, y - h / 2 + 2, 14, h - 4);
    ctx.strokeStyle = '#222'; ctx.lineWidth = 1; ctx.beginPath();
    const bx = x - w / 2 + 2, by = y - h / 2 + 2, bw = 14, bh = h - 4;
    if (icon === 'inf' || icon === 'mtn' || icon === 'mar') { ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by + bh); ctx.moveTo(bx + bw, by); ctx.lineTo(bx, by + bh); }
    if (icon === 'arm' || icon === 'mech') { ctx.ellipse(bx + bw / 2, by + bh / 2, bw * 0.36, bh * 0.3, 0, 0, 7); }
    if (icon === 'mot' || icon === 'mech') { ctx.moveTo(bx + 2, by + bh - 2); ctx.arc(bx + 3, by + bh - 2, 1.5, 0, 7); }
    if (icon === 'cav') { ctx.moveTo(bx, by + bh); ctx.lineTo(bx + bw, by); }
    if (icon === 'mtn') { ctx.moveTo(bx + 4, by + bh); ctx.lineTo(bx + 7, by + bh - 4); ctx.lineTo(bx + 10, by + bh); }
    ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px "Roboto Condensed", Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(gr.divs.length, x + 8, y + 0.5);
    // strength & organisation bars
    const str = gr.divs.reduce((a, d) => a + d.str, 0) / gr.divs.length, org = gr.divs.reduce((a, d) => a + d.org, 0) / gr.divs.length;
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(x - w / 2, y + h / 2, w, 4);
    ctx.fillStyle = '#5ed65e'; ctx.fillRect(x - w / 2, y + h / 2, w * str, 2);
    ctx.fillStyle = '#5ab0ff'; ctx.fillRect(x - w / 2, y + h / 2 + 2, w * org, 2);
    this.counterRects.push({ x: x - w / 2, y: y - h / 2, w, h: h + 4, prov: gr.prov, tag: gr.tag, ids: gr.divs.map(d => d.id) });
  }
  hitCounter(x, y) {
    for (let i = this.counterRects.length - 1; i >= 0; i--) { const r = this.counterRects[i]; if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r; }
    return null;
  }
  hitFleet(x, y) { for (const r of this.fleetRects) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r; return null; }
  // ---------------------------------------------------------------- minimap
  drawMinimap(canvas) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    if (this.miniDirty || !this._miniBase) {
      const base = this._miniBase || (this._miniBase = document.createElement('canvas'));
      base.width = w; base.height = h;
      const b = base.getContext('2d');
      b.fillStyle = '#0d1a2b'; b.fillRect(0, 0, w, h);
      for (const p of G.world.provinces) {
        const [rgb] = this.colorFor(p.id);
        b.fillStyle = css(rgb);
        b.beginPath();
        for (const poly of p.rings) {
          const r = poly[0];
          for (let i = 0; i < r.length; i += 2) { const x = (r[i] + 180) / 360 * w, y = (90 - r[i + 1]) / 180 * h; i ? b.lineTo(x, y) : b.moveTo(x, y); }
          b.closePath();
        }
        b.fill();
      }
      this.miniDirty = false;
    }
    ctx.drawImage(this._miniBase, 0, 0);
    const [lon, lat] = this.globe.viewCenter();
    const x = (lon + 180) / 360 * w, y = (90 - lat) / 180 * h;
    const r = clamp(this.globe.cam.alt * 40, 6, w / 3);
    ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 1.5; ctx.strokeRect(x - r, y - r * 0.6, r * 2, r * 1.2);
  }
}
export const RES_COLORS = { oil: '#2a2a2a', coal: '#6b4f2e', steel: '#7f95b0', aluminium: '#c6d4e6', rubber: '#4f8f3a', rare: '#b07ae0' };
