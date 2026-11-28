// Global Dominion — politics: ideologies & parties, elections, approval & stability, coups,
// government changes, civil wars, unrest and independence movements, laws and reforms.
import { G, C, owned, controlled, modSum, news, archive, atWar, isAtWar, warsOf, tagAt, idxOf, setOwner, clearModCache, enemiesOf, factionOf, allied, subjectsOf } from './core.js';
import { clamp, makeRng, mixRgb, hashStr, yearOf, fmtDate } from '../util.js';
import { IDEOLOGIES, IDEO_INFO, PARTY_NAMES, namePoolFor, genPersonName, colorFor, ADJ } from '../data/countries.js';
import { LAWS } from '../data/rules.js';
import { lawOpt } from './economy.js';

const DEFAULT_IDEO = {
  democratic: { democratic: 0.72, authoritarian: 0.08, communist: 0.08, fascist: 0.05, monarchy: 0.04, nonaligned: 0.03 },
  monarchy: { monarchy: 0.58, democratic: 0.2, authoritarian: 0.1, communist: 0.06, fascist: 0.04, nonaligned: 0.02 },
  communist: { communist: 0.78, democratic: 0.08, authoritarian: 0.06, fascist: 0.03, monarchy: 0.02, nonaligned: 0.03 },
  fascist: { fascist: 0.65, democratic: 0.1, authoritarian: 0.1, communist: 0.07, monarchy: 0.06, nonaligned: 0.02 },
  authoritarian: { authoritarian: 0.58, democratic: 0.2, communist: 0.08, fascist: 0.05, monarchy: 0.04, nonaligned: 0.05 },
  nonaligned: { nonaligned: 0.45, democratic: 0.25, authoritarian: 0.15, communist: 0.07, fascist: 0.04, monarchy: 0.04 },
};
const SPECIAL_NAMES = {
  SOV: { communist: 'Soviet Union', democratic: 'Russian Federation', monarchy: 'Russian Empire', fascist: 'Russian National State', authoritarian: 'Russian Republic', nonaligned: 'Russian Federation' },
  RUS: { communist: 'Soviet Union', monarchy: 'Russian Empire' },
  DEU: { fascist: 'German Reich', democratic: 'German Republic', monarchy: 'German Empire', communist: "German People's Republic", authoritarian: 'German State' },
  ITA: { fascist: 'Kingdom of Italy', democratic: 'Italian Republic', monarchy: 'Kingdom of Italy', communist: 'Italian Socialist Republic' },
  ESP: { fascist: 'Spanish State', democratic: 'Spanish Republic', monarchy: 'Kingdom of Spain', communist: "Spanish People's Republic" },
  JPN: { fascist: 'Empire of Japan', monarchy: 'Empire of Japan', democratic: 'Japan', communist: "People's Republic of Japan" },
  CHI: { authoritarian: 'Republic of China', democratic: 'Republic of China', communist: "People's Republic of China", monarchy: 'Chinese Empire' },
  CHN: { communist: "People's Republic of China", democratic: 'Republic of China', monarchy: 'Chinese Empire' },
  PRC: { communist: "People's Republic of China" },
  GBR: { communist: 'Union of British Socialist Republics', fascist: 'British State' },
  USA: { communist: 'American Union of Soviet States', fascist: 'American National State', monarchy: 'American Empire' },
  FRA: { monarchy: 'Kingdom of France', fascist: 'French State', communist: 'French Commune' },
  OTT: { democratic: 'Ottoman Republic' }, AUH: { democratic: 'Danubian Federation' },
};

export function govName(c, gov) {
  const sp = SPECIAL_NAMES[c.tag]?.[gov];
  if (sp) return sp;
  const base = c.baseName;
  const adj = c.adj;
  if (/Republic|Kingdom|Empire|Union|State|Federation|Commonwealth|Emirate|Sultanate|Principality|Duchy|Khanate|Raj|Clique/.test(base)) {
    if (gov === 'communist' && !/People|Socialist|Soviet/.test(base)) return `${adj} People's Republic`;
    return base;
  }
  switch (gov) {
    case 'communist': return `${adj} People's Republic`;
    case 'fascist': return `${adj} National State`;
    case 'monarchy': return (c.pop > 4e7 ? `${adj} Empire` : `Kingdom of ${base}`);
    default: return base;
  }
}

