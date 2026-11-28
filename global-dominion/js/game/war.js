// Global Dominion — wars: declarations, calls to arms, war score, capitulation and peace conferences.
import { G, C, owned, controlled, news, archive, atWar, treaty, factionOf, warsOf, sideOf, allied, tagAt, setOwner, setController, subjectsOf, provName, idxOf, isAtWar } from './core.js';
import { clamp, yearOf } from '../util.js';
import { opinion, addOpinion, addTreaty, removeTreaty, hasWarGoal, annexCountry, killCountry, neighbors, leaveFaction } from './diplomacy.js';
import { changeGovernment, releaseNation, incompatible } from './politics.js';
import { divisionsOf, removeDivision, militaryStrength } from './military.js';

export function canDeclareWar(a, b) {
  const ca = C(a), cb = C(b);
  if (!ca?.alive || !cb?.alive) return 'Invalid target';
  if (a === b) return 'Cannot declare war on yourself';
  if (atWar(a, b)) return 'Already at war';
  if (ca.overlord) return 'Subjects cannot declare war';
  if (allied(a, b)) return 'Cannot attack an ally';
  if (cb.overlord === a) return 'They are your subject';
  if (treaty('truce', a, b)) return 'A truce is in effect';
  if (!hasWarGoal(a, b) && !G.state.sandbox) return 'No war goal — justify one first (or have claims)';
  return null;
}
function warName(A, D) {
  const a = C(A), d = C(D);
  const st = G.state;
  return `${a.adj}–${d.adj} War`.replace(/(\w+)–\1 War/, '$1 Civil War');
}

export function declareWar(a, b, opts = {}) {
  const st = G.state;
  const ca = C(a), cb = C(b);
  const attackers = opts.attackers ? [...opts.attackers] : [a];
  const defenders = opts.defenders ? [...opts.defenders] : [b];
  // subjects follow their overlords
  for (const s of subjectsOf(a)) if (!attackers.includes(s)) attackers.push(s);
  for (const s of subjectsOf(b)) if (!defenders.includes(s)) defenders.push(s);
  if (cb.overlord && !defenders.includes(cb.overlord) && !attackers.includes(cb.overlord)) defenders.push(cb.overlord);
  const w = { id: st.nextId++, name: opts.name || warName(a, b), attackers, defenders, leaderA: a, leaderD: b, start: st.day, goal: opts.goal || { type: 'conquest' }, casualties: {}, battles: [], initialStr: {}, exhaustion: { attackers: 0, defenders: 0 }, civil: !!opts.civil };
  for (const t of [...attackers, ...defenders]) w.initialStr[t] = militaryStrength(C(t)).total;
  st.wars.push(w);
  // breaking a NAP
  if (treaty('nap', a, b)) { removeTreaty('nap', a, b); ca.stab = clamp(ca.stab - 0.12, 0, 1); for (const t of st.tags) if (C(t).alive && t !== a) addOpinion(t, a, -15, 'Broke a non-aggression pact', 0.3); }
  removeTreaty('trade', a, b); removeTreaty('access', b, a); removeTreaty('access', a, b);
  st.justifications = st.justifications.filter(j => !(j.by === a && j.target === b));
  if (!opts.silent && !opts.civil) st.tension = clamp(st.tension + 0.015 + (cb.gdp / Math.max(1, st.worldGdp || cb.gdp)) * 0.25, 0, 1);
  cb.ws = clamp(cb.ws + 0.15, 0, 1);
  if (!opts.silent) {
    news(`${ca.name} declares war on ${cb.name}!`, { type: 'war', tags: [a, b], important: true });
    archive('war', `${w.name}: ${ca.name} declared war on ${cb.name}.`, [a, b], { war: w.id });
  } else archive('war', `${w.name} between ${attackers.map(t => C(t).name).join(', ')} and ${defenders.map(t => C(t).name).join(', ')} was under way.`, [...attackers, ...defenders], { war: w.id });
  G.bus.emit('war', w);
  if (!opts.noCalls) callAllies(w);
  return w;
}

