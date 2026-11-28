// Global Dominion — AI for non-player countries: economy, construction, production, research,
// focuses, laws, diplomacy (rivals, alliances, war goals), and military operations.
import { G, C, owned, controlled, modSum, atWar, isAtWar, warsOf, sideOf, enemiesOf, allied, treaty, factionOf, tagAt, canEnter, news, hasUnlock, subjectsOf } from './core.js';
import { clamp, weightedPick, gcDist } from '../util.js';
import { queueBuild, canBuild, buildingSlots, usedSlots, availableCiv, lawOpt, factoriesAssigned } from './economy.js';
import { availableTechs, startResearch, researchSlots } from './research.js';
import { aiPickFocus } from './focus.js';
import { changeLaw, ideologyShares, incompatible, applyReform } from './politics.js';
import { opinion, act, canAct, evaluate, neighborTags, hasWarGoal, addOpinion } from './diplomacy.js';
import { declareWar, canDeclareWar, capitulationProgress, proposePeace, warScore } from './war.js';
import { divisionsOf, divsAt, divStats, recruit, orderMove, militaryStrength, templateStats, tplOf, orderFleet, homeZone, fleetPower, defaultTemplates, seaControl } from './military.js';
import { BUILDINGS, LAWS, SHIPS, EQUIP } from '../data/rules.js';
import { TECH } from '../data/techs.js';
import { yearOf } from '../util.js';

export function initAI(c) {
  const p = c.personality || {};
  const gov = c.gov;
  c.ai = {
    personality: {
      aggr: p.aggr ?? (gov === 'fascist' ? 0.65 : gov === 'communist' ? 0.5 : gov === 'authoritarian' ? 0.35 : gov === 'monarchy' ? 0.3 : 0.12) * (0.7 + G.rng() * 0.6),
      expand: p.expand ?? (gov === 'fascist' ? 0.6 : 0.25) * (0.7 + G.rng() * 0.6),
      industry: 0.6 + G.rng() * 0.4, science: 0.4 + G.rng() * 0.6, navy: 0.3 + G.rng() * 0.6,
    },
    rivals: [], targets: [], lastDip: 0,
  };
}

// --------------------------------------------------------------------------------------- monthly AI
export function aiMonth(c) {
  if (!c.alive || c.tag === G.state.player) return;
  aiBudget(c);
  aiLaws(c);
  aiConstruction(c);
  aiProduction(c);
  aiResearch(c);
  aiPickFocus(c);
  aiRecruit(c);
  if (G.state.day - (c.ai.lastDip || 0) > 25) { aiDiplomacy(c); c.ai.lastDip = G.state.day; }
}
export function aiAssistPlayer(c, opts) { // optional automation for the player
  if (opts.economy) { aiConstruction(c); aiProduction(c); }
  if (opts.research) aiResearch(c);
  if (opts.focus) aiPickFocus(c);
}

