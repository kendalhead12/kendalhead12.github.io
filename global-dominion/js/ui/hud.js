// Global Dominion — heads-up display: top resource bar, sidebar, map modes, legend, minimap,
// news ticker, toasts and the tooltip system.
import { G, C, owned, isAtWar } from '../game/core.js';
import { h, clear, $, fmtMoney, fmtNum, fmtPct, fmtDate, css, clamp } from '../util.js';
import { flagEl } from './flags.js';
import { MAP_MODES } from './mapview.js';
import { availableCiv } from '../game/economy.js';
import { researchSlots } from '../game/research.js';
import { IDEO_INFO } from '../data/countries.js';

export const SPEEDS = [0, 1.5, 4, 10, 24, 60];
export const PANELS = [
  { id: 'overview', icon: '🏛', name: 'Nation Overview', key: 'o' },
  { id: 'politics', icon: '⚖', name: 'Politics & Government', key: 'p' },
  { id: 'economy', icon: '💰', name: 'Economy & Trade', key: 'e' },
  { id: 'construction', icon: '🏗', name: 'Construction', key: 'b' },
  { id: 'production', icon: '⚙', name: 'Military Production', key: 'i' },
  { id: 'research', icon: '🔬', name: 'Research & Technology', key: 'r' },
  { id: 'focus', icon: '🎯', name: 'National Focus', key: 'f' },
  { id: 'military', icon: '⚔', name: 'Army, Navy & Air Force', key: 'm' },
  { id: 'diplomacy', icon: '🤝', name: 'Diplomacy', key: 'd' },
  { id: 'population', icon: '👥', name: 'Population & Demographics', key: 'u' },
  { sep: true },
  { id: 'gallery', icon: '🗺', name: 'Territorial History Gallery', key: 'h', fs: true },
  { id: 'archive', icon: '📜', name: 'World History Archive', key: 'a', fs: true },
  { id: 'stats', icon: '📊', name: 'Statistics & Rankings', key: 's', fs: true },
  { id: 'editor', icon: '✏', name: 'Sandbox World Editor', key: 'x', fs: false, sandbox: true },
];

