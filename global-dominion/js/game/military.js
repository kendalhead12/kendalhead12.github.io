// Global Dominion — military: division templates, recruitment, movement, province battles, supply,
// fleets & naval combat, air wings, generals. Combat is abstract and numerical (no graphic violence).
import { G, C, owned, controlled, modSum, gen, hasUnlock, news, archive, atWar, canEnter, allied, warsOf, sideOf, tagAt, idxOf, setController, provName, enemiesOf, isAtWar } from './core.js';
import { BATS, SHIPS, PLANES, TERRAIN, EQUIP, ERA_GEN } from '../data/rules.js';
import { clamp, gcDist, makeRng, ordinal } from '../util.js';
import { namePoolFor, genPersonName } from '../data/countries.js';
import { TECH } from '../data/techs.js';

// ------------------------------------------------------------------------------------------ templates
export function defaultTemplates(c) {
  const t = [];
  const add = (name, bats, icon) => t.push({ id: G.state.nextId++, name, bats, icon });
  const era = G.state.era;
  if (era === 2026) {
    add('Mechanised Brigade Group', { mech: 6, arm: 2, art: 2, sup: 1 }, 'mech');
    add('Armoured Division', { arm: 6, mech: 3, art: 2, sup: 1 }, 'arm');
    add('Light Infantry Division', { inf: 9, art: 2, sup: 1 }, 'inf');
    add('Marine Division', { mar: 8, art: 2, sup: 1 }, 'mar');
  } else if (era === 1914) {
    add('Infantry Division', { inf: 12, art: 3 }, 'inf');
    add('Cavalry Division', { cav: 6, art: 1 }, 'cav');
    add('Mountain Division', { mtn: 9, art: 1 }, 'mtn');
  } else {
    add('Infantry Division', { inf: 9, art: 1, sup: 1 }, 'inf');
    if (hasUnlock(c, 'arm')) add('Armoured Division', { arm: 4, mot: 4, art: 1, sup: 1 }, 'arm');
    if (hasUnlock(c, 'mot')) add('Motorised Division', { mot: 9, art: 1, sup: 1 }, 'mot');
    add('Mountain Division', { mtn: 9, art: 1 }, 'mtn');
    add('Cavalry Division', { cav: 6 }, 'cav');
    add('Marine Division', { mar: 6, art: 1 }, 'mar');
  }
  return t;
}
const KIND = { inf: 'inf', mtn: 'inf', mar: 'inf', cav: 'inf', mot: 'inf', mech: 'arm', art: 'art', arm: 'arm', sup: 'art' };
export function templateStats(c, tpl) {
  const s = { soft: 0, hard: 0, def: 0, brk: 0, hp: 0, org: 0, orgN: 0, hardness: 0, armor: 0, ap: 0, speed: 99, width: 0, mp: 0, supply: 0, eq: {}, bats: 0 };
  const gInf = gen(c, 'inf'), gArt = gen(c, 'art'), gArm = gen(c, 'arm');
  const gm = k => 1 + 0.5 * ((k === 'arm' ? gArm : k === 'art' ? gArt : gInf) - 1);
  for (const b in tpl.bats) {
    const n = tpl.bats[b], B = BATS[b]; if (!B || !n) continue;
    const m = gm(KIND[b]);
    s.soft += B.soft * n * m; s.hard += B.hard * n * m; s.def += B.def * n * m; s.brk += B.brk * n * m; s.hp += B.hp * n;
    if (B.org) { s.org += B.org * n; s.orgN += n; }
    s.hardness += B.hardness * n; s.armor = Math.max(s.armor, B.armor * m); s.ap = Math.max(s.ap, B.ap * m);
    s.speed = Math.min(s.speed, B.speed + (KIND[b] === 'arm' ? (gArm - 1) * 0.6 : 0)); s.width += B.width * n; s.mp += B.mp * n; s.supply += B.supply * n;
    s.bats += n;
    for (const e in B.eq) s.eq[e] = (s.eq[e] || 0) + B.eq[e] * n;
  }
  s.org = s.orgN ? s.org / s.orgN : 20;
  s.org *= 1 + modSum(c, 'org');
  s.hardness = s.bats ? s.hardness / s.bats : 0;
  const att = 1 + modSum(c, 'land_att'), def = 1 + modSum(c, 'land_def');
  s.soft *= att; s.hard *= att; s.def *= def; s.brk *= def; s.armor *= 1 + modSum(c, 'armor');
  if (s.speed === 99) s.speed = 4;
  return s;
}
export function tplOf(c, id) { return c.templates.find(t => t.id === id) || c.templates[0]; }
const statCache = new Map();
export function divStats(d) {
  const c = C(d.tag);
  const k = d.tag + ':' + d.tpl + ':' + (c.statVer || 0);
  let s = statCache.get(k);
  if (!s) { s = templateStats(c, tplOf(c, d.tpl)); statCache.set(k, s); }
  return s;
}
export function invalidateStats(c) { c.statVer = (c.statVer || 0) + 1; }

// ------------------------------------------------------------------------------------------ generals
const TRAITS = [
  { id: 'offensive', name: 'Offensive Doctrine', fx: { att: 0.1 } }, { id: 'defensive', name: 'Defensive Doctrine', fx: { def: 0.1 } },
  { id: 'logistics', name: 'Logistics Wizard', fx: { supply: 0.2 } }, { id: 'panzer', name: 'Armour Leader', fx: { armAtt: 0.15 } },
  { id: 'mountaineer', name: 'Mountaineer', fx: { terr: 'mountain' } }, { id: 'jungle', name: 'Jungle Rat', fx: { terr: 'jungle' } },
  { id: 'desert', name: 'Desert Fox', fx: { terr: 'desert' } }, { id: 'winter', name: 'Winter Specialist', fx: { terr: 'arctic' } },
  { id: 'urban', name: 'Urban Assault Specialist', fx: { terr: 'urban' } }, { id: 'organizer', name: 'Organiser', fx: { org: 0.1 } },
  { id: 'trickster', name: 'Trickster', fx: { att: 0.05, def: 0.05 } }, { id: 'inspiring', name: 'Inspiring Leader', fx: { org: 0.06, att: 0.04 } },
];
export function makeGeneral(c, rng, kind = 'general') {
  const lang = G.world.provinces[c.capital]?.lang;
  const skill = clamp(Math.round(1 + rng() * rng() * 4.6), 1, 5);
  const g = { id: G.state.nextId++, name: genPersonName(rng, namePoolFor(lang, c.sr)), kind, skill, att: 0, def: 0, log: 0, exp: 0, traits: [], battles: 0, wins: 0 };
  for (let i = 0; i < skill + 2; i++) { const r = rng(); if (r < 0.4) g.att++; else if (r < 0.8) g.def++; else g.log++; }
  const nT = rng() < 0.6 ? 1 : 2;
  for (let i = 0; i < nT; i++) { const t = rng.pick(TRAITS); if (!g.traits.includes(t.id)) g.traits.push(t.id); }
  return g;
}
export const TRAIT_INFO = Object.fromEntries(TRAITS.map(t => [t.id, t]));
function generalOf(d) {
  if (!d.army) return null;
  const c = C(d.tag); const a = c.armies?.find(x => x.id === d.army);
  return a ? c.generals.find(g => g.id === a.gen) : null;
}