// Ask allies to join. Defensive calls are strongly honoured; offensive ones depend on the faction.
export function callAllies(w) {
  const st = G.state;
  const ask = (side, tag, ally, defensive) => {
    if (w[side].includes(ally) || atWar(ally, side === 'attackers' ? w.leaderD : w.leaderA)) return;
    const c = C(ally); if (!c?.alive || c.overlord) return;
    const enemyLeader = side === 'attackers' ? w.leaderD : w.leaderA;
    if (allied(ally, enemyLeader)) return;
    if (ally === st.player) { G.bus.emit('playerEvent', { id: 'call_to_arms', war: w.id, side, from: tag }); return; }
    let s = opinion(ally, tag) * 0.4 + (defensive ? 35 : -35) + (c.gov === C(tag).gov ? 10 : 0) - (c.gov === 'democratic' && !defensive ? 30 : 0);
    if (!defensive && !(c.ai?.rivals || []).includes(enemyLeader) && G.world.countries[ally]?.ct !== G.world.countries[enemyLeader]?.ct) s -= 40;
    if (incompatible(c.gov, C(enemyLeader).gov)) s += 15;
    if (s > 0) joinWar(w, side, ally);
  };
  for (const [side, leader] of [['defenders', w.leaderD], ['attackers', w.leaderA]]) {
    const defensive = side === 'defenders';
    const f = factionOf(leader);
    if (f && f.type === 'military') for (const m of f.members) if (m !== leader && (defensive || f.leader === leader)) ask(side, leader, m, defensive);
    for (const t of st.treaties) {
      if (t.type === 'alliance' && (t.a === leader || t.b === leader)) ask(side, leader, t.a === leader ? t.b : t.a, defensive);
      if (defensive && t.type === 'guarantee' && t.b === leader) ask(side, leader, t.a, true);
    }
    // defensive pacts (organisations)
    if (defensive) for (const o of st.factions) if (o.type === 'military-pact' && o.members.includes(leader)) for (const m of o.members) if (m !== leader) ask(side, leader, m, true);
  }
}
export function joinWar(w, side, tag) {
  if (w[side].includes(tag)) return;
  const other = side === 'attackers' ? 'defenders' : 'attackers';
  if (w[other].includes(tag)) return;
  w[side].push(tag);
  for (const s of subjectsOf(tag)) if (!w[side].includes(s) && !w[other].includes(s)) w[side].push(s);
  w.initialStr[tag] = militaryStrength(C(tag)).total;
  news(`${C(tag).name} joins the ${w.name} on the side of ${C(side === 'attackers' ? w.leaderA : w.leaderD).name}.`, { type: 'war', tags: [tag], important: true });
  archive('war', `${C(tag).name} entered the ${w.name}.`, [tag, side === 'attackers' ? w.leaderA : w.leaderD], { war: w.id });
  maybeWorldWar(w);
}
function maybeWorldWar(w) {
  const st = G.state;
  if (w.world) return;
  const big = t => (C(t)?.gdp || 0) > (st.worldGdp || 1) * 0.04;
  if (w.attackers.filter(big).length >= 2 && w.defenders.filter(big).length >= 2) {
    st.worldWars = (st.worldWars || 0) + 1;
    const n = st.worldWars + (st.era >= 1919 ? 1 : 0) + (st.era >= 1946 ? 1 : 0);
    const old = w.name;
    w.name = n === 1 ? 'Great War' : n === 2 ? 'Second World War' : `World War ${['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][Math.min(7, n)]}`;
    w.world = true;
    news(`The ${old} has escalated into a global conflict: the ${w.name}.`, { type: 'war', important: true, tags: [w.leaderA, w.leaderD] });
    archive('war', `The ${old} escalated into the ${w.name}.`, [...w.attackers, ...w.defenders], { war: w.id });
  }
}