function genParties(c, ideo, rng) {
  const parties = [];
  const fill = (s) => s.replace('{N}', c.baseName).replace('{A}', c.adj);
  for (const i of IDEOLOGIES) {
    const share = ideo[i] || 0;
    if (share <= 0.005) continue;
    const pool = PARTY_NAMES[i][0];
    if (i === 'democratic' && share > 0.3) {
      // two or three competing democratic parties
      const names = [...pool].sort(() => rng() - 0.5).slice(0, share > 0.6 ? 3 : 2);
      const splits = names.length === 3 ? [0.45, 0.38, 0.17] : [0.55, 0.45];
      names.forEach((n, k) => parties.push({ name: fill(n), ideo: i, pop: share * splits[k] }));
    } else parties.push({ name: fill(pool[Math.floor(rng() * pool.length)]), ideo: i, pop: share });
  }
  return parties;
}
export function ideologyShares(c) {
  const o = Object.fromEntries(IDEOLOGIES.map(i => [i, 0]));
  for (const p of c.parties) o[p.ideo] += p.pop;
  return o;
}
function normalizeParties(c) {
  let t = 0; for (const p of c.parties) { p.pop = Math.max(0.002, p.pop); t += p.pop; }
  for (const p of c.parties) p.pop /= t;
}
function newLeader(c, rng = G.rng) {
  const lang = G.world.provinces[c.capital]?.lang;
  return { name: genPersonName(rng, namePoolFor(lang, c.sr)), since: G.state.day };
}

export function initPolitics(c, spec) {
  const rng = makeRng(G.state.seed ^ hashStr(c.tag));
  c.gov = spec.gov || 'democratic';
  const ideo = { ...(spec.ideo || DEFAULT_IDEO[c.gov]) };
  c.parties = genParties(c, ideo, rng);
  normalizeParties(c);
  c.ruling = c.parties.reduce((bi, p, i, a) => p.ideo === c.gov && (bi < 0 || p.pop > a[bi].pop) ? i : bi, -1);
  if (c.ruling < 0) { c.parties.push({ name: `${c.adj} Government Party`, ideo: c.gov, pop: 0.3 }); normalizeParties(c); c.ruling = c.parties.length - 1; }
  c.leader = spec.leader ? { name: spec.leader, since: G.state.day - Math.floor(rng() * 2000), real: true } : newLeader(c, rng);
  c.stab = spec.stab ?? ({ democratic: 0.65, monarchy: 0.62, communist: 0.62, fascist: 0.6, authoritarian: 0.55, nonaligned: 0.35 }[c.gov]);
  c.approval = clamp(c.stab - 0.05 + rng() * 0.1, 0.2, 0.85);
  c.ws = spec.ws ?? (G.state.era === 1914 ? 0.4 : G.state.era === 1939 ? 0.3 : 0.15);
  c.wsBase = c.ws;
  c.electionYears = ['USA', 'PHL'].includes(c.tag) ? 4 : 4 + Math.floor(rng() * 2);
  c.nextElection = c.gov === 'democratic' ? G.state.day + Math.floor(rng() * c.electionYears * 365) : 0;
  if (c.tag === 'USA') c.nextElection = nextUsElection(G.state.day);
  c.name = spec.name || c.name;
  c.personality = spec.personality || null;
}
function nextUsElection(day) { const y = yearOf(day); let ey = y + ((4 - (y % 4)) % 4 || 0); if (ey === y && new Date(Date.UTC(y, 10, 3)) < new Date(Date.UTC(1800, 0, 1) + day * 86400000)) ey += 4; return Math.round((Date.UTC(ey, 10, 3) - Date.UTC(1800, 0, 1)) / 86400000); }

