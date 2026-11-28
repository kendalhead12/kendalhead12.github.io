// Global Dominion — technology tree. Each category is a chain; some techs need techs from other chains.
// fx keys (country modifiers): prod (GDP productivity), ind (factory output), build (construction speed),
// agri (food yield), health (lower mortality), research, stab, pp, supply, energy, extract (resources),
// autom (fewer workers per factory), urban, edu, trade, influence, land_att, land_def, org, armor,
// air_att, air_def, nav_att, nav_def, gen_inf/gen_art/gen_arm/gen_air/gen_nav (equipment generations),
// unlock: [...] (unit types / features), slots (research slots), bslots (building slots)
export const TECH_CATS = {
  industry: { name: 'Industry', icon: '🏭', color: '#c8964a' },
  transport: { name: 'Transportation', icon: '🚂', color: '#8a9aa8' },
  computing: { name: 'Computing', icon: '💻', color: '#5ab0d0' },
  energy: { name: 'Energy', icon: '⚡', color: '#e0c040' },
  agriculture: { name: 'Agriculture', icon: '🌾', color: '#7ab04a' },
  medicine: { name: 'Medicine', icon: '⚕', color: '#d06a6a' },
  comms: { name: 'Communications', icon: '📡', color: '#a07ad0' },
  land: { name: 'Land Warfare', icon: '⚔', color: '#8a8a5a' },
  naval: { name: 'Naval Warfare', icon: '⚓', color: '#4a7ab0' },
  air: { name: 'Air Warfare', icon: '✈', color: '#7aa0c8' },
  space: { name: 'Space & Rocketry', icon: '🚀', color: '#9aa0e0' },
};
const T = [];
function chain(cat, list) {
  let prev = null;
  for (const [id, name, year, fx, extraReq, desc] of list) {
    const req = [];
    if (prev) req.push(prev);
    if (extraReq) req.push(...extraReq);
    T.push({ id, cat, name, year, fx: fx || {}, req, desc: desc || '' });
    prev = id;
  }
}
chain('industry', [
  ['ind_steam', 'Steam Mechanisation', 1890, { ind: 0.04 }, null, 'Steam-driven factories form the backbone of early industry.'],
  ['ind_assembly', 'Assembly Line', 1913, { ind: 0.06, build: 0.05 }, null, 'Moving assembly lines multiply factory output.'],
  ['ind_massprod', 'Mass Production', 1920, { ind: 0.06, prod: 0.02 }],
  ['ind_tools', 'Precision Machine Tools', 1930, { ind: 0.05, build: 0.08, bslots: 1 }],
  ['ind_dispersed', 'Dispersed Industry', 1936, { ind: 0.05, bslots: 1 }, null, 'Spreading production out makes it harder to bomb and easier to staff.'],
  ['ind_flowline', 'Flow-Line Production', 1939, { ind: 0.08, prod: 0.02 }],
  ['ind_synthetic', 'Synthetic Materials', 1942, { ind: 0.04, extract: 0.1 }, ['en_synfuel']],
  ['ind_auto1', 'Early Automation', 1952, { ind: 0.06, autom: 0.12 }],
  ['ind_nc', 'Numerical Control', 1962, { ind: 0.06, prod: 0.03, bslots: 1 }, ['comp_ic']],
  ['ind_robot', 'Industrial Robotics', 1978, { ind: 0.08, autom: 0.15 }, ['comp_micro']],
  ['ind_lean', 'Lean Manufacturing', 1990, { ind: 0.06, build: 0.1, prod: 0.03 }],
  ['ind_additive', 'Additive Manufacturing', 2012, { ind: 0.06, build: 0.1, bslots: 1 }],
  ['ind_nano', 'Nanomanufacturing', 2032, { ind: 0.1, prod: 0.05 }],
  ['ind_autofac', 'Autonomous Factories', 2045, { ind: 0.15, autom: 0.3, build: 0.15 }, ['comp_agi']],
]);
chain('transport', [
  ['tr_rail', 'Railway Networks', 1890, { supply: 0.1, prod: 0.02 }],
  ['tr_motor', 'Motor Vehicles', 1910, { supply: 0.05 }],
  ['tr_roads', 'Paved Highways', 1925, { supply: 0.08, prod: 0.02, build: 0.03 }],
  ['tr_diesel', 'Diesel Locomotives', 1935, { supply: 0.1, prod: 0.02 }],
  ['tr_aviation', 'Commercial Aviation', 1937, { trade: 0.05, prod: 0.01 }],
  ['tr_interstate', 'Interstate Highways', 1956, { supply: 0.1, prod: 0.03, urban: 0.1 }],
  ['tr_container', 'Containerisation', 1965, { trade: 0.15, prod: 0.02 }],
  ['tr_jetliner', 'Jet Airliners', 1970, { trade: 0.08, influence: 0.05 }],
  ['tr_hsr', 'High-Speed Rail', 1990, { supply: 0.1, prod: 0.02 }],
  ['tr_ev', 'Electric Vehicles', 2016, { prod: 0.02, energy: 0.05 }, ['en_battery']],
  ['tr_autonomous', 'Autonomous Transport', 2032, { supply: 0.15, prod: 0.04 }, ['comp_ai']],
  ['tr_hyperloop', 'Hyperloop Freight', 2045, { trade: 0.15, prod: 0.03 }],
]);
chain('computing', [
  ['comp_calc', 'Mechanical Calculators', 1900, { research: 0.03 }],
  ['comp_em', 'Electromechanical Computers', 1938, { research: 0.05 }],
  ['comp_elec', 'Electronic Computers', 1946, { research: 0.06, slots: 1 }],
  ['comp_transistor', 'Transistors', 1952, { research: 0.05, prod: 0.02 }],
  ['comp_ic', 'Integrated Circuits', 1962, { research: 0.06, prod: 0.02 }],
  ['comp_micro', 'Microprocessors', 1972, { research: 0.06, prod: 0.03 }],
  ['comp_pc', 'Personal Computers', 1982, { prod: 0.04, edu: 0.1 }],
  ['comp_internet', 'The Internet', 1992, { prod: 0.05, research: 0.08, trade: 0.1, slots: 1 }],
  ['comp_mobile', 'Mobile Computing', 2007, { prod: 0.04, edu: 0.1 }],
  ['comp_cloud', 'Cloud Computing', 2012, { prod: 0.04, research: 0.05 }],
  ['comp_ai', 'Artificial Intelligence', 2022, { prod: 0.06, research: 0.1 }],
  ['comp_quantum', 'Quantum Computing', 2035, { research: 0.15, slots: 1 }],
  ['comp_agi', 'General Machine Intelligence', 2048, { prod: 0.15, research: 0.25 }],
]);
chain('energy', [
  ['en_coal', 'Coal Power Stations', 1890, { energy: 0.1 }],
  ['en_oil', 'Oil Refining', 1910, { energy: 0.05, extract: 0.08 }],
  ['en_hydro', 'Hydroelectric Dams', 1930, { energy: 0.1 }],
  ['en_synfuel', 'Synthetic Fuel', 1936, { extract: 0.1 }],
  ['en_grid', 'National Power Grids', 1945, { energy: 0.1, prod: 0.02 }],
  ['en_fission', 'Nuclear Fission Power', 1956, { energy: 0.2 }, ['sp_nuclear']],
  ['en_gasturb', 'Combined-Cycle Gas Turbines', 1968, { energy: 0.1 }],
  ['en_solar', 'Solar Photovoltaics', 1982, { energy: 0.08 }, ['comp_ic']],
  ['en_wind', 'Wind Turbines', 1995, { energy: 0.08 }],
  ['en_smart', 'Smart Grid', 2010, { energy: 0.1, prod: 0.02 }, ['comp_internet']],
  ['en_battery', 'Grid Battery Storage', 2018, { energy: 0.1 }],
  ['en_smr', 'Small Modular Reactors', 2030, { energy: 0.15 }],
  ['en_fusion', 'Fusion Power', 2048, { energy: 0.4, prod: 0.05 }],
]);
chain('agriculture', [
  ['ag_rotation', 'Scientific Crop Rotation', 1890, { agri: 0.08 }],
  ['ag_tractor', 'Tractors', 1920, { agri: 0.1, autom: 0.03 }],
  ['ag_fert', 'Chemical Fertilisers', 1930, { agri: 0.12 }],
  ['ag_pest', 'Pesticides', 1946, { agri: 0.1, health: 0.02 }],
  ['ag_green', 'Green Revolution', 1965, { agri: 0.25, health: 0.03 }],
  ['ag_irrig', 'Modern Irrigation', 1975, { agri: 0.12 }],
  ['ag_gmo', 'Genetically Modified Crops', 1996, { agri: 0.15 }],
  ['ag_precision', 'Precision Agriculture', 2012, { agri: 0.1, autom: 0.05 }],
  ['ag_vertical', 'Vertical Farming', 2026, { agri: 0.12, urban: 0.05 }],
  ['ag_synthfood', 'Cultured Food', 2040, { agri: 0.3 }],
]);
chain('medicine', [
  ['med_germ', 'Germ Theory & Sanitation', 1890, { health: 0.06, urban: 0.05 }],
  ['med_vacc', 'Vaccination Programmes', 1920, { health: 0.06 }],
  ['med_sulfa', 'Sulfa Drugs', 1936, { health: 0.04 }],
  ['med_antibio', 'Antibiotics', 1943, { health: 0.08 }],
  ['med_immun', 'Mass Immunisation', 1956, { health: 0.08 }],
  ['med_hospital', 'Modern Hospitals', 1966, { health: 0.06, stab: 0.01 }],
  ['med_transplant', 'Organ Transplants', 1975, { health: 0.04 }],
  ['med_genetic', 'Genetic Medicine', 2002, { health: 0.05 }, ['comp_micro']],
  ['med_mrna', 'mRNA Platforms', 2021, { health: 0.05 }],
  ['med_genetherapy', 'Gene Therapy', 2032, { health: 0.06 }],
  ['med_longevity', 'Life Extension', 2048, { health: 0.12, stab: 0.02 }],
]);
chain('comms', [
  ['com_telegraph', 'Telegraph Networks', 1890, { pp: 0.05, trade: 0.03 }],
  ['com_radio', 'Radio Broadcasting', 1922, { pp: 0.08, stab: 0.01 }],
  ['com_radar', 'Radar', 1938, { air_def: 0.08, nav_def: 0.06 }],
  ['com_tv', 'Television', 1950, { pp: 0.08, stab: 0.02, influence: 0.05 }],
  ['com_satcom', 'Communication Satellites', 1965, { influence: 0.05, trade: 0.05 }, ['sp_sat']],
  ['com_fiber', 'Fibre Optics', 1985, { trade: 0.06, prod: 0.02 }],
  ['com_mobile', 'Mobile Telephony', 1993, { prod: 0.03, pp: 0.05 }],
  ['com_broadband', 'Broadband Internet', 2003, { prod: 0.03, edu: 0.1 }, ['comp_internet']],
  ['com_5g', '5G Networks', 2020, { prod: 0.03 }],
  ['com_mesh', 'Global Satellite Mesh', 2034, { prod: 0.03, influence: 0.08 }],
]);
chain('land', [
  ['land_rifles', 'Bolt-Action Rifles', 1900, { gen_inf: 1 }],
  ['land_mg', 'Machine Guns', 1910, { land_def: 0.08 }],
  ['land_arty', 'Quick-Firing Artillery', 1914, { gen_art: 1 }],
  ['land_tanks', 'Tanks', 1917, { unlock: ['arm'], gen_arm: 1 }, ['tr_motor']],
  ['land_motor', 'Motorised Infantry', 1930, { unlock: ['mot'], org: 0.05 }],
  ['land_inf2', 'Infantry Weapons II', 1936, { gen_inf: 1, land_att: 0.05 }],
  ['land_medtank', 'Medium Tanks', 1938, { gen_arm: 1, armor: 0.1 }],
  ['land_mobile', 'Mobile Warfare Doctrine', 1939, { land_att: 0.08, org: 0.05 }],
  ['land_inf3', 'Infantry Weapons III', 1942, { gen_inf: 1, gen_art: 1 }],
  ['land_heavytank', 'Heavy Tanks', 1943, { gen_arm: 1, armor: 0.1 }],
  ['land_mech', 'Mechanised Infantry', 1950, { unlock: ['mech'], org: 0.05 }],
  ['land_mbt', 'Main Battle Tanks', 1962, { gen_arm: 1, land_att: 0.06 }],
  ['land_combined', 'Combined Arms Doctrine', 1975, { land_att: 0.06, land_def: 0.06, gen_inf: 1 }],
  ['land_pgm', 'Precision-Guided Munitions', 1991, { gen_art: 1, land_att: 0.08 }, ['comp_micro']],
  ['land_netcentric', 'Network-Centric Warfare', 2005, { org: 0.08, land_def: 0.06, gen_inf: 1 }],
  ['land_drones', 'Drone Warfare', 2020, { land_att: 0.1, gen_art: 1 }],
  ['land_robotic', 'Robotic Infantry', 2036, { gen_inf: 1, land_att: 0.1, land_def: 0.1 }, ['comp_ai']],
]);
chain('naval', [
  ['nav_dread', 'Dreadnoughts', 1906, { gen_nav: 1 }],
  ['nav_sub', 'Submarines', 1912, { unlock: ['ss'] }],
  ['nav_carrier', 'Naval Aviation', 1922, { unlock: ['cv'] }, ['air_mil']],
  ['nav_fleetcv', 'Fleet Carriers', 1936, { gen_nav: 1, nav_att: 0.06 }],
  ['nav_radarfc', 'Radar Fire Control', 1941, { nav_att: 0.08 }, ['com_radar']],
  ['nav_nucsub', 'Nuclear Submarines', 1955, { gen_nav: 1 }, ['en_fission']],
  ['nav_missile', 'Guided-Missile Ships', 1962, { nav_att: 0.1 }],
  ['nav_supercv', 'Supercarriers', 1975, { gen_nav: 1, nav_def: 0.08 }],
  ['nav_aegis', 'Integrated Air Defence (Aegis)', 1983, { nav_def: 0.12 }],
  ['nav_stealth', 'Stealth Warships', 2010, { gen_nav: 1, nav_def: 0.08 }],
  ['nav_unmanned', 'Unmanned Naval Systems', 2030, { nav_att: 0.12 }],
]);
chain('air', [
  ['air_mil', 'Military Aviation', 1912, { gen_air: 1 }],
  ['air_fighter', 'Fighter Aircraft', 1916, { air_att: 0.08 }],
  ['air_bomber', 'Strategic Bombers', 1930, { unlock: ['bmb'] }],
  ['air_mono', 'Monoplane Fighters', 1936, { gen_air: 1 }],
  ['air_cas', 'Close Air Support', 1938, { unlock: ['cas'] }],
  ['air_jet', 'Jet Engines', 1944, { gen_air: 1, air_att: 0.08 }],
  ['air_super', 'Supersonic Aircraft', 1955, { gen_air: 1 }],
  ['air_heli', 'Helicopters', 1958, { supply: 0.05, land_att: 0.03 }],
  ['air_aam', 'Air-to-Air Missiles', 1962, { air_att: 0.1 }],
  ['air_stealth', 'Stealth Aircraft', 1985, { gen_air: 1, air_def: 0.1 }],
  ['air_5gen', 'Fifth-Generation Fighters', 2005, { gen_air: 1, air_att: 0.08 }],
  ['air_ucav', 'Combat Drones', 2015, { air_att: 0.06, land_att: 0.04 }],
  ['air_6gen', 'Sixth-Generation Fighters', 2035, { gen_air: 1, air_att: 0.1 }],
]);
chain('space', [
  ['sp_rocket', 'Liquid-Fuel Rocketry', 1935, { research: 0.02 }],
  ['sp_nuclear', 'Nuclear Physics', 1940, { research: 0.03 }],
  ['sp_abomb', 'Atomic Weapons', 1945, { unlock: ['nuke'], influence: 0.1 }],
  ['sp_icbm', 'Ballistic Missiles', 1952, { unlock: ['icbm'] }],
  ['sp_sat', 'Artificial Satellites', 1957, { influence: 0.1, research: 0.03 }],
  ['sp_human', 'Human Spaceflight', 1961, { influence: 0.1, stab: 0.02 }],
  ['sp_moon', 'Moon Landing', 1969, { influence: 0.2, stab: 0.03, research: 0.03 }],
  ['sp_station', 'Space Stations', 1975, { research: 0.05 }],
  ['sp_gps', 'Satellite Navigation', 1992, { supply: 0.05, prod: 0.02 }],
  ['sp_reusable', 'Reusable Rockets', 2016, { research: 0.04, trade: 0.03 }],
  ['sp_lunarbase', 'Lunar Base', 2035, { influence: 0.15, research: 0.05 }],
  ['sp_mars', 'Mars Colony', 2050, { influence: 0.25, stab: 0.03, research: 0.06 }],
]);
export const TECHS = T;
export const TECH = Object.fromEntries(T.map(t => [t.id, t]));
export const TECH_ORDER = T.map(t => t.id);
// base research cost in "research days" — later techs are larger projects
export function techCost(t) { return Math.round(110 + Math.max(0, t.year - 1900) * 0.9); }
