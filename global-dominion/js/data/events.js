// Global Dominion — events. Historical events have a date and conditions; random events have a trigger and
// a mean time to happen (months). Options apply effects (see game/effects.js) or custom functions.
import { G, C, owned, atWar, warsOf, factionOf, treaty, ownerOf, enemiesOf, isAtWar, setOwner } from '../game/core.js';
import { parseDate, yearOf, clamp } from '../util.js';
import { annexCountry, addTreaty, addOpinion, joinFaction, createFaction, addJustification, opinion, neighborTags } from '../game/diplomacy.js';
import { declareWar, joinWar, endWar, capitulationProgress } from '../game/war.js';
import { startCivilWar, changeGovernment, releaseNation } from '../game/politics.js';
import { militaryStrength } from '../game/military.js';

const al = t => C(t)?.alive;
const str = t => militaryStrength(C(t)).total + C(t).gdp / 5e9;
const after = d => G.state.day >= parseDate(d);
function giveClaimed(from, to) { // provinces of `from` claimed by `to`
  const c = C(to); return owned(from).filter(p => c.claimProvs.includes(p));
}
function cede(from, to, provs, cause = 'treaty') { for (const p of provs) setOwner(p, to, { cause }); }
function warWith(a, b, name) { if (al(a) && al(b) && !atWar(a, b) && !treaty('truce', a, b)) return declareWar(a, b, { name, goal: { type: 'conquest' } }); return null; }
function joinSide(tag, enemy) { // join the war in which `enemy` fights, on the opposing side
  const w = warsOf(enemy).find(w => !w.attackers.includes(tag) && !w.defenders.includes(tag));
  if (w) { joinWar(w, w.attackers.includes(enemy) ? 'defenders' : 'attackers', tag); return true; }
  warWith(tag, enemy); return true;
}
function joinFactionOf(tag, leader) { const f = factionOf(leader); if (f && !f.members.includes(tag)) joinFaction(tag, f); }

