// Global Dominion — global statistics & rankings with interactive graphs.
import { G, C } from '../game/core.js';
import { h, clear, $, fmtNum, fmtMoney, fmtPct, css, fmtDate } from '../util.js';
import { flagEl } from './flags.js';
import { lineChart, barList } from './charts.js';
import { METRICS, metricValue } from '../game/history.js';
import { IDEO_INFO } from '../data/countries.js';

const COLS = ['pop', 'area', 'gdp', 'gdppc', 'ind', 'mil', 'tech', 'stab', 'qol', 'infl'];
const fmtOf = m => METRICS[m].fmt === 'money' ? fmtMoney : METRICS[m].fmt === 'pct' ? (v => fmtPct(v, 0)) : (v => fmtNum(v));

export function openStats(app) {
  const st = G.state;
  $('#fsTitle').textContent = 'Statistics & Rankings';
  const body = $('#fsBody');
  let sortKey = 'gdp', metric = 'gdp';
  const picked = new Set(st.player ? [st.player] : []);
  const tools = $('#fsTools');
  const sel = h('select', { onchange: e => { metric = e.target.value; renderChart(); } }, Object.entries(METRICS).map(([k, m]) => h('option', { value: k }, m.name)));
  sel.value = metric;
  tools.append(h('span', null, 'Graph:'), sel, h('button', { class: 'btn small', onclick: () => { picked.clear(); renderChart(); renderTable(); } }, 'Clear selection'));
  // world summary
  const alive = st.tags.filter(t => C(t).alive);
  const wp = alive.reduce((a, t) => a + C(t).pop, 0), wg = alive.reduce((a, t) => a + C(t).gdp, 0);
  body.append(h('div', { class: 'statgrid', style: { gridTemplateColumns: 'repeat(6, 1fr)', marginBottom: '10px' } },
    ...[['World population', fmtNum(wp)], ['World GDP', fmtMoney(wg)], ['GDP per capita', fmtMoney(wg / Math.max(1, wp))], ['Nations', alive.length], ['Wars', st.wars.length], ['World tension', fmtPct(st.tension, 0)]].map(([l, v]) => h('div', { class: 'stat' }, h('div', { class: 'l' }, l), h('div', { class: 'v' }, v)))));
  const chartBox = h('div', { class: 'card' });
  const chart = h('canvas', { class: 'chart', style: { height: '300px' } });
  const legend = h('div', { class: 'row wrap', style: { marginTop: '4px' } });
  chartBox.append(chart, legend);
  body.append(chartBox);
  const share = h('div', { class: 'card' });
  body.append(share);
  const tableBox = h('div', { class: 'card' });
  body.append(h('div', { class: 'muted' }, 'Click column headers to sort. Click a row to add or remove the country from the graph.'), tableBox);
  function renderChart() {
    const list = picked.size ? [...picked] : alive.slice().sort((a, b) => metricValue(C(b), metric) - metricValue(C(a), metric)).slice(0, 8);
    const series = list.filter(t => st.history.series[t]).map(t => ({ name: C(t).name, color: css(C(t).color), width: t === st.player ? 3 : 2, xs: st.history.series[t].day, ys: st.history.series[t][metric] }));
    requestAnimationFrame(() => lineChart(chart, series, { fmt: METRICS[metric].fmt, zero: !['stab', 'qol'].includes(metric) }));
    clear(legend).append(...series.map(s => h('span', { class: 'li', style: { marginRight: '10px' } }, h('span', { class: 'sw', style: { display: 'inline-block', width: '10px', height: '10px', background: s.color, marginRight: '4px' } }), s.name)));
    clear(share).append(h('h4', null, `Share of the world: ${METRICS[metric].name}`));
    const box = h('div'); share.append(box);
    const top = alive.slice().sort((a, b) => metricValue(C(b), metric) - metricValue(C(a), metric)).slice(0, 12);
    barList(box, top.map(t => ({ label: C(t).name, value: metricValue(C(t), metric), text: fmtOf(metric)(metricValue(C(t), metric)), color: css(C(t).color) })));
  }
  function renderTable() {
    const rows = alive.map(t => ({ t, v: Object.fromEntries(COLS.map(k => [k, metricValue(C(t), k)])) })).sort((a, b) => b.v[sortKey] - a.v[sortKey]);
    const tbl = h('table', { class: 't' });
    tbl.append(h('thead', null, h('tr', null, h('th', null, '#'), h('th', null, 'Country'), h('th', null, 'Gov.'), COLS.map(k => h('th', { class: 'num', onclick: () => { sortKey = k; metric = k; sel.value = k; renderTable(); renderChart(); }, style: { color: sortKey === k ? 'var(--gold2)' : '' } }, METRICS[k].name.replace(' (factories)', '').replace(' (techs known)', '').replace(' (km²)', ''))))));
    const tb = h('tbody');
    rows.slice(0, 150).forEach((r, i) => {
      const c = C(r.t);
      tb.append(h('tr', { style: { cursor: 'pointer', background: picked.has(r.t) ? 'rgba(217,180,90,0.12)' : r.t === st.player ? 'rgba(106,174,240,0.08)' : '' }, onclick: () => { picked.has(r.t) ? picked.delete(r.t) : picked.add(r.t); renderChart(); renderTable(); } },
        h('td', null, i + 1), h('td', null, flagEl(c, 'flag small'), ' ', c.name), h('td', { tip: IDEO_INFO[c.gov].name }, IDEO_INFO[c.gov].icon), COLS.map(k => h('td', { class: 'num' }, fmtOf(k)(r.v[k])))));
    });
    tbl.append(tb);
    clear(tableBox).append(h('div', { class: 'scroll', style: { maxHeight: '55vh' } }, tbl));
  }
  renderChart(); renderTable();
}
