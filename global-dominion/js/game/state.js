// Global Dominion — builds a complete game state from a scenario.
import { G, C, invalidate, clearModCache } from './core.js';
import { makeRng, parseDate, gcDist, clamp, hashStr } from '../util.js';
import { SCENARIOS, POP1936, GDPPC1936, SUBREGION_GDPPC1936, SUBREGION_POPF1936, POP2026, GDP2026, regionGrowth } from '../data/scenarios.js';
import { ADJ, HIST, ERA_NAMES, MODERN_GOV, colorFor, SPHERE_OF_SUBREGION, LANG_FAMILY } from '../data/countries.js';
import { RES_HOTSPOTS, RESOURCES } from '../data/rules.js';
import { initEconomy, initEconomyTargets, economyMonth } from './economy.js';
import { initMilitary, deployInitialArmies } from './military.js';
import { initPolitics } from './politics.js';
import { initDiplomacy } from './diplomacy.js';
import { initResearch } from './research.js';
import { assignFocusTree } from './focus.js';
import { initHistory, yearlySnapshots, recordSeries, trackExtent } from './history.js';
import { initAI } from './ai.js';

const CAPITALS = {
  SOV: 'Moscow', AUH: 'Vienna', OTT: 'Istanbul', RAJ: 'Delhi', CHI: 'Nanjing', PRC: "Yan'an", MAN: 'Changchun', MEN: 'Hohhot',
  GXC: 'Nanning', YUN: 'Kunming', SHX: 'Taiyuan', XSM: 'Xining', SIK: 'Urumqi', TIB: 'Lhasa', TAN: 'Kyzyl', YUG: 'Belgrade', NEJ: 'Riyadh',
  NFL: "St. John's", DEU: 'Berlin', TUR: 'Ankara', CZE: 'Prague', RUS: 'Moscow',
};

export function subregionOf(nat) {
  const W = G.world.countries;
  return W[nat]?.sr || W[W[nat]?.sov]?.sr || 'Western Europe';
}

export function makeCountry(tag, opts = {}) {
  const W = G.world.countries[tag];
  const H = HIST[tag];
  const st = G.state;
  const era = st.era;
  const name = opts.name || ERA_NAMES[era]?.[tag] || H?.name || W?.n || tag;
  const c = {
    tag, idx: st.tags.length, name, baseName: H?.name || W?.n || tag, adj: opts.adj || H?.adj || ADJ[tag] || name,
    color: opts.color || colorFor(tag), flag: opts.flag || { iso2: W?.i2 && W.i2 !== '-99' ? W.i2.toLowerCase() : null, hist: H ? tag : null },
    alive: true, coreNats: opts.coreNats || H?.coreNats || [tag], sr: H?.sr || W?.sr || 'Western Europe',
    gov: 'democratic', leader: { name: 'Unknown', since: st.day }, parties: [], ruling: 0, nextElection: 0,
    stab: 0.6, approval: 0.55, ws: 0.25, pp: 50, unrest: 0,
    laws: { conscription: 'volunteer', economy: 'civilian', trade: 'export', press: 'free' },
    tax: 0.2, spend: { welfare: 0.04, edu: 0.03, research: 0.01, admin: 0.03 },
    treasury: 0, debt: 0, gdp: 0, gdpHist: [], growth: 0, infl: 0.02, unemp: 0.06, edu: 0.4,
    pop: 0, mods: [], techs: {}, research: [], slots: 3, rbonus: {},
    focusTree: null, focusDone: {}, focus: null, construction: [], production: [], equip: {}, manpower: 0,
    templates: [], generals: [], faction: null, overlord: null, subjectType: null,
    claimNats: [], claimProvs: [], ai: {}, flags: {}, capital: -1, stats: {}, created: st.day, isCustom: !!opts.custom,
  };
  st.countries[tag] = c; st.tags.push(tag);
  return c;
}

