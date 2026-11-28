// Global Dominion — rules data: buildings, laws, battalions, ships, aircraft, resources, terrain.
export const RESOURCES = ['oil', 'coal', 'steel', 'aluminium', 'rubber', 'rare'];
export const RES_INFO = {
  oil: { name: 'Oil', icon: '🛢', price: 1.0, color: '#3a3a3a' }, coal: { name: 'Coal', icon: '⛏', price: 0.45, color: '#5a4a3a' },
  steel: { name: 'Steel', icon: '⚙', price: 0.7, color: '#8a9aaa' }, aluminium: { name: 'Aluminium', icon: '◇', price: 0.9, color: '#b0c0d0' },
  rubber: { name: 'Rubber', icon: '◍', price: 0.8, color: '#6a8a4a' }, rare: { name: 'Rare Metals', icon: '✦', price: 1.6, color: '#c0a0e0' },
};
// [lon, lat, radiusKm, resource, amount] — approximate real-world deposits
export const RES_HOTSPOTS = [
  [-97, 31, 700, 'oil', 40], [-98, 36, 500, 'oil', 20], [-149, 69, 500, 'oil', 15], [-113, 55, 600, 'oil', 22], [-102, 32, 400, 'oil', 15],
  [-67, 9, 500, 'oil', 28], [-93, 19, 500, 'oil', 18], [-74, 5, 400, 'oil', 6], [-77, -1, 400, 'oil', 6], [-64, -38, 600, 'oil', 6], [-44, -22, 400, 'oil', 14],
  [48, 29, 600, 'oil', 60], [50, 26, 500, 'oil', 50], [52, 24, 500, 'oil', 30], [44, 34, 500, 'oil', 35], [49, 31, 500, 'oil', 45], [57, 22, 400, 'oil', 10],
  [50, 40, 300, 'oil', 22], [26, 45, 250, 'oil', 10], [3, 59, 400, 'oil', 18], [7, 4.5, 500, 'oil', 22], [3, 29, 700, 'oil', 18], [20, 29, 700, 'oil', 20],
  [13, -6, 400, 'oil', 10], [70, 61, 900, 'oil', 50], [53, 47, 600, 'oil', 22], [55, 55, 500, 'oil', 14], [117, 2, 500, 'oil', 10], [102, -1, 500, 'oil', 12],
  [124, 46, 400, 'oil', 8], [84, 44, 600, 'oil', 6], [143, 51, 300, 'oil', 6], [31, 28, 400, 'oil', 6], [53, 38, 400, 'oil', 6],
  [-82, 38, 600, 'coal', 25], [-106, 43, 500, 'coal', 15], [7, 51.4, 250, 'coal', 22], [18.8, 50.2, 250, 'coal', 15], [37.8, 48, 300, 'coal', 18],
  [87, 54, 500, 'coal', 25], [112, 38, 600, 'coal', 40], [118, 41, 500, 'coal', 15], [86, 23.5, 400, 'coal', 25], [148, -23, 600, 'coal', 18],
  [29, -26, 500, 'coal', 15], [-2, 53.5, 300, 'coal', 15], [3.5, 50.4, 200, 'coal', 6], [131, 33.5, 200, 'coal', 5], [73, 50, 500, 'coal', 12],
  [107, -2, 600, 'coal', 10], [-73, 10, 300, 'coal', 5],
  [6.2, 49.4, 250, 'steel', 15], [33.4, 47.9, 300, 'steel', 22], [60, 57, 600, 'steel', 25], [20.2, 67.8, 300, 'steel', 15], [-92, 47.5, 400, 'steel', 18],
  [-79.9, 40.4, 300, 'steel', 12], [123, 41, 400, 'steel', 15], [118.5, -22, 700, 'steel', 30], [-44, -20, 500, 'steel', 25], [85, 22, 400, 'steel', 15],
  [37, 51, 300, 'steel', 10], [-66, 53, 500, 'steel', 8], [116, 40.5, 300, 'steel', 8], [-2, 54, 300, 'steel', 6], [12, 51.5, 200, 'steel', 5],
  [-13.5, 11, 500, 'aluminium', 20], [-77.5, 18, 150, 'aluminium', 10], [142, -12.5, 500, 'aluminium', 18], [-55, 5, 300, 'aluminium', 8],
  [18, 47, 200, 'aluminium', 8], [6, 43.5, 200, 'aluminium', 5], [-48, -3, 500, 'aluminium', 10], [107, 26, 400, 'aluminium', 8], [83, 19, 400, 'aluminium', 8],
  [101.5, 4, 400, 'rubber', 22], [102, 1, 500, 'rubber', 18], [107, 11, 300, 'rubber', 10], [100.5, 13.5, 400, 'rubber', 12], [-10, 6.5, 250, 'rubber', 10],
  [-60, -5, 900, 'rubber', 8], [110, -7, 400, 'rubber', 10], [81, 7.5, 200, 'rubber', 6], [23, 0, 600, 'rubber', 6], [-90, 15, 300, 'rubber', 2],
  [116, 26, 600, 'rare', 15], [111, 40, 400, 'rare', 12], [26, -11, 400, 'rare', 15], [29, -18, 400, 'rare', 6], [-8, 40, 300, 'rare', 5],
  [35, 39, 400, 'rare', 6], [26, -25, 500, 'rare', 12], [-68, -22, 500, 'rare', 10], [-115, 36, 400, 'rare', 6], [60, 57, 500, 'rare', 6],
  [127, 38, 200, 'rare', 4], [138, -28, 800, 'rare', 8], [-70, -30, 500, 'rare', 8], [100, 22, 400, 'rare', 4],
];