// ------------------------------------------------------------------------------------------ war score & capitulation
export function vpOf(pid) {
  const pr = G.state.prov;
  return 0.15 + Math.sqrt(pr.pop[pid] / 2e5) + (pr.civ[pid] + pr.mil[pid]) * 0.3;
}
export function capitulationProgress(tag) {
  const c = C(tag);
  const pr = G.state.prov;
  let tot = 0, lost = 0;
  for (const p of owned(tag)) {
    let v = vpOf(p);
    if (p === c.capital) v *= 4;
    tot += v;
    const ct = tagAt(pr.ctrl[p]);
    if (ct && ct !== tag && atWar(tag, ct)) lost += v;
  }
  return tot ? lost / tot : 1;
}
export function warScore(w, side) {
  // positive = good for `side`
  const other = side === 'attackers' ? 'defenders' : 'attackers';
  let occ = 0, lost = 0;
  for (const t of w[other]) occ += capitulationProgress(t) * (C(t).gdp || 1);
  for (const t of w[side]) lost += capitulationProgress(t) * (C(t).gdp || 1);
  const g1 = w[other].reduce((s, t) => s + (C(t).gdp || 1), 0), g2 = w[side].reduce((s, t) => s + (C(t).gdp || 1), 0);
  let cas1 = 0, cas2 = 0;
  for (const t of w[side]) cas1 += w.casualties?.[t] || 0;
  for (const t of w[other]) cas2 += w.casualties?.[t] || 0;
  const casF = (cas2 - cas1) / Math.max(1, cas1 + cas2) * 0.15;
  return clamp(occ / Math.max(1, g1) - lost / Math.max(1, g2) + casF, -1, 1);
}
export function warWeek() {
  const st = G.state;
  for (const w of [...st.wars]) {
    // capitulations
    for (const side of ['attackers', 'defenders']) {
      for (const t of [...w[side]]) {
        const c = C(t);
        if (!c?.alive) { w[side] = w[side].filter(x => x !== t); continue; }
        const prog = capitulationProgress(t);
        c.capProgress = prog;
        const threshold = clamp(0.82 - (1 - c.stab) * 0.3 + (w.civil ? 0.05 : 0), 0.35, 0.92);
        if (prog >= threshold || (owned(t).every(p => st.prov.ctrl[p] !== c.idx))) capitulate(w, side, t);
      }
    }
    if (!st.wars.includes(w)) continue;
    // exhaustion
    for (const side of ['attackers', 'defenders']) {
      const cas = w[side].reduce((s, t) => s + (w.casualties?.[t] || 0), 0);
      const pop = w[side].reduce((s, t) => s + (C(t)?.pop || 1), 0);
      w.exhaustion[side] = clamp(cas / Math.max(1, pop) * 60 + (st.day - w.start) / 3650, 0, 1);
    }
    // a side with no active members loses
    const actA = w.attackers.filter(t => C(t)?.alive && !w.cap?.includes(t)), actD = w.defenders.filter(t => C(t)?.alive && !w.cap?.includes(t));
    if (!actA.length || !actD.length) { endWar(w, actA.length ? 'attackers' : 'defenders'); continue; }
    // leaders capitulated -> the rest negotiate
    if (w.cap?.includes(w.leaderD) && actD.every(t => militaryStrength(C(t)).total < 0.4 * (w.initialStr[t] || 1) || C(t).pop < C(w.leaderD).pop * 0.5)) { endWar(w, 'attackers'); continue; }
    if (w.cap?.includes(w.leaderA) && actA.every(t => militaryStrength(C(t)).total < 0.4 * (w.initialStr[t] || 1) || C(t).pop < C(w.leaderA).pop * 0.5)) { endWar(w, 'defenders'); continue; }
    // AI white peace for stalemates
    if (st.day - w.start > 365 * 2 && !w.attackers.includes(st.player) && !w.defenders.includes(st.player)) {
      const s = warScore(w, 'attackers');
      if (Math.abs(s) < 0.08 && w.exhaustion.attackers + w.exhaustion.defenders > 0.9 && G.rng() < 0.08) endWar(w, null);
    }
  }
}
function capitulate(w, side, t) {
  const st = G.state, c = C(t);
  w.cap = w.cap || [];
  if (w.cap.includes(t)) return;
  w.cap.push(t);
  // disband armies; fleets interned
  for (const d of divisionsOf(t)) removeDivision(d);
  for (const id in st.fleets) if (st.fleets[id].tag === t) delete st.fleets[id];
  for (const id in st.wings) if (st.wings[id].tag === t) delete st.wings[id];
  const by = w[side === 'attackers' ? 'leaderD' : 'leaderA'];
  news(`${c.name} has capitulated!`, { type: 'war', tags: [t, by], important: true });
  archive('war', `${c.name} capitulated in the ${w.name}.`, [t, by], { war: w.id });
  G.bus.emit('capitulation', { war: w, tag: t });
  // capitulated members leave other wars too
  for (const w2 of warsOf(t)) if (w2 !== w) { w2.attackers = w2.attackers.filter(x => x !== t); w2.defenders = w2.defenders.filter(x => x !== t); }
  // a capitulated war leader hands leadership over
  if (w.leaderA === t) w.leaderA = w.attackers.find(x => !w.cap.includes(x)) || t;
  if (w.leaderD === t) w.leaderD = w.defenders.find(x => !w.cap.includes(x)) || t;
}

