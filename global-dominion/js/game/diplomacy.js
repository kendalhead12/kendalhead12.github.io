// Global Dominion — diplomacy: opinions, treaties (alliances, NAPs, trade, guarantees, access, sanctions),
// factions & international organisations, territorial exchanges, puppets, and AI acceptance logic.
import { G, C, owned, controlled, news, archive, atWar, isAtWar, treaty, factionOf, orgsOf, warsOf, allied, tagAt, setOwner, subjectsOf, enemiesOf, provName, idxOf } from './core.js';
import { clamp, fmtMoney, hsl, rgbToHex, hashStr } from '../util.js';
import { incompatible, releaseNation, changeGovernment } from './politics.js';
import { militaryStrength } from './military.js';
import { declareWar, canDeclareWar, joinWar } from './war.js';

// ------------------------------------------------------------------------------------------ opinions
const opCache = { day: -1, m: new Map(), mods: null };
export function resetOpinionCache() { opCache.day = -1; }
export function addOpinion(a, b, v, reason, decay = 1, cap = 100) {
  const st = G.state;
  opCache.day = -1;
  let m = st.opinions.find(o => o.a === a && o.b === b && o.reason === reason);
  if (m) m.v = clamp(m.v + v, -cap, cap); else st.opinions.push({ a, b, v, reason, decay });
}
export function opinionMonth() {
  const st = G.state;
  opCache.day = -1;
  for (const o of st.opinions) { if (o.v > 0) o.v = Math.max(0, o.v - o.decay); else o.v = Math.min(0, o.v + o.decay); }
  st.opinions = st.opinions.filter(o => Math.abs(o.v) > 0.5);
}
// opinion of a towards b, with breakdown
export function opinion(a, b, breakdown = false) {
  if (!breakdown) {
    if (opCache.day !== G.state.day) { opCache.day = G.state.day; opCache.m.clear(); opCache.mods = null; }
    const k = a + '|' + b;
    let v = opCache.m.get(k);
    if (v === undefined) { v = opinionFull(a, b, false); opCache.m.set(k, v); }
    return v;
  }
  return opinionFull(a, b, true);
}
function modsFor(a, b) {
  if (!opCache.mods) { opCache.mods = new Map(); for (const o of G.state.opinions) { const k = o.a + '|' + o.b; let l = opCache.mods.get(k); if (!l) opCache.mods.set(k, l = []); l.push(o); } }
  return opCache.mods.get(a + '|' + b) || [];
}
function opinionFull(a, b, breakdown) {
  const ca = C(a), cb = C(b);
  if (!ca || !cb) return breakdown ? { v: 0, parts: [] } : 0;
  const parts = [];
  const add = (v, t) => { if (v) parts.push([t, v]); };
  if (ca.gov === cb.gov) add(15, 'Same government type'); else if (incompatible(ca.gov, cb.gov)) add(-25, 'Ideological enemies');
  if (ca.faction && ca.faction === cb.faction) add(35, 'Same faction');
  const so = orgsOf(a).filter(o => o.members.includes(b) && o.type !== 'military').length;
  if (so) add(Math.min(20, so * 7), 'Shared international organisations');
  if (treaty('alliance', a, b)) add(30, 'Alliance');
  if (treaty('nap', a, b)) add(10, 'Non-aggression pact');
  if (treaty('trade', a, b)) add(10, 'Trade agreement');
  if (treaty('guarantee', b, a)) add(15, 'Guarantees our independence');
  if (ca.overlord === b || cb.overlord === a) add(25, 'Overlord / subject');
  if (atWar(a, b)) add(-100, 'At war');
  if (treaty('sanction', b, a)) add(-30, 'Sanctions against us');
  if (treaty('sanction', a, b)) add(-10, 'We sanction them');
  const claimsOnUs = cb.claimProvs?.some(p => G.state.prov.owner[p] === ca.idx);
  if (claimsOnUs) add(-25, 'Claims on our territory');
  if (ca.ai?.rivals?.includes(b)) add(-20, 'Rival');
  if (neighbors(a, b)) add(-4, 'Border tensions');
  if (ca.sr && ca.sr === cb.sr) add(4, 'Regional affinity');
  for (const o of modsFor(a, b)) add(Math.round(o.v), o.reason);
  const v = clamp(parts.reduce((t, p) => t + p[1], 0), -200, 200);
  return breakdown ? { v, parts } : v;
}
const nbCache = new Map();
export function neighbors(a, b) {
  const k = a < b ? a + b : b + a;
  const key = k + ':' + G.state.day;
  if (nbCache.has(key)) return nbCache.get(key);
  const W = G.world.provinces, pr = G.state.prov, ib = idxOf(b);
  let r = false;
  for (const p of owned(a)) { for (const n of W[p].nb) if (pr.owner[n] === ib) { r = true; break; } if (r) break; }
  if (nbCache.size > 5000) nbCache.clear();
  nbCache.set(key, r);
  return r;
}
export function neighborTags(a) {
  const W = G.world.provinces, pr = G.state.prov, ia = idxOf(a), out = new Set();
  for (const p of owned(a)) for (const n of W[p].adj) { const o = pr.owner[n]; if (o >= 0 && o !== ia) out.add(G.state.tags[o]); }
  return [...out];
}

