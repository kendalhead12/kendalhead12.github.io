// Global Dominion — sandbox world editor: paint borders, create/rename/merge/split countries, upload
// flags, change governments, edit provinces, force diplomacy, switch the controlled country, spectate.
import { G, C, owned, provName, tagAt, setOwner, setController, news, archive, atWar, factionOf, invalidate } from '../game/core.js';
import { h, clear, $, fmtNum, css, hexToRgb, rgbToHex, hsl, hashStr } from '../util.js';
import { flagEl, clearFlagCache } from './flags.js';
import { makeCountry } from '../game/state.js';
import { bootstrapCountry, changeGovernment, releaseNation } from '../game/politics.js';
import { annexCountry, addTreaty, removeTreaty, joinFaction, createFaction, killCountry } from '../game/diplomacy.js';
import { declareWar, endWar } from '../game/war.js';
import { economyMonth } from '../game/economy.js';
import { defaultTemplates } from '../game/military.js';
import { initAI } from '../game/ai.js';
import { IDEO_INFO, IDEOLOGIES } from '../data/countries.js';
import { BUILDINGS, BUILD_ORDER, RESOURCES, RES_INFO } from '../data/rules.js';

export class Editor {
  constructor(app) { this.app = app; this.active = false; this.tool = 'paint'; this.tab = 'paint'; this.brush = 1; this.target = null; this.erase = false; this.selected = new Set(); this.dipA = null; this.dipB = null; this.seq = 1; }
  open() {
    const app = this.app;
    if (!G.state.sandbox) { app.flash('Enable sandbox mode from the game menu to use the editor.'); return; }
    this.active = true;
    app.panelId = 'editor';
    $('#panelTitle').textContent = 'World Editor';
    $('#panel').classList.remove('hidden', 'wide');
    app.hud?.setActive('editor');
    app.setSpeed(0);
    this.render();
    this.updatePaint();
  }
  close() { this.active = false; this.app.globe.dragPaint = null; this.selected.clear(); }
  toggle() { if (this.active) this.app.closePanel(); else this.open(); }
  updatePaint() { this.app.globe.dragPaint = this.active && this.tab === 'paint' && (this.target || this.erase) ? pid => this.paint(pid) : null; }
  // ------------------------------------------------------------------------- painting
  paint(pid) {
    const st = G.state;
    const list = this.brush > 1 ? [pid, ...G.world.provinces[pid].nb] : [pid];
    for (const p of list) {
      if (this.erase) { if (st.prov.owner[p] >= 0) setOwner(p, null, { cause: 'editor' }); continue; }
      const t = this.target; if (!t) return;
      const c = C(t);
      if (!c.alive) { c.alive = true; c.capital = p; bootstrapCountry(c, null); initAI(c); c.templates = defaultTemplates(c); }
      if (st.prov.owner[p] !== c.idx || st.prov.ctrl[p] !== c.idx) {
        const old = tagAt(st.prov.owner[p]);
        setOwner(p, t, { cause: 'editor' });
        if (!st.prov.cores[p].includes(t) && this.giveCores) st.prov.cores[p].push(t);
        if (old && C(old).capital === p) { const rest = owned(old); C(old).capital = rest.sort((a, b) => st.prov.pop[b] - st.prov.pop[a])[0] ?? -1; }
      }
    }
  }
  onClick(pid, e) {
    if (!this.active) return false;
    if (pid < 0) return true;
    if (this.tab === 'paint') { if (e.altKey || this.pick) { this.target = tagAt(G.state.prov.owner[pid]); this.pick = false; this.updatePaint(); this.render(); } else if (this.target || this.erase) this.paint(pid); return true; }
    if (this.tab === 'split') { this.selected.has(pid) ? this.selected.delete(pid) : this.selected.add(pid); this.app.mapView.setSelectedProvince(pid); this.render(); return true; }
    if (this.tab === 'province') { this.prov = pid; this.app.mapView.setSelectedProvince(pid); this.render(); return true; }
    if (this.tab === 'country') { this.target = tagAt(G.state.prov.owner[pid]); this.render(); return true; }
    if (this.tab === 'diplomacy') { const t = tagAt(G.state.prov.owner[pid]); if (!this.dipA || (this.dipA && this.dipB)) { this.dipA = t; this.dipB = null; } else this.dipB = t; this.render(); return true; }
    return false;
  }
  // ------------------------------------------------------------------------- UI
  render() {
    if (!this.active) return;
    const st = G.state, app = this.app;
    const b = clear($('#panelBody'));
    b.append(h('div', { class: 'tabs' }, [['paint', '🖌 Borders'], ['country', '🏳 Countries'], ['split', '✂ Merge/Split'], ['province', '📍 Province'], ['diplomacy', '🤝 Diplomacy'], ['world', '🌍 World']].map(([id, n]) => h('div', { class: 'tab' + (this.tab === id ? ' on' : ''), onclick: () => { this.tab = id; this.updatePaint(); this.render(); } }, n))));
    const countrySelect = (val, on, includeDead = true) => {
      const s = h('select', { style: { width: '100%' }, onchange: e => on(e.target.value || null) }, h('option', { value: '' }, '— choose a country —'),
        st.tags.filter(t => includeDead || C(t).alive).sort((a, x) => (C(x).alive - C(a).alive) || C(a).name.localeCompare(C(x).name)).map(t => { const o = h('option', { value: t }, `${C(t).name}${C(t).alive ? '' : ' (releasable)'}`); if (t === val) o.selected = true; return o; }));
      return s;
    };
    if (this.tab === 'paint') {
      b.append(h('p', { class: 'muted' }, 'Choose a country, then click or drag across the globe to paint provinces. Right-drag rotates the globe. Alt-click (or 🎯) picks the country under the cursor.'));
      b.append(h('div', { class: 'row' }, countrySelect(this.target, t => { this.target = t; this.erase = false; this.updatePaint(); this.render(); }), h('button', { class: 'btn small', tip: 'Pick from map', onclick: () => { this.pick = true; app.flash('Click a province to pick its country.'); } }, '🎯')));
      if (this.target) b.append(h('div', { class: 'row', style: { margin: '6px 0' } }, flagEl(C(this.target)), h('b', null, C(this.target).name)));
      b.append(h('div', { class: 'row wrap', style: { margin: '6px 0' } },
        h('button', { class: 'btn small' + (this.brush === 1 ? ' on' : ''), onclick: () => { this.brush = 1; this.render(); } }, 'Single province'),
        h('button', { class: 'btn small' + (this.brush > 1 ? ' on' : ''), onclick: () => { this.brush = 2; this.render(); } }, 'Large brush'),
        h('button', { class: 'btn small' + (this.erase ? ' on' : ''), tip: 'Make provinces unclaimed', onclick: () => { this.erase = !this.erase; this.updatePaint(); this.render(); } }, '🧽 Erase'),
        h('label', { class: 'row' }, (() => { const c = h('input', { type: 'checkbox' }); c.checked = !!this.giveCores; c.onchange = () => this.giveCores = c.checked; return c; })(), 'Also give cores')));
    }
    if (this.tab === 'country') {
      b.append(h('h3', null, 'Create a new country'));
      const name = h('input', { type: 'text', placeholder: 'Name, e.g. Republic of Atlantis', style: { width: '100%' } });
      const adj = h('input', { type: 'text', placeholder: 'Adjective, e.g. Atlantean', style: { width: '100%', marginTop: '4px' } });
      const color = h('input', { type: 'color', value: rgbToHex(hsl(Math.random() * 360, 0.5, 0.5)) });
      const gov = h('select', null, IDEOLOGIES.map(i => h('option', { value: i }, IDEO_INFO[i].name)));
      let flagData = null;
      const flagIn = h('input', { type: 'file', accept: 'image/*', onchange: async e => { flagData = await readFlag(e.target.files[0]); flagPrev.src = flagData; } });
      const flagPrev = h('img', { class: 'flag big', style: { background: '#222' } });
      b.append(name, adj, h('div', { class: 'row', style: { marginTop: '4px' } }, 'Colour', color, 'Government', gov), h('div', { class: 'row', style: { marginTop: '4px' } }, 'Flag', flagIn, flagPrev));
      b.append(h('button', { class: 'btn primary', style: { marginTop: '6px' }, onclick: () => {
        if (!name.value.trim()) return app.flash('Give the country a name.');
        const tag = 'X' + String(this.seq++).padStart(2, '0') + Math.floor(Math.random() * 90 + 10);
        const c = makeCountry(tag, { name: name.value.trim(), adj: adj.value.trim() || name.value.trim(), color: hexToRgb(color.value), flag: flagData ? { custom: flagData } : { gen: tag }, custom: true });
        c.baseName = name.value.trim();
        bootstrapCountry(c, null, gov.value); c.name = name.value.trim(); c.capital = -1; initAI(c); c.templates = defaultTemplates(c);
        archive('formation', `${c.name} was founded.`, [tag]);
        this.target = tag; this.tab = 'paint'; this.updatePaint(); this.render();
        app.flash(`${c.name} created — now paint its territory.`);
      } }, '+ Create & start painting'));
      b.append(h('h3', null, 'Edit a country'));
      b.append(h('div', { class: 'muted' }, 'Pick from the list or click the globe.'), countrySelect(this.target, t => { this.target = t; this.render(); }, false));
      const c = this.target && C(this.target);
      if (c) {
        b.append(h('div', { class: 'row', style: { margin: '6px 0' } }, flagEl(c, 'flag big'), h('b', null, c.name)));
        const nm = h('input', { type: 'text', value: c.name, style: { width: '100%' } });
        const col = h('input', { type: 'color', value: rgbToHex(c.color) });
        const g2 = h('select', null, IDEOLOGIES.map(i => { const o = h('option', { value: i }, IDEO_INFO[i].name); if (i === c.gov) o.selected = true; return o; }));
        const fl = h('input', { type: 'file', accept: 'image/*', onchange: async e => { c.flag = { custom: await readFlag(e.target.files[0]) }; clearFlagCache(); this.render(); app.hud?.buildTop(); } });
        const leader = h('input', { type: 'text', value: c.leader?.name || '', style: { width: '100%' } });
        b.append(h('div', { class: 'kv', style: { gridTemplateColumns: '90px 1fr' } }, h('span', null, 'Name'), nm, h('span', null, 'Leader'), leader, h('span', null, 'Colour'), col, h('span', null, 'Government'), g2, h('span', null, 'Flag image'), fl));
        b.append(h('div', { class: 'row wrap', style: { marginTop: '6px' } },
          h('button', { class: 'btn small primary', onclick: () => { c.name = nm.value; c.color = hexToRgb(col.value); c.leader.name = leader.value; if (g2.value !== c.gov) changeGovernment(c, g2.value, 'reform'); c.name = nm.value; clearFlagCache(); app.mapView.invalidateAll(); app.hud?.buildTop(); app.flash('Country updated.'); this.render(); } }, 'Apply'),
          h('button', { class: 'btn small', onclick: () => app.switchPlayer(c.tag) }, '▶ Play as this country'),
          h('button', { class: 'btn small', onclick: () => { c.pop && (c.treasury += c.gdp * 0.1); app.flash('Treasury +10% of GDP'); } }, '+ Money'),
          h('button', { class: 'btn small', onclick: () => { c.manpower += c.pop * 0.01; app.flash('Manpower +1% of population'); } }, '+ Manpower'),
          h('button', { class: 'btn small', onclick: () => { c.stab = Math.min(1, c.stab + 0.2); } }, '+ Stability'),
          h('button', { class: 'btn small danger', onclick: () => app.dialogs.confirm(`Dissolve ${c.name}? Its provinces become unclaimed.`, () => { for (const p of owned(c.tag)) setOwner(p, null, { cause: 'editor' }); killCountry(c.tag, `${c.name} was dissolved.`); this.target = null; this.render(); }) }, 'Dissolve')));
      }
    }
    if (this.tab === 'split') {
      b.append(h('h3', null, 'Merge countries'));
      let mA = this.mergeA, mB = this.mergeB;
      b.append(h('div', { class: 'muted' }, 'The first country absorbs the second.'), countrySelect(mA, t => { this.mergeA = t; }, false), countrySelect(mB, t => { this.mergeB = t; }, false),
        h('button', { class: 'btn small primary', style: { marginTop: '4px' }, onclick: () => { if (this.mergeA && this.mergeB && this.mergeA !== this.mergeB) { annexCountry(this.mergeA, this.mergeB, 'annexation'); app.flash('Merged.'); this.render(); } } }, 'Merge'));
      b.append(h('h3', null, 'Divide a country'));
      b.append(h('div', { class: 'muted' }, `Click provinces on the globe to select them (${this.selected.size} selected), then give them to a new or existing country.`));
      b.append(h('div', null, [...this.selected].slice(0, 30).map(p => h('span', { class: 'pill' }, provName(p)))));
      b.append(h('div', { class: 'row wrap', style: { marginTop: '4px' } },
        h('button', { class: 'btn small', onclick: () => { this.selected.clear(); this.render(); } }, 'Clear'),
        h('button', { class: 'btn small primary', onclick: () => app.dialogs.prompt('Name of the new country', '', nm => { if (!nm || !this.selected.size) return; const tag = 'X' + String(this.seq++).padStart(2, '0') + Math.floor(Math.random() * 90 + 10); const from = tagAt(G.state.prov.owner[[...this.selected][0]]); const c = makeCountry(tag, { name: nm, adj: nm, color: hsl(hashStr(nm) % 360, 0.45, 0.5), flag: { gen: tag }, custom: true }); c.baseName = nm; c.alive = false; releaseNation(tag, [...this.selected], { from, how: 'released' }); c.name = nm; this.selected.clear(); this.render(); }) }, 'Make new country'),
        h('button', { class: 'btn small', onclick: () => { if (!this.target) return app.flash('Choose a country in the Countries tab first.'); for (const p of this.selected) setOwner(p, this.target, { cause: 'editor' }); this.selected.clear(); this.render(); } }, `Give to ${this.target ? C(this.target).name : '…'}`)));
    }
    if (this.tab === 'province') {
      const p = this.prov ?? app.mapView.selProv;
      if (p == null || p < 0) b.append(h('p', { class: 'muted' }, 'Click a province on the globe.'));
      else {
        const pr = st.prov, W = G.world.provinces[p];
        b.append(h('h3', null, provName(p)));
        const nm = h('input', { type: 'text', value: provName(p), style: { width: '100%' } });
        b.append(h('div', { class: 'row' }, nm, h('button', { class: 'btn small', onclick: () => { pr.names[p] = nm.value; app.flash('Province renamed.'); this.render(); } }, 'Rename')));
        W.cities.slice(0, 4).forEach((ci, i) => { const ci2 = h('input', { type: 'text', value: pr.cityNames[p + ':' + i] || ci.name, style: { flex: 1 } }); b.append(h('div', { class: 'row', style: { marginTop: '3px' } }, ci2, h('button', { class: 'btn small', onclick: () => { pr.cityNames[p + ':' + i] = ci2.value; app.flash('City renamed.'); } }, 'Rename city'))); });
        const popIn = h('input', { type: 'number', value: Math.round(pr.pop[p]), style: { width: '140px' } });
        b.append(h('div', { class: 'row', style: { marginTop: '6px' } }, 'Population', popIn, h('button', { class: 'btn small', onclick: () => { pr.pop[p] = Math.max(100, +popIn.value || 100); app.flash('Population set.'); } }, 'Set')));
        b.append(h('h4', null, 'Buildings'));
        for (const t of BUILD_ORDER) b.append(h('div', { class: 'row' }, h('span', { class: 'grow' }, `${BUILDINGS[t].icon} ${BUILDINGS[t].name}`), h('button', { class: 'btn small', onclick: () => { pr[t][p] = Math.max(0, pr[t][p] - 1); this.render(); } }, '−'), h('b', { style: { width: '24px', textAlign: 'center' } }, pr[t][p]), h('button', { class: 'btn small', onclick: () => { pr[t][p] = Math.min(BUILDINGS[t].max || 40, pr[t][p] + 1); this.render(); } }, '+')));
        b.append(h('h4', null, 'Resources'));
        RESOURCES.forEach((r, i) => { const k = p * RESOURCES.length + i; b.append(h('div', { class: 'row' }, h('span', { class: 'grow' }, `${RES_INFO[r].icon} ${RES_INFO[r].name}`), h('button', { class: 'btn small', onclick: () => { pr.res[k] = Math.max(0, pr.res[k] - 1); this.render(); } }, '−'), h('b', { style: { width: '34px', textAlign: 'center' } }, pr.res[k].toFixed(1)), h('button', { class: 'btn small', onclick: () => { pr.res[k] += 1; this.render(); } }, '+'))); });
        b.append(h('h4', null, 'Cores'), h('div', null, (pr.cores[p] || []).map(t => h('span', { class: 'pill' }, C(t)?.baseName || t))));
      }
    }
    if (this.tab === 'diplomacy') {
      b.append(h('p', { class: 'muted' }, 'Select two countries (lists or click the globe twice), then force an agreement.'));
      b.append(countrySelect(this.dipA, t => { this.dipA = t; this.render(); }, false), countrySelect(this.dipB, t => { this.dipB = t; this.render(); }, false));
      const A = this.dipA, B = this.dipB;
      if (A && B && A !== B) {
        const war = G.state.wars.find(w => (w.attackers.includes(A) && w.defenders.includes(B)) || (w.attackers.includes(B) && w.defenders.includes(A)));
        b.append(h('div', { class: 'row wrap', style: { marginTop: '6px' } },
          h('button', { class: 'btn small', onclick: () => { addTreaty('alliance', A, B); this.render(); app.flash('Alliance forced.'); } }, 'Alliance'),
          h('button', { class: 'btn small', onclick: () => { addTreaty('nap', A, B); app.flash('Pact forced.'); } }, 'Non-aggression pact'),
          h('button', { class: 'btn small', onclick: () => { addTreaty('trade', A, B); app.flash('Trade agreement forced.'); } }, 'Trade agreement'),
          h('button', { class: 'btn small', onclick: () => { addTreaty('guarantee', A, B); app.flash(`${C(A).name} guarantees ${C(B).name}.`); } }, 'A guarantees B'),
          h('button', { class: 'btn small', onclick: () => { C(B).overlord = A; C(B).subjectType = 'puppet'; app.flash(`${C(B).name} is now a puppet of ${C(A).name}.`); } }, 'B becomes puppet of A'),
          h('button', { class: 'btn small', onclick: () => { const f = factionOf(A) || createFaction(`${C(A).adj} Alliance`, 'military', A, []); joinFaction(B, f); app.flash(`${C(B).name} joins ${f.name}.`); } }, 'B joins A\'s faction'),
          war ? h('button', { class: 'btn small primary', onclick: () => { endWar(war, null, { by: A, winnerSide: null }); this.render(); } }, 'Make peace') : h('button', { class: 'btn small danger', onclick: () => { removeTreaty('nap', A, B); removeTreaty('alliance', A, B); declareWar(A, B, { goal: { type: 'conquest' } }); this.render(); } }, 'A declares war on B'),
          h('button', { class: 'btn small danger', onclick: () => { annexCountry(A, B); this.render(); } }, 'A annexes B')));
      }
    }
    if (this.tab === 'world') {
      b.append(h('h3', null, 'Who do you play?'));
      b.append(countrySelect(st.player, t => app.switchPlayer(t), false));
      b.append(h('div', { class: 'row wrap', style: { marginTop: '6px' } }, h('button', { class: 'btn small', onclick: () => app.switchPlayer(null) }, '👁 Spectator mode'), h('button', { class: 'btn small', onclick: () => { app.closePanel(); app.setSpeed(3); } }, '▶ Run the simulation')));
      b.append(h('h3', null, 'World'));
      const ten = h('input', { type: 'range', min: 0, max: 1, step: 0.01, value: st.tension });
      ten.oninput = () => st.tension = +ten.value;
      b.append(h('div', { class: 'slider-row' }, h('span', null, 'World tension'), ten, h('span')));
      b.append(h('div', { class: 'row wrap', style: { marginTop: '8px' } }, h('button', { class: 'btn primary', onclick: () => { st.isCustomScenario = true; app.openSaves('save'); } }, '💾 Save as scenario')));
    }
  }
}
async function readFlag(file) {
  if (!file) return null;
  const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(file); });
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  const cv = document.createElement('canvas'); cv.width = 150; cv.height = 100;
  cv.getContext('2d').drawImage(img, 0, 0, 150, 100);
  return cv.toDataURL('image/png');
}