// ------------------------------------------------------------------------------------------ units
export function spawnDivision(c, tplId, pid, opts = {}) {
  const st = G.state;
  const id = st.nextId++;
  const tpl = tplOf(c, tplId);
  c.divCount = (c.divCount || 0) + 1;
  const d = { id, tag: c.tag, tpl: tpl.id, name: opts.name || `${ordinal(c.divCount)} ${tpl.name.replace(' Division', '').replace(' Brigade Group', '')} Div.`, prov: pid, str: opts.str ?? 1, org: opts.org ?? 1, eq: opts.eq ?? 1, exp: 0.05, path: [], state: 'idle', moveProg: 0, entrench: 0, army: null, born: st.day };
  st.divisions[id] = d;
  markDivs();
  return d;
}
const dIdx = { ver: -2, state: null, prov: new Map(), tag: new Map() };
export function markDivs() { G.cache.divVer = (G.cache.divVer || 0) + 1; }
function ensureIdx() {
  const v = G.cache.divVer || 0;
  if (dIdx.ver === v && dIdx.state === G.state) return;
  dIdx.ver = v; dIdx.state = G.state; dIdx.prov.clear(); dIdx.tag.clear();
  for (const id in G.state.divisions) {
    const d = G.state.divisions[id];
    let a = dIdx.prov.get(d.prov); if (!a) dIdx.prov.set(d.prov, a = []); a.push(d);
    let b = dIdx.tag.get(d.tag); if (!b) dIdx.tag.set(d.tag, b = []); b.push(d);
  }
}
export function divisionsOf(tag) { ensureIdx(); return (dIdx.tag.get(tag) || []).slice(); }
export function divsAt(pid) { ensureIdx(); return (dIdx.prov.get(pid) || []).slice(); }
export function removeDivision(d) { delete G.state.divisions[d.id]; markDivs(); for (const b of Object.values(G.state.battles)) { b.att = b.att.filter(x => x !== d.id); b.def = b.def.filter(x => x !== d.id); } }

export function addShip(c, type, zone) {
  const st = G.state;
  let f = Object.values(st.fleets).find(f => f.tag === c.tag && !f.away);
  if (!f) f = createFleet(c, zone ?? homeZone(c), `${c.adj} Fleet`);
  f.ships[type] = (f.ships[type] || 0) + 1;
  news(`${c.name} commissions a new ${SHIPS[type].name.toLowerCase()}.`, { type: 'military', tags: [c.tag] });
}
export function createFleet(c, zone, name) {
  const id = G.state.nextId++;
  const f = { id, tag: c.tag, name, zone, ships: {}, hp: 1, org: 1, mission: 'patrol', path: [], moveProg: 0 };
  G.state.fleets[id] = f; return f;
}
export function homeZone(c) {
  const W = G.world.provinces;
  if (c.capital >= 0 && W[c.capital].seaZones.length) return W[c.capital].seaZones[0];
  for (const p of owned(c.tag)) if (W[p].seaZones.length && G.state.prov.port[p] > 0) return W[p].seaZones[0];
  for (const p of owned(c.tag)) if (W[p].seaZones.length) return W[p].seaZones[0];
  return -1;
}
export function createWing(c, type, n, base, mission = 'superiority') {
  const id = G.state.nextId++;
  const w = { id, tag: c.tag, type, n, base, target: base, mission, eff: 1 };
  G.state.wings[id] = w; return w;
}
export function fleetPower(f, c) {
  let att = 0, def = 0, sub = 0, hp = 0, n = 0;
  const g = 1 + 0.25 * (gen(c || C(f.tag), 'nav') - 1);
  for (const t in f.ships) { const s = SHIPS[t], k = f.ships[t]; if (!k) continue; att += s.att * k; def += s.def * k; sub += s.sub * k; hp += s.hp * k; n += k; }
  const c2 = c || C(f.tag);
  return { att: att * g * (1 + modSum(c2, 'nav_att')) * f.hp, def: def * g * (1 + modSum(c2, 'nav_def')), sub, hp, n };
}

export function militaryUpkeep(c) {
  const fv = G.state.fVal;
  const gArmy = (gen(c, 'inf') + gen(c, 'arm')) / 2;
  const gf = Math.pow(1.55, Math.max(0, gArmy - 2));
  let divs = 0;
  for (const id in G.state.divisions) { const d = G.state.divisions[id]; if (d.tag === c.tag) divs += 0.4 + 0.6 * d.str; }
  let ships = 0;
  for (const id in G.state.fleets) { const f = G.state.fleets[id]; if (f.tag !== c.tag) continue; for (const t in f.ships) ships += (SHIPS[t]?.upkeep || 0) * f.ships[t]; }
  let planes = 0;
  for (const id in G.state.wings) { const w = G.state.wings[id]; if (w.tag === c.tag) planes += w.n; }
  const gn = Math.pow(1.45, Math.max(0, gen(c, 'nav') - 2)), ga = Math.pow(1.55, Math.max(0, gen(c, 'air') - 2));
  const training = (c.training || []).length * 0.5;
  return fv * (divs * 0.03 * gf + training * 0.03 * gf + ships * gn + planes * 0.00012 * ga);
}
export function unitOilUse(c) {
  let oil = 0;
  for (const id in G.state.divisions) { const d = G.state.divisions[id]; if (d.tag !== c.tag) continue; const tpl = tplOf(c, d.tpl); oil += ((tpl.bats.arm || 0) * 0.08 + (tpl.bats.mot || 0) * 0.03 + (tpl.bats.mech || 0) * 0.05) * (d.state === 'idle' ? 0.3 : 1); }
  for (const id in G.state.fleets) { const f = G.state.fleets[id]; if (f.tag !== c.tag) continue; for (const t in f.ships) oil += f.ships[t] * 0.06; }
  for (const id in G.state.wings) { const w = G.state.wings[id]; if (w.tag === c.tag) oil += w.n * 0.0015; }
  return oil;
}
export function militaryStrength(c) {
  let land = 0;
  for (const id in G.state.divisions) { const d = G.state.divisions[id]; if (d.tag !== c.tag) continue; const s = divStats(d); land += (s.soft + s.hard * 2 + s.def * 0.5 + s.brk * 0.5) * d.str * (0.5 + 0.5 * d.eq); }
  let nav = 0;
  for (const id in G.state.fleets) { const f = G.state.fleets[id]; if (f.tag === c.tag) { const p = fleetPower(f, c); nav += p.att + p.def; } }
  let air = 0;
  for (const id in G.state.wings) { const w = G.state.wings[id]; if (w.tag === c.tag) air += w.n * (1 + 0.3 * (gen(c, 'air') - 1)); }
  const nukes = hasUnlock(c, 'nuke') ? 2000 : 0;
  return { land, nav, air, total: land + nav * 2.5 + air * 0.8 + nukes };
}

