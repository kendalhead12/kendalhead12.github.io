// Global Dominion — historical record: territorial keyframes + change log (for the History Gallery),
// yearly country snapshots, statistic time-series (for graphs & rankings).
import { G, C, owned, archive, tagAt } from './core.js';
import { militaryStrength } from './military.js';
import { yearOf, dateOf } from '../util.js';

export const METRICS = {
  pop: { name: 'Population', fmt: 'num' }, area: { name: 'Territory (km²)', fmt: 'num' }, gdp: { name: 'GDP', fmt: 'money' },
  gdppc: { name: 'GDP per Capita', fmt: 'money' }, ind: { name: 'Industrial Capacity (factories)', fmt: 'num' }, mil: { name: 'Military Strength', fmt: 'num' },
  tech: { name: 'Technology (techs known)', fmt: 'num' }, stab: { name: 'Political Stability', fmt: 'pct' }, qol: { name: 'Quality of Life', fmt: 'pct' },
  infl: { name: 'Influence', fmt: 'num' }, unemp: { name: 'Unemployment', fmt: 'pct' }, inflation: { name: 'Inflation', fmt: 'pct' }, debt: { name: 'Debt / GDP', fmt: 'pct' },
  edu: { name: 'Education', fmt: 'pct' },
};
export function influence(c) {
  const st = G.state;
  const wg = st.worldGdp || 1;
  let s = c.gdp / wg * 400;
  s += Math.sqrt(militaryStrength(c).total) * 0.6;
  for (const t of st.tags) { const o = C(t); if (o.alive && o.overlord === c.tag) s += 8; }
  for (const f of st.factions) if (f.leader === c.tag) s += 5 + f.members.length * (f.type === 'military' ? 2 : 1);
  s *= 1 + (c.mods.reduce((t, m) => t + (m.fx.influence || 0), 0) + Object.keys(c.techs).reduce((t, id) => t, 0) * 0);
  return Math.round(s * 10) / 10;
}
export function metricValue(c, m) {
  switch (m) {
    case 'pop': return c.pop; case 'area': return c.area || 0; case 'gdp': return c.gdp; case 'gdppc': return c.gdp / Math.max(1, c.pop);
    case 'ind': return (c.civ || 0) + (c.mil || 0) + (c.dock || 0); case 'mil': return militaryStrength(c).total; case 'tech': return Object.keys(c.techs).length;
    case 'stab': return c.stab; case 'qol': return c.qol || 0; case 'infl': return influence(c); case 'unemp': return c.unemp; case 'inflation': return c.infl;
    case 'debt': return c.debt / Math.max(1, c.gdp); case 'edu': return c.edu;
  }
  return 0;
}

