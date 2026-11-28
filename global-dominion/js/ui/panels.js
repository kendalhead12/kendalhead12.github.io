// Global Dominion — country management panels.
import { G, C, owned, controlled, modSum, atWar, isAtWar, warsOf, sideOf, enemiesOf, factionOf, orgsOf, treaty, allied, subjectsOf, provName, tagAt, alive as aliveTags } from '../game/core.js';
import { h, clear, fmtMoney, fmtNum, fmtPct, fmtDate, fmtSigned, css, clamp, hexToRgb, yearOf } from '../util.js';
import { flagEl, flagURL } from './flags.js';
import { lineChart, barList, pie } from './charts.js';
import { IDEO_INFO, IDEOLOGIES, SPHERE_COLORS } from '../data/countries.js';
import { LAWS, BUILDINGS, BUILD_ORDER, RESOURCES, RES_INFO, EQUIP, SHIPS, BATS, PLANES } from '../data/rules.js';
import { TECHS, TECH_CATS, TECH } from '../data/techs.js';
import { ideologyShares, canChangeLaw, changeLaw, lawCost, REFORMS, applyReform, boostIdeology } from '../game/politics.js';
import { availableCiv, constructionSpeed, constructionCost, queueBuild, canBuild, consumerShare, buildingSlots, usedSlots, factoriesAssigned, lawOpt } from '../game/economy.js';
import { researchSlots, researchSpeed, techCostFor, canResearch, startResearch } from '../game/research.js';
import { getTree, focusState, startFocus, cancelFocus } from '../game/focus.js';
import { describeFx } from '../game/effects.js';
import { divisionsOf, divStats, templateStats, tplOf, recruit, militaryStrength, fleetPower, TRAIT_INFO, orderFleet, createWing, homeZone } from '../game/military.js';
import { opinion, ACTIONS, canAct, evaluate, act, neighborTags, ORG_TYPES, createFaction, leaveOrg, hasWarGoal } from '../game/diplomacy.js';
import { warScore, proposePeace, capitulationProgress, canDeclareWar } from '../game/war.js';
import { demographics, cityPop } from '../game/population.js';
import { metricValue, influence } from '../game/history.js';
import { bestProvinces } from '../game/effects.js';

const stat = (l, v, tip, cls = '') => h('div', { class: 'stat', tip }, h('div', { class: 'l' }, l), h('div', { class: 'v ' + cls }, v));
const bar = (f, color) => h('div', { class: 'bar' }, h('i', { style: { width: clamp(f, 0, 1) * 100 + '%', background: color || 'var(--gold)' } }));
const sect = t => h('h3', null, t);
const tabs = (list, cur, on) => h('div', { class: 'tabs' }, list.map(([id, name]) => h('div', { class: 'tab' + (cur === id ? ' on' : ''), onclick: () => on(id) }, name)));

export function renderPanel(app, id, body) {
  const c = C(G.state.player);
  if (!c && !['diplomacy'].includes(id)) { body.append(h('p', { class: 'muted' }, 'You are spectating. Pick a country from the map (or the editor) to manage it.')); return; }
  const fn = { overview, politics, economy, construction, production, research, focus, military, diplomacy, population }[id];
  if (fn) fn(app, c, body);
}

// ------------------------------------------------------------------------------------------ overview
function overview(app, c, b) {
  const st = G.state;
  b.append(h('div', { class: 'row' }, flagEl(c, 'flag big'), h('div', null,
    h('div', { style: { fontFamily: 'var(--title)', fontSize: '18px', color: 'var(--gold2)' } }, c.name),
    h('div', { class: 'muted' }, `${IDEO_INFO[c.gov].icon} ${IDEO_INFO[c.gov].name} · Capital: ${c.capital >= 0 ? provName(c.capital) : '—'}`))));
  b.append(h('div', { class: 'leader card' }, h('div', { class: 'portrait' }, IDEO_INFO[c.gov].icon), h('div', null,
    h('div', { style: { fontSize: '15px' } }, c.leader.name), h('div', { class: 'muted' }, `Leader since ${fmtDate(c.leader.since)}`),
    h('div', { class: 'muted' }, c.parties[c.ruling]?.name || ''))));
  const pc = c.gdp / Math.max(1, c.pop);
  b.append(h('div', { class: 'statgrid' },
    stat('Population', fmtNum(c.pop), 'Total population'), stat('GDP', fmtMoney(c.gdp), 'Annual gross domestic product'), stat('GDP / capita', fmtMoney(pc)),
    stat('Growth', fmtSigned(c.growth * 100) + '%', 'Annualised GDP growth', c.growth >= 0 ? 'good' : 'bad'), stat('Stability', fmtPct(c.stab, 0), '', c.stab < 0.35 ? 'bad' : ''), stat('Approval', fmtPct(c.approval, 0)),
    stat('Unemployment', fmtPct(c.unemp), '', c.unemp > 0.12 ? 'bad' : ''), stat('Inflation', fmtPct(c.infl), '', c.infl > 0.1 ? 'bad' : ''), stat('Debt / GDP', fmtPct(c.debt / Math.max(1, c.gdp), 0)),
    stat('Territory', fmtNum(c.area || 0) + ' km²', `${owned(c.tag).length} provinces`), stat('Education', fmtPct(c.edu, 0)), stat('Quality of Life', fmtPct(c.qol || 0, 0)),
    stat('Divisions', divisionsOf(c.tag).length), stat('Military Str.', fmtNum(militaryStrength(c).total)), stat('Influence', influence(c))));
  const f = factionOf(c.tag);
  b.append(sect('International Standing'));
  b.append(h('div', { class: 'kv' },
    h('span', null, 'Faction'), h('span', null, f ? f.name : 'None'),
    h('span', null, 'Organisations'), h('span', null, orgsOf(c.tag).filter(o => o.type !== 'military').map(o => o.name).join(', ') || 'None'),
    h('span', null, 'Overlord'), h('span', null, c.overlord ? C(c.overlord).name : '—'),
    h('span', null, 'Subjects'), h('span', null, subjectsOf(c.tag).map(t => C(t).name).join(', ') || '—'),
    h('span', null, 'Wars'), h('span', { class: isAtWar(c.tag) ? 'bad' : '' }, warsOf(c.tag).map(w => w.name).join(', ') || 'At peace'),
    h('span', null, 'World tension'), h('span', null, fmtPct(st.tension, 0))));
  if (c.capProgress > 0.05) b.append(h('div', { class: 'card bad' }, `Capitulation progress: ${fmtPct(c.capProgress, 0)}`, bar(c.capProgress, 'var(--bad)')));
  b.append(h('div', { class: 'row wrap', style: { marginTop: '10px' } },
    h('button', { class: 'btn', onclick: () => app.openFullscreen('gallery') }, '🗺 Territorial history'),
    h('button', { class: 'btn', onclick: () => app.openFullscreen('archive', { tag: c.tag }) }, '📜 National chronicle'),
    h('button', { class: 'btn', onclick: () => app.openFullscreen('stats') }, '📊 Rankings')));
}

