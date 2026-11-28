// Global Dominion — dynamic population: births, deaths, migration, urbanisation, education, culture.
import { G, C, owned, modSum, isAtWar, atWar } from './core.js';
import { clamp, yearOf } from '../util.js';

// monthly per country
export function populationMonth(c) {
  const st = G.state, pr = st.prov;
  const ids = owned(c.tag);
  if (!ids.length) return;
  const pc = c.gdp / Math.max(1, c.pop);
  const ref = 600;
  const dev = clamp(Math.log10(Math.max(ref, pc) / ref) / 2.2, 0, 1);
  const health = clamp(modSum(c, 'health'), 0, 0.95);
  let birth = 0.045 - 0.025 * dev - 0.02 * c.edu - 0.01 * (c.urbanPop / Math.max(1, c.pop)) + c.spend.welfare * 0.02;
  birth = clamp(birth, 0.007, 0.05);
  let death = 0.028 * (1 - health) * (1 - 0.5 * dev);
  death += (c.foodShort || 0) * 0.08;
  death = clamp(death, 0.005, 0.06);
  // war deaths are handled by casualties; civilian hardship in occupied/war provinces
  const war = isAtWar(c.tag);
  // migration: attractiveness vs world average
  const attract = Math.log10(Math.max(300, pc)) * (0.5 + c.stab) * (war ? 0.6 : 1) * (c.qol + 0.5);
  const avg = st.worldAttract || attract;
  let migr = clamp((attract - avg) * 0.004, -0.006, 0.006);
  if (['communist', 'fascist'].includes(c.gov) || c.laws.trade === 'closed') migr *= 0.3;
  const rate = (birth - death + migr) / 12;
  c.demo = { birth, death, migr, growth: birth - death + migr };
  let births = 0, deaths = 0, net = 0;
  const urbanTarget = clamp(0.08 + dev * 0.75 + (c.civ + c.mil) * 160000 / Math.max(1, c.pop) * 0.6 + modSum(c, 'urban'), 0.05, 0.95);
  for (const p of ids) {
    const pop = pr.pop[p];
    const occ = pr.ctrl[p] !== c.idx;
    const extra = occ ? -0.0006 : 0;
    const dp = pop * (rate + extra - pr.dev[p] * 0.002);
    pr.pop[p] = Math.max(100, pop + dp);
    births += pop * birth / 12; deaths += pop * death / 12; net += pop * migr / 12;
    // urbanisation drifts towards the national target, faster where there is industry
    const local = clamp(urbanTarget * (0.6 + Math.min(1, (pr.civ[p] + pr.mil[p]) / 8) * 0.7), 0.02, 0.97);
    pr.urban[p] += (local - pr.urban[p]) * 0.004;
  }
  c.yearStats = c.yearStats || { births: 0, deaths: 0, migr: 0 };
  c.yearStats.births += births; c.yearStats.deaths += deaths; c.yearStats.migr += net;
}
export function worldPopulationMonth() {
  const st = G.state;
  let s = 0, n = 0;
  for (const t of st.tags) { const c = C(t); if (!c.alive || !c.pop) continue; const pc = c.gdp / c.pop; s += Math.log10(Math.max(300, pc)) * (0.5 + c.stab) * (c.qol + 0.5) * c.pop; n += c.pop; }
  st.worldAttract = n ? s / n : 3;
}
// current population of a city (scales with the urban population of its province)
export function cityPop(pid, i) {
  const st = G.state, W = G.world.provinces[pid];
  const city = W.cities[i]; if (!city) return 0;
  const base = W.cities.reduce((t, c) => t + c.pop, 0) || 1;
  const urban = st.prov.pop[pid] * st.prov.urban[pid];
  return city.pop / base * urban * (i === 0 ? 1 : 0.9);
}
// cultural and linguistic composition of a country
export function demographics(c) {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  const cult = {}, lang = {};
  let tot = 0;
  for (const p of owned(c.tag)) {
    const n = pr.pop[p]; tot += n;
    const cu = st.cultures[pr.cult[p]]; cult[cu] = (cult[cu] || 0) + n;
    const l = pr.lang?.[p] || W[p].lang; lang[l] = (lang[l] || 0) + n;
  }
  const norm = o => Object.entries(o).map(([k, v]) => [k, v / Math.max(1, tot)]).sort((a, b) => b[1] - a[1]);
  return { cultures: norm(cult), languages: norm(lang), total: tot };
}
