'use strict';
// ============================================================
// NEW CARLINGTON 2 - mission engine
// markers, mission context, start points, retries, phone calls
// (story lives in story.js, side jobs in side.js, Dre in dre.js)
// ============================================================

// ---------- world markers ----------
G.Marker = class {
  constructor(x, z, o = {}) {
    this.x = x; this.z = z; this.r = o.r || 4; this.color = o.color || '#ffe14a'; this.label = o.label || ''; this.blip = o.blip !== false; this.t = Math.random() * 6;
    this.follow = o.follow || null;
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(this.r * 2, this.r * 2), new THREE.MeshBasicMaterial({ map: G.Tex.ring(this.color), transparent: true, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.3; g.add(ring); this.ring = ring;
    if (o.crate) { const c = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), new THREE.MeshLambertMaterial({ map: G.Tex.crate() })); c.position.y = 1; c.castShadow = true; g.add(c); this.crate = c; }
    if (o.arrow !== false) { const a = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.Tex.arrow(this.color), transparent: true, depthTest: false })); a.scale.set(2.6, 2.6, 1); a.position.y = 5; g.add(a); this.arrow = a; }
    if (o.beam) { // tall light column so start points read from far away
      const b = new THREE.Mesh(new THREE.CylinderGeometry(this.r * 0.55, this.r * 0.75, 14, 12, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.color), transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      b.position.y = 7; g.add(b); this.beam = b;
    }
    g.position.set(x, G.hAt(x, z), z); G.scene.add(g); this.g = g;
    G.Missions.markers.push(this);
  }
  update(dt) {
    this.t += dt;
    if (this.follow) { const f = this.follow; if (f.removed || f.wrecked || (f.isChar && f.health <= 0)) { this.g.visible = false; } else { this.g.visible = true; this.move(f.x, f.z); } }
    if (this.arrow) this.arrow.position.y = 5 + Math.sin(this.t * 3) * 0.7;
    this.ring.rotation.z += dt * 0.8;
    if (this.crate) { this.crate.rotation.y += dt; this.crate.position.y = 1 + Math.sin(this.t * 2) * 0.3; }
    if (this.beam) this.beam.material.opacity = 0.12 + Math.sin(this.t * 2) * 0.05;
  }
  move(x, z) { this.x = x; this.z = z; this.g.position.set(x, G.hAt(x, z), z); }
  remove() { G.scene.remove(this.g); const a = G.Missions.markers; const i = a.indexOf(this); if (i >= 0) a.splice(i, 1); this.removed = true; }
};

// ---------- dialogue line helpers ----------
G.L = (cast, text, extra) => { const cd = G.Sprites.CAST[cast] || {}; return Object.assign({ who: cd.name || cast, app: cd.app, cast, text }, extra || {}); };
G.PL = (text, extra) => Object.assign({ who: G.Game.name, app: G.Game.app, cast: 'player', text }, extra || {});

