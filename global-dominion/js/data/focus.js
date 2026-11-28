// Global Dominion — national focus trees.
// Focus: { id, name, x, y, days, req: [[a,b],[c]] (all groups, any id within a group), excl: [ids], fx, desc, ai, avail(c,G) }
import { G as GAME, C, owned, atWar, factionOf } from '../game/core.js';
import { yearOf, parseDate } from '../util.js';
const after = d => GAME.state.day >= parseDate(d);

const yr = () => yearOf(GAME.state.day);
const alive = t => C(t)?.alive;
const popular = i => c2 => (c2.parties.filter(p => p.ideo === i).reduce((t, p) => t + p.pop, 0) > 0.35 ? 3 : 0.02);
const F = (id, name, x, y, fx, o = {}) => ({ id, name, x, y, fx, days: o.days ?? 70, req: o.req || [], excl: o.excl || [], desc: o.desc || '', ai: o.ai ?? 1, avail: o.avail, icon: o.icon || '' });

// ------------------------------------------------------------------------------------------ generic
export function genericTree(c) {
  const coastal = owned(c.tag).some(p => GAME.world.provinces[p].coastal);
  const t = [
    // Industry
    F('g_industry', 'Industrial Effort', 1, 0, { build: { civ: 1 }, rbonus: { cat: 'industry', b: 0.5 } }, { icon: '🏭', desc: 'Lay the foundations of a modern industrial economy.', ai: 4 }),
    F('g_civ', 'Expand Civilian Industry', 0, 1, { build: { civ: 2 } }, { req: [['g_industry']], icon: '🏭', ai: 4 }),
    F('g_mil', 'Arms Production', 2, 1, { build: { mil: 2 } }, { req: [['g_industry']], icon: '⚙', ai: 2 }),
    F('g_infra', 'Infrastructure Programme', 0, 2, { build: { infra: 6 } }, { req: [['g_civ']], icon: '🛣', ai: 3 }),
    F('g_power', 'Electrification', 1, 2, { build: { power: 3 }, rbonus: { cat: 'energy', b: 0.5 } }, { req: [['g_civ']], icon: '⚡', ai: 3 }),
    F('g_arsenal', 'National Arsenal', 2, 2, { build: { mil: 3 }, mod: { name: 'National Arsenal', fx: { milOut: 0.08 } } }, { req: [['g_mil']], icon: '⚙', ai: 2 }),
    F('g_rail', 'National Railways', 0, 3, { railAll: 1, rbonus: { cat: 'transport', b: 0.5 } }, { req: [['g_infra']], icon: '🚆', ai: 2 }),
    F('g_resources', 'Resource Exploitation', 1, 3, { build: { mine: 3 }, mod: { name: 'Resource Drive', fx: { extract: 0.1 } } }, { req: [['g_power']], icon: '⛏', ai: 2 }),
    F('g_heavy', 'Heavy Industry', 1, 4, { build: { civ: 3 }, mod: { name: 'Heavy Industry', fx: { ind: 0.05 } } }, { req: [['g_rail', 'g_resources']], icon: '🏗', ai: 3 }),
    // Research & society
    F('g_edu', 'Education Reform', 4, 0, { spend: { edu: 0.01 }, stab: 0.03, mod: { name: 'Education Reform', fx: { edu: 0.08 } } }, { icon: '🎓', ai: 3 }),
    F('g_tech', 'Technical Institutes', 4, 1, { slots: 1 }, { req: [['g_edu']], icon: '🔬', ai: 4 }),
    F('g_labs', 'National Laboratories', 3, 2, { build: { lab: 2 }, rbonus: { cat: 'computing', b: 0.6 } }, { req: [['g_tech']], icon: '🧪', ai: 2 }),
    F('g_medicine', 'Public Health Service', 5, 2, { rbonus: { cat: 'medicine', b: 0.7, uses: 2 }, approval: 0.04 }, { req: [['g_tech']], icon: '⚕', ai: 2 }),
    F('g_sci', 'Scientific Advancement', 4, 3, { slots: 1, rbonus: { cat: 'comms', b: 0.5 } }, { req: [['g_labs', 'g_medicine']], icon: '🔭', ai: 3 }),
    F('g_space', 'Rocketry Programme', 4, 4, { rbonus: { cat: 'space', b: 1.0, uses: 2 } }, { req: [['g_sci']], icon: '🚀', ai: 1, avail: () => yr() >= 1938 }),
    F('g_agri', 'Agricultural Reform', 6, 0, { build: { farm: 4 }, rbonus: { cat: 'agriculture', b: 0.6 } }, { icon: '🌾', ai: 3 }),
    F('g_welfare', 'Social Security', 6, 1, { approval: 0.08, spend: { welfare: 0.02 } }, { req: [['g_agri']], icon: '🤝', ai: 2 }),
    F('g_urban', 'Urban Planning', 6, 2, { build: { infra: 3, civ: 1, power: 1 } }, { req: [['g_welfare']], icon: '🏙', ai: 2 }),
    // Politics
    F('g_politics', 'Political Effort', 9, 0, { pp: 60 }, { icon: '🏛', ai: 3 }),
    F('g_dem', 'Democratic Reforms', 8, 1, { ideo: { democratic: 0.12 }, approval: 0.03 }, { req: [['g_politics']], excl: ['g_auth', 'g_rev', 'g_nat', 'g_crown'], icon: '⚖', ai: c.gov === 'democratic' ? 5 : 1 }),
    F('g_auth', 'Strong Leadership', 9, 1, { ideo: { authoritarian: 0.12 }, pp: 40 }, { req: [['g_politics']], excl: ['g_dem', 'g_rev', 'g_nat', 'g_crown'], icon: '⛨', ai: c.gov === 'authoritarian' ? 5 : 0.15 }),
    F('g_rev', 'Workers\' Movement', 10, 1, { ideo: { communist: 0.12 } }, { req: [['g_politics']], excl: ['g_dem', 'g_auth', 'g_nat', 'g_crown'], icon: '☭', ai: c.gov === 'communist' ? 5 : 0.05 }),
    F('g_nat', 'National Revival', 11, 1, { ideo: { fascist: 0.12 }, ws: 0.05 }, { req: [['g_politics']], excl: ['g_dem', 'g_auth', 'g_rev', 'g_crown'], icon: '⚔', ai: c.gov === 'fascist' ? 5 : 0.05 }),
    F('g_crown', 'Royal Authority', 7, 1, { ideo: { monarchy: 0.12 }, stab: 0.03 }, { req: [['g_politics']], excl: ['g_dem', 'g_auth', 'g_rev', 'g_nat'], icon: '♔', ai: c.gov === 'monarchy' ? 5 : 0.05 }),
    F('g_dem2', 'Free and Fair Elections', 8, 2, { gov: 'democratic', stab: 0.05 }, { req: [['g_dem']], icon: '🗳', ai: popular('democratic'), avail: c2 => c2.gov !== 'democratic', desc: 'Become a democracy.' }),
    F('g_auth2', 'Emergency Powers', 9, 2, { gov: 'authoritarian', pp: 50 }, { req: [['g_auth']], icon: '⛨', ai: popular('authoritarian'), avail: c2 => c2.gov !== 'authoritarian' }),
    F('g_rev2', 'Socialist Republic', 10, 2, { gov: 'communist', ws: 0.05 }, { req: [['g_rev']], icon: '☭', ai: popular('communist'), avail: c2 => c2.gov !== 'communist' }),
    F('g_nat2', 'National State', 11, 2, { gov: 'fascist', ws: 0.1 }, { req: [['g_nat']], icon: '⚔', ai: popular('fascist'), avail: c2 => c2.gov !== 'fascist' }),
    F('g_crown2', 'Restore the Crown', 7, 2, { gov: 'monarchy', stab: 0.08 }, { req: [['g_crown']], icon: '♔', ai: popular('monarchy'), avail: c2 => c2.gov !== 'monarchy' }),
    F('g_unity', 'National Unity', 9, 3, { stab: 0.1, ws: 0.05 }, { req: [['g_dem', 'g_auth', 'g_rev', 'g_nat', 'g_crown']], icon: '🏳', ai: 3 }),
    F('g_propaganda', 'Information Ministry', 9, 4, { ws: 0.08, pp: 50, mod: { name: 'Information Ministry', fx: { pp: 0.1 } } }, { req: [['g_unity']], icon: '📻', ai: 2 }),
    // International
    F('g_diplo', 'Diplomatic Corps', 13, 0, { pp: 40, opinionAll: 6 }, { icon: '🤝', ai: 2 }),
    F('g_trade', 'Open Markets', 12, 1, { mod: { name: 'Open Markets', fx: { trade: 0.12, prod: 0.02 } } }, { req: [['g_diplo']], excl: ['g_autarky'], icon: '🚢', ai: 3 }),
    F('g_autarky', 'Self-Sufficiency', 14, 1, { mod: { name: 'Autarky', fx: { extract: 0.15, stab: 0.02 } }, laws: { trade: 'limited' } }, { req: [['g_diplo']], excl: ['g_trade'], icon: '⛏', ai: 1 }),
    F('g_coop', 'International Cooperation', 12, 2, { custom: coopOrg }, { req: [['g_trade']], icon: '🌐', ai: 2, desc: 'Found an economic union with friendly neighbours.' }),
    F('g_protect', 'Seek Protection', 13, 2, { custom: seekProtection }, { req: [['g_diplo']], icon: '🛡', ai: 2, avail: c2 => !c2.faction && !c2.overlord, desc: 'Join the military faction of a friendly great power.' }),
    F('g_claims', 'Revanchism', 14, 2, { custom: revanchism }, { req: [['g_autarky', 'g_protect']], icon: '🗺', ai: c.personality?.expand > 0.5 ? 3 : 0.5, desc: 'Claim neighbouring lands inhabited by our people or held by rivals.' }),
    F('g_neutral', 'Armed Neutrality', 12, 3, { mod: { name: 'Armed Neutrality', fx: { land_def: 0.1, stab: 0.03 } }, build: { fort: 3 } }, { req: [['g_coop', 'g_protect']], excl: ['g_expansion'], icon: '🏰', ai: 2 }),
    F('g_expansion', 'Regional Ambitions', 14, 3, { custom: ambitions }, { req: [['g_claims']], excl: ['g_neutral'], icon: '⚔', ai: c.personality?.aggr > 0.5 ? 3 : 0.3, desc: 'Gain a war goal against a weaker rival neighbour.' }),
    // Military
    F('g_army', 'Army Reform', 17, 0, { mod: { name: 'Army Reform', fx: { org: 0.05 } }, divisions: 2 }, { icon: '🎖', ai: 2 }),
    F('g_doctrine', 'Modern Doctrine', 16, 1, { rbonus: { cat: 'land', b: 0.8, uses: 2 } }, { req: [['g_army']], icon: '📜', ai: 2 }),
    F('g_navy', 'Naval Expansion', 17, 1, { build: { dock: 2 }, rbonus: { cat: 'naval', b: 0.6 } }, { req: [['g_army']], icon: '⚓', ai: coastal ? 1.5 : 0, avail: () => coastal }),
    F('g_air', 'Air Force', 18, 1, { rbonus: { cat: 'air', b: 0.6, uses: 2 }, equip: { ftr: 60 } }, { req: [['g_army']], icon: '✈', ai: 2 }),
    F('g_conscript', 'Conscription Drive', 17, 2, { manpower: 0.004, ws: 0.03 }, { req: [['g_doctrine', 'g_navy', 'g_air']], icon: '🪖', ai: 2 }),
    F('g_fort', 'Fortify the Borders', 16, 3, { build: { fort: 4 } }, { req: [['g_conscript']], icon: '🏰', ai: 1 }),
    F('g_mobilize', 'National Mobilisation', 18, 3, { mod: { name: 'Mobilisation', fx: { milOut: 0.1 } }, ws: 0.08 }, { req: [['g_conscript']], icon: '📯', ai: 1 }),
  ];
  return t;
}
function coopOrg(c, out) {
  const W = GAME.world.provinces, pr = GAME.state.prov;
  const nbs = new Set();
  for (const p of owned(c.tag)) for (const n of W[p].adj) { const o = pr.owner[n]; if (o >= 0 && o !== c.idx) nbs.add(GAME.state.tags[o]); }
  const members = [...nbs].filter(t => alive(t) && !atWar(t, c.tag) && C(t).gov === c.gov).slice(0, 6);
  const f = { id: GAME.state.nextId++, name: `${c.adj} Economic Community`, type: 'economic', leader: c.tag, members: [c.tag, ...members], color: '#4aa080', founded: GAME.state.day };
  GAME.state.factions.push(f);
  out.push(`Founded the ${f.name} with ${members.length} members`);
}
function seekProtection(c, out) {
  const fs = GAME.state.factions.filter(f => f.type === 'military' && alive(f.leader) && C(f.leader).gov === c.gov);
  const f = fs.sort((a, b) => C(b.leader).gdp - C(a.leader).gdp)[0];
  if (f) { f.members.push(c.tag); c.faction = f.id; out.push(`Joined the ${f.name}`); }
  else out.push('No suitable faction found; relations improve instead.');
}
function revanchism(c, out) {
  const pr = GAME.state.prov, W = GAME.world.provinces;
  let n = 0;
  for (let p = 0; p < W.length; p++) {
    if (pr.owner[p] === c.idx || pr.owner[p] < 0) continue;
    if (pr.cores[p]?.includes(c.tag) || pr.cult[p] === c.mainCulture) { if (!c.claimProvs.includes(p)) { c.claimProvs.push(p); n++; } }
  }
  out.push(n ? `Claims on ${n} provinces` : 'No lost lands to claim');
}
function ambitions(c, out) {
  const W = GAME.world.provinces, pr = GAME.state.prov;
  const nbs = new Set();
  for (const p of owned(c.tag)) for (const n of W[p].adj) { const o = pr.owner[n]; if (o >= 0 && o !== c.idx) nbs.add(GAME.state.tags[o]); }
  const cand = [...nbs].filter(t => alive(t) && !C(t).faction && C(t).gdp < c.gdp * 0.6 && !atWar(t, c.tag)).sort((a, b) => C(a).gdp - C(b).gdp);
  if (cand[0]) { GAME.state.justifications.push({ by: c.tag, target: cand[0], goal: 'conquest', start: GAME.state.day, done: GAME.state.day }); out.push(`War goal against ${C(cand[0]).name}`); }
  else out.push('No suitable target');
}