// ------------------------------------------------------------------------------------------ init
export function initMilitary(c, spec, era) {
  const st = G.state;
  const rng = makeRng(st.seed ^ (c.idx * 7919));
  const g0 = ERA_GEN[era] || 2;
  c.baseGen = { inf: Math.max(1, g0 - Math.floor((c.techLag || 0) / 12)), art: Math.max(1, g0 - Math.floor((c.techLag || 0) / 12)), arm: Math.max(1, g0 - 1 - Math.floor((c.techLag || 0) / 10)), air: Math.max(1, g0 - Math.floor((c.techLag || 0) / 12)), nav: Math.max(1, g0 - Math.floor((c.techLag || 0) / 12)) };
  // techs already add generations; base gen only covers what the tech tree does not
  for (const k in c.baseGen) c.baseGen[k] = Math.max(1, c.baseGen[k] - techGenCount(c, k));
  c.templates = defaultTemplates(c);
  c.generals = [];
  const corePop = c.corePop || c.pop;
  let nDiv = spec.div;
  if (nDiv == null) {
    if (era === 2026) nDiv = Math.round(corePop / 15e6 + Math.sqrt(c.gdp / 1e9) / 10);
    else nDiv = Math.round(Math.min(45, corePop / 1.4e6 * 0.45 * Math.pow(Math.max(500, c.gdp / Math.max(1, c.pop)) / 3000, 0.3)));
    if (c.overlord || c.pop < 2e5) nDiv = Math.min(nDiv, 2);
  }
  nDiv = Math.max(c.pop > 5e5 ? 1 : 0, nDiv);
  c.armies = [];
  const nGen = clamp(Math.round(2 + nDiv / 12), 1, 14);
  for (let i = 0; i < nGen; i++) c.generals.push(makeGeneral(c, rng));
  c.admirals = [];
  // division mix by era
  const tpls = c.templates;
  const inf = tpls.find(t => t.icon === 'inf') || tpls[0];
  const arm = tpls.find(t => t.icon === 'arm'), mot = tpls.find(t => t.icon === 'mot'), mech = tpls.find(t => t.icon === 'mech'), mtn = tpls.find(t => t.icon === 'mtn'), cav = tpls.find(t => t.icon === 'cav');
  const mix = [];
  for (let i = 0; i < nDiv; i++) {
    let t = inf;
    const r = rng();
    if (era === 2026) t = r < 0.2 && arm ? arm : r < 0.75 && mech && c.gdp > 1e11 ? mech : inf;
    else if (era !== 1914) {
      const armShare = { DEU: 0.12, SOV: 0.08, FRA: 0.05, GBR: 0.08, USA: 0.06, ITA: 0.04, JPN: 0.02 }[c.tag] || 0;
      const motShare = { DEU: 0.06, GBR: 0.05, USA: 0.08, FRA: 0.04, SOV: 0.03, ITA: 0.04 }[c.tag] || 0;
      if (arm && r < armShare) t = arm; else if (mot && r < armShare + motShare) t = mot;
      else if (mtn && r > 0.93) t = mtn; else if (cav && r > 0.88 && r <= 0.93) t = cav;
    } else { if (cav && r > 0.9) t = cav; else if (mtn && r > 0.86) t = mtn; }
    mix.push(t);
  }
  c.pendingDeploy = mix.map(t => t.id);
  // equipment stockpile
  c.equip = {};
  for (const t of mix) { const s = templateStats(c, t); for (const e in s.eq) c.equip[e] = (c.equip[e] || 0) + s.eq[e] * 0.25; }
  for (const e in c.equip) c.equip[e] = Math.round(c.equip[e]);
  // production lines
  const m = Math.max(0, Math.round(c.mil));
  c.production = [];
  if (m > 0) {
    const lines = [['inf', 0.36], ['sup', 0.2], [hasUnlock(c, 'arm') ? 'arm' : 'inf', 0.14], [hasUnlock(c, 'mot') ? 'mot' : 'sup', 0.1], ['ftr', 0.14], [hasUnlock(c, 'bmb') ? 'bmb' : 'ftr', 0.06]];
    let left = m;
    for (const [type, share] of lines) {
      const f = Math.max(0, Math.min(left, Math.round(m * share)));
      if (!f) continue;
      const ex = c.production.find(l => l.type === type);
      if (ex) ex.fac += f; else c.production.push({ type, fac: f, eff: 0.5, prog: 0 });
      left -= f;
    }
    if (left > 0) { if (c.production[0]) c.production[0].fac += left; else c.production.push({ type: 'inf', fac: left, eff: 0.5, prog: 0 }); }
  }
  // navy
  const z = homeZone(c);
  if (z >= 0) {
    const navy = spec.navy || defaultNavy(c, era);
    const total = Object.values(navy).reduce((a, b) => a + b, 0);
    if (total > 0) {
      const nFleets = total > 120 ? 3 : total > 40 ? 2 : 1;
      const zones = [z, ...secondaryZones(c, z)];
      for (let i = 0; i < nFleets; i++) {
        const f = createFleet(c, zones[i % zones.length], nFleets === 1 ? `${c.adj} Navy` : [`${c.adj} Home Fleet`, `${c.adj} Second Fleet`, `${c.adj} Third Fleet`][i]);
        for (const t in navy) { if (!SHIPS[t]) continue; const k = Math.round(navy[t] / nFleets + (i === 0 ? navy[t] % nFleets : 0) * 0); if (k > 0) f.ships[t] = k; }
      }
      c.admirals.push(makeGeneral(c, rng, 'admiral'));
    }
  }
  c.shipQueue = [];
  // air
  const air = spec.air || defaultAir(c, era);
  for (const t in air) if (air[t] > 0) createWing(c, t, air[t], c.capital, t === 'ftr' ? 'superiority' : t === 'cas' ? 'cas' : 'idle');
}
function techGenCount(c, kind) { let n = 0; for (const id in c.techs) { const t = TECH[id]; if (t?.fx['gen_' + kind]) n += t.fx['gen_' + kind]; } return n; }
function defaultNavy(c, era) {
  const T = (c.civ + c.mil + c.dock);
  if (T < 2) return {};
  const k = era === 2026 ? 0.15 : 0.6;
  return { dd: Math.round(T * 0.5 * k), ss: Math.round(T * 0.2 * k), cr: Math.round(T * 0.07 * k), bb: era !== 2026 && T > 25 ? Math.round(T * 0.04) : 0 };
}
function defaultAir(c, era) {
  const T = c.civ + c.mil;
  if (era === 1914) return { ftr: Math.round(T * 2) };
  if (era === 2026) return { ftr: Math.round(T * 3 + c.gdp / 2e10), cas: Math.round(T * 0.6) };
  return { ftr: Math.round(T * 7), bmb: Math.round(T * 2.5) };
}
function secondaryZones(c, z0) {
  const W = G.world.provinces, zs = new Map();
  for (const p of owned(c.tag)) for (const z of W[p].seaZones) if (z !== z0) zs.set(z, (zs.get(z) || 0) + G.state.prov.port[p] + 1);
  return [...zs.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]).filter(z => gcDist(G.world.seaZones[z].lon, G.world.seaZones[z].lat, G.world.seaZones[z0].lon, G.world.seaZones[z0].lat) > 1500).slice(0, 2);
}
// Called once diplomacy (wars, neighbours) is known: place the initial divisions
export function deployInitialArmies() {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  for (const t of st.tags) {
    const c = st.countries[t];
    if (!c.alive || !c.pendingDeploy?.length) continue;
    const ids = controlled(t).filter(p => pr.owner[p] === c.idx);
    if (!ids.length) continue;
    const enemies = new Set(enemiesOf(t));
    const weights = ids.map(p => {
      let w = 0.2;
      for (const n of W[p].adj) {
        const o = tagAt(pr.ctrl[n]);
        if (o && o !== t) w += enemies.has(o) ? 6 : (allied(t, o) ? 0.2 : 1);
      }
      if (p === c.capital) w += 2;
      return w;
    });
    const tot = weights.reduce((a, b) => a + b, 0);
    c.pendingDeploy.forEach((tplId, i) => {
      let r = ((i * 0.618034) % 1) * tot, k = 0;
      for (; k < ids.length - 1; k++) { r -= weights[k]; if (r <= 0) break; }
      spawnDivision(c, tplId, ids[k], { str: 0.95, eq: 0.9 });
    });
    c.pendingDeploy = null;
    organizeArmies(c);
  }
}
export function organizeArmies(c) {
  const divs = divisionsOf(c.tag).filter(d => !d.army);
  if (!c.generals.length) return;
  c.armies = c.armies || [];
  const free = c.generals.filter(g => !c.armies.some(a => a.gen === g.id));
  let k = 0;
  while (divs.length && free.length) {
    const g = free.shift();
    const a = { id: G.state.nextId++, name: `${ordinal(c.armies.length + 1)} Army`, gen: g.id };
    c.armies.push(a);
    for (let i = 0; i < 24 && divs.length; i++) divs.shift().army = a.id;
    k++;
  }
}

