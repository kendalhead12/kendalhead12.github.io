// Global Dominion — economy: GDP, budget, debt, inflation, employment, energy, food, resources & trade,
// construction (civilian factories build things) and military production (military factories).
import { G, C, owned, controlled, modSum, news, archive, atWar, isAtWar, idxOf, tagAt, treaty, orgsOf } from './core.js';
import { clamp, fmtMoney } from '../util.js';
import { BUILDINGS, RESOURCES, RES_INFO, LAWS, EQUIP, SHIPS } from '../data/rules.js';
import { militaryUpkeep, unitOilUse, addShip } from './military.js';

const R = RESOURCES.length;
// resource use per factory per month
const MIL_USE = { oil: 0.5, coal: 0.2, steel: 1.1, aluminium: 0.4, rubber: 0.3, rare: 0.12 };
const CIV_USE = { oil: 0.12, coal: 0.1, steel: 0.25, aluminium: 0.05, rubber: 0.04, rare: 0.02 };

export const fVal = () => G.state.fVal;
export const lawOpt = (c, k) => LAWS[k].opts.find(o => o.id === c.laws[k]) || LAWS[k].opts[0];
export function consumerShare(c) { return clamp(lawOpt(c, 'economy').cg + (c.flags.cgExtra || 0), 0, 0.8); }

export function buildingSlots(pid) {
  const pr = G.state.prov;
  const pop = pr.pop[pid];
  const tag = tagAt(pr.owner[pid]);
  const bonus = tag ? modSum(C(tag), 'bslots') : 0;
  return clamp(Math.floor(2 + pop / 450000 * (0.4 + pr.urban[pid]) + pr.infra[pid] * 0.3 + bonus), 2, 36);
}
export function usedSlots(pid) { const pr = G.state.prov; return pr.civ[pid] + pr.mil[pid] + pr.dock[pid]; }

// ------------------------------------------------------------------------------------------
// Aggregate provincial data into country totals (called monthly and on demand)
export function aggregate(c) {
  const pr = G.state.prov, W = G.world.provinces;
  const ids = controlled(c.tag);
  let pop = 0, urb = 0, civ = 0, mil = 0, dock = 0, infra = 0, power = 0, farmPot = 0, area = 0, labs = 0, ports = 0;
  const res = Object.fromEntries(RESOURCES.map(r => [r, 0]));
  const extract = 1 + modSum(c, 'extract');
  for (const p of ids) {
    const occ = pr.owner[p] !== c.idx; // occupied territory gives the occupier reduced output
    const k = occ ? 0.4 : 1;
    const ps = pr.pop[p];
    pop += occ ? 0 : ps; urb += occ ? 0 : ps * pr.urban[p];
    civ += pr.civ[p] * k * (1 - pr.dev[p]); mil += pr.mil[p] * k * (1 - pr.dev[p]); dock += pr.dock[p] * k * (1 - pr.dev[p]);
    infra += pr.infra[p] * ps; power += pr.power[p] * k; area += W[p].area; labs += pr.lab[p]; ports += pr.port[p];
    farmPot += W[p].area * W[p].fert * (1 + pr.farm[p] * 0.22) * k * (1 - pr.dev[p] * 0.7);
    const ext = (0.6 + pr.infra[p] * 0.05 + pr.mine[p] * 0.18) * extract * k;
    for (let r = 0; r < R; r++) if (pr.res[p * R + r]) res[RESOURCES[r]] += pr.res[p * R + r] * ext;
  }
  // provinces owned but occupied by enemies still count for population
  for (const p of owned(c.tag)) if (pr.ctrl[p] !== c.idx) { pop += pr.pop[p]; urb += pr.pop[p] * pr.urban[p]; area += W[p].area; }
  c.pop = pop; c.urbanPop = urb; c.civ = civ; c.mil = mil; c.dock = dock; c.area = area; c.labs = labs; c.ports = ports;
  c.avgInfra = pop > 0 ? infra / Math.max(1, pop) : 0;
  c.powerCap = power; c.farmPot = farmPot; c.resProd = res;
  c.provCount = owned(c.tag).length;
  return c;
}