// ------------------------------------------------------------------------------------------ politics
function politics(app, c, b) {
  const st = G.state;
  const info = IDEO_INFO[c.gov];
  b.append(h('div', { class: 'card' }, h('div', { style: { color: info.color, fontFamily: 'var(--title)', fontSize: '16px' } }, `${info.icon} ${info.name}`), h('div', { class: 'muted' }, info.desc)));
  b.append(h('div', { class: 'statgrid' }, stat('Stability', fmtPct(c.stab, 0), `Target: ${fmtPct(c.stabTarget || c.stab, 0)}. Affected by approval, government support, unrest, occupation and war.`),
    stat('Approval', fmtPct(c.approval, 0), `Target: ${fmtPct(c.approvalTarget || c.approval, 0)}. Driven by welfare, taxes, unemployment, inflation, growth and war.`), stat('War Support', fmtPct(c.ws, 0)),
    stat('Political Power', Math.floor(c.pp)), stat('Unrest', fmtPct(c.unrestAvg || 0, 0)), stat('Next election', c.gov === 'democratic' && c.nextElection ? String(yearOf(c.nextElection)) : '—')));
  b.append(sect('Parties & Popularity'));
  const sh = ideologyShares(c);
  const pieC = h('canvas', { style: { width: '120px', height: '120px' } });
  const list = h('div', { class: 'grow' }, c.parties.slice().sort((a, x) => x.pop - a.pop).map(p => h('div', { class: 'row', style: { margin: '3px 0' } },
    h('span', { class: 'sw', style: { width: '10px', height: '10px', background: IDEO_INFO[p.ideo].color, display: 'inline-block' } }),
    h('span', { class: 'grow', tip: IDEO_INFO[p.ideo].name }, p.name + (c.parties[c.ruling] === p ? ' ★' : '')), h('b', null, fmtPct(p.pop, 0)))));
  b.append(h('div', { class: 'row' }, pieC, list));
  requestAnimationFrame(() => pie(pieC, IDEOLOGIES.map(i => ({ v: sh[i], c: IDEO_INFO[i].color }))));
  if (c.lastElection) b.append(h('div', { class: 'muted' }, `Last election ${fmtDate(c.lastElection.day)}: ` + c.lastElection.results.sort((a, x) => x.share - a.share).slice(0, 3).map(r => `${r.name} ${fmtPct(r.share, 0)}`).join(', ')));
  b.append(h('div', { class: 'row wrap', style: { marginTop: '6px' } }, h('span', { class: 'muted' }, 'Support an ideology (50 PP):'),
    IDEOLOGIES.map(i => h('button', { class: 'btn small', tip: `Fund ${IDEO_INFO[i].name} groups: popularity grows for 6 months.`, onclick: () => { const e = boostIdeology(c, i); app.flash(e || `${IDEO_INFO[i].name} support growing.`); app.refreshPanel(); } }, IDEO_INFO[i].icon))));
  b.append(sect('Laws'));
  for (const k in LAWS) {
    const L = LAWS[k];
    b.append(h('h4', null, L.name));
    b.append(h('div', { class: 'row wrap' }, L.opts.map(o => {
      const err = canChangeLaw(c, k, o.id);
      const fx = Object.entries(o.fx || {}).map(([a, v]) => `${a} ${v > 0 ? '+' : ''}${Math.round(v * 100)}%`).join(', ');
      const tip = `${o.name}\n${o.desc || ''}${o.mp ? `\nRecruitable: ${fmtPct(o.mp)} of population` : ''}${o.cg != null ? `\nConsumer goods: ${fmtPct(o.cg, 0)} of civilian factories` : ''}${o.exp != null ? `\nExports: ${fmtPct(o.exp, 0)} of surplus` : ''}${fx ? '\n' + fx : ''}\nCost: ${lawCost(c, k, o.id)} PP${err && c.laws[k] !== o.id ? '\n⚠ ' + err : ''}`;
      return h('button', { class: 'btn small' + (c.laws[k] === o.id ? ' on' : ''), disabled: !!err && c.laws[k] !== o.id, tip, onclick: () => { const e = changeLaw(c, k, o.id); app.flash(e || `${o.name} enacted.`); app.refreshPanel(); } }, o.name);
    })));
  }
  b.append(sect('Government Reforms'));
  for (const r of REFORMS) {
    const ok = r.cond(c) && c.pp >= r.pp;
    b.append(h('div', { class: 'listrow' }, h('div', { class: 'grow' }, h('div', null, r.name), h('div', { class: 'muted', style: { fontSize: '11px' } }, `${r.desc} Requires: ${r.need}.`)),
      h('button', { class: 'btn small' + (ok ? ' primary' : ''), disabled: !ok, onclick: () => { const e = applyReform(c, r.id); app.flash(e || `${r.name} enacted.`); app.refreshAll(); } }, `${r.pp} PP`)));
  }
}