// ------------------------------------------------------------------------------------------ monthly
export function politicsMonth(c) {
  const st = G.state, rng = G.rng;
  const shares = ideologyShares(c);
  const ruling = c.parties[c.ruling];
  // --- ideology drift
  const drift = Object.fromEntries(IDEOLOGIES.map(i => [i, 0]));
  const radical = Math.max(0, c.unemp - 0.08) * 0.05 + Math.max(0, c.infl - 0.08) * 0.03 + Math.max(0, 0.45 - c.stab) * 0.01;
  drift.communist += radical * 1.1; drift.fascist += radical * 0.9;
  drift[c.gov] += (c.approval - 0.5) * 0.012 + (c.growth > 0.03 ? 0.002 : 0) + (c.laws.press === 'propaganda' ? 0.004 : c.laws.press === 'state' ? 0.002 : 0);
  if (c.gov === 'democratic') drift.democratic += 0.0015;
  const f = factionOf(c.tag);
  if (f && C(f.leader)) drift[C(f.leader).gov] += 0.002;
  if (c.overlord && C(c.overlord)) drift[C(c.overlord).gov] += 0.004;
  if (st.era >= 1990 || yearOf(st.day) > 1990) drift.democratic += 0.0008; // long-run liberalisation pressure
  for (const d of c.ideoDrift || []) { if (d.until > st.day) drift[d.ideo] += d.amount; }
  c.ideoDrift = (c.ideoDrift || []).filter(d => d.until > st.day);
  if (isAtWar(c.tag) && (c.capProgress || 0) > 0.25) { for (const i of IDEOLOGIES) if (i !== c.gov) drift[i] += 0.004; }
  for (const p of c.parties) {
    p.pop += drift[p.ideo] * (p.pop / Math.max(0.01, shares[p.ideo])) + (rng() - 0.5) * 0.004;
  }
  normalizeParties(c);
  // --- approval
  const welfare = c.spend.welfare, tax = c.tax;
  let ap = 0.56 + (welfare - 0.05) * 1.4 + (c.spend.edu - 0.03) * 0.6 - (tax - 0.25) * 0.85 - Math.max(0, c.unemp - 0.05) * 1.6
    - Math.max(0, c.infl - 0.03) * 1.1 + clamp(c.growth, -0.06, 0.05) * 1.2 + modSum(c, 'approval') - (c.foodShort || 0) * 1.2 - (G.state.day - (c.leader?.since || 0) > 365 * 8 && c.gov === 'democratic' ? 0.05 : 0);
  if (isAtWar(c.tag)) ap += defensiveWar(c) ? 0.05 : -0.04 - Math.min(0.15, (c.warLosses || 0) / Math.max(1, c.pop) * 30);
  ap += lawOpt(c, 'economy').fx?.approval || 0;
  if (c.gov !== 'democratic') ap += c.laws.press === 'propaganda' ? 0.12 : 0.06;
  c.approvalTarget = clamp(ap, 0.04, 0.96);
  c.approval += (c.approvalTarget - c.approval) * 0.12;
  // --- stability
  const govBase = { democratic: 0.04, monarchy: 0.05, communist: 0.08, fascist: 0.08, authoritarian: 0.05, nonaligned: -0.06 }[c.gov];
  const occ = occupiedShare(c);
  const apW = c.gov === 'democratic' ? 0.52 : 0.34;
  let stb = 0.26 + (0.52 - apW) * 0.5 + apW * c.approval + govBase + modSum(c, 'stab') - occ * 0.35 - Math.max(0, 0.4 - (ideologyShares(c)[c.gov])) * 0.6
    - (c.unrestAvg || 0) * 0.25 - (c.foodShort > 0.05 ? 0.12 : 0) + (c.flags.stabBonus || 0);
  if (c.gov !== 'democratic' && c.laws.press !== 'free') stb += 0.03;
  c.stabTarget = clamp(stb, 0.02, 0.98);
  c.stab += (c.stabTarget - c.stab) * 0.08;
  // --- war support
  let wsT = c.wsBase + modSum(c, 'ws') + (isAtWar(c.tag) ? (defensiveWar(c) ? 0.25 : 0.08) : 0) - Math.min(0.3, (c.warLosses || 0) / Math.max(1, c.pop) * 25) + (st.tension - 0.3) * 0.2;
  if (c.gov === 'fascist') wsT += 0.1;
  c.ws += (clamp(wsT, 0.02, 0.98) - c.ws) * 0.06;
  // --- elections
  if (c.gov === 'democratic' && c.nextElection && st.day >= c.nextElection) holdElection(c);
  // --- leaders age out in non-democracies
  if (c.gov !== 'democratic' && st.day - c.leader.since > 365 * 12 && rng() < 0.012) {
    const old = c.leader.name; c.leader = newLeader(c);
    news(`${old} of ${c.name} has died. ${c.leader.name} succeeds as leader.`, { type: 'politics', tags: [c.tag] });
    archive('government', `${old} died and was succeeded by ${c.leader.name} as leader of ${c.name}.`, [c.tag]);
  }
  // --- coups & revolutions
  const sh = ideologyShares(c);
  let top = c.gov, topV = 0;
  for (const i of IDEOLOGIES) if (i !== c.gov && sh[i] > topV) { topV = sh[i]; top = i; }
  if ((c.gov !== 'democratic' || c.stab < 0.3) && c.pop > 3e5) {
    if (topV > 0.42 && c.stab < 0.4 && rng() < 0.02 + (0.4 - c.stab) * 0.08) {
      if (c.stab < 0.2 && topV > 0.35 && c.pop > 2e6 && owned(c.tag).length >= 4 && rng() < 0.55) { startCivilWar(c, top); return; }
      if (c.tag === st.player) G.bus.emit('playerEvent', { id: 'coup_threat', tag: c.tag, ideo: top });
      else changeGovernment(c, top, 'coup');
    }
  }
}
export function defensiveWar(c) { return warsOf(c.tag).some(w => w.defenders.includes(c.tag)); }
function occupiedShare(c) { const o = owned(c.tag); if (!o.length) return 0; let n = 0; for (const p of o) if (G.state.prov.ctrl[p] !== c.idx) n++; return n / o.length; }