// ------------------------------------------------------------------------------------------ treaties
export function addTreaty(type, a, b, opts = {}) {
  if (treaty(type, a, b)) return;
  G.state.treaties.push({ type, a, b, dir: ['guarantee', 'sanction', 'access'].includes(type), start: G.state.day, until: opts.until || 0 });
}
export function removeTreaty(type, a, b) {
  G.state.treaties = G.state.treaties.filter(t => !(t.type === type && ((t.a === a && t.b === b) || (!t.dir && t.a === b && t.b === a))));
}
export function treatiesOf(tag) { return G.state.treaties.filter(t => t.a === tag || t.b === tag); }

// ------------------------------------------------------------------------------------------ factions & organisations
export const ORG_TYPES = {
  military: { name: 'Military Alliance', desc: 'Members defend each other and fight wars together.' },
  'military-pact': { name: 'Defensive Pact', desc: 'Members come to each other\'s aid if attacked.' },
  economic: { name: 'Economic Union', desc: 'Trade bonus for every member (+1.2% GDP and more with size).' },
  research: { name: 'Research Consortium', desc: 'Members share research: +4% research speed per member (max +20%).' },
  political: { name: 'Political Organisation', desc: 'Diplomatic forum: +opinion between members and cheaper diplomacy.' },
};
export function createFaction(name, type, leader, members = [], color) {
  const st = G.state;
  const f = { id: st.nextId++, name, type, leader, members: [...new Set([leader, ...members])].filter(t => C(t)?.alive), color: color || rgbToHex(hsl(hashStr(name) % 360, 0.45, 0.48)), founded: st.day };
  st.factions.push(f);
  if (type === 'military') for (const m of f.members) { const c = C(m); if (c.faction) leaveFaction(m, true); c.faction = f.id; }
  return f;
}
export function joinFaction(tag, f) {
  if (f.members.includes(tag)) return;
  if (f.type === 'military') { const c = C(tag); if (c.faction) leaveFaction(tag, true); c.faction = f.id; }
  f.members.push(tag);
  news(`${C(tag).name} joins the ${f.name}.`, { type: 'diplomacy', tags: [tag, f.leader] });
  archive('alliance', `${C(tag).name} joined the ${f.name}.`, [tag, f.leader]);
}
export function leaveFaction(tag, silent) {
  const c = C(tag);
  const f = G.state.factions.find(x => x.id === c.faction);
  if (!f) return;
  f.members = f.members.filter(t => t !== tag); c.faction = null;
  if (f.leader === tag) { f.leader = f.members.sort((a, b) => (C(b)?.gdp || 0) - (C(a)?.gdp || 0))[0] || null; }
  if (!f.members.length) G.state.factions = G.state.factions.filter(x => x !== f);
  if (!silent) news(`${c.name} leaves the ${f.name}.`, { type: 'diplomacy', tags: [tag] });
}
export function leaveOrg(tag, f) {
  if (f.type === 'military') return leaveFaction(tag);
  f.members = f.members.filter(t => t !== tag);
  if (f.leader === tag) f.leader = f.members[0] || null;
  if (!f.members.length) G.state.factions = G.state.factions.filter(x => x !== f);
}