// ---------- mission context ----------
G.MCtx = class {
  constructor(def) { this.def = def; this.step = -1; this.t = 0; this.timer = null; this.data = {}; this.ents = []; this.marks = []; this.over = false; this.stepT = 0; }
  get name() { return G.Game.name; }
  obj(text) { if (text !== this.objText) { G.UI.objective(text); this.objText = text; } }
  mark(x, z, o) { const m = new G.Marker(x, z, o); this.marks.push(m); return m; }
  unmark(m) { if (m && !m.removed) m.remove(); this.marks = this.marks.filter((x) => x !== m); }
  clearMarks() { this.marks.forEach((m) => m.remove()); this.marks = []; }
  tag(ent, color, o = {}) { return this.mark(ent.x, ent.z, Object.assign({ r: ent.isChar ? 1 : 1.6, color: color || '#ff3a3a', arrow: false, blip: false, follow: ent }, o)); }
  veh(type, x, z, a, o = {}) { const v = new G.Vehicle(type, o.color, x, z, a); v.mission = true; v.persist = true; v.locked = !!o.locked; v.parked = true; if (o.noCrime !== false) v.noCrime = true; if (!o.keep) this.ents.push(v); return v; }
  npc(app, x, z, o = {}) { const c = G.Peds.add(new G.Character(app, Object.assign({ x, z, mission: true, persist: true }, o))); if (!o.keep) this.ents.push(c); return c; }
  castApp(id) { return typeof id === 'string' ? G.Sprites.CAST[id].app : id; }
  ally(id, x, z, o = {}) {
    const cd = typeof id === 'string' ? G.Sprites.CAST[id] : null;
    const c = G.Peds.ally(cd ? cd.app : id, x, z, Object.assign({ name: cd ? cd.name : o.name, cast: cd ? id : null }, o));
    if (!o.keep) this.ents.push(c); return c;
  }
  enemy(app, x, z, o = {}) { const c = G.Peds.fighter(typeof app === 'function' ? app() : app, x, z, Object.assign({ team: 'enemy', persist: true }, o)); if (!o.keep) this.ents.push(c); return c; }
  driver(v, app, ai) { v.driver = { npc: true, app }; v.parked = false; if (v.type.bike) v.setRider(G.Sprites.create(app)); if (ai) v.ai = ai; return v; }
  say(lines, cb) { G.UI.dialogue(lines, cb); }
  L(cast, text, extra) { return G.L(cast, text, extra); }
  P(text, extra) { return G.PL(text, extra); }
  sub(cast, text, t) { G.UI.subtitle(cast === 'player' ? G.Game.name : (G.Sprites.CAST[cast] || {}).name || cast, text, t || Math.max(2.4, text.length * 0.065)); G.Voice.say(cast, text); }
  next() { this.step++; this.stepT = 0; const s = this.def.steps[this.step]; if (!s) { this.win(); return; } if (s.start) s.start(this); }
  goto(i) { this.step = i - 1; this.next(); }
  win() { G.Missions.end(true); }
  fail(msg) { G.Missions.end(false, msg); }
  near(x, z, r) { const p = G.player, t = p.vehicle || p; return G.space === 'world' && G.U.dist(t.x, t.z, x, z) < r; }
  pv() { return G.player.vehicle; }
  inCar() { const v = G.player.vehicle; return v && !v.type.bike ? v : null; }
  timerSet(s, msg) { this.timer = s; this.timeoutMsg = msg || 'You ran out of time.'; }
  timerClear() { this.timer = null; }
  downCount(list) { return list.filter((c) => c.removed || c.health <= 0).length; }
  loc(n) { return G.world.locs[n]; }
};