// ------------------------------------------------------------------------------------------ economy
function economy(app, c, b) {
  const st = G.state;
  const bud = c.budget || {};
  b.append(h('div', { class: 'statgrid' },
    stat('GDP', fmtMoney(c.gdp)), stat('Growth', fmtSigned(c.growth * 100) + '%', '', c.growth >= 0 ? 'good' : 'bad'), stat('GDP / capita', fmtMoney(c.gdp / Math.max(1, c.pop))),
    stat('Treasury', fmtMoney(c.treasury)), stat('Debt', fmtMoney(c.debt), `${fmtPct(c.debt / Math.max(1, c.gdp), 0)} of GDP · interest ${fmtPct(c.interestRate || 0)}`), stat('Monthly', fmtMoney(bud.net || 0), '', (bud.net || 0) >= 0 ? 'good' : 'bad'),
    stat('Unemployment', fmtPct(c.unemp), `Jobs: industry ${fmtNum(c.jobs?.ind || 0)}, farming ${fmtNum(c.jobs?.ag || 0)}, services ${fmtNum(c.jobs?.serv || 0)}, military ${fmtNum(c.jobs?.mil || 0)}`), stat('Inflation', fmtPct(c.infl)), stat('Energy', fmtPct(Math.min(9.99, c.energyRatio || 1), 0), 'Electricity supply vs demand. Shortages slow industry.')));
  b.append(sect('Budget'));
  const slider = (label, key, min, max, step, get, set, tip) => {
    const val = h('span', { class: 'val' }, fmtPct(get(), 1));
    const inp = h('input', { type: 'range', min, max, step, value: get() });
    inp.addEventListener('input', () => { set(+inp.value); val.textContent = fmtPct(+inp.value, 1); });
    return h('div', { class: 'slider-row', tip }, h('span', null, label), inp, val);
  };
  b.append(slider('Tax rate', 'tax', 0.05, 0.7, 0.005, () => c.tax, v => c.tax = v, 'Higher taxes raise revenue but lower approval and growth.'));
  b.append(slider('Welfare', 'welfare', 0, 0.25, 0.0025, () => c.spend.welfare, v => c.spend.welfare = v, 'Social spending: approval, stability and population growth.'));
  b.append(slider('Education', 'edu', 0, 0.1, 0.001, () => c.spend.edu, v => c.spend.edu = v, 'Raises education over time: productivity and research.'));
  b.append(slider('Research', 'research', 0, 0.06, 0.0005, () => c.spend.research, v => c.spend.research = v, 'Directly speeds up research.'));
  b.append(slider('Administration', 'admin', 0.01, 0.08, 0.001, () => c.spend.admin, v => c.spend.admin = v, 'Tax collection efficiency.'));
  const rows = [['Taxes', bud.taxes], ['Exports', bud.trade], ['Imports', -bud.imports], ['Military upkeep', -bud.upkeep], ['Arms industry', -bud.milFactories], ['Welfare', -bud.welfare], ['Education', -bud.edu], ['Research', -bud.research], ['Administration', -bud.admin], ['Debt interest', -bud.interest], ['Construction', -(bud.construction || 0)]];
  b.append(h('table', { class: 't' }, h('tbody', null, rows.map(([k, v]) => h('tr', null, h('td', null, k), h('td', { class: 'num ' + ((v || 0) >= 0 ? 'good' : 'bad') }, fmtMoney(v || 0) + '/mo'))))));
  b.append(h('div', { class: 'row wrap', style: { marginTop: '6px' } },
    h('button', { class: 'btn small', tip: 'Pay down 2% of GDP of debt from the treasury.', onclick: () => { const v = Math.min(c.treasury, c.debt, c.gdp * 0.02); c.treasury -= v; c.debt -= v; app.flash(`Repaid ${fmtMoney(v)}.`); app.refreshPanel(); } }, 'Repay debt'),
    h('button', { class: 'btn small', tip: 'Borrow 2% of GDP. Raises debt and interest.', onclick: () => { const v = c.gdp * 0.02; c.treasury += v; c.debt += v; app.flash(`Borrowed ${fmtMoney(v)}.`); app.refreshPanel(); } }, 'Borrow'),
    h('button', { class: 'btn small danger', tip: 'Print 3% of GDP. Causes inflation.', onclick: () => { const v = c.gdp * 0.03; c.treasury += v; c.flags.printing = (c.flags.printing || 0) + 0.06; app.flash(`Printed ${fmtMoney(v)}. Inflation will rise.`); app.refreshPanel(); } }, 'Print money')));
  b.append(sect('Economy Structure'));
  const sec = c.sectors || {};
  const tot = (sec.ind || 0) + (sec.ag || 0) + (sec.serv || 0) || 1;
  const box = h('div'); b.append(box);
  barList(box, [{ label: 'Industry', value: sec.ind || 0, text: fmtPct((sec.ind || 0) / tot, 0), color: '#c8964a' }, { label: 'Agriculture', value: sec.ag || 0, text: fmtPct((sec.ag || 0) / tot, 0), color: '#7ab04a' }, { label: 'Services', value: sec.serv || 0, text: fmtPct((sec.serv || 0) / tot, 0), color: '#5ab0d0' }]);
  b.append(sect('Resources & Trade'));
  const tr = c.trade || {};
  b.append(h('table', { class: 't' }, h('thead', null, h('tr', null, ['Resource', 'Output', 'Need', 'Export', 'Import', 'Short'].map((x, i) => h('th', { class: i ? 'num' : '' }, x)))),
    h('tbody', null, RESOURCES.map(r => { const t = tr[r] || {}; return h('tr', null, h('td', null, `${RES_INFO[r].icon} ${RES_INFO[r].name}`), h('td', { class: 'num' }, fmtNum(t.prod || 0)), h('td', { class: 'num' }, fmtNum(t.need || 0)), h('td', { class: 'num good' }, fmtNum(t.exp || 0)), h('td', { class: 'num' }, fmtNum(t.imp || 0)), h('td', { class: 'num ' + (t.short > 0.05 ? 'bad' : '') }, fmtNum(t.short || 0))); }),
      h('tr', null, h('td', null, '🌾 Food'), h('td', { class: 'num' }, fmtNum(c.food?.prod || 0)), h('td', { class: 'num' }, fmtNum(c.food?.demand || 0)), h('td', { class: 'num', colspan: 3 }, (c.food?.balance || 0) >= 0 ? 'surplus' : (c.foodShort > 0.01 ? 'FAMINE' : 'imported'))))));
  b.append(h('div', { class: 'muted' }, `Military production efficiency from resources: ${fmtPct(c.resEff ?? 1, 0)}. Blockade: ${fmtPct(c.blockade || 0, 0)}. Trade law: ${lawOpt(c, 'trade').name}.`));
  const partners = st.treaties.filter(t => t.type === 'trade' && (t.a === c.tag || t.b === c.tag)).map(t => t.a === c.tag ? t.b : t.a);
  b.append(h('div', null, h('span', { class: 'muted' }, 'Trade agreements: '), partners.length ? partners.map(t => h('span', { class: 'pill' }, C(t).name)) : 'none'));
  const sanc = st.treaties.filter(t => t.type === 'sanction' && t.b === c.tag).map(t => C(t.a)?.name);
  if (sanc.length) b.append(h('div', { class: 'bad' }, 'Sanctioned by: ' + sanc.join(', ')));
  b.append(sect('GDP History'));
  const cv = h('canvas', { class: 'chart' }); b.append(cv);
  const s = st.history.series[c.tag];
  requestAnimationFrame(() => s && lineChart(cv, [{ name: 'GDP', color: '#d9b45a', xs: s.day, ys: s.gdp }], { fmt: 'money' }));
}

// ------------------------------------------------------------------------------------------ construction
function construction(app, c, b) {
  const civ = availableCiv(c);
  b.append(h('div', { class: 'statgrid' }, stat('Civ. factories', Math.round(c.civ)), stat('For construction', civ.toFixed(1), `${fmtPct(consumerShare(c), 0)} produce consumer goods (economy law).`), stat('Speed', `${constructionSpeed(c).toFixed(1)}/day`, 'Construction points per factory per day (max 15 factories per project).')));
  b.append(sect('Build'));
  const sel = app.ui.buildType || 'civ';
  b.append(h('div', { class: 'row wrap' }, BUILD_ORDER.map(t => h('button', { class: 'btn small' + (sel === t ? ' on' : ''), tip: `${BUILDINGS[t].name}\n${BUILDINGS[t].desc}`, onclick: () => { app.ui.buildType = t; app.refreshPanel(); } }, BUILDINGS[t].icon + ' ' + BUILDINGS[t].name))));
  b.append(h('div', { class: 'muted', style: { margin: '6px 0' } }, 'Tip: click a province on the globe, then build from its info panel. Suggested provinces:'));
  const ps = bestProvinces(c, sel, 12);
  for (const p of ps) {
    const err = canBuild(c, sel, p);
    const cost = constructionCost(sel, p);
    const pr = G.state.prov;
    b.append(h('div', { class: 'listrow click', onclick: () => { app.selectProvince(p, true); } },
      h('span', { class: 'grow' }, provName(p)), h('span', { class: 'muted' }, BUILDINGS[sel].slot ? `${usedSlots(p)}/${buildingSlots(p)} slots` : `lvl ${pr[sel][p]}`),
      h('button', { class: 'btn small', disabled: !!err, tip: err || `${cost.cp} construction points · ${fmtMoney(cost.money)}`, onclick: e => { e.stopPropagation(); const r = queueBuild(c, sel, p); app.flash(r || `${BUILDINGS[sel].name} queued in ${provName(p)}.`); app.refreshPanel(); } }, 'Build')));
  }
  b.append(sect(`Queue (${c.construction.length})`));
  if (!c.construction.length) b.append(h('div', { class: 'muted' }, 'Nothing under construction.'));
  let left = civ;
  c.construction.forEach((q, i) => {
    const f = Math.min(15, Math.max(0, left)); left -= f;
    b.append(h('div', { class: 'listrow' }, h('span', null, BUILDINGS[q.type].icon), h('div', { class: 'grow' }, h('div', null, `${BUILDINGS[q.type].name} — ${provName(q.prov)}`), bar(q.prog / q.cost), h('div', { class: 'muted', style: { fontSize: '11px' } }, `${f.toFixed(1)} factories · ${f > 0 ? Math.ceil((q.cost - q.prog) / (f * constructionSpeed(c))) + ' days' : 'waiting'}`)),
      h('button', { class: 'btn small', tip: 'Move up', onclick: () => { if (i > 0) { [c.construction[i - 1], c.construction[i]] = [c.construction[i], c.construction[i - 1]]; app.refreshPanel(); } } }, '▲'),
      h('button', { class: 'btn small danger', tip: 'Cancel', onclick: () => { c.construction.splice(i, 1); app.refreshPanel(); } }, '✕')));
  });
}