// ------------------------------------------------------------------------------------------ unique trees
const UNIQUE = {
  GER: () => [
    F('GER_rhine', 'Remilitarise the Rhineland', 2, 0, { ws: 0.1, pp: 50, tension: 0.04 }, { icon: '⚔', ai: 10, excl: ['GER_oppose'], desc: 'March into the demilitarised zone.' }),
    F('GER_anschluss', 'Anschluss', 2, 1, { event: 'anschluss' }, { days: 35, req: [['GER_rhine']], icon: '🏔', ai: 10, avail: () => alive('AUT') && after('1938-02-20'), desc: 'Demand union with Austria.' }),
    F('GER_sudeten', 'The Sudeten Question', 2, 2, { event: 'munich' }, { days: 35, req: [['GER_anschluss']], icon: '📜', ai: 10, avail: () => alive('CZE') && after('1938-08-20'), desc: 'Demand the German-speaking borderlands of Czechoslovakia.' }),
    F('GER_bohemia', 'Protectorate of Bohemia', 2, 3, { event: 'czech_end' }, { days: 35, req: [['GER_sudeten']], icon: '🦁', ai: 10, avail: () => alive('CZE') && after('1939-02-20') }),
    F('GER_memel', 'Return of Memelland', 1, 3, { event: 'memel' }, { days: 35, req: [['GER_sudeten']], icon: '⚓', ai: 8, avail: () => alive('LTU') && after('1939-02-20') }),
    F('GER_danzig', 'Danzig or War', 2, 4, { warGoal: 'POL', ws: 0.1 }, { req: [['GER_bohemia']], icon: '🎯', ai: 10, avail: () => alive('POL') && after('1939-06-01') }),
    F('GER_mr', 'Molotov–Ribbentrop Pact', 3, 4, { event: 'mr_pact' }, { days: 35, req: [['GER_bohemia']], icon: '🤝', ai: 9, avail: () => alive('SOV') && after('1939-06-01') }),
    F('GER_gelb', 'Fall Gelb', 2, 5, { warGoal: ['FRA', 'BEL', 'NLD', 'LUX'] }, { req: [['GER_danzig']], icon: '⚡', ai: 10, avail: () => after('1940-01-01') }),
    F('GER_weser', 'Operation Weserübung', 1, 5, { warGoal: ['DNK', 'NOR'] }, { req: [['GER_danzig']], icon: '⚓', ai: 6, avail: () => after('1940-02-01') }),
    F('GER_barbarossa', 'Operation Barbarossa', 2, 6, { warGoal: 'SOV', ws: 0.1 }, { req: [['GER_gelb']], icon: '❄', ai: 10, avail: () => yr() >= 1941 && alive('SOV') }),
    F('GER_axis', 'Anti-Comintern Pact', 4, 1, { faction: { name: 'Axis', leader: 'self' }, event: 'axis_invite' }, { req: [['GER_rhine']], icon: '✠', ai: 9 }),
    F('GER_steel', 'Pact of Steel', 4, 2, { opinion: { ITA: 30 }, pp: 50 }, { req: [['GER_axis']], icon: '⛓', ai: 8 }),
    F('GER_4yp', 'Four Year Plan', 7, 0, { build: { civ: 2, mil: 2 }, rbonus: { cat: 'energy', b: 0.5 } }, { icon: '🏭', ai: 9 }),
    F('GER_autobahn', 'Reichsautobahn', 6, 1, { build: { infra: 6 }, approval: 0.03 }, { req: [['GER_4yp']], icon: '🛣', ai: 6 }),
    F('GER_synth', 'Synthetic Fuel Plants', 8, 1, { tech: ['en_synfuel'], mod: { name: 'Synthetic Fuel', fx: { extract: 0.15 } } }, { req: [['GER_4yp']], icon: '🛢', ai: 7 }),
    F('GER_rearm', 'Rearmament', 7, 2, { build: { mil: 4 }, laws: { economy: 'partial' } }, { req: [['GER_autobahn', 'GER_synth']], icon: '⚙', ai: 9 }),
    F('GER_kdf', 'Strength Through Joy', 6, 3, { stab: 0.08, approval: 0.06 }, { req: [['GER_rearm']], icon: '🎉', ai: 5 }),
    F('GER_luft', 'Luftwaffe Expansion', 8, 3, { rbonus: { cat: 'air', b: 1, uses: 2 }, equip: { ftr: 400, bmb: 150 } }, { req: [['GER_rearm']], icon: '✈', ai: 8 }),
    F('GER_panzer', 'Panzer Divisions', 7, 4, { rbonus: { cat: 'land', b: 1, uses: 3 }, equip: { arm: 800 } }, { req: [['GER_kdf', 'GER_luft']], icon: '🛡', ai: 9 }),
    F('GER_planz', 'Plan Z', 9, 4, { build: { dock: 3 }, rbonus: { cat: 'naval', b: 0.7, uses: 2 } }, { req: [['GER_luft']], icon: '⚓', ai: 4 }),
    F('GER_total', 'Total War Economy', 7, 5, { laws: { economy: 'war' }, mod: { name: 'Total War', fx: { milOut: 0.12 } } }, { req: [['GER_panzer']], icon: '📯', ai: 7 }),
    F('GER_oppose', 'Oppose the Regime', 12, 0, { ideo: { democratic: 0.15, monarchy: 0.1 }, stab: -0.1 }, { excl: ['GER_rhine'], icon: '✊', ai: 0, desc: 'An alternative history: the generals and old elites turn against the dictatorship.' }),
    F('GER_kaiser', 'Restore the Kaiser', 11, 1, { gov: 'monarchy', stab: 0.05 }, { req: [['GER_oppose']], excl: ['GER_weimar'], icon: '♔', ai: 0 }),
    F('GER_weimar', 'Reborn Republic', 13, 1, { gov: 'democratic', approval: 0.1 }, { req: [['GER_oppose']], excl: ['GER_kaiser'], icon: '⚖', ai: 0 }),
    F('GER_europe', 'European Reconciliation', 12, 2, { opinion: { FRA: 40, GBR: 40, POL: 30 }, org: { name: 'European Coal and Steel Pact', type: 'economic', members: [] } }, { req: [['GER_kaiser', 'GER_weimar']], icon: '🇪🇺', ai: 0 }),
    F('GER_wirtschaft', 'Economic Miracle', 12, 3, { build: { civ: 5 }, gdp: 0.05 }, { req: [['GER_europe']], icon: '📈', ai: 0 }),
  ],
  ITA: () => [
    F('ITA_eth', 'Victory in Ethiopia', 1, 0, { ws: 0.08, pp: 40 }, { icon: '🦁', ai: 10 }),
    F('ITA_empire', 'Proclaim the Empire', 1, 1, { stab: 0.05, claimNat: ['ALB', 'ETH'] }, { req: [['ITA_eth']], icon: '👑', ai: 9 }),
    F('ITA_albania', 'Albanian Protectorate', 0, 2, { event: 'albania' }, { days: 35, req: [['ITA_empire']], icon: '🦅', ai: 9, avail: () => alive('ALB') && after('1939-03-01') }),
    F('ITA_balkan', 'Balkan Ambitions', 1, 3, { warGoal: ['GRC'], claimNat: ['HRV', 'MNE'] }, { req: [['ITA_albania']], icon: '⚔', ai: 6, avail: () => alive('GRC') && after('1940-09-01') }),
    F('ITA_nostrum', 'Mare Nostrum', 2, 2, { build: { dock: 2 }, rbonus: { cat: 'naval', b: 0.8, uses: 2 } }, { req: [['ITA_empire']], icon: '⚓', ai: 7 }),
    F('ITA_africa', 'Italian Africa', 2, 3, { claimNat: ['TUN', 'EGY', 'SDN', 'DJI', 'SOL'] }, { req: [['ITA_nostrum']], icon: '🌍', ai: 5 }),
    F('ITA_autarchia', 'Autarchia', 5, 0, { build: { civ: 2, mil: 1 }, mod: { name: 'Autarchia', fx: { extract: 0.1 } } }, { icon: '🏭', ai: 8 }),
    F('ITA_bonifica', 'Bonifica Integrale', 4, 1, { build: { farm: 5 }, approval: 0.04 }, { req: [['ITA_autarchia']], icon: '🌾', ai: 5 }),
    F('ITA_ansaldo', 'Ansaldo & Fiat', 6, 1, { build: { mil: 3 }, rbonus: { cat: 'land', b: 0.6 } }, { req: [['ITA_autarchia']], icon: '⚙', ai: 8 }),
    F('ITA_regia', 'Regia Aeronautica', 5, 2, { rbonus: { cat: 'air', b: 0.8, uses: 2 }, equip: { ftr: 200 } }, { req: [['ITA_bonifica', 'ITA_ansaldo']], icon: '✈', ai: 6 }),
    F('ITA_steel', 'Pact of Steel', 3, 1, { custom: (c, out) => { const f = factionOf('DEU'); if (f && !f.members.includes(c.tag)) { f.members.push(c.tag); c.faction = f.id; out.push('Joined the ' + f.name); } } }, { icon: '⛓', ai: 8, avail: () => !!factionOf('DEU') }),
    F('ITA_crown', 'The King Asserts Himself', 9, 0, { ideo: { monarchy: 0.15, democratic: 0.05 } }, { icon: '♔', ai: 0, desc: 'Alternative history: the monarchy reins in the Duce.' }),
    F('ITA_royal', 'Royal Government', 8, 1, { gov: 'monarchy' }, { req: [['ITA_crown']], excl: ['ITA_republic'], icon: '♔', ai: 0 }),
    F('ITA_republic', 'Italian Republic', 10, 1, { gov: 'democratic', approval: 0.08 }, { req: [['ITA_crown']], excl: ['ITA_royal'], icon: '⚖', ai: 0 }),
  ],
  SOV: () => [
    F('SOV_5yp', 'Third Five-Year Plan', 4, 0, { build: { civ: 3, mil: 3 } }, { icon: '🏭', ai: 10 }),
    F('SOV_ural', 'Ural Industrial Base', 3, 1, { build: { civ: 2, mil: 3 }, build2: 0 }, { req: [['SOV_5yp']], icon: '⛰', ai: 9 }),
    F('SOV_collect', 'Collectivisation', 5, 1, { farmAll: 1, stab: -0.05, mod: { name: 'Collective Farms', fx: { agri: 0.1 } } }, { req: [['SOV_5yp']], icon: '🌾', ai: 6 }),
    F('SOV_electr', 'GOELRO Electrification', 4, 2, { build: { power: 6 }, rbonus: { cat: 'energy', b: 0.6, uses: 2 } }, { req: [['SOV_ural', 'SOV_collect']], icon: '⚡', ai: 7 }),
    F('SOV_purge', 'The Great Purge', 0, 0, { stab: 0.08, pp: 120, mod: { name: 'Purged Officer Corps', fx: { org: -0.15 }, days: 900 } }, { excl: ['SOV_reconcile'], icon: '☭', ai: 10, desc: 'Eliminate all opposition — at a terrible cost to the army\'s leadership.' }),
    F('SOV_reconcile', 'Reconcile the Opposition', 1, 0, { ideo: { democratic: 0.08 }, stab: -0.05, approval: 0.1 }, { excl: ['SOV_purge'], icon: '🕊', ai: 0.2, desc: 'Alternative history: open the party to debate.' }),
    F('SOV_redarmy', 'Red Army Modernisation', 0, 1, { rbonus: { cat: 'land', b: 1, uses: 3 } }, { req: [['SOV_purge', 'SOV_reconcile']], icon: '⭐', ai: 8 }),
    F('SOV_comintern', 'Comintern', 1, 1, { faction: { name: 'Comintern', leader: 'self' }, invite: true }, { req: [['SOV_purge', 'SOV_reconcile']], icon: '☭', ai: 7 }),
    F('SOV_mr', 'Non-Aggression with Germany', 0, 2, { custom: (c, out) => { if (alive('DEU')) { GAME.state.treaties.push({ type: 'nap', a: 'SOV', b: 'DEU', start: GAME.state.day }); out.push('Pact with Germany'); } } }, { req: [['SOV_redarmy']], icon: '🤝', ai: 6, avail: () => alive('DEU') && C('DEU').gov === 'fascist' }),
    F('SOV_baltic', 'Baltic Security Zone', 1, 3, { event: 'baltic_ultimatum' }, { days: 35, req: [['SOV_redarmy', 'SOV_comintern']], icon: '⚓', ai: 8, avail: () => yr() >= 1939 }),
    F('SOV_winter', 'Leningrad Security', 0, 3, { warGoal: 'FIN' }, { req: [['SOV_redarmy']], icon: '❄', ai: 6, avail: () => alive('FIN') && yr() >= 1939 }),
    F('SOV_bess', 'Reclaim Bessarabia', 2, 3, { event: 'bessarabia' }, { days: 35, req: [['SOV_comintern']], icon: '🗺', ai: 7, avail: () => yr() >= 1940 && alive('ROU') }),
    F('SOV_patriotic', 'Great Patriotic War', 1, 4, { ws: 0.2, manpower: 0.01, laws: { conscription: 'service' } }, { req: [['SOV_baltic', 'SOV_winter', 'SOV_bess']], icon: '🎖', ai: 9, avail: c => atWar(c.tag, 'DEU') }),
    F('SOV_atom', 'Atomic Project', 4, 3, { rbonus: { cat: 'space', b: 1.5, uses: 3 } }, { req: [['SOV_electr']], icon: '☢', ai: 6, avail: () => yr() >= 1942 }),
  ],
  GBR: () => [
    F('GBR_rearm', 'Rearmament White Paper', 4, 0, { build: { mil: 3 } }, { icon: '⚙', ai: 10 }),
    F('GBR_shadow', 'Shadow Factories', 3, 1, { build: { civ: 2, mil: 2 } }, { req: [['GBR_rearm']], icon: '🏭', ai: 9 }),
    F('GBR_radar', 'Chain Home', 5, 1, { tech: ['com_radar'], rbonus: { cat: 'air', b: 0.7, uses: 2 } }, { req: [['GBR_rearm']], icon: '📡', ai: 9 }),
    F('GBR_navy', 'Royal Navy Expansion', 4, 2, { build: { dock: 3 }, rbonus: { cat: 'naval', b: 0.8, uses: 2 } }, { req: [['GBR_shadow', 'GBR_radar']], icon: '⚓', ai: 8 }),
    F('GBR_allies', 'The Allied Powers', 0, 0, { faction: { name: 'Allies', leader: 'self' } }, { icon: '🛡', ai: 9, avail: c => !c.faction }),
    F('GBR_dominions', 'Imperial Conference', 0, 1, { custom: (c, out) => { const f = GAME.state.factions.find(x => x.id === c.faction); for (const t of ['CAN', 'AUS', 'NZL', 'ZAF', 'RAJ']) if (alive(t) && f && !f.members.includes(t) && !C(t).faction) { f.members.push(t); C(t).faction = f.id; } out.push('Dominions join the Allies'); } }, { req: [['GBR_allies']], icon: '👑', ai: 9 }),
    F('GBR_guarantee', 'Guarantee Poland', 1, 2, { custom: (c, out) => { for (const t of ['POL', 'ROU', 'GRC']) if (alive(t)) GAME.state.treaties.push({ type: 'guarantee', a: c.tag, b: t, dir: true, start: GAME.state.day }); out.push('Guarantees issued'); } }, { req: [['GBR_dominions']], icon: '✋', ai: 8, avail: () => yr() >= 1939 || GAME.state.tension > 0.6 }),
    F('GBR_entente', 'Entente with France', 2, 1, { custom: (c, out) => { const f = GAME.state.factions.find(x => x.id === c.faction); if (f && alive('FRA') && !C('FRA').faction) { f.members.push('FRA'); C('FRA').faction = f.id; out.push('France joins the Allies'); } } }, { req: [['GBR_allies']], icon: '🤝', ai: 9 }),
    F('GBR_raj', 'Government of India Act', 7, 1, { custom: (c, out) => { if (alive('RAJ')) { C('RAJ').ideoDrift = [{ ideo: 'democratic', amount: 0.01, until: GAME.state.day + 3650 }]; out.push('Indian self-government grows'); } } }, { icon: '🇮🇳', ai: 4 }),
    F('GBR_welfare', 'Beveridge Report', 7, 2, { approval: 0.1, spend: { welfare: 0.02 }, stab: 0.04 }, { req: [['GBR_raj']], icon: '🤝', ai: 5 }),
    F('GBR_mosley', 'British Union', 10, 0, { ideo: { fascist: 0.15 } }, { icon: '⚡', ai: 0, excl: ['GBR_labour'], desc: 'Alternative history.' }),
    F('GBR_fasc', 'British National State', 10, 1, { gov: 'fascist' }, { req: [['GBR_mosley']], icon: '⚡', ai: 0 }),
    F('GBR_labour', 'Socialist Britain', 12, 0, { ideo: { communist: 0.15 } }, { icon: '☭', ai: 0, excl: ['GBR_mosley'], desc: 'Alternative history.' }),
    F('GBR_comm', 'Union of British Socialist Republics', 12, 1, { gov: 'communist' }, { req: [['GBR_labour']], icon: '☭', ai: 0 }),
  ],
  FRA: () => [
    F('FRA_front', 'Popular Front', 1, 0, { approval: 0.08, ideo: { communist: 0.04 }, spend: { welfare: 0.02 } }, { icon: '✊', ai: 8 }),
    F('FRA_nat', 'Nationalise the Arms Industry', 1, 1, { build: { mil: 3 } }, { req: [['FRA_front']], icon: '⚙', ai: 9 }),
    F('FRA_maginot', 'Extend the Maginot Line', 3, 0, { build: { fort: 6 } }, { icon: '🏰', ai: 8 }),
    F('FRA_army', 'Mechanisation Programme', 3, 1, { rbonus: { cat: 'land', b: 0.8, uses: 2 }, equip: { arm: 300 } }, { req: [['FRA_maginot']], icon: '🛡', ai: 7 }),
    F('FRA_air', 'Armée de l\'Air', 2, 2, { rbonus: { cat: 'air', b: 0.8, uses: 2 }, equip: { ftr: 300 } }, { req: [['FRA_nat', 'FRA_army']], icon: '✈', ai: 7 }),
    F('FRA_entente', 'Entente Cordiale', 5, 0, { custom: (c, out) => { const f = factionOf('GBR'); if (f && !f.members.includes(c.tag)) { f.members.push(c.tag); c.faction = f.id; out.push('Joined the ' + f.name); } else if (alive('GBR')) { GAME.state.treaties.push({ type: 'alliance', a: 'FRA', b: 'GBR', start: GAME.state.day }); out.push('Alliance with Britain'); } } }, { icon: '🤝', ai: 9 }),
    F('FRA_little', 'Reinforce the Little Entente', 5, 1, { custom: (c, out) => { for (const t of ['CZE', 'YUG', 'ROU', 'POL']) if (alive(t)) GAME.state.treaties.push({ type: 'guarantee', a: 'FRA', b: t, dir: true, start: GAME.state.day }); out.push('Guarantees for allies in the east'); } }, { req: [['FRA_entente']], icon: '🛡', ai: 6 }),
    F('FRA_colonies', 'Colonial Development', 7, 0, { build: { civ: 2, infra: 4 } }, { icon: '🌍', ai: 6 }),
    F('FRA_navy', 'Marine Nationale', 7, 1, { build: { dock: 2 }, rbonus: { cat: 'naval', b: 0.6 } }, { req: [['FRA_colonies']], icon: '⚓', ai: 5 }),
    F('FRA_feu', 'Croix-de-Feu', 10, 0, { ideo: { fascist: 0.15 } }, { icon: '✠', ai: 0, excl: ['FRA_roi'], desc: 'Alternative history.' }),
    F('FRA_etat', 'French State', 10, 1, { gov: 'fascist' }, { req: [['FRA_feu']], icon: '✠', ai: 0 }),
    F('FRA_roi', 'Restore the Monarchy', 12, 0, { ideo: { monarchy: 0.18 } }, { icon: '⚜', ai: 0, excl: ['FRA_feu'], desc: 'Alternative history.' }),
    F('FRA_royaume', 'Kingdom of France', 12, 1, { gov: 'monarchy' }, { req: [['FRA_roi']], icon: '⚜', ai: 0 }),
  ],
  USA: () => [
    F('USA_newdeal', 'Second New Deal', 3, 0, { approval: 0.08, build: { civ: 3, infra: 6 } }, { icon: '🦅', ai: 10 }),
    F('USA_tva', 'Tennessee Valley Authority', 2, 1, { build: { power: 5 }, rbonus: { cat: 'energy', b: 0.6 } }, { req: [['USA_newdeal']], icon: '⚡', ai: 7 }),
    F('USA_neutral', 'Neutrality Acts', 4, 1, { stab: 0.05, ws: -0.05 }, { req: [['USA_newdeal']], icon: '🕊', ai: 6 }),
    F('USA_arsenal', 'Arsenal of Democracy', 3, 2, { build: { mil: 5 }, mod: { name: 'Arsenal of Democracy', fx: { milOut: 0.1 } } }, { req: [['USA_tva', 'USA_neutral']], icon: '⚙', ai: 9, avail: () => GAME.state.tension > 0.4 }),
    F('USA_navy', 'Two-Ocean Navy Act', 5, 2, { build: { dock: 4 }, rbonus: { cat: 'naval', b: 1, uses: 2 } }, { req: [['USA_neutral']], icon: '⚓', ai: 8, avail: () => yr() >= 1938 }),
    F('USA_lendlease', 'Lend-Lease', 4, 3, { custom: (c, out) => { for (const t of ['GBR', 'SOV', 'CHI', 'FRA']) if (alive(t) && atWar(t, 'DEU') || atWar(t, 'JPN')) { C(t).equip.inf = (C(t).equip.inf || 0) + 20000; C(t).equip.ftr = (C(t).equip.ftr || 0) + 150; } out.push('Equipment shipped to friendly nations'); } }, { req: [['USA_arsenal']], icon: '📦', ai: 7 }),
    F('USA_allies', 'Join the Allies', 3, 4, { custom: (c, out) => { const f = factionOf('GBR'); if (f && !f.members.includes(c.tag)) { f.members.push(c.tag); c.faction = f.id; out.push('Joined the ' + f.name); } } }, { req: [['USA_lendlease']], icon: '🛡', ai: 8, avail: c => c.ws > 0.35 || atWar(c.tag, 'JPN') || atWar(c.tag, 'DEU') }),
    F('USA_manhattan', 'Manhattan Project', 6, 3, { rbonus: { cat: 'space', b: 2, uses: 3 } }, { req: [['USA_navy']], icon: '☢', ai: 7, avail: () => yr() >= 1941 }),
    F('USA_america_first', 'America First', 9, 0, { ideo: { fascist: 0.12 } }, { icon: '⚡', ai: 0, excl: ['USA_workers'], desc: 'Alternative history.' }),
    F('USA_ans', 'American National State', 9, 1, { gov: 'fascist' }, { req: [['USA_america_first']], icon: '⚡', ai: 0 }),
    F('USA_workers', 'Workers\' Party of America', 11, 0, { ideo: { communist: 0.12 } }, { icon: '☭', ai: 0, excl: ['USA_america_first'], desc: 'Alternative history.' }),
    F('USA_soviet', 'American Union of Soviet States', 11, 1, { gov: 'communist' }, { req: [['USA_workers']], icon: '☭', ai: 0 }),
  ],
  JPN: () => [
    F('JPN_china', 'The China Incident', 1, 0, { warGoal: 'CHI', ws: 0.1 }, { icon: '⚔', ai: 10, avail: () => alive('CHI') && after('1937-01-01') }),
    F('JPN_manchuria', 'Manchurian Industry', 3, 0, { build: { civ: 2, mil: 2 } }, { icon: '🏭', ai: 9 }),
    F('JPN_zaibatsu', 'Zaibatsu Expansion', 3, 1, { build: { mil: 3 }, rbonus: { cat: 'industry', b: 0.5 } }, { req: [['JPN_manchuria']], icon: '⚙', ai: 8 }),
    F('JPN_kantai', 'Kantai Kessen', 5, 0, { build: { dock: 3 }, rbonus: { cat: 'naval', b: 1, uses: 3 } }, { icon: '⚓', ai: 9 }),
    F('JPN_carriers', 'Carrier Doctrine', 5, 1, { tech: ['nav_fleetcv'], rbonus: { cat: 'air', b: 0.7 } }, { req: [['JPN_kantai']], icon: '✈', ai: 8 }),
    F('JPN_axis', 'Anti-Comintern Pact', 1, 1, { custom: (c, out) => { const f = factionOf('DEU'); if (f && !f.members.includes(c.tag)) { f.members.push(c.tag); c.faction = f.id; out.push('Joined the ' + f.name); } } }, { req: [['JPN_china']], icon: '✠', ai: 7, avail: () => !!factionOf('DEU') }),
    F('JPN_north', 'Strike North', 0, 2, { warGoal: ['SOV', 'MNG'] }, { req: [['JPN_china']], excl: ['JPN_south'], icon: '❄', ai: 1 }),
    F('JPN_south', 'Strike South', 2, 2, { claimNat: ['IDN', 'MYS', 'SGP', 'PHL', 'VNM', 'BRN'], warGoal: ['NLD'] }, { req: [['JPN_china']], excl: ['JPN_north'], icon: '🌴', ai: 8, avail: () => yr() >= 1940 }),
    F('JPN_sphere', 'Greater East Asia Co-Prosperity Sphere', 2, 3, { faction: { name: 'Co-Prosperity Sphere', leader: 'self' }, claimNat: ['PHL', 'MMR'] }, { req: [['JPN_south']], icon: '☀', ai: 6 }),
    F('JPN_pearl', 'Strike the Pacific Fleet', 2, 4, { warGoal: ['USA', 'GBR'] }, { req: [['JPN_sphere']], icon: '💥', ai: 8, avail: () => yr() >= 1941 }),
    F('JPN_taisho', 'Taishō Democracy Restored', 9, 0, { ideo: { democratic: 0.2 } }, { icon: '⚖', ai: 0, desc: 'Alternative history.' }),
    F('JPN_dem', 'Parliamentary Government', 9, 1, { gov: 'democratic', approval: 0.08 }, { req: [['JPN_taisho']], icon: '⚖', ai: 0 }),
  ],
  CHI: () => [
    F('CHI_unify', 'National Unification', 2, 0, { pp: 50, claimNat: ['CHN'] }, { icon: '☀', ai: 9 }),
    F('CHI_warlords', 'Integrate the Warlords', 1, 1, { event: 'warlords' }, { days: 35, req: [['CHI_unify']], icon: '🤝', ai: 9 }),
    F('CHI_front', 'Second United Front', 3, 1, { custom: (c, out) => { if (alive('PRC')) { GAME.state.wars = GAME.state.wars.filter(w => !(w.attackers.includes('CHI') && w.defenders.includes('PRC'))); GAME.state.treaties.push({ type: 'alliance', a: 'CHI', b: 'PRC', start: GAME.state.day }); out.push('Alliance with the Communists'); } } }, { req: [['CHI_unify']], icon: '🤝', ai: 8, avail: () => GAME.state.tension > 0.25 }),
    F('CHI_advisors', 'German Military Advisors', 0, 2, { rbonus: { cat: 'land', b: 1, uses: 2 }, mod: { name: 'Trained Divisions', fx: { org: 0.08 } } }, { req: [['CHI_warlords']], icon: '🎖', ai: 7 }),
    F('CHI_relocate', 'Industrial Relocation', 2, 2, { build: { civ: 2, mil: 2 } }, { req: [['CHI_warlords', 'CHI_front']], icon: '🏭', ai: 8 }),
    F('CHI_burma', 'The Burma Road', 3, 3, { mod: { name: 'Burma Road', fx: { trade: 0.1 } }, equip: { inf: 10000 } }, { req: [['CHI_relocate']], icon: '🚚', ai: 6 }),
    F('CHI_resist', 'Total Resistance', 1, 3, { ws: 0.2, manpower: 0.003 }, { req: [['CHI_advisors']], icon: '✊', ai: 8 }),
    F('CHI_dem', 'Constitutional Government', 7, 0, { ideo: { democratic: 0.2 } }, { icon: '⚖', ai: 0 }),
    F('CHI_rep', 'Democratic Republic of China', 7, 1, { gov: 'democratic' }, { req: [['CHI_dem']], icon: '⚖', ai: 0 }),
  ],
  // ---- modern superpowers
  USA_M: () => [
    F('USAM_infra', 'Infrastructure Investment', 2, 0, { build: { infra: 8, civ: 3 } }, { icon: '🛣', ai: 8 }),
    F('USAM_chips', 'Semiconductor Renaissance', 1, 1, { build: { civ: 4 }, rbonus: { cat: 'computing', b: 0.8, uses: 2 } }, { req: [['USAM_infra']], icon: '💻', ai: 8 }),
    F('USAM_energy', 'Energy Dominance', 3, 1, { build: { power: 6, mine: 3 } }, { req: [['USAM_infra']], icon: '⚡', ai: 7 }),
    F('USAM_ai', 'AI Leadership', 1, 2, { tech: ['comp_ai'], rbonus: { cat: 'computing', b: 1, uses: 2 } }, { req: [['USAM_chips']], icon: '🤖', ai: 8 }),
    F('USAM_artemis', 'Artemis Program', 3, 2, { rbonus: { cat: 'space', b: 1.2, uses: 3 } }, { req: [['USAM_energy']], icon: '🚀', ai: 7 }),
    F('USAM_tariffs', 'Tariff Wall', 6, 0, { laws: { trade: 'limited' }, mod: { name: 'Tariffs', fx: { stab: 0.03, prod: -0.02, extract: 0.05 } } }, { excl: ['USAM_freetrade'], icon: '🧱', ai: 5 }),
    F('USAM_freetrade', 'Free Trade Partnerships', 8, 0, { laws: { trade: 'free' }, mod: { name: 'Trade Partnerships', fx: { trade: 0.15 } } }, { excl: ['USAM_tariffs'], icon: '🚢', ai: 4 }),
    F('USAM_reshore', 'Reshoring Manufacturing', 7, 1, { build: { civ: 5, mil: 2 } }, { req: [['USAM_tariffs', 'USAM_freetrade']], icon: '🏭', ai: 7 }),
    F('USAM_pacific', 'Pacific Deterrence', 10, 0, { build: { dock: 3 }, rbonus: { cat: 'naval', b: 0.8, uses: 2 } }, { icon: '⚓', ai: 7 }),
    F('USAM_nato', 'Reinvigorate NATO', 11, 1, { opinionAll: 5, mod: { name: 'Alliance Credibility', fx: { pp: 0.1 } } }, { req: [['USAM_pacific']], icon: '🛡', ai: 6 }),
    F('USAM_defense', 'Defense Modernisation', 10, 2, { rbonus: { cat: 'air', b: 0.8, uses: 2 }, build: { mil: 3 } }, { req: [['USAM_pacific']], icon: '✈', ai: 7 }),
  ],
  CHN_M: () => [
    F('CHNM_made', 'Made in China 2025', 2, 0, { build: { civ: 5 }, rbonus: { cat: 'industry', b: 0.8, uses: 2 } }, { icon: '🏭', ai: 9 }),
    F('CHNM_chips', 'Semiconductor Self-Reliance', 1, 1, { rbonus: { cat: 'computing', b: 1, uses: 3 } }, { req: [['CHNM_made']], icon: '💻', ai: 8 }),
    F('CHNM_dual', 'Dual Circulation', 3, 1, { mod: { name: 'Dual Circulation', fx: { prod: 0.04, extract: 0.05 } } }, { req: [['CHNM_made']], icon: '🔄', ai: 7 }),
    F('CHNM_prosperity', 'Common Prosperity', 2, 2, { approval: 0.08, spend: { welfare: 0.02 }, stab: 0.05 }, { req: [['CHNM_chips', 'CHNM_dual']], icon: '🤝', ai: 6 }),
    F('CHNM_bri', 'Belt and Road', 6, 0, { org: { name: 'Belt and Road Initiative', type: 'economic', members: [] }, opinionAll: 3 }, { icon: '🌐', ai: 7 }),
    F('CHNM_navy', 'Blue-Water Navy', 8, 0, { build: { dock: 4 }, rbonus: { cat: 'naval', b: 1, uses: 2 } }, { icon: '⚓', ai: 8 }),
    F('CHNM_lunar', 'Lunar Research Station', 6, 1, { rbonus: { cat: 'space', b: 1.2, uses: 3 } }, { req: [['CHNM_bri']], icon: '🌕', ai: 6 }),
    F('CHNM_reunify', 'Reunification', 8, 2, { warGoal: 'TWN', ws: 0.1, tension: 0.08 }, { req: [['CHNM_navy']], icon: '⚔', ai: 1, avail: () => alive('TWN') && GAME.state.tension > 0.55 }),
    F('CHNM_peace', 'Peaceful Development', 10, 1, { stab: 0.05, opinionAll: 8 }, { req: [['CHNM_navy']], icon: '🕊', ai: 4 }),
  ],
  RUS_M: () => [
    F('RUSM_mobil', 'Defense Industry Surge', 2, 0, { build: { mil: 5 }, laws: { economy: 'war' } }, { icon: '⚙', ai: 9 }),
    F('RUSM_subst', 'Import Substitution', 4, 0, { build: { civ: 3 }, mod: { name: 'Import Substitution', fx: { extract: 0.1, trade: -0.05 } } }, { icon: '🏭', ai: 7 }),
    F('RUSM_asia', 'Pivot to Asia', 4, 1, { opinion: { CHN: 20, IND: 15, IRN: 15 }, mod: { name: 'Eastern Trade', fx: { trade: 0.08 } } }, { req: [['RUSM_subst']], icon: '🧭', ai: 7 }),
    F('RUSM_arctic', 'Arctic Development', 6, 0, { build: { mine: 4, power: 3, port: 2 } }, { icon: '❄', ai: 6 }),
    F('RUSM_eurasia', 'Eurasian Economic Union', 6, 1, { org: { name: 'Eurasian Economic Union', type: 'economic', members: ['BLR', 'KAZ', 'KGZ', 'ARM'] } }, { req: [['RUSM_arctic']], icon: '🌐', ai: 6 }),
    F('RUSM_reserves', 'Mobilise the Reserves', 1, 1, { manpower: 0.005, divisions: 6 }, { req: [['RUSM_mobil']], icon: '🎖', ai: 8 }),
    F('RUSM_ceasefire', 'Negotiate a Ceasefire', 3, 2, { stab: 0.06, approval: 0.06, custom: (c, out) => { const w = GAME.state.wars.find(x => x.attackers.includes('RUS') && x.defenders.includes('UKR')); if (w) { w.ceasefireOffered = GAME.state.day; out.push('Peace offered to Ukraine'); } } }, { req: [['RUSM_reserves']], icon: '🕊', ai: 3 }),
    F('RUSM_reform', 'Liberal Reforms', 9, 0, { ideo: { democratic: 0.15 }, stab: -0.05 }, { icon: '⚖', ai: 0, desc: 'Alternative path: open up politics and the economy.' }),
    F('RUSM_fed', 'Democratic Federation', 9, 1, { gov: 'democratic', approval: 0.1 }, { req: [['RUSM_reform']], icon: '⚖', ai: 0 }),
  ],
};
UNIQUE.GER_WW1 = null;
export function treeFor(c) {
  const id = c.focusTree;
  const uniq = id && UNIQUE[id] ? UNIQUE[id]() : [];
  if (!uniq.length) return genericTree(c);
  // unique trees are combined with a shifted generic economic/research core
  const gen = genericTree(c).filter(f => f.x <= 6 && !f.id.startsWith('g_politics')).map(f => ({ ...f, x: f.x + 15 }));
  return [...uniq, ...gen];
}
export const UNIQUE_TREES = Object.keys(UNIQUE).filter(k => UNIQUE[k]);