// ------------------------------------------------------------------------------------------ recruitment
export function recruit(c, tplId, pid, n = 1) {
  const pr = G.state.prov;
  if (pr.owner[pid] !== c.idx || pr.ctrl[pid] !== c.idx) return 'Divisions must be trained in your own territory';
  const tpl = tplOf(c, tplId);
  const s = templateStats(c, tpl);
  for (let i = 0; i < n; i++) {
    if (c.manpower < s.mp) return 'Not enough manpower';
    c.manpower -= s.mp;
    c.training = c.training || [];
    c.training.push({ tpl: tpl.id, prov: pid, days: G.state.era === 2026 ? 120 : 90, total: G.state.era === 2026 ? 120 : 90 });
  }
  return null;
}
export function trainingDay(c) {
  if (!c.training?.length) return;
  for (let i = 0; i < c.training.length; i++) {
    const q = c.training[i];
    q.days--;
    if (q.days <= 0) {
      const tpl = tplOf(c, q.tpl); const s = templateStats(c, tpl);
      let fill = 1;
      for (const e in s.eq) { const have = c.equip[e] || 0; fill = Math.min(fill, have / s.eq[e]); }
      fill = clamp(fill, 0.25, 1);
      for (const e in s.eq) c.equip[e] = Math.max(0, (c.equip[e] || 0) - s.eq[e] * fill);
      let pid = q.prov;
      if (G.state.prov.ctrl[pid] !== c.idx) pid = c.capital;
      const d = spawnDivision(c, q.tpl, pid, { str: 1, eq: fill, org: 0.6 });
      const a = c.armies?.find(a => divisionsOf(c.tag).filter(x => x.army === a.id).length < 24);
      if (a) d.army = a.id;
      c.training.splice(i, 1); i--;
      G.bus.emit('division', d);
    }
  }
}
// daily reinforcement: manpower & equipment flow back into understrength divisions
export function reinforceDay(c) {
  const divs = divisionsOf(c.tag);
  for (const d of divs) {
    if (d.str >= 0.999 && d.eq >= 0.999) continue;
    if (d.state === 'attack' || G.state.battles[d.prov]) continue;
    const s = divStats(d);
    const needStr = Math.min(1 - d.str, 0.04);
    const mp = needStr * s.mp;
    if (needStr > 0 && c.manpower > mp) { c.manpower -= mp; d.str += needStr; }
    const needEq = Math.min(1 - d.eq, 0.04);
    if (needEq > 0) {
      let ok = 1;
      for (const e in s.eq) { const req = s.eq[e] * needEq; if ((c.equip[e] || 0) < req) ok = Math.min(ok, (c.equip[e] || 0) / req); }
      if (ok > 0) { for (const e in s.eq) c.equip[e] = Math.max(0, (c.equip[e] || 0) - s.eq[e] * needEq * ok); d.eq = Math.min(1, d.eq + needEq * ok); }
    }
  }
}

// ------------------------------------------------------------------------------------------ pathfinding
function travelDays(d, from, to) {
  const W = G.world.provinces, pr = G.state.prov;
  const s = divStats(d);
  const km = gcDist(W[from].lon, W[from].lat, W[to].lon, W[to].lat);
  const terr = TERRAIN[W[to].terrain] || TERRAIN.plains;
  const kmh = s.speed * terr.move * (0.65 + 0.045 * pr.infra[to]) * (1 + modSum(C(d.tag), 'supply') * 0.3);
  const sea = !W[from].adj.includes(to);
  if (sea) return Math.max(2, km / 420);
  return Math.max(0.6, km / (kmh * 11));
}
class Heap { constructor() { this.a = []; } push(x, p) { this.a.push([p, x]); let i = this.a.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (this.a[j][0] <= this.a[i][0]) break; [this.a[i], this.a[j]] = [this.a[j], this.a[i]]; i = j; } }
  pop() { const top = this.a[0]; const last = this.a.pop(); if (this.a.length) { this.a[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < this.a.length && this.a[l][0] < this.a[m][0]) m = l; if (r < this.a.length && this.a[r][0] < this.a[m][0]) m = r; if (m === i) break; [this.a[i], this.a[m]] = [this.a[m], this.a[i]]; i = m; } } return top[1]; }
  get size() { return this.a.length; } }