// ------------------------------------------------------------------------------------------ init
export function initDiplomacy(scen) {
  const st = G.state;
  for (const f of scen.factions || []) createFaction(f.name, f.type, f.leader, f.members.filter(t => C(t)?.alive), f.color);
  for (const o of scen.orgs || []) {
    let members = o.members || [];
    if (o.all) members = st.tags.filter(t => C(t).alive && !C(t).overlord && !(o.exclude || []).includes(t));
    if (o.region) members = st.tags.filter(t => C(t).alive && (G.world.countries[t]?.ct === o.region));
    if (!C(o.leader)?.alive) continue;
    createFaction(o.name, o.type, o.leader, members.filter(t => C(t)?.alive));
  }
  for (const [ov, sub, type] of scen.subjects || []) {
    const s = C(sub); if (!s?.alive || !C(ov)?.alive) continue;
    s.overlord = ov; s.subjectType = type;
  }
  for (const [a, b] of scen.alliances || []) if (C(a)?.alive && C(b)?.alive) addTreaty('alliance', a, b);
  for (const [a, b] of scen.naps || []) if (C(a)?.alive && C(b)?.alive) addTreaty('nap', a, b);
  for (const [a, b] of scen.guarantees || []) if (C(a)?.alive && C(b)?.alive) addTreaty('guarantee', a, b);
  for (const w of scen.wars || []) {
    const A = w.attackers.filter(t => C(t)?.alive), D = w.defenders.filter(t => C(t)?.alive);
    if (A.length && D.length) declareWar(A[0], D[0], { name: w.name, silent: true, attackers: A, defenders: D, goal: { type: 'conquest' }, civil: /Civil War/.test(w.name), noCalls: true });
  }
  // trade agreements between friendly large economies at start
  const big = st.tags.filter(t => C(t).alive && C(t).gdp > 0).sort((a, b) => C(b).gdp - C(a).gdp).slice(0, 40);
  for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) {
    const a = big[i], b = big[j];
    if (!atWar(a, b) && opinion(a, b) > 20 && G.rng() < 0.35) addTreaty('trade', a, b);
  }
  // modern sanctions
  if (st.era === 2026) {
    for (const s of ['USA', 'GBR', 'DEU', 'FRA', 'ITA', 'CAN', 'JPN', 'AUS', 'POL', 'NLD', 'SWE']) { if (C(s)?.alive) { addTreaty('sanction', s, 'RUS'); if (C('IRN')?.alive) addTreaty('sanction', s, 'IRN'); if (C('PRK')?.alive) addTreaty('sanction', s, 'PRK'); } }
  }
  if (st.era === 1936 && C('ITA')?.alive) for (const s of ['GBR', 'FRA']) addTreaty('sanction', s, 'ITA');
}

// ------------------------------------------------------------------------------------------ diplomatic actions
export const ACTIONS = {
  improve: { name: 'Improve Relations', pp: 20, accept: false, desc: '+25 opinion (decays over ~2 years).' },
  aid: { name: 'Send Economic Aid', pp: 10, accept: false, desc: 'Give 1% of your GDP. +30 opinion, boosts their treasury.' },
  trade: { name: 'Propose Trade Agreement', pp: 15, accept: true, desc: '+0.8% GDP for both, +10 opinion.' },
  nap: { name: 'Propose Non-Aggression Pact', pp: 25, accept: true, desc: 'Neither side may attack without breaking the pact.' },
  access: { name: 'Request Military Access', pp: 20, accept: true, desc: 'Your units may move through their territory.' },
  alliance: { name: 'Propose Alliance', pp: 60, accept: true, desc: 'Defend each other in wars.' },
  guarantee: { name: 'Guarantee Independence', pp: 25, accept: false, desc: 'Promise to defend them if attacked.' },
  sanction: { name: 'Impose Sanctions', pp: 10, accept: false, desc: 'Cut trade with them. Hurts their economy (scaled by your GDP).' },
  lift: { name: 'Lift Sanctions', pp: 5, accept: false },
  invite: { name: 'Invite to Faction / Organisation', pp: 25, accept: true },
  join: { name: 'Request to Join Their Faction', pp: 25, accept: true },
  puppet: { name: 'Demand Vassalisation', pp: 80, accept: true, desc: 'They become your puppet without a war.' },
  cede: { name: 'Demand Territory', pp: 60, accept: true, desc: 'Demand provinces you claim. Refusal gives you a war goal.' },
  exchange: { name: 'Territorial Exchange / Purchase', pp: 30, accept: true },
  justify: { name: 'Justify War Goal', pp: 50, accept: false, desc: 'Fabricate a casus belli (takes time, raises world tension).' },
  war: { name: 'Declare War', pp: 0, accept: false },
  release: { name: 'Release Subject', pp: 10, accept: false },
  annex: { name: 'Integrate Subject', pp: 120, accept: false, desc: 'Annex a loyal puppet after 5+ years.' },
  breakTreaty: { name: 'Cancel Treaty', pp: 5, accept: false },
};
const relStrength = (a, b) => { const sa = militaryStrength(C(a)).total + C(a).gdp / 5e9, sb = militaryStrength(C(b)).total + C(b).gdp / 5e9; return sa / Math.max(1, sb); };