export function initHistory() {
  const st = G.state;
  st.history = { archive: [], changes: [], keyframes: [], series: {}, snaps: {}, start: st.day, initialOwners: Int16Array.from(st.prov.owner), records: {} };
  keyframe();
}
export function keyframe() {
  const st = G.state, h = st.history;
  h.keyframes.push({ day: st.day, owner: Int16Array.from(st.prov.owner), ctrl: Int16Array.from(st.prov.ctrl), ci: h.changes.length, tags: st.tags.length });
}
// Ownership (and control) at a past day
export function ownersAt(day) {
  const h = G.state.history;
  let kf = h.keyframes[0];
  for (const k of h.keyframes) if (k.day <= day) kf = k; else break;
  const owner = Int16Array.from(kf.owner), ctrl = Int16Array.from(kf.ctrl);
  for (let i = kf.ci; i < h.changes.length; i++) {
    const ch = h.changes[i];
    if (ch[0] > day) break;
    owner[ch[1]] = ch[2]; ctrl[ch[1]] = ch[3];
  }
  return { owner, ctrl };
}
export function snapshotCountry(c) {
  const st = G.state;
  return { day: st.day, name: c.name, adj: c.adj, flag: c.flag, color: c.color, pop: c.pop, gdp: c.gdp, area: c.area || 0, provs: owned(c.tag).length,
    gov: c.gov, leader: c.leader?.name, mil: Math.round(militaryStrength(c).total), techs: Object.keys(c.techs).length, stab: c.stab, qol: c.qol || 0,
    capital: c.capital, overlord: c.overlord, faction: c.faction ? (st.factions.find(f => f.id === c.faction)?.name || null) : null, divs: c.divCountNow || 0 };
}
export function yearlySnapshots() {
  const st = G.state, h = st.history;
  for (const t of st.tags) {
    const c = C(t);
    if (!c.alive) continue;
    (h.snaps[t] = h.snaps[t] || []).push(snapshotCountry(c));
    // records
    const r = h.records[t] = h.records[t] || { maxArea: 0, maxAreaDay: st.day, minArea: Infinity, minAreaDay: st.day, maxProvs: 0, startArea: c.area || 0 };
    if ((c.area || 0) > r.maxArea) { r.maxArea = c.area; r.maxAreaDay = st.day; r.maxProvs = owned(t).length; }
    if ((c.area || 0) < r.minArea && c.area > 0) { r.minArea = c.area; r.minAreaDay = st.day; }
  }
}
// called whenever ownership changes: keep extent records exact between yearly snapshots
export function trackExtent(tag) {
  const st = G.state, h = st.history;
  const c = C(tag); if (!c) return;
  let area = 0; for (const p of owned(tag)) area += G.world.provinces[p].area;
  c.area = area;
  const r = h.records[tag] = h.records[tag] || { maxArea: 0, maxAreaDay: st.day, minArea: Infinity, minAreaDay: st.day, maxProvs: 0, startArea: area };
  if (area > r.maxArea) { r.maxArea = area; r.maxAreaDay = st.day; r.maxProvs = owned(tag).length; }
  if (area > 0 && area < r.minArea) { r.minArea = area; r.minAreaDay = st.day; }
}
const SERIES_KEYS = ['pop', 'area', 'gdp', 'gdppc', 'ind', 'mil', 'tech', 'stab', 'qol', 'infl', 'unemp', 'inflation', 'debt', 'edu'];
export function recordSeries() {
  const st = G.state, h = st.history;
  for (const t of st.tags) {
    const c = C(t);
    if (!c.alive) continue;
    let s = h.series[t];
    if (!s) { s = h.series[t] = { day: [] }; for (const k of SERIES_KEYS) s[k] = []; }
    s.day.push(st.day);
    for (const k of SERIES_KEYS) { const v = metricValue(c, k); s[k].push(k === 'stab' || k === 'qol' || k === 'unemp' || k === 'inflation' || k === 'debt' || k === 'edu' ? Math.round(v * 1000) / 1000 : Math.round(v)); }
  }
}
// territory events (gains & losses) for a country, from the change log
export function territoryEvents(tag) {
  const st = G.state, h = st.history, idx = C(tag)?.idx;
  const out = [];
  for (const ch of h.changes) {
    const [day, pid, owner, ctrl, cause, oldOwner] = ch;
    if (cause === 'control') continue;
    if (owner === idx && oldOwner !== idx) out.push({ day, pid, type: 'gain', cause, from: tagAt(oldOwner) });
    else if (oldOwner === idx && owner !== idx) out.push({ day, pid, type: 'loss', cause, to: tagAt(owner) });
  }
  return out;
}
// A readable chronological history page of a country
export function countryChronicle(tag) {
  const st = G.state;
  const entries = st.history.archive.filter(e => e.tags.includes(tag));
  return entries;
}
export function summaryText(tag) {
  const st = G.state, c = C(tag), h = st.history;
  const snaps = h.snaps[tag] || [];
  const first = snaps[0], last = c.alive ? snapshotCountry(c) : snaps[snaps.length - 1];
  if (!first || !last) return '';
  const y0 = yearOf(first.day), y1 = yearOf(last.day);
  const fmt = n => n >= 1e12 ? (n / 1e12).toFixed(1) + ' trillion' : n >= 1e9 ? (n / 1e9).toFixed(0) + ' billion' : (n / 1e6).toFixed(1) + ' million';
  const govs = [...new Set(snaps.map(s => s.gov))];
  let txt = `Between ${y0} and ${y1}, ${last.name} ${last.area > first.area * 1.2 ? 'expanded' : last.area < first.area * 0.8 ? 'contracted' : 'held'} its territory from ${Math.round(first.area).toLocaleString()} km² to ${Math.round(last.area).toLocaleString()} km²`;
  txt += `, its population ${last.pop > first.pop ? 'grew' : 'fell'} from ${fmt(first.pop)} to ${fmt(last.pop)}, and its economy ${last.gdp > first.gdp ? 'grew' : 'shrank'} from $${fmt(first.gdp)} to $${fmt(last.gdp)}.`;
  if (govs.length > 1) txt += ` It was governed in turn as ${govs.map(g => ({ democratic: 'a democracy', monarchy: 'a monarchy', communist: 'a communist state', fascist: 'a fascist state', authoritarian: 'an authoritarian state', nonaligned: 'a non-aligned state' }[g])).join(', ')}.`;
  if (!c.alive) txt += ` It ceased to exist in ${yearOf(c.died || last.day)}.`;
  return txt;
}
export { SERIES_KEYS };