// sea links between coastal provinces that share a sea zone (static, cached)
const seaLinkCache = new Map();
function seaLinks(pid) {
  let r = seaLinkCache.get(pid);
  if (r) return r;
  const W = G.world;
  const p = W.provinces[pid];
  const out = new Set();
  if (p.coastal) for (const z of p.seaZones) for (const q of W.seaZones[z].provs) out.add(q);
  out.delete(pid);
  r = [...out]; seaLinkCache.set(pid, r);
  return r;
}
const seaCtl = { day: -1, m: new Map() };
export function seaControl(tag, z) {
  // ratio of friendly to hostile naval power in zone (1 = uncontested), cached per day
  if (seaCtl.day !== G.state.day) { seaCtl.day = G.state.day; seaCtl.m.clear(); }
  const k = tag + '@' + z;
  let v = seaCtl.m.get(k);
  if (v !== undefined) return v;
  let own = 0, foe = 0;
  for (const id in G.state.fleets) {
    const f = G.state.fleets[id]; if (f.zone !== z) continue;
    const p = fleetPower(f).att;
    if (f.tag === tag || allied(f.tag, tag)) own += p; else if (atWar(f.tag, tag)) foe += p;
  }
  v = foe <= 0 ? 1 : own / (own + foe);
  seaCtl.m.set(k, v);
  return v;
}
export function findPath(d, target, opts = {}) {
  if (opts.sea !== false) { const land = findPath(d, target, { ...opts, sea: false }); if (land) return land; if (!G.world.provinces[target].coastal) return null; }
  const W = G.world.provinces;
  const start = d.prov;
  if (start === target) return [];
  const tag = d.tag;
  const allowSea = opts.sea !== false;
  const dist = new Map([[start, 0]]), prev = new Map();
  const h = new Heap(); h.push(start, 0);
  const tg = W[target];
  let found = false, it = 0;
  while (h.size && it++ < 6000) {
    const u = h.pop();
    if (u === target) { found = true; break; }
    const du = dist.get(u);
    const nbrs = W[u].adj.map(v => [v, false]);
    if (allowSea && (G.state.prov.port[u] > 0 || u === start) && W[u].coastal) for (const v of seaLinks(u)) nbrs.push([v, true]);
    for (const [v, sea] of nbrs) {
      if (v !== target && !canEnter(tag, v)) continue;
      if (v === target && !canEnter(tag, v)) continue;
      if (sea) {
        // need naval control of a shared zone
        const z = W[u].seaZones.find(z => W[v].seaZones.includes(z)) ?? W[u].seaZones[0];
        if (seaControl(tag, z) < 0.5) continue;
      }
      const cost = du + travelDays(d, u, v) + (sea ? 6 : 0);
      if (cost < (dist.get(v) ?? Infinity)) {
        dist.set(v, cost); prev.set(v, u);
        const hcost = gcDist(W[v].lon, W[v].lat, tg.lon, tg.lat) / 300;
        h.push(v, cost + hcost);
      }
    }
  }
  if (!found) return null;
  const path = [];
  let x = target;
  while (x !== start) { path.unshift(x); x = prev.get(x); }
  return path;
}
export function orderMove(d, target, opts = {}) {
  if (d.state === 'train') return false;
  const path = findPath(d, target, opts);
  if (!path) return false;
  d.path = path; d.moveProg = 0; d.state = path.length ? 'move' : 'idle'; d.entrench = 0;
  if (d.state === 'move') d.moveDays = travelDays(d, d.prov, path[0]);
  return true;
}

