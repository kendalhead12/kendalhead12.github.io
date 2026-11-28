// Global Dominion — province / country information panel (right side), shown when clicking the globe.
import { G, C, owned, atWar, provName, tagAt, factionOf, cityName } from '../game/core.js';
import { h, clear, fmtNum, fmtMoney, fmtPct, fmtKm2, yearOf } from '../util.js';
import { flagEl } from './flags.js';
import { BUILDINGS, BUILD_ORDER, RESOURCES, RES_INFO, TERRAIN } from '../data/rules.js';
import { canBuild, queueBuild, constructionCost, buildingSlots, usedSlots } from '../game/economy.js';
import { divsAt, recruit } from '../game/military.js';
import { cityPop } from '../game/population.js';
import { IDEO_INFO } from '../data/countries.js';

export function renderProvince(app, pid, body) {
  const st = G.state, pr = st.prov, W = G.world.provinces[pid];
  const o = tagAt(pr.owner[pid]), ct = tagAt(pr.ctrl[pid]);
  const oc = o ? C(o) : null;
  const me = st.player ? C(st.player) : null;
  body.append(h('div', { style: { fontFamily: 'var(--title)', fontSize: '17px', color: 'var(--gold2)' } }, provName(pid)));
  if (oc) body.append(h('div', { class: 'row', style: { margin: '4px 0', cursor: 'pointer' }, onclick: () => app.showCountry(o) }, flagEl(oc), h('div', null, h('div', null, oc.name), h('div', { class: 'muted', style: { fontSize: '11px' } }, `${IDEO_INFO[oc.gov].name}${ct !== o ? ` · occupied by ${C(ct)?.name}` : ''}`))));
  else body.append(h('div', { class: 'muted' }, 'Unclaimed land'));
  const terr = TERRAIN[W.terrain] || TERRAIN.plains;
  body.append(h('div', { class: 'kv' },
    h('span', null, 'Terrain'), h('span', null, terr.name),
    h('span', null, 'Area'), h('span', null, fmtKm2(W.area)),
    h('span', null, 'Population'), h('span', null, fmtNum(pr.pop[pid])),
    h('span', null, 'Urbanisation'), h('span', null, fmtPct(pr.urban[pid], 0)),
    h('span', null, 'Culture'), h('span', null, st.cultures[pr.cult[pid]]),
    h('span', null, 'Language'), h('span', null, pr.lang?.[pid] || W.lang),
    h('span', null, 'Cores'), h('span', null, (pr.cores[pid] || []).map(t => C(t)?.baseName || t).join(', ')),
    h('span', null, 'Unrest'), h('span', { class: pr.unrest[pid] > 0.5 ? 'bad' : '' }, fmtPct(pr.unrest[pid], 0)),
    h('span', null, 'Coastal'), h('span', null, W.coastal ? 'Yes' : 'No'),
    pr.dev[pid] > 0.02 ? h('span', null, 'War damage') : null, pr.dev[pid] > 0.02 ? h('span', { class: 'bad' }, fmtPct(pr.dev[pid], 0)) : null));
  const res = RESOURCES.map((r, i) => [r, pr.res[pid * RESOURCES.length + i]]).filter(([, v]) => v > 0.05);
  if (res.length) body.append(h('div', { style: { marginTop: '4px' } }, res.map(([r, v]) => h('span', { class: 'pill', tip: RES_INFO[r].name }, `${RES_INFO[r].icon} ${v.toFixed(1)}`))));
  if (W.cities.length) body.append(h('div', { class: 'muted', style: { marginTop: '4px', fontSize: '12px' } }, 'Cities: ' + W.cities.slice(0, 5).map((c, i) => `${cityName(pid, i)} (${fmtNum(cityPop(pid, i))})`).join(', ')));
  // buildings
  body.append(h('h4', null, `Buildings · ${usedSlots(pid)}/${buildingSlots(pid)} factory slots`));
  const mine = me && pr.owner[pid] === me.idx;
  const grid = h('div', { style: { display: 'grid', gridTemplateColumns: '1fr auto auto', gap: '2px 8px', alignItems: 'center' } });
  for (const t of BUILD_ORDER) {
    const lvl = pr[t][pid];
    if (!mine && !lvl) continue;
    const B = BUILDINGS[t];
    const err = mine ? canBuild(me, t, pid) : 'Not yours';
    const cost = constructionCost(t, pid);
    grid.append(h('span', { tip: B.desc }, `${B.icon} ${B.name}`), h('b', null, B.max ? `${lvl}/${B.max}` : lvl));
    grid.append(mine ? h('button', { class: 'btn small', disabled: !!err, tip: err || `${cost.cp} CP · ${fmtMoney(cost.money)}`, onclick: () => { const e = queueBuild(me, t, pid); app.flash(e || `${B.name} queued.`); app.refreshInfo(); app.refreshPanel(); } }, '+') : h('span'));
  }
  body.append(grid);
  if (mine) {
    const q = me.construction.filter(x => x.prov === pid);
    if (q.length) body.append(h('div', { class: 'muted' }, 'Under construction: ' + q.map(x => BUILDINGS[x.type].name).join(', ')));
    body.append(h('div', { class: 'row', style: { marginTop: '6px' } }, h('button', { class: 'btn small', onclick: () => { const e = recruit(me, me.templates[0].id, pid, 1); app.flash(e || 'Division in training here.'); } }, `Recruit ${me.templates[0]?.name || 'division'}`)));
  }
  // units here
  const divs = divsAt(pid);
  if (divs.length) {
    body.append(h('h4', null, `Units (${divs.length})`));
    const by = {};
    for (const d of divs) (by[d.tag] = by[d.tag] || []).push(d);
    for (const t in by) body.append(h('div', { class: 'listrow click', onclick: () => { if (t === st.player) app.selectDivs(by[t].map(d => d.id)); } }, flagEl(C(t), 'flag small'), h('span', { class: 'grow' }, `${by[t].length} division${by[t].length > 1 ? 's' : ''}`), h('span', { class: 'muted' }, by[t][0].state)));
  }
  if (st.battles[pid]) body.append(h('div', { class: 'card bad' }, `⚔ Battle in progress (${st.battles[pid].days} days)`));
  if (st.sandbox) body.append(h('div', { class: 'row wrap', style: { marginTop: '8px' } }, h('button', { class: 'btn small', onclick: () => app.openEditorOn(pid) }, '✏ Edit in sandbox')));
}