// AI evaluation: returns {score, reasons:[[text,value]]}
export function evaluate(action, from, to, params = {}) {
  const a = C(from), b = C(to);
  const R = [];
  const add = (v, t) => R.push([t, Math.round(v)]);
  const op = opinion(to, from);
  add(op * 0.5, `Opinion of ${a.name}`);
  switch (action) {
    case 'trade':
      add(15, 'Mutual economic benefit');
      if (b.laws.trade === 'closed') add(-40, 'Closed economy');
      if (treaty('sanction', to, from) || treaty('sanction', from, to)) add(-60, 'Sanctions in place');
      break;
    case 'nap': {
      const rs = relStrength(from, to);
      add(rs > 1.5 ? 20 : 5, rs > 1.5 ? 'They fear our strength' : 'Peace on the border');
      if (b.ai?.targets?.includes(from)) add(-50, 'They have plans against us');
      if (isAtWar(to)) add(10, 'They want a safe border');
      break;
    }
    case 'access':
      add(-15, 'Sovereignty concerns');
      if (allied(from, to)) add(40, 'Allies');
      if (enemiesOf(from).some(e => enemiesOf(to).includes(e))) add(25, 'Common enemy');
      break;
    case 'alliance': {
      add(-25, 'Reluctance to be dragged into wars');
      if (incompatible(a.gov, b.gov)) add(-40, 'Ideological differences');
      else if (a.gov === b.gov) add(15, 'Same ideology');
      const common = (a.ai?.rivals || []).filter(r => (b.ai?.rivals || []).includes(r)).length;
      if (common) add(25 * common, 'Common rivals');
      if (isAtWar(from)) add(-30, `${a.name} is at war`);
      if (b.faction) add(-30, 'Already in a faction');
      if (relStrength(from, to) > 2) add(15, 'A strong ally');
      break;
    }
    case 'invite': {
      const f = params.faction;
      add(-20, 'Commitments of membership');
      if (f.type === 'military') {
        add(-25, 'Entanglement in foreign wars');
        if (incompatible(C(f.leader).gov, b.gov)) add(-50, 'Ideology of the leader');
        else if (C(f.leader).gov === b.gov) add(10, 'Same ideology as the leader');
        if (b.faction) add(-60, 'Already in a military faction');
        if (isAtWar(f.leader)) add(-25, 'Faction is at war');
        add(Math.min(15, relStrength(f.leader, to) * 3), 'Strength of the faction');
        const threat = (b.ai?.rivals || []).some(r => !f.members.includes(r) && relStrength(r, to) > 1.5);
        if (threat) add(30, 'Protection from rivals');
        const far = G.world.countries[f.leader]?.ct !== G.world.countries[to]?.ct && !(b.ai?.rivals || []).length;
        if (far) add(-25, 'Distant concerns');
        if (b.pop < 1e6) add(-30, 'Too small to matter');
      } else if (f.type === 'economic') add(25, 'Economic benefit');
      else if (f.type === 'research') add(25, 'Shared science');
      else add(20, 'Diplomatic prestige');
      break;
    }
    case 'join': {
      const f = params.faction;
      add(-25, 'New obligations');
      if (a.pop < 1e6) add(-25, 'Too small to matter');
      if (f.type === 'military' && incompatible(a.gov, b.gov)) add(-50, 'Ideological differences');
      add(Math.min(25, relStrength(from, to) * 15), 'What they bring');
      if (isAtWar(from)) add(-25, 'They are at war');
      break;
    }
    case 'puppet': case 'cede': {
      const rs = relStrength(from, to);
      add(rs > 5 ? 30 : rs > 3 ? 0 : -60, rs > 3 ? 'Overwhelming strength' : 'We can resist');
      const guarantors = G.state.treaties.filter(t => t.type === 'guarantee' && t.b === to).map(t => t.a);
      const fac = factionOf(to);
      if (guarantors.length) add(-40, 'Guaranteed by ' + guarantors.map(g => C(g).name).join(', '));
      if (fac && fac.type === 'military') add(-60, `Member of the ${fac.name}`);
      add(action === 'puppet' ? -50 : -20, action === 'puppet' ? 'Loss of sovereignty' : 'Loss of territory');
      if (action === 'cede') { const n = (params.provs || []).length, tot = owned(to).length; add(-80 * n / Math.max(1, tot), 'Share of our land'); }
      if (G.state.tension > 0.5) add(-10, 'World is at the brink');
      break;
    }
    case 'exchange': {
      // value of what they get vs what they give
      const val = ps => ps.reduce((t, p) => t + 1 + G.state.prov.pop[p] / 1e6 + G.state.prov.civ[p] + G.state.prov.mil[p], 0);
      const give = val(params.ask || []), get = val(params.offer || []) + (params.money || 0) / Math.max(1, b.gdp) * 60;
      add((get - give * 1.4) * 8, 'Value of the deal');
      if ((params.ask || []).some(p => G.state.prov.cores[p]?.includes(to))) add(-35, 'Core territory');
      if ((params.ask || []).includes(b.capital)) add(-500, 'Our capital!');
      break;
    }
  }
  const score = R.reduce((t, r) => t + r[1], 0);
  return { score, reasons: R, accept: score > 0 };
}