// ------------------------------------------------------------------------------------------ daily land warfare
function hostileDivsIn(pid, tag) { return divsAt(pid).filter(x => atWar(x.tag, tag)); }
export function landDay() {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  // movement
  for (const id in st.divisions) {
    const d = st.divisions[id];
    if (d.state === 'retreat') { d.org = Math.min(1, d.org + 0.01); }
    if ((d.state !== 'move' && d.state !== 'retreat') || !d.path.length) { if (d.state === 'move' || d.state === 'retreat') d.state = 'idle'; continue; }
    const next = d.path[0];
    // blocked? enemy units ahead -> attack
    const enemies = hostileDivsIn(next, d.tag);
    if (enemies.length && d.state !== 'retreat') {
      d.state = 'attack'; d.target = next; d.amphib = !W[d.prov].adj.includes(next);
      startBattle(next, d);
      continue;
    }
    if (!canEnter(d.tag, next)) { d.path = []; d.state = 'idle'; continue; }
    d.moveProg += 1 / Math.max(0.5, d.moveDays || 1);
    if (d.moveProg >= 1) {
      const from = d.prov;
      d.prov = next; d.path.shift(); d.moveProg = 0; d.entrench = 0; markDivs();
      onEnter(d, next, from);
      if (d.path.length) d.moveDays = travelDays(d, d.prov, d.path[0]);
      else d.state = 'idle';
    }
  }
  // battles
  for (const k in st.battles) battleDay(st.battles[k]);
  // organisation, entrenchment & supply
  supplyDay();
}
function onEnter(d, pid, from) {
  const st = G.state, pr = st.prov;
  const ctrl = tagAt(pr.ctrl[pid]);
  if (ctrl && atWar(d.tag, ctrl) && !hostileDivsIn(pid, d.tag).length) {
    const owner = tagAt(pr.owner[pid]);
    let newCtrl = d.tag;
    if (owner && owner !== d.tag && (allied(owner, d.tag) || warsOf(d.tag).some(w => w[sideOf(w, d.tag)].includes(owner)))) newCtrl = owner;
    setController(pid, newCtrl, from);
    const c = C(d.tag);
    c.milStats = c.milStats || {}; c.milStats.captured = (c.milStats.captured || 0) + 1;
  }
}
export function startBattle(pid, attacker) {
  const st = G.state;
  let b = st.battles[pid];
  const defTag = tagAt(st.prov.ctrl[pid]);
  if (!b) {
    b = st.battles[pid] = { prov: pid, att: [], def: [], start: st.day, attTag: attacker.tag, defTag, days: 0, losses: { att: 0, def: 0 } };
  }
  if (!b.att.includes(attacker.id)) b.att.push(attacker.id);
  return b;
}
function battleDay(b) {
  const st = G.state, W = G.world.provinces, pr = st.prov;
  b.days++;
  const att = b.att.map(id => st.divisions[id]).filter(d => d && d.state === 'attack' && d.target === b.prov && d.org > 0.05);
  const defAll = divsAt(b.prov).filter(d => att.length && atWar(d.tag, att[0].tag));
  if (!att.length) { endBattle(b, 'def'); return; }
  if (!defAll.length) { endBattle(b, 'att'); return; }
  const terr = TERRAIN[W[b.prov].terrain] || TERRAIN.plains;
  const width = (G.state.era === 2026 ? 90 : 80) * terr.width * 1.5;
  const pick = (arr) => { const out = []; let w = 0; for (const d of [...arr].sort((a, x) => x.org - a.org)) { const s = divStats(d); if (w + s.width > width && out.length) break; out.push(d); w += s.width; } return out; };
  const A = pick(att), D = pick(defAll);
  const side = (divs, isAtt) => {
    let soft = 0, hard = 0, def = 0, brk = 0, hardness = 0, armor = 0, ap = 0, n = 0, org = 0;
    for (const d of divs) {
      const s = divStats(d), k = d.str * (0.35 + 0.65 * d.eq) * (0.85 + 0.3 * d.exp);
      const g = generalOf(d);
      let gm = 1 + (g ? g.skill * 0.04 + (isAtt ? g.att : g.def) * 0.02 : 0);
      if (g?.traits.includes('offensive') && isAtt) gm += 0.1; if (g?.traits.includes('defensive') && !isAtt) gm += 0.1;
      if (g && g.traits.some(t => TRAIT_INFO[t]?.fx.terr === W[b.prov].terrain)) gm += 0.12;
      const sup = d.supply ?? 1;
      soft += s.soft * k * gm * (0.5 + 0.5 * sup); hard += s.hard * k * gm * (0.5 + 0.5 * sup); def += s.def * k * gm; brk += s.brk * k * gm;
      hardness += s.hardness; armor += s.armor; ap = Math.max(ap, s.ap); n++; org += d.org;
    }
    return { soft, hard, def, brk, hardness: n ? hardness / n : 0, armor: n ? armor / n : 0, ap, n, org };
  };
  const a = side(A, true), d = side(D, false);
  const fort = pr.fort[b.prov];
  let attMod = terr.att * (1 - fort * 0.1) * (1 + airBonus(b.prov, A[0].tag) - airBonus(b.prov, D[0].tag) * 0.5);
  if (D.some(x => (x.entrench || 0) > 4)) attMod *= 0.9;
  const amphib = A.some(x => x.amphib);
  if (amphib) attMod *= 0.55;
  if (a.armor > d.ap) attMod *= 1.15;
  const aAtt = (a.soft * (1 - d.hardness) + a.hard * d.hardness) * attMod + casSupport(b.prov, A[0].tag);
  const dAtt = (d.soft * (1 - a.hardness) + d.hard * a.hardness) * (1 + airBonus(b.prov, D[0].tag) * 0.6) + casSupport(b.prov, D[0].tag);
  const hitsD = 0.1 * Math.min(aAtt, d.def) + 0.4 * Math.max(0, aAtt - d.def);
  const hitsA = 0.1 * Math.min(dAtt, a.brk) + 0.4 * Math.max(0, dAtt - a.brk);
  const armorF = (side, other) => side.armor > other.ap ? 0.6 : 1;
  applyHits(D, hitsD * armorF(d, a), b, 'def');
  applyHits(A, hitsA * armorF(a, d), b, 'att');
  // defenders that broke retreat
  for (const x of D) if (x.org <= 0.04) retreat(x, b);
  for (const x of A) if (x.org <= 0.08) { x.state = 'idle'; x.path = []; x.target = null; }
  const defLeft = divsAt(b.prov).filter(x => atWar(x.tag, A[0].tag) && x.state !== 'retreat');
  if (!defLeft.length) endBattle(b, 'att');
}
function applyHits(divs, hits, b, sideKey) {
  if (!divs.length) return;
  const per = hits / divs.length;
  for (const d of divs) {
    const s = divStats(d);
    const orgDmg = per * 0.55 / Math.max(10, s.org);
    const hpDmg = per * 0.16 / Math.max(5, s.hp);
    d.org = Math.max(0, d.org - orgDmg);
    const lost = Math.min(d.str, hpDmg);
    d.str -= lost; d.eq = Math.max(0, d.eq - lost * 0.5);
    d.exp = Math.min(1, d.exp + 0.002);
    const cas = lost * s.mp * 0.65;
    b.losses[sideKey] += cas;
    recordCasualties(d.tag, cas);
    if (d.str < 0.05) destroyDivision(d, 'shattered');
  }
}
function recordCasualties(tag, n) {
  const c = C(tag); c.milStats = c.milStats || {}; c.milStats.losses = (c.milStats.losses || 0) + n;
  c.warLosses = (c.warLosses || 0) + n;
  for (const w of warsOf(tag)) { w.casualties = w.casualties || {}; w.casualties[tag] = (w.casualties[tag] || 0) + n; }
}
function destroyDivision(d, why) {
  const c = C(d.tag);
  c.milStats = c.milStats || {}; c.milStats.divLost = (c.milStats.divLost || 0) + 1;
  removeDivision(d);
  if (why === 'encircled') news(`The ${d.name} of ${c.name} was encircled at ${provName(d.prov)} and forced to surrender.`, { type: 'military', tags: [d.tag], prov: d.prov });
}
function retreat(d, b) {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  const opts = W[d.prov].adj.filter(v => {
    const ct = tagAt(pr.ctrl[v]);
    return ct && (ct === d.tag || allied(ct, d.tag)) && !st.battles[v] && !divsAt(v).some(x => atWar(x.tag, d.tag));
  });
  if (!opts.length) { destroyDivision(d, 'encircled'); return; }
  const to = opts.sort((x, y) => divsAt(x).length - divsAt(y).length)[0];
  d.path = [to]; d.state = 'retreat'; d.moveProg = 0; d.moveDays = 1.5; d.org = Math.max(d.org, 0.02);
}
function endBattle(b, winner) {
  const st = G.state, W = G.world.provinces;
  delete st.battles[b.prov];
  const attackers = b.att.map(id => st.divisions[id]).filter(Boolean);
  const big = b.losses.att + b.losses.def > (st.era === 2026 ? 3000 : 8000) || b.days > 6;
  if (winner === 'att') {
    for (const d of attackers) if (d.state === 'attack' && d.target === b.prov && d.org > 0.08) {
      // move in
      const from = d.prov;
      d.prov = b.prov; markDivs(); d.state = d.path.length > 1 ? 'move' : 'idle';
      if (d.path[0] === b.prov) d.path.shift();
      if (d.path.length) { d.moveProg = 0; d.moveDays = travelDays(d, d.prov, d.path[0]); }
      d.target = null;
      onEnter(d, b.prov, from);
    }
  } else for (const d of attackers) if (d.state === 'attack') { d.state = 'idle'; d.path = []; d.target = null; }
  const atkC = C(b.attTag), defC = C(b.defTag);
  for (const [c, won] of [[atkC, winner === 'att'], [defC, winner !== 'att']]) {
    if (!c) continue; c.milStats = c.milStats || {}; c.milStats[won ? 'won' : 'lost'] = (c.milStats[won ? 'won' : 'lost'] || 0) + 1;
  }
  for (const d of attackers) { const g = generalOf(d); if (g) { g.battles++; if (winner === 'att') g.wins++; g.exp = Math.min(1, g.exp + 0.02); if (g.exp >= 1 && g.skill < 5) { g.skill++; g.exp = 0; } } }
  if (big) {
    const name = `Battle of ${provName(b.prov)}`;
    const rec = { day: st.day, name, prov: b.prov, att: b.attTag, def: b.defTag, winner: winner === 'att' ? b.attTag : b.defTag, losses: { ...b.losses }, days: b.days };
    for (const w of warsOf(b.attTag)) if (w[sideOf(w, b.attTag) === 'attackers' ? 'defenders' : 'attackers'].includes(b.defTag)) { w.battles = w.battles || []; w.battles.push(rec); if (w.battles.length > 200) w.battles.shift(); }
    if (b.losses.att + b.losses.def > (st.era === 2026 ? 15000 : 40000)) archive('battle', `${name}: ${C(rec.winner)?.name} defeated ${C(rec.winner === b.attTag ? b.defTag : b.attTag)?.name} (${Math.round((b.losses.att + b.losses.def) / 1000)}k casualties).`, [b.attTag, b.defTag], { prov: b.prov });
  }
}
function supplyDay() {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  const demand = new Map();
  for (const id in st.divisions) { const d = st.divisions[id]; demand.set(d.prov, (demand.get(d.prov) || 0) + divStats(d).supply); }
  for (const id in st.divisions) {
    const d = st.divisions[id];
    const p = d.prov, ct = tagAt(pr.ctrl[p]);
    const friendly = ct === d.tag || (ct && allied(ct, d.tag));
    const terr = TERRAIN[W[p].terrain] || TERRAIN.plains;
    const cap = (1.2 + pr.infra[p] * 0.5 + pr.rail[p] * 0.5 + pr.port[p] * 0.2) * terr.supply * (friendly ? 1 : 0.55) * (1 + modSum(C(d.tag), 'supply'));
    const ratio = clamp(cap / Math.max(0.1, demand.get(p)), 0.2, 1);
    d.supply = ratio;
    if (d.state === 'idle') d.entrench = Math.min(10, (d.entrench || 0) + 0.25);
    const inBattle = st.battles[p] || d.state === 'attack';
    if (!inBattle) d.org = Math.min(1, d.org + (d.state === 'move' ? 0.01 : 0.045) * ratio);
    if (ratio < 0.7) { d.str = Math.max(0.05, d.str - (0.7 - ratio) * 0.004); }
  }
}