function aiBudget(c) {
  const b = c.budget; if (!b) return;
  const deficit = -b.net * 12 / Math.max(1, c.gdp);
  const debtR = c.debt / Math.max(1, c.gdp);
  const maxTax = c.gov === 'communist' ? 0.55 : c.gov === 'democratic' ? 0.42 : 0.38;
  if (deficit > 0.02 && debtR > 0.6) { c.tax = Math.min(maxTax, c.tax + 0.008); c.spend.welfare = Math.max(0.01, c.spend.welfare - 0.003); }
  else if (deficit < -0.01 && c.approval < 0.5) { c.tax = Math.max(0.08, c.tax - 0.006); }
  else if (deficit < -0.02) { c.spend.welfare = Math.min(0.22, c.spend.welfare + 0.003); c.spend.edu = Math.min(0.07, c.spend.edu + 0.001); }
  if (c.approval < 0.35 && c.spend.welfare < 0.12 && debtR < 1.2) c.spend.welfare += 0.004;
  const wantR = 0.003 + c.ai.personality.science * (c.gdp / Math.max(1, c.pop) > 15000 ? 0.025 : 0.01);
  c.spend.research += (wantR - c.spend.research) * 0.2;
  if (c.infl > 0.15 && deficit > 0) c.tax = Math.min(maxTax, c.tax + 0.01);
}
function aiLaws(c) {
  const war = isAtWar(c.tag);
  const threatened = war || G.state.tension > 0.6 && c.ai.rivals.length;
  const econ = LAWS.economy.opts.map(o => o.id);
  const curE = econ.indexOf(c.laws.economy);
  const wantE = war ? (c.ws > 0.5 ? 3 : 2) : threatened ? 2 : c.ai.personality.aggr > 0.6 && G.state.tension > 0.4 ? 2 : 0;
  if (wantE > curE && c.pp > 80) changeLaw(c, 'economy', econ[Math.min(wantE, curE + 1)]);
  if (wantE < curE && !war && c.pp > 60) changeLaw(c, 'economy', econ[curE - 1]);
  const cons = LAWS.conscription.opts.map(o => o.id);
  const curC = cons.indexOf(c.laws.conscription);
  if ((war || threatened) && c.manpower < c.pop * 0.004 && curC < cons.length - 2 && c.pp > 60) changeLaw(c, 'conscription', cons[curC + 1]);
}
function aiConstruction(c) {
  const st = G.state;
  if (c.construction.length >= Math.max(3, Math.ceil(availableCiv(c) / 15) + 1)) return;
  if (c.treasury < 0 && c.debt > c.gdp * 2) return;
  const war = isAtWar(c.tag);
  const p = c.ai.personality;
  const want = [];
  const civW = war ? 0.2 : 0.55 * p.industry;
  const milW = war ? 0.55 : (G.state.tension > 0.45 ? 0.25 + p.aggr * 0.3 : 0.08 + p.aggr * 0.12);
  want.push(['civ', civW], ['mil', milW]);
  if (c.avgInfra < 5) want.push(['infra', 0.3]);
  if ((c.energyRatio || 1) < 1) want.push(['power', 0.45]);
  if (c.food?.balance < 0) want.push(['farm', 0.35]);
  if ((c.resEff || 1) < 0.85) want.push(['mine', 0.3]);
  if (p.navy > 0.6 && c.dock < c.civ * 0.15) want.push(['dock', 0.15]);
  if (c.ai.rivals.length && G.state.tension > 0.5) want.push(['fort', 0.08]);
  if (p.science > 0.7) want.push(['lab', 0.06]);
  want.push(['rail', 0.12]);
  for (let k = 0; k < 2; k++) {
    const pick = weightedPick(G.rng, want, w => w[1]);
    if (!pick) return;
    const type = pick[0];
    const target = pickProvince(c, type);
    if (target >= 0) queueBuild(c, type, target);
  }
}
function pickProvince(c, type) {
  const st = G.state, pr = st.prov, W = G.world.provinces, b = BUILDINGS[type];
  let best = -1, bs = -1;
  for (const p of owned(c.tag)) {
    if (pr.ctrl[p] !== c.idx) continue;
    if (canBuild(c, type, p)) continue;
    const core = pr.cores[p]?.includes(c.tag) ? 1 : 0.5;
    let s;
    if (b.slot) s = pr.pop[p] * (0.3 + pr.urban[p]) * (1 + pr.infra[p] * 0.1) * core / (1 + usedSlots(p) * 0.15);
    else if (type === 'infra') s = (10 - pr.infra[p]) * Math.sqrt(pr.pop[p]) * core;
    else if (type === 'farm') s = W[p].fert * W[p].area * (10 - pr.farm[p]) * core;
    else if (type === 'fort') s = W[p].nb.some(n => c.ai.rivals.includes(tagAt(pr.owner[n]))) ? 10 - pr.fort[p] : 0;
    else if (type === 'mine') { let r = 0; for (let i = 0; i < 6; i++) r += pr.res[p * 6 + i]; s = r * (5 - pr.mine[p]); }
    else if (type === 'rail') s = (5 - pr.rail[p]) * (pr.civ[p] + pr.mil[p] + 1) * Math.sqrt(pr.pop[p]);
    else s = pr.pop[p] * core * (b.max ? b.max - pr[type][p] : 1);
    s *= 0.85 + G.rng() * 0.3;
    if (s > bs) { bs = s; best = p; }
  }
  return best;
}
export function aiProduction(c) {
  const mil = Math.round(c.mil);
  const assigned = factoriesAssigned(c);
  // equipment needs of the army
  const need = {};
  for (const d of divisionsOf(c.tag)) { const s = divStats(d); for (const e in s.eq) need[e] = (need[e] || 0) + s.eq[e] * (1 - d.eq + 0.15); }
  for (const t of c.training || []) { const s = templateStats(c, tplOf(c, t.tpl)); for (const e in s.eq) need[e] = (need[e] || 0) + s.eq[e]; }
  const weights = {};
  for (const e of ['inf', 'sup', 'arm', 'mot']) {
    if ((e === 'arm' && !hasUnlock(c, 'arm')) || (e === 'mot' && !hasUnlock(c, 'mot'))) continue;
    const deficit = Math.max(0, (need[e] || 0) - (c.equip[e] || 0));
    weights[e] = 0.15 + deficit * EQUIP[e].cost / 2000;
  }
  weights.ftr = 0.35 * (isAtWar(c.tag) ? 1.4 : 1);
  if (hasUnlock(c, 'bmb')) weights.bmb = 0.08 + c.ai.personality.aggr * 0.1;
  if (hasUnlock(c, 'cas')) weights.cas = 0.1;
  const tot = Object.values(weights).reduce((a, b) => a + b, 0);
  if (Math.abs(assigned - mil) > 0.5 || G.rng() < 0.15) {
    const lines = [];
    let left = mil;
    const ent = Object.entries(weights).sort((a, b) => b[1] - a[1]);
    for (const [e, w] of ent) { const f = Math.min(left, Math.round(mil * w / tot)); if (f > 0) { const old = c.production.find(l => l.type === e); lines.push({ type: e, fac: f, eff: old ? old.eff : 0.15, prog: old?.prog || 0 }); left -= f; } }
    if (left > 0 && lines[0]) lines[0].fac += left;
    c.production = lines;
  }
  // ships
  c.shipQueue = c.shipQueue || [];
  if (c.dock >= 1 && c.shipQueue.length < Math.min(4, Math.ceil(c.dock / 6))) {
    const opts = [['dd', 4], ['ss', hasUnlock(c, 'ss') ? 2 : 0], ['cr', 1.5], ['bb', c.dock > 12 && G.state.era !== 2026 ? 0.6 : 0], ['cv', hasUnlock(c, 'cv') && c.dock > 10 ? 0.6 : 0]];
    const pick = weightedPick(G.rng, opts, o => o[1]);
    if (pick) c.shipQueue.push({ type: pick[0], prog: 0 });
  }
}
export function aiResearch(c) {
  const slots = researchSlots(c);
  if (c.research.length >= slots) return;
  const av = availableTechs(c);
  if (!av.length) return;
  const year = yearOf(G.state.day);
  const p = c.ai.personality;
  const war = isAtWar(c.tag);
  while (c.research.length < slots) {
    const pick = weightedPick(G.rng, av.filter(t => !c.research.some(r => r.id === t.id)), t => {
      let w = 1 / (1 + Math.max(0, t.year - year) * 0.6) * (1 + Math.max(0, year - t.year) * 0.05);
      if (['industry', 'computing', 'energy'].includes(t.cat)) w *= 1.2 * p.industry + 0.3;
      if (['land', 'air'].includes(t.cat)) w *= war ? 1.8 : 0.6 + p.aggr;
      if (t.cat === 'naval') w *= p.navy;
      if (['medicine', 'agriculture'].includes(t.cat)) w *= 0.7 + p.science * 0.5;
      if (t.cat === 'space') w *= year > 1945 ? 0.6 + p.science : 0.2;
      if (c.rbonus[t.cat]) w *= 2.5;
      return w;
    });
    if (!pick || startResearch(c, pick.id)) break;
  }
}
function aiRecruit(c) {
  const divs = divisionsOf(c.tag).length + (c.training?.length || 0);
  const war = isAtWar(c.tag);
  const base = Math.max(1, (c.corePop || c.pop) / (G.state.era === 2026 ? 6e6 : 1.2e6) * (0.08 + c.ai.personality.aggr * (c.gov === 'fascist' || c.gov === 'communist' ? 0.9 : 0.5)) * (c.gov === 'democratic' && !war ? 0.7 : 1));
  let target = base * (war ? 1.8 : G.state.tension > 0.5 ? 1.25 : 1);
  for (const e of enemiesOf(c.tag)) target = Math.max(target, divisionsOf(e).length * 0.7 * Math.min(1, c.pop / Math.max(1, C(e).pop) * 1.5));
  target = Math.min(target, c.pop * 0.03 / 12000 + 2);
  if (divs >= target) return;
  const tpls = c.templates.length ? c.templates : (c.templates = defaultTemplates(c));
  const best = tpls.find(t => t.icon === (hasUnlock(c, 'mech') && G.rng() < 0.4 ? 'mech' : hasUnlock(c, 'arm') && G.rng() < 0.15 ? 'arm' : 'inf')) || tpls[0];
  const pid = c.capital >= 0 && G.state.prov.ctrl[c.capital] === c.idx ? c.capital : owned(c.tag).find(p => G.state.prov.ctrl[p] === c.idx);
  if (pid == null) return;
  const n = Math.min(4, Math.ceil(target - divs));
  recruit(c, best.id, pid, n);
}