export function holdElection(c) {
  const st = G.state, rng = G.rng;
  const prev = c.parties[c.ruling];
  let best = -1, bv = -1;
  const votes = c.parties.map((p, i) => p.pop * (1 + (rng() - 0.5) * 0.3) + (i === c.ruling ? (c.approval - 0.5) * 0.12 : 0));
  votes.forEach((v, i) => { if (v > bv) { bv = v; best = i; } });
  const total = votes.reduce((a, b) => a + Math.max(0, b), 0);
  const winner = c.parties[best];
  c.nextElection = c.tag === 'USA' ? nextUsElection(st.day + 30) : st.day + c.electionYears * 365;
  const pct = Math.round(Math.max(0, bv) / total * 100);
  const changed = best !== c.ruling;
  c.lastElection = { day: st.day, results: c.parties.map((p, i) => ({ name: p.name, ideo: p.ideo, share: Math.max(0, votes[i]) / total })) };
  if (winner.ideo !== 'democratic' && winner.pop > 0.4) {
    if (c.tag === st.player) { G.bus.emit('playerEvent', { id: 'radical_victory', tag: c.tag, ideo: winner.ideo, party: best }); return; }
    c.ruling = best;
    changeGovernment(c, winner.ideo, 'election');
    return;
  }
  if (changed && winner.ideo === 'democratic') {
    c.ruling = best;
    c.leader = newLeader(c);
    c.approval = clamp(c.approval + 0.08, 0, 1);
    news(`${winner.name} wins the ${c.adj} election with ${pct}% of the vote. ${c.leader.name} forms a new government.`, { type: 'politics', tags: [c.tag] });
    archive('election', `${winner.name} won the ${c.adj} general election (${pct}%); ${c.leader.name} became head of government.`, [c.tag]);
  } else if (!changed) {
    if (st.day - c.leader.since > 365 * 8 || !c.leader.real && rng() < 0.3) c.leader = newLeader(c);
    news(`${prev.name} is re-elected in ${c.name} with ${pct}% of the vote.`, { type: 'politics', tags: [c.tag] });
    archive('election', `${prev.name} was re-elected in ${c.name} (${pct}%).`, [c.tag]);
  } else {
    c.ruling = best;
    news(`${winner.name} wins the election in ${c.name}.`, { type: 'politics', tags: [c.tag] });
  }
}

const IDEO_ADJ = { democratic: 'democratic', monarchy: 'monarchist', communist: 'communist', fascist: 'fascist', authoritarian: 'authoritarian', nonaligned: 'non-aligned' };
export function changeGovernment(c, gov, how = 'reform', silent = false) {
  const st = G.state;
  const old = c.gov, oldName = c.name;
  if (old === gov) return;
  c.gov = gov;
  let idx = c.parties.findIndex(p => p.ideo === gov);
  if (idx < 0) { c.parties.push({ name: (PARTY_NAMES[gov][0][0]).replace('{N}', c.baseName).replace('{A}', c.adj), ideo: gov, pop: 0.25 }); idx = c.parties.length - 1; }
  c.ruling = idx;
  const p = c.parties[idx]; p.pop = Math.max(p.pop, how === 'election' || how === 'reform' ? p.pop : 0.4);
  normalizeParties(c);
  c.leader = newLeader(c);
  c.name = govName(c, gov);
  c.laws.press = gov === 'democratic' ? 'free' : ['fascist', 'communist'].includes(gov) ? 'propaganda' : 'state';
  if (gov === 'democratic') c.nextElection = st.day + c.electionYears * 365; else c.nextElection = 0;
  c.stab = clamp(c.stab + (how === 'coup' ? -0.08 : how === 'revolution' ? -0.12 : how === 'reform' ? 0.02 : 0.04), 0.03, 1);
  c.approval = clamp(c.approval + (how === 'coup' ? -0.05 : 0.08), 0, 1);
  c.govChanged = st.day;
  clearModCache(c.tag);
  // incompatible faction membership
  const f = factionOf(c.tag);
  if (f && f.type === 'military' && f.leader !== c.tag && incompatible(gov, C(f.leader).gov)) {
    f.members = f.members.filter(t => t !== c.tag); c.faction = null;
    news(`${c.name} leaves the ${f.name} after its change of government.`, { type: 'diplomacy', tags: [c.tag] });
  }
  const verb = { election: 'came to power through elections', coup: 'seized power in a coup', revolution: 'took power in a revolution', reform: 'was established through constitutional reform', civilwar: 'emerged victorious from civil war', peace: 'was installed by the victors' }[how] || 'took power';
  const txt = `A ${IDEO_ADJ[gov]} government ${verb} in ${oldName}${c.name !== oldName ? `, renaming the country ${c.name}` : ''}. ${c.leader.name} is the new leader.`;
  if (!silent) { news(txt, { type: 'politics', tags: [c.tag], important: true }); archive('government', txt, [c.tag], { from: old, to: gov }); }
  G.bus.emit('government', c);
}
export function incompatible(a, b) {
  const blocs = { democratic: 'D', monarchy: 'M', communist: 'C', fascist: 'F', authoritarian: 'A', nonaligned: 'N' };
  const bad = ['DC', 'DF', 'CF', 'FC', 'CD', 'FD', 'CM', 'MC', 'CA', 'AC', 'CN', 'NC'];
  return bad.includes(blocs[a] + blocs[b]);
}