// ------------------------------------------------------------------------------------------
export function initEconomyTargets(gdppcProv) {
  const st = G.state, pr = st.prov;
  for (const t of st.tags) {
    const c = st.countries[t];
    if (!c.alive) continue;
    let gdp = 0, pop = 0, corePop = 0;
    for (const p of owned(t)) {
      const nat = G.world.provinces[p].nat;
      const core = c.coreNats.includes(nat) || nat === t;
      const pc = gdppcProv[p] * (core ? 1 : 0.75);
      gdp += pr.pop[p] * pc; pop += pr.pop[p]; if (core) corePop += pr.pop[p];
    }
    c.gdpTarget = gdp; c.pop = pop; c.corePop = corePop; c.gdp = gdp;
  }
}
export function initEconomy(scen) {
  const st = G.state, pr = st.prov, era = st.era;
  // factories
  for (const t of st.tags) {
    const c = st.countries[t];
    if (!c.alive) continue;
    const spec = c.spec || {};
    const pc = c.gdp / Math.max(1, c.pop);
    let sInd;
    if (era === 2026) sInd = t === 'CHN' ? 0.36 : pc > 40000 ? 0.18 : pc > 10000 ? 0.26 : pc > 3000 ? 0.22 : 0.15;
    else sInd = pc > 7000 ? 0.36 : pc > 3500 ? 0.3 : pc > 2000 ? 0.2 : 0.11;
    c.sInd = sInd;
    c.sAg = era === 2026 ? (pc > 30000 ? 0.015 : pc > 8000 ? 0.06 : 0.18) : (pc > 7000 ? 0.07 : pc > 3500 ? 0.16 : pc > 1500 ? 0.3 : 0.4);
    const total = c.gdp * sInd / st.fVal;
    const milShare = spec.mil ?? (era === 2026 ? 0.06 : era === 1939 ? 0.16 : 0.12);
    let dock = spec.dock ?? (G.world.provinces[c.capital]?.coastal || owned(t).some(p => G.world.provinces[p].coastal) ? Math.round(total * 0.03) : 0);
    let mil = Math.round(total * milShare);
    let civ = Math.max(0, Math.round(total - mil - dock));
    if (c.pop > 3e5 && civ < 1 && total > 0.4) civ = 1;
    distributeFactories(c, civ, mil, dock);
  }
  // global food calibration: world production ~ 104% of demand at start
  let worldPot = 0, worldDemand = 0;
  for (const t of st.tags) { const c = st.countries[t]; if (!c.alive) continue; aggregate(c); worldPot += c.farmPot * (1 + modSumSafe(c, 'agri')); worldDemand += c.pop / 1e6; }
  st.world.foodK = worldDemand * 1.04 / Math.max(1, worldPot);
  // per-country calibration
  for (const t of st.tags) {
    const c = st.countries[t];
    if (!c.alive) continue;
    aggregate(c);
    const spec = c.spec || {};
    const pc = c.gdp / Math.max(1, c.pop);
    c.edu = clamp(era === 2026 ? 0.35 + Math.log10(Math.max(1000, pc) / 1000) * 0.32 : 0.15 + Math.log10(Math.max(500, pc) / 500) * 0.35, 0.08, 0.98);
    const ideo = c.gov;
    c.tax = era === 2026 ? clamp(0.14 + Math.log10(Math.max(1000, pc) / 1000) * 0.1, 0.12, 0.42) : era === 1914 ? 0.12 : 0.2;
    if (ideo === 'communist') c.tax += 0.08;
    c.spend = era === 2026
      ? { welfare: clamp(0.03 + Math.log10(Math.max(1000, pc) / 1000) * 0.07, 0.02, 0.2), edu: 0.045, research: pc > 30000 ? 0.025 : 0.008, admin: 0.03 }
      : era === 1914 ? { welfare: 0.01, edu: 0.015, research: 0.003, admin: 0.025 } : { welfare: 0.03, edu: 0.025, research: 0.006, admin: 0.03 };
    // laws
    c.laws.conscription = era === 1914 && ['DEU', 'FRA', 'RUS', 'AUH', 'ITA', 'SRB', 'OTT', 'JPN'].includes(t) ? 'extensive' : (spec.ws ?? 0.2) > 0.5 ? 'extensive' : (spec.ws ?? 0.2) > 0.3 ? 'limited' : 'volunteer';
    if (era === 1939 && ['DEU', 'POL', 'FRA', 'SOV'].includes(t)) c.laws.conscription = 'extensive';
    if (era === 2026 && ['UKR', 'RUS', 'PRK', 'ISR'].includes(t)) c.laws.conscription = t === 'UKR' ? 'service' : 'extensive';
    c.laws.economy = (spec.mil ?? 0) >= 0.4 ? 'war' : (spec.mil ?? 0) >= 0.3 ? 'partial' : (spec.mil ?? 0) >= 0.2 ? 'early' : 'civilian';
    if (era === 2026 && t === 'UKR') c.laws.economy = 'total';
    c.laws.trade = ['fascist', 'communist'].includes(ideo) ? 'limited' : 'export';
    if (era === 2026 && ['USA', 'GBR', 'NLD', 'SGP', 'CHE', 'ARE', 'DEU', 'JPN'].includes(t)) c.laws.trade = 'free';
    c.laws.press = ideo === 'democratic' ? 'free' : ['fascist', 'communist'].includes(ideo) ? 'propaganda' : 'state';
    // calibrate sector productivity so the modelled economy reproduces the scenario GDP
    const food = foodProduction(c);
    c.foodValue = c.gdp * c.sAg / Math.max(0.001, food);
    const sServ = Math.max(0.15, 1 - c.sInd - c.sAg);
    c.servProd = c.gdp * sServ / Math.max(1, c.urbanPop * (0.6 + 0.4 * c.edu));
    c.gdpK = 1;
    const raw = rawGdp(c);
    c.gdpK = c.gdp / Math.max(1, raw);
    c.gdpHist = [c.gdp];
    c.debt = c.gdp * (spec.debt ?? debtGuess(t, era));
    c.treasury = c.gdp * 0.04;
    c.infl = era === 2026 ? 0.03 : era === 1936 ? 0.015 : 0.02;
    c.unempTarget = era === 1936 ? (['USA', 'GBR', 'CAN', 'AUS', 'NLD', 'BEL', 'CZE', 'AUT', 'POL'].includes(t) ? 0.14 : t === 'DEU' ? 0.07 : t === 'SOV' ? 0.02 : 0.09) : era === 1939 ? 0.06 : era === 1914 ? 0.05 : 0.06;
    // service jobs calibration so unemployment starts where history put it
    const L = c.pop * 0.45;
    const indJobs = (c.civ + c.mil + c.dock) * workersPerFactory(c);
    const agJobs = agJobsOf(c, food);
    c.servJobRate = Math.max(0.05, (L * (1 - c.unempTarget) - indJobs - agJobs) / Math.max(1, c.urbanPop));
    c.unemp = c.unempTarget;
    c.pp = 50 + (c.gdp > 3e11 ? 40 : 0);
    c.manpower = c.pop * lawOpt(c, 'conscription').mp * 0.5;
    c.monthLog = { revenue: 0, expenses: 0 };
    economyMonth(c, true);
  }
}
function modSumSafe(c, k) { try { return modSum(c, k); } catch (e) { return 0; } }
function debtGuess(t, era) {
  const D = {
    1936: { GBR: 1.6, FRA: 1.4, USA: 0.42, DEU: 0.35, ITA: 0.9, JPN: 0.6, BEL: 0.6, NLD: 0.5, CAN: 0.8, AUS: 0.9 },
    1939: { GBR: 1.4, FRA: 1.2, USA: 0.45, DEU: 0.55, ITA: 1.0, JPN: 0.9 },
    1914: { GBR: 0.3, FRA: 0.65, DEU: 0.4, RUS: 0.45, ITA: 0.75, AUH: 0.6, JPN: 0.5, USA: 0.05 },
    2026: { USA: 1.22, JPN: 2.35, ITA: 1.37, FRA: 1.15, GBR: 1.02, CHN: 0.95, DEU: 0.64, RUS: 0.21, IND: 0.82, CAN: 1.1, BRA: 0.9, ESP: 1.0, GRC: 1.5, SGP: 1.7, ARG: 0.85, KOR: 0.55, AUS: 0.5, SAU: 0.3, TUR: 0.3, UKR: 0.95, EGY: 0.9, PAK: 0.75 },
  };
  return D[era]?.[t] ?? (era === 2026 ? 0.55 : 0.3);
}