// ------------------------------------------------------------------------------------------ production
function production(app, c, b) {
  const assigned = factoriesAssigned(c);
  b.append(h('div', { class: 'statgrid' }, stat('Mil. factories', Math.round(c.mil)), stat('Assigned', assigned, '', assigned > c.mil + 0.5 ? 'bad' : ''), stat('Resource eff.', fmtPct(c.resEff ?? 1, 0))));
  b.append(sect('Production Lines'));
  for (const l of c.production) {
    b.append(h('div', { class: 'listrow' }, h('span', { style: { width: '22px' } }, EQUIP[l.type].icon), h('div', { class: 'grow' }, h('div', null, EQUIP[l.type].name), h('div', { class: 'muted', style: { fontSize: '11px' } }, `Efficiency ${fmtPct(l.eff || 0, 0)} · stockpile ${fmtNum(c.equip[l.type] || 0)}`)),
      h('button', { class: 'btn small', onclick: () => { l.fac = Math.max(0, l.fac - 1); app.refreshPanel(); } }, '−'), h('b', { style: { minWidth: '24px', textAlign: 'center' } }, l.fac),
      h('button', { class: 'btn small', onclick: () => { if (factoriesAssigned(c) < Math.round(c.mil)) { l.fac++; app.refreshPanel(); } } }, '+'),
      h('button', { class: 'btn small danger', onclick: () => { c.production.splice(c.production.indexOf(l), 1); app.refreshPanel(); } }, '✕')));
  }
  b.append(h('div', { class: 'row wrap', style: { marginTop: '6px' } }, h('span', { class: 'muted' }, 'New line:'), Object.keys(EQUIP).map(e => h('button', { class: 'btn small', onclick: () => { if (!c.production.some(l => l.type === e)) c.production.push({ type: e, fac: 0, eff: 0.1, prog: 0 }); app.refreshPanel(); } }, EQUIP[e].icon + ' ' + EQUIP[e].name))));
  b.append(h('button', { class: 'btn small', style: { marginTop: '6px' }, onclick: () => { import('../game/ai.js').then(m => { m.aiProduction(c); app.refreshPanel(); }); } }, '⚙ Auto-assign factories'));
  b.append(sect('Equipment Stockpile vs. Army Needs'));
  const need = {};
  for (const d of divisionsOf(c.tag)) { const s = divStats(d); for (const e in s.eq) need[e] = (need[e] || 0) + s.eq[e] * (1 - d.eq); }
  b.append(h('table', { class: 't' }, h('tbody', null, Object.keys(EQUIP).map(e => h('tr', null, h('td', null, EQUIP[e].icon + ' ' + EQUIP[e].name), h('td', { class: 'num' }, fmtNum(c.equip[e] || 0)), h('td', { class: 'num ' + ((need[e] || 0) > (c.equip[e] || 0) ? 'bad' : 'muted') }, need[e] ? 'needs ' + fmtNum(need[e]) : ''))))));
  b.append(sect(`Shipyards (${Math.round(c.dock)} dockyards)`));
  b.append(h('div', { class: 'row wrap' }, Object.entries(SHIPS).map(([k, s]) => h('button', { class: 'btn small', disabled: s.req && !app.hasUnlock(c, s.req), tip: `${s.name}\nAttack ${s.att} · Defence ${s.def} · HP ${s.hp}\nCost ${s.cost} dockyard-days`, onclick: () => { c.shipQueue = c.shipQueue || []; c.shipQueue.push({ type: k, prog: 0 }); app.refreshPanel(); } }, '+ ' + s.name))));
  for (const [i, q] of (c.shipQueue || []).entries()) b.append(h('div', { class: 'listrow' }, h('span', { class: 'grow' }, SHIPS[q.type].name), bar(q.prog / SHIPS[q.type].cost), h('button', { class: 'btn small danger', onclick: () => { c.shipQueue.splice(i, 1); app.refreshPanel(); } }, '✕')));
}

// ------------------------------------------------------------------------------------------ research
function research(app, c, b) {
  const slots = researchSlots(c);
  b.append(h('div', { class: 'statgrid' }, stat('Slots', `${c.research.length}/${slots}`), stat('Speed', fmtPct(researchSpeed(c), 0), 'Research speed: spending, education, institutes, computing technology'), stat('Known', Object.keys(c.techs).length)));
  for (const r of c.research) {
    const t = TECH[r.id];
    b.append(h('div', { class: 'listrow' }, h('span', null, TECH_CATS[t.cat].icon), h('div', { class: 'grow' }, h('div', null, t.name), bar(r.prog / techCostFor(c, t))), h('button', { class: 'btn small danger', onclick: () => { c.research.splice(c.research.indexOf(r), 1); app.refreshPanel(); } }, '✕')));
  }
  if (Object.keys(c.rbonus).length) b.append(h('div', { class: 'gold' }, 'Research bonuses: ' + Object.entries(c.rbonus).map(([k, v]) => `${TECH_CATS[k].name} +${Math.round(v.b * 100)}% (${v.uses})`).join(', ')));
  b.append(h('div', { class: 'muted', style: { margin: '6px 0' } }, 'Click an available technology to research it. Red outline: ahead of its time (slower).'));
  const year = yearOf(G.state.day);
  const grid = h('div', { class: 'techgrid' });
  for (const cat in TECH_CATS) {
    const list = TECHS.filter(t => t.cat === cat);
    // show a window: last 2 researched + next 6
    const firstOpen = list.findIndex(t => !c.techs[t.id]);
    const from = Math.max(0, (firstOpen < 0 ? list.length : firstOpen) - 2);
    const shown = list.slice(from, from + 8);
    grid.append(h('div', { style: { color: TECH_CATS[cat].color, paddingTop: '6px' } }, TECH_CATS[cat].icon + ' ' + TECH_CATS[cat].name));
    grid.append(h('div', { class: 'techrow' }, shown.map(t => {
      const done = c.techs[t.id], act = c.research.find(r => r.id === t.id), av = canResearch(c, t.id);
      const fx = Object.entries(t.fx).map(([k, v]) => k === 'unlock' ? 'Unlocks ' + v.join(', ') : `${k} ${typeof v === 'number' && v < 1 && v > -1 ? (v > 0 ? '+' : '') + Math.round(v * 100) + '%' : '+' + v}`).join('\n');
      const tip = `${t.name} (${t.year})\n${t.desc || ''}\n${fx}\nCost: ${Math.round(techCostFor(c, t))} research-days${t.req.length ? '\nRequires: ' + t.req.map(x => TECH[x].name).join(', ') : ''}`;
      return h('div', { class: 'tech' + (done ? ' done' : act ? ' active' : av ? ' avail' : '') + (t.year > year && !done ? ' ahead' : ''), tip, onclick: () => { if (av && !act) { const e = startResearch(c, t.id); app.flash(e || `Researching ${t.name}.`); app.refreshPanel(); } } },
        h('div', null, t.name), h('div', { class: 'yr' }, t.year), act ? h('div', { class: 'p', style: { width: (act.prog / techCostFor(c, t) * 100) + '%' } }) : null);
    })));
  }
  b.append(grid);
}

