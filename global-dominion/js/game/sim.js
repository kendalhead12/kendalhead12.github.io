// Global Dominion — simulation clock: daily, weekly, monthly and yearly updates of every system.
import { G, C, modSum, news, archive, isAtWar, invalidate, clearModCache } from './core.js';
import { dateOf, clamp } from '../util.js';
import { economyMonth, constructionDay, productionDay, worldMarketMonth } from './economy.js';
import { politicsMonth, unrestMonth } from './politics.js';
import { populationMonth, worldPopulationMonth } from './population.js';
import { opinionMonth, addOpinion, killCountry } from './diplomacy.js';
import { warWeek, declareWar } from './war.js';
import { landDay, navalDay, airDay, trainingDay, reinforceDay, divisionsOf, invalidateStats } from './military.js';
import { researchDay } from './research.js';
import { focusDay } from './focus.js';
import { historicalDay, randomEventsMonth } from './events.js';
import { aiMonth, aiMilitary, aiAssistPlayer } from './ai.js';
import { keyframe, yearlySnapshots, recordSeries, trackExtent } from './history.js';
import { bootstrapCountry } from './politics.js';
import { initAI } from './ai.js';
import { initResearch } from './research.js';
import { defaultTemplates, spawnDivision } from './military.js';

let wired = false;
export function wireSimEvents() {
  if (wired) return; wired = true;
  G.bus.on('civilWar', ({ parent, rebel, name }) => { declareWar(rebel, parent, { name, civil: true, noCalls: true, goal: { type: 'civilwar' } }); });
  G.bus.on('rebellion', ({ parent, rebel }) => { declareWar(rebel, parent, { name: `${C(rebel).adj} War of Independence`, noCalls: true, goal: { type: 'independence' } }); });
  G.bus.on('territory', e => { if (e.owner) trackExtent(e.owner); if (e.oldOwner && e.oldOwner !== e.owner) trackExtent(e.oldOwner); });
  G.bus.on('spawnMilitia', ({ tag, prov }) => { const c = C(tag); if (c?.templates?.length) spawnDivision(c, c.templates[0].id, prov, { str: 0.8, eq: 0.7, org: 0.8 }); });
  G.bus.on('bootstrap', c => { initAI(c); if (!c.templates.length) c.templates = defaultTemplates(c); });
  G.bus.on('countryBorn', c => { if (!c.ai?.personality) initAI(c); if (!c.templates?.length) c.templates = defaultTemplates(c); economyMonth(c, false); });
}

export function tickDay() {
  const st = G.state;
  st.day++;
  const { y, m, d } = dateOf(st.day);
  const tags = st.tags;
  const player = st.player;
  for (const t of tags) {
    const c = st.countries[t];
    if (!c.alive) continue;
    c.pp = Math.min(1500, c.pp + 0.9 + c.stab * 0.6 + modSum(c, 'pp') * 2 + (c.gdp > 1e12 ? 0.3 : 0));
    constructionDay(c);
    productionDay(c);
    trainingDay(c);
    if ((st.day + c.idx) % 3 === 0) reinforceDay(c);
    researchDay(c);
    focusDay(c);
  }
  landDay();
  navalDay();
  airDay();
  historicalDay();
  // AI military every other day (staggered)
  for (const t of tags) { const c = st.countries[t]; if (c.alive && (t !== player || st.autoPlayer) && (st.day + c.idx) % 2 === 0 && isAtWar(t)) aiMilitary(c); else if (c.alive && t !== player && (st.day + c.idx) % 20 === 0) aiMilitary(c); }
  if (st.day % 7 === 0) weekly();
  if (d === 1) monthly(m);
  if (d === 1 && m === 1) yearly(y);
  // spread the monthly AI over the month
  for (const t of tags) {
    const c = st.countries[t];
    if (!c.alive) continue;
    if ((c.idx % 28) + 1 === d) {
      if (t !== player) aiMonth(c);
      else if (st.automation) aiAssistPlayer(c, st.automation);
    }
  }
  G.bus.emit('day', st.day);
}
function weekly() {
  const st = G.state;
  warWeek();
  // justifications complete
  for (const j of st.justifications) if (j.done <= st.day && !j.notified) { j.notified = true; if (C(j.by)) news(`${C(j.by).name} now has a war goal against ${C(j.target)?.name}.`, { type: 'diplomacy', tags: [j.by, j.target] }); }
  st.justifications = st.justifications.filter(j => C(j.target)?.alive && C(j.by)?.alive && st.day - j.done < 365 * 3);
  // truces expire
  st.treaties = st.treaties.filter(t => !t.until || t.until > st.day);
  // countries with no land die
  for (const t of st.tags) { const c = C(t); if (c.alive && !c.isCustom && c.provCount === 0 && st.day - c.created > 7) { const o = owned0(t); if (!o) killCountry(t, `${c.name} has ceased to exist.`); } }
  // world tension slowly relaxes in peace
  const bigWars = st.wars.filter(w => !w.civil && (C(w.leaderA)?.gdp || 0) + (C(w.leaderD)?.gdp || 0) > (st.worldGdp || 1) * 0.03).length;
  st.tension = clamp(st.tension + (bigWars ? 0.0004 * bigWars : -0.003), 0.05, 1);
}
function owned0(t) { const pr = G.state.prov, i = C(t).idx; for (let p = 0; p < pr.owner.length; p++) if (pr.owner[p] === i) return true; return false; }
function monthly(m) {
  const st = G.state;
  clearModCache();
  worldMarketMonth();
  worldPopulationMonth();
  for (const t of st.tags) {
    const c = st.countries[t];
    if (!c.alive) continue;
    economyMonth(c);
    politicsMonth(c);
    if (!c.alive) continue;
    populationMonth(c);
    unrestMonth(c);
    randomEventsMonth(c);
    c.gdpHist.push(c.gdp); if (c.gdpHist.length > 24) c.gdpHist.shift();
    c.divCountNow = divisionsOf(t).length;
    c.mobilized = divisionsOf(t).length * (st.era === 2026 ? 15000 : 12000);
    invalidateStats(c);
  }
  opinionMonth();
  if (m % 3 === 1) recordSeries();
  G.bus.emit('month', st.day);
}
function yearly(y) {
  const st = G.state;
  keyframe();
  yearlySnapshots();
  for (const t of st.tags) { const c = st.countries[t]; if (c.alive) { c.lastYearStats = c.yearStats; c.yearStats = { births: 0, deaths: 0, migr: 0 }; } }
  G.bus.emit('year', y);
}