G.Missions = {
  defs: [], byId: {}, active: null, markers: [], starts: [], queue: [], calls: [], startT: 0,
  register(def) { this.defs.push(def); this.byId[def.id] = def; },
  done(id) { return (G.Game.completed[id] || 0) > 0; },
  check(def) {
    if (this.done(def.id) && !def.replay) return { ok: false, why: 'Completed' };
    if (def.req) { const r = def.req(); if (r !== true) return { ok: false, why: r }; }
    if (def.minRep) for (const f in def.minRep) if ((G.Game.rep[f] || 0) < def.minRep[f]) return { ok: false, why: 'Needs ' + G.FACTIONS[f].short + ' rep ' + def.minRep[f] };
    if (def.faction && (G.Game.rep[def.faction] || 0) <= -50) return { ok: false, why: G.FACTIONS[def.faction].short + ' won\'t work with you' };
    return { ok: true };
  },
  reward(def) {
    const base = typeof def.reward === 'function' ? def.reward() : def.reward || 0;
    const mult = def.faction ? 1 + Math.max(0, G.Game.rep[def.faction] || 0) / 200 : 1;
    return Math.round(base * mult * (this.done(def.id) ? 0.6 : 1) / 10) * 10;
  },
  storyNext() { return this.defs.find((d) => d.story && !this.done(d.id)) || null; },
  start(id, o = {}) {
    if (this.active) return;
    const def = this.byId[id]; if (!def) return;
    this.clearStarts();
    const ctx = new G.MCtx(def); ctx.retry = !!o.retry;
    this.active = ctx; G.Game.stats.started = (G.Game.stats.started || 0) + 1;
    G.UI.missionTitle((def.story ? 'CHAPTER ' + def.chapter + ': ' : '') + def.title.toUpperCase());
    G.Audio.play('select');
    if (def.night) G.Game.forceNight();
    if (def.music) G.Score.play(def.music);
    ctx.next();
  },
  update(dt) {
    this.markers.forEach((m) => m.update(dt));
    // scheduled callbacks (game time)
    for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; q.t -= dt; if (q.t <= 0 && (!q.cond || q.cond())) { this.queue.splice(i, 1); q.fn(); } }
    this.updateCalls(dt);
    const ctx = this.active;
    if (!ctx) { this.updateStarts(dt); return; }
    ctx.t += dt; ctx.stepT += dt;
    if (ctx.timer !== null) { ctx.timer -= dt; if (ctx.timer <= 0) { ctx.timer = 0; ctx.fail(ctx.timeoutMsg); return; } }
    const s = ctx.def.steps[ctx.step];
    if (s && s.update) s.update(ctx, dt);
    if (ctx.def.always && this.active === ctx) ctx.def.always(ctx, dt);
  },
  later(t, fn, cond) { this.queue.push({ t, fn, cond }); },
  calm() { return G.Game.state === 'play' && G.Game.alive && !G.UI.fading && G.Police.level === 0 && !G.Game.inFight(); },
  focus() {
    const ctx = this.active; if (!ctx) return null;
    for (let i = ctx.marks.length - 1; i >= 0; i--) if (ctx.marks[i].blip) return ctx.marks[i];
    return null;
  },
  softKO() { const c = this.active; return !!(c && c.def.softKO && c.def.softKO(c)); },
  end(success, msg) {
    const ctx = this.active; if (!ctx || ctx.over) return;
    ctx.over = true; this.active = null;
    const def = ctx.def;
    ctx.clearMarks();
    G.Game.freeze = false; G.UI.raceInfo(''); G.UI.subtitle('');
    if (def.cleanup) def.cleanup(ctx, success);
    if (def.music || def.night) G.Score.stop(1.2);
    ctx.ents.forEach((e) => {
      if (e.removed) return;
      if (e.isChar) {
        e.mission = false; e.persist = false;
        if (e.ride) e.unboard();
        if (e.ai instanceof G.AllyAI || e.ai instanceof G.FighterAI) { e.ai = new G.PedAI(e, { bx: 0, by: 0, c: 0 }); e.ai.cur = e.ai.nearestNode() || e.ai.cur; e.ai.mode = 'return'; e.team = null; }
      } else {
        e.mission = false; e.persist = false; e.invuln = false;
        if (e.ai && !(e.ai instanceof G.TrafficDriver)) { e.ai = null; if (e.driver && e.driver !== G.player) { e.driver = null; if (e.riderSprite) e.setRider(null); } }
      }
    });
    G.Interiors.hooks = {};
    G.UI.objective('');
    if (success) {
      const cash = this.reward(def) + (ctx.data.bonus || 0);
      if (cash) G.Game.addMoney(cash);
      const rep = typeof def.rep === 'function' ? def.rep(ctx) : def.rep || {};
      const lines = [];
      for (const f in rep) { const d = this.done(def.id) && rep[f] > 0 ? Math.ceil(rep[f] / 3) : rep[f]; if (!d) continue; G.Game.addRep(f, d, true); lines.push(G.FACTIONS[f].short + ' ' + (d >= 0 ? '+' : '') + d); }
      const dre = typeof def.dre === 'function' ? def.dre(ctx) : def.dre || 0;
      if (dre && !this.done(def.id)) { G.Dre.change(dre, null, true); lines.push('Dre ' + (dre > 0 ? '+' : '') + dre); }
      G.Game.completed[def.id] = (G.Game.completed[def.id] || 0) + 1;
      if (def.onWin) def.onWin(ctx);
      G.UI.big(def.story ? 'CHAPTER COMPLETE' : 'MISSION PASSED', (cash ? '+' + G.U.money(cash) : '') + (lines.length ? '   ' + lines.join('  ') : ''), '#ffe14a');
      G.Audio.play('pass');
      if (!def.noSave) G.Save.save(0, true);
      if (def.after) this.later(def.afterDelay || 4, () => def.after(ctx), () => this.calm() && !this.active);
    } else {
      G.UI.big('MISSION FAILED', msg || '', '#ff5a3a');
      G.Audio.play('fail');
      if (def.onFail) def.onFail(ctx);
      if (!ctx.aborted) this.later(3.2, () => this.offerRetry(def), () => G.Game.state === 'play' && G.Game.alive && !G.UI.fading && !this.active);
    }
    this.startT = 1.5;
  },
  offerRetry(def) {
    G.UI.dialogue([{ who: 'MISSION FAILED', text: '"' + def.title + '". Try again?', choices: [
      { text: 'Retry', fn: () => this.retry(def) },
      { text: 'Not now', fn: () => { } }] }]);
  },
  retry(def) {
    const at = def.retryAt ? def.retryAt() : null;
    const go = () => { G.Police.clear(true); G.Police.wanted = 0; G.player.health = Math.max(G.player.health, 70); this.start(def.id, { retry: true }); };
    if (at && G.space === 'world') G.UI.fade(() => { const p = G.player; if (p.vehicle) G.Game.exitCar(); p.place(at.x, at.z); G.Game.snapCamera(); go(); });
    else go();
  },
  abort() { if (this.active) { this.active.aborted = true; this.end(false, 'Mission abandoned.'); } },
  reset() {
    if (this.active) { const c = this.active; c.over = true; c.clearMarks(); if (c.def.cleanup) c.def.cleanup(c, false); }
    this.active = null; this.markers.slice().forEach((m) => m.remove()); this.starts = []; this.queue = []; this.calls = []; this.ringing = null;
    G.Interiors.hooks = {}; G.UI.objective(''); G.UI.raceInfo(''); G.UI.subtitle(''); G.Game.freeze = false;
    if (G.Dre) G.Dre.reset();
  },
  // ---------- mission start points in the world ----------
  posOf(def) {
    const a = typeof def.at === 'function' ? def.at() : G.world.locs[def.at];
    return a ? { x: a.x + (def.atOff ? def.atOff[0] : 0), z: a.z + (def.atOff ? def.atOff[1] : 0) } : null;
  },
  availableStarts() {
    const out = [];
    for (const d of this.defs) {
      if (!d.at || d.auto) continue;
      if (d.story && this.storyNext() !== d) continue;
      if (!this.check(d).ok) continue;
      if (d.replay && this.done(d.id) && d.story) continue;
      out.push(d);
    }
    return out;
  },
  colorOf(def) { return def.story ? '#ffe14a' : def.faction ? G.FACTIONS[def.faction].color : '#9fd8ff'; },
  clearStarts() { this.starts.forEach((s) => s.m.remove()); this.starts = []; },
  refreshStarts() {
    if (this.active || !G.Game.started) { this.clearStarts(); return; }
    const want = this.availableStarts();
    this.starts = this.starts.filter((s) => { if (!want.includes(s.def)) { s.m.remove(); return false; } return true; });
    want.forEach((d) => {
      if (this.starts.some((s) => s.def === d)) return;
      const p = this.posOf(d); if (!p) return;
      const m = new G.Marker(p.x, p.z, { r: 2.4, color: this.colorOf(d), label: d.title, blip: false, beam: true });
      this.starts.push({ def: d, m, x: p.x, z: p.z, inside: false });
    });
  },
  startBlips() { return this.starts.map((s) => ({ x: s.x, z: s.z, ch: s.def.story ? '★' : s.def.giver ? (G.Sprites.CAST[s.def.giver] || { name: '?' }).name[0] : '!', c: this.colorOf(s.def), name: (s.def.story ? 'Story: ' : 'Job: ') + s.def.title, big: !!s.def.story })); },
  updateStarts(dt) {
    this.startT -= dt;
    if (this.startT <= 0) { this.startT = 1.5; this.refreshStarts(); }
    // chapters that start on their own (a phone call, an event)
    const nx = this.storyNext();
    if (nx && nx.auto && this.check(nx).ok && !G.Game.introPending) {
      if (this.autoT == null) this.autoT = nx.autoDelay || 2;
      this.autoT -= dt;
      if (this.autoT <= 0 && this.calm() && !this.ringing && !this.calls.length && G.space === 'world') { this.autoT = null; this.start(nx.id); return; }
    } else this.autoT = null;
    if (G.space !== 'world' || !G.Game.alive || G.Game.state !== 'play') return;
    const p = G.player, t = p.vehicle || p;
    for (const s of this.starts) {
      const inside = G.U.dist(s.x, s.z, t.x, t.z) < (p.vehicle ? 4 : 2.6);
      if (inside && !s.inside && (!p.vehicle || p.vehicle.speed < 6)) { s.inside = true; this.offer(s.def); return; }
      if (!inside) s.inside = false;
    }
  },
  // ---------- offers ----------
  introLines(def) {
    const raw = typeof def.intro === 'function' ? def.intro() : def.intro || [];
    return raw.map((t) => (typeof t === 'string' ? G.L(def.giver || 'dre', t) : t));
  },
  offer(def) {
    const c = this.check(def);
    if (!c.ok) { G.UI.msg(def.title + ': ' + c.why, '#ffcc33', 2.5); return; }
    const lines = this.introLines(def);
    if (!lines.length) lines.push(G.L(def.giver || 'dre', 'Ready?'));
    const r = this.reward(def);
    const last = lines[lines.length - 1];
    last.choices = [
      { text: (def.story ? 'Let\'s do it' : 'Take the job') + (r ? '  (' + G.U.money(r) + ')' : ''), fn: () => this.start(def.id) },
      { text: 'Not right now', fn: () => { if (def.giver === 'dre') G.Dre.react('later'); } }];
    G.UI.dialogue(lines);
  },
  // jobs offered by a cast member when you talk to them indoors
  jobsFrom(cast) { return this.defs.filter((d) => d.giver === cast && !d.at && !d.auto); },
  // ---------- phone calls ----------
  call(cast, lines, o = {}) { this.calls.push({ cast, lines, o, t: o.delay || 0 }); },
  updateCalls(dt) {
    if (this.ringing) {
      const r = this.ringing; r.t -= dt; r.ring -= dt;
      if (r.ring <= 0 && r.n < 3) { r.ring = 1.1; r.n++; G.Audio.play('phone'); }
      if (r.t <= 0 && G.Game.state === 'play') {
        this.ringing = null; G.UI.phone('');
        const name = (G.Sprites.CAST[r.c.cast] || {}).name || r.c.cast;
        const lines = (typeof r.c.lines === 'function' ? r.c.lines() : r.c.lines).map((l) => (typeof l === 'string' ? G.L(r.c.cast, l) : l));
        lines.forEach((l) => { if (l.cast === r.c.cast) l.who = name + ' (phone)'; });
        G.UI.dialogue(lines, r.c.o.cb);
      }
      return;
    }
    if (!this.calls.length) return;
    const c = this.calls[0]; c.t -= dt;
    if (c.t > 0 || G.Game.state !== 'play' || !G.Game.alive || G.UI.fading || (G.Game.inFight() && !c.o.urgent)) return;
    if (this.active && !c.o.inMission) return;
    this.calls.shift();
    this.ringing = { c, t: 2.2, ring: 0, n: 0 };
    G.UI.phone((G.Sprites.CAST[c.cast] || {}).name || c.cast);
  },
};