// ------------------------------------------------------------------------------------------ air
function coverage(w, pid) { const W = G.world.provinces; const P = PLANES[w.type]; return gcDist(W[w.target].lon, W[w.target].lat, W[pid].lon, W[pid].lat) < 420 && gcDist(W[w.base].lon, W[w.base].lat, W[w.target].lon, W[w.target].lat) < P.range; }
function airPower(pid, tag) {
  let p = 0;
  for (const id in G.state.wings) { const w = G.state.wings[id]; if ((w.tag === tag || allied(w.tag, tag)) && w.mission === 'superiority' && w.type === 'ftr' && coverage(w, pid)) p += w.n * (1 + 0.3 * (gen(C(w.tag), 'air') - 1)) * (1 + modSum(C(w.tag), 'air_att')); }
  return p;
}
function airBonus(pid, tag) {
  const mine = airPower(pid, tag);
  let foe = 0;
  for (const e of enemiesOf(tag)) foe += airPower(pid, e);
  if (mine + foe <= 0) return 0;
  return clamp((mine - foe) / (mine + foe) * 0.18, -0.18, 0.18);
}
function casSupport(pid, tag) {
  let s = 0;
  for (const id in G.state.wings) { const w = G.state.wings[id]; if (w.tag === tag && w.type === 'cas' && w.mission === 'cas' && coverage(w, pid)) s += w.n * 0.06 * (1 + 0.3 * (gen(C(w.tag), 'air') - 1)); }
  return s;
}
export function airDay() {
  const st = G.state, pr = st.prov, W = G.world.provinces;
  const rng = G.rng;
  const wings = Object.values(st.wings);
  for (const w of wings) {
    if (!w.n) continue;
    if (pr.ctrl[w.base] !== idxOf(w.tag)) { w.base = C(w.tag).capital; w.target = w.base; }
    if (!isAtWar(w.tag)) continue;
    // air superiority battles
    if (w.mission === 'superiority' || w.mission === 'strat' || w.mission === 'cas') {
      for (const e of wings) {
        if (e === w || !e.n || !atWar(w.tag, e.tag)) continue;
        if (gcDist(W[w.target].lon, W[w.target].lat, W[e.target].lon, W[e.target].lat) > 500) continue;
        const pw = w.n * (w.type === 'ftr' ? 1 : 0.25) * (1 + 0.3 * (gen(C(w.tag), 'air') - 1)) * (1 + modSum(C(w.tag), 'air_att'));
        const pe = e.n * (e.type === 'ftr' ? 1 : 0.25) * (1 + 0.3 * (gen(C(e.tag), 'air') - 1)) * (1 + modSum(C(e.tag), 'air_def'));
        const lossE = Math.round(pw * 0.006 * (0.5 + rng()));
        e.n = Math.max(0, e.n - lossE);
        if (lossE > 0) { const ce = C(e.tag); ce.milStats = ce.milStats || {}; ce.milStats.planesLost = (ce.milStats.planesLost || 0) + lossE; }
        void pe;
      }
    }
    // strategic bombing
    if (w.type === 'bmb' && w.mission === 'strat') {
      const tgt = w.target;
      if (atWar(w.tag, tagAt(pr.ctrl[tgt])) && rng() < Math.min(0.5, w.n / 600)) {
        const kinds = ['civ', 'mil', 'infra', 'power', 'rail'].filter(k => pr[k][tgt] > 0);
        if (kinds.length) {
          pr.dev[tgt] = Math.min(0.6, pr.dev[tgt] + 0.04 + w.n / 40000);
          const k = rng.pick(kinds);
          if (rng() < 0.15) pr[k][tgt] = Math.max(0, pr[k][tgt] - 1);
        }
        const aa = 0.002 + pr.infra[tgt] * 0.0004;
        const lost = Math.round(w.n * aa);
        w.n -= lost;
      }
    }
  }
  for (const id in st.wings) if (st.wings[id].n <= 0) delete st.wings[id];
  // slow recovery of devastation
  if (st.day % 7 === 0) for (let p = 0; p < pr.dev.length; p++) if (pr.dev[p] > 0) pr.dev[p] = Math.max(0, pr.dev[p] - 0.004);
}