// ------------------------------------------------------------------------------------------ peace
export function endWar(w, winnerSide, deal) {
  const st = G.state;
  if (!st.wars.includes(w)) return;
  if (winnerSide && (w[winnerSide].includes(st.player)) && !deal && !st.spectator) {
    // the player dictates the peace
    w.pendingPeace = true;
    G.bus.emit('peaceConference', { war: w.id, winner: winnerSide });
    return;
  }
  st.wars = st.wars.filter(x => x !== w);
  const loserSide = winnerSide === 'attackers' ? 'defenders' : 'attackers';
  const results = [];
  if (!winnerSide) {
    // white peace: everything returns to owners
    restoreControl(w);
    results.push('white peace — pre-war borders restored');
  } else if (deal) {
    applyDeal(w, deal, results);
  } else {
    aiPeace(w, winnerSide, loserSide, results);
  }
  // truces
  for (const a of w.attackers) for (const d of w.defenders) if (C(a)?.alive && C(d)?.alive) addTreaty('truce', a, d, { until: st.day + 365 * 5 });
  // un-capitulate
  for (const t of [...w.attackers, ...w.defenders]) { const c = C(t); if (c) { c.capProgress = 0; c.warLosses = (c.warLosses || 0) * 0.3; } }
  restoreControl(w);
  st.tension = clamp(st.tension - 0.06, 0, 1);
  const winners = winnerSide ? w[winnerSide] : [];
  const txt = winnerSide ? `The ${w.name} ended in victory for ${winners.filter(t => C(t)?.alive).slice(0, 4).map(t => C(t).name).join(', ')}${winners.length > 4 ? ' and allies' : ''}${results.length ? ': ' + results.join('; ') : ' with no change of borders'}.` : `The ${w.name} ended in a white peace.`;
  news(txt, { type: 'peace', tags: [...w.attackers, ...w.defenders], important: true });
  archive('peace', txt, [...w.attackers, ...w.defenders], { war: w.id, duration: st.day - w.start });
  w.end = st.day; w.result = winnerSide; st.pastWars = st.pastWars || []; st.pastWars.push(summarize(w));
  G.bus.emit('peace', w);
}
function summarize(w) {
  return { id: w.id, name: w.name, start: w.start, end: w.end, attackers: [...w.attackers, ...(w.cap || []).filter(t => w.attackers.includes(t))], defenders: w.defenders, leaderA: w.leaderA, leaderD: w.leaderD, result: w.result, casualties: { ...w.casualties }, battles: (w.battles || []).slice(-40) };
}
function restoreControl(w) {
  const pr = G.state.prov;
  for (let p = 0; p < pr.owner.length; p++) {
    if (pr.owner[p] !== pr.ctrl[p]) {
      const o = tagAt(pr.owner[p]), c = tagAt(pr.ctrl[p]);
      if (o && c && !atWar(o, c)) setController(p, o);
    }
  }
}
// AI peace: winners take what they occupy (prioritising claims), democracies liberate, big losers become puppets
function aiPeace(w, winnerSide, loserSide, results) {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  const winners = w[winnerSide].filter(t => C(t)?.alive);
  const losers = [...new Set([...w[loserSide], ...(w.cap || []).filter(t => !w[winnerSide].includes(t))])].filter(t => C(t)?.alive);
  for (const L of losers) {
    const lc = C(L);
    const lp = owned(L);
    const occupiedBy = new Map();
    let taken = 0;
    for (const p of lp) { const ct = tagAt(pr.ctrl[p]); if (ct && winners.includes(ct)) { if (!occupiedBy.has(ct)) occupiedBy.set(ct, []); occupiedBy.get(ct).push(p); } }
    const occShare = [...occupiedBy.values()].reduce((s, a) => s + a.length, 0) / Math.max(1, lp.length);
    // civil war: winner annexes everything
    if (w.civil) { const victor = winners[0]; annexCountry(victor, L, 'civilwar'); results.push(`${C(victor).name} reunified the country`); continue; }
    for (const [win, ps] of occupiedBy) {
      const wc = C(win);
      let take;
      if (wc.gov === 'democratic' && !w.goal?.conquerDemocracy) {
        // democracies take only claims and liberate cores of others
        take = ps.filter(p => wc.claimProvs?.includes(p) || pr.cores[p]?.includes(win));
        // return occupied cores to winning allies
        for (const p of ps) { const core = pr.cores[p]?.find(t => winners.includes(t) && t !== L); if (core && !take.includes(p)) setOwner(p, core, { cause: 'peace' }); }
      } else if (occShare > 0.85 || lp.length <= 6) take = ps.filter(p => p !== lc.capital || occShare > 0.95);
      else {
        // partial victory: claims, cores and border provinces only, at most a third of the loser
        const prewar = new Set(owned(win));
        take = ps.filter(p => wc.claimProvs?.includes(p) || pr.cores[p]?.includes(win) || W[p].adj.some(n => prewar.has(n)));
        const cap = Math.max(1, Math.ceil(lp.length * 0.34) - taken);
        take = take.slice(0, cap);
      }
      taken += take.length;
      for (const p of take) setOwner(p, win, { cause: 'peace' });
      if (take.length) results.push(`${wc.name} annexed ${take.length} province${take.length > 1 ? 's' : ''} from ${lc.name}`);
    }
    if (!C(L)?.alive) continue;
    const left = owned(L);
    const lead = C(w[winnerSide === 'attackers' ? 'leaderA' : 'leaderD']) || C(winners[0]);
    if (!left.length) { killCountry(L, `${lc.name} ceased to exist after the ${w.name}.`, lead?.tag); continue; }
    if (lead && occShare > 0.6 && !lc.overlord) {
      if (lead.gov === 'democratic') { if (lc.gov !== 'democratic') { changeGovernment(lc, 'democratic', 'peace'); results.push(`democracy was imposed on ${lc.name}`); } }
      else { lc.overlord = lead.tag; lc.subjectType = 'puppet'; if (lc.faction) leaveFaction(L, true); if (lc.gov !== lead.gov && !incompatible(lead.gov, 'democratic')) changeGovernment(lc, lead.gov, 'peace'); results.push(`${lc.name} became a puppet of ${lead.name}`); }
    }
  }
}
// player-dictated deal: {provinces: {pid: tag}, puppets: [tag], govs: {tag: ideo}, release: [nat], reparations: {tag: amount}}
function applyDeal(w, deal, results) {
  for (const p in deal.provinces || {}) { setOwner(+p, deal.provinces[p], { cause: 'peace' }); }
  const n = Object.keys(deal.provinces || {}).length;
  if (n) results.push(`${n} provinces changed hands`);
  for (const nat of deal.release || []) {
    const ps = owned(G.state.tags.find(t => owned(t).length && t !== nat) || '').filter(() => false);
    void ps;
  }
  for (const r of deal.releases || []) { releaseNation(r.nat, r.provs, { from: r.from, how: 'released', puppetOf: r.puppetOf }); results.push(`${C(r.nat).name} was released`); }
  for (const t of deal.puppets || []) { const c = C(t); if (c?.alive) { c.overlord = deal.by; c.subjectType = 'puppet'; if (c.faction) leaveFaction(t, true); results.push(`${c.name} became a puppet`); } }
  for (const t in deal.govs || {}) { const c = C(t); if (c?.alive) { changeGovernment(c, deal.govs[t], 'peace'); results.push(`a ${deal.govs[t]} government was installed in ${c.name}`); } }
  for (const t in deal.reparations || {}) { const c = C(t), by = C(deal.by); if (c?.alive && by) { const amt = deal.reparations[t]; c.debt += amt; by.treasury += amt; results.push(`${c.name} pays reparations`); } }
  for (const t of deal.annexAll || []) { if (C(t)?.alive) { annexCountry(deal.by, t, 'peace'); results.push(`${C(t).name} was annexed`); } }
  for (const t of w.attackers.concat(w.defenders)) if (C(t)?.alive && !owned(t).length) killCountry(t, `${C(t).name} ceased to exist after the ${w.name}.`, deal.by);
}
export function finishPlayerPeace(warId, deal) {
  const w = G.state.wars.find(x => x.id === warId);
  if (!w) return;
  w.pendingPeace = false;
  endWar(w, deal.winnerSide, deal);
}
// Negotiated peace proposals (mid-war)
export function proposePeace(w, fromTag, type) {
  const side = sideOf(w, fromTag);
  const other = side === 'attackers' ? 'defenders' : 'attackers';
  const otherLeader = other === 'attackers' ? w.leaderA : w.leaderD;
  const score = warScore(w, other); // from the other side's view
  const ex = w.exhaustion[other];
  let accept;
  if (type === 'white') accept = score < 0.12 && (ex > 0.25 || score < -0.05) || G.state.sandbox;
  else if (type === 'surrender') accept = true;
  else accept = false;
  if (otherLeader === G.state.player) { G.bus.emit('playerEvent', { id: 'peace_offer', war: w.id, from: fromTag, type }); return { ok: true, msg: 'Offer sent.' }; }
  if (!accept) return { ok: false, msg: `${C(otherLeader).name} refuses (war score ${Math.round(score * 100)}).` };
  if (type === 'white') endWar(w, null);
  else endWar(w, other);
  return { ok: true, msg: 'Peace agreed.' };
}
export function leaveWarSeparate(w, tag) {
  // minor members may sign a separate peace
  const side = sideOf(w, tag);
  w[side] = w[side].filter(t => t !== tag);
  restoreControl(w);
  news(`${C(tag).name} signs a separate peace and leaves the ${w.name}.`, { type: 'peace', tags: [tag] });
}