function distributeFactories(c, civ, mil, dock) {
  const pr = G.state.prov, W = G.world.provinces;
  const ids = owned(c.tag).filter(p => pr.ctrl[p] === c.idx);
  if (!ids.length) return;
  const w = ids.map(p => {
    const core = c.coreNats.includes(W[p].nat) || W[p].nat === c.tag;
    return Math.pow(pr.pop[p], 0.85) * (0.25 + pr.urban[p]) * (core ? 1 : 0.35) * (1 + pr.infra[p] * 0.08);
  });
  const place = (n, arr, filter) => {
    if (n <= 0) return;
    const cand = ids.map((p, i) => ({ p, w: filter(p) ? w[i] : 0 })).filter(x => x.w > 0);
    if (!cand.length) return;
    const tot = cand.reduce((a, b) => a + b.w, 0);
    let left = n;
    for (const x of cand) {
      const k = Math.min(Math.floor(n * x.w / tot), buildingSlots(x.p) - usedSlots(x.p));
      if (k > 0) { arr[x.p] += k; left -= k; }
    }
    cand.sort((a, b) => b.w - a.w);
    let guard = 0;
    while (left > 0 && guard++ < 10000) {
      let placed = false;
      for (const x of cand) {
        if (left <= 0) break;
        if (usedSlots(x.p) < buildingSlots(x.p)) { arr[x.p]++; left--; placed = true; }
      }
      if (!placed) break;
    }
  };
  place(dock, pr.dock, p => W[p].coastal);
  place(mil, pr.mil, () => true);
  place(civ, pr.civ, () => true);
}