// --------------------------------------------------------------------------------------- diplomacy
function strength(t) { return militaryStrength(C(t)).total + C(t).gdp / 4e9; }
function aiDiplomacy(c) {
  const st = G.state;
  const p = c.ai.personality;
  const nbs = neighborTags(c.tag);
  // rivals: hostile neighbours and those with claims on us
  const rivals = new Set();
  for (const t of nbs) { const o = opinion(c.tag, t); if (o < -25) rivals.add(t); if (C(t).claimProvs?.some(q => st.prov.owner[q] === c.idx)) rivals.add(t); }
  for (const t of st.tags) { const o = C(t); if (o.alive && c.claimProvs.some(q => st.prov.owner[q] === o.idx)) rivals.add(t); }
  c.ai.rivals = [...rivals].filter(t => C(t)?.alive && !allied(c.tag, t)).slice(0, 5);
  if (c.overlord) return;
  // improve relations with a friendly major
  if (c.pp > 120) {
    const friends = st.tags.filter(t => C(t).alive && t !== c.tag && !c.ai.rivals.includes(t) && opinion(c.tag, t) > 0 && C(t).gdp > c.gdp * 0.5).sort((a, b) => C(b).gdp - C(a).gdp);
    if (friends[0] && G.rng() < 0.4) act('improve', c.tag, friends[0]);
  }
  // trade agreements
  if (c.pp > 60 && G.rng() < 0.3) {
    const cand = st.tags.filter(t => C(t).alive && t !== c.tag && !treaty('trade', c.tag, t) && !atWar(c.tag, t) && opinion(t, c.tag) > 5).sort((a, b) => C(b).gdp - C(a).gdp)[0];
    if (cand && cand !== st.player) act('trade', c.tag, cand);
  }
  // seek protection when a strong rival looms
  const threat = c.ai.rivals.find(r => strength(r) > strength(c.tag) * 1.6 && neighborTags(c.tag).includes(r));
  if (threat && !c.faction && c.pp > 40 && st.tension > 0.35 && c.pop > 1e6 && G.rng() < 0.3) {
    const fs = st.factions.filter(f => f.type === 'military' && !f.members.includes(threat) && f.leader !== threat && !incompatible(C(f.leader).gov, c.gov) && !atWar(f.leader, c.tag) && (C(f.leader).ai?.rivals || []).includes(threat));
    const f = fs.sort((a, b) => strength(b.leader) - strength(a.leader))[0];
    if (f && f.leader !== st.player) act('join', c.tag, f.leader, { faction: f });
  }
  // great powers invite friends into their faction / guarantee small democracies
  const fac = c.faction ? st.factions.find(f => f.id === c.faction) : null;
  if (fac && fac.leader === c.tag && c.pp > 80 && G.rng() < 0.08 && st.tension > 0.4) {
    const cand = st.tags.filter(t => C(t).alive && !C(t).faction && !C(t).overlord && t !== st.player && C(t).pop > 2e6 && !incompatible(C(t).gov, c.gov) && opinion(t, c.tag) > 25 && !atWar(t, c.tag) && (C(t).ai?.rivals || []).some(r => c.ai.rivals.includes(r))).sort((a, b) => opinion(b, c.tag) - opinion(a, c.tag))[0];
    if (cand) act('invite', c.tag, cand, { faction: fac });
  }
  if (c.gov === 'democratic' && st.tension > 0.35 && c.gdp > (st.worldGdp || 1) * 0.04 && c.pp > 50 && G.rng() < 0.25) {
    const cand = st.tags.filter(t => C(t).alive && t !== c.tag && C(t).gov === 'democratic' && !treaty('guarantee', c.tag, t) && C(t).ai?.rivals?.some(r => C(r).gov !== 'democratic' && strength(r) > strength(t) * 2)).slice(0, 1)[0];
    if (cand) act('guarantee', c.tag, cand);
  }
  // sanctions against aggressors
  const worldGdp = st.worldGdp || st.tags.reduce((t, x) => t + (C(x).alive ? C(x).gdp : 0), 0);
  if (c.gov === 'democratic' && c.gdp > worldGdp * 0.02 && c.pp > 30) {
    for (const w of st.wars) {
      const agg = w.leaderA;
      if (w.civil || agg === c.tag || allied(agg, c.tag) || treaty('sanction', c.tag, agg) || st.day - w.start > 120 || C(agg)?.gdp < worldGdp * 0.01) continue;
      if (C(agg)?.gov !== 'democratic' && G.rng() < 0.3) { act('sanction', c.tag, agg); break; }
    }
  }
  // expansion: justify and declare wars on weaker rivals
  if (isAtWar(c.tag)) { aiPeaceCheck(c); return; }
  const aggressive = (p.aggr > 0.45 || p.expand > 0.55) && (['fascist', 'communist'].includes(c.gov) || st.tension > 0.35 || p.aggr > 0.7);
  if (!aggressive) return;
  if (c.gov === 'democratic' && st.tension < 0.6) return;
  for (const j of st.justifications) {
    if (j.by !== c.tag || j.done > st.day || !C(j.target)?.alive) continue;
    const ratio = strength(c.tag) / Math.max(1, j.force ? strength(j.target) : coalitionStrength(j.target));
    if (ratio > (j.force ? 1.1 : 1.35 + (1 - p.aggr)) && !canDeclareWar(c.tag, j.target)) { declareWar(c.tag, j.target, { goal: { type: j.goal } }); return; }
  }
  const histEra = st.era < 2000 && yearOf(st.day) < 1941 && c.gov !== 'fascist';
  if (c.pp > 80 && G.rng() < 0.04 * p.aggr && !histEra && !st.justifications.some(j => j.by === c.tag)) {
    const targets = nbs.filter(t => C(t).alive && !allied(c.tag, t) && !treaty('nap', c.tag, t) && !treaty('truce', c.tag, t) && t !== st.player || (t === st.player && p.aggr > 0.6));
    const best = targets.map(t => ({ t, r: strength(c.tag) / Math.max(1, coalitionStrength(t)), claims: c.claimProvs.some(q => st.prov.owner[q] === C(t).idx) }))
      .filter(x => x.r > (x.claims ? 1.8 : 3) && (x.claims || p.expand > 0.7)).sort((a, b) => (b.claims - a.claims) || (b.r - a.r))[0];
    if (best && !canAct('justify', c.tag, best.t)) act('justify', c.tag, best.t, { goal: best.claims ? 'claims' : 'conquest' });
  }
}
function coalitionStrength(t) {
  let s = strength(t);
  const f = factionOf(t);
  if (f && f.type === 'military') for (const m of f.members) if (m !== t) s += strength(m) * 0.6;
  for (const tr of G.state.treaties) if ((tr.type === 'guarantee' && tr.b === t) || (tr.type === 'alliance' && (tr.a === t || tr.b === t))) { const o = tr.a === t ? tr.b : tr.a; if (C(o)?.alive) s += strength(o) * 0.5; }
  return s;
}
function aiPeaceCheck(c) {
  for (const w of warsOf(c.tag)) {
    const side = sideOf(w, c.tag);
    const leader = side === 'attackers' ? w.leaderA : w.leaderD;
    if (leader !== c.tag) continue;
    const s = warScore(w, side);
    if (s < -0.25 && w.exhaustion[side] > 0.4 && G.rng() < 0.15) proposePeace(w, c.tag, 'white');
  }
}