export const BUILDINGS = {
  civ: { name: 'Civilian Factory', cost: 10800, icon: '🏭', slot: true, desc: 'Produces consumer goods and construction capacity. Raises GDP and employment.' },
  mil: { name: 'Military Factory', cost: 7200, icon: '⚙', slot: true, desc: 'Produces military equipment on production lines.' },
  dock: { name: 'Naval Dockyard', cost: 6400, icon: '⚓', slot: true, coastal: true, desc: 'Builds warships.' },
  infra: { name: 'Infrastructure', cost: 3000, icon: '🛣', max: 10, desc: 'Roads and utilities: supply, movement, resource extraction and productivity.' },
  rail: { name: 'Railway', cost: 4000, icon: '🚆', max: 5, desc: 'Rail links move supply and raise the value of industry.' },
  port: { name: 'Port', cost: 2500, icon: '⚓', max: 5, coastal: true, desc: 'Trade, naval supply and amphibious logistics.' },
  air: { name: 'Airport', cost: 2000, icon: '✈', max: 5, desc: 'Bases air wings and boosts trade and tourism.' },
  power: { name: 'Power Plant', cost: 4500, icon: '⚡', max: 10, desc: 'Generates electricity for industry and cities.' },
  farm: { name: 'Agricultural Development', cost: 2500, icon: '🌾', max: 10, desc: 'Irrigation and modern farming increase food output.' },
  mine: { name: 'Mining Complex', cost: 3200, icon: '⛏', max: 5, desc: 'Increases extraction of local natural resources.' },
  fort: { name: 'Fortifications', cost: 2500, icon: '🏰', max: 5, desc: 'Defensive works: attackers fight at a penalty.' },
  lab: { name: 'Research Institute', cost: 6000, icon: '🔬', max: 3, desc: 'Universities and laboratories: research speed and education.' },
};
export const BUILD_ORDER = ['civ', 'mil', 'dock', 'infra', 'rail', 'power', 'farm', 'mine', 'port', 'air', 'lab', 'fort'];