// ------------------------------------------------------------------------------------------
export function workersPerFactory(c) { return 110000 * clamp(1 - modSum(c, 'autom'), 0.25, 1); }
function foodProduction(c) { return c.farmPot * G.state.world.foodK * (1 + modSum(c, 'agri')); }
function agJobsOf(c, food) { const rural = c.pop - c.urbanPop; return Math.min(rural * 0.5, food * 1e6 * 0.35 * clamp(1 - modSum(c, 'agri') * 0.8, 0.08, 1)); }
function energyDemand(c) { return (c.civ + c.mil + c.dock) * 1.0 + c.urbanPop / 1e6 * (0.25 + Math.min(1.5, modSum(c, 'energy'))); }
function energySupply(c) { return c.powerCap * 4 * (1 + modSum(c, 'energy')) + energyDemand(c) * 0.35; }
function milActive(c) { return (c.production || []).reduce((t, l) => t + l.fac, 0); }

function rawGdp(c) {
  const fv = G.state.fVal;
  const ind = (c.civ + 0.85 * c.mil + 0.85 * c.dock) * fv * (1 + modSum(c, 'ind'));
  const ag = foodProduction(c) * c.foodValue;
  const serv = c.urbanPop * c.servProd * (1 + modSum(c, 'prod')) * (0.6 + 0.4 * c.edu);
  c.sectors = { ind, ag, serv };
  const eRatio = energySupply(c) / Math.max(1, energyDemand(c));
  const eff = (0.82 + 0.18 * Math.min(1, eRatio)) * (0.85 + 0.05 * Math.min(6, c.avgInfra));
  c.energyRatio = eRatio;
  return (ind * eff + ag + serv * (0.9 + 0.1 * Math.min(1, eRatio)));
}