export function createGame(world, scenId, opts = {}) {
  const scen = opts.custom ? opts.custom.base : SCENARIOS[scenId];
  const era = scen.era;
  const seed = opts.seed ?? (Date.now() & 0x7fffffff);
  G.world = world;
  G.rng = makeRng(seed);
  const N = world.provinces.length;
  const st = G.state = {
    version: 1, scenario: scen.id, scenarioName: scen.name, era, seed, day: parseDate(scen.start), startDay: parseDate(scen.start),
    speed: 0, player: opts.player || null, spectator: !opts.player, sandbox: !!opts.sandbox,
    countries: {}, tags: [], factions: [], treaties: [], wars: [], opinions: [], justifications: [],
    divisions: {}, fleets: {}, wings: {}, battles: {}, nextId: 1,
    news: [], pendingEvents: [], firedEvents: {}, flags: {}, tension: scen.tension ?? 0.3,
    world: { foodPrice: 1, resPrice: Object.fromEntries(RESOURCES.map(r => [r, 1])) },
    fVal: scen.fVal, autosaveSlot: 0, settings: {},
    prov: {
      owner: new Int16Array(N), ctrl: new Int16Array(N), pop: new Float64Array(N), urban: new Float32Array(N),
      infra: new Uint8Array(N), rail: new Uint8Array(N), civ: new Uint8Array(N), mil: new Uint8Array(N), dock: new Uint8Array(N),
      farm: new Uint8Array(N), port: new Uint8Array(N), air: new Uint8Array(N), power: new Uint8Array(N), fort: new Uint8Array(N),
      lab: new Uint8Array(N), mine: new Uint8Array(N), dev: new Float32Array(N), unrest: new Float32Array(N),
      cult: new Int16Array(N), ownedSince: new Int32Array(N), res: new Float32Array(N * RESOURCES.length),
      cores: new Array(N), names: {}, cityNames: {}, cityPop: new Float32Array(0),
    },
    cultures: [], cultureInfo: {},
    history: null,
  };
  G.cache.dirty = true; clearModCache();
  const pr = st.prov;

  // ---- tags & countries
  const owners = world.provinces.map(p => opts.customOwners ? opts.customOwners[p.id] : p.owners[scen.id]);
  const ctrls = world.provinces.map(p => opts.customOwners ? opts.customOwners[p.id] : p.ctrls[scen.id]);
  const tagSet = [...new Set(owners.filter(Boolean))];
  for (const t of tagSet) makeCountry(t, opts.customCountries?.[t]);
  // releasable nations exist as dead countries so they can be released / revolt later
  const nats = [...new Set(world.provinces.map(p => p.nat))];
  for (const n of nats) if (!st.countries[n] && world.countries[n]) { const c = makeCountry(n); c.alive = false; }
  for (const p of world.provinces) {
    pr.owner[p.id] = owners[p.id] ? st.countries[owners[p.id]].idx : -1;
    pr.ctrl[p.id] = ctrls[p.id] ? st.countries[ctrls[p.id]].idx : -1;
    pr.ownedSince[p.id] = st.day - 3650;
  }
  invalidate();
  initHistory();

  // ---- historical language overrides (German-speaking lands that are Polish/Russian/Lithuanian today)
  pr.lang = {};
  if (era < 1946) for (const p of world.provinces) {
    if (p.owners['1914'] === 'DEU' && ['POL', 'RUS', 'LTU'].includes(p.nat) && !['POL'].includes(p.owners['1936']) ) pr.lang[p.id] = 'German';
    if (era >= 1936 && p.nat === 'CZE' && p.nb.some(n => world.provinces[n].nat === 'DEU' || world.provinces[n].nat === 'AUT') && /Ústí|Karlovy|Liberec|Plzeň/.test(p.name)) pr.lang[p.id] = 'German';
  }
  // ---- cultures
  const cultIdx = {};
  const natLang = {};
  for (const p of world.provinces) { natLang[p.nat] = natLang[p.nat] || {}; natLang[p.nat][p.lang] = (natLang[p.nat][p.lang] || 0) + p.basePop; }
  const mainLang = n => Object.entries(natLang[n] || {}).sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const p of world.provinces) {
    const lang = pr.lang[p.id] || p.lang;
    const minority = lang !== mainLang(p.nat) && LANG_FAMILY[lang] && !/English|Spanish|French|Portuguese|Arabic|Russian|Mandarin/.test(lang);
    const name = pr.lang[p.id] === 'German' ? 'German' : minority ? lang : (ADJ[p.nat] || world.countries[p.nat]?.n || p.nat);
    if (!(name in cultIdx)) {
      cultIdx[name] = st.cultures.length; st.cultures.push(name);
      st.cultureInfo[name] = { sphere: SPHERE_OF_SUBREGION[subregionOf(name === 'German' ? 'DEU' : p.nat)] || 'Other', lang };
    }
    pr.cult[p.id] = cultIdx[name];
  }

  // ---- population & development
  const basePopNat = {};
  for (const p of world.provinces) basePopNat[p.nat] = (basePopNat[p.nat] || 0) + p.basePop;
  const gdppcProv = new Float64Array(N);
  for (const p of world.provinces) {
    const nat = p.nat, sr = subregionOf(nat), wc = world.countries[nat] || world.countries[world.countries[nat]?.sov] || {};
    let pop, pc;
    if (era === 2026) {
      const tgt = POP2026[nat] ? POP2026[nat] * 1e6 : basePopNat[nat] * Math.pow(1 + growth2026(sr), 7);
      pop = p.basePop * tgt / Math.max(1, basePopNat[nat]);
      const gdp = GDP2026[nat] ? GDP2026[nat] * 1e9 : Math.max(0, wc.gdp || 0) * 1e6 * 1.38 * (POP2026[nat] ? 1 : 1);
      const natPop = POP2026[nat] ? POP2026[nat] * 1e6 : basePopNat[nat] * Math.pow(1 + growth2026(sr), 7);
      pc = gdp > 0 ? gdp / Math.max(1, natPop) : 3000;
      if (!isFinite(pc) || pc <= 0) pc = 3000;
    } else {
      const tgt36 = POP1936[nat] ? POP1936[nat] * 1e6 : basePopNat[nat] * (SUBREGION_POPF1936[sr] ?? 0.2);
      const f = Math.exp(regionGrowth(sr) * (era - 1936));
      pop = p.basePop * tgt36 / Math.max(1, basePopNat[nat]) * f;
      pc = GDPPC1936[nat] || SUBREGION_GDPPC1936[sr] || 1500;
      if (era === 1914) pc *= /Europe|America|Australia/.test(sr) ? 0.8 : 0.95;
      if (era === 1939) pc *= ['DEU', 'JPN', 'RUS', 'UKR', 'BLR'].includes(nat) ? 1.14 : /Europe|America/.test(sr) ? 1.06 : 1.02;
    }
    pr.pop[p.id] = Math.max(500, pop);
    gdppcProv[p.id] = pc;
  }
  st._gdppcInit = gdppcProv;
  for (const p of world.provinces) {
    const pc = gdppcProv[p.id], pop = pr.pop[p.id];
    const lv = Math.log10(Math.max(300, pc));
    let urbC;
    if (era === 2026) urbC = clamp(0.18 + 0.55 * (lv - 3.0) / 1.7, 0.15, 0.93);
    else urbC = clamp(0.06 + 0.5 * (lv - 2.8) / 1.3, 0.04, 0.8) * (era === 1914 ? 0.9 : 1);
    const cityF = era === 2026 ? 1 : (era === 1914 ? 0.3 : 0.4) * (urbC + 0.3);
    const cityPop = p.cities.reduce((t, c) => t + c.pop, 0) * cityF;
    const ratio = clamp(cityPop / pop, 0, 1);
    pr.urban[p.id] = clamp(0.45 * urbC + 0.55 * ratio, 0.02, 0.97);
    const dens = pop / Math.max(1, p.area);
    const devl = clamp((lv - 2.8) / 1.9, 0, 1); // 0 = very poor, 1 = rich (era-relative-ish)
    if (era === 2026) {
      pr.infra[p.id] = clamp(Math.round(2 + devl * 5.5 + Math.log10(dens + 1) * 0.8), 1, 10);
      pr.rail[p.id] = clamp(Math.round(devl * 3 + Math.log10(dens + 1) * 0.7), 0, 5);
      pr.power[p.id] = clamp(Math.round(devl * 4 + Math.log10(pop / 1e5 + 1) * 1.2), 0, 10);
      pr.farm[p.id] = clamp(Math.round(2 + devl * 5), 0, 10);
      pr.air[p.id] = clamp(Math.round(Math.log10(cityPop / 2e5 + 1) * 3 + devl), 0, 5);
      pr.lab[p.id] = cityPop > 1.5e6 && devl > 0.5 ? 2 : cityPop > 5e5 && devl > 0.4 ? 1 : 0;
    } else {
      const e = era === 1914 ? 0.8 : 1;
      pr.infra[p.id] = clamp(Math.round((1 + devl * 5 + Math.log10(dens + 1) * 0.9) * e), 0, 10);
      pr.rail[p.id] = clamp(Math.round((devl * 3.2 + Math.log10(dens + 1) * 0.5) * e), 0, 5);
      pr.power[p.id] = clamp(Math.round(devl * 2.2 * e + (cityPop > 1e6 ? 1 : 0)), 0, 10);
      pr.farm[p.id] = clamp(Math.round(devl * 3 * e + 0.5), 0, 10);
      pr.air[p.id] = era === 1914 ? 0 : cityPop > 8e5 && devl > 0.4 ? 1 : 0;
      pr.lab[p.id] = cityPop > 1.5e6 && devl > 0.6 ? 1 : 0;
    }
    pr.port[p.id] = p.coastal ? clamp(Math.round(1 + Math.log10(cityPop / 1e5 + 1) * 1.5 + devl), 1, 5) : 0;
    pr.cores[p.id] = [];
  }
  // ---- resources from hotspots
  const R = RESOURCES.length;
  for (const p of world.provinces) {
    for (const [lon, lat, rad, res, amt] of RES_HOTSPOTS) {
      const d = gcDist(lon, lat, p.lon, p.lat);
      if (d > rad * 1.25) continue;
      const share = Math.max(0, 1 - d / (rad * 1.25)) * Math.min(1, p.area / 60000 + 0.25);
      pr.res[p.id * R + RESOURCES.indexOf(res)] += amt * share * 0.35;
    }
    // small generic deposits so most land has something
    const h = hashStr(p.name + p.id);
    if ((h & 7) === 0) pr.res[p.id * R + 1] += 0.6; // coal
    if (((h >> 3) & 15) === 0) pr.res[p.id * R + 2] += 0.6; // iron
    if (p.terrain === 'jungle' && Math.abs(p.lat) < 12) pr.res[p.id * R + 4] += 0.4;
  }
  for (let i = 0; i < pr.res.length; i++) pr.res[i] = Math.round(pr.res[i] * 10) / 10;

  // ---- cores
  for (const p of world.provinces) {
    const set = new Set([p.nat]);
    for (const t of st.tags) { const c = st.countries[t]; if (c.alive && c.coreNats.includes(p.nat)) set.add(t); }
    pr.cores[p.id] = [...set];
  }
  // Germany 1936/39 claims; other revanchist claims
  if (era === 1936 || era === 1939) {
    const own1914 = world.provinces.map(p => p.owners['1914']);
    for (const p of world.provinces) {
      const cur = owners[p.id];
      if (own1914[p.id] === 'DEU' && cur !== 'DEU' && ['POL', 'LTU', 'FRA', 'DNK', 'RUS'].includes(p.nat)) addClaim('DEU', p.id);
      if (own1914[p.id] === 'RUS' && cur !== 'SOV' && !['POL', 'FIN'].includes(p.nat)) addClaim('SOV', p.id);
      if (cur === 'FIN' && p.nat === 'RUS') addClaim('SOV', p.id);
      if (cur === 'ROU' && ['MDA', 'UKR'].includes(p.nat)) addClaim('SOV', p.id);
      if (own1914[p.id] === 'AUH' && cur !== 'HUN' && ['SVK', 'ROU', 'SRB', 'UKR'].includes(p.nat) && !['ROU'].includes(cur === 'ROU' && p.nat === 'UKR' ? 'x' : '')) addClaim('HUN', p.id);
      if (cur === 'ROU' && p.nat === 'BGR') addClaim('BGR', p.id);
      if (cur === 'YUG' && p.nat === 'MKD') addClaim('BGR', p.id);
      if ((cur === 'YUG' && p.nat === 'HRV' && p.coastal) || (cur === 'FRA' && /Corse|Alpes-Maritimes/.test(p.name))) addClaim('ITA', p.id);
      if (cur === 'AUT' || (cur === 'CZE' && p.nat === 'CZE' && /Ústí|Karlovy|Liberec|Plzeň/.test(p.name))) addClaim('DEU', p.id);
    }
  }
  for (const [a, nat, re] of scen.claims || []) if (st.countries[a]) {
    st.countries[a].claimNats.push(nat);
    for (const p of world.provinces) if (p.nat === nat && (!re || re.test(p.name))) addClaim(a, p.id);
  }

  // ---- country setup
  for (const t of st.tags) {
    const c = st.countries[t];
    if (!c.alive) continue;
    const spec = scen.tags?.[t] || {};
    c.spec = spec;
    if (spec.name) c.name = spec.name;
    // capital: named capital city, else national capital city, else most populous province
    let cap = -1;
    const own = world.provinces.filter(p => owners[p.id] === t);
    const want = CAPITALS[t] && !(t === 'CHI' && era === 1939) ? CAPITALS[t] : (t === 'CHI' && era === 1939 ? 'Chongqing' : null);
    if (want) for (const p of own) if (p.cities.some(ci => ci.name === want)) { cap = p.id; break; }
    if (cap < 0) for (const p of own) if (p.nat === t && p.cities.some(ci => ci.cap === 1)) { cap = p.id; break; }
    if (cap < 0) for (const p of own) if (p.cities.some(ci => ci.cap === 1) && c.coreNats.includes(p.nat)) { cap = p.id; break; }
    if (cap < 0) { let best = -1; for (const p of own) if (pr.pop[p.id] > best) { best = pr.pop[p.id]; cap = p.id; } }
    c.capital = cap;
    if (cap >= 0) { pr.infra[cap] = Math.min(10, pr.infra[cap] + 1); pr.air[cap] = Math.max(pr.air[cap], era >= 1936 ? 1 : 0); }
  }
  // Maginot line / Westwall / Mannerheim line
  if (era === 1936 || era === 1939) {
    for (const p of world.provinces) {
      if (owners[p.id] === 'FRA' && p.nat === 'FRA' && p.nb.some(n => owners[n] === 'DEU' || owners[n] === 'LUX')) pr.fort[p.id] = 4;
      if (era === 1939 && owners[p.id] === 'DEU' && p.nb.some(n => owners[n] === 'FRA')) pr.fort[p.id] = 3;
      if (owners[p.id] === 'CZE' && p.nb.some(n => owners[n] === 'DEU')) pr.fort[p.id] = 3;
      if (owners[p.id] === 'FIN' && p.nb.some(n => owners[n] === 'SOV')) pr.fort[p.id] = 2;
    }
  }

  initPoliticsAll(scen, era);
  initEconomyTargets(gdppcProv);
  for (const t of st.tags) {
    const c = st.countries[t];
    if (!c.alive) continue;
    initResearch(c, era, c.spec?.techLag ?? defaultLag(c, era));
    assignFocusTree(c);
    c.mainCulture = c.capital >= 0 ? pr.cult[c.capital] : 0;
  }
  clearModCache();
  initEconomy(scen);
  for (const t of st.tags) { const c = st.countries[t]; if (c.alive) initMilitary(c, c.spec || {}, era); }
  initDiplomacy(scen);
  deployInitialArmies();
  for (const t of st.tags) { const c = st.countries[t]; if (c.alive) initAI(c); }
  clearModCache();
  for (const t of st.tags) if (st.countries[t].alive) trackExtent(t);
  st.techKnown = {};
  for (const t of st.tags) { const c = st.countries[t]; if (c.alive) for (const id in c.techs) st.techKnown[id] = (st.techKnown[id] || 0) + 1; }
  // re-fold treaty/organisation trade bonuses and other starting multipliers into the GDP calibration
  for (const t of st.tags) { const c = st.countries[t]; if (c.alive) { clearModCache(t); economyMonth(c, true); } }
  yearlySnapshots();
  recordSeries();
  return st;

  function addClaim(tag, pid) { const c = st.countries[tag]; if (c && !c.claimProvs.includes(pid)) c.claimProvs.push(pid); }
}

