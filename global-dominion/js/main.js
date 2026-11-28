// Global Dominion — application: boot, menus, scenario & country selection, game loop and UI wiring.
import { loadWorld } from './world.js';
import { Globe } from './render/globe.js';
import { G, C, owned, provName, tagAt, hasUnlock, isAtWar, alive as aliveTags, news } from './game/core.js';
import { createGame } from './game/state.js';
import { tickDay, wireSimEvents } from './game/sim.js';
import { cityPop } from './game/population.js';
import { orderMove, divisionsOf, invalidateStats, orderFleet, militaryStrength } from './game/military.js';
import { MapView, MAP_MODES } from './ui/mapview.js';
import { HUD, PANELS, SPEEDS } from './ui/hud.js';
import { renderPanel } from './ui/panels.js';
import { renderProvince, renderCountry } from './ui/infopanel.js';
import { Dialogs } from './ui/dialogs.js';
import { flagEl, clearFlagCache } from './ui/flags.js';
import { openGallery, openArchive } from './ui/history.js';
import { openStats } from './ui/stats.js';
import { Editor } from './ui/editor.js';
import { Audio } from './audio.js';
import { saveSlot, listSaves, loadSlot, deleteSlot, exportFile, importFile, installState } from './save.js';
import { SCENARIOS, SCENARIO_ORDER } from './data/scenarios.js';
import { IDEO_INFO } from './data/countries.js';
import { UNIQUE_TREES } from './data/focus.js';
import { h, clear, $, fmtMoney, fmtNum, fmtDate, dateOf, clamp, DEG, yearOf } from './util.js';

const DEFAULT_SETTINGS = { pixelRatio: Math.min(2, window.devicePixelRatio || 1), dayNight: true, cityLights: true, atmosphere: true, rivers: true, provinceBorders: true, labels: true, units: true, buildings: true, animations: true, relief: true, pauseOnEvents: true, autosaveMonths: 6, music: 0.35, sfx: 0.5 };