export function renderCountry(app, tag, body) {
  const st = G.state, c = C(tag);
  if (!c) return;
  body.append(h('div', { class: 'row' }, flagEl(c, 'flag big'), h('div', null, h('div', { style: { fontFamily: 'var(--title)', fontSize: '16px', color: 'var(--gold2)' } }, c.name), h('div', { class: 'muted' }, `${IDEO_INFO[c.gov].icon} ${IDEO_INFO[c.gov].name}`), h('div', { class: 'muted' }, c.leader?.name || ''))));
  body.append(h('div', { class: 'kv', style: { marginTop: '6px' } },
    h('span', null, 'Population'), h('span', null, fmtNum(c.pop)), h('span', null, 'GDP'), h('span', null, fmtMoney(c.gdp)), h('span', null, 'GDP per capita'), h('span', null, fmtMoney(c.gdp / Math.max(1, c.pop))),
    h('span', null, 'Territory'), h('span', null, `${fmtKm2(c.area || 0)} · ${owned(tag).length} provinces`), h('span', null, 'Stability'), h('span', null, fmtPct(c.stab, 0)),
    h('span', null, 'Faction'), h('span', null, factionOf(tag)?.name || '—'), h('span', null, 'Overlord'), h('span', null, c.overlord ? C(c.overlord).name : '—'),
    h('span', null, 'Founded / since'), h('span', null, yearOf(c.created || st.startDay))));
  const row = h('div', { class: 'row wrap', style: { marginTop: '8px' } });
  if (st.player && tag !== st.player) row.append(h('button', { class: 'btn small', onclick: () => { app.ui.diploTarget = tag; app.openPanel('diplomacy'); } }, '🤝 Diplomacy'));
  row.append(h('button', { class: 'btn small', onclick: () => app.openFullscreen('archive', { tag }) }, '📜 History'), h('button', { class: 'btn small', onclick: () => app.openFullscreen('gallery', { tag }) }, '🗺 Borders over time'));
  if (st.sandbox || st.spectator) row.append(h('button', { class: 'btn small primary', onclick: () => app.switchPlayer(tag) }, '▶ Play as'));
  body.append(row);
}