// ------------------------------------------------------------------------------------------
// Monthly economy for one country
export function economyMonth(c, init = false) {
  const st = G.state;
  aggregate(c);
  if (c.pop <= 0) return;
  const fv = st.fVal;
  // ---- food
  const food = foodProduction(c), demand = c.pop / 1e6;
  c.food = { prod: food, demand, balance: food - demand };
  // ---- resources & trade
  const milUse = milActive(c), cons = {};
  const unitOil = unitOilUse(c);
  for (const r of RESOURCES) cons[r] = (milUse + c.dock * 0.6) * MIL_USE[r] + c.civ * CIV_USE[r];
  cons.coal += c.powerCap * 0.25; cons.oil += unitOil + c.urbanPop / 1e6 * (st.era === 2026 ? 0.25 : 0.05);
  const expLaw = lawOpt(c, 'trade').exp;
  const blockade = c.blockade || 0; // 0..1 from naval war
  const sanctionF = sanctionFactor(c);
  const importCap = clamp((1 - blockade) * (1 - sanctionF * 0.7) * (expLaw < 0.3 ? 0.35 : 1), 0, 1);
  let exportIncome = 0, importCost = 0, shortage = 0, shortW = 0;
  const priceScale = fv * 0.012;
  c.trade = {};
  for (const r of RESOURCES) {
    const prod = c.resProd[r] || 0, need = cons[r];
    const price = RES_INFO[r].price * (st.world.resPrice[r] || 1) * priceScale;
    const net = prod - need;
    let exp = 0, imp = 0, short = 0;
    if (net > 0) { exp = net * expLaw * (1 - blockade * 0.8) * (1 - sanctionF * 0.5); exportIncome += exp * price; }
    else if (net < 0) { imp = -net * importCap; short = -net - imp; importCost += imp * price; }
    c.trade[r] = { prod, need, exp, imp, short };
    const w = MIL_USE[r];
    if (need > 0) { shortage += w * short / need; shortW += w; }
  }
  // food trade
  const fp = st.world.foodPrice * fv * 0.02;
  let foodShort = 0;
  if (c.food.balance > 0) exportIncome += c.food.balance * expLaw * fp * (1 - blockade * 0.7);
  else { const imp = -c.food.balance * importCap; importCost += imp * fp; foodShort = (-c.food.balance - imp) / Math.max(0.001, demand); }
  c.foodShort = foodShort;
  c.resEff = clamp(1 - (shortW ? shortage / shortW : 0) * 0.85, 0.15, 1);
  // ---- employment
  const L = c.pop * 0.45;
  const indJobs = (c.civ + c.mil + c.dock) * workersPerFactory(c);
  const agJobs = agJobsOf(c, food);
  const mobil = c.mobilized || 0;
  const servJobs = c.urbanPop * c.servJobRate * clamp(0.92 + 0.08 * c.stab / 0.6, 0.85, 1.05);
  c.jobs = { ind: indJobs, ag: agJobs, serv: servJobs, mil: mobil };
  const unemp = clamp(1 - (indJobs + agJobs + servJobs + mobil) / Math.max(1, L), 0.025, 0.55);
  c.unemp = init ? c.unemp : c.unemp + (unemp - c.unemp) * 0.25;
  // ---- GDP
  const raw = rawGdp(c);
  const tradeF = 1 + modSum(c, 'trade') * 0.15 + tradeBonus(c) - sanctionF * 0.06 - blockade * 0.08;
  const stabF = 0.78 + 0.32 * c.stab;
  const inflF = 1 - clamp((c.infl - 0.06) * 0.6, 0, 0.35);
  const unempF = 1 - clamp((c.unemp - 0.06) * 0.45, -0.02, 0.2);
  const warF = 1 - clamp(c.warDamage || 0, 0, 0.5);
  const resF = 0.88 + 0.12 * c.resEff;
  const newGdp = raw * c.gdpK * tradeF * stabF * inflF * unempF * warF * resF * (1 + modSum(c, 'gdp'));
  if (init) c.gdpK *= c.gdp / Math.max(1, newGdp); // fold initial multipliers into the calibration
  else {
    const prev = c.gdp;
    c.gdp = c.gdp + (newGdp - c.gdp) * 0.35;
    c.growth = (c.gdp / Math.max(1, prev)) ** 12 - 1;
  }
  // ---- budget (monthly)
  const g12 = c.gdp / 12;
  const collection = clamp(0.55 + 0.3 * c.stab + c.spend.admin * 4 + (c.gov === 'communist' || c.gov === 'fascist' ? 0.05 : 0), 0.35, 0.98);
  const taxes = g12 * c.tax * collection;
  const upkeep = militaryUpkeep(c) / 12;
  const milFactories = (milUse + c.dock * 0.7) * fv * 0.16 / 12;
  const welfare = g12 * c.spend.welfare, edu = g12 * c.spend.edu, research = g12 * c.spend.research, admin = g12 * c.spend.admin;
  c.interestRate = clamp(0.025 + Math.max(0, c.debt / Math.max(1, c.gdp) - 0.6) * 0.035 + Math.max(0, c.infl) * 0.45 + (c.defaulted ? 0.04 : 0), 0.01, 0.3);
  const interest = c.debt * c.interestRate / 12;
  const construction = c.constructionSpent || 0; c.constructionSpent = 0;
  const subsidies = (c.flags.aidOut || 0) / 12;
  const income = taxes + exportIncome / 12 * 6 + (c.flags.aidIn || 0) / 12;
  const expenses = upkeep + milFactories + welfare + edu + research + admin + interest + importCost / 12 * 6 + subsidies;
  c.budget = { taxes, trade: exportIncome / 2, imports: importCost / 2, upkeep, milFactories, welfare, edu, research, admin, interest, construction, aid: subsidies };
  const net = income - expenses;
  c.budget.net = net;
  if (!init) {
    c.treasury += net;
    if (c.treasury < 0) { c.debt += -c.treasury; c.treasury = 0; }
    // automatic modest debt repayment when rich in cash
    if (c.treasury > c.gdp * 0.2 && c.debt > 0) { const pay = Math.min(c.debt, c.treasury - c.gdp * 0.1); c.debt -= pay; c.treasury -= pay; }
    const deficit = Math.max(0, -net - construction) * 12 / Math.max(1, c.gdp);
    const targetInfl = 0.018 + deficit * (c.gov === 'democratic' ? 0.32 : 0.2) + (c.resEff < 0.8 ? 0.02 : 0) + (c.foodShort > 0.05 ? 0.04 : 0) + (consumerShare(c) < 0.2 ? 0.02 : 0) + (c.flags.printing || 0);
    c.infl = clamp(c.infl + (targetInfl - c.infl) * 0.12, -0.03, 3);
    if (c.flags.printing) c.flags.printing = Math.max(0, c.flags.printing - 0.01);
    if (!c.defaulted && !isAtWar(c.tag) && c.debt / Math.max(1, c.gdp) > 3.0 && c.interestRate > 0.14) sovereignDefault(c);
  }
  // ---- education
  const eduTarget = clamp(0.1 + c.spend.edu * 7 + modSum(c, 'edu') + Math.log10(Math.max(300, c.gdp / Math.max(1, c.pop)) / 300) * 0.12, 0.05, 0.99);
  c.edu += (eduTarget - c.edu) * 0.008;
  // ---- manpower
  const mpRate = lawOpt(c, 'conscription').mp;
  const pool = c.corePop ? Math.min(c.pop, c.corePop * 1.05) * mpRate : c.pop * mpRate;
  c.mpCap = Math.max(0, pool - mobil);
  c.manpower += (c.mpCap - c.manpower) * 0.12;
  c.manpower = Math.max(0, c.manpower);
  // quality of life (0..1): income, health, education, stability
  const pc = c.gdp / Math.max(1, c.pop);
  c.qol = clamp(0.35 * Math.log10(Math.max(300, pc) / 300) / 2.4 + 0.25 * Math.min(1, modSum(c, 'health') * 1.3) + 0.25 * c.edu + 0.15 * c.stab - (c.foodShort > 0.05 ? 0.15 : 0), 0, 1);
}
function sovereignDefault(c) {
  c.defaulted = true;
  const wiped = c.debt * 0.6;
  c.debt -= wiped;
  c.stab = Math.max(0.05, c.stab - 0.15); c.approval = Math.max(0.05, c.approval - 0.15);
  c.gdp *= 0.9; c.infl += 0.15;
  news(`${c.name} defaults on its sovereign debt. ${fmtMoney(wiped)} of obligations are wiped out amid financial panic.`, { type: 'economy', tags: [c.tag], important: true });
  archive('crisis', `${c.name} defaulted on its national debt, wiping out ${fmtMoney(wiped)} and triggering an economic crisis.`, [c.tag]);
}
function tradeBonus(c) {
  let b = 0;
  for (const t of G.state.treaties) if (t.type === 'trade' && (t.a === c.tag || t.b === c.tag)) b += 0.008;
  for (const o of orgsOf(c.tag)) if (o.type === 'economic') b += 0.012 + Math.min(0.02, o.members.length * 0.001);
  return Math.min(0.08, b);
}
function sanctionFactor(c) {
  let worldGdp = G.state.worldGdp || 1, s = 0;
  for (const t of G.state.treaties) if (t.type === 'sanction' && t.b === c.tag) s += (C(t.a)?.gdp || 0);
  return clamp(s / worldGdp * 2.5, 0, 0.9);
}