// --------------------------------------------------------------------------------------- military operations
export function aiMilitary(c) {
  if (!c.alive || c.tag === G.state.player && !G.state.autoPlayer) return;
  const st = G.state, pr = st.prov, W = G.world.provinces;
  const divs = divisionsOf(c.tag);
  if (!divs.length) return;
  const enemies = new Set(enemiesOf(c.tag));
  const friendly = t => t === c.tag || allied(t, c.tag);
  const myIdx = c.idx;
  if (!enemies.size) { if (st.day % 20 === c.idx % 20) peacetimeDeploy(c, divs); return; }
  // front analysis
  const enemyStr = new Map(), ourStr = new Map();
  for (const id in st.divisions) {
    const d = st.divisions[id]; const s = divStats(d); const v = (s.soft + s.def * 0.4) * d.str * (0.3 + d.org);
    if (enemies.has(d.tag)) enemyStr.set(d.prov, (enemyStr.get(d.prov) || 0) + v);
    else if (friendly(d.tag)) ourStr.set(d.prov, (ourStr.get(d.prov) || 0) + v);
  }
  const frontOurs = new Map(); // our province -> list of adjacent enemy provinces
  for (const p of controlled(c.tag)) {
    const adj = W[p].adj.filter(n => { const ct = tagAt(pr.ctrl[n]); return ct && enemies.has(ct); });
    if (adj.length) frontOurs.set(p, adj);
  }
  // if there is no land front, consider a naval invasion
  if (!frontOurs.size) { navalInvasion(c, divs, enemies); return; }
  const idle = divs.filter(d => d.state === 'idle' && d.org > 0.35 && !st.battles[d.prov]);
  let orders = 0;
  for (const d of idle) {
    if (orders > 40) break;
    const s = divStats(d);
    const myV = (s.soft + s.def * 0.4) * d.str * (0.3 + d.org);
    if (frontOurs.has(d.prov)) {
      // attack an adjacent enemy province if we have local superiority
      let best = -1, br = 0;
      for (const e of frontOurs.get(d.prov)) {
        const es = enemyStr.get(e) || 0;
        const local = (ourStr.get(d.prov) || myV) * 0.9;
        const terr = { mountain: 0.6, hills: 0.8, jungle: 0.75, urban: 0.75, forest: 0.85 }[W[e].terrain] || 1;
        const r = es <= 0 ? 99 : local * terr / es * (1 - pr.fort[e] * 0.1);
        const value = r + (e === C(tagAt(pr.ctrl[e]))?.capital ? 0.5 : 0) + Math.sqrt(pr.pop[e] / 1e6) * 0.1;
        if (r > (es <= 0 ? 0 : 1.25 + (0.5 - c.ai.personality.aggr) * 0.6) && value > br) { br = value; best = e; }
      }
      const defendersHere = divsAt(d.prov).filter(x => x.tag === c.tag).length;
      const threat = (frontOurs.get(d.prov).reduce((t, e) => t + (enemyStr.get(e) || 0), 0));
      if (best >= 0 && (defendersHere > 1 || threat < myV * 0.5 || br > 5)) { if (orderMove(d, best, { sea: false })) orders++; }
      continue;
    }
    // move towards the neediest front province
    let target = -1, bn = -Infinity;
    for (const [p, adj] of frontOurs) {
      const threat = adj.reduce((t, e) => t + (enemyStr.get(e) || 0), 0) + adj.length * 30;
      const have = ourStr.get(p) || 0;
      const dist = gcDist(W[p].lon, W[p].lat, W[d.prov].lon, W[d.prov].lat);
      const need = (threat - have) / (1 + dist / 600) + (p === c.capital ? 200 : 0);
      if (need > bn) { bn = need; target = p; }
    }
    if (target >= 0 && orderMove(d, target, { sea: true })) { orders++; ourStr.set(target, (ourStr.get(target) || 0) + myV); }
  }
  aiFleets(c, enemies);
  aiAir(c, enemies, frontOurs, enemyStr);
}
function peacetimeDeploy(c, divs) {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  const border = [];
  for (const p of controlled(c.tag)) {
    let w = 0;
    for (const n of W[p].adj) { const o = tagAt(pr.ctrl[n]); if (o && o !== c.tag) w += c.ai.rivals.includes(o) ? 5 : allied(o, c.tag) ? 0 : 1; }
    if (w > 0) border.push([p, w]);
  }
  if (!border.length) return;
  const tot = border.reduce((t, b) => t + b[1], 0);
  let k = 0;
  for (const d of divs) {
    if (d.state !== 'idle' || G.rng() > 0.2 || k > 8) continue;
    let r = G.rng() * tot, pick = border[0][0];
    for (const [p, w] of border) { r -= w; if (r <= 0) { pick = p; break; } }
    if (pick !== d.prov && orderMove(d, pick, { sea: true })) k++;
  }
}
function navalInvasion(c, divs, enemies) {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  const idle = divs.filter(d => d.state === 'idle' && d.org > 0.6 && W[d.prov].coastal);
  if (idle.length < 3 || G.rng() > 0.05) {
    // gather divisions at a port first
    const port = owned(c.tag).filter(p => pr.port[p] > 0 && pr.ctrl[p] === c.idx).sort((a, b) => pr.port[b] - pr.port[a])[0];
    if (port != null) for (const d of divs.filter(d => d.state === 'idle' && d.prov !== port).slice(0, 6)) orderMove(d, port, { sea: true });
    return;
  }
  const targets = [];
  for (const e of enemies) for (const p of controlled(e)) if (W[p].coastal) targets.push(p);
  if (!targets.length) return;
  targets.sort((a, b) => divsAt(a).length - divsAt(b).length || pr.pop[b] - pr.pop[a]);
  const t = targets[0];
  for (const d of idle.slice(0, 8)) orderMove(d, t, { sea: true });
}
function aiFleets(c, enemies) {
  const st = G.state, Z = G.world.seaZones, W = G.world.provinces;
  const hz = homeZone(c);
  for (const id in st.fleets) {
    const f = st.fleets[id]; if (f.tag !== c.tag || f.path?.length) continue;
    const p = fleetPower(f);
    if (f.hp < 0.5) { if (hz >= 0 && f.zone !== hz) orderFleet(f, hz); continue; }
    // enemy coastal zones
    const ez = new Set();
    for (const e of enemies) for (const q of owned(e)) if (st.prov.port[q] > 0) for (const z of W[q].seaZones) ez.add(z);
    if (!ez.size) continue;
    if ((f.ships.ss || 0) > (f.ships.dd || 0) + (f.ships.cr || 0)) f.mission = 'raid';
    // pick zone near home where enemy exists, else blockade
    let best = -1, bs = -Infinity;
    for (const z of ez) {
      let foe = 0; for (const fid in st.fleets) { const g = st.fleets[fid]; if (g.zone === z && enemies.has(g.tag)) foe += fleetPower(g).att; }
      const dist = gcDist(Z[z].lon, Z[z].lat, Z[f.zone].lon, Z[f.zone].lat);
      const s = (p.att > foe * 1.2 ? 100 : -100) - dist / 200;
      if (s > bs) { bs = s; best = z; }
    }
    if (best >= 0 && bs > -50 && best !== f.zone) orderFleet(f, best);
  }
}
function aiAir(c, enemies, frontOurs, enemyStr) {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  const fronts = [...frontOurs.keys()].sort((a, b) => frontOurs.get(b).reduce((t, e) => t + (enemyStr.get(e) || 0), 0) - frontOurs.get(a).reduce((t, e) => t + (enemyStr.get(e) || 0), 0));
  if (!fronts.length) return;
  for (const id in st.wings) {
    const w = st.wings[id]; if (w.tag !== c.tag) continue;
    if (st.day % 15 !== id % 15) continue;
    const base = owned(c.tag).filter(p => pr.ctrl[p] === c.idx && pr.air[p] > 0).sort((a, b) => gcDist(W[a].lon, W[a].lat, W[fronts[0]].lon, W[fronts[0]].lat) - gcDist(W[b].lon, W[b].lat, W[fronts[0]].lon, W[fronts[0]].lat))[0];
    if (base != null) w.base = base;
    if (w.type === 'ftr') { w.mission = 'superiority'; w.target = fronts[0]; }
    else if (w.type === 'cas') { w.mission = 'cas'; w.target = fronts[Math.min(fronts.length - 1, 1)]; }
    else if (w.type === 'bmb') {
      let best = -1, bs = 0;
      for (const e of enemies) for (const p of controlled(e)) { const d = gcDist(W[w.base].lon, W[w.base].lat, W[p].lon, W[p].lat); if (d > 1600) continue; const s = pr.civ[p] + pr.mil[p] * 1.5; if (s > bs) { bs = s; best = p; } }
      if (best >= 0) { w.mission = 'strat'; w.target = best; }
    }
  }
}