// ------------------------------------------------------------------------------------------ unrest & independence
export function unrestMonth(c) {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  const year = yearOf(st.day);
  const capCont = W[c.capital] ? continentOf(W[c.capital].nat) : null;
  let tot = 0, n = 0;
  for (const p of owned(c.tag)) {
    const nat = W[p].nat;
    const core = pr.cores[p]?.includes(c.tag) || c.coreNats.includes(nat) || nat === c.tag;
    let u = (1 - c.stab) * 0.25;
    if (!core) {
      u += 0.12;
      const colonial = capCont && continentOf(nat) !== capCont;
      if (colonial) u += clamp((year - 1942) / 22, 0, 1) * (0.55 - c.qol * 0.35) + (pr.pop[p] > 2e6 ? 0.05 : 0);
      const ownedYears = (st.day - pr.ownedSince[p]) / 365;
      if (ownedYears < 10) u += 0.1;
      if (pr.cult[p] !== c.mainCulture) u += 0.08;
    }
    if (pr.ctrl[p] !== c.idx) u += 0.2;
    u -= (c.qol || 0.4) * 0.12;
    u = clamp(u, 0, 1);
    pr.unrest[p] += (u - pr.unrest[p]) * 0.1;
    tot += pr.unrest[p] * pr.pop[p]; n += pr.pop[p];
    // assimilation: long-held provinces become cores
    if (!core && (st.day - pr.ownedSince[p]) > 365 * 30 && pr.cult[p] === c.mainCulture && G.rng() < 0.01) pr.cores[p].push(c.tag);
  }
  c.unrestAvg = n ? tot / n : 0;
  // independence movements
  if (G.rng() > 0.25) return;
  const groups = new Map();
  for (const p of owned(c.tag)) {
    const nat = W[p].nat;
    if (nat === c.tag || c.coreNats.includes(nat)) continue;
    const r = C(nat); if (!r || r.alive) continue;
    if (!groups.has(nat)) groups.set(nat, []);
    groups.get(nat).push(p);
  }
  for (const [nat, ps] of groups) {
    const pop = ps.reduce((t, p) => t + pr.pop[p], 0);
    const u = ps.reduce((t, p) => t + pr.unrest[p] * pr.pop[p], 0) / Math.max(1, pop);
    if (u < 0.5 || pop < 2e5) continue;
    if (st.flags['indep_' + nat] && st.day - st.flags['indep_' + nat] < 365 * 4) continue;
    st.flags['indep_' + nat] = st.day;
    if (c.tag === st.player) { G.bus.emit('playerEvent', { id: 'independence', tag: c.tag, nat, provs: ps, unrest: u }); return; }
    // AI decision: democracies grant independence after the colonial era; others fight if strong
    const year = yearOf(st.day);
    const grant = (c.gov === 'democratic' && u > 0.58 && year > 1944) || (u > 0.85 && c.stab < 0.25 && !isAtWar(c.tag));
    if (grant) releaseNation(nat, ps, { from: c.tag, how: 'independence' });
    else if (u > 0.72 && G.rng() < (year > 1944 ? 0.5 : 0.15)) startRebellion(c, nat, ps);
    else { c.stab = Math.max(0.05, c.stab - 0.03); news(`${c.name} suppresses an independence movement in ${C(nat).baseName}.`, { type: 'politics', tags: [c.tag, nat] }); }
    return;
  }
}
const contCache = {};
function continentOf(nat) {
  if (contCache[nat]) return contCache[nat];
  const W = G.world.countries;
  return contCache[nat] = (W[nat]?.ct || W[W[nat]?.sov]?.ct || 'Europe').replace('Seven seas (open ocean)', 'Oceania');
}