export const LAWS = {
  conscription: { name: 'Conscription', opts: [
    { id: 'disarmed', name: 'Disarmed Nation', mp: 0.01, fx: { ind: 0.05 }, desc: 'Minimal army. +5% factory output.' },
    { id: 'volunteer', name: 'Volunteer Only', mp: 0.015, fx: {} },
    { id: 'limited', name: 'Limited Conscription', mp: 0.025, fx: {}, req: { ws: 0.15 } },
    { id: 'extensive', name: 'Extensive Conscription', mp: 0.05, fx: { prod: -0.03 }, req: { ws: 0.35 } },
    { id: 'service', name: 'Service by Requirement', mp: 0.1, fx: { prod: -0.08, ind: -0.04 }, req: { ws: 0.6 } },
    { id: 'all', name: 'All Adults Serve', mp: 0.2, fx: { prod: -0.2, ind: -0.1 }, req: { ws: 0.8 } },
  ] },
  economy: { name: 'Economy', opts: [
    { id: 'civilian', name: 'Civilian Economy', cg: 0.35, fx: { approval: 0.04 }, desc: '35% of civilian factories make consumer goods.' },
    { id: 'early', name: 'Early Mobilisation', cg: 0.3, fx: {}, req: { ws: 0.1 } },
    { id: 'partial', name: 'Partial Mobilisation', cg: 0.25, fx: { milOut: 0.1 }, req: { ws: 0.25 } },
    { id: 'war', name: 'War Economy', cg: 0.15, fx: { milOut: 0.2, approval: -0.05 }, req: { ws: 0.5 } },
    { id: 'total', name: 'Total Mobilisation', cg: 0.05, fx: { milOut: 0.3, approval: -0.12, prod: -0.05 }, req: { ws: 0.8 } },
  ] },
  trade: { name: 'Trade', opts: [
    { id: 'free', name: 'Free Trade', exp: 1.0, fx: { trade: 0.15, prod: 0.02 }, desc: 'Maximum trade income; resources flow abroad.' },
    { id: 'export', name: 'Export Focus', exp: 0.8, fx: { trade: 0.08 } },
    { id: 'limited', name: 'Limited Exports', exp: 0.5, fx: {} },
    { id: 'closed', name: 'Closed Economy', exp: 0.15, fx: { trade: -0.15, prod: -0.03, stab: 0.02 } },
  ] },
  press: { name: 'Press', opts: [
    { id: 'free', name: 'Free Press', fx: { approval: 0.03, research: 0.03, pp: -0.1 }, desc: 'Open debate: approval and research, less political control.' },
    { id: 'state', name: 'State Media', fx: { pp: 0.05 } },
    { id: 'propaganda', name: 'Propaganda Ministry', fx: { pp: 0.15, ws: 0.05, research: -0.03 }, req: { notDem: true } },
  ] },
};