// ------------------------------------------------------------------------------------------ focus tree
function focus(app, c, b) {
  const tree = getTree(c);
  const cur = c.focus ? tree.map[c.focus.id] : null;
  b.append(h('div', { class: 'row' }, h('div', { class: 'grow' }, cur ? `Current focus: ${cur.name} — ${c.focus.prog}/${cur.days} days` : h('span', { class: 'warn' }, 'No focus selected — pick one below.')),
    cur ? h('button', { class: 'btn small danger', onclick: () => { cancelFocus(c); app.refreshPanel(); } }, 'Cancel') : null,
    h('span', { class: 'muted' }, c.focusTree ? 'Unique national tree' : 'Generic tree')));
  const cellW = 124, cellH = 96;
  const maxX = Math.max(...tree.list.map(f => f.x)) + 1, maxY = Math.max(...tree.list.map(f => f.y)) + 1;
  const wrap = h('div', { class: 'focustree' });
  const inner = h('div', { style: { position: 'relative', width: maxX * cellW + 20 + 'px', height: maxY * cellH + 20 + 'px' } });
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', maxX * cellW + 20); svg.setAttribute('height', maxY * cellH + 20);
  for (const f of tree.list) for (const grp of f.req) for (const r of grp) {
    const p = tree.map[r]; if (!p) continue;
    const ln = document.createElementNS(svgNS, 'path');
    const x1 = p.x * cellW + 66, y1 = p.y * cellH + 84, x2 = f.x * cellW + 66, y2 = f.y * cellH + 10;
    ln.setAttribute('d', `M${x1},${y1} C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`);
    ln.setAttribute('stroke', c.focusDone[r] ? '#8fd08a' : 'rgba(217,180,90,0.45)'); ln.setAttribute('fill', 'none'); ln.setAttribute('stroke-width', '2');
    if (grp.length > 1) ln.setAttribute('stroke-dasharray', '5 4');
    svg.appendChild(ln);
  }
  for (const f of tree.list) for (const e of f.excl) { const o = tree.map[e]; if (!o || o.x < f.x || o.y !== f.y) continue; const t = document.createElementNS(svgNS, 'text'); t.setAttribute('x', (f.x + o.x) / 2 * cellW + 66 - 5); t.setAttribute('y', f.y * cellH + 52); t.setAttribute('fill', '#e86a5a'); t.textContent = '⟷'; svg.appendChild(t); }
  inner.append(svg);
  for (const f of tree.list) {
    const s = focusState(c, f);
    const tip = `${f.name}\n${f.desc || ''}\n${describeFx(f.fx).join('\n')}\n${f.days} days${f.excl.length ? '\nMutually exclusive with: ' + f.excl.map(e => tree.map[e]?.name).filter(Boolean).join(', ') : ''}${s === 'unavailable' ? '\n⚠ Conditions not met yet' : ''}`;
    const el = h('div', { class: 'focus ' + s, style: { left: f.x * cellW + 10 + 'px', top: f.y * cellH + 10 + 'px' }, tip, onclick: () => { if (s === 'available') { const e = startFocus(c, f.id); app.flash(e || `Focus started: ${f.name}`); app.refreshPanel(); } } },
      h('div', { class: 'ic' }, f.icon || '★'), h('div', null, f.name));
    if (s === 'active') el.append(h('div', { class: 'prog', style: { width: (c.focus.prog / f.days * 100) + '%' } }));
    inner.append(el);
  }
  wrap.append(inner);
  b.append(wrap);
}