export const HISTORICAL = [
  // ============================== 1914 ==============================
  { id: 'ww1_russia', date: '1914-07-31', tag: 'DEU', title: 'Russia Mobilises', cond: () => al('RUS') && atWar('AUH', 'SRB') && !atWar('DEU', 'RUS'),
    desc: 'The Tsar has ordered general mobilisation in support of Serbia. Our ally Austria-Hungary expects us to stand by her.',
    options: [{ text: 'Declare war on Russia', ai: 10, fn: () => { const w = warsOf('AUH').find(w => w.defenders.includes('SRB')); if (w) { joinWar(w, 'attackers', 'DEU'); joinWar(w, 'defenders', 'RUS'); } else warWith('DEU', 'RUS'); } },
      { text: 'Abandon Austria-Hungary', ai: 0, fx: { stab: -0.1, opinion: { AUH: -80 } } }] },
  { id: 'ww1_france', date: '1914-08-03', tag: 'DEU', title: 'The Schlieffen Plan', cond: () => atWar('DEU', 'RUS') && al('FRA') && !atWar('DEU', 'FRA'),
    desc: 'France is bound to Russia. The General Staff demands we strike west before Russia completes her mobilisation — through Belgium.',
    options: [{ text: 'War with France and Belgium', ai: 10, fn: () => { joinSide('FRA', 'DEU'); if (al('BEL')) joinSide('BEL', 'DEU'); } }, { text: 'Stay on the defensive', ai: 0, fx: { ws: -0.1 } }] },
  { id: 'ww1_britain', date: '1914-08-04', tag: 'GBR', title: 'The Violation of Belgium', cond: () => atWar('DEU', 'BEL') && !atWar('GBR', 'DEU'),
    desc: 'German armies have marched into neutral Belgium, whose independence we guaranteed by the Treaty of London.',
    options: [{ text: 'Honour the treaty — war with Germany', ai: 10, fn: () => { joinSide('GBR', 'DEU'); joinFactionOf('GBR', 'FRA'); } }, { text: 'A scrap of paper', ai: 0, fx: { stab: -0.08, opinionAll: -10 } }] },
  { id: 'ww1_japan', date: '1914-08-23', tag: 'JPN', title: 'The Anglo-Japanese Alliance', cond: () => atWar('GBR', 'DEU') && !atWar('JPN', 'DEU'),
    desc: 'Britain asks for our help against German possessions in the Pacific.',
    options: [{ text: 'Join the Entente', ai: 9, fn: () => joinSide('JPN', 'DEU'), tip: 'Seize German Pacific colonies.' }, { text: 'Remain neutral', ai: 1 }] },
  { id: 'ww1_ottoman', date: '1914-11-02', tag: 'OTT', title: 'The Goeben Incident', cond: () => atWar('DEU', 'RUS') && !atWar('OTT', 'RUS'),
    desc: 'German warships flying our flag have shelled Russian ports. Enver Pasha urges us to enter the war beside Germany.',
    options: [{ text: 'Join the Central Powers', ai: 9, fn: () => { joinFactionOf('OTT', 'DEU'); joinSide('OTT', 'RUS'); } }, { text: 'Disavow the attack', ai: 1, fx: { stab: -0.05 } }] },
  { id: 'ww1_italy', date: '1915-05-23', tag: 'ITA', title: 'The Treaty of London', cond: () => atWar('AUH', 'RUS') && !atWar('ITA', 'AUH') && capitulationProgress('FRA') < 0.5,
    desc: 'The Entente promises us Trentino, Trieste and Dalmatia if we enter the war against Austria-Hungary.',
    options: [{ text: 'Declare war on Austria-Hungary', ai: 8, fn: c => { c.claimProvs.push(...owned('AUH').filter(p => ['ITA', 'HRV', 'SVN'].includes(G.world.provinces[p].nat) && G.world.provinces[p].coastal || G.world.provinces[p].nat === 'ITA')); joinSide('ITA', 'AUH'); } }, { text: 'Stay neutral', ai: 2 }] },
  { id: 'ww1_bulgaria', date: '1915-10-14', tag: 'BGR', title: 'Revenge for 1913', cond: () => atWar('AUH', 'SRB') && !atWar('BGR', 'SRB'),
    desc: 'Germany offers us Macedonia if we strike Serbia.', options: [{ text: 'Join the Central Powers', ai: 8, fn: () => { joinFactionOf('BGR', 'DEU'); joinSide('BGR', 'SRB'); } }, { text: 'Stay neutral', ai: 2 }] },
  { id: 'ww1_romania', date: '1916-08-27', tag: 'ROU', title: 'Transylvania Calls', cond: () => atWar('AUH', 'RUS') && !atWar('ROU', 'AUH') && capitulationProgress('RUS') < 0.4,
    desc: 'The Entente offers us Transylvania if we attack Austria-Hungary.', options: [{ text: 'Declare war', ai: 7, fn: () => joinSide('ROU', 'AUH') }, { text: 'Stay neutral', ai: 3 }] },
  { id: 'feb_revolution', date: '1917-03-08', tag: 'RUS', title: 'The February Revolution', cond: () => al('RUS') && C('RUS').gov === 'monarchy' && isAtWar('RUS') && C('RUS').stab < 0.6,
    desc: 'Bread riots in Petrograd have become a revolution. The army refuses to fire on the crowds; the Duma demands the Tsar abdicate.',
    options: [{ text: 'The Tsar abdicates', ai: 9, fx: { gov: 'democratic', govHow: 'revolution', stab: -0.1 } }, { text: 'Crush the uprising', ai: 1, fx: { stab: -0.2, ideo: { communist: 0.2 } } }] },
  { id: 'oct_revolution', date: '1917-11-07', tag: 'RUS', title: 'The October Revolution', cond: () => al('RUS') && C('RUS').gov !== 'communist' && isAtWar('RUS') && C('RUS').stab < 0.55,
    desc: 'The Bolsheviks have stormed the Winter Palace. Russia descends into civil war.',
    options: [{ text: 'Civil war!', ai: 10, fn: c => { const r = startCivilWar(c, 'communist', { share: 0.45, name: 'Russian Soviet Republic' }); if (r) { r.adj = 'Soviet'; r.name = 'Russian Soviet Republic'; } } }] },
  { id: 'ww1_usa', date: '1917-04-06', tag: 'USA', title: 'The Zimmermann Telegram', cond: () => atWar('GBR', 'DEU') && !atWar('USA', 'DEU'),
    desc: 'Germany has resumed unrestricted submarine warfare and offered Mexico an alliance against us.',
    options: [{ text: 'War with Germany', ai: 9, fn: () => { joinSide('USA', 'DEU'); joinFactionOf('USA', 'FRA'); } }, { text: 'Stay neutral', ai: 1, fx: { stab: -0.05 } }] },
  // ============================== 1936–1941 ==============================
  { id: 'spanish_civil_war', date: '1936-07-17', tag: 'ESP', title: 'The Spanish Civil War', cond: () => al('ESP') && C('ESP').gov === 'democratic',
    desc: 'Army garrisons in Morocco and across Spain have risen against the Republic under General Franco.',
    options: [{ text: '¡No pasarán!', ai: 10, fn: c => { const r = startCivilWar(c, 'fascist', { share: 0.45, name: 'Nationalist Spain' }); if (r) r.adj = 'Nationalist'; } }] },
  { id: 'marco_polo', date: '1937-07-07', tag: 'JPN', title: 'The Marco Polo Bridge Incident', cond: () => al('JPN') && al('CHI') && !atWar('JPN', 'CHI') && C('JPN').gov === 'fascist',
    desc: 'Shots exchanged near Beijing give the army the pretext it wanted for a full war on China.',
    options: [{ text: 'Begin the China Incident', ai: 10, fn: () => { const w = warWith('JPN', 'CHI', 'Second Sino-Japanese War'); if (w && al('MAN')) joinWar(w, 'attackers', 'MAN'); } }, { text: 'Seek a local settlement', ai: 0, fx: { ws: -0.1 } }] },
  { id: 'anschluss', tag: 'AUT', title: 'German Ultimatum: Anschluss', cond: () => al('AUT') && al('DEU'),
    desc: 'Berlin demands the union of Austria with the German Reich and the appointment of its own supporters to our government.',
    options: [{ text: 'We have no choice', ai: 8, fn: () => annexCountry('DEU', 'AUT', 'annexation') }, { text: 'Austria will fight', ai: 2, fn: () => { addJustification('DEU', 'AUT', 'conquest', 0); } }] },
  { id: 'munich', tag: 'CZE', title: 'The Munich Agreement', cond: () => al('CZE') && al('DEU'),
    desc: 'Germany demands the Sudetenland. Britain and France urge us to accept to preserve peace in Europe.',
    options: [{ text: 'Cede the Sudetenland', ai: 7, fn: () => { const ps = owned('CZE').filter(p => G.world.provinces[p].nat === 'CZE' && G.world.provinces[p].nb.some(n => G.state.prov.owner[n] === C('DEU').idx)); cede('CZE', 'DEU', ps.slice(0, Math.max(1, Math.ceil(ps.length * 0.6)))); } },
      { text: 'Refuse — mobilise the army', ai: 3, fn: () => { addJustification('DEU', 'CZE', 'conquest', 0); C('CZE').ws += 0.2; } }] },
  { id: 'czech_end', tag: 'CZE', title: 'The End of Czechoslovakia', cond: () => al('CZE') && al('DEU'),
    desc: 'Hácha is summoned to Berlin. Germany demands a protectorate over Bohemia and Moravia; Slovakia is to become independent.',
    options: [{ text: 'Accept the protectorate', ai: 8, fn: () => { const sk = owned('CZE').filter(p => ['SVK', 'UKR'].includes(G.world.provinces[p].nat)); if (sk.length) { const s = releaseNation('SVK', sk.filter(p => G.world.provinces[p].nat === 'SVK'), { from: 'CZE', how: 'released', puppetOf: 'DEU', gov: 'fascist' }); if (al('HUN')) cede('CZE', 'HUN', sk.filter(p => G.world.provinces[p].nat === 'UKR')); } annexCountry('DEU', 'CZE', 'annexation'); } },
      { text: 'Resist', ai: 2, fn: () => addJustification('DEU', 'CZE', 'conquest', 0) }] },
  { id: 'memel', tag: 'LTU', title: 'German Demands for Memel', cond: () => al('LTU') && al('DEU'),
    desc: 'Germany demands the return of the Memel territory.', options: [{ text: 'Cede Memel', ai: 8, fn: () => cede('LTU', 'DEU', giveClaimed('LTU', 'DEU')) }, { text: 'Refuse', ai: 2, fn: () => addJustification('DEU', 'LTU', 'claims', 0) }] },
  { id: 'axis_invite', tag: 'ITA', title: 'Invitation to the Axis', cond: () => al('ITA') && al('DEU') && C('ITA').gov === 'fascist' && !C('ITA').faction,
    desc: 'Germany invites us to join the Axis.', options: [{ text: 'Join the Axis', ai: 8, fn: () => { joinFactionOf('ITA', 'DEU'); if (al('JPN') && C('JPN').gov === 'fascist' && !C('JPN').faction) joinFactionOf('JPN', 'DEU'); } }, { text: 'Decline', ai: 2 }] },
  { id: 'albania', tag: 'ALB', title: 'Italian Ultimatum', cond: () => al('ALB') && al('ITA'),
    desc: 'Italy demands that Albania accept a protectorate.', options: [{ text: 'Accept', ai: 7, fn: () => annexCountry('ITA', 'ALB', 'annexation') }, { text: 'Resist', ai: 3, fn: () => addJustification('ITA', 'ALB', 'conquest', 0) }] },
  { id: 'mr_pact', tag: 'SOV', title: 'The Molotov–Ribbentrop Pact', cond: () => al('SOV') && al('DEU') && !atWar('SOV', 'DEU'),
    desc: 'Germany proposes a pact of non-aggression — with a secret protocol dividing Eastern Europe into spheres of influence.',
    options: [{ text: 'Sign the pact', ai: 9, fn: c => { addTreaty('nap', 'SOV', 'DEU'); for (const p of owned('POL')) if (['UKR', 'BLR', 'LTU'].includes(G.world.provinces[p].nat)) c.claimProvs.push(p); for (const t of ['EST', 'LVA', 'LTU']) if (al(t)) c.claimProvs.push(...owned(t)); C('DEU').flags.mrPact = G.state.day; c.flags.mrPact = G.state.day; } },
      { text: 'Refuse', ai: 1, fx: { opinion: { DEU: -20 } } }] },
  { id: 'soviet_poland', date: '1939-09-17', tag: 'SOV', title: 'Invasion of Eastern Poland', cond: () => al('POL') && atWar('DEU', 'POL') && C('SOV').flags?.mrPact && !atWar('SOV', 'POL'),
    desc: 'The Polish state is collapsing. The secret protocol entitles us to its eastern provinces.',
    options: [{ text: 'Cross the border', ai: 10, fn: () => { const w = warsOf('POL').find(w => w.defenders.includes('POL')); if (w) joinWar(w, 'attackers', 'SOV'); else warWith('SOV', 'POL'); } }, { text: 'Stay out', ai: 0 }] },
  { id: 'baltic_ultimatum', tag: 'LVA', title: 'Soviet Ultimatum', cond: () => al('LVA') && al('SOV'),
    desc: 'The Soviet Union demands the stationing of troops and a new government. In practice it means annexation.',
    options: [{ text: 'Submit', ai: 8, fn: () => { for (const t of ['EST', 'LVA', 'LTU']) if (al(t) && !factionOf(t)) annexCountry('SOV', t, 'annexation'); } }, { text: 'Refuse', ai: 2, fn: () => { for (const t of ['EST', 'LVA', 'LTU']) if (al(t)) addJustification('SOV', t, 'conquest', 0); } }] },
  { id: 'bessarabia', tag: 'ROU', title: 'Soviet Demands for Bessarabia', cond: () => al('ROU') && al('SOV'),
    desc: 'Moscow demands Bessarabia and Northern Bukovina within 24 hours.',
    options: [{ text: 'Cede the provinces', ai: 7, fn: () => cede('ROU', 'SOV', owned('ROU').filter(p => ['MDA', 'UKR'].includes(G.world.provinces[p].nat))) }, { text: 'Refuse', ai: 3, fn: () => addJustification('SOV', 'ROU', 'claims', 0) }] },
  { id: 'warlords', tag: 'GXC', title: 'Nanjing Calls for Unity', cond: () => al('CHI'),
    desc: 'Chiang Kai-shek asks the regional cliques to submit to the central government in the face of Japanese aggression.',
    options: [{ text: 'Join the National Government', ai: 7, fn: () => { for (const t of ['GXC', 'YUN', 'SHX', 'XSM']) if (al(t) && G.rng() < 0.75) annexCountry('CHI', t, 'integration'); } }, { text: 'Keep our autonomy', ai: 3 }] },
  { id: 'winter_war', date: '1939-11-30', tag: 'SOV', title: 'The Winter War', cond: () => al('FIN') && al('SOV') && C('SOV').gov === 'communist' && !atWar('SOV', 'FIN') && (atWar('DEU', 'POL') || atWar('DEU', 'GBR')),
    desc: 'Finland refuses to move its border away from Leningrad.', options: [{ text: 'Attack Finland', ai: 8, fn: () => warWith('SOV', 'FIN', 'Winter War') }, { text: 'Negotiate', ai: 2 }] },
  { id: 'italy_enters', date: '1940-06-10', tag: 'ITA', title: 'Italy Enters the War', cond: () => al('ITA') && atWar('DEU', 'FRA') && !atWar('ITA', 'FRA') && C('ITA').gov === 'fascist' && capitulationProgress('FRA') > 0.2,
    desc: 'France is collapsing. Mussolini wants a seat at the peace table.', options: [{ text: 'Declare war on France and Britain', ai: 9, fn: () => { joinSide('ITA', 'FRA'); } }, { text: 'Remain non-belligerent', ai: 1 }] },
  { id: 'barbarossa', date: '1941-06-22', tag: 'DEU', title: 'Operation Barbarossa', cond: () => al('SOV') && al('DEU') && C('DEU').gov === 'fascist' && !atWar('DEU', 'SOV') && (capitulationProgress('FRA') > 0.5 || !al('FRA') || !atWar('DEU', 'FRA')),
    desc: 'The army stands ready on the Soviet frontier. The pact with Moscow was only ever a convenience.',
    options: [{ text: 'Launch the invasion', ai: 9, fn: () => { G.state.treaties = G.state.treaties.filter(t => !(t.type === 'nap' && [t.a, t.b].includes('SOV') && [t.a, t.b].includes('DEU'))); const w = warWith('DEU', 'SOV', 'Great Patriotic War'); if (w) for (const t of ['ROU', 'HUN', 'FIN', 'ITA', 'SVK']) if (al(t) && (factionOf(t)?.leader === 'DEU' || t === 'FIN')) joinWar(w, 'attackers', t); } }, { text: 'Keep the peace', ai: 1 }] },
  { id: 'pearl_harbor', date: '1941-12-07', tag: 'JPN', title: 'Strike on Pearl Harbor', cond: () => al('USA') && al('JPN') && C('JPN').gov === 'fascist' && atWar('JPN', 'CHI') && !atWar('JPN', 'USA'),
    desc: 'The American oil embargo is strangling the war in China. The navy proposes a surprise blow against the Pacific Fleet.',
    options: [{ text: 'Tora! Tora! Tora!', ai: 9, fn: () => { const w = warWith('JPN', 'USA', 'Pacific War'); if (w) { for (const t of ['GBR', 'NLD']) if (al(t)) joinWar(w, 'defenders', t); const f = factionOf('GBR'); if (f && !f.members.includes('USA')) joinFaction('USA', f); } } }, { text: 'Negotiate with Washington', ai: 1, fx: { stab: -0.05 } }] },
  { id: 'germany_usa', date: '1941-12-11', tag: 'DEU', title: 'War with America', cond: () => atWar('JPN', 'USA') && al('DEU') && factionOf('JPN')?.leader === 'DEU' && !atWar('DEU', 'USA'),
    desc: 'Our Japanese ally is at war with the United States.', options: [{ text: 'Declare war on the USA', ai: 8, fn: () => joinSide('DEU', 'USA') }, { text: 'Leave Japan to it', ai: 2 }] },
  { id: 'united_nations', date: '1945-10-24', tag: null, title: 'The United Nations', cond: () => !G.state.factions.some(f => /United Nations/.test(f.name)) && !G.state.wars.some(w => w.world),
    desc: 'A new organisation of nations is founded to keep the peace.', options: [{ text: 'Welcome', ai: 1, fn: () => { const lead = ['USA', 'GBR', 'SOV', 'FRA', 'CHI'].find(al) || G.state.tags.find(al); createFaction('United Nations', 'political', lead, G.state.tags.filter(t => al(t) && !C(t).overlord)); } }] },
  // ============================== 2026 ==============================
  { id: 'ukraine_ceasefire', tag: 'UKR', title: 'Ceasefire Proposal', mtth: 18, cond: () => G.state.era === 2026 && atWar('RUS', 'UKR') && after('2026-04-01'),
    desc: 'Mediators propose freezing the front line: Russia would keep the territory it occupies, in exchange for an end to the fighting.',
    options: [{ text: 'Accept the ceasefire', ai: 4, fn: () => { const w = G.state.wars.find(w => w.attackers.includes('RUS') && w.defenders.includes('UKR')); if (w) { const provs = {}; for (const p of owned('UKR')) if (G.state.prov.ctrl[p] === C('RUS').idx) provs[p] = 'RUS'; endWar(w, 'attackers', { by: 'RUS', provinces: provs, winnerSide: 'attackers' }); } } },
      { text: 'Fight on', ai: 6, fx: { ws: 0.05, stab: -0.02 } }] },
];