export function canAct(action, from, to, params = {}) {
  const a = C(from), b = C(to);
  if (!a?.alive || !b?.alive) return 'Country does not exist';
  if (from === to) return 'Cannot target yourself';
  const A = ACTIONS[action];
  if (A && a.pp < A.pp) return `Needs ${A.pp} political power`;
  if (a.overlord && ['alliance', 'war', 'justify', 'puppet', 'cede', 'invite', 'guarantee'].includes(action)) return 'Subjects cannot do this';
  switch (action) {
    case 'trade': if (treaty('trade', from, to)) return 'Already trading'; if (atWar(from, to)) return 'At war'; break;
    case 'nap': if (treaty('nap', from, to)) return 'Pact already exists'; if (atWar(from, to)) return 'At war'; break;
    case 'access': if (treaty('access', to, from) || allied(from, to)) return 'Already have access'; break;
    case 'alliance': if (treaty('alliance', from, to)) return 'Already allied'; if (atWar(from, to)) return 'At war'; break;
    case 'guarantee': if (treaty('guarantee', from, to)) return 'Already guaranteed'; if (atWar(from, to)) return 'At war'; break;
    case 'sanction': if (treaty('sanction', from, to)) return 'Already sanctioned'; break;
    case 'lift': if (!treaty('sanction', from, to)) return 'No sanctions'; break;
    case 'puppet': if (b.overlord) return 'Already a subject'; if (atWar(from, to)) return 'At war — win the war instead'; break;
    case 'cede': if (!(params.provs || []).length) return 'Select claimed provinces first'; break;
    case 'justify': if (atWar(from, to)) return 'Already at war'; if (G.state.justifications.some(j => j.by === from && j.target === to)) return 'Already justifying'; if (allied(from, to)) return 'Cannot justify against allies'; if (a.gov === 'democratic' && G.state.tension < 0.5 && !treaty('sanction', from, to)) return 'Democracies need world tension ≥ 50%'; break;
    case 'war': return canDeclareWar(from, to);
    case 'release': if (b.overlord !== from) return 'Not your subject'; break;
    case 'annex': if (b.overlord !== from) return 'Not your subject'; if (opinion(to, from) < 40) return 'Their opinion of you must be ≥ 40'; break;
  }
  return null;
}