// world prices (monthly)
export function worldMarketMonth() {
  const st = G.state;
  const prod = Object.fromEntries(RESOURCES.map(r => [r, 0])), need = Object.fromEntries(RESOURCES.map(r => [r, 0]));
  let food = 0, foodD = 0, wg = 0;
  for (const t of st.tags) {
    const c = st.countries[t]; if (!c.alive || !c.trade) continue;
    for (const r of RESOURCES) { prod[r] += c.trade[r]?.prod || 0; need[r] += c.trade[r]?.need || 0; }
    food += c.food?.prod || 0; foodD += c.food?.demand || 0; wg += c.gdp;
  }
  st.worldGdp = wg;
  for (const r of RESOURCES) { const ratio = need[r] / Math.max(0.01, prod[r]); st.world.resPrice[r] = clamp(st.world.resPrice[r] * 0.85 + 0.15 * clamp(Math.pow(ratio, 1.4), 0.4, 3.5), 0.3, 4); }
  st.world.foodPrice = clamp(st.world.foodPrice * 0.85 + 0.15 * clamp(Math.pow(foodD / Math.max(0.01, food), 2), 0.5, 3), 0.3, 4);
}

// ------------------------------------------------------------------------------------------
// Construction
export function constructionCost(type, pid) {
  const b = BUILDINGS[type];
  const pr = G.state.prov;
  let cp = b.cost;
  if (type === 'infra') cp *= 1 + pr.infra[pid] * 0.12;
  if (type === 'rail') cp *= 1 + pr.rail[pid] * 0.2;
  if (type === 'infra' || type === 'rail') cp *= clamp(Math.sqrt(G.world.provinces[pid].area / 30000), 0.6, 1.8);
  const money = cp * G.state.fVal * 0.55 / 10800 * (1 + Math.max(0, G.state.countries[tagAt(pr.owner[pid])]?.infl || 0) * 0.5);
  return { cp: Math.round(cp), money };
}
export function canBuild(c, type, pid) {
  const pr = G.state.prov, W = G.world.provinces[pid], b = BUILDINGS[type];
  if (pr.owner[pid] !== c.idx) return 'You do not own this province';
  if (pr.ctrl[pid] !== c.idx) return 'Province is occupied';
  if (b.coastal && !W.coastal) return 'Requires a coastline';
  const queued = c.construction.filter(q => q.prov === pid && q.type === type).length;
  if (b.slot) { if (usedSlots(pid) + c.construction.filter(q => q.prov === pid && BUILDINGS[q.type].slot).length >= buildingSlots(pid)) return 'No free building slots'; }
  else {
    const cur = pr[type][pid];
    if (cur + queued >= b.max) return 'Already at maximum level';
  }
  if (type === 'mine' && !hasDeposits(pid)) return 'No resource deposits here';
  return null;
}
function hasDeposits(pid) { const pr = G.state.prov; for (let r = 0; r < R; r++) if (pr.res[pid * R + r] > 0) return true; return false; }
export function queueBuild(c, type, pid, front = false) {
  const err = canBuild(c, type, pid);
  if (err) return err;
  const { cp } = constructionCost(type, pid);
  const item = { id: G.state.nextId++, type, prov: pid, prog: 0, cost: cp };
  if (front) c.construction.unshift(item); else c.construction.push(item);
  return null;
}
export function constructionSpeed(c) { return 5 * (1 + modSum(c, 'build')); }
export function availableCiv(c) { return Math.max(0, c.civ * (1 - consumerShare(c))); }
export function constructionDay(c) {
  if (!c.construction.length) return;
  const st = G.state, pr = st.prov;
  let civ = availableCiv(c);
  const speed = constructionSpeed(c);
  const creditOk = c.debt < c.gdp * 3.2 && !(c.defaulted && c.debt > c.gdp * 1.5);
  for (let i = 0; i < c.construction.length && civ > 0.01; i++) {
    const q = c.construction[i];
    if (pr.owner[q.prov] !== c.idx || pr.ctrl[q.prov] !== c.idx) { continue; }
    const f = Math.min(15, civ); civ -= f;
    const infraF = 1 + pr.infra[q.prov] * 0.04;
    const cp = f * speed * infraF;
    const { money } = constructionCost(q.type, q.prov);
    const cost = money / q.cost * cp;
    if (c.treasury < cost && !creditOk) break;
    c.treasury -= cost; c.constructionSpent = (c.constructionSpent || 0) + cost;
    q.prog += cp;
    if (q.prog >= q.cost) {
      completeBuilding(c, q.type, q.prov);
      c.construction.splice(i, 1); i--;
    }
  }
}
export function completeBuilding(c, type, pid) {
  const pr = G.state.prov;
  pr[type][pid] = Math.min(255, pr[type][pid] + 1);
  G.bus.emit('building', { tag: c.tag, type, pid });
}