// ---------------------------------------------------------------------------------------------
// Random national events (scope: country). trigger(c) -> bool, mtth in months.
export const RANDOM = [
  { id: 'strikes', title: 'General Strike', mtth: 24, trigger: c => c.unemp > 0.1 || (c.infl > 0.12 && c.approval < 0.5),
    desc: c => `Trade unions in ${c.name} have called a general strike over wages and jobs.`,
    options: [{ text: 'Meet their demands', ai: 3, fx: { money: -0.004, approval: 0.06, ideo: { communist: -0.02 } } }, { text: 'Break the strike', ai: 2, fx: { approval: -0.06, stab: 0.02, pp: 25, ideo: { communist: 0.03 } } }] },
  { id: 'protests', title: 'Mass Protests', mtth: 18, trigger: c => c.approval < 0.32,
    desc: c => `Crowds fill the streets of the capital demanding change from ${c.leader.name}.`,
    options: [{ text: 'Promise reforms', ai: 3, fx: { pp: -40, approval: 0.06 } }, { text: 'Disperse the crowds', ai: 2, fx: { stab: -0.03, approval: -0.04, ws: 0.02 } }] },
  { id: 'scandal', title: 'Corruption Scandal', mtth: 60, trigger: c => c.gov === 'democratic',
    desc: c => `Newspapers reveal that senior ministers of ${c.name} took bribes from contractors.`,
    options: [{ text: 'Force the ministers to resign', ai: 3, fx: { pp: -30, approval: 0.03 } }, { text: 'Deny everything', ai: 2, fx: { approval: -0.06 } }] },
  { id: 'boom', title: 'Economic Boom', mtth: 48, trigger: c => c.growth > 0.035 && c.stab > 0.5,
    desc: () => 'Factories run at full capacity and investors are optimistic.', options: [{ text: 'Excellent', ai: 1, fx: { money: 0.01, approval: 0.03 } }] },
  { id: 'recession', title: 'Recession', mtth: 150, trigger: c => c.gdp > 0,
    desc: c => `Demand collapses and companies lay off workers across ${c.name}.`,
    options: [{ text: 'Stimulus spending', ai: 3, fx: { debt: 0.03, mod: { name: 'Recession (stimulus)', fx: { gdp: -0.015 }, days: 365 } } }, { text: 'Austerity', ai: 2, fx: { approval: -0.06, mod: { name: 'Recession', fx: { gdp: -0.04 }, days: 365 } } }] },
  { id: 'famine', title: 'Famine', mtth: 3, trigger: c => (c.foodShort || 0) > 0.08,
    desc: c => `Food shortages are causing hunger in the provinces of ${c.name}.`,
    options: [{ text: 'Buy grain abroad at any price', ai: 3, fx: { money: -0.01, approval: 0.02 } }, { text: 'Introduce rationing', ai: 2, fx: { approval: -0.07, stab: -0.03 } }] },
  { id: 'harvest', title: 'Bumper Harvest', mtth: 60, trigger: c => (c.food?.balance || 0) > 0,
    desc: () => 'Fine weather has produced a record harvest.', options: [{ text: 'Good news', ai: 1, fx: { money: 0.004, approval: 0.02 } }] },
  { id: 'epidemic', title: 'Epidemic', mtth: 200, trigger: c => c.pop > 1e6,
    desc: c => `An infectious disease is spreading through the cities of ${c.name}.`,
    options: [{ text: 'Quarantine and vaccinate', ai: 3, fx: { money: -0.004, mod: { name: 'Quarantine', fx: { gdp: -0.01 }, days: 180 }, rbonus: { cat: 'medicine', b: 0.5 } } }, { text: 'Keep the economy open', ai: 1, fx: { approval: -0.05, custom: c => { for (const p of owned(c.tag)) G.state.prov.pop[p] *= 0.996; } } }] },
  { id: 'disaster', title: 'Natural Disaster', mtth: 160, trigger: c => c.pop > 2e5,
    desc: c => `An earthquake and floods have struck ${G.disasterProv != null ? '' : ''}${c.name}, destroying homes and infrastructure.`,
    options: [{ text: 'Fund the relief effort', ai: 3, fx: { money: -0.006, approval: 0.04, custom: disasterHit } }, { text: 'Local authorities will cope', ai: 1, fx: { approval: -0.05, custom: disasterHit } }] },
  { id: 'breakthrough', title: 'Scientific Breakthrough', mtth: 70, trigger: c => c.edu > 0.35,
    desc: c => `Researchers at a ${c.adj} university announce a remarkable discovery.`,
    options: [{ text: 'Fund industrial research', ai: 2, fx: { rbonus: { cat: 'industry', b: 1 } } }, { text: 'Fund computing research', ai: 2, fx: { rbonus: { cat: 'computing', b: 1 } } }, { text: 'Fund medical research', ai: 1, fx: { rbonus: { cat: 'medicine', b: 1 } } }] },
  { id: 'refugees', title: 'Refugees at the Border', mtth: 12, trigger: c => neighborTags(c.tag).some(t => isAtWar(t) && !atWar(t, c.tag)) && !isAtWar(c.tag),
    desc: () => 'Thousands flee a neighbouring war zone and ask for shelter.',
    options: [{ text: 'Open the border', ai: 2, fx: { stab: -0.02, opinionAll: 2, custom: c => { const p = c.capital; if (p >= 0) G.state.prov.pop[p] += c.pop * 0.002; } } }, { text: 'Close the border', ai: 2, fx: { approval: 0.01, opinionAll: -2 } }] },
  { id: 'border_incident', title: 'Border Incident', mtth: 40, trigger: c => neighborTags(c.tag).some(t => opinion(c.tag, t) < -30 && !atWar(t, c.tag)),
    desc: () => 'Soldiers have exchanged fire across a disputed border post.',
    options: [{ text: 'Demand an apology', ai: 2, fx: { ws: 0.04, tension: 0.01 } }, { text: 'Calm the situation', ai: 2, fx: { stab: 0.01 } }] },
  { id: 'parade', title: 'Military Parade', mtth: 60, trigger: c => ['fascist', 'communist', 'authoritarian'].includes(c.gov),
    desc: c => `${c.leader.name} reviews a grand parade of the armed forces.`, options: [{ text: 'Show our strength', ai: 1, fx: { ws: 0.04, pp: 20 } }] },
  { id: 'royal_wedding', title: 'Royal Wedding', mtth: 90, trigger: c => c.gov === 'monarchy',
    desc: () => 'The heir to the throne marries amid great celebrations.', options: [{ text: 'Long live the crown!', ai: 1, fx: { stab: 0.04, ideo: { monarchy: 0.03 } } }] },
  { id: 'party_purge', title: 'Party Purge', mtth: 72, trigger: c => c.gov === 'communist' && c.stab < 0.6,
    desc: () => 'Hardliners accuse party officials of deviationism.', options: [{ text: 'Purge them', ai: 2, fx: { stab: 0.05, approval: -0.04, pp: 40 } }, { text: 'Show leniency', ai: 1, fx: { ideo: { democratic: 0.02 } } }] },
  { id: 'coup_plot', title: 'Officers\' Conspiracy', mtth: 30, trigger: c => c.gov !== 'democratic' && c.stab < 0.35,
    desc: () => 'The secret police uncover a plot among senior officers.', options: [{ text: 'Arrest the plotters', ai: 2, fx: { stab: 0.04, mod: { name: 'Purged Officers', fx: { org: -0.05 }, days: 365 } } }, { text: 'Buy their loyalty', ai: 2, fx: { money: -0.005, stab: 0.03 } }] },
  { id: 'oil_found', title: 'Oil Discovered', mtth: 400, trigger: c => c.pop > 1e5,
    desc: () => 'Geologists have struck oil.', options: [{ text: 'Develop the field', ai: 1, fx: { custom: c => { const ps = owned(c.tag); const p = ps[Math.floor(G.rng() * ps.length)]; if (p != null) G.state.prov.res[p * 6] += 4; } } }] },
  { id: 'labour_shortage', title: 'Labour Shortage', mtth: 36, trigger: c => c.unemp < 0.025 && c.growth > 0,
    desc: () => 'Factories cannot find enough workers.', options: [{ text: 'Encourage immigration', ai: 2, fx: { stab: -0.02, custom: c => { const p = c.capital; if (p >= 0) G.state.prov.pop[p] += c.pop * 0.004; } } }, { text: 'Invest in automation', ai: 2, fx: { rbonus: { cat: 'industry', b: 0.8 } } }] },
  { id: 'inflation_crisis', title: 'Inflation Crisis', mtth: 6, trigger: c => c.infl > 0.18,
    desc: c => `Prices in ${c.name} are rising out of control.`, options: [{ text: 'Raise interest rates sharply', ai: 3, fx: { infl: -0.08, mod: { name: 'Tight Money', fx: { gdp: -0.03 }, days: 365 } } }, { text: 'Print more money', ai: 1, fx: { infl: 0.05, money: 0.01 } }] },
  { id: 'debt_crisis', title: 'Debt Crisis', mtth: 12, trigger: c => c.debt > c.gdp * 1.6 && c.interestRate > 0.07,
    desc: () => 'Creditors doubt our ability to pay. Bond yields soar.', options: [{ text: 'Austerity package', ai: 3, fx: { approval: -0.08, spend: { welfare: -0.02 }, debt: -0.05 } }, { text: 'Seek a bailout', ai: 2, fx: { debt: -0.15, stab: -0.04, pp: -60 } }] },
  { id: 'olympics', title: 'Hosting the Olympic Games', mtth: 300, trigger: c => c.gdp > 2e11 && yearOf(G.state.day) >= 1920 && !isAtWar(c.tag),
    desc: c => `${c.name} has been chosen to host the Olympic Games.`, options: [{ text: 'Spare no expense', ai: 2, fx: { money: -0.004, approval: 0.06, opinionAll: 4 } }, { text: 'Modest games', ai: 1, fx: { approval: 0.02 } }] },
  { id: 'tourism', title: 'Tourism Boom', mtth: 80, trigger: c => yearOf(G.state.day) > 1955 && c.qol > 0.55,
    desc: () => 'Visitors flock to our beaches and historic cities.', options: [{ text: 'Welcome them', ai: 1, fx: { money: 0.004 } }] },
  { id: 'nuclear_test', title: 'Nuclear Test', mtth: 36, trigger: c => !!Object.keys(c.techs).includes('sp_abomb') && !c.flags.nukeTest,
    desc: c => `${c.name} can detonate its first nuclear device.`, options: [{ text: 'Conduct the test', ai: 2, fx: { tension: 0.04, opinionAll: -5, flag: 'nukeTest', mod: { name: 'Nuclear Power', fx: { influence: 0.15 } } } }, { text: 'Keep it secret', ai: 1, fx: { flag: 'nukeTest' } }] },
  { id: 'culture', title: 'Cultural Golden Age', mtth: 120, trigger: c => c.stab > 0.6 && c.qol > 0.4,
    desc: c => `${c.adj} writers, painters and musicians enjoy international acclaim.`, options: [{ text: 'Celebrate', ai: 1, fx: { stab: 0.03, opinionAll: 3 } }] },
  { id: 'climate', title: 'Extreme Weather', mtth: 50, trigger: c => yearOf(G.state.day) > 2000,
    desc: () => 'Heatwaves and droughts damage crops and strain the power grid.', options: [{ text: 'Invest in resilience', ai: 2, fx: { money: -0.003, rbonus: { cat: 'energy', b: 0.5 } } }, { text: 'Absorb the losses', ai: 1, fx: { mod: { name: 'Drought', fx: { agri: -0.1 }, days: 365 } } }] },
  { id: 'talented_general', title: 'A Rising Commander', mtth: 40, trigger: c => isAtWar(c.tag),
    desc: () => 'A young officer has distinguished himself in battle.', options: [{ text: 'Promote him', ai: 1, fx: { custom: c => { G.bus.emit('newGeneral', c.tag); } } }] },
];
function disasterHit(c) {
  const ps = owned(c.tag); if (!ps.length) return;
  const p = ps[Math.floor(G.rng() * ps.length)];
  const pr = G.state.prov;
  pr.dev[p] = Math.min(0.5, pr.dev[p] + 0.25); pr.infra[p] = Math.max(0, pr.infra[p] - 1); pr.pop[p] *= 0.997;
}
// player-facing system events (choices shown in UI; handled in game/events.js)
export const SYSTEM_EVENTS = ['coup_threat', 'radical_victory', 'independence', 'proposal', 'call_to_arms', 'peace_offer'];