// ------------------------------------------------------------------------------------------ navy
export function orderFleet(f, zone) {
  const Z = G.world.seaZones;
  if (f.zone === zone) { f.path = []; return true; }
  const prev = new Map([[f.zone, -1]]); const q = [f.zone];
  while (q.length) { const u = q.shift(); if (u === zone) break; for (const v of Z[u].adj) if (!prev.has(v)) { prev.set(v, u); q.push(v); } }
  if (!prev.has(zone)) return false;
  const path = []; let x = zone; while (x !== f.zone) { path.unshift(x); x = prev.get(x); }
  f.path = path; f.moveProg = 0; return true;
}
export function navalDay() {
  const st = G.state, Z = G.world.seaZones, rng = G.rng;
  const fleets = Object.values(st.fleets);
  for (const f of fleets) {
    if (f.path?.length) { f.moveProg += 0.45; if (f.moveProg >= 1) { f.zone = f.path.shift(); f.moveProg = 0; } }
    else f.org = Math.min(1, f.org + 0.02);
    // repair in friendly waters
    if (!f.path?.length && f.hp < 1) f.hp = Math.min(1, f.hp + 0.004);
  }
  // naval battles
  const byZone = new Map();
  for (const f of fleets) { if (!byZone.has(f.zone)) byZone.set(f.zone, []); byZone.get(f.zone).push(f); }
  for (const [z, list] of byZone) {
    if (list.length < 2) continue;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (!atWar(a.tag, b.tag)) continue;
      const detect = (a.mission === 'raid' && b.mission === 'raid') ? 0.03 : (a.mission === 'raid' || b.mission === 'raid') ? 0.07 : 0.15;
      if (rng() > detect) continue;
      navalBattle(a, b, z);
    }
  }
  for (const id in st.fleets) { const f = st.fleets[id]; if (Object.values(f.ships).every(n => !n)) delete st.fleets[id]; }
  // blockades: computed weekly
  if (st.day % 7 === 0) computeBlockades();
}
function navalBattle(a, b, z) {
  const rng = G.rng;
  const pa = fleetPower(a), pb = fleetPower(b);
  const sink = (f, dmg) => {
    let sunk = 0;
    const order = ['ss', 'dd', 'cr', 'cv', 'bb'];
    let left = dmg;
    for (const t of order) {
      while (f.ships[t] > 0 && left > SHIPS[t].hp * 0.8 && rng() < 0.7) { f.ships[t]--; left -= SHIPS[t].hp; sunk++; }
    }
    f.hp = Math.max(0.2, f.hp - dmg / Math.max(30, fleetPower(f).hp) * 0.4);
    return sunk;
  };
  const dmgB = pa.att * (0.6 + rng() * 0.8) * 0.12, dmgA = pb.att * (0.6 + rng() * 0.8) * 0.12;
  const sb = sink(b, dmgB), sa = sink(a, dmgA);
  for (const [f, n] of [[a, sa], [b, sb]]) { const c = C(f.tag); c.milStats = c.milStats || {}; c.milStats.shipsLost = (c.milStats.shipsLost || 0) + n; }
  const st = G.state;
  st.navalLog = st.navalLog || {};
  if (sa + sb >= 2 && !(st.navalLog[z] && st.day - st.navalLog[z] < 20)) {
    st.navalLog[z] = st.day;
    const zone = G.world.seaZones[z].name;
    const winner = sa < sb ? a.tag : b.tag;
    news(`Naval battle in the ${zone}: ${C(a.tag).name} lost ${sa} ships, ${C(b.tag).name} lost ${sb}.`, { type: 'military', tags: [a.tag, b.tag] });
    if (sa + sb >= 8) archive('battle', `Battle of the ${zone}: the ${C(winner).adj} navy prevailed (${sa + sb} ships sunk).`, [a.tag, b.tag]);
    for (const w of warsOf(a.tag)) if (w[sideOf(w, a.tag) === 'attackers' ? 'defenders' : 'attackers'].includes(b.tag)) { w.battles = w.battles || []; w.battles.push({ day: G.state.day, name: `Battle of the ${zone}`, naval: true, att: a.tag, def: b.tag, winner, losses: { att: sa, def: sb } }); }
  }
  // loser withdraws
  const loser = sa > sb ? a : b;
  if (fleetPower(loser).att < fleetPower(loser === a ? b : a).att * 0.5) { const hz = homeZone(C(loser.tag)); if (hz >= 0 && hz !== loser.zone) orderFleet(loser, hz); }
}
function computeBlockades() {
  const st = G.state, W = G.world.provinces;
  for (const t of st.tags) {
    const c = st.countries[t]; if (!c.alive) continue;
    if (!isAtWar(t)) { c.blockade = 0; continue; }
    const zones = new Map();
    for (const p of owned(t)) if (st.prov.port[p] > 0) for (const z of W[p].seaZones) zones.set(z, (zones.get(z) || 0) + st.prov.port[p]);
    if (!zones.size) { c.blockade = 0; continue; }
    let tot = 0, blocked = 0;
    for (const [z, w] of zones) {
      tot += w;
      let foe = 0, own = 0, raid = 0, esc = 0;
      for (const id in st.fleets) {
        const f = st.fleets[id]; if (f.zone !== z) continue;
        const p = fleetPower(f);
        if (atWar(f.tag, t)) { if (f.mission === 'raid') raid += (f.ships.ss || 0) * 6 + p.att * 0.3; else foe += p.att; }
        else if (f.tag === t || allied(f.tag, t)) { own += p.att; esc += p.sub; }
      }
      const control = foe > 0 ? foe / (foe + own) : 0;
      const raiding = raid > 0 ? raid / (raid + esc * 2 + 10) : 0;
      blocked += w * clamp(Math.max(control > 0.6 ? control : 0, raiding * 0.6), 0, 0.9);
    }
    c.blockade = clamp(blocked / tot, 0, 0.85);
  }
}
export { TERRAIN };