// Bring a (dead) nation back to life with the given provinces.
export function releaseNation(nat, provs, opts = {}) {
  const st = G.state;
  let c = C(nat);
  if (!c) return null;
  const parent = opts.from ? C(opts.from) : null;
  const wasDead = !c.alive;
  c.alive = true;
  c.created = st.day;
  for (const p of provs) setOwner(p, nat, { cause: opts.how || 'independence' });
  // capital & basic setup
  const W = G.world.provinces;
  let cap = provs.find(p => W[p].cities.some(ci => ci.cap === 1)) ?? provs.reduce((b, p) => st.prov.pop[p] > st.prov.pop[b] ? p : b, provs[0]);
  c.capital = cap;
  if (wasDead || !c.parties.length) bootstrapCountry(c, parent, opts.gov);
  if (opts.puppetOf) { c.overlord = opts.puppetOf; c.subjectType = 'puppet'; }
  const verb = opts.how === 'released' ? 'was released' : opts.how === 'rebellion' ? 'won its independence by force' : 'gained independence';
  const txt = `${c.name} ${verb}${parent ? ` from ${parent.name}` : ''}.`;
  news(txt, { type: 'politics', tags: [nat, opts.from], important: true });
  archive(wasDead ? 'formation' : 'independence', txt, [nat, opts.from], { provs: provs.length });
  G.bus.emit('countryBorn', c);
  return c;
}
export function bootstrapCountry(c, parent, gov) {
  const st = G.state;
  // economy, politics, research and a small army, scaled from the parent
  const pr = st.prov;
  const ids = owned(c.tag);
  const pop = ids.reduce((t, p) => t + pr.pop[p], 0);
  const gdppc = parent ? parent.gdp / Math.max(1, parent.pop) * 0.8 : 3000;
  initPolitics(c, { gov: gov || (parent && parent.gov !== 'democratic' && G.rng() < 0.4 ? parent.gov : (yearOf(st.day) > 1945 && G.rng() < 0.4 ? 'authoritarian' : 'democratic')) });
  c.techs = parent ? Object.fromEntries(Object.keys(parent.techs).filter(() => G.rng() < 0.85).map(t => [t, 1])) : {};
  c.research = []; c.slots = 3; c.rbonus = {};
  c.laws = { conscription: 'volunteer', economy: 'civilian', trade: 'export', press: c.gov === 'democratic' ? 'free' : 'state' };
  c.tax = parent?.tax ?? 0.2; c.spend = { ...(parent?.spend || { welfare: 0.04, edu: 0.03, research: 0.01, admin: 0.03 }) };
  c.gdp = pop * gdppc; c.gdpHist = [c.gdp]; c.treasury = c.gdp * 0.03; c.debt = c.gdp * 0.15; c.infl = 0.04;
  c.sInd = 0.2; c.sAg = 0.2; c.edu = parent?.edu ?? 0.4;
  c.pop = pop; c.urbanPop = ids.reduce((t, p) => t + pr.pop[p] * pr.urban[p], 0);
  c.foodValue = parent?.foodValue || 1e9; c.servProd = parent?.servProd || 2000; c.servJobRate = parent?.servJobRate || 0.4; c.gdpK = parent?.gdpK || 1;
  c.construction = []; c.production = []; c.equip = {}; c.manpower = pop * 0.01; c.templates = []; c.generals = []; c.armies = [];
  c.focusDone = {}; c.focus = null; c.mods = []; c.claimNats = []; c.claimProvs = []; c.flags = {}; c.milStats = {};
  c.pp = 30; c.overlord = null; c.subjectType = null; c.faction = null;
  c.mainCulture = st.prov.cult[c.capital];
  G.bus.emit('bootstrap', c);
}