// Battalions. Stats are per battalion (generation 1); equipment: inf, sup (artillery/support), arm, mot.
export const BATS = {
  inf: { name: 'Infantry', short: 'INF', mp: 1000, eq: { inf: 100 }, soft: 6, hard: 1, def: 22, brk: 3, hp: 25, org: 60, hardness: 0, armor: 0, ap: 4, speed: 4, width: 2, supply: 0.07 },
  mtn: { name: 'Mountaineers', short: 'MTN', mp: 1000, eq: { inf: 120 }, soft: 6, hard: 1, def: 22, brk: 3, hp: 22, org: 70, hardness: 0, armor: 0, ap: 4, speed: 4, width: 2, supply: 0.08, terr: ['mountain', 'hills'] },
  mar: { name: 'Marines', short: 'MAR', mp: 1000, eq: { inf: 110 }, soft: 6, hard: 1, def: 20, brk: 3, hp: 22, org: 70, hardness: 0, armor: 0, ap: 4, speed: 4, width: 2, supply: 0.08, amphib: true },
  cav: { name: 'Cavalry', short: 'CAV', mp: 1000, eq: { inf: 100 }, soft: 5, hard: 1, def: 18, brk: 4, hp: 25, org: 70, hardness: 0, armor: 0, ap: 3, speed: 6, width: 2, supply: 0.07 },
  art: { name: 'Artillery', short: 'ART', mp: 500, eq: { inf: 12, sup: 36 }, soft: 25, hard: 2, def: 10, brk: 6, hp: 6, org: 0, hardness: 0, armor: 0, ap: 5, speed: 4, width: 3, supply: 0.12 },
  mot: { name: 'Motorised Infantry', short: 'MOT', mp: 1000, eq: { inf: 100, mot: 35 }, soft: 6, hard: 1, def: 22, brk: 3, hp: 25, org: 60, hardness: 0.1, armor: 0, ap: 4, speed: 12, width: 2, supply: 0.14, req: 'mot' },
  mech: { name: 'Mechanised Infantry', short: 'MECH', mp: 1000, eq: { inf: 100, mot: 20, arm: 10 }, soft: 8, hard: 4, def: 28, brk: 8, hp: 28, org: 65, hardness: 0.5, armor: 12, ap: 12, speed: 12, width: 2, supply: 0.2, req: 'mech' },
  arm: { name: 'Armour', short: 'ARM', mp: 500, eq: { arm: 50, mot: 10 }, soft: 15, hard: 12, def: 6, brk: 32, hp: 4, org: 10, hardness: 0.85, armor: 40, ap: 32, speed: 8, width: 2, supply: 0.3, req: 'arm' },
  sup: { name: 'Support Companies', short: 'SUP', mp: 600, eq: { inf: 40, sup: 20, mot: 10 }, soft: 4, hard: 3, def: 8, brk: 2, hp: 3, org: 10, hardness: 0, armor: 0, ap: 10, speed: 4, width: 0, supply: 0.05 },
};
export const EQUIP = {
  inf: { name: 'Small Arms', icon: '⚔', cost: 0.5 }, sup: { name: 'Artillery & Support', icon: '💥', cost: 3.5 },
  arm: { name: 'Armoured Vehicles', icon: '🛡', cost: 8 }, mot: { name: 'Motor Vehicles', icon: '🚚', cost: 2.5 },
  ftr: { name: 'Fighters', icon: '✈', cost: 24 }, bmb: { name: 'Bombers', icon: '💣', cost: 48 }, cas: { name: 'Close Air Support', icon: '🎯', cost: 26 },
};
// production cost units: one "production point" per military factory per day = 4.5 (HOI4-like)
export const SHIPS = {
  bb: { name: 'Battleship', short: 'BB', cost: 16000, att: 30, def: 26, hp: 90, aa: 4, sub: 0, speed: 28, upkeep: 0.08 },
  cv: { name: 'Carrier', short: 'CV', cost: 14000, att: 36, def: 12, hp: 70, aa: 8, sub: 2, speed: 32, upkeep: 0.12, req: 'cv' },
  cr: { name: 'Cruiser', short: 'CR', cost: 5200, att: 12, def: 10, hp: 30, aa: 4, sub: 2, speed: 32, upkeep: 0.025 },
  dd: { name: 'Destroyer', short: 'DD', cost: 1600, att: 4, def: 4, hp: 12, aa: 2, sub: 8, speed: 36, upkeep: 0.008 },
  ss: { name: 'Submarine', short: 'SS', cost: 1400, att: 6, def: 3, hp: 8, aa: 0, sub: 0, speed: 18, upkeep: 0.008, raider: true, req: 'ss' },
};
export const PLANES = {
  ftr: { name: 'Fighter Wing', range: 900, air: 30, ground: 0 },
  bmb: { name: 'Bomber Wing', range: 1700, air: 4, ground: 0, strat: 12, req: 'bmb' },
  cas: { name: 'Close Air Support Wing', range: 700, air: 6, ground: 14, req: 'cas' },
};
export const TERRAIN = {
  plains: { name: 'Plains', att: 1.0, move: 1.0, width: 1.0, color: '#b8c07a', supply: 1 },
  forest: { name: 'Forest', att: 0.82, move: 0.8, width: 0.85, color: '#4a7a3a', supply: 0.9 },
  jungle: { name: 'Jungle', att: 0.7, move: 0.6, width: 0.8, color: '#2f6a2a', supply: 0.7 },
  hills: { name: 'Hills', att: 0.75, move: 0.75, width: 0.9, color: '#a08a5a', supply: 0.85 },
  mountain: { name: 'Mountains', att: 0.55, move: 0.55, width: 0.75, color: '#8a7a6a', supply: 0.7 },
  desert: { name: 'Desert', att: 0.95, move: 0.85, width: 1.0, color: '#d8c080', supply: 0.6 },
  arctic: { name: 'Arctic', att: 0.75, move: 0.6, width: 0.8, color: '#d8e0e8', supply: 0.5 },
  urban: { name: 'Urban', att: 0.7, move: 0.9, width: 0.9, color: '#9a9aa0', supply: 1.2 },
};
export const ERA_GEN = { 1914: 1, 1936: 2, 1939: 2, 2026: 6 }; // default equipment generation by era