function growth2026(sr) {
  if (/Africa/.test(sr)) return 0.025;
  if (/Western Asia/.test(sr)) return 0.016;
  if (/Southern Asia|South-Eastern/.test(sr)) return 0.01;
  if (/America|Caribbean/.test(sr)) return 0.007;
  if (/Europe/.test(sr)) return 0.0;
  if (/Eastern Asia/.test(sr)) return 0.0;
  return 0.011;
}
function defaultLag(c, era) {
  const pc = c.gdp / Math.max(1, c.pop);
  const ref = era === 2026 ? 45000 : 8000;
  return clamp(Math.round(Math.log2(ref / Math.max(300, pc)) * (era === 2026 ? 5 : 6)), 0, era === 2026 ? 30 : 35);
}

function initPoliticsAll(scen, era) {
  const st = G.state;
  for (const t of st.tags) {
    const c = st.countries[t];
    if (!c.alive) continue;
    const spec = scen.tags?.[t] || {};
    let gov = spec.gov;
    if (!gov) {
      if (era === 2026) { gov = 'democratic'; for (const g in MODERN_GOV) if (MODERN_GOV[g].split(' ').includes(t)) gov = g; }
      else gov = defaultHistGov(t, era);
    }
    initPolitics(c, { ...spec, gov });
  }
}
function defaultHistGov(t, era) {
  const sr = subregionOf(t);
  if (era === 1914) {
    if (['USA', 'FRA', 'CHE', 'PRT', 'BRA', 'ARG', 'CHL', 'URY', 'CAN', 'AUS', 'NZL', 'ZAF', 'LBR', 'COL', 'CRI', 'NFL'].includes(t)) return 'democratic';
    if (/America|Caribbean/.test(sr)) return 'authoritarian';
    return 'monarchy';
  }
  if (/America|Caribbean/.test(sr)) return ['CRI', 'PAN', 'CHL', 'COL', 'USA', 'CAN'].includes(t) ? 'democratic' : 'authoritarian';
  if (/Europe/.test(sr)) return 'democratic';
  return 'monarchy';
}