// ------------------------------------------------------------------------------------------ military
function military(app, c, b) {
  const tab = app.ui.milTab || 'army';
  b.append(tabs([['army', 'Army'], ['recruit', 'Recruit'], ['templates', 'Templates'], ['generals', 'Generals'], ['navy', 'Navy'], ['air', 'Air Force'], ['record', 'Records']], tab, t => { app.ui.milTab = t; app.refreshPanel(); }));
  const st = G.state;
  const divs = divisionsOf(c.tag);
  if (tab === 'army') {
    const ms = militaryStrength(c);
    b.append(h('div', { class: 'statgrid' }, stat('Divisions', divs.length), stat('Training', (c.training || []).length), stat('Manpower', fmtNum(c.manpower)), stat('Land strength', fmtNum(ms.land)), stat('Naval', fmtNum(ms.nav)), stat('Air', fmtNum(ms.air))));
    b.append(h('div', { class: 'muted', style: { margin: '6px 0' } }, 'Select divisions (click their counters on the map or here), then right-click a province to move or attack. Shift-click adds to the selection.'));
    b.append(h('div', { class: 'row wrap' }, h('button', { class: 'btn small', onclick: () => { app.selectDivs(divs.map(d => d.id)); } }, 'Select all'), h('button', { class: 'btn small', onclick: () => app.selectDivs([]) }, 'Clear selection'),
      h('button', { class: 'btn small', tip: 'Let the AI direct your armies (fronts, attacks, defence).', onclick: () => { st.autoPlayer = !st.autoPlayer; app.flash(st.autoPlayer ? 'AI generals now command your armies.' : 'You command your armies.'); app.refreshPanel(); } }, st.autoPlayer ? '🤖 AI command: ON' : '🤖 AI command: OFF')));
    const byArmy = new Map();
    for (const d of divs) { const k = d.army || 0; if (!byArmy.has(k)) byArmy.set(k, []); byArmy.get(k).push(d); }
    for (const [aid, list] of byArmy) {
      const a = c.armies?.find(x => x.id === aid);
      const g = a ? c.generals.find(x => x.id === a.gen) : null;
      b.append(h('h4', { class: 'row' }, h('span', { class: 'grow' }, a ? `${a.name}${g ? ' — Gen. ' + g.name + ' ' + '★'.repeat(g.skill) : ''}` : 'Unassigned'), h('button', { class: 'btn small', onclick: () => app.selectDivs(list.map(d => d.id)) }, `Select ${list.length}`)));
      for (const d of list.slice(0, 60)) {
        const s = divStats(d);
        b.append(h('div', { class: 'listrow click' + (app.mapView.selDivs.has(d.id) ? ' sel' : ''), onclick: e => { app.selectDivs([d.id], e.shiftKey); app.flyToProv(d.prov); } },
          h('span', { class: 'grow' }, d.name), h('span', { class: 'muted', style: { width: '110px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, provName(d.prov)),
          h('span', { style: { width: '50px' }, tip: `Strength ${fmtPct(d.str, 0)} · Organisation ${fmtPct(d.org, 0)} · Equipment ${fmtPct(d.eq, 0)}\nSoft attack ${s.soft.toFixed(0)} · Hard ${s.hard.toFixed(0)} · Defence ${s.def.toFixed(0)} · Breakthrough ${s.brk.toFixed(0)}` }, bar(d.str, '#5ed65e'), bar(d.org, '#5ab0ff')),
          h('span', { class: 'pill' }, d.state)));
      }
      if (list.length > 60) b.append(h('div', { class: 'muted' }, `…and ${list.length - 60} more`));
    }
  }
  if (tab === 'recruit') {
    const where = app.mapView.selProv >= 0 && st.prov.owner[app.mapView.selProv] === c.idx ? app.mapView.selProv : c.capital;
    b.append(h('div', { class: 'muted' }, `New divisions train in: ${provName(where)} (select one of your provinces to change). Training takes ~3 months.`));
    for (const t of c.templates) {
      const s = templateStats(c, t);
      b.append(h('div', { class: 'card' }, h('div', { class: 'row' }, h('b', { class: 'grow' }, t.name), h('span', { class: 'muted' }, `${fmtNum(s.mp)} men`)),
        h('div', { class: 'muted', style: { fontSize: '11px' } }, Object.entries(t.bats).map(([k, n]) => `${n}× ${BATS[k].name}`).join(', ')),
        h('div', { style: { fontSize: '11px' } }, `Soft ${s.soft.toFixed(0)} · Hard ${s.hard.toFixed(0)} · Def ${s.def.toFixed(0)} · Brk ${s.brk.toFixed(0)} · Org ${s.org.toFixed(0)} · Speed ${s.speed.toFixed(1)} km/h · Width ${s.width}`),
        h('div', { class: 'row', style: { marginTop: '4px' } }, [1, 3, 5].map(n => h('button', { class: 'btn small', onclick: () => { const e = recruit(c, t.id, where, n); app.flash(e || `${n} × ${t.name} in training.`); app.refreshPanel(); } }, `Recruit ${n}`)))));
    }
    if ((c.training || []).length) { b.append(sect('In Training')); for (const q of c.training) b.append(h('div', { class: 'listrow' }, h('span', { class: 'grow' }, tplOf(c, q.tpl).name), h('span', { class: 'muted' }, provName(q.prov)), bar(1 - q.days / q.total))); }
  }
  if (tab === 'templates') {
    b.append(h('div', { class: 'muted' }, 'Design division templates by choosing battalions. Wider divisions hit harder but need more equipment and frontage.'));
    for (const t of c.templates) {
      const s = templateStats(c, t);
      const row = h('div', { class: 'card' }, h('div', { class: 'row' }, h('input', { type: 'text', value: t.name, style: { flex: 1 }, onchange: e => { t.name = e.target.value; } }), h('button', { class: 'btn small danger', onclick: () => { if (c.templates.length > 1 && !divisionsOf(c.tag).some(d => d.tpl === t.id)) { c.templates.splice(c.templates.indexOf(t), 1); app.refreshPanel(); } else app.flash('Template in use or last template.'); } }, '✕')));
      row.append(h('div', { class: 'row wrap' }, Object.keys(BATS).filter(k => !BATS[k].req || app.hasUnlock(c, BATS[k].req)).map(k => h('span', { class: 'pill' }, `${BATS[k].short} `,
        h('button', { class: 'btn small', onclick: () => { t.bats[k] = Math.max(0, (t.bats[k] || 0) - 1); if (!t.bats[k]) delete t.bats[k]; app.invalidateStats(c); app.refreshPanel(); } }, '−'), ` ${t.bats[k] || 0} `,
        h('button', { class: 'btn small', onclick: () => { t.bats[k] = Math.min(20, (t.bats[k] || 0) + 1); app.invalidateStats(c); app.refreshPanel(); } }, '+')))));
      row.append(h('div', { style: { fontSize: '11px', marginTop: '4px' } }, `Soft ${s.soft.toFixed(0)} · Hard ${s.hard.toFixed(0)} · Def ${s.def.toFixed(0)} · Brk ${s.brk.toFixed(0)} · HP ${s.hp} · Org ${s.org.toFixed(0)} · Armour ${s.armor.toFixed(0)} · Width ${s.width} · ${fmtNum(s.mp)} men · Equip: ${Object.entries(s.eq).map(([e, n]) => `${fmtNum(n)} ${EQUIP[e].name}`).join(', ')}`));
      b.append(row);
    }
    b.append(h('button', { class: 'btn', onclick: () => { c.templates.push({ id: st.nextId++, name: 'New Division', bats: { inf: 6, art: 1 }, icon: 'inf' }); app.refreshPanel(); } }, '+ New template'));
  }
  if (tab === 'generals') {
    b.append(h('div', { class: 'muted' }, 'Generals lead armies (groups of up to 24 divisions) and give bonuses based on skill and traits. They gain experience in battle.'));
    for (const g of c.generals) {
      const army = c.armies?.find(a => a.gen === g.id);
      b.append(h('div', { class: 'card' }, h('div', { class: 'row' }, h('b', { class: 'grow' }, `Gen. ${g.name}`), h('span', { class: 'gold' }, '★'.repeat(g.skill))),
        h('div', { class: 'muted', style: { fontSize: '11px' } }, `Attack ${g.att} · Defence ${g.def} · Logistics ${g.log} · Battles ${g.battles} (won ${g.wins}) · XP ${fmtPct(g.exp, 0)}`),
        h('div', null, g.traits.map(t => h('span', { class: 'pill', tip: JSON.stringify(TRAIT_INFO[t]?.fx || {}) }, TRAIT_INFO[t]?.name || t))),
        h('div', { class: 'row' }, h('span', { class: 'muted grow' }, army ? `Commands ${army.name}` : 'No command'),
          h('button', { class: 'btn small', tip: 'Give this general command of the currently selected divisions', onclick: () => { const ids = [...app.mapView.selDivs].filter(id => st.divisions[id]?.tag === c.tag); if (!ids.length) return app.flash('Select divisions first.'); let a = army; if (!a) { a = { id: st.nextId++, name: `${c.armies.length + 1}. Army`, gen: g.id }; c.armies.push(a); } for (const id of ids) st.divisions[id].army = a.id; app.refreshPanel(); } }, 'Assign selected'))));
    }
  }
  if (tab === 'navy') {
    b.append(h('div', { class: 'muted' }, 'Select a fleet (click its ship icon on the map or here) then right-click the sea to move it. Naval superiority enables invasions and blockades enemy trade.'));
    for (const f of Object.values(st.fleets).filter(f => f.tag === c.tag)) {
      const p = fleetPower(f);
      b.append(h('div', { class: 'card' + (app.mapView.selFleet === f.id ? ' sel' : '') }, h('div', { class: 'row' }, h('b', { class: 'grow', style: { cursor: 'pointer' }, onclick: () => app.selectFleet(f.id) }, f.name), h('span', { class: 'muted' }, G.world.seaZones[f.zone]?.name)),
        h('div', { style: { fontSize: '11px' } }, Object.entries(f.ships).filter(([, n]) => n).map(([k, n]) => `${n} ${SHIPS[k].name}${n > 1 ? 's' : ''}`).join(', ')),
        h('div', { class: 'muted', style: { fontSize: '11px' } }, `Attack ${p.att.toFixed(0)} · Hull ${fmtPct(f.hp, 0)}${f.path?.length ? ' · sailing' : ''}`),
        h('div', { class: 'row' }, ['patrol', 'raid', 'idle'].map(m => h('button', { class: 'btn small' + (f.mission === m ? ' on' : ''), tip: { patrol: 'Seek battle and contest the zone', raid: 'Hunt enemy convoys (hard to detect)', idle: 'Stay in port' }[m], onclick: () => { f.mission = m; app.refreshPanel(); } }, m)),
          h('button', { class: 'btn small', onclick: () => { const hz = homeZone(c); if (hz >= 0) orderFleet(f, hz); app.refreshPanel(); } }, 'Return home'))));
    }
  }
  if (tab === 'air') {
    b.append(h('div', { class: 'muted' }, 'Air wings cover provinces near their target. Select a province on the map, then set it as a wing\'s target.'));
    for (const w of Object.values(st.wings).filter(w => w.tag === c.tag)) {
      b.append(h('div', { class: 'card' }, h('div', { class: 'row' }, h('b', { class: 'grow' }, `${PLANES[w.type].name}`), h('span', null, `${w.n} aircraft`)),
        h('div', { class: 'muted', style: { fontSize: '11px' } }, `Base: ${provName(w.base)} · Target: ${provName(w.target)} · Range ${PLANES[w.type].range} km`),
        h('div', { class: 'row wrap' }, (w.type === 'ftr' ? ['superiority', 'idle'] : w.type === 'cas' ? ['cas', 'idle'] : ['strat', 'idle']).map(m => h('button', { class: 'btn small' + (w.mission === m ? ' on' : ''), onclick: () => { w.mission = m; app.refreshPanel(); } }, m)),
          h('button', { class: 'btn small', onclick: () => { if (app.mapView.selProv >= 0) { w.target = app.mapView.selProv; const best = owned(c.tag).filter(p => st.prov.air[p] > 0 && st.prov.ctrl[p] === c.idx).sort((a, x) => dist(a, w.target) - dist(x, w.target))[0]; if (best != null) w.base = best; app.refreshPanel(); } else app.flash('Select a province first.'); } }, 'Target selected province'))));
    }
    b.append(h('div', { class: 'row wrap' }, Object.keys(PLANES).map(t => h('button', { class: 'btn small', tip: 'Create a wing from stockpiled aircraft (100 planes)', onclick: () => { if ((c.equip[t] || 0) >= 100) { c.equip[t] -= 100; createWing(c, t, 100, c.capital); app.refreshPanel(); } else app.flash(`Need 100 ${EQUIP[t].name} in stock.`); } }, `+ ${PLANES[t].name}`))));
  }
  if (tab === 'record') {
    const m = c.milStats || {};
    b.append(h('div', { class: 'statgrid' }, stat('Battles won', m.won || 0), stat('Battles lost', m.lost || 0), stat('Casualties', fmtNum(m.losses || 0)), stat('Divisions lost', m.divLost || 0), stat('Ships lost', m.shipsLost || 0), stat('Aircraft lost', m.planesLost || 0), stat('Provinces taken', m.captured || 0)));
    b.append(sect('Wars'));
    for (const w of [...warsOf(c.tag), ...(st.pastWars || []).filter(w => w.attackers.includes(c.tag) || w.defenders.includes(c.tag))]) {
      const live = st.wars.includes(w);
      b.append(h('div', { class: 'card' }, h('div', { class: 'row' }, h('b', { class: 'grow' }, w.name), h('span', { class: 'muted' }, `${yearOf(w.start)}–${live ? '' : yearOf(w.end)}`)),
        h('div', { style: { fontSize: '11px' } }, `${w.attackers.map(t => C(t)?.name).join(', ')} vs ${w.defenders.map(t => C(t)?.name).join(', ')}`),
        h('div', { class: 'muted', style: { fontSize: '11px' } }, `Casualties: ${Object.entries(w.casualties || {}).sort((a, x) => x[1] - a[1]).slice(0, 4).map(([t, n]) => `${C(t)?.name} ${fmtNum(n)}`).join(', ') || '—'}`),
        h('div', { style: { fontSize: '11px' } }, (w.battles || []).slice(-6).reverse().map(bt => h('div', null, `${fmtDate(bt.day, true)} · ${bt.name} — ${C(bt.winner)?.name || ''} won`)))));
    }
  }
}
const dist = (a, b) => { const W = G.world.provinces; return Math.hypot(W[a].lon - W[b].lon, W[a].lat - W[b].lat); };

// ------------------------------------------------------------------------------------------ diplomacy
function diplomacy(app, c, b) {
  const st = G.state;
  const me = c?.tag;
  const target = app.ui.diploTarget && C(app.ui.diploTarget)?.alive ? app.ui.diploTarget : null;
  const search = h('input', { type: 'text', placeholder: 'Search countries…', value: app.ui.diploSearch || '', style: { width: '100%' } });
  search.addEventListener('input', () => { app.ui.diploSearch = search.value; renderList(); });
  b.append(search);
  const list = h('div', { class: 'scroll', style: { maxHeight: target ? '190px' : '58vh', marginTop: '4px' } });
  b.append(list);
  const relevance = t => (me && atWar(me, t) ? 1e15 : 0) + (me && neighborTags(me).includes(t) ? 1e14 : 0) + (C(t).gdp || 0);
  function renderList() {
    clear(list);
    const q = (app.ui.diploSearch || '').toLowerCase();
    const tags = aliveTags().filter(t => t !== me && C(t).name.toLowerCase().includes(q)).sort((a, x) => relevance(x) - relevance(a)).slice(0, 80);
    for (const t of tags) {
      const o = C(t);
      const op = me ? opinion(t, me) : 0;
      list.append(h('div', { class: 'listrow click' + (t === target ? ' sel' : ''), onclick: () => { app.ui.diploTarget = t; app.mapView.setFocusTag(t); app.refreshPanel(); } },
        flagEl(o, 'flag small'), h('span', { class: 'grow' }, o.name), me && atWar(me, t) ? h('span', { class: 'bad' }, '⚔') : null, me && allied(me, t) ? h('span', { class: 'good' }, '🛡') : null,
        me ? h('span', { class: op >= 0 ? 'good' : 'bad', style: { width: '36px', textAlign: 'right' } }, Math.round(op)) : null));
    }
  }
  renderList();
  if (target && me) {
    const o = C(target);
    b.append(h('div', { class: 'row', style: { marginTop: '8px' } }, flagEl(o, 'flag big'), h('div', { class: 'grow' }, h('div', { style: { fontFamily: 'var(--title)', fontSize: '16px', color: 'var(--gold2)' } }, o.name), h('div', { class: 'muted' }, `${IDEO_INFO[o.gov].name} · ${o.leader.name}`)),
      h('button', { class: 'btn small', onclick: () => app.flyToProv(o.capital) }, 'Locate')));
    const opB = opinion(target, me, true);
    b.append(h('div', { class: 'card', tip: opB.parts.map(([k, v]) => `${k}: ${v > 0 ? '+' : ''}${v}`).join('\n') || 'No factors' }, `Their opinion of us: `, h('b', { class: opB.v >= 0 ? 'good' : 'bad' }, Math.round(opB.v)), h('span', { class: 'muted' }, ` · our opinion of them: ${Math.round(opinion(me, target))} (hover for details)`)));
    const trs = st.treaties.filter(t => (t.a === me && t.b === target) || (t.b === me && t.a === target));
    if (trs.length) b.append(h('div', null, trs.map(t => h('span', { class: 'pill' }, `${t.type}${t.until ? ' until ' + yearOf(t.until) : ''}`))));
    b.append(h('div', { class: 'kv' }, h('span', null, 'GDP'), h('span', null, fmtMoney(o.gdp)), h('span', null, 'Military strength'), h('span', null, `${fmtNum(militaryStrength(o).total)} (ours ${fmtNum(militaryStrength(c).total)})`), h('span', null, 'Faction'), h('span', null, factionOf(target)?.name || '—'), h('span', null, 'Our claims on them'), h('span', null, c.claimProvs.filter(p => st.prov.owner[p] === o.idx).length + ' provinces')));
    b.append(sect('Actions'));
    const grid = h('div', { class: 'row wrap' });
    const actBtn = (action, label, params = {}, extraTip = '') => {
      const A = ACTIONS[action];
      const err = canAct(action, me, target, params);
      let tip = `${label}\n${A.desc || ''}\nCost: ${A.pp} PP`;
      if (!err && A.accept && target !== st.player) { const ev = evaluate(action, me, target, params); tip += `\n\nAI acceptance: ${ev.accept ? 'YES' : 'NO'} (${ev.score})\n` + ev.reasons.map(([t, v]) => `${v > 0 ? '+' : ''}${v} ${t}`).join('\n'); }
      if (err) tip += `\n⚠ ${err}`;
      tip += extraTip;
      return h('button', { class: 'btn small', disabled: !!err, tip, onclick: () => { const r = act(action, me, target, params); app.flash(r.msg); app.refreshAll(); } }, label);
    };
    grid.append(actBtn('improve', 'Improve relations'), actBtn('aid', 'Send aid'), actBtn('trade', 'Trade agreement'), actBtn('nap', 'Non-aggression pact'), actBtn('access', 'Military access'), actBtn('alliance', 'Alliance'), actBtn('guarantee', 'Guarantee'),
      treaty('sanction', me, target) ? actBtn('lift', 'Lift sanctions') : actBtn('sanction', 'Sanctions'));
    const myF = st.factions.filter(f => f.leader === me);
    for (const f of myF) if (!f.members.includes(target)) grid.append(actBtn('invite', `Invite to ${f.name}`, { faction: f }));
    const theirF = st.factions.filter(f => f.leader === target && !f.members.includes(me));
    for (const f of theirF) grid.append(actBtn('join', `Join ${f.name}`, { faction: f }));
    const claimed = c.claimProvs.filter(p => st.prov.owner[p] === o.idx);
    grid.append(actBtn('cede', `Demand claimed land (${claimed.length})`, { provs: claimed }), actBtn('puppet', 'Demand vassalisation'));
    grid.append(h('button', { class: 'btn small', tip: 'Offer money and/or provinces in exchange for provinces. Select provinces on the map first: your own selected province is offered, theirs is requested.', onclick: () => app.dialogs.exchange(target) }, 'Territorial exchange…'));
    if (o.overlord === me) grid.append(actBtn('release', 'Release subject'), actBtn('annex', 'Integrate subject'));
    b.append(grid);
    b.append(sect('War'));
    const wg = hasWarGoal(me, target);
    const just = st.justifications.find(j => j.by === me && j.target === target);
    const wrow = h('div', { class: 'row wrap' });
    if (just && just.done > st.day) wrow.append(h('span', { class: 'warn' }, `Justifying war goal: ${Math.ceil(just.done - st.day)} days left`));
    else if (!wg && !atWar(me, target)) wrow.append(actBtn('justify', 'Justify war goal'));
    const derr = canDeclareWar(me, target);
    if (!atWar(me, target)) wrow.append(h('button', { class: 'btn small danger', disabled: !!derr, tip: derr || `Declare war on ${o.name}. Their allies and guarantors may join.`, onclick: () => app.dialogs.confirm(`Declare war on ${o.name}?`, () => { act('war', me, target); app.refreshAll(); }) }, '⚔ Declare war'));
    b.append(wrow);
  }
  if (!me) return;
  // wars
  const wars = warsOf(me);
  if (wars.length) {
    b.append(sect('Our Wars'));
    for (const w of wars) {
      const side = sideOf(w, me), score = warScore(w, side);
      const leader = side === 'attackers' ? w.leaderA : w.leaderD;
      b.append(h('div', { class: 'card' }, h('div', { class: 'row' }, h('b', { class: 'grow' }, w.name), h('span', { class: score >= 0 ? 'good' : 'bad' }, `War score ${Math.round(score * 100)}`)),
        h('div', { style: { fontSize: '11px' } }, `${w.attackers.map(t => C(t)?.name).join(', ')} ⚔ ${w.defenders.map(t => C(t)?.name).join(', ')}`),
        h('div', { class: 'muted', style: { fontSize: '11px' } }, `Enemy capitulation: ${(side === 'attackers' ? w.defenders : w.attackers).slice(0, 4).map(t => `${C(t)?.name} ${fmtPct(capitulationProgress(t), 0)}`).join(', ')}`),
        leader === me ? h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => { const r = proposePeace(w, me, 'white'); app.flash(r.msg); app.refreshAll(); } }, 'Offer white peace'), h('button', { class: 'btn small danger', onclick: () => app.dialogs.confirm('Surrender and accept the enemy\'s terms?', () => { proposePeace(w, me, 'surrender'); app.refreshAll(); }) }, 'Surrender')) : h('div', { class: 'muted' }, `War leader: ${C(leader)?.name}`)));
    }
  }
  // factions & organisations
  b.append(sect('Factions & Organisations'));
  for (const f of st.factions.filter(f => f.members.includes(me) || f.leader === me)) {
    b.append(h('div', { class: 'listrow' }, h('span', { class: 'sw', style: { width: '10px', height: '10px', display: 'inline-block', background: f.color } }), h('div', { class: 'grow' }, h('div', null, `${f.name}`), h('div', { class: 'muted', style: { fontSize: '11px' } }, `${ORG_TYPES[f.type]?.name || f.type} · led by ${C(f.leader)?.name} · ${f.members.length} members`)),
      h('button', { class: 'btn small danger', onclick: () => { leaveOrg(me, f); app.refreshAll(); } }, 'Leave')));
  }
  b.append(h('div', { class: 'row wrap' }, Object.entries(ORG_TYPES).map(([k, t]) => h('button', { class: 'btn small', tip: `${t.name}\n${t.desc}\nCost: 75 PP`, onclick: () => app.dialogs.createOrg(k) }, `+ ${t.name}`))));
}

