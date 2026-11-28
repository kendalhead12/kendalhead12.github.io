// Global Dominion — effect engine shared by national focuses, events and decisions.
import { G, C, owned, controlled, addMod, clearModCache, news, archive, atWar, tagAt, idxOf, setOwner } from './core.js';
import { clamp, fmtMoney, fmtPct } from '../util.js';
import { IDEOLOGIES, IDEO_INFO } from '../data/countries.js';
import { TECH } from '../data/techs.js';
import { BUILDINGS } from '../data/rules.js';
import { buildingSlots, usedSlots, completeBuilding } from './economy.js';
import { changeGovernment, ideologyShares } from './politics.js';
import { grantTech } from './research.js';
import { addJustification, createFaction, joinFaction, addTreaty, addOpinion, annexCountry } from './diplomacy.js';
import { declareWar, canDeclareWar } from './war.js';
import { spawnDivision, tplOf } from './military.js';

// Best provinces of a country for a building type
export function bestProvinces(c, type, n) {
  const pr = G.state.prov, W = G.world.provinces;
  const b = BUILDINGS[type];
  const ids = owned(c.tag).filter(p => pr.ctrl[p] === c.idx && (!b.coastal || W[p].coastal));
  const score = p => {
    const core = pr.cores[p]?.includes(c.tag) ? 1 : 0.4;
    if (b.slot) return (buildingSlots(p) - usedSlots(p) > 0 ? 1 : 0) * pr.pop[p] * (0.3 + pr.urban[p]) * core;
    if (type === 'infra') return (10 - pr.infra[p]) * Math.sqrt(pr.pop[p]) * core;
    if (type === 'rail') return (5 - pr.rail[p]) * Math.sqrt(pr.pop[p]) * (1 + pr.civ[p] + pr.mil[p]) * core;
    if (type === 'farm') return (10 - pr.farm[p]) * W[p].fert * W[p].area * core;
    if (type === 'power') return (10 - pr.power[p]) * (1 + pr.civ[p] + pr.mil[p]) * core;
    return (b.max - pr[type][p]) * pr.pop[p] * core;
  };
  return ids.map(p => [p, score(p)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
}

// Apply an effect object to country c. Returns an array of human-readable lines.
export function applyFx(c, fx, ctx = {}) {
  const out = [];
  if (!fx) return out;
  const st = G.state;
  const say = s => out.push(s);
  if (fx.pp) { c.pp += fx.pp; say(`${fx.pp > 0 ? '+' : ''}${fx.pp} political power`); }
  if (fx.stab) { c.stab = clamp(c.stab + fx.stab, 0, 1); say(`${fx.stab > 0 ? '+' : ''}${Math.round(fx.stab * 100)}% stability`); }
  if (fx.ws) { c.ws = clamp(c.ws + fx.ws, 0, 1); c.wsBase = clamp((c.wsBase || 0.2) + fx.ws * 0.5, 0, 1); say(`${fx.ws > 0 ? '+' : ''}${Math.round(fx.ws * 100)}% war support`); }
  if (fx.approval) { c.approval = clamp(c.approval + fx.approval, 0, 1); say(`${fx.approval > 0 ? '+' : ''}${Math.round(fx.approval * 100)}% approval`); }
  if (fx.money) { const v = c.gdp * fx.money; c.treasury += v; say(`${v >= 0 ? '+' : ''}${fmtMoney(v)} treasury`); }
  if (fx.debt) { const v = c.gdp * fx.debt; c.debt = Math.max(0, c.debt + v); say(`${v >= 0 ? '+' : '-'}${fmtMoney(Math.abs(v))} national debt`); }
  if (fx.manpower) { const v = fx.manpower < 1 ? c.pop * fx.manpower : fx.manpower; c.manpower += v; say(`+${Math.round(v / 1000)}k manpower`); }
  if (fx.tension) { st.tension = clamp(st.tension + fx.tension, 0, 1); say(`${fx.tension > 0 ? '+' : ''}${Math.round(fx.tension * 100)}% world tension`); }
  if (fx.infl) { c.infl += fx.infl; say(`${fx.infl > 0 ? '+' : ''}${fmtPct(fx.infl)} inflation`); }
  if (fx.build) for (const type in fx.build) {
    const n = fx.build[type];
    const ps = bestProvinces(c, type, n * 2);
    let k = 0;
    for (let i = 0; i < n && ps.length; i++) { const p = ps[i % ps.length]; if (BUILDINGS[type].slot && usedSlots(p) >= buildingSlots(p)) continue; if (!BUILDINGS[type].slot && G.state.prov[type][p] >= BUILDINGS[type].max) continue; completeBuilding(c, type, p); k++; }
    if (k) say(`+${k} ${BUILDINGS[type].name}${k > 1 ? 's' : ''}`);
  }
  if (fx.infraAll) { let k = 0; for (const p of owned(c.tag)) if (G.state.prov.infra[p] < 10) { G.state.prov.infra[p] += fx.infraAll; k++; } say(`+${fx.infraAll} infrastructure in ${k} provinces`); }
  if (fx.railAll) { let k = 0; for (const p of owned(c.tag)) if (G.state.prov.rail[p] < 5 && G.state.prov.pop[p] > 3e5) { G.state.prov.rail[p]++; k++; } say(`Railways extended in ${k} provinces`); }
  if (fx.farmAll) { for (const p of owned(c.tag)) if (G.state.prov.farm[p] < 10) G.state.prov.farm[p]++; say('+1 agricultural development everywhere'); }
  if (fx.tech) for (const id of fx.tech) { if (TECH[id] && !c.techs[id]) { grantTech(c, id); say(`Technology: ${TECH[id].name}`); } }
  if (fx.rbonus) { c.rbonus[fx.rbonus.cat] = { b: fx.rbonus.b ?? 0.5, uses: fx.rbonus.uses ?? 1 }; say(`Research bonus: +${Math.round((fx.rbonus.b ?? 0.5) * 100)}% for ${fx.rbonus.cat}`); }
  if (fx.slots) { c.slots += fx.slots; say(`+${fx.slots} research slot`); }
  if (fx.mod) { addMod(c, fx.mod.name, fx.mod.fx, fx.mod.days); say(`Modifier: ${fx.mod.name}`); }
  if (fx.ideo) { for (const i in fx.ideo) { const p = c.parties.filter(x => x.ideo === i); if (p.length) p.forEach(x => x.pop += fx.ideo[i] / p.length); else c.parties.push({ name: IDEO_INFO[i].name + ' Party', ideo: i, pop: Math.max(0.02, fx.ideo[i]) }); say(`${fx.ideo[i] > 0 ? '+' : ''}${Math.round(fx.ideo[i] * 100)}% ${IDEO_INFO[i].name} support`); }
    let t = 0; for (const p of c.parties) { p.pop = Math.max(0.003, p.pop); t += p.pop; } for (const p of c.parties) p.pop /= t; }
  if (fx.drift) { c.ideoDrift = c.ideoDrift || []; c.ideoDrift.push({ ideo: fx.drift.ideo, amount: fx.drift.amount ?? 0.01, until: st.day + (fx.drift.days ?? 365) }); say(`${IDEO_INFO[fx.drift.ideo].name} gains support over time`); }
  if (fx.gov) { changeGovernment(c, fx.gov, fx.govHow || 'reform'); say(`Government: ${IDEO_INFO[fx.gov].name}`); }
  if (fx.laws) { for (const k in fx.laws) c.laws[k] = fx.laws[k]; clearModCache(c.tag); say('Laws changed'); }
  if (fx.claims) {
    for (const t of [].concat(fx.claims)) {
      const tc = C(t); if (!tc?.alive) continue;
      let n = 0; for (const p of owned(t)) { if (fx.claimNat && !fx.claimNat.includes(G.world.provinces[p].nat)) continue; if (!c.claimProvs.includes(p)) { c.claimProvs.push(p); n++; } }
      if (n) say(`Claims on ${n} provinces of ${tc.name}`);
    }
  }
  if (fx.claimNat && !fx.claims) {
    let n = 0;
    for (let p = 0; p < G.world.provinces.length; p++) if (fx.claimNat.includes(G.world.provinces[p].nat) && G.state.prov.owner[p] !== c.idx && !c.claimProvs.includes(p)) { c.claimProvs.push(p); n++; }
    if (n) say(`Claims on ${n} provinces`);
  }
  if (fx.cores) { let n = 0; for (const p of owned(c.tag)) { if (fx.cores === true || fx.cores.includes(G.world.provinces[p].nat)) { if (!G.state.prov.cores[p].includes(c.tag)) { G.state.prov.cores[p].push(c.tag); n++; } } } if (n) say(`Cores on ${n} provinces`); }
  if (fx.warGoal) for (const t of [].concat(fx.warGoal)) if (C(t)?.alive) { addJustification(c.tag, t, 'conquest', 0); const j = G.state.justifications[G.state.justifications.length - 1]; if (j) j.force = true; say(`War goal against ${C(t).name}`); }
  if (fx.war) for (const t of [].concat(fx.war)) if (C(t)?.alive && !atWar(c.tag, t) && (!canDeclareWar(c.tag, t) || G.state.sandbox)) { declareWar(c.tag, t, { goal: { type: 'conquest' } }); say(`War with ${C(t).name}`); }
  if (fx.faction) {
    const leader = fx.faction.leader === 'self' ? c.tag : fx.faction.leader;
    let f = G.state.factions.find(x => x.type === 'military' && (x.leader === leader || x.name === fx.faction.name));
    if (!f && leader === c.tag) { f = createFaction(fx.faction.name, 'military', c.tag, []); say(`Founded the ${f.name}`); archive('alliance', `${c.name} founded the ${f.name}.`, [c.tag]); }
    else if (f && !f.members.includes(c.tag)) { joinFaction(c.tag, f); say(`Joined the ${f.name}`); }
  }
  if (fx.org) { const f = createFaction(fx.org.name, fx.org.type, c.tag, fx.org.members || []); say(`Founded the ${f.name}`); archive('alliance', `${c.name} founded the ${f.name}.`, [c.tag, ...(fx.org.members || [])]); }
  if (fx.divisions) { const tpl = c.templates[0]; for (let i = 0; i < fx.divisions; i++) spawnDivision(c, tpl.id, c.capital); say(`+${fx.divisions} divisions`); }
  if (fx.equip) { for (const e in fx.equip) c.equip[e] = (c.equip[e] || 0) + fx.equip[e]; say('Equipment stockpiles increased'); }
  if (fx.opinion) for (const t in fx.opinion) { addOpinion(t, c.tag, fx.opinion[t], ctx.reason || 'Recent events', 0.5); }
  if (fx.opinionAll) for (const t of st.tags) if (C(t).alive && t !== c.tag) addOpinion(t, c.tag, fx.opinionAll, ctx.reason || 'Recent events', 0.5);
  if (fx.flag) { c.flags[fx.flag] = st.day; }
  if (fx.gflag) { st.flags[fx.gflag] = st.day; }
  if (fx.event) G.bus.emit('triggerEvent', { id: fx.event, tag: fx.eventTag || c.tag, from: c.tag });
  if (fx.annex) for (const t of [].concat(fx.annex)) if (C(t)?.alive) { annexCountry(c.tag, t, 'annexation'); say(`Annexed ${C(t).name}`); }
  if (fx.cede) { const { from, provs } = fx.cede; let n = 0; for (const p of provs) if (G.state.prov.owner[p] === idxOf(from)) { setOwner(p, c.tag, { cause: 'treaty' }); n++; } if (n) say(`Gained ${n} provinces`); }
  if (fx.gdp) { addMod(c, ctx.name || 'Economic program', { gdp: fx.gdp }, fx.gdpDays || 0); say(`${fx.gdp > 0 ? '+' : ''}${Math.round(fx.gdp * 100)}% GDP`); }
  if (fx.spend) { for (const k in fx.spend) c.spend[k] = clamp((c.spend[k] || 0) + fx.spend[k], 0, 0.3); }
  if (fx.custom) fx.custom(c, out);
  return out;
}
// short description of an effect object for tooltips (without applying it)
export function describeFx(fx) {
  if (!fx) return [];
  const d = [];
  const pct = v => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;
  if (fx.pp) d.push(`${fx.pp > 0 ? '+' : ''}${fx.pp} political power`);
  if (fx.stab) d.push(`${pct(fx.stab)} stability`);
  if (fx.ws) d.push(`${pct(fx.ws)} war support`);
  if (fx.approval) d.push(`${pct(fx.approval)} approval`);
  if (fx.money) d.push(`${pct(fx.money)} of GDP to treasury`);
  if (fx.debt) d.push(`${pct(fx.debt)} of GDP debt`);
  if (fx.manpower) d.push('+manpower');
  if (fx.tension) d.push(`${pct(fx.tension)} world tension`);
  if (fx.build) for (const t in fx.build) d.push(`+${fx.build[t]} ${BUILDINGS[t].name}`);
  if (fx.infraAll) d.push('+1 infrastructure in all provinces');
  if (fx.railAll) d.push('Railways in populous provinces');
  if (fx.farmAll) d.push('+1 agricultural development everywhere');
  if (fx.tech) d.push('Technology: ' + fx.tech.map(t => TECH[t]?.name).join(', '));
  if (fx.rbonus) d.push(`Research bonus for ${fx.rbonus.cat} (${pct(fx.rbonus.b ?? 0.5)})`);
  if (fx.slots) d.push(`+${fx.slots} research slot`);
  if (fx.mod) d.push(`${fx.mod.name}: ` + Object.entries(fx.mod.fx).map(([k, v]) => `${k} ${pct(v)}`).join(', ') + (fx.mod.days ? ` (${Math.round(fx.mod.days / 30)} months)` : ''));
  if (fx.ideo) for (const i in fx.ideo) d.push(`${pct(fx.ideo[i])} ${IDEO_INFO[i].name} support`);
  if (fx.drift) d.push(`${IDEO_INFO[fx.drift.ideo].name} support grows`);
  if (fx.gov) d.push(`Government becomes ${IDEO_INFO[fx.gov].name}`);
  if (fx.claims || fx.claimNat) d.push('Gain territorial claims');
  if (fx.warGoal) d.push('Gain a war goal');
  if (fx.war) d.push('Declare war');
  if (fx.faction) d.push(fx.faction.leader === 'self' ? `Found the ${fx.faction.name}` : 'Join a military faction');
  if (fx.org) d.push(`Found the ${fx.org.name}`);
  if (fx.divisions) d.push(`+${fx.divisions} divisions`);
  if (fx.annex) d.push('Annex a country');
  if (fx.gdp) d.push(`${pct(fx.gdp)} GDP`);
  if (fx.event) d.push('Triggers an event');
  if (fx.laws) d.push('Changes laws');
  if (fx.desc) d.push(fx.desc);
  return d;
}