class App {
  constructor() {
    this.speed = 0; this.pauses = new Set(); this.inGame = false; this.ui = { showUnits: true, buildType: 'civ', milTab: 'army' };
    this.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem('gd.settings') || '{}') };
    this.panelId = null; this.infoState = null; this.lastHud = 0; this.lastPanel = 0; this.lastMini = 0; this.acc = 0;
  }
  async boot() {
    const bar = $('#loadingBar'), txt = $('#loadingText');
    try {
      txt.textContent = 'Loading map data…';
      const world = await loadWorld('data/world.json', p => { bar.style.width = (p * 70) + '%'; });
      G.world = world;
      bar.style.width = '75%'; txt.textContent = 'Loading rivers & imagery…';
      const rivers = await fetch('data/rivers.json').then(r => r.json()).catch(() => null);
      this.globe = new Globe($('#globe'), world, rivers, { pixelRatio: this.settings.pixelRatio });
      this.applySettings();
      bar.style.width = '88%'; txt.textContent = 'Building the world…';
      await new Promise(r => setTimeout(r, 20));
      this.mapView = new MapView(this.globe, this);
      this.dialogs = new Dialogs(this);
      this.audio = new Audio(this.settings);
      this.editor = new Editor(this);
      wireSimEvents();
      this.bindBus();
      this.bindInput();
      this.preview('2026');
      bar.style.width = '100%';
      this.showMenu();
      $('#loading').classList.add('hidden');
      this.last = performance.now();
      requestAnimationFrame(t => this.loop(t));
      window.__ready = true; window.__app = this;
    } catch (e) {
      console.error(e);
      txt.textContent = 'Failed to load: ' + e.message + '. Global Dominion must be served over http(s) — open it from the website or a local web server.';
    }
  }
  // ----------------------------------------------------------------------------- game state helpers
  preview(scen) {
    createGame(G.world, scen, { player: null, seed: 1234 });
    this.afterStateChange();
    this.globe.cam.lon = 15; this.globe.cam.lat = 25; this.globe.cam.alt = 2.3;
    this.globe.autoRotate = 2.2;
  }
  afterStateChange() {
    clearFlagCache();
    this.mapView.historyOwners = null;
    this.mapView.selDivs.clear(); this.mapView.selFleet = null; this.mapView.setSelectedProvince(-1);
    this.mapView.setFocusTag(G.state.player);
    this.mapView.invalidateAll();
    this.globe.clearLabels();
    this.updateCities();
  }
  updateCities() {
    const st = G.state;
    let tech = 0, n = 0;
    for (const t of st.tags) { const c = st.countries[t]; if (c.alive) { tech += Object.keys(c.techs).length * c.pop; n += c.pop; } }
    const era = clamp((tech / Math.max(1, n) - 20) / 60, 0, 2.2);
    this.globe.updateCities((p, i) => cityPop(p, i), era);
  }
  hasUnlock(c, w) { return hasUnlock(c, w); }
  invalidateStats(c) { invalidateStats(c); }
  // ----------------------------------------------------------------------------- menus
  showMenu() {
    this.inGame = false; this.speed = 0;
    $('#hud').classList.add('hidden'); $('#menu').classList.remove('hidden'); $('#fullscreen').classList.add('hidden');
    $('#countryPick')?.remove();
    const mb = clear($('#menuButtons'));
    mb.append(
      h('button', { class: 'btn big primary', onclick: () => this.newGame() }, 'New Game'),
      h('button', { class: 'btn big', onclick: () => this.openSaves('load') }, 'Load Game'),
      h('button', { class: 'btn big', onclick: () => this.customScenario() }, 'Custom Scenario'),
      h('button', { class: 'btn big', onclick: () => this.openSettings() }, 'Settings'),
      h('button', { class: 'btn big', onclick: () => this.howToPlay() }, 'How to Play'));
    this.globe.autoRotate = 2.2;
    this.audio?.play('menu');
  }
  newGame() {
    this.dialogs.modal(async (b, close) => {
      b.append(h('h2', null, 'Choose a Scenario'));
      const grid = h('div', { class: 'scenario-grid' });
      for (const id of SCENARIO_ORDER) {
        const s = SCENARIOS[id];
        grid.append(h('div', { class: 'scenario', onclick: () => { close(); this.pickCountry(id); } }, h('div', { class: 'yr' }, s.short), h('div', { class: 'nm' }, s.name.split('—')[1] || s.name), h('p', null, s.desc)));
      }
      grid.append(h('div', { class: 'scenario', onclick: () => { close(); this.customScenario(); } }, h('div', { class: 'yr' }, '✏'), h('div', { class: 'nm' }, 'Custom Scenario'), h('p', null, 'Start from any era, then draw borders, create nations, set alliances and wars in the world editor.')));
      b.append(grid);
      const saves = (await listSaves()).filter(m => m.isScenario);
      if (saves.length) {
        b.append(h('h3', null, 'Your custom scenarios'));
        for (const m of saves) b.append(h('div', { class: 'listrow click', onclick: async () => { close(); const st = await loadSlot(m.slot); installState(st); this.afterStateChange(); this.pickCountry(null, true); } }, h('span', { class: 'grow' }, m.name), h('span', { class: 'muted' }, m.date)));
      }
      b.append(h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, h('button', { class: 'btn', onclick: close }, 'Back')));
    });
  }
  pickCountry(scenId, keepState = false) {
    if (!keepState) { createGame(G.world, scenId, { player: null }); this.afterStateChange(); }
    const st = G.state;
    this.globe.autoRotate = 0;
    $('#menu').classList.add('hidden');
    this.pickMode = true; this.pickTag = null;
    const panel = h('div', { id: 'countryPick' });
    const body = h('div', { class: 'cp-body' });
    panel.append(h('div', { class: 'panel-head' }, h('span', null, st.scenarioName), h('button', { class: 'x', onclick: () => { panel.remove(); this.pickMode = false; this.preview('2026'); this.showMenu(); } }, '✕')), body);
    document.body.append(panel);
    const sandbox = h('input', { type: 'checkbox' });
    const render = () => {
      clear(body);
      body.append(h('div', { class: 'muted' }, 'Click any country on the globe, or pick a great power:'));
      const majors = st.tags.filter(t => C(t).alive).sort((a, b) => C(b).gdp - C(a).gdp).slice(0, 12);
      body.append(h('div', { class: 'majors', style: { margin: '8px 0' } }, majors.map(t => h('div', { class: 'listrow click' + (this.pickTag === t ? ' sel' : ''), onclick: () => this.pickSelect(t, render) }, flagEl(C(t), 'flag small'), h('span', null, C(t).name)))));
      if (this.pickTag) {
        const c = C(this.pickTag);
        const rank = st.tags.filter(t => C(t).alive).sort((a, b) => C(b).gdp - C(a).gdp).indexOf(c.tag) + 1;
        const diff = rank <= 7 ? 'Great power — easier' : rank <= 30 ? 'Regional power — moderate' : 'Minor nation — challenging';
        body.append(h('div', { class: 'card' }, h('div', { class: 'row' }, flagEl(c, 'flag big'), h('div', null, h('div', { style: { fontFamily: 'var(--title)', fontSize: '18px', color: 'var(--gold2)' } }, c.name), h('div', { class: 'muted' }, `${IDEO_INFO[c.gov].icon} ${IDEO_INFO[c.gov].name} · ${c.leader.name}`))),
          h('div', { class: 'kv', style: { marginTop: '6px' } }, h('span', null, 'Population'), h('span', null, fmtNum(c.pop)), h('span', null, 'GDP'), h('span', null, fmtMoney(c.gdp)), h('span', null, 'Factories'), h('span', null, `${Math.round(c.civ)} civilian / ${Math.round(c.mil)} military`),
            h('span', null, 'Divisions'), h('span', null, divisionsOf(c.tag).length), h('span', null, 'Provinces'), h('span', null, owned(c.tag).length), h('span', null, 'Focus tree'), h('span', null, c.focusTree ? 'Unique' : 'Generic'),
            h('span', null, 'Wars'), h('span', null, isAtWar(c.tag) ? 'At war!' : 'Peace'), h('span', null, 'Difficulty'), h('span', null, diff))));
      }
      body.append(h('label', { class: 'row', style: { margin: '8px 0' }, tip: 'Sandbox mode unlocks the world editor and lets you switch countries at any time.' }, sandbox, 'Sandbox mode (world editor, switch countries)'));
      body.append(h('div', { class: 'row wrap' },
        h('button', { class: 'btn big primary', disabled: !this.pickTag, onclick: () => this.startGame(this.pickTag, { sandbox: sandbox.checked }) }, this.pickTag ? `Play as ${C(this.pickTag).name}` : 'Select a country'),
        h('button', { class: 'btn', tip: 'Watch the AI nations develop on their own', onclick: () => this.startGame(null, { sandbox: true }) }, '👁 Spectate')));
    };
    this.pickRender = render;
    render();
    this.globe.flyTo(10, 40, 1.9);
  }
  pickSelect(tag, render) {
    this.pickTag = tag;
    this.mapView.setFocusTag(tag);
    const c = C(tag);
    if (c.capital >= 0) this.globe.flyTo(G.world.provinces[c.capital].lon, G.world.provinces[c.capital].lat, Math.max(0.9, Math.min(2, Math.sqrt((c.area || 1e5) / 1e6) * 1.2)));
    render();
  }
  customScenario() {
    this.dialogs.modal((b, close) => {
      b.append(h('h2', null, 'Custom Scenario'), h('p', { class: 'muted' }, 'Choose the world to start from. You will enter the world editor: paint borders, create countries, upload flags, set governments, alliances and wars. Then pick a country to play or save it as a scenario.'));
      for (const id of SCENARIO_ORDER) b.append(h('div', { class: 'listrow click', onclick: () => { close(); createGame(G.world, id, { player: null, sandbox: true }); G.state.sandbox = true; G.state.isCustomScenario = true; G.state.scenarioName = 'Custom: ' + SCENARIOS[id].name; this.afterStateChange(); this.startGame(null, { sandbox: true, editor: true }); } }, h('b', { class: 'grow' }, SCENARIOS[id].name)));
      b.append(h('div', { class: 'row', style: { justifyContent: 'flex-end' } }, h('button', { class: 'btn', onclick: close }, 'Back')));
    });
  }
  startGame(tag, opts = {}) {
    const st = G.state;
    $('#countryPick')?.remove(); this.pickMode = false;
    st.player = tag; st.spectator = !tag; st.sandbox = !!opts.sandbox || st.sandbox;
    $('#menu').classList.add('hidden'); $('#hud').classList.remove('hidden');
    if (!this.hud) this.hud = new HUD(this);
    this.hud.buildTop();
    document.querySelectorAll('.editor-btn').forEach(b => b.classList.toggle('hidden', !st.sandbox));
    this.inGame = true; this.globe.autoRotate = 0;
    this.setSpeed(0);
    this.mapView.setFocusTag(tag);
    this.setMapMode('political');
    clear($('#newsticker'));
    const c = tag && C(tag);
    if (c?.capital >= 0) this.globe.flyTo(G.world.provinces[c.capital].lon, G.world.provinces[c.capital].lat, 1.1);
    news(tag ? `You lead ${c.name}. ${fmtDate(st.day)}.` : 'Spectator mode: the nations of the world act on their own.', { type: 'info' });
    this.audio?.play(isAtWar(tag) ? 'war' : 'peace');
    if (opts.editor) this.editor.open();
    this.lastAutosave = st.day;
    this.closePanel();
  }
  switchPlayer(tag) {
    const st = G.state;
    st.player = tag; st.spectator = !tag;
    this.mapView.setFocusTag(tag); this.hud.buildTop(); this.refreshAll();
    this.flash(tag ? `You now control ${C(tag).name}.` : 'Spectator mode.');
  }
  // ----------------------------------------------------------------------------- loop
  loop(t) {
    const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t;
    const st = G.state;
    if (this.inGame && st && this.speed > 0 && !this.pauses.size) {
      this.acc += dt * SPEEDS[this.speed];
      const t0 = performance.now();
      let n = 0;
      while (this.acc >= 1 && performance.now() - t0 < 28) { tickDay(); this.acc -= 1; n++; }
      if (this.acc > 2) this.acc = 2;
      if (n) this.afterTicks();
    }
    this.updateSun(dt);
    this.mapView.update();
    this.globe.frame(dt);
    if (this.inGame && this.hud) {
      if (t - this.lastHud > 250) { this.hud.updateTop(); this.lastHud = t; }
      if (t - this.lastMini > 700) { this.mapView.drawMinimap($('#minimap')); this.lastMini = t; }
      if (this.panelId && t - this.lastPanel > 1600 && this.speed > 0 && !this.panelBusy()) { this.refreshPanel(); this.lastPanel = t; }
    }
    requestAnimationFrame(tt => this.loop(tt));
  }
  afterTicks() {
    const st = G.state;
    if (st.pendingEvents.some(e => !e.shown)) this.dialogs.showQueuedEvents();
    if (this.settings.autosaveMonths > 0 && st.day - (this.lastAutosave || st.day) > this.settings.autosaveMonths * 30.4) { this.lastAutosave = st.day; this.autosave(); }
    if (st.player && !C(st.player)?.alive && !this.gameOverShown) this.gameOver();
  }
  updateSun(dt) {
    const st = G.state; if (!st) return;
    const { y, m, d } = dateOf(st.day);
    const doy = (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5;
    const decl = 23.44 * Math.sin(2 * Math.PI * (doy - 81) / 365) * DEG;
    this.sunLon = ((this.sunLon ?? 20) - dt * 3.2) % 360;
    const lon = this.sunLon * DEG;
    this.globe.sun.set(Math.cos(decl) * Math.cos(lon), Math.sin(decl), -Math.cos(decl) * Math.sin(lon)).normalize();
  }
  setSpeed(i) { this.speed = i; if (i > 0) this.pauses.delete('user'); this.hud?.updateTop(); }
  togglePause() { if (this.speed === 0) this.setSpeed(this.prevSpeed || 1); else { this.prevSpeed = this.speed; this.setSpeed(0); } }
  pauseFor(r) { this.pauses.add(r); }
  resumeFrom(r) { this.pauses.delete(r); }
  panelBusy() { const p = $('#panel'); return p.matches(':hover') && (document.activeElement?.closest?.('#panel') || this.mouseDown); }
  // ----------------------------------------------------------------------------- bus
  bindBus() {
    G.bus.on('territory', e => this.mapView.onTerritory(e));
    G.bus.on('news', item => { if (this.inGame) this.hud?.pushNews(item); });
    G.bus.on('eventQueued', () => { if (this.inGame) this.dialogs.showQueuedEvents(); });
    G.bus.on('playerEvent', e => { if (this.inGame) this.dialogs.systemEvent(e); });
    G.bus.on('peaceConference', ({ war, winner }) => { if (this.inGame) this.dialogs.peaceConference(war, winner); });
    G.bus.on('government', c => { this.mapView.labelDirty.add(c.tag); if (['ideology', 'alliances', 'diplomacy'].includes(this.mapView.mode)) this.mapView.allDirty = true; });
    G.bus.on('countryBorn', c => { this.mapView.labelDirty.add(c.tag); this.mapView.allDirty = true; });
    G.bus.on('countryDied', c => { this.mapView.labelDirty.add(c.tag); });
    G.bus.on('war', w => { if (this.inGame && (w.attackers.includes(G.state.player) || w.defenders.includes(G.state.player))) this.audio?.play('war'); });
    G.bus.on('peace', w => { if (this.inGame && !G.state.wars.some(x => x.attackers.includes(G.state.player) || x.defenders.includes(G.state.player))) this.audio?.play('peace'); });
    G.bus.on('month', () => { if (['economy', 'population', 'infrastructure', 'industry', 'unrest', 'diplomacy', 'alliances'].includes(this.mapView.mode)) this.mapView.allDirty = true; });
    G.bus.on('year', () => { this.updateCities(); this.mapView.allDirty = true; });
    G.bus.on('civilWar', ({ rebel }) => { this.mapView.labelDirty.add(rebel); this.mapView.allDirty = true; });
  }
  // ----------------------------------------------------------------------------- input
  bindInput() {
    const g = this.globe;
    g.on('click', (pid, e) => this.onGlobeClick(pid, e));
    g.on('rightclick', (pid, e) => this.onGlobeRightClick(pid, e));
    g.on('hover', pid => { g.canvas.style.cursor = pid >= 0 ? 'pointer' : 'grab'; });
    document.addEventListener('mousedown', () => this.mouseDown = true); document.addEventListener('mouseup', () => this.mouseDown = false);
    document.addEventListener('keydown', e => {
      if (e.target.matches?.('input, textarea, select')) return;
      if (!this.inGame) return;
      const k = e.key.toLowerCase();
      if (k === ' ') { e.preventDefault(); this.togglePause(); return; }
      if (k === 'escape') { if (!$('#modal').classList.contains('hidden')) return; if (!$('#fullscreen').classList.contains('hidden')) return this.closeFullscreen(); if (this.panelId) return this.closePanel(); if (this.infoState) return this.closeInfo(); this.mapView.selDivs.clear(); this.mapView.selFleet = null; return; }
      if (k >= '0' && k <= '5' && !e.ctrlKey && !e.shiftKey && !e.altKey) { this.setSpeed(+k); return; }
      if (k === '+' || k === '=') { this.setSpeed(Math.min(5, this.speed + 1)); return; }
      if (k === '-') { this.setSpeed(Math.max(0, this.speed - 1)); return; }
      if ((e.shiftKey || e.altKey) && /^Digit\d$/.test(e.code)) { const m = MAP_MODES.find(x => x.key === e.code.slice(5)); if (m) { e.preventDefault(); this.setMapMode(m.id); return; } }
      const p = PANELS.find(x => x.key === k);
      if (p && !e.ctrlKey && !e.metaKey) { p.fs ? this.openFullscreen(p.id) : this.openPanel(p.id); return; }
      if (k === 'arrowup') g.pan(0, 0.05);
      if (k === 'arrowdown') g.pan(0, -0.05); if (k === 'arrowleft') g.pan(-0.05, 0); if (k === 'arrowright') g.pan(0.05, 0);
      if (k === 'pageup') g.zoomBy(0.8); if (k === 'pagedown') g.zoomBy(1.25);
      if (k === 'f5') { e.preventDefault(); this.quickSave(); }
    });
    $('#panelClose').onclick = () => this.closePanel();
    $('#infoClose').onclick = () => this.closeInfo();
    $('#fsClose').onclick = () => this.closeFullscreen();
  }
  onGlobeClick(pid, e) {
    if (this.pickMode) { if (pid >= 0) { const t = tagAt(G.state.prov.owner[pid]); if (t) this.pickSelect(t, this.pickRender); } return; }
    if (!this.inGame) return;
    if (this.editor.active && this.editor.onClick(pid, e)) return;
    const r = this.globe.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const fl = this.mapView.hitFleet(x, y);
    if (fl && G.state.fleets[fl.id]?.tag === G.state.player) { this.selectFleet(fl.id); return; }
    const hit = this.mapView.hitCounter(x, y);
    if (hit) {
      if (hit.tag === G.state.player) { this.selectDivs(hit.ids, e.shiftKey); this.audio?.sfx('click'); return; }
      this.selectProvince(hit.prov); return;
    }
    if (!e.shiftKey) { this.mapView.selDivs.clear(); this.mapView.selFleet = null; }
    this.selectProvince(pid);
  }
  onGlobeRightClick(pid, e) {
    const st = G.state;
    if (!this.inGame) return;
    if (this.editor.active && this.editor.onRightClick?.(pid, e)) return;
    const mv = this.mapView;
    if (mv.selFleet != null) {
      const f = st.fleets[mv.selFleet];
      const r = this.globe.canvas.getBoundingClientRect();
      const ll = this.globe.pickLonLat(e.clientX - r.left, e.clientY - r.top);
      if (f && ll) {
        let best = -1, bd = Infinity;
        for (const z of G.world.seaZones) { const d = Math.hypot((z.lon - ll[0]) * Math.cos(ll[1] * DEG), z.lat - ll[1]); if (d < bd) { bd = d; best = z.id; } }
        if (best >= 0 && orderFleet(f, best)) { this.flash(`${f.name} sails to the ${G.world.seaZones[best].name}.`); this.audio?.sfx('order'); }
      }
      return;
    }
    if (pid < 0 || !mv.selDivs.size) return;
    let ok = 0, fail = 0;
    for (const id of mv.selDivs) { const d = st.divisions[id]; if (!d || d.tag !== st.player) continue; if (orderMove(d, pid)) ok++; else fail++; }
    if (ok) { this.audio?.sfx('order'); this.flash(`${ok} division${ok > 1 ? 's' : ''} ordered to ${provName(pid)}${fail ? ` (${fail} cannot reach it)` : ''}.`); }
    else if (fail) this.flash(`No route to ${provName(pid)} — you may need military access, a war, or naval superiority for a sea crossing.`);
  }
  selectDivs(ids, add = false) {
    const s = this.mapView.selDivs;
    if (!add) s.clear();
    for (const id of ids) s.add(id);
    this.mapView.selFleet = null;
    if (ids.length && this.panelId === 'military') this.refreshPanel();
  }
  selectFleet(id) { this.mapView.selFleet = id; this.mapView.selDivs.clear(); this.flash('Fleet selected — right-click the sea to move it.'); }
  selectProvince(pid, fly) {
    this.mapView.setSelectedProvince(pid);
    if (pid < 0) { this.closeInfo(); return; }
    if (fly) this.flyToProv(pid);
    this.infoState = { type: 'prov', id: pid };
    this.refreshInfo();
    this.audio?.sfx('click');
  }
  showCountry(tag) { this.infoState = { type: 'country', id: tag }; this.mapView.setFocusTag(tag); this.refreshInfo(); }
  refreshInfo() {
    const box = $('#infopanel'), body = clear($('#infoBody'));
    if (!this.infoState) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    if (this.infoState.type === 'prov') { $('#infoTitle').textContent = 'Province'; renderProvince(this, this.infoState.id, body); }
    else { $('#infoTitle').textContent = 'Country'; renderCountry(this, this.infoState.id, body); }
  }
  closeInfo() { this.infoState = null; $('#infopanel').classList.add('hidden'); this.mapView.setSelectedProvince(-1); this.mapView.setFocusTag(G.state?.player); }
  flyToProv(pid, alt) { if (pid >= 0) this.globe.flyTo(G.world.provinces[pid].lon, G.world.provinces[pid].lat, alt ?? Math.min(this.globe.cam.alt, 0.8)); }
  setMapMode(m) { this.mapView.setMode(m); }
  onModeChange(m) { this.hud?.updateMapMode(m, this.mapView.legend()); }
  // ----------------------------------------------------------------------------- panels
  openPanel(id) {
    if (id === 'editor') { this.editor.toggle(); return; }
    if (this.panelId === id) return this.closePanel();
    this.panelId = id;
    const p = PANELS.find(x => x.id === id);
    $('#panelTitle').textContent = p?.name || id;
    $('#panel').classList.remove('hidden');
    $('#panel').classList.toggle('wide', id === 'focus' || id === 'research');
    this.hud?.setActive(id);
    this.refreshPanel();
  }
  closePanel() { this.panelId = null; $('#panel').classList.add('hidden'); this.hud?.setActive(null); if (this.editor.active) this.editor.close(); }
  refreshPanel() {
    if (!this.panelId) return;
    if (this.panelId === 'editor') { this.editor.render(); return; }
    const body = $('#panelBody');
    const scroll = body.scrollTop;
    const ft = body.querySelector('.focustree'); const fts = ft ? [ft.scrollLeft, ft.scrollTop] : null;
    clear(body);
    renderPanel(this, this.panelId, body);
    body.scrollTop = scroll;
    const ft2 = body.querySelector('.focustree'); if (ft2 && fts) { ft2.scrollLeft = fts[0]; ft2.scrollTop = fts[1]; }
  }
  refreshAll() { this.refreshPanel(); this.refreshInfo(); this.hud?.updateTop(); this.mapView.bordersDirty = true; if (this.mapView.mode !== 'political') this.mapView.allDirty = true; }
  openFullscreen(id, opts = {}) {
    const fs = $('#fullscreen');
    fs.classList.remove('hidden'); fs.classList.remove('gallery');
    clear($('#fsBody')); clear($('#fsTools'));
    this.pauseFor('fullscreen');
    if (id === 'gallery') openGallery(this, opts);
    else if (id === 'archive') openArchive(this, opts);
    else if (id === 'stats') openStats(this, opts);
  }
  closeFullscreen() {
    $('#fullscreen').classList.add('hidden');
    this.resumeFrom('fullscreen');
    if (this.onFullscreenClose) { this.onFullscreenClose(); this.onFullscreenClose = null; }
  }
  flash(msg) { if (msg) this.hud ? this.hud.toast(msg, 'info') : console.log(msg); }
  // ----------------------------------------------------------------------------- saves & settings
  async autosave() {
    try { const slot = 'autosave' + ((this.autoIdx = ((this.autoIdx || 0) + 1) % 2) + 1); await saveSlot(slot, `Autosave — ${C(G.state.player)?.name || 'Spectator'} — ${fmtDate(G.state.day)}`); } catch (e) { console.warn('autosave failed', e); }
  }
  async quickSave() { await saveSlot('quicksave', 'Quicksave — ' + fmtDate(G.state.day)); this.flash('Game saved (quicksave).'); }
  openSaves(mode) {
    const wasSpeed = this.speed; this.setSpeed(0);
    this.dialogs.modal(async (b, close) => {
      b.append(h('h2', null, mode === 'save' ? 'Save Game' : 'Load Game'));
      if (mode === 'save') {
        const name = h('input', { type: 'text', style: { flex: 1 }, value: `${C(G.state.player)?.name || 'World'} — ${fmtDate(G.state.day)}` });
        const asScen = h('input', { type: 'checkbox' });
        b.append(h('div', { class: 'row' }, name, h('button', { class: 'btn primary', onclick: async () => { G.state.isCustomScenario = asScen.checked; const slot = 'slot-' + Date.now(); await saveSlot(slot, name.value); this.flash('Game saved.'); close(); } }, 'Save new')));
        b.append(h('label', { class: 'row muted' }, asScen, 'Save as a custom scenario (appears under New Game)'));
        b.append(h('div', { class: 'row', style: { marginTop: '6px' } }, h('button', { class: 'btn small', onclick: () => exportFile() }, '⬇ Export save file')));
      } else {
        const fileIn = h('input', { type: 'file', accept: '.gdsave,.json', style: { display: 'none' }, onchange: async e => { const f = e.target.files[0]; if (!f) return; try { const st = await importFile(f); close(); this.loadState(st); } catch (err) { this.flash('Could not read that file.'); } } });
        b.append(h('div', { class: 'row' }, fileIn, h('button', { class: 'btn small', onclick: () => fileIn.click() }, '⬆ Import save file')));
      }
      const list = h('div', { class: 'scroll', style: { maxHeight: '50vh', marginTop: '8px' } });
      b.append(list);
      const saves = await listSaves();
      if (!saves.length) list.append(h('div', { class: 'muted' }, 'No saved games yet.'));
      for (const m of saves) {
        list.append(h('div', { class: 'listrow' }, h('div', { class: 'grow' }, h('div', null, m.name), h('div', { class: 'muted', style: { fontSize: '11px' } }, `${m.scenario} · ${m.date} · ${new Date(m.saved).toLocaleString()} · ${(m.size / 1024 / 1024).toFixed(1)} MB${m.isScenario ? ' · scenario' : ''}`)),
          mode === 'save' ? h('button', { class: 'btn small', onclick: async () => { await saveSlot(m.slot, m.name); this.flash('Saved.'); close(); } }, 'Overwrite') : h('button', { class: 'btn small primary', onclick: async () => { const st = await loadSlot(m.slot); close(); this.loadState(st); } }, 'Load'),
          h('button', { class: 'btn small danger', onclick: async e => { await deleteSlot(m.slot); e.target.closest('.listrow').remove(); } }, '🗑')));
      }
      b.append(h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '8px' } }, h('button', { class: 'btn', onclick: close }, 'Close')));
    }, { onClose: () => { if (this.inGame) this.setSpeed(wasSpeed); } });
  }
  loadState(st) {
    installState(st);
    this.afterStateChange();
    this.gameOverShown = false;
    this.startGame(st.player, { sandbox: st.sandbox });
    this.flash(`Loaded: ${fmtDate(st.day)}.`);
  }
  applySettings() {
    const s = this.settings, g = this.globe;
    Object.assign(g.settings, { dayNight: s.dayNight, cityLights: s.cityLights, atmosphere: s.atmosphere, rivers: s.rivers, provinceBorders: s.provinceBorders, labels: s.labels, buildings: s.buildings, animations: s.animations, relief: s.relief ? 1 : 0 });
    this.ui.showUnits = s.units;
    if (g.opts.pixelRatio !== s.pixelRatio) g.setPixelRatio(s.pixelRatio);
    this.audio?.setVolumes(s.music, s.sfx);
    localStorage.setItem('gd.settings', JSON.stringify(s));
  }
  openSettings() {
    this.dialogs.modal((b, close) => {
      const s = this.settings;
      b.append(h('h2', null, 'Settings'));
      const chk = (k, label, tip) => { const i = h('input', { type: 'checkbox' }); i.checked = !!s[k]; i.onchange = () => { s[k] = i.checked; this.applySettings(); }; return h('label', { class: 'row', tip }, i, label); };
      const rng = (k, label, min, max, step) => { const i = h('input', { type: 'range', min, max, step, value: s[k] }); const v = h('span', { style: { width: '40px' } }, s[k]); i.oninput = () => { s[k] = +i.value; v.textContent = s[k]; this.applySettings(); }; return h('div', { class: 'slider-row' }, h('span', null, label), i, v); };
      b.append(h('h3', null, 'Graphics'));
      const q = h('select', { onchange: e => { s.pixelRatio = +e.target.value; this.applySettings(); } }, [['0.6', 'Low (fast)'], ['1', 'Medium'], ['1.5', 'High'], ['2', 'Ultra']].map(([v, n]) => { const o = h('option', { value: v }, n); if (+v === s.pixelRatio) o.selected = true; return o; }));
      b.append(h('div', { class: 'row' }, 'Resolution quality: ', q));
      b.append(h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' } },
        chk('dayNight', 'Day / night lighting'), chk('cityLights', 'City lights & markers'), chk('atmosphere', 'Atmosphere glow'), chk('rivers', 'Rivers'), chk('provinceBorders', 'Province borders'), chk('labels', 'Country names'),
        chk('units', 'Unit counters'), chk('buildings', '3D city buildings (close zoom)'), chk('animations', 'Territory animations'), chk('relief', 'Terrain relief shading')));
      b.append(h('h3', null, 'Gameplay'));
      b.append(chk('pauseOnEvents', 'Pause when an event needs a decision'));
      b.append(rng('autosaveMonths', 'Autosave (months, 0 = off)', 0, 24, 1));
      b.append(h('h3', null, 'Audio'));
      b.append(rng('music', 'Music volume', 0, 1, 0.05), rng('sfx', 'Effects volume', 0, 1, 0.05));
      b.append(h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '10px' } }, h('button', { class: 'btn primary', onclick: close }, 'Done')));
    });
  }
  gameMenu() {
    const wasSpeed = this.speed; this.setSpeed(0);
    this.dialogs.modal((b, close) => {
      b.append(h('h2', null, 'Game Menu'));
      const col = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px', width: '280px' } });
      col.append(h('button', { class: 'btn', onclick: () => { close(); this.setSpeed(wasSpeed); } }, 'Resume'),
        h('button', { class: 'btn', onclick: () => { close(); this.openSaves('save'); } }, 'Save Game'),
        h('button', { class: 'btn', onclick: () => { close(); this.openSaves('load'); } }, 'Load Game'),
        h('button', { class: 'btn', onclick: () => { close(); this.openSettings(); } }, 'Settings'),
        h('button', { class: 'btn', onclick: () => { close(); this.howToPlay(); } }, 'How to Play'),
        h('button', { class: 'btn', onclick: () => { G.state.sandbox = true; document.querySelectorAll('.editor-btn').forEach(x => x.classList.remove('hidden')); close(); this.flash('Sandbox mode enabled: world editor unlocked.'); } }, 'Enable Sandbox Mode'),
        h('button', { class: 'btn danger', onclick: () => { close(); this.dialogs.confirm('Quit to the main menu? Unsaved progress will be lost.', () => { this.closePanel(); this.closeInfo(); this.preview('2026'); this.showMenu(); }); } }, 'Quit to Main Menu'));
      b.append(col);
    });
  }
  gameOver() {
    this.gameOverShown = true; this.setSpeed(0);
    this.dialogs.modal((b, close) => {
      b.append(h('h2', null, 'Your Nation Has Fallen'), h('p', null, 'Your country no longer exists. History will remember it in the archive.'));
      b.append(h('div', { class: 'row wrap' }, h('button', { class: 'btn', onclick: () => { close(); this.switchPlayer(null); } }, 'Continue as spectator'), h('button', { class: 'btn', onclick: () => { close(); G.state.sandbox = true; this.switchPlayer(null); this.flash('Click a country on the map and use "Play as" to continue.'); } }, 'Choose another country'), h('button', { class: 'btn', onclick: () => { close(); this.openFullscreen('archive', { tag: G.state.player }); } }, 'Read your history')));
    });
  }
  howToPlay() {
    this.dialogs.modal((b, close) => {
      b.innerHTML = `<h2>How to Play</h2>
      <p>Global Dominion is a grand strategy game on a 3D globe. Lead any nation from 1914, 1936, 1939 or 2026 — or a world you design — with no end date.</p>
      <h3>Globe</h3><p>Drag to rotate · mouse wheel / pinch to zoom (towards the cursor) · click a province to inspect it · arrow keys pan · map modes in the bottom right (Shift+number).</p>
      <h3>Time</h3><p>Space pauses · keys 1–5 set the speed · events that need your decision pause the game.</p>
      <h3>Economy</h3><p>Civilian factories build things (Construction, B); military factories make equipment (Production, I). Balance taxes and spending in Economy (E): deficits become debt, debt costs interest, printing money causes inflation. Food, energy and resources matter; trade covers shortages unless you are blockaded or sanctioned.</p>
      <h3>Military</h3><p>Click your unit counters to select divisions (Shift adds), then right-click a province to move or attack. Battles happen in provinces; terrain, forts, generals, supply, equipment and air superiority all count. Coastal moves across the sea need naval superiority. Click a ship icon and right-click the sea to move fleets. When a country loses most of its land it capitulates and a peace conference follows.</p>
      <h3>Politics & Diplomacy</h3><p>Manage parties, laws and reforms (P) — governments can change peacefully, by election, by coup or through civil war. Diplomacy (D) covers relations, alliances, pacts, trade, guarantees, sanctions, puppets, territorial exchanges, organisations and war goals.</p>
      <h3>Focus & Research</h3><p>Pick national focuses (F) and technologies (R) to steer your nation's development.</p>
      <h3>History</h3><p>Every border change is recorded. Open the Territorial History Gallery (H), the World History Archive (A) and Statistics (S) at any time.</p>
      <h3>Sandbox</h3><p>Enable sandbox mode to open the World Editor (X): paint borders, create countries, upload flags, force diplomacy, merge or split nations, switch the country you control, or spectate.</p>`;
      b.append(h('div', { class: 'row', style: { justifyContent: 'flex-end' } }, h('button', { class: 'btn primary', onclick: close }, 'Close')));
    });
  }
}

const app = new App();
app.boot();
export default app;