// ------------------------------------------------------------------------------------------ civil war & rebellion
let rebelSeq = 1;
export function startCivilWar(c, ideo, opts = {}) {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  const ids = owned(c.tag).filter(p => pr.ctrl[p] === c.idx);
  if (ids.length < 2) { changeGovernment(c, ideo, 'revolution'); return null; }
  // pick a seed far from the capital, grow a contiguous rebel region
  const cap = W[c.capital];
  const score = p => (cap ? Math.hypot(W[p].lon - cap.lon, W[p].lat - cap.lat) : 0) * 0.04 + pr.unrest[p] + G.rng() * 0.5;
  // stay on the capital's landmass so the rebels hold a real front line
  const comp = new Set([c.capital]); const q = [c.capital]; const idSet = new Set(ids);
  while (q.length) { const u = q.pop(); for (const v of W[u].nb) if (idSet.has(v) && !comp.has(v)) { comp.add(v); q.push(v); } }
  const pool = ids.filter(p => p !== c.capital && (comp.size > 3 ? comp.has(p) : true));
  const seed = opts.seed ?? pool.sort((a, b) => score(b) - score(a))[0];
  const share = opts.share ?? clamp(0.3 + ideologyShares(c)[ideo] * 0.4, 0.3, 0.6);
  const totalPop = ids.reduce((t, p) => t + pr.pop[p], 0);
  const set = new Set([seed]); const frontier = [seed]; let pop = pr.pop[seed];
  const inC = new Set(ids);
  while (frontier.length && pop < totalPop * share) {
    frontier.sort((a, b) => score(b) - score(a));
    const u = frontier.shift();
    for (const v of W[u].nb) if (inC.has(v) && !set.has(v) && v !== c.capital) { set.add(v); frontier.push(v); pop += pr.pop[v]; if (pop >= totalPop * share) break; }
  }
  const tag = opts.tag || `${c.tag}~${rebelSeq++}`;
  const names = { fascist: `Nationalist ${c.baseName}`, communist: `${c.adj} Revolutionary Republic`, democratic: `Free ${c.baseName}`, monarchy: `${c.adj} Royalist Government`, authoritarian: `${c.adj} Military Junta`, nonaligned: `${c.baseName} Liberation Front` };
  const st2 = G.state;
  const r = { ...structuredClone(stripForClone(c)), tag, idx: st2.tags.length, name: opts.name || names[ideo], baseName: c.baseName, adj: c.adj,
    color: mixRgb(c.color, colorFor(tag), 0.6), flag: { gen: tag, base: c.flag, ideo }, alive: true, created: st2.day, rebelOf: c.tag };
  st2.countries[tag] = r; st2.tags.push(tag);
  for (const p of set) setOwner(p, tag, { cause: 'civilwar' });
  r.capital = [...set].sort((a, b) => pr.pop[b] - pr.pop[a])[0];
  r.parties = c.parties.map(p => ({ ...p }));
  r.gov = c.gov; r.ruling = c.ruling;
  r.construction = []; r.claimProvs = [...set]; r.faction = null; r.overlord = null;
  r.mods = []; r.focusDone = {}; r.focus = null; r.research = []; r.armies = [];
  r.generals = c.generals.splice(0, Math.floor(c.generals.length * share));
  changeGovernment(r, ideo, 'revolution', true);
  r.name = opts.name || names[ideo];
  r.stab = 0.5; r.ws = 0.8; c.ws = Math.max(c.ws, 0.6);
  // split armies
  for (const id in st2.divisions) {
    const d = st2.divisions[id];
    if (d.tag !== c.tag) continue;
    if (set.has(d.prov) ? G.rng() < 0.75 : G.rng() < share * 0.25) { d.tag = tag; d.army = null; d.path = []; d.state = 'idle'; }
    G.cache.divVer = (G.cache.divVer || 0) + 1;
  }
  // militias and defecting garrisons give the rebels a fighting chance
  const parentDivs = Object.values(st2.divisions).filter(d => d.tag === c.tag).length + Object.values(st2.divisions).filter(d => d.tag === tag).length;
  const militia = Math.max(2, Math.round(parentDivs * share * 0.5));
  const rp = [...set];
  if (!r.templates?.length) r.templates = c.templates.map(t => ({ ...t }));
  for (let i = 0; i < militia; i++) G.bus.emit('spawnMilitia', { tag, prov: rp[i % rp.length] });
  r.equip = Object.fromEntries(Object.entries(c.equip || {}).map(([k, v]) => [k, v * share]));
  for (const k in c.equip) c.equip[k] *= 1 - share;
  r.manpower = c.manpower * share; c.manpower *= 1 - share;
  r.treasury = c.treasury * share; r.debt = 0;
  r.production = []; r.shipQueue = []; r.training = [];
  // fleets defect partially
  for (const id in st2.fleets) { const f = st2.fleets[id]; if (f.tag === c.tag && G.rng() < share * 0.6) f.tag = tag; }
  const warName = `${c.adj} Civil War`;
  G.bus.emit('civilWar', { parent: c.tag, rebel: tag, name: warName });
  news(`Civil war erupts in ${c.name}! ${r.name} rises up and controls ${set.size} provinces.`, { type: 'war', tags: [c.tag, tag], important: true });
  archive('civilwar', `The ${warName} began as ${r.name} (${IDEO_INFO[ideo].name}) rose against the government of ${c.name}.`, [c.tag, tag]);
  return r;
}
function stripForClone(c) {
  const o = {};
  for (const k in c) { if (['spec'].includes(k)) continue; o[k] = c[k]; }
  return o;
}
export function startRebellion(c, nat, provs) {
  // war of independence: the nation is released and immediately at war with its former ruler
  const r = releaseNation(nat, provs, { from: c.tag, how: 'rebellion' });
  if (!r) return;
  r.ws = 0.85; r.stab = 0.55;
  G.bus.emit('rebellion', { parent: c.tag, rebel: nat });
}

