'use strict';
// ============================================================
// Game: renderer, lighting, camera, loop, player control,
// reputation / turf, shops & garages, death & respawn.
// ============================================================
G.Game = (function () {
  const U = G.U, In = G.Input;
  const TURF0 = () => ({ 0: 'brass', 1: 'contested', 2: null, 3: null, 4: 'leon', 5: null });
  const Gm = {
    states: ['boot'], started: false, alive: true, money: 0, name: 'Nico', app: null,
    rep: { brass: 0, leon: 0 }, dre: 40, completed: {}, flags: {}, owned: {}, garage: [], garageCap: 1, packages: [], stats: {},
    turf: TURF0(), heatMap: {}, clock: 1260, days: 0, weather: 'clear', weatherT: 150, viewH: 40, cx: 0, cz: 0, yawUser: 0, freeze: false, specials: {},
    night: 0, crouch: false, introPending: false, introWithPlayer: false,
    get state() { return this.states[this.states.length - 1]; },
    pushState(s) { this.states.push(s); },
    popState() { if (this.states.length > 1) this.states.pop(); },
    setState(s) { this.states = [s]; },

    init() {
      const canvas = document.getElementById('game');
      const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      r.setPixelRatio(1); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
      const scene = G.scene = new THREE.Scene();
      scene.background = new THREE.Color(0x1d2a33);
      G.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 1, 1400);
      this.hemi = new THREE.HemisphereLight(0xc8d8ff, 0x5a4a3a, 0.6); scene.add(this.hemi);
      this.amb = new THREE.AmbientLight(0x404858, 0.0); scene.add(this.amb);
      const sun = this.sun = new THREE.DirectionalLight(0xfff2d8, 0.9);
      sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
      const sc = sun.shadow.camera; sc.left = -95; sc.right = 95; sc.top = 95; sc.bottom = -95; sc.near = 1; sc.far = 500;
      sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.02; scene.add(sun); scene.add(sun.target);
      G.charTint = new THREE.Color(1, 1, 1); G.nightF = 0;
      G.FX.init(scene);
      G.world = new G.World(); G.world.generate(); G.world.build(scene); G.Break.init(scene, G.world);
      G.UI.init(); G.UI.buildMapCanvas(); G.Mini.init(); G.Radio.init();
      this.buildStaticMarkers();
      this.buildRain();
      this.buildLights();
      G.player = new G.Character(G.Sprites.random(), { kind: 'player', x: G.icx(6), z: G.icx(6) });
      G.player.ghost = true; G.player.sprite.visible = false; G.player.shadow.visible = false;
      this.app = G.player.app;
      G.space = 'world'; G.simTime = 0; G.camYaw = 0;
      this.bindEvents();
      this.applySettings();
      window.addEventListener('resize', () => { this.resize(); G.Cine && G.Cine.resize(); });
      this.titleT = 0; this.cx = G.icx(6); this.cz = G.icx(6); this.clock = 1290;
      this.setState('splash'); G.UI.splash(true);
      this.last = performance.now(); this.fpsT = 0; this.frames = 0;
      document.getElementById('loading').hidden = true;
      requestAnimationFrame((t) => this.loop(t));
    },
    // ---------- lighting: lamp pool + player headlight ----------
    buildLights() {
      this.lampLights = [];
      for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffc27a, 0, 24, 2); l.position.set(0, 5, 0); G.scene.add(l); this.lampLights.push(l); }
      const h = this.headLight = new THREE.SpotLight(0xfff1c8, 0, 46, 0.55, 0.6, 1.4);
      h.position.set(0, 1.4, 0); G.scene.add(h); G.scene.add(h.target);
      this.lampT = 0;
    },
    updateLights(dt) {
      const hi = G.settings.lights === 'high' && G.space === 'world', n = this.night || 0;
      this.lampT -= dt;
      if (this.lampT <= 0) {
        this.lampT = 0.4;
        if (hi && n > 0.15) {
          const cx = this.cx, cz = this.cz, L = G.world.lamps;
          const near = [];
          for (let i = 0; i < L.length; i++) { if (L[i].dead) continue; const d = (L[i][0] - cx) ** 2 + (L[i][1] - cz) ** 2; if (d < 3600) near.push([d, L[i]]); }
          near.sort((a, b) => a[0] - b[0]);
          this.lampLights.forEach((l, i) => { const q = near[i]; if (q) { l.position.set(q[1][0], 4.6 + G.hAt(q[1][0], q[1][1]), q[1][1]); l.userData.on = 1; } else l.userData.on = 0; });
        } else this.lampLights.forEach((l) => (l.userData.on = 0));
      }
      this.lampLights.forEach((l) => { const tgt = l.userData.on ? n * (1.35 - (this.wet || 0) * 0.4) : 0; l.intensity += (tgt - l.intensity) * Math.min(1, dt * 4); });
      const v = G.player.vehicle, h = this.headLight;
      if (hi && v && n > 0.2 && !v.wrecked) {
        const ca = Math.cos(v.a), sa = Math.sin(v.a), f = v.type.len / 2;
        h.position.set(v.x + ca * f, 1.3 + G.hAt(v.x, v.z), v.z + sa * f); h.target.position.set(v.x + ca * (f + 18), G.hAt(v.x + ca * (f + 18), v.z + sa * (f + 18)), v.z + sa * (f + 18));
        h.intensity = n * 2.6;
      } else h.intensity = 0;
    },
    territoryOwner(d) {
      const t = this.turf[d];
      if (t === 'both') return Math.random() < 0.5 ? 'brass' : 'leon';
      if (t === 'contested') return this.flags.truce ? (Math.random() < 0.5 ? 'brass' : 'leon') : Math.random() < 0.5 ? 'brass' : 'leon';
      return t || null;
    },
    turfLabel(d) {
      const t = this.turf[d];
      if (t === 'brass') return 'Brass Knuckles turf';
      if (t === 'leon') return 'Leones turf';
      if (t === 'both') return 'Shared turf (truce)';
      if (t === 'contested') return 'Contested';
      return '';
    },
    setTurf(d, owner) {
      this.turf[d] = owner;
      const nm = G.DISTRICTS[d].name;
      G.UI.msg(owner === 'both' ? nm + ' is shared turf now.' : owner ? nm + ' now belongs to the ' + G.FACTIONS[owner].name + '.' : nm + ' is up for grabs.', owner && owner !== 'both' ? G.FACTIONS[owner].color : '#e8e2c8', 4);
    },
    applySettings() {
      const s = G.settings;
      if (this.renderer) {
        const hiShadow = s.lights === 'high';
        this.renderer.shadowMap.enabled = s.shadows; this.sun.castShadow = s.shadows;
        const ms = hiShadow ? 2048 : 1024;
        if (this.sun.shadow.mapSize.x !== ms) { this.sun.shadow.mapSize.set(ms, ms); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
        G.scene && G.scene.traverse((o) => { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => (m.needsUpdate = true)); } });
      }
      document.getElementById('fps').hidden = !s.showFps;
      document.getElementById('game').style.imageRendering = s.pixel >= 2 ? 'pixelated' : 'auto';
      this.resize();
    },
    resize() {
      if (!this.renderer) return;
      const W = window.innerWidth, H = window.innerHeight;
      if (this.state === 'cine') {
        const pr = Math.min(window.devicePixelRatio || 1, G.settings.lights === 'high' ? 1.5 : 1);
        this.renderer.setPixelRatio(pr); this.renderer.setSize(W, H, false);
      } else {
        const s = G.settings.pixel, dpr = s <= 1 ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
        this.renderer.setPixelRatio(dpr); this.renderer.setSize(Math.max(1, Math.ceil(W / s)), Math.max(1, Math.ceil(H / s)), false);
      }
      this.aspect = W / H;
    },
    onScreen(x, z, m = 1) {
      const v = this._sv || (this._sv = new THREE.Vector3());
      v.set(x, G.hAt(x, z), z).project(G.camera); return Math.abs(v.x) < m && Math.abs(v.y) < m;
    },
    snapCamera() { const t = G.player.vehicle || G.player; this.cx = t.x; this.cz = t.z; },

    // ---------- events ----------
    bindEvents() {
      const E = G.Events, p = () => G.player;
      E.on('runOver', (c, v) => {
        if (v !== p().vehicle || c === p()) return;
        if (c.team === 'player') return;
        G.Police.crime(c.kind === 'cop' ? 'hitCop' : 'hitPed', c.x, c.z);
        if (c.kind === 'gang') { c.hostileT = 40; if (!c.mission) this.addRep(c.faction, -3, true); }
        this.heatAdd(c.x, c.z, 12);
        G.Peds.disturb(c.x, c.z, 18);
      });
      E.on('punched', (c, by) => {
        if (by !== p()) return;
        if (c.kind === 'cop') G.Police.crime('punchCop', c.x, c.z);
        else if (c.kind === 'gang' && !c.mission) { c.hostileT = 40; G.Peds.list.forEach((o) => { if (o.kind === 'gang' && o.faction === c.faction && U.dist(o.x, o.z, c.x, c.z) < 20) o.hostileT = 40; }); G.Police.crime('gang', c.x, c.z); }
        else if ((c.kind === 'ped' || c.kind === 'npc') && c.team !== 'enemy') G.Police.crime('punch', c.x, c.z);
        this.heatAdd(c.x, c.z, 4);
        G.Peds.disturb(c.x, c.z, 14);
      });
      E.on('ko', (c, by) => {
        if (by !== p()) return;
        this.stats.kos = (this.stats.kos || 0) + 1;
        if (c.kind === 'gang' && c.faction && !c.mission) {
          this.addRep(c.faction, -3, true);
          const other = c.faction === 'brass' ? 'leon' : 'brass';
          if (!this.flags.truce) this.addRep(other, 1, true);
        }
      });
      E.on('vehicleHit', (A, B, imp) => {
        const pv = p().vehicle; if (!pv || imp < 4) return;
        const o = A === pv ? B : B === pv ? A : null; if (!o) return;
        const dx = o.x - pv.x, dz = o.z - pv.z, d = Math.hypot(dx, dz) || 1;
        const mine = (pv.vx * dx + pv.vz * dz) / d, theirs = -(o.vx * dx + o.vz * dz) / d;
        if (o.type.police && o.driver && mine > theirs + 2 && (!G.Police.lastRam || G.simTime - G.Police.lastRam > 2)) { G.Police.lastRam = G.simTime; G.Police.crime('ramCop', o.x, o.z); }
        else if (o.driver && o.driver.npc && Math.random() < 0.35) G.UI.bubbleAt(o.x, o.z, U.pick(['HEY!', 'WATCH IT!', 'MY CAR!', 'INSURANCE!', 'LEARN TO DRIVE!']), 1.4);
      });
      E.on('vehicleExplode', (v) => { G.Peds.disturb(v.x, v.z, 28, 6); });
    },
    heatAdd(x, z, n) { const d = G.world.districtAt(x, z); this.heatMap[d] = Math.min(100, (this.heatMap[d] || 0) + n); },
    heat(d) { return this.heatMap[d] || 0; },
    fame() { const m = Object.keys(this.completed).length; return Math.min(100, m * 7 + Math.max(this.rep.brass || 0, this.rep.leon || 0) * 0.4 + (this.flags.fcChamp ? 15 : 0)); },

    // ---------- reputation ----------
    addRep(f, d, quiet) {
      if (!this.rep[f] && this.rep[f] !== 0) return;
      const before = this.rep[f];
      this.rep[f] = U.clamp(Math.round(before + d), -100, 100);
      if (!quiet && d) G.UI.msg(G.FACTIONS[f].short + ' respect ' + (d > 0 ? '+' : '') + d, G.FACTIONS[f].color, 2.2);
      const cross = (t) => (before < t) !== (this.rep[f] < t);
      if (cross(-30)) G.UI.msg(this.rep[f] < -30 ? 'The ' + G.FACTIONS[f].name + ' want you gone. Watch yourself on their turf.' : 'The ' + G.FACTIONS[f].name + ' cooled off on you.', G.FACTIONS[f].color, 4);
      if (cross(40) && this.rep[f] >= 40) G.UI.msg('The ' + G.FACTIONS[f].name + ' have your back now. Members will jump in for you.', G.FACTIONS[f].color, 4);
    },
    repChange(f, d, quiet) { this.addRep(f, d, quiet); },
    applyStats() { const p = G.player, S = this.stats; p.power = S.power || 1; p.maxStamina = S.stam || 100; p.stamina = Math.min(p.stamina, p.maxStamina); },
    train() { G.Side.train(); },
    inFight() {
      const p = G.player; if (!this.started) return false;
      const list = G.space === 'world' ? G.Peds.list : (G.Interiors.chars || []);
      for (const c of list) {
        if (c.removed || c.down > 0 || c.team === 'player') continue;
        if (c.lockOn === p) return true;
        if (c.team === 'enemy' && U.dist2(c.x, c.z, p.x, p.z) < 400) return true;
      }
      return false;
    },
    forceNight() { if (this.clock > 330 && this.clock < 1230) { this.clock = 1290; G.UI.msg('Later that night...', '#9fb8ff', 3); } },
    diffMul() { const ch = G.Missions.defs.filter((d) => d.story && this.completed[d.id]).length; return 0.75 + Math.min(0.3, ch * 0.03); },
    combatTokens() { return this.completed.S5 ? 2 : 1; },

    // ---------- lifecycle ----------
    resetWorld() {
      G.Break.reset();
      G.Missions.reset();
      if (G.Cast && G.Cast.clear) G.Cast.clear();
      G.Vehicles.clear(); G.Peds.clear(); G.Police.clear(true); G.Police.wanted = 0;
      G.Interiors.dispose(); G.space = 'world';
      G.FX.clear(); G.UI.clearBubbles();
      G.world.spots.forEach((s) => { s.vehicle = null; s.cool = 0; });
      this.specials = {}; this.freeze = false; this.crouch = false; this.heatMap = {};
      const p = G.player;
      p.grid = G.world.grid; p.space = 'world'; p.vehicle = null; p.down = 0; p.lockOn = null; p.atk = null; p.crouch = false;
      G.Nav.cache = {};
    },
    newGame(name, app) {
      this.resetWorld();
      this.name = name; this.app = Object.assign({}, app);
      this.money = 300; this.rep = { brass: 0, leon: 0 }; this.dre = 40; this.completed = {}; this.flags = { robbed: {}, sold: {} }; this.owned = { rosewood: true };
      this.garage = []; this.garageCap = 1; this.packages = []; this.stats = { power: 1, stam: 100 }; this.turf = TURF0();
      this.clock = 1260; this.days = 0; this.weather = 'clear'; this.weatherT = 260;
      this.packageSprites.forEach((s) => (s.visible = true));
      this.begin();
      const s = G.world.locs.start, c = G.world.locs.startCar;
      G.player.place(s.x, s.z); G.player.face = Math.PI / 2;
      const car = new G.Vehicle('sedan', '#6a5a4a', c.x, c.z, 0); car.owned = true; car.persist = true; car.parked = true; car.locked = false; car.damage(18);
      this.snapCamera();
      // the intro plays with the player's own character in it; chapter one starts right after
      this.introPending = true; this.introWithPlayer = true;
      const after = () => {
        this.introPending = false; this.introWithPlayer = false; G.settings.introSeen = true; G.saveSettings();
        G.UI.msg('Welcome to New Carlington, ' + name + '.', '#3fd16a', 4);
        G.UI.msg(G.Touch && G.Touch.enabled ? 'Your phone is about to ring...' : 'Tip: M opens the map, ESC pauses. Your phone is about to ring...', '#cfd6d8', 5);
      };
      if (G.Cine && G.Cine.has('intro')) G.Cine.play('intro', after); else after();
    },
    begin() {
      this.started = true; this.alive = true;
      const p = G.player;
      p.ghost = false; p.sprite.visible = true; p.shadow.visible = true; p.setApp(this.app);
      p.health = 100; p.maxHealth = 100; this.applyStats(); p.stamina = p.maxStamina;
      this.setState('play'); G.UI.screen(null); G.UI.splash(false);
      document.getElementById('hud').hidden = false;
      G.Radio.stop(); G.Score.stop(0.5);
      this.lastDistrict = -1;
    },
    loadState(d) {
      this.resetWorld();
      this.name = d.name; this.app = d.app; this.money = d.money; this.rep = Object.assign({ brass: 0, leon: 0 }, d.rep || {}); this.dre = d.dre != null ? d.dre : 40;
      this.completed = d.completed || {}; this.flags = d.flags || {};
      this.flags.robbed = this.flags.robbed || {}; this.flags.sold = this.flags.sold || {};
      this.owned = d.owned || { rosewood: true }; this.garage = d.garage || []; this.garageCap = d.garageCap || 1; this.packages = d.packages || [];
      this.clock = d.clock != null ? d.clock : 600; this.days = d.days || 0; this.turf = Object.assign(TURF0(), d.turf || {}); this.stats = Object.assign({ power: 1, stam: 100 }, d.stats || {});
      this.weather = d.weather || 'clear';
      this.packageSprites.forEach((s) => { s.visible = !this.packages.includes(s.userData.id); });
      this.introPending = false; this.introWithPlayer = false;
      this.begin();
      G.player.health = d.health || 100;
      G.player.place(d.pos.x, d.pos.z);
      if (d.veh && G.VTYPES[d.veh.type]) { const v = new G.Vehicle(d.veh.type, d.veh.color, d.pos.x, d.pos.z, d.pos.a || 0); v.health = d.veh.health; v.damage(0.0001); v.owned = true; if (d.veh.neon) v.setNeon(d.veh.neon); if (d.veh.tune) v.setTune(d.veh.tune); G.player.enterVehicle(v); }
      this.snapCamera();
      G.UI.msg('Welcome back, ' + this.name + '.', '#3fd16a', 3);
      G.UI.objective('');
    },
    toTitle() {
      this.resetWorld(); this.started = false;
      G.player.ghost = true; G.player.sprite.visible = false; G.player.shadow.visible = false;
      document.getElementById('hud').hidden = true;
      this.setState('title'); G.UI.screen('scr-title');
      G.Radio.stop(); G.Score.play('menu');
    },
    startFromSplash() {
      G.Audio.init(); G.Audio.setVolumes && G.Audio.setVolumes();
      G.UI.splash(false); this.setState('title'); G.UI.screen('scr-title');
      G.Score.play('menu'); G.Audio.play('select');
    },
    watchIntro() { if (G.Cine && G.Cine.has('intro')) { G.UI.screen(null); G.Cine.play('intro', () => { if (this.state === 'title') G.UI.screen('scr-title'); if (!this.started) G.Score.play('menu'); }); } },
    pause() { if (this.state !== 'play') return; this.pushState('pause'); G.UI.screen('scr-pause'); G.Audio.engine(false, 0, 0); G.Audio.screech(0); G.Audio.siren(0); G.Audio.horn(false); G.UI.pauseInfo(); },
    resume() { G.UI.screen(null); while (this.state !== 'play' && this.states.length > 1) this.popState(); },
    addMoney(n) { this.money = Math.max(0, Math.round(this.money + n)); if (n > 0) { G.UI.msg('+' + U.money(n), '#9aff5a', 1.8); } },
    day() { return this.days + this.clock / 1440; },
    percent() {
      const ids = G.Missions.defs.map((d) => d.id), m = ids.filter((k) => this.completed[k]).length;
      const own = Object.keys(this.owned).length - 1;
      return Math.round(m / Math.max(1, ids.length) * 70 + this.packages.length / Math.max(1, G.world.packages.length) * 15 + Math.min(2, own) / 2 * 5 + (this.flags.fcChamp ? 5 : 0) + (this.dre >= 75 ? 5 : 0));
    },
    pedFactor() { const h = this.clock / 60; let f = h < 6 ? 0.35 : h < 8 ? 0.7 : h < 20 ? 1 : h < 23 ? 0.75 : 0.45; if (this.weather === 'rain') f *= 0.6; return f; },
    trafficFactor() { const h = this.clock / 60; return h < 6 ? 0.5 : (h > 7 && h < 9.5) || (h > 16.5 && h < 19) ? 1.25 : h > 22 ? 0.65 : 1; },

    // ---------- death & arrest ----------
    wasted() {
      if (!this.alive || !this.started) return;
      if ((G.Side && G.Side.softKO && G.Side.softKO()) || G.Missions.softKO()) { const p = G.player; p.health = Math.max(p.health, 1); return; }
      this.alive = false; this.deathKind = 'wasted'; this.deathT = 4; G.UI.big('WASTED', '', '#e0312b', 4); G.Audio.play('fail');
      if (G.Missions.active) G.Missions.end(false, 'You were wasted.');
      if (G.Dre.companion) G.Dre.dismiss('Yo, get up! ...I\'ll see you at the hospital. I hate hospitals.');
    },
    busted() {
      if (!this.alive || !this.started) return;
      this.alive = false; this.deathKind = 'busted'; this.deathT = 4; G.UI.big('BUSTED', '', '#5a8aff', 4); G.Audio.play('fail');
      if (G.Missions.active) G.Missions.end(false, 'You were busted.');
      const p = G.player; if (p.vehicle) p.exitVehicle(p.vehicle); p.stop();
      if (G.Dre.companion) G.Dre.dismiss('I ain\'t see NOTHIN\', officer. I\'m just out here.');
    },
    respawn() {
      const p = G.player, w = G.world;
      G.UI.fade(() => {
        if (G.space !== 'world') { G.Interiors.dispose(); G.space = 'world'; p.grid = w.grid; p.space = 'world'; }
        if (p.vehicle) p.exitVehicle(p.vehicle);
        let loc;
        if (this.deathKind === 'wasted') { loc = w.locs.hospital; const fee = Math.min(this.money, 100 + Math.round(this.money * 0.05)); this.money -= fee; G.UI.msg('Hospital bill: -' + U.money(fee), '#ff5a3a', 4); }
        else { loc = [w.locs.police1, w.locs.police2].sort((a, b) => U.dist2(a.x, a.z, p.x, p.z) - U.dist2(b.x, b.z, p.x, p.z))[0]; const fee = Math.min(this.money, Math.round(this.money * 0.1) + 50); this.money -= fee; G.UI.msg('Bail and "fees": -' + U.money(fee), '#5a8aff', 4); }
        G.Police.clear(true); G.Police.wanted = 0;
        p.place(loc.x, loc.z); p.health = 100; p.down = 0; p.lockOn = null; p.stamina = p.maxStamina; this.alive = true; this.snapCamera();
        G.Peds.list.slice().forEach((c) => { if (!c.persist) G.Peds.remove(c); });
      });
    },

    // ---------- interactions ----------
    nearVehicle() {
      const p = G.player; let best = null, bd = 3.4;
      for (const v of G.Vehicles.list) {
        if (U.dist2(v.x, v.z, p.x, p.z) > 64) continue;
        for (const c of v.circles()) { const d = U.dist(c.x, c.z, p.x, p.z) - c.r; if (d < bd) { bd = d; best = v; } }
      }
      return best;
    },
    nearDoor() {
      const p = G.player; let best = null, bd = 2.8;
      for (const d of G.world.doors) { if (d.kind === 'generic') continue; const dd = U.dist(d.x, d.z, p.x, p.z); if (dd < bd) { bd = dd; best = d; } }
      return best;
    },
    interaction() {
      const p = G.player;
      if (p.vehicle || p.down > 0 || !this.alive) return null;
      if (G.space !== 'world') { const it = G.Interiors.nearestInteraction(); return it ? { label: it.label, fn: it.fn } : null; }
      const t = G.Missions.nearTalk && G.Missions.nearTalk(); if (t) return t;
      const d = this.nearDoor();
      if (d) {
        const lab = { hq: 'Enter ' + d.label, restaurant: 'Enter ' + d.label, store: 'Enter ' + d.label, clothes: 'Shop at ' + d.label, warehouse: d.label + ' (locked)', fightclub: 'Knock on the cellar door', church: 'Step inside ' + d.label, factory: d.label, office: d.label, chop: d.label }[d.kind];
        if (d.kind === 'safehouse') return { label: this.owned[d.data.id] ? 'Enter ' + d.label : 'View property: ' + d.label, fn: () => this.useDoor(d) };
        return { label: lab || 'Enter', fn: () => this.useDoor(d) };
      }
      const v = this.nearVehicle();
      if (v) {
        let l = 'Enter ' + v.type.name;
        if (v.wrecked) l = 'Wrecked ' + v.type.name;
        else if (v.driver && v.driver !== p) l = 'Carjack ' + v.type.name;
        else if (v.locked && !v.owned && !v.gift) l = 'Pick the lock (' + v.type.name + ')';
        else if (!v.owned && !v.gift && !v.noCrime) l = 'Steal ' + v.type.name;
        return { label: l, fn: () => this.tryEnter(v) };
      }
      return null;
    },
    useDoor(d) {
      const m = G.Missions.active;
      if (d.kind === 'hq') {
        const f = d.interior === 'gym' ? 'brass' : 'leon';
        if (this.rep[f] <= -30 && !(m && m.def.faction === f)) { G.UI.msg('The door guy shakes his head. "Not you. Not today."', G.FACTIONS[f].color, 3); G.Audio.play('bad'); return; }
        G.Interiors.enter(d); return;
      }
      if (d.kind === 'restaurant' || d.kind === 'store' || d.kind === 'fightclub') {
        if (d.kind === 'fightclub' && !this.flags.cellarFound) { this.flags.cellarFound = 1; G.UI.big('HIDDEN SPOT FOUND', 'The Cellar: underground fights, Wednesday through forever.', '#ff5a3a', 4); }
        G.Interiors.enter(d); return;
      }
      if (d.kind === 'safehouse') { if (this.owned[d.data.id]) G.Interiors.enter(d); else G.UI.openShop('property', d); return; }
      if (d.kind === 'clothes') { G.UI.openShop('clothes'); return; }
      if (d.kind === 'warehouse') {
        if (m && m.def.stealth === d.data.locId) {
          G.Mini.start('keypad', { diff: this.completed.S7 ? 2 : 1 }, (r) => {
            if (r.cancel) return;
            if (!r.ok) G.UI.msg('Wrong code. Somebody heard the beep...', '#ff3a3a', 3);
            G.Interiors.enter(d);
            if (!r.ok) setTimeout(() => { if (G.Interiors.hooks.spotted) G.Interiors.hooks.spotted(); (G.Interiors.chars || []).forEach((c) => { if (c.ai instanceof G.GuardAI) { c.ai.alert = true; c.ai.coneMat && c.ai.coneMat.color.setHex(0xff3a2a); } }); }, 700);
          });
        } else G.UI.msg('Chained shut. Not tonight.', '#cfd6d8');
        return;
      }
      if (d.kind === 'church') {
        const day = Math.floor(this.day());
        if (this.flags.prayed !== day) { this.flags.prayed = day; G.player.health = Math.min(G.player.maxHealth, G.player.health + 30); G.UI.msg('Father Ruiz nods at you. A few quiet minutes help. (+health)', '#e8e0c8', 3); }
        else G.UI.msg('The pews are empty. Candles flicker.', '#e8e0c8', 2.5);
        return;
      }
      if (d.kind === 'office') { G.UI.msg('"Vance Renewal Group. Appointments only." The guard doesn\'t blink.', '#9fd4ff', 3); return; }
      if (d.kind === 'chop') { G.UI.msg('Eastside Auto. A sign says "NO WALK-INS". Somebody\'s grinding metal inside.', '#cfd6d8', 3); return; }
      if (d.kind === 'factory') { G.UI.msg('Boarded up. The smell of old dye and pigeons.', '#cfd6d8', 3); return; }
    },
    tryEnter(v) {
      const p = G.player;
      if (v.wrecked) { G.UI.msg('That one\'s a burnt-out wreck.', '#cfd6d8'); return; }
      if (v.driver && v.driver !== p) {
        if (v.driver.ally || (v.passengers && v.driver === null)) return;
        if (v.speed > 7) { G.UI.msg('Too fast to grab!', '#ffcc33'); return; }
        const saved = v.ai; v.ai = { update() { v.ctl.thr = 0; v.ctl.hb = true; v.ctl.steer = 0; } };
        G.Mini.start('mash', { title: 'CARJACK!', hint: 'MASH E / SPACE TO PULL THEM OUT' }, (r) => {
          if (r.ok && !v.wrecked && v.driver && v.driver !== p) { this.ejectDriver(v); G.Police.crime(v.type.police ? 'copCar' : 'carjack', v.x, v.z); this.take(v, true); }
          else { v.ai = saved; G.UI.msg('The driver fought you off!', '#ff5a3a'); if (saved && saved.cruise) saved.cruise *= 1.5; }
        });
        return;
      }
      if (v.locked && !v.owned && !v.gift) {
        G.Mini.start('lock', { diff: v.lockDiff || (v.type.value > 2000 ? 2 : 1) }, (r) => {
          if (r.ok) { v.locked = false; G.Audio.play('unlock'); this.take(v); }
          else if (!r.cancel) { G.Audio.play('alarm'); G.UI.msg('Car alarm! Someone heard that.', '#ff5a3a'); G.Police.crime('theft', v.x, v.z); G.Peds.disturb(v.x, v.z, 15); }
        });
        return;
      }
      this.take(v);
    },
    ejectDriver(v) {
      const d = v.driver, p = G.player; v.driver = null; v.ai = null;
      if (v.riderSprite) v.setRider(null);
      const ca = Math.cos(v.a), sa = Math.sin(v.a), x = v.x + sa * (v.type.wid / 2 + 1), z = v.z - ca * (v.type.wid / 2 + 1);
      if (d && d.cop) { const c = G.Police.spawnFoot(x, z, null); c.knockDown(1.5, v.x, v.z, 0); return; }
      if (d && d.isChar) { d.vehicle = null; if (G.Peds.list.includes(d)) { d.place(x, z); d.knockDown(1.6, v.x, v.z, 0); return; } }
      const c = G.Peds.add(new G.Character(d && d.app ? d.app : G.Sprites.random(), { x, z }));
      c.knockDown(1.6, v.x, v.z, 0);
      c.ai = new G.PedAI(c, { bx: 0, by: 0, c: 0 }); c.ai.cur = c.ai.nearestNode() || c.ai.cur; c.ai.flee(p.x, p.z, 6);
      G.UI.bubble(c, U.pick(['MY CAR!', 'HEY! THIEF!', 'POLICE!!', 'NOT AGAIN!', 'I JUST GOT IT DETAILED!']), 2);
    },
    take(v, jacked) {
      const p = G.player;
      if (!jacked && !v.owned && !v.gift && !v.noCrime && !v.mission) {
        if (v.type.police) G.Police.crime('copCar', v.x, v.z);
        else G.Police.crime('theft', v.x, v.z);
      }
      if (v.spot) { v.spot.vehicle = null; v.spot = null; }
      p.enterVehicle(v); v.ai = null; v.parked = false; if (!v.owned && !v.mission && !v.gift) v.persist = false;
      if (this.crouch) { this.crouch = false; p.crouch = false; }
      G.Audio.play('door');
      G.UI.msg(v.type.name + (v.owned ? '' : v.gift ? ' (gift)' : ''), '#ffffff', 1.5);
      if (G.Radio.stations[G.Radio.cur].style !== 'off' && !G.Score.name) { G.Radio.start(); G.UI.radio(G.Radio.name()); }
    },
    exitCar() {
      const p = G.player, v = p.vehicle; if (!v) return;
      const sp = v.speed;
      p.exitVehicle(v); v.parked = true; v.ctl.thr = 0; v.ctl.steer = 0; v.ctl.hb = sp < 3;
      if (sp > 10) { p.knockDown(1.0, p.x - v.vx, p.z - v.vz, 6); G.UI.msg('You bailed out!', '#ffcc33'); }
      G.Audio.play('door'); G.Radio.stop(); G.Audio.engine(false, 0, 0); G.Audio.screech(0); G.Audio.horn(false);
    },
    robStore(n) {
      const now = this.day() * 1440;
      const last = this.flags.robbed[n];
      const clerk = G.Interiors.clerk;
      if (last !== undefined && now - last < 360) { if (clerk) G.UI.bubble(clerk, 'We just got robbed! Nothing left!', 2.5); return; }
      if (clerk) G.UI.bubble(clerk, 'W-whoa! Easy!', 1.5);
      G.Mini.start('rob', {}, (r) => {
        this.flags.robbed[n] = now;
        if (r.cancel) return;
        const cash = r.ok ? Math.round((180 + 720 * r.score) / 10) * 10 : 0;
        if (cash) { this.addMoney(cash); G.Audio.play('cash'); G.FX.burst('cash', G.player.x, 1.5, G.player.z, 10, { spread: 2 }); }
        else G.UI.msg('The clerk hit the alarm before you got anything!', '#ff5a3a');
        G.Audio.play('alarm');
        G.Police.crime('robbery', G.player.x, G.player.z);
        if (r.score < 1) G.Police.setMin(3);
        if (clerk) { clerk.sitting = true; G.UI.bubble(clerk, n === 0 ? 'Mr. Kim... remembers faces.' : 'The police are coming!', 2.4); }
        G.UI.msg('The alarm is ringing. Get out and lose the cops!', '#ffcc33', 3);
        const m = G.Missions.active;
        if (n === 0 && !(m && m.def.id === 'S6')) { this.flags.robbedKim = 1; G.Dre.change(-5, 'Robbed Mr. Kim'); }
        G.Events.emit('robbery', n, cash);
      });
    },
    sleep() {
      G.UI.fade(() => {
        const add = ((24 * 60 + 8 * 60) - this.clock) % 1440 || 1440;
        this.clock += add; if (this.clock >= 1440) { this.clock -= 1440; this.days++; }
        G.player.health = 100; G.player.stamina = G.player.maxStamina; G.Police.clear(true); G.Police.wanted = 0;
        G.UI.msg('You slept until 08:00. Health restored.', '#9fd8ff', 3);
        this.pushState('pause'); G.UI.openSlots('save', 'scr-pause');
      });
    },

    // ---------- shops & garages ----------
    shopItems(kind, data) {
      const p = G.player, v = p.vehicle;
      if (kind === 'spray') {
        if (!v) return null;
        const leonShop = data && data.id === 'leonCustoms';
        const f = leonShop ? 'leon' : 'brass';
        if (leonShop && this.rep.leon <= -30) { G.UI.msg('"We don\'t work on your car. Or you. Get out."', G.FACTIONS.leon.color, 3); return null; }
        const disc = this.rep[f] >= 40 ? 0.8 : 1, P = (n) => Math.round(n * disc / 10) * 10;
        const hp = v.health / v.type.hp, rep = P(Math.round((1 - hp) * 450 / 10) * 10 + (hp < 1 ? 40 : 0));
        const cops = G.Police.level > 0 && G.Police.copNear(v.x, v.z, 30);
        const cols = leonShop ? ['#7a1f2b', '#3a1a5a', '#c9a03a', '#0a6a5a', '#121212', '#f2f2f2'] : ['#d81e1e', '#1e6fd8', '#1f8a45', '#f2c12b', '#121212', '#f2f2f2'];
        const names = leonShop ? ['Candy Red', 'Midnight Plum', 'Leon Gold', 'Teal Flake', 'Black', 'Pearl'] : ['Red', 'Blue', 'Brass Green', 'Gold', 'Black', 'White'];
        const neon = ['#3fd16a', '#ff2ad8', '#2affd8', '#3a6aff', '#ff3a3a', '#e0a83a'];
        const rims = [['Steel', '#8a8e94'], ['Chrome', '#e8e8e0'], ['Gold', '#d4a72c'], ['Black', '#1a1a1a']];
        const tu = v.tune;
        const ri = rims.findIndex((r) => r[1] === tu.rims);
        const bike = !!v.type.bike;
        return {
          title: leonShop ? 'CASA LEON CUSTOMS' : 'FRESH COAT CUSTOMS',
          sub: v.type.name + ' - condition ' + Math.round(hp * 100) + '%  -  engine ' + tu.engine + '/3  armor ' + tu.armor + '/3' + (disc < 1 ? '  -  family discount' : '') + (G.Police.level ? '  -  WANTED!' : ''),
          list: [
            { label: 'Repair vehicle', price: hp >= 0.999 ? 0 : rep, note: 'Like new', disabled: hp >= 0.999, fn: () => { v.repair(); G.UI.msg('Repaired!', '#7aff7a'); return true; } },
            { label: 'Respray & new plates (lose the cops)', price: P(250), disabled: cops || !G.Police.level, note: '', fn: () => { v.setColor(U.pick(cols.filter((c) => c !== v.color))); v.repair(); G.Police.clear(false); G.Police.wanted = 0; G.UI.msg('New paint, new plates. The cops lost you.', '#7aff7a', 3); return true; } },
            ...cols.slice(0, 4).map((c, i) => ({ label: 'Paint: ' + names[i], price: P(150), disabled: v.color === c, fn: () => { v.setColor(c); return true; } })),
            { label: 'Engine tune ' + (tu.engine < 3 ? 'stage ' + (tu.engine + 1) : '(maxed)'), price: tu.engine < 3 ? P(700 * (tu.engine + 1)) : 0, disabled: tu.engine >= 3, note: '+6% top speed', fn: () => { v.setTune({ engine: tu.engine + 1 }); G.Audio.play('hydraulic'); return true; } },
            { label: 'Armor plating ' + (tu.armor < 3 ? 'level ' + (tu.armor + 1) : '(maxed)'), price: tu.armor < 3 ? P(600 * (tu.armor + 1)) : 0, disabled: tu.armor >= 3, note: '-15% damage', fn: () => { v.setTune({ armor: tu.armor + 1 }); return true; } },
            { label: 'Rims: ' + rims[(ri + 1) % rims.length][0], price: P(300), disabled: bike && false, fn: () => { v.setTune({ rims: rims[(ri + 1) % rims.length][1] }); return true; } },
            { label: tu.tint ? 'Remove window tint' : 'Window tint', price: P(tu.tint ? 50 : 250), disabled: bike, fn: () => { v.setTune({ tint: tu.tint ? 0 : 1 }); return true; } },
            { label: v.neon ? 'Change neon underglow' : 'Neon underglow', price: P(500), fn: () => { v.setNeon(neon[(neon.indexOf(v.neon) + 1) % neon.length]); return true; } },
            { label: 'Leave', fn: () => false, note: '' },
          ],
        };
      }
      if (kind === 'export') {
        if (!v) return null;
        const wantedType = ['sports', 'limo', 'pickup', 'van', 'truck', 'sedan', 'bike', 'lowrider', 'muscle', 'suv'][this.days % 10];
        const ok = !v.owned && !v.type.police && !v.mission && !v.gift && v.type.value > 0;
        const cd = this.flags.sold[v.typeId] !== undefined && this.day() - this.flags.sold[v.typeId] < 1;
        const val = Math.round(v.type.value * (0.35 + 0.65 * v.health / v.type.hp) * (v.typeId === wantedType ? 1.5 : 1) / 10) * 10;
        return {
          title: 'EASTSIDE SCRAP & EXPORT', sub: 'Today\'s hot list: ' + G.VTYPES[wantedType].name + ' (+50%)',
          list: [
            { label: ok ? (cd ? 'Already bought a ' + v.type.name + ' today' : 'Sell ' + v.type.name + ' for ' + U.money(val)) : 'We don\'t take this one', disabled: !ok || cd, note: '', fn: () => { this.exitCar(); G.Vehicles.remove(v); this.addMoney(val); this.flags.sold[v.typeId] = this.day(); this.stats.sold = (this.stats.sold || 0) + 1; G.Audio.play('cash'); return false; } },
            { label: 'Leave', fn: () => false },
          ],
        };
      }
      if (kind === 'home') {
        const g = data, list = [];
        const stored = this.garage;
        if (v) list.push({ label: stored.length < this.garageCap ? 'Store ' + v.type.name : 'Garage full (' + stored.length + '/' + this.garageCap + ')', disabled: stored.length >= this.garageCap || v.wrecked || v.mission, fn: () => { stored.push({ type: v.typeId, color: v.color, health: v.health, neon: v.neon, tune: Object.assign({}, v.tune) }); this.exitCar(); G.Vehicles.remove(v); G.UI.msg('Vehicle stored.', '#7aff7a'); return false; } });
        stored.forEach((s, i) => list.push({ label: 'Take out: ' + G.VTYPES[s.type].name, disabled: !!v, fn: () => {
          stored.splice(i, 1);
          const nv = new G.Vehicle(s.type, s.color, g.x, g.z, 0); nv.health = s.health; nv.damage(0.0001); nv.owned = true; nv.persist = true;
          if (s.neon) nv.setNeon(s.neon); if (s.tune) nv.setTune(s.tune);
          if (!v) { G.player.place(g.x, g.z); this.take(nv, true); } return false;
        } }));
        if (v && v.health < v.type.hp) list.push({ label: 'Patch it up yourself', price: 60, note: '', fn: () => { v.health = Math.min(v.type.hp, v.health + v.type.hp * 0.35); v.damage(0.0001); return true; } });
        if (this.garageCap < 4) list.push({ label: 'Upgrade garage to ' + (this.garageCap + 1) + ' slots', price: 1500 * this.garageCap, fn: () => { this.garageCap++; G.UI.msg('Garage upgraded!', '#7aff7a'); return true; } });
        list.push({ label: 'Leave', fn: () => false });
        return { title: g.label.toUpperCase(), sub: 'Stored: ' + stored.length + '/' + this.garageCap + ' (garage space is shared between your safehouses)', list };
      }
      if (kind === 'property') {
        const d = data, P = { oldflat: [4000, null], penthouse: [12000, 'S9'] }[d.data.id] || [3000, null];
        const req = P[1] && !this.completed[P[1]];
        return {
          title: d.label.toUpperCase(), sub: 'Safehouse: save point, wardrobe, and garage access.' + (req ? ' Not on the market yet. (Finish more of the story.)' : ''),
          list: [{ label: 'Buy this property', price: P[0], disabled: req, fn: () => { this.owned[d.data.id] = true; G.UI.msg('You bought ' + d.label + '!', '#7aff7a', 3); G.Audio.play('pass'); G.Dre.change(1, 'New crib', true); return false; } }, { label: 'Leave', fn: () => false }],
        };
      }
      return null;
    },

    // ---------- static markers & pickups ----------
    buildStaticMarkers() {
      this.doorMarks = [];
      G.world.doors.forEach((d) => {
        if (d.kind === 'generic' || d.kind === 'factory') return;
        const col = { hq: d.interior === 'gym' ? '#3fd16a' : '#e0a83a', store: '#ffd23f', restaurant: '#ffffff', safehouse: '#7aff7a', clothes: '#ff70a6', warehouse: '#ff5a3a', fightclub: '#ff2a2a', church: '#e8e0c8', office: '#9fd4ff', chop: '#cfd6d8' }[d.kind] || '#fff';
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.arrow(col), transparent: true }));
        s.scale.set(1.6, 1.6, 1); s.position.set(d.x, 3, d.z); G.scene.add(s); this.doorMarks.push(s); s.userData.h = G.hAt(d.x, d.z);
        s.userData.t = Math.random() * 6; s.userData.door = d;
      });
      G.world.garages.forEach((g) => {
        const col = { spray: g.id === 'leonCustoms' ? '#e0a83a' : '#ff8a3a', export: '#3ad13a', home: '#9fd8ff', drop: '#ff5a3a' }[g.kind];
        const m = new THREE.Mesh(new THREE.PlaneGeometry(g.r * 2.2, g.r * 2.2), new THREE.MeshBasicMaterial({ map: G.Tex.ring(col), transparent: true, depthWrite: false }));
        m.rotation.x = -Math.PI / 2; m.position.set(g.x, 0.3 + G.hAt(g.x, g.z), g.z); G.scene.add(m); g.mesh = m;
      });
      // Pooh's lost mixtapes
      const c = G.Tex.canvas(16, 12), x = c.getContext('2d');
      x.fillStyle = '#111'; x.fillRect(0, 1, 16, 10); x.fillStyle = '#3fd16a'; x.fillRect(1, 2, 14, 4); x.fillStyle = '#e8c547'; x.fillRect(1, 6, 14, 1);
      x.fillStyle = '#ddd'; x.fillRect(3, 7, 3, 3); x.fillRect(10, 7, 3, 3); x.fillStyle = '#111'; x.fillRect(4, 8, 1, 1); x.fillRect(11, 8, 1, 1); x.fillStyle = '#fff'; x.fillRect(2, 3, 6, 1);
      const tapeMat = new THREE.SpriteMaterial({ map: G.Tex.tex(c, false) });
      this.packageSprites = G.world.packages.map((pk) => {
        const s = new THREE.Sprite(tapeMat); s.scale.set(1.5, 1.1, 1); s.position.set(pk.x, 1.2, pk.z); s.userData.id = pk.id; s.userData.h = G.hAt(pk.x, pk.z); G.scene.add(s); return s;
      });
    },
    updateWorldBits(dt) {
      const p = G.player, t = p.vehicle || p, w = G.world;
      this.doorMarks.forEach((s) => { s.userData.t += dt; s.position.y = s.userData.h + 3 + Math.sin(s.userData.t * 3) * 0.4; if (s.userData.door.hidden) s.visible = !!this.flags.cellarFound; });
      this.packageSprites.forEach((s) => {
        if (!s.visible) return; s.position.y = s.userData.h + 1.2 + Math.sin(G.simTime * 3 + s.userData.id) * 0.3;
        if (G.space === 'world' && U.dist(s.position.x, s.position.z, t.x, t.z) < (p.vehicle ? 2.8 : 1.8)) {
          s.visible = false; this.packages.push(s.userData.id); this.addMoney(100); G.Audio.play('pickup');
          const n = this.packages.length, N = w.packages.length;
          G.UI.msg('Pooh\'s lost tape ' + n + '/' + N + (n % 5 === 0 ? '  -  bring them to Pooh!' : ''), '#3fd16a', 3);
          if (n === N) G.UI.big('ALL TAPES FOUND', 'Pooh is going to lose his mind.', '#3fd16a');
        }
      });
      // hidden spots announce themselves when you wander close
      const cel = w.locs.cellar;
      if (cel && !this.flags.cellarFound && G.space === 'world' && !p.vehicle && U.dist(cel.x, cel.z, p.x, p.z) < 7) {
        this.flags.cellarFound = 1; G.UI.big('HIDDEN SPOT FOUND', 'Thumping bass under the street... The Cellar.', '#ff5a3a', 4); G.Audio.play('pickup');
      }
      // drive-in garages
      if (p.vehicle && this.alive && G.space === 'world') {
        const m = G.Missions.active;
        for (const g of w.garages) {
          const inside = U.dist(g.x, g.z, t.x, t.z) < g.r;
          if (!inside) { g.used = false; g.stopT = 0; continue; }
          if (g.used || g.kind === 'drop' || (g.kind === 'home' && !this.owned[g.id])) continue;
          if (m && m.def.dropGarage === g.id) continue;
          if (p.vehicle.speed < 1.5) { g.stopT = (g.stopT || 0) + dt; if (g.stopT > 0.4) { g.used = true; G.UI.openShop(g.kind, g); } }
          else G.UI.prompt('Stop inside the marker: ' + g.label);
        }
      }
      // faction rides when you're in good standing
      this.specialT = (this.specialT || 0) - dt;
      if (this.specialT <= 0) {
        this.specialT = 2;
        [['brass', 'brassCar', 'muscle', '#1f8a45'], ['leon', 'leonCar', 'lowrider', '#7a1f2b']].forEach(([f, loc, type, col]) => {
          const L = w.locs[loc]; if (!L || this.rep[f] < 40 || G.space !== 'world') return;
          const cur = this.specials[f];
          if (cur && !cur.removed && !cur.wrecked) return;
          if (U.dist(L.x, L.z, p.x, p.z) > 80 || this.onScreen(L.x, L.z, 1.05)) return;
          if (G.Vehicles.nearest(L.x, L.z, 4)) return;
          const v = new G.Vehicle(type, col, L.x, L.z, Math.PI / 2); v.gift = f; v.locked = false; v.persist = true; v.noCrime = true;
          if (f === 'brass') v.setNeon('#3fd16a'); else v.setTune({ rims: '#d4a72c' });
          this.specials[f] = v;
          if (!this.flags['gift' + f]) { this.flags['gift' + f] = 1; G.UI.msg(G.FACTIONS[f].leader + ' left a ' + v.type.name + ' outside the HQ for you.', G.FACTIONS[f].color, 4); }
        });
      }
      // district popup
      if (G.space === 'world') {
        const d = w.districtAt(t.x, t.z);
        if (d !== this.lastDistrict) {
          this.lastDistrict = d; const tl = this.turfLabel(d);
          G.UI.district(G.DISTRICTS[d].name, tl);
        }
      }
      for (const k in this.heatMap) { this.heatMap[k] = Math.max(0, this.heatMap[k] - dt * 0.25); }
    },

    // ---------- player control ----------
    autoAim() {
      const p = G.player; let best = null, bs = 1e9;
      const list = G.space === 'world' ? G.Peds.list : (G.Interiors.chars || []);
      const fx = Math.cos(p.face), fz = Math.sin(p.face);
      for (const c of list) {
        if (c.removed || c.down > 0 || c.ride || c.vehicle || c.team === 'player') continue;
        const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz); if (d > 4.6) continue;
        const dot = (dx * fx + dz * fz) / (d || 1);
        if (dot < -0.3 && d > 2.8) continue;
        const pri = c.lockOn === p || c.team === 'enemy' || (c.ai && c.ai.hostile && c.ai.hostile()) ? 0 : 2.5;
        const s = d - dot * 1.2 + pri;
        if (s < bs) { bs = s; best = c; }
      }
      if (best) { p.lockOn = best; p.faceTo(best.x, best.z); this.lockT = 2.2; }
    },
    controlPlayer(dt) {
      const p = G.player;
      if (!this.alive) { if (p.vehicle) { p.vehicle.ctl.thr = 0; p.vehicle.ctl.hb = true; } p.stop(); return; }
      if (p.vehicle) {
        const v = p.vehicle, ax = In.axis();
        if (this.freeze) { v.ctl.thr = 0; v.ctl.steer = 0; v.ctl.hb = true; }
        else { v.ctl.thr = -ax.y; v.ctl.steer = ax.x; v.ctl.hb = In.down('Space'); }
        const horn = In.down('KeyH'); G.Audio.horn(horn);
        if (horn && In.hit('KeyH')) G.Peds.disturb(v.x + Math.cos(v.a) * 6, v.z + Math.sin(v.a) * 6, 6, 1);
        if (In.hit('KeyE') && !this.freeze) { this.exitCar(); return; }
        if (In.hit('KeyN')) { G.Score.name ? G.UI.msg('Music is playing for this scene.', '#cfd6d8', 1.5) : G.UI.radio(G.Radio.next()); }
        const fs = Math.abs(v.fwdSpeed());
        G.Audio.engine(!v.wrecked, Math.min(1, fs / v.type.max), Math.abs(v.ctl.thr), v.type.cls);
        let scr = v.slip > 5 ? (v.slip - 5) / 10 : 0; if (v.ctl.hb && fs > 8) scr = Math.max(scr, 0.6);
        if (v.ctl.thr < 0 && v.fwdSpeed() > 12) scr = Math.max(scr, 0.4);
        G.Audio.screech(scr);
        if (scr > 0.4 && Math.random() < dt * 20) G.FX.spawn('dust', v.x - Math.cos(v.a) * v.type.len / 2, 0.3, v.z - Math.sin(v.a) * v.type.len / 2, { spread: 0.6, size: 0.8 });
        p.x = v.x; p.z = v.z; p.face = v.a;
        G.UI.prompt('');
        return;
      }
      if (p.down > 0) { p.stop(); p.blocking = false; G.UI.prompt(''); return; }
      if (this.freeze) { p.stop(); p.blocking = false; return; }
      const ax = In.axis(), cy = G.camYaw;
      if (In.hit('KeyC')) { this.crouch = !this.crouch; G.UI.msg(this.crouch ? 'Sneaking' : 'Standing', '#cfd6d8', 1); }
      p.crouch = this.crouch;
      const run = (In.down('ShiftLeft') || In.down('ShiftRight')) && !this.crouch;
      let mx = 0, mz = 0;
      if (ax.x || ax.y) {
        mx = Math.cos(cy) * ax.x + Math.sin(cy) * ax.y; mz = -Math.sin(cy) * ax.x + Math.cos(cy) * ax.y;
        const mag = Math.min(1, Math.hypot(ax.x, ax.y));
        p.moveDir(mx, mz, (this.crouch ? 2.6 : run ? 8.8 : 5.2) * Math.max(0.45, mag));
      } else p.stop();
      p.sprite.scale.y = this.crouch ? 2.0 : 2.4;
      // combat
      p.blocking = In.down('KeyQ') && !p.atk && p.hitT <= 0 && p.dodgeT <= 0;
      if (In.hit('Space') || In.hit('KeyJ')) { this.autoAim(); p.punch(); }
      if (In.hit('KeyF') || In.hit('KeyK')) { this.autoAim(); p.kick(); }
      if (In.hit('KeyR') || In.hit('KeyL')) { if (p.dodge(mx, mz)) this.crouch = false; else if (p.stamina < 18) G.UI.bubble(p, '*out of breath*', 0.8); }
      // brawler magnet: step in toward the locked target while a swing winds up
      const lk = p.lockOn;
      if (lk && p.atk && !p.atk.done && !lk.removed && lk.down <= 0) {
        const dx = lk.x - p.x, dz = lk.z - p.z, d = Math.hypot(dx, dz);
        if (d > 1.35 && d < 4.8) { const st = Math.min(d - 1.3, 10 * dt); p.x += dx / d * st; p.z += dz / d * st; }
        p.faceTo(lk.x, lk.z);
      }
      if (this.lockT > 0) { this.lockT -= dt; const l = p.lockOn; if (this.lockT <= 0 || !l || l.removed || l.down > 0 || U.dist(l.x, l.z, p.x, p.z) > 6) { p.lockOn = null; this.lockT = 0; } }
      else if (p.lockOn) p.lockOn = null;
      const it = this.interaction();
      G.UI.prompt(it ? 'E: ' + it.label : '');
      if (it && In.hit('KeyE')) { In.consume('KeyE'); it.fn(); }
    },

    // ---------- camera ----------
    updateCamera(dt) {
      const p = G.player, t = p.vehicle || p, s = G.settings;
      let tx = t.x, tz = t.z;
      if (p.vehicle) { tx += U.clamp(p.vehicle.vx * 0.45, -22, 22); tz += U.clamp(p.vehicle.vz * 0.45, -22, 22); }
      const k = 1 - Math.exp(-5 * dt);
      this.cx += (tx - this.cx) * k; this.cz += (tz - this.cz) * k;
      const fight = !p.vehicle && p.lockOn;
      let vh = G.space !== 'world' ? 26 : p.vehicle ? Math.min(86, 52 + p.vehicle.speed * 0.6) : fight ? 32 : 38;
      this.viewH += (vh - this.viewH) * (1 - Math.exp(-2 * dt));
      if (In.down('Comma')) this.yawUser -= dt * 1.6;
      if (In.down('Period')) this.yawUser += dt * 1.6;
      if (In.hit('KeyV')) { s.camMode = s.camMode === 'fixed' ? 'follow' : 'fixed'; G.saveSettings(); G.UI.msg('Camera: ' + (s.camMode === 'fixed' ? 'fixed' : 'follow vehicle'), '#cfd6d8', 1.5); G.UI.buildSettings(); }
      let yaw = this.yawUser;
      if (G.space !== 'world') yaw = 0;
      else if (s.camMode === 'follow' && p.vehicle && p.vehicle.speed > 2) { const v = p.vehicle; const ty = Math.atan2(-Math.cos(v.a), -Math.sin(v.a)); this.followYaw = U.angLerp(this.followYaw === undefined ? ty : this.followYaw, ty, 1 - Math.exp(-1.8 * dt)); yaw = this.followYaw; this.yawUser = yaw; }
      else this.followYaw = yaw;
      G.camYaw = U.angLerp(G.camYaw, yaw, 1 - Math.exp(-8 * dt));
      this.applyCamera();
    },
    applyCamera(tiltOverride) {
      const cam = G.camera, D = 400, tilt = tiltOverride != null ? tiltOverride : G.space !== 'world' ? Math.min(0.4, G.settings.tilt) : G.settings.tilt, yaw = G.camYaw;
      let sx = 0, sz = 0;
      if (G.shake > 0) { sx = U.rand(-1, 1) * G.shake; sz = U.rand(-1, 1) * G.shake; }
      const cx = this.cx + sx, cz = this.cz + sz;
      const tgtH = G.space === 'world' ? G.hAt(this.cx, this.cz) : 0;
      this.camH = this.camH == null || Math.abs(this.camH - tgtH) > 8 ? tgtH : this.camH + (tgtH - this.camH) * 0.08;
      const cy = this.camH;
      cam.position.set(cx + Math.sin(yaw) * D * Math.sin(tilt), cy + D * Math.cos(tilt), cz + Math.cos(yaw) * D * Math.sin(tilt));
      cam.up.set(0, 1, 0); cam.lookAt(cx, cy, cz);
      const h = this.viewH / 2, w = h * this.aspect;
      cam.left = -w; cam.right = w; cam.top = h; cam.bottom = -h; cam.updateProjectionMatrix();
      this.camDir = { x: Math.sin(yaw) * Math.sin(tilt), y: Math.cos(tilt), z: Math.cos(yaw) * Math.sin(tilt) };
      const sd = this.sunDir || { x: -0.4, y: 0.8, z: 0.45 };
      this.sun.position.set(cx + sd.x * 200, cy + sd.y * 200, cz + sd.z * 200); this.sun.target.position.set(cx, cy, cz);
      const ext = Math.max(60, this.viewH * 1.2);
      const sc = this.sun.shadow.camera; if (sc.right !== ext) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix(); }
    },
    updateOcclusion() {
      const w = G.world, p = G.player, t = p.vehicle || p, d = this.camDir;
      if (!d) return;
      const was = this.transList || []; const now = [];
      if (G.space === 'world' && this.started) {
        const bx = Math.floor((t.x / G.T - G.R) / G.P), by = Math.floor((t.z / G.T - G.R) / G.P);
        for (let y = by - 1; y <= by + 2; y++) for (let x = bx - 1; x <= bx + 1; x++) {
          if (x < 0 || y < 0 || x >= G.NB || y >= G.NB) continue;
          for (const b of w.blockBuildings[y * G.NB + x]) if (this.rayHits(t.x, t.z, d, b)) now.push(b);
        }
      }
      was.forEach((b) => { if (!now.includes(b)) { b.meshes.forEach((m) => (m.material = m.userData.op)); b.trans = false; } });
      now.forEach((b) => { if (!b.trans) { b.meshes.forEach((m) => (m.material = w.transMat(m.userData.op))); b.trans = true; } });
      this.transList = now;
    },
    rayHits(ox, oz, d, b) {
      const oy = 1.2 + G.hAt(ox, oz), pad = 0.6, by0 = b.baseH || 0;
      let tmin = 0, tmax = 1e9;
      const slab = (o, dir, mn, mx) => { if (Math.abs(dir) < 1e-6) return o >= mn && o <= mx; let t1 = (mn - o) / dir, t2 = (mx - o) / dir; if (t1 > t2) [t1, t2] = [t2, t1]; tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); return tmin <= tmax; };
      if (!slab(ox, d.x, b.minX - pad, b.maxX + pad)) return false;
      if (!slab(oz, d.z, b.minZ - pad, b.maxZ + pad)) return false;
      if (!slab(oy, d.y, by0, by0 + b.topH)) return false;
      return tmax > 0.3;
    },

    // ---------- time & weather ----------
    buildRain() {
      const n = 1100, pos = new Float32Array(n * 6);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x9fb8d0, transparent: true, opacity: 0.5 }));
      this.rain.frustumCulled = false; this.rain.visible = false; G.scene.add(this.rain);
      this.drops = []; for (let i = 0; i < n; i++) this.drops.push({ x: U.rand(-60, 60), y: U.rand(0, 60), z: U.rand(-60, 60), s: U.rand(55, 75) });
      this.wet = 0;
    },
    updateTime(dt, frozen) {
      if (!frozen) {
        this.clock += dt; if (this.clock >= 1440) { this.clock -= 1440; this.days++; }
        this.weatherT -= dt;
        if (this.weatherT <= 0) {
          this.weatherT = U.rand(140, 300);
          const r = Math.random(); this.weather = r < 0.52 ? 'clear' : r < 0.72 ? 'cloudy' : r < 0.9 ? 'rain' : 'fog';
        }
      }
      const h = this.clock / 60;
      const day = U.clamp(Math.sin((h - 6) / 12 * Math.PI) * 1.7, 0, 1);
      const wetT = this.weather === 'rain' ? 1 : 0, cloudy = this.weather === 'cloudy' || this.weather === 'fog' ? 1 : 0;
      this.wet += (wetT - this.wet) * Math.min(1, dt * 0.15);
      const wet = this.wet;
      const dim = 1 - wet * 0.45 - cloudy * 0.25;
      const dusk = U.clamp(1 - Math.abs(h - 18.6) / 1.5, 0, 1) + U.clamp(1 - Math.abs(h - 6.2) / 1.2, 0, 1);
      const C = this._c || (this._c = { a: new THREE.Color(), b: new THREE.Color(), c: new THREE.Color() });
      if (G.space !== 'world') {
        this.sun.intensity = 0.55; this.hemi.intensity = 0.9; this.hemi.color.setHex(0xfff0dc); this.hemi.groundColor.setHex(0x5a4a3a); this.amb.intensity = 0;
        G.world.setNight(0); G.charTint.setRGB(1, 1, 1); G.nightF = 0; this.night = 0;
        G.scene.background = C.a.setHex(0x0b0d12); G.scene.fog = null; this.rain.visible = false;
        if (G.headMat) G.headMat.opacity = 0;
      } else {
        const night = U.clamp(1 - day * 1.4 + wet * 0.25, 0, 1);
        this.night = night; G.nightF = night;
        // sun by day, a cold moon by night
        C.a.setHex(0xfff2d8).lerp(C.b.setHex(0xff8a4a), U.clamp(dusk, 0, 1) * 0.75);
        if (day > 0.05) { this.sun.color.copy(C.a); this.sun.intensity = (0.2 + 0.58 * day) * dim; }
        else { this.sun.color.setHex(0x7088d0); this.sun.intensity = 0.22 * dim; }
        this.hemi.intensity = (0.32 + 0.26 * day) * (1 - wet * 0.15);
        this.hemi.color.copy(C.a.setHex(0x34407a).lerp(C.b.setHex(0xc8d8ff), day));
        this.hemi.groundColor.copy(C.a.setHex(0x1a1422).lerp(C.b.setHex(0x6a5a46), day));
        this.amb.color.setHex(0x283058); this.amb.intensity = night * 0.18;
        G.world.setNight(night);
        G.world.setWet && G.world.setWet(wet);
        if (G.headMat) G.headMat.opacity = night * 0.75;
        // pixel characters pick up the night tint (unlit sprites)
        G.charTint.setRGB(1 - night * 0.36, 1 - night * 0.3, 1 - night * 0.14);
        if (dusk > 0.05 && day > 0.05) G.charTint.lerp(C.c.setHex(0xffc8a0), U.clamp(dusk, 0, 1) * 0.25);
        const bg = C.a.setHex(0x060a14).lerp(C.b.setHex(0x2a3e4c), day);
        G.scene.background = bg;
        if (this.weather === 'fog') { if (!G.scene.fog) G.scene.fog = new THREE.Fog(0x8a949c, 330, 520); G.scene.fog.color.copy(C.c.setHex(0x22282e).lerp(C.b.setHex(0x9aa4ac), day)); }
        else G.scene.fog = null;
      }
      const az = (h / 24) * Math.PI * 2;
      const el = day > 0.05 ? 0.45 + day * 0.6 : 0.9;
      this.sunDir = { x: Math.cos(az) * Math.cos(el) * -1, y: Math.sin(el), z: 0.5 * Math.cos(el) };
      G.weatherGrip = wet > 0.5 ? 0.75 : 1;
      this.rain.visible = wet > 0.3 && G.space === 'world';
      if (this.rain.visible) {
        const pos = this.rain.geometry.attributes.position.array, cx = this.cx, cz = this.cz;
        this.rain.material.opacity = 0.2 + wet * 0.35;
        this.drops.forEach((d, i) => {
          d.y -= d.s * dt; if (d.y < 0) { d.y = 60; d.x = U.rand(-60, 60); d.z = U.rand(-60, 60); if (Math.random() < 0.04) G.FX.spawn('dust', cx + d.x, 0.1, cz + d.z, { life: 0.25, size: 0.4 }); }
          const x = cx + d.x, z = cz + d.z;
          pos.set([x, d.y, z, x + 0.3, d.y + 1.6, z + 0.2], i * 6);
        });
        this.rain.geometry.attributes.position.needsUpdate = true;
        if (wet > 0.8 && Math.random() < dt * 0.04) { this.flashT = 0.15; G.Audio.play('thunder'); }
      }
      if (this.flashT > 0) { this.flashT -= dt; this.hemi.intensity += 1.2; }
      G.Audio.ambience(G.space === 'world' ? 0.6 + Math.min(1, G.Vehicles.list.length / 25) * 0.4 : 0, G.space === 'world' ? wet : 0);
    },

    // ---------- main loop ----------
    loop(now) {
      requestAnimationFrame((t) => this.loop(t));
      let dt = (now - this.last) / 1000; this.last = now;
      if (dt > 0.05) dt = 0.05; if (dt <= 0) return;
      this.frames++; this.fpsT += dt; if (this.fpsT > 0.5) { document.getElementById('fps').textContent = Math.round(this.frames / this.fpsT) + ' FPS'; this.frames = 0; this.fpsT = 0; }
      const st = this.state;
      if (st !== this._lastSt) { const wasCine = this._lastSt === 'cine'; this._lastSt = st; if (st === 'cine' || wasCine) this.resize(); }
      try {
        if (st === 'splash') { if (In.anyHit('Enter', 'Space', 'KeyE', 'Escape')) this.startFromSplash(); this.titleUpdate(dt); }
        else if (st === 'title') this.titleUpdate(dt);
        else if (st === 'cine') { if (G.Cine.active) G.Cine.update(dt); }
        else if (st === 'play') {
          if (In.hit('Escape') || In.hit('KeyP')) this.pause();
          else if (In.hit('KeyM') || In.hit('Tab')) G.UI.openMap();
          else this.sim(dt);
        } else if (st === 'dialogue') { G.UI.updateDialogue(dt); G.UI.update(dt); this.applyCamera(); }
        else if (st === 'minigame') G.Mini.update(dt);
        else if (st === 'map') { if (In.anyHit('KeyM', 'Escape', 'Tab')) G.UI.closeMap(); }
        else if (st === 'pause') { if (In.hit('Escape') && G.UI.cur === 'scr-pause') this.resume(); }
        else if (st === 'credits') G.UI.updateCredits(dt);
        else if (st === 'shop') { if (In.hit('Escape')) { G.UI.screen(null); this.popState(); if (G.UI.cMode && G.UI.cMode !== 'new' && G.UI.cMode !== 'look') G.player.setApp(this.app); } }
        G.Radio.tick(); G.Score.tick();
      } catch (e) { console.error(e); }
      if (this.state === 'cine' && G.Cine.active) G.Cine.render(this.renderer);
      else this.renderer.render(G.scene, G.camera);
      In.clearHits();
    },
    sim(dt) {
      if (G.hitStop > 0) { G.hitStop -= dt; dt *= 0.12; }
      G.simTime += dt;
      const p = G.player;
      if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.5);
      this.controlPlayer(dt);
      if (G.space === 'world') {
        G.Traffic.update(dt);
        G.Vehicles.update(dt, p.x, p.z, this.night || 0);
        if (p.vehicle) { p.x = p.vehicle.x; p.z = p.vehicle.z; }
        else p.update(dt);
        G.Peds.update(dt);
      } else {
        p.update(dt);
        G.Interiors.update(dt);
      }
      G.Police.update(dt);
      G.Missions.update(dt);
      G.Dre.update(dt); G.Cast.update(dt); G.Side.update(dt);
      G.FX.update(dt);
      G.Combat.updateBars(); G.Break.update(dt);
      this.updateWorldBits(dt);
      if (!this.alive) { this.deathT -= dt; if (this.deathT <= 0) { this.deathT = 99; this.respawn(); } }
      if (p.health <= 0 && this.alive) this.wasted();
      this.updateTime(dt);
      this.updateCamera(dt);
      this.updateOcclusion();
      this.updateArrow(dt);
      this.updateLights(dt);
      G.world.waterTex.offset.x = (G.simTime * 0.01) % 1;
      G.Audio.ambientTick(dt, G.world.districtAt(p.x, p.z), this.night || 0, G.space !== 'world');
      if (!p.vehicle) G.Audio.engine(false, 0, 0);
      G.UI.update(dt);
    },
    updateArrow(dt) {
      if (!this.arrow) {
        const s = new THREE.Shape(); s.moveTo(0, 1.2); s.lineTo(0.9, -0.6); s.lineTo(0, -0.2); s.lineTo(-0.9, -0.6); s.closePath();
        this.arrow = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.9, depthTest: false }));
        this.arrow.rotation.x = -Math.PI / 2; this.arrow.renderOrder = 10; G.scene.add(this.arrow);
      }
      const f = G.Missions.focus(), p = G.player, t = p.vehicle || p;
      if (!f || G.space !== 'world' || U.dist(f.x, f.z, t.x, t.z) < 14) { this.arrow.visible = false; return; }
      this.arrow.visible = true;
      this.arrow.material.color.set(f.color || '#ffe14a');
      const a = Math.atan2(f.z - t.z, f.x - t.x), r = p.vehicle ? 5.5 : 3;
      this.arrow.position.set(t.x + Math.cos(a) * r, 0.5 + G.hAt(t.x + Math.cos(a) * r, t.z + Math.sin(a) * r), t.z + Math.sin(a) * r);
      this.arrow.rotation.set(-Math.PI / 2, 0, -a - Math.PI / 2);
    },
    titleUpdate(dt) {
      G.simTime += dt; this.titleT += dt;
      const L = G.N * G.T, a = this.titleT * 0.03;
      const x = L / 2 + Math.cos(a) * 170, z = L / 2 + Math.sin(a) * 150;
      const p = G.player; p.x = x; p.z = z;
      this.cx = x; this.cz = z; this.viewH = 72; G.camYaw = a * 0.6 + 0.4;
      G.Traffic.update(dt); G.Vehicles.update(dt, x, z, this.night || 0); G.Peds.update(dt); G.FX.update(dt);
      if (this.clock < 1230 && this.clock > 330) this.clock = 1290;
      this.weather = 'clear';
      this.updateTime(dt * 0.3);
      this.updateLights(dt);
      this.applyCamera(0.78);
      G.world.waterTex.offset.x = (G.simTime * 0.01) % 1;
      G.UI.updateBubbles(dt);
    },
  };
  return Gm;
})();

window.addEventListener('load', () => {
  try { G.Game.init(); }
  catch (e) { console.error(e); const l = document.getElementById('loading'); l.textContent = 'Failed to start: ' + e.message; }
});