// Perform an action (from -> to). Returns {ok, msg}.
export function act(action, from, to, params = {}) {
  const err = canAct(action, from, to, params);
  if (err) return { ok: false, msg: err };
  const a = C(from), b = C(to), A = ACTIONS[action];
  const isPlayerTarget = to === G.state.player;
  if (A.accept && !isPlayerTarget) {
    const ev = evaluate(action, from, to, params);
    a.pp -= Math.round(A.pp * 0.3); // asking costs something even if refused
    if (!ev.accept) {
      if (action === 'cede') { addJustification(from, to, 'claims', 0); }
      addOpinion(from, to, -5, 'Rejected our proposal', 0.5, 20);
      return { ok: false, msg: `${b.name} refused (${ev.score}).`, ev };
    }
    a.pp -= Math.round(A.pp * 0.7);
  } else if (A.accept && isPlayerTarget) {
    G.bus.emit('playerEvent', { id: 'proposal', action, from, to, params });
    return { ok: true, msg: 'Proposal sent.' };
  } else a.pp -= A.pp;
  return { ok: true, msg: execute(action, from, to, params) };
}
export function execute(action, from, to, params = {}) {
  const a = C(from), b = C(to), st = G.state;
  switch (action) {
    case 'improve': addOpinion(to, from, 25, 'Improved relations', 1, 60); addOpinion(from, to, 10, 'Improved relations', 1, 60); return `Relations with ${b.name} improve.`;
    case 'aid': { const amt = a.gdp * 0.01; a.treasury -= amt; b.treasury += amt; addOpinion(to, from, 30, 'Economic aid', 1.5, 80); return `Sent ${fmtMoney(amt)} in aid to ${b.name}.`; }
    case 'trade': addTreaty('trade', from, to); news(`${a.name} and ${b.name} sign a trade agreement.`, { type: 'diplomacy', tags: [from, to] }); return 'Trade agreement signed.';
    case 'nap': addTreaty('nap', from, to); news(`${a.name} and ${b.name} sign a non-aggression pact.`, { type: 'diplomacy', tags: [from, to] }); archive('alliance', `${a.name} and ${b.name} signed a non-aggression pact.`, [from, to]); return 'Pact signed.';
    case 'access': addTreaty('access', to, from); return `${b.name} grants military access.`;
    case 'alliance': addTreaty('alliance', from, to); news(`${a.name} and ${b.name} form an alliance.`, { type: 'diplomacy', tags: [from, to], important: true }); archive('alliance', `${a.name} and ${b.name} formed a military alliance.`, [from, to]); return 'Alliance formed.';
    case 'guarantee': addTreaty('guarantee', from, to); addOpinion(to, from, 15, 'Guaranteed us', 0.3, 30); news(`${a.name} guarantees the independence of ${b.name}.`, { type: 'diplomacy', tags: [from, to] }); return 'Guarantee issued.';
    case 'sanction': addTreaty('sanction', from, to); removeTreaty('trade', from, to); st.tension = clamp(st.tension + 0.005, 0, 1); news(`${a.name} imposes economic sanctions on ${b.name}.`, { type: 'diplomacy', tags: [from, to] }); if (a.gdp > (st.worldGdp || 1) * 0.03 || from === st.player || to === st.player) archive('crisis', `${a.name} imposed economic sanctions on ${b.name}.`, [from, to]); return 'Sanctions imposed.';
    case 'lift': removeTreaty('sanction', from, to); return 'Sanctions lifted.';
    case 'invite': joinFaction(to, params.faction); return `${b.name} joins the ${params.faction.name}.`;
    case 'join': joinFaction(from, params.faction); return `Joined the ${params.faction.name}.`;
    case 'puppet': b.overlord = from; b.subjectType = 'puppet'; if (b.faction) leaveFaction(to, true); news(`${b.name} submits to ${a.name} and becomes its puppet.`, { type: 'diplomacy', tags: [from, to], important: true }); archive('alliance', `${b.name} became a puppet state of ${a.name} under diplomatic pressure.`, [from, to]); st.tension = clamp(st.tension + 0.02, 0, 1); return 'They submit.';
    case 'cede': { const ps = params.provs || []; for (const p of ps) setOwner(p, from, { cause: 'treaty' }); news(`${b.name} cedes ${ps.length} province${ps.length > 1 ? 's' : ''} to ${a.name}.`, { type: 'diplomacy', tags: [from, to], important: true }); archive('border', `${b.name} ceded ${ps.map(provName).join(', ')} to ${a.name} under pressure.`, [from, to], { provs: ps }); st.tension = clamp(st.tension + 0.03, 0, 1); return 'Territory ceded.'; }
    case 'exchange': {
      for (const p of params.offer || []) setOwner(p, to, { cause: 'purchase' });
      for (const p of params.ask || []) setOwner(p, from, { cause: 'purchase' });
      if (params.money) { a.treasury -= params.money; b.treasury += params.money; }
      const txt = `${a.name} and ${b.name} agreed a territorial exchange: ${(params.ask || []).map(provName).join(', ') || 'nothing'} for ${(params.offer || []).map(provName).join(', ') || ''}${params.money ? ' ' + fmtMoney(params.money) : ''}.`;
      news(txt, { type: 'diplomacy', tags: [from, to], important: true }); archive('border', txt, [from, to], { peaceful: true }); return 'Exchange completed.';
    }
    case 'justify': addJustification(from, to, params.goal || 'conquest', a.gov === 'fascist' ? 60 : 110); addOpinion(to, from, -20, 'Justifying war against us', 0.5); return `Justifying a war goal against ${b.name}…`;
    case 'war': declareWar(from, to, { goal: params.goal }); return 'War declared!';
    case 'release': b.overlord = null; b.subjectType = null; addOpinion(to, from, 40, 'Granted independence', 0.5); news(`${a.name} grants full independence to ${b.name}.`, { type: 'diplomacy', tags: [from, to] }); archive('independence', `${b.name} was granted full independence by ${a.name}.`, [from, to]); return 'Subject released.';
    case 'annex': annexCountry(from, to, 'integration'); return `${b.name} integrated.`;
    case 'breakTreaty': removeTreaty(params.type, from, to); if (params.type === 'nap') { a.stab = clamp(a.stab - 0.1, 0, 1); addOpinion(to, from, -50, 'Broke a pact with us', 0.5); } if (params.type === 'alliance') addOpinion(to, from, -40, 'Abandoned our alliance', 0.5); return 'Treaty cancelled.';
  }
  return '';
}
export function addJustification(by, target, goal, days) {
  const st = G.state;
  st.justifications.push({ by, target, goal, start: st.day, done: st.day + days });
  st.tension = clamp(st.tension + 0.003 + (C(target)?.gdp || 0) / Math.max(1, st.worldGdp || 1) * 0.06, 0, 1);
  if (days > 0) news(`${C(by).name} is preparing a casus belli against ${C(target).name}.`, { type: 'diplomacy', tags: [by, target] });
}
export function hasWarGoal(by, target) {
  const st = G.state;
  if (st.justifications.some(j => j.by === by && j.target === target && j.done <= st.day)) return true;
  const c = C(by);
  return c.claimProvs?.some(p => st.prov.owner[p] === C(target).idx);
}
export function annexCountry(by, tag, how = 'annexation') {
  const a = C(by), b = C(tag);
  const ps = owned(tag);
  for (const p of ps) setOwner(p, by, { cause: how === 'integration' ? 'annex' : 'war' });
  for (const id in G.state.divisions) { const d = G.state.divisions[id]; if (d.tag === tag) { d.tag = by; d.army = null; } }
  G.cache.divVer = (G.cache.divVer || 0) + 1;
  for (const id in G.state.fleets) { const f = G.state.fleets[id]; if (f.tag === tag) f.tag = by; }
  for (const id in G.state.wings) { const w = G.state.wings[id]; if (w.tag === tag) w.tag = by; }
  killCountry(tag, `${b.name} was annexed by ${a.name}.`, by);
}
export function killCountry(tag, text, by) {
  const c = C(tag);
  if (!c?.alive) return;
  c.alive = false; c.died = G.state.day;
  for (const id in G.state.divisions) if (G.state.divisions[id].tag === tag) delete G.state.divisions[id];
  for (const id in G.state.fleets) if (G.state.fleets[id].tag === tag) delete G.state.fleets[id];
  for (const id in G.state.wings) if (G.state.wings[id].tag === tag) delete G.state.wings[id];
  if (c.faction) leaveFaction(tag, true);
  for (const f of [...G.state.factions]) if (f.members.includes(tag)) leaveOrg(tag, f);
  G.state.treaties = G.state.treaties.filter(t => t.a !== tag && t.b !== tag);
  for (const s of subjectsOf(tag)) { C(s).overlord = null; C(s).subjectType = null; }
  for (const w of G.state.wars) { w.attackers = w.attackers.filter(t => t !== tag); w.defenders = w.defenders.filter(t => t !== tag); }
  news(text, { type: 'politics', tags: [tag, by], important: true });
  archive('dissolution', text, [tag, by]);
  G.bus.emit('countryDied', c);
}