// ------------------------------------------------------------------------------------------ laws & reforms
export function lawCost(c, law, opt) { return 40 + LAWS[law].opts.findIndex(o => o.id === opt) * 10; }
export function canChangeLaw(c, law, opt) {
  const o = LAWS[law].opts.find(x => x.id === opt);
  if (!o) return 'Unknown option';
  if (c.laws[law] === opt) return 'Already in effect';
  if (o.req?.ws && c.ws < o.req.ws) return `Requires ${Math.round(o.req.ws * 100)}% war support`;
  if (o.req?.notDem && c.gov === 'democratic') return 'Not available to democracies';
  if (c.pp < lawCost(c, law, opt)) return 'Not enough political power';
  return null;
}
export function changeLaw(c, law, opt) {
  const err = canChangeLaw(c, law, opt);
  if (err) return err;
  c.pp -= lawCost(c, law, opt);
  c.laws[law] = opt;
  clearModCache(c.tag);
  return null;
}
export const REFORMS = [
  { id: 'free_elections', name: 'Hold Free Elections', to: 'democratic', pp: 150, cond: c => c.gov !== 'democratic' && ideologyShares(c).democratic >= 0.3 && c.stab >= 0.3, need: 'Democratic support ≥ 30%, stability ≥ 30%', desc: 'Transition peacefully to democracy.' },
  { id: 'suspend_elections', name: 'Suspend Elections', to: 'authoritarian', pp: 120, cond: c => c.gov === 'democratic' && (ideologyShares(c).authoritarian + ideologyShares(c).fascist >= 0.25 || isAtWar(c.tag)), need: 'Authoritarian + fascist support ≥ 25% or at war', desc: 'Rule by decree. Approval falls but the state gains control.', fx: { approval: -0.12 } },
  { id: 'restore_monarchy', name: 'Restore the Monarchy', to: 'monarchy', pp: 150, cond: c => c.gov !== 'monarchy' && ideologyShares(c).monarchy >= 0.28, need: 'Monarchist support ≥ 28%', desc: 'Return the crown to power.' },
  { id: 'revolution', name: 'Proclaim the Revolution', to: 'communist', pp: 150, cond: c => c.gov !== 'communist' && ideologyShares(c).communist >= 0.38, need: 'Communist support ≥ 38%', desc: 'Hand power to the workers\' party.' },
  { id: 'national_revolution', name: 'National Revolution', to: 'fascist', pp: 150, cond: c => c.gov !== 'fascist' && ideologyShares(c).fascist >= 0.38, need: 'Fascist support ≥ 38%', desc: 'Establish an ultranationalist state.' },
  { id: 'junta', name: 'Military Government', to: 'authoritarian', pp: 100, cond: c => c.gov !== 'authoritarian' && c.gov !== 'democratic' && (ideologyShares(c).authoritarian >= 0.25 || c.stab < 0.3), need: 'Authoritarian support ≥ 25% or stability < 30%', desc: 'The generals take charge.' },
  { id: 'nonaligned', name: 'Technocratic Neutrality', to: 'nonaligned', pp: 100, cond: c => c.gov !== 'nonaligned' && c.gov !== 'democratic', need: 'Not a democracy', desc: 'Step back from ideological blocs.' },
  { id: 'constitution', name: 'Constitutional Reform', pp: 100, cond: c => !(c.flags.constitution && G.state.day - c.flags.constitution < 1825), need: 'Once every 5 years', desc: '+8% stability, +5% approval.', fx: { stab: 0.08, approval: 0.05 } },
];
export function applyReform(c, id) {
  const r = REFORMS.find(x => x.id === id);
  if (!r) return 'Unknown reform';
  if (!r.cond(c)) return 'Requirements not met: ' + r.need;
  if (c.pp < r.pp) return 'Not enough political power';
  c.pp -= r.pp;
  if (r.to) changeGovernment(c, r.to, 'reform');
  if (r.fx?.stab) c.stab = clamp(c.stab + r.fx.stab, 0, 1);
  if (r.fx?.approval) c.approval = clamp(c.approval + r.fx.approval, 0, 1);
  if (id === 'constitution') c.flags.constitution = G.state.day;
  return null;
}
export function boostIdeology(c, ideo) {
  if (c.pp < 50) return 'Not enough political power';
  c.pp -= 50;
  c.ideoDrift = c.ideoDrift || [];
  c.ideoDrift.push({ ideo, amount: 0.012, until: G.state.day + 180 });
  return null;
}