// ------------------------------------------------------------------------------------------ population
function population(app, c, b) {
  const st = G.state;
  const dem = demographics(c);
  const ys = c.lastYearStats || c.yearStats || {};
  b.append(h('div', { class: 'statgrid' }, stat('Population', fmtNum(c.pop)), stat('Growth', fmtPct(c.demo?.growth || 0, 2) + '/yr'), stat('Urban', fmtPct(c.urbanPop / Math.max(1, c.pop), 0)),
    stat('Birth rate', ((c.demo?.birth || 0) * 1000).toFixed(1) + '‰'), stat('Death rate', ((c.demo?.death || 0) * 1000).toFixed(1) + '‰'), stat('Net migration', fmtSigned((c.demo?.migr || 0) * 1000) + '‰', 'Immigration minus emigration per 1000 people'),
    stat('Births (last yr)', fmtNum(ys.births || 0)), stat('Deaths (last yr)', fmtNum(ys.deaths || 0)), stat('Migrants (last yr)', fmtNum(ys.migr || 0)),
    stat('Education', fmtPct(c.edu, 0)), stat('Employment', fmtPct(1 - c.unemp, 1)), stat('Manpower pool', fmtNum(c.manpower))));
  b.append(sect('Cultures'));
  const pc = h('canvas', { style: { width: '120px', height: '120px' } });
  const cl = h('div', { class: 'grow' }, dem.cultures.slice(0, 10).map(([k, v]) => h('div', { class: 'row' }, h('span', { class: 'sw', style: { width: '10px', height: '10px', display: 'inline-block', background: SPHERE_COLORS[st.cultureInfo[k]?.sphere] || '#888' } }), h('span', { class: 'grow' }, k), h('b', null, fmtPct(v, 1)))));
  b.append(h('div', { class: 'row' }, pc, cl));
  requestAnimationFrame(() => pie(pc, dem.cultures.slice(0, 10).map(([k, v], i) => ({ v, c: `hsl(${(i * 47 + 20) % 360},45%,52%)` }))));
  b.append(sect('Languages'));
  const lb = h('div'); b.append(lb);
  barList(lb, dem.languages.slice(0, 10).map(([k, v]) => ({ label: k, value: v, text: fmtPct(v, 1), color: '#6aaef0' })));
  b.append(sect('Largest Cities'));
  const cities = [];
  for (const p of owned(c.tag)) G.world.provinces[p].cities.forEach((ci, i) => cities.push([st.prov.cityNames[p + ':' + i] || ci.name, cityPop(p, i), p]));
  cities.sort((a, x) => x[1] - a[1]);
  for (const [n, v, p] of cities.slice(0, 12)) b.append(h('div', { class: 'listrow click', onclick: () => app.flyToProv(p, 0.35) }, h('span', { class: 'grow' }, n), h('span', { class: 'muted' }, provName(p)), h('b', null, fmtNum(v))));
  b.append(sect('Population History'));
  const cv = h('canvas', { class: 'chart' }); b.append(cv);
  const s = st.history.series[c.tag];
  requestAnimationFrame(() => s && lineChart(cv, [{ name: 'Population', color: '#6aaef0', xs: s.day, ys: s.pop }]));
}