export class HUD {
  constructor(app) {
    this.app = app;
    this.top = $('#topbar'); this.side = $('#sidebar'); this.toasts = $('#toasts'); this.ticker = $('#newsticker');
    this.buildTop(); this.buildSide(); this.buildMapModes();
    this.initTooltips();
    $('#minimap').addEventListener('click', e => {
      const r = e.target.getBoundingClientRect();
      const lon = (e.clientX - r.left) / r.width * 360 - 180, lat = 90 - (e.clientY - r.top) / r.height * 180;
      app.globe.flyTo(lon, lat, Math.min(app.globe.cam.alt, 1.4));
    });
  }
  // ---------------------------------------------------------------- top bar
  buildTop() {
    const app = this.app;
    clear(this.top);
    this.el = {};
    const nation = h('div', { class: 'nation', onclick: () => app.openPanel('overview'), tip: 'Open the nation overview' });
    this.el.flag = h('span'); this.el.name = h('div', { class: 'nm' }); this.el.gov = h('div', { class: 'muted', style: { fontSize: '11px' } });
    nation.append(this.el.flag, h('div', null, this.el.name, this.el.gov));
    this.top.append(nation);
    const res = (key, label, tip) => { const v = h('div', { class: 'v' }); const d = h('div', { class: 'res', tip }, v, h('div', { class: 'l' }, label)); this.el[key] = v; this.el[key + 'Box'] = d; this.top.append(d); };
    res('treasury', 'Treasury', 'National treasury and monthly balance. Deficits are covered by borrowing (debt).');
    res('gdp', 'GDP', 'Gross domestic product (annual) and growth rate.');
    res('pp', 'Pol. Power', 'Political power: spent on laws, reforms, diplomacy and decisions.');
    res('stab', 'Stability', 'Political stability. Low stability reduces output and invites coups and revolts.');
    res('ws', 'War Support', 'Willingness to fight. Unlocks mobilisation laws.');
    res('mp', 'Manpower', 'Recruitable men for new and reinforcing divisions.');
    res('fac', 'Factories', 'Civilian / military factories (available civilian factories build things).');
    res('res', 'Research', 'Active research projects / slots.');
    const clock = h('div', { class: 'clock' });
    this.el.date = h('div', { class: 'date' });
    this.el.speedBtns = [];
    const pause = h('button', { class: 'btn spd', tip: 'Pause (Space)', onclick: () => app.togglePause() }, '⏸');
    clock.append(pause, this.el.date);
    for (let i = 1; i < SPEEDS.length; i++) {
      const b = h('button', { class: 'btn spd', tip: `Speed ${i} (${i}) — ${SPEEDS[i]} days per second${i === SPEEDS.length - 1 ? ' (maximum)' : ''}`, onclick: () => app.setSpeed(i) }, '▶'.repeat(1) + (i > 1 ? i : ''));
      this.el.speedBtns.push(b); clock.append(b);
    }
    this.el.pause = pause;
    this.top.append(clock);
    const menu = h('div', { class: 'menu' },
      h('button', { class: 'btn small', tip: 'Save game', onclick: () => app.openSaves('save') }, '💾'),
      h('button', { class: 'btn small', tip: 'Settings', onclick: () => app.openSettings() }, '⚙'),
      h('button', { class: 'btn small', tip: 'Game menu', onclick: () => app.gameMenu() }, '☰'));
    this.top.append(menu);
  }
  updateTop() {
    const st = G.state; if (!st) return;
    const c = C(st.player);
    const sp = this.app.speed;
    this.el.date.textContent = fmtDate(st.day);
    this.top.classList.toggle('paused', sp === 0);
    this.el.pause.classList.toggle('on', sp === 0);
    this.el.speedBtns.forEach((b, i) => b.classList.toggle('on', sp === i + 1));
    if (!c) {
      clear(this.el.flag); this.el.name.textContent = st.spectator ? 'Spectator Mode' : '—'; this.el.gov.textContent = 'Watching the world';
      for (const k of ['treasury', 'gdp', 'pp', 'stab', 'ws', 'mp', 'fac', 'res']) this.el[k].textContent = '—';
      return;
    }
    if (this.el.flag.dataset.t !== c.tag + c.gov + c.name) { clear(this.el.flag).append(flagEl(c)); this.el.flag.dataset.t = c.tag + c.gov + c.name; }
    this.el.name.textContent = c.name;
    this.el.gov.textContent = `${IDEO_INFO[c.gov].icon} ${IDEO_INFO[c.gov].name}${isAtWar(c.tag) ? ' · At war' : ''}`;
    const net = c.budget?.net || 0;
    this.el.treasury.innerHTML = `${fmtMoney(c.treasury)} <span class="${net >= 0 ? 'good' : 'bad'}" style="font-size:11px">${net >= 0 ? '+' : ''}${fmtMoney(net)}</span>`;
    this.el.treasuryBox.dataset.tip = `Treasury ${fmtMoney(c.treasury)}\nMonthly balance ${fmtMoney(net)}\nNational debt ${fmtMoney(c.debt)} (${fmtPct(c.debt / Math.max(1, c.gdp), 0)} of GDP)\nInterest rate ${fmtPct(c.interestRate || 0)}`;
    this.el.gdp.innerHTML = `${fmtMoney(c.gdp)} <span class="${c.growth >= 0 ? 'good' : 'bad'}" style="font-size:11px">${c.growth >= 0 ? '+' : ''}${(c.growth * 100).toFixed(1)}%</span>`;
    this.el.pp.textContent = Math.floor(c.pp);
    this.el.stab.innerHTML = `<span class="${c.stab < 0.35 ? 'bad' : c.stab > 0.6 ? 'good' : ''}">${Math.round(c.stab * 100)}%</span>`;
    this.el.ws.textContent = Math.round(c.ws * 100) + '%';
    this.el.mp.textContent = fmtNum(c.manpower);
    this.el.fac.innerHTML = `${Math.round(c.civ)} <span class="muted">/</span> ${Math.round(c.mil)}`;
    this.el.facBox.dataset.tip = `Civilian factories: ${Math.round(c.civ)} (${Math.round(availableCiv(c))} available for construction)\nMilitary factories: ${Math.round(c.mil)}\nNaval dockyards: ${Math.round(c.dock)}`;
    this.el.res.textContent = `${c.research.length}/${researchSlots(c)}`;
    // sidebar alerts
    const alerts = { focus: !c.focus, research: c.research.length < researchSlots(c), construction: !c.construction.length && availableCiv(c) > 0.5, production: (c.mil >= 1 && !c.production.length) };
    for (const b of this.side.querySelectorAll('.sb')) { const d = b.querySelector('.dot'); if (d) d.classList.toggle('hidden', !alerts[b.dataset.id]); }
  }
  // ---------------------------------------------------------------- sidebar
  buildSide() {
    clear(this.side);
    for (const p of PANELS) {
      if (p.sep) { this.side.append(h('div', { class: 'sep' })); continue; }
      const b = h('div', { class: 'sb', 'data-id': p.id, tip: `${p.name} (${p.key.toUpperCase()})`, onclick: () => p.fs ? this.app.openFullscreen(p.id) : this.app.openPanel(p.id) }, p.icon, h('span', { class: 'dot hidden' }));
      if (p.sandbox) b.classList.add('editor-btn');
      this.side.append(b);
    }
  }
  setActive(id) { for (const b of this.side.querySelectorAll('.sb')) b.classList.toggle('on', b.dataset.id === id); }
  // ---------------------------------------------------------------- map modes & legend
  buildMapModes() {
    const box = $('#mapmodes'); clear(box);
    for (const m of MAP_MODES) box.append(h('div', { class: 'mm', 'data-id': m.id, tip: `${m.name}${m.key ? ` (${m.key})` : ''}\n${m.desc}`, onclick: () => this.app.setMapMode(m.id) }, m.icon));
  }
  updateMapMode(mode, legend) {
    for (const b of $('#mapmodes').children) b.classList.toggle('on', b.dataset.id === mode);
    const L = $('#legend'); clear(L);
    const m = MAP_MODES.find(x => x.id === mode);
    L.append(h('div', { class: 'lt' }, m.name));
    if (legend.gradient) {
      L.append(h('div', { class: 'grad', style: { background: `linear-gradient(90deg, ${legend.gradient.map(c => css(c)).join(',')})` } }));
      L.append(h('div', { class: 'gl' }, legend.labels.map(t => h('span', null, t))));
    }
    if (legend.items) for (const [c, t] of legend.items) L.append(h('span', { class: 'li' }, h('span', { class: 'sw', style: { background: c } }), t));
    if (legend.text) L.append(h('div', { class: 'muted' }, legend.text));
  }
  // ---------------------------------------------------------------- news & toasts
  pushNews(item) {
    const st = G.state;
    const n = h('span', { class: 'ni', onclick: () => item.prov >= 0 && this.app.globe.flyTo(G.world.provinces[item.prov].lon, G.world.provinces[item.prov].lat, 0.7) }, h('b', null, fmtDate(item.day, true)), item.text);
    this.ticker.prepend(n);
    while (this.ticker.children.length > 7) this.ticker.lastChild.remove();
    const mine = item.tags.includes(st.player);
    if (item.important || (mine && item.type !== 'tech')) this.toast(item.text, item.type, item);
  }
  toast(text, type = 'info', item) {
    const t = h('div', { class: 'toast ' + type, onclick: () => { t.remove(); if (item?.prov >= 0) this.app.globe.flyTo(G.world.provinces[item.prov].lon, G.world.provinces[item.prov].lat, 0.7); } }, text);
    this.toasts.prepend(t);
    while (this.toasts.children.length > 5) this.toasts.lastChild.remove();
    setTimeout(() => t.remove(), 7000);
    this.app.audio?.sfx(type === 'war' ? 'war' : 'note');
  }
  // ---------------------------------------------------------------- tooltips
  initTooltips() {
    const tip = $('#tooltip');
    let cur = null;
    document.addEventListener('mouseover', e => {
      const el = e.target.closest?.('[data-tip]');
      if (!el) { tip.classList.add('hidden'); cur = null; return; }
      cur = el; tip.innerHTML = ''; tip.textContent = el.dataset.tip; tip.classList.remove('hidden');
    });
    document.addEventListener('mousemove', e => {
      if (!cur) return;
      if (!document.body.contains(cur)) { tip.classList.add('hidden'); cur = null; return; }
      if (tip.textContent !== cur.dataset.tip) tip.textContent = cur.dataset.tip;
      const w = tip.offsetWidth, hh = tip.offsetHeight;
      tip.style.left = Math.min(window.innerWidth - w - 8, e.clientX + 14) + 'px';
      tip.style.top = Math.min(window.innerHeight - hh - 8, e.clientY + 16) + 'px';
    });
  }
}
