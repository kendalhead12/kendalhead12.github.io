// Global Dominion — research: technologies unlock over time; research speed depends on spending,
// education, research institutes, computing techs and focuses.
import { G, C, modSum, clearModCache, news, archive } from './core.js';
import { TECHS, TECH, techCost, TECH_CATS } from '../data/techs.js';
import { invalidateStats } from './military.js';
import { yearOf, clamp } from '../util.js';

export function initResearch(c, era, lag) {
  c.techLag = lag;
  const year = era - lag;
  c.techs = {};
  for (const t of TECHS) if (t.year <= year) c.techs[t.id] = 1;
  // ensure prerequisites are consistent
  let changed = true;
  while (changed) { changed = false; for (const id in c.techs) for (const r of TECH[id].req) if (!c.techs[r]) { delete c.techs[id]; changed = true; break; } }
  const big = c.gdp > (era === 2026 ? 1e12 : 2e11);
  c.slots = (era === 1914 ? 2 : 3) + (big ? 1 : 0) + (c.gdp > (era === 2026 ? 1e13 : 8e11) ? 1 : 0);
  c.research = [];
  c.rbonus = {};
}
export const researchSlots = c => c.slots + Math.round(modSum(c, 'slots'));
export function researchSpeed(c) {
  return clamp(0.55 + modSum(c, 'research') + c.spend.research * 9 + (c.labs || 0) * 0.015 + c.edu * 0.45 + researchOrgBonus(c) + (c.flags.researchBonus || 0), 0.2, 4);
}
function researchOrgBonus(c) { let b = 0; for (const f of G.state.factions) if (f.type === 'research' && f.members.includes(c.tag)) b += Math.min(0.2, f.members.length * 0.04); return b; }
export function techCostFor(c, t) {
  const year = yearOf(G.state.day);
  let cost = techCost(t);
  const ahead = t.year - year;
  if (ahead > 0) cost *= 1 + ahead * 0.45;
  else cost *= Math.max(0.35, 1 + ahead * 0.035); // catch-up for old tech
  // knowledge spreads: cheaper if many countries already know it
  const known = G.state.techKnown?.[t.id] || 0;
  cost *= Math.max(0.55, 1 - known * 0.012);
  return cost;
}
export function canResearch(c, id) {
  const t = TECH[id];
  if (!t || c.techs[id]) return false;
  if (c.research.some(r => r.id === id)) return false;
  return t.req.every(r => c.techs[r]);
}
export function availableTechs(c) { return TECHS.filter(t => canResearch(c, t.id)); }
export function startResearch(c, id) {
  if (!canResearch(c, id)) return 'Not available';
  if (c.research.length >= researchSlots(c)) return 'No free research slot';
  c.research.push({ id, prog: 0 });
  return null;
}
export function researchDay(c) {
  if (!c.research.length) return;
  const sp = researchSpeed(c);
  for (let i = 0; i < c.research.length; i++) {
    const r = c.research[i];
    const t = TECH[r.id];
    const bonus = c.rbonus[t.cat];
    r.prog += sp * (bonus ? 1 + bonus.b : 1);
    if (r.prog >= techCostFor(c, t)) {
      if (bonus) { bonus.uses--; if (bonus.uses <= 0) delete c.rbonus[t.cat]; }
      c.research.splice(i, 1); i--;
      grantTech(c, r.id);
    }
  }
}
export function grantTech(c, id) {
  if (c.techs[id]) return;
  c.techs[id] = 1;
  const st = G.state;
  st.techKnown = st.techKnown || {};
  const first = !st.techKnown[id];
  st.techKnown[id] = (st.techKnown[id] || 0) + 1;
  clearModCache(c.tag); invalidateStats(c);
  const t = TECH[id];
  if (t.fx.unlock?.includes('arm') || t.fx.unlock?.includes('mot') || t.fx.unlock?.includes('mech')) G.bus.emit('unlock', { tag: c.tag, tech: id });
  G.bus.emit('tech', { tag: c.tag, id, first });
  if (first && t.year >= yearOf(st.day) - 3) {
    const txt = `${c.name} became the first nation to develop ${t.name}.`;
    news(txt, { type: 'tech', tags: [c.tag], important: t.year >= 1940 });
    archive('tech', txt, [c.tag], { tech: id });
  }
}
export { TECH_CATS };