// ------------------------------------------------------------------------------------------
// Military production
export function equipCost(c, type) { return EQUIP[type].cost; }
export function productionDay(c) {
  const lines = c.production;
  if (!lines?.length) return;
  const eff = (1 + modSum(c, 'ind') + modSum(c, 'milOut')) * (0.5 + 0.5 * c.resEff) * (0.7 + 0.3 * c.stab);
  let avail = c.mil;
  for (const l of lines) {
    const f = Math.min(l.fac, Math.max(0, avail)); avail -= f;
    l.eff = Math.min(l.cap ?? 0.9, (l.eff ?? 0.1) + 0.004);
    const pts = f * 4.5 * l.eff * eff;
    l.prog = (l.prog || 0) + pts / equipCost(c, l.type);
    if (l.prog >= 1) { const n = Math.floor(l.prog); l.prog -= n; c.equip[l.type] = (c.equip[l.type] || 0) + n; c.produced = (c.produced || 0) + n; }
  }
  // naval
  if (c.shipQueue?.length) {
    let docks = c.dock;
    for (let i = 0; i < c.shipQueue.length && docks > 0.01; i++) {
      const q = c.shipQueue[i];
      const d = Math.min(10, docks); docks -= d;
      q.prog += d * 2.5 * (1 + modSum(c, 'ind')) * (0.6 + 0.4 * c.resEff);
      if (q.prog >= SHIPS[q.type].cost) { addShip(c, q.type); c.shipQueue.splice(i, 1); i--; }
    }
  }
}
export function factoriesAssigned(c) { return (c.production || []).reduce((t, l) => t + l.fac, 0); }
