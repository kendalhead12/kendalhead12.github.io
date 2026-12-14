'use strict';
// ============================================================
// NEW CARLINGTON 2 - "Brass & Bone" (story, chapters 1-10)
// 2004. Somebody is paying the Brass Knuckles and the Leones
// to destroy each other. Dre'Shawn thinks it's just a rough
// month. It is not just a rough month.
// ============================================================
(function () {
  const M = G.Missions, U = G.U, L = G.L, P = G.PL;
  const W = () => G.world;
  const loc = (n) => G.world.locs[n];
  const offset = (n, dx, dz) => () => { const l = loc(n); return { x: l.x + dx, z: l.z + dz }; };
  const SUIT = () => G.Sprites.random(Math.random, { top: 'jacket', shirt: '#24272e', shirt2: '#f2f2f2', pants: '#24272e', shoes: '#111', acc: 'shades', accColor: '#111', hairStyle: 'short' });
  const FAKE = () => Object.assign(G.Sprites.PRESETS.leon(), { acc: 'bandana', accColor: '#d0202a', shoes: '#0a0a0a', shirt: '#9a1a1a', top: 'flannel' });
  const TASK = () => G.Sprites.PRESETS.task();
  const LEON = () => G.Sprites.PRESETS.leon();
  const name = () => G.Game.name;

  // ---------- event plumbing into the active mission ----------
  G.Events.on('punched', (t, by, type) => { const c = M.active; if (c && c.def.onPunch) c.def.onPunch(c, t, by, type); });
  G.Events.on('enterInterior', (id, door) => { const c = M.active; if (c && c.def.onEnter) c.def.onEnter(c, id, door); });
  G.Events.on('robbery', (n, cash) => { const c = M.active; if (c && c.def.onRob) c.def.onRob(c, n, cash); });
  // Dre complains about your driving when he's in the car
  G.Events.on('vehicleHit', (A, B, imp) => {
    const v = G.player.vehicle; if (!v || imp < 9 || (A !== v && B !== v)) return;
    const d = (v.passengers || []).find((c) => c.cast === 'dre'); if (!d) return;
    if (d._crT && G.simTime - d._crT < 9) return; d._crT = G.simTime;
    const t = G.Dre.react('crash'); G.UI.subtitle("Dre'Shawn", t, 2.4); G.Voice.say('dre', t);
  });
  G.Events.on('wantedUp', (lvl) => {
    const p = G.player, d = G.Dre.companion || (M.active && M.active.data.dre);
    if (!d || d.removed || U.dist(d.x, d.z, p.x, p.z) > 25 || lvl > 2) return;
    if (d._wT && G.simTime - d._wT < 30) return; d._wT = G.simTime;
    const t = G.Dre.react('crime'); G.UI.subtitle("Dre'Shawn", t, 2.6); G.Voice.say('dre', t);
    if (G.Dre.companion) G.Dre.change(-1, 'heat');
  });

  // ---------- reusable pieces ----------
  const leaveStep = { start(c) { c.obj('Head outside.'); }, update(c) { if (G.space === 'world') c.next(); } };
  // phone rings, then the call plays
  const ringStep = (cast, lines) => ({
    start(c) { c.rang = 0; c.said = false; G.UI.phone(G.Sprites.CAST[cast].name); G.Audio.play('phone'); },
    update(c) {
      if (c.rang < 2 && c.stepT > (c.rang + 1) * 1.1) { c.rang++; G.Audio.play('phone'); }
      if (c.stepT > 2.3 && !c.said && G.Game.state === 'play') {
        c.said = true; G.UI.phone('');
        const nm = G.Sprites.CAST[cast].name + ' (phone)';
        c.say((typeof lines === 'function' ? lines(c) : lines).map((l) => (typeof l === 'string' ? L(cast, l, { who: nm }) : l.cast === cast ? Object.assign(l, { who: nm }) : l)), () => c.next());
      }
    },
  });
  // talk-radio from a passenger while you drive
  function chatter(c, who, lines, dt, every = 7) {
    const v = G.player.vehicle; if (!v || !who || who.ride !== v) return;
    c.chatT = (c.chatT === undefined ? 2 : c.chatT) - dt; c.chatI = c.chatI || 0;
    if (c.chatT <= 0 && c.chatI < lines.length) { c.chatT = every; c.sub(who.cast, lines[c.chatI++]); }
  }
  // companions who fall too far behind get pulled into the car (keeps escorts from soft-locking)
  function keepAboard(c, who, dt) {
    const v = G.player.vehicle; if (!v || v.type.bike || !who || who.removed || who.ride || who.down > 0) return;
    if (U.dist(who.x, who.z, v.x, v.z) > 5 && v.speed < 4) { c.waitT = (c.waitT || 0) + dt; if (c.waitT > 2.5) { who.board(v); c.waitT = 0; } } else c.waitT = 0;
  }
  // a car with a hostile driver hunting the player
  function hunter(c, type, color, app, near, o = {}) {
    const p = G.player, t = p.vehicle || p;
    const sp = G.Traffic.roadSpawn(t.x, t.z, near ? near[0] : 55, near ? near[1] : 95) || { x: t.x + 60, z: t.z, a: 0 };
    const v = c.veh(type, sp.x, sp.z, sp.a, { color }); v.noCrime = false;
    c.driver(v, app, new G.PursuitDriver(v, { target: () => { const q = G.player.vehicle || G.player; return { x: q.x, z: q.z, vx: q.vx || 0, vz: q.vz || 0 }; }, field: 'chase', speedCap: o.cap ? () => o.cap : null }));
    c.tag(v, o.tagColor || '#ff3a3a');
    return v;
  }
  const lost = (c, list, r) => list.every((v) => v.wrecked || v.removed || U.dist(v.x, v.z, (G.player.vehicle || G.player).x, (G.player.vehicle || G.player).z) > r);
  // fleeing driver: loops a list of intersections
  function fleeAI(v, route, key) {
    let i = 0;
    const o = {
      target: () => { const p = route[i % route.length]; if (U.dist(v.x, v.z, G.icx(p[0]), G.icx(p[1])) < 12) i++; const q = route[i % route.length]; return { x: G.icx(q[0]), z: G.icx(q[1]) }; },
      get field() { return key + (i % route.length); }, set field(x) { },
      static: true, avoid: true,
    };
    return new G.PursuitDriver(v, o);
  }

  // street race builder (used by chapter 5 and Rico's rematch)
  G.raceSteps = function (o) {
    return [
      { start(c) {
          const s = o.start(); c.sx = s.x; c.sz = s.z; c.sa = s.a;
          c.m = c.mark(s.x, s.z, { label: 'Start line', r: 4 });
          if (o.loaner) { const ca = Math.cos(s.a), sa = Math.sin(s.a); c.loan = c.veh('sports', s.x - ca * 6 - sa * 5, s.z - sa * 6 + ca * 5, s.a, { color: '#2fae5a' }); c.loan.gift = 'brass'; c.tag(c.loan, '#3fd16a'); }
          c.obj(o.loaner ? 'Get a car (Dre left a loaner by the line) and roll up to the start line.' : 'Get a car and roll up to the start line.');
        },
        update(c) { const v = G.player.vehicle; if (v && !v.wrecked && c.near(c.sx, c.sz, 6) && v.speed < 5) c.next(); } },
      { start(c) {
          c.unmark(c.m); c.clearMarks();
          const v = G.player.vehicle, T = G.T, ca = Math.cos(c.sa), sa = Math.sin(c.sa);
          v.x = c.sx; v.z = c.sz; v.a = c.sa; v.vx = v.vz = 0; c.car = v;
          c.racers = [];
          o.racers.forEach((r, i) => {
            const back = [-8, -8, -15, -15][i], lat = [-T / 2, T / 2, -T / 2, T / 2][i];
            const rv = c.veh(r.type, c.sx + ca * back - sa * lat, c.sz + sa * back + ca * lat, c.sa, { color: r.color });
            c.driver(rv, r.app()); rv.cp = 0; rv.boost = 1; rv.racerName = r.name;
            rv.ai = new G.PursuitDriver(rv, { target: () => { const p = o.cps[Math.min(rv.cp, o.cps.length - 1)]; return { x: G.icx(p[0]), z: G.icx(p[1]) }; }, field: o.key + '0', static: true, avoid: true });
            rv.ai.wait = true; c.racers.push(rv); c.tag(rv, '#ff8a3a');
          });
          c.count = 3.99; c.pcp = 0; c.finished = []; G.Game.freeze = true;
          c.obj(o.label || 'Get ready...');
          if (o.onLine) o.onLine(c);
        },
        update(c, dt) {
          if (G.Game.state !== 'play') return;
          const prev = Math.ceil(c.count); c.count -= dt; const now = Math.ceil(c.count);
          if (now !== prev && now > 0) { G.UI.big(String(now), '', '#ffe14a', 0.8); G.Audio.play('count'); }
          if (c.count <= 0) { G.UI.big('GO!', '', '#3ad13a', 0.8); G.Audio.play('go'); G.Game.freeze = false; c.racers.forEach((r) => (r.ai.wait = false)); c.next(); }
        } },
      { start(c) { const p = o.cps[0]; c.cpm = c.mark(G.icx(p[0]), G.icx(p[1]), { label: 'Checkpoint', r: 6, color: '#3ad13a' }); c.obj('RACE! Checkpoint 1/' + o.cps.length); G.Score.play('chase'); },
        update(c, dt) {
          const v = G.player.vehicle;
          if (!v) { c.out = (c.out || 0) + dt; if (c.out > 8) { c.fail('You left the race.'); return; } } else c.out = 0;
          if (v && v.wrecked) { c.fail('Your car is wrecked.'); return; }
          c.racers.forEach((r) => {
            if (r.cp >= o.cps.length || r.wrecked) return;
            const p = o.cps[r.cp]; r.ai.o.field = o.key + r.cp;
            if (U.dist(r.x, r.z, G.icx(p[0]), G.icx(p[1])) < 9) { r.cp++; if (r.cp >= o.cps.length) { c.finished.push(r); if (c.finished.length === 1 && r.racerName) G.UI.msg(r.racerName + ' crossed the line!', '#ff8a3a', 2.5); } }
            r.boost = r.cp > c.pcp + 1 ? 0.82 : r.cp < c.pcp ? 1.14 : 1.0;
          });
          const p = o.cps[c.pcp];
          if (c.near(G.icx(p[0]), G.icx(p[1]), 8.5)) {
            c.pcp++; G.Audio.play('ok');
            if (c.pcp >= o.cps.length) { const pos = c.finished.length + 1; G.Score.stop(); if (pos === 1) o.win(c); else c.fail('You finished #' + pos + '. ' + (o.loseMsg || '')); return; }
            const q = o.cps[c.pcp]; c.cpm.move(G.icx(q[0]), G.icx(q[1])); c.obj('RACE! Checkpoint ' + (c.pcp + 1) + '/' + o.cps.length + (c.pcp === o.cps.length - 1 ? '  -  FINAL' : ''));
          }
          const ahead = c.racers.filter((r) => r.cp > c.pcp || (r.cp >= o.cps.length)).length;
          G.UI.raceInfo('POS ' + (ahead + 1) + '/' + (c.racers.length + 1));
          if (o.during) o.during(c, dt);
        } },
    ];
  };
  G.raceCleanup = (c) => { G.Score.stop(); (c.racers || []).forEach((r) => { r.ai = null; r.driver = null; r.boost = 1; if (r.riderSprite) r.setRider(null); }); };

  // =====================================================================
  // CHAPTER 1 - Welcome to New Carlington
  // =====================================================================
  M.register({
    id: 'S1', story: true, chapter: 1, title: 'Welcome to New Carlington', giver: 'dre', auto: true, usesDre: true, reward: 500, rep: { brass: 5 }, dre: 5,
    steps: [
      ringStep('dre', () => [
        L('dre', name() + '! You up? Course you up. You been in this city a week and you still sleep like a tourist.'),
        L('dre', 'Meet me at the court on Westside. Two blocks from Rosewood. Look for the yellow circle. You can\'t miss it. Well. You can. Don\'t.'),
      ]),
      { start(c) {
          const ct = loc('court');
          c.data.dre = c.ally('dre', ct.x + 3, ct.z - 1, { follow: false, lines: null });
          c.data.dre.face = Math.PI;
          c.m = c.mark(ct.x + 3, ct.z - 1, { r: 3, label: "Dre'Shawn" });
          c.obj('Meet Dre\'Shawn at the Westside basketball court.');
        },
        update(c) {
          const d = c.data.dre;
          if (c.near(d.x, d.z, 7)) {
            if (G.player.vehicle) { c.obj('Get out and say what\'s up to Dre\'Shawn.'); return; }
            if (c.near(d.x, d.z, 3.2)) c.next();
          }
        } },
      { start(c) {
          c.unmark(c.m); const d = c.data.dre; d.faceTo(G.player.x, G.player.z);
          c.say([
            L('dre', 'Yo! There you are. I been lookin\' all over for you.'),
            L('dre', 'Man, we got some work to handle. Nothing too crazy. Well... hopefully.'),
            P('You always say that.'),
            L('dre', 'And I always come back, don\'t I?', { choices: [
              { text: 'Good to see you too, Dre.', fn: () => { G.Dre.change(3, 'warm welcome'); c.say([L('dre', 'See, THAT\'S the energy. Hug later, work now.')], () => c.next()); } },
              { text: 'What kind of work?', fn: () => c.say([L('dre', 'Straight to business. I respect it. Kinda cold, but I respect it.')], () => c.next()) },
              { text: 'You still owe me twenty bucks.', fn: () => { G.Dre.change(1, 'banter'); c.say([L('dre', '...I don\'t know what you\'re talkin\' about. Never met you. Who is this?'), P('Dre.'), L('dre', 'Aight, aight. I got you Friday. Probably.')], () => c.next()); } },
            ] }),
          ]);
        } },
      { start(c) {
          const dc = loc('dreCar');
          c.data.car = c.veh('muscle', dc.x, dc.z, 0, { color: '#2fae5a', keep: true }); c.data.car.gift = 'brass'; c.data.car.tune.rims = '#e8c547'; c.data.car.setTune({});
          c.say([L('dre', 'First stop, Big Earl. He runs the Brass Knuckle Gym, and he runs... well, us. But first, snacks. My ride\'s right there. You drive.'), L('dre', 'I\'m too pretty to focus on the road.')], () => { c.data.dre.ai.follow = true; });
          c.m = c.mark(dc.x, dc.z, { r: 2, color: '#3fd16a', label: 'Dre\'s Stallion', follow: c.data.car });
          c.obj('Get in Dre\'s green Stallion (or any car). Dre rides shotgun.');
        },
        update(c, dt) {
          const v = c.inCar(), d = c.data.dre;
          keepAboard(c, d, dt);
          if (v && d.ride === v) { c.unmark(c.m); c.next(); }
        } },
      { start(c) { const s = loc('store0'); c.m = c.mark(s.x, s.z, { label: "Kim's Corner Market" }); c.obj('Drive to Kim\'s Corner Market. Dre is "starving".'); c.chatT = 3; c.chatI = 0; },
        update(c, dt) {
          const d = c.data.dre, s = loc('store0');
          keepAboard(c, d, dt);
          chatter(c, d, [
            'So. New Carlington. Six districts. This right here? Westside. Brass country. Green means family.',
            'Eastside is the Leones. Lions on everything. Nice cars, nicer shirts. Do NOT touch the cars.',
            'Downtown\'s all glass and money. Cops love it there. Cops do not love it here.',
            'Old Carlington got the church and a bunch of buildings nobody\'s owned since disco.',
            'The Docks? Don\'t go to the Docks at night. ...We\'re gonna end up at the Docks at night, huh.',
            'South Carlington got the mall, the hospital, and the best wings in the state. Don\'t tell Eastside I said that.',
            'Oh and there\'s a fight club under Old Carlington. I ain\'t tell you that. You heard it from the wind.',
          ], dt);
          const v = c.inCar();
          if (v && c.near(s.x, s.z, 7) && v.speed < 4) c.next();
        } },
      { start(c) {
          c.unmark(c.m); const d = c.data.dre; if (d.ride) d.unboard(); d.ai = null;
          c.sub('dre', 'Hold up. Snack run. Keep it runnin\'.'); c.phase = 0;
          c.obj('Wait for Dre.');
        },
        update(c, dt) {
          const d = c.data.dre, s = loc('store0'), door = s.door;
          if (c.phase === 0) { if (d.moveToward(door.x, door.z, 3) < 1.2) { G.Peds.remove(d); c.phase = 1; c.wt = 0; } }
          else if (c.phase === 1) { c.wt += dt; if (c.wt > 1.5 && !c.said1) { c.said1 = 1; c.sub('player', '...'); } if (c.wt > 5.5) { c.data.dre = c.ally('dre', s.x, s.z, {}); c.sub('dre', 'Got you the spicy chips. Don\'t say I never did nothin\' for you.'); c.phase = 2; } }
          else { keepAboard(c, c.data.dre, dt); if (c.data.dre.ride || (!G.player.vehicle && c.stepT > 9)) c.next(); }
        } },
      { start(c) { const h = loc('brassHQ'); c.m = c.mark(h.x, h.z, { label: 'Brass Knuckle Gym' }); c.obj('Drive to the Brass Knuckle Gym.'); c.chatT = 4; c.chatI = 0; },
        update(c, dt) {
          const d = c.data.dre, h = loc('brassHQ');
          keepAboard(c, d, dt);
          chatter(c, d, ['*crunch* ...You want one? No? More for me.', 'Earl\'s gonna look at you like a used car. That\'s just his face. Don\'t take it personal.', 'Tasha\'s the smart one. Pooh\'s the loud one. Slick\'s the... shiny one.'], dt, 8);
          if (c.near(h.x, h.z, 10)) { c.obj('Park and head inside the gym.'); }
          if (G.space === 'interior' && G.Interiors.lastId === 'gym') c.next();
        } },
      { start(c) { c.unmark(c.m); c.obj(''); c.go = 0.9; },
        update(c, dt) {
          if (G.space !== 'interior') return;
          c.go -= dt; if (c.go > 0 || c.talked) return; c.talked = true;
          c.say([
            L('earl', 'So this is the one Dre won\'t shut up about.'),
            L('dre', 'I shut up sometimes.'),
            L('tasha', 'Name one time.'),
            L('dre', '...I\'m thinkin\'.'),
            L('earl', 'Listen here, ' + name() + '. Westside is family. Brass Knuckles keep these blocks safe. Lately somebody\'s tryin\' real hard to start a war between us and the Leones.'),
            L('tasha', 'Two drive-bys in two weeks. One on our side, one on theirs. Nobody\'s claiming either. That\'s not how gangs work. That\'s how somebody ELSE works.'),
            L('pooh', 'And somebody stole Earl\'s CAR.'),
            L('earl', 'We don\'t talk about the car.'),
            L('earl', 'One question. Why should I trust you?', { choices: [
              { text: 'Because Dre does.', fn: () => { G.Dre.change(3, 'loyalty'); c.say([L('dre', 'Aww. See? Loyal. I\'m gettin\' emotional.'), L('earl', 'Hm. Fair enough. Dre\'s got a nose for good people. And bad snacks.')], () => c.next()); } },
              { text: 'Because I\'m good at what I do.', fn: () => { G.Game.addRep('brass', 3); c.say([L('earl', 'Confidence. Good. We\'ll find out what you\'re good at.')], () => c.next()); } },
              { text: 'You shouldn\'t. Not yet.', fn: () => { G.Game.addRep('brass', 2); G.Dre.change(1); c.say([L('earl', 'Ha! Honest. Haven\'t heard that in this building in ten years. I like you.')], () => c.next()); } },
            ] }),
          ]);
        } },
      { start(c) { c.say([L('earl', 'Stick with Dre. He\'ll show you around. When you\'re ready for real work, find him at the court.'), L('dre', 'Welcome to the family. Kinda. Probationary family.')], () => c.win()); } },
    ],
    onEnter(c, id) { if (id === 'gym') { const p = G.player; const d = G.Interiors.addChar(G.Sprites.CAST.dre.app, p.x + 2, p.z - 1.5, { name: "Dre'Shawn", cast: 'dre', team: 'brass' }); d.face = -Math.PI / 2; } },
    cleanup(c) { if (c.data.car) { c.data.car.mission = false; c.data.car.persist = false; } },
    after() { G.UI.msg('Tip: yellow ★ circles start story chapters. Coloured circles are side jobs.', '#ffe14a', 6); G.UI.msg('Talk to people with E. Dre hangs out at the court.', '#cfd6d8', 6); },
  });

  // =====================================================================
  // CHAPTER 2 - Wheels Up
  // =====================================================================
  M.register({
    id: 'S2', story: true, chapter: 2, title: 'Wheels Up', giver: 'dre', at: 'court', atOff: [6, 2], usesDre: true, reward: 1200, rep: { brass: 8, leon: -6 }, dre: 5,
    req: () => (M.done('S1') ? true : 'Finish chapter 1'),
    retryAt: offset('court', 6, 4),
    intro: () => [
      L('dre', 'Remember Earl\'s car? The one we don\'t talk about?'),
      L('dre', '"The Emerald." Sixty-nine Stallion, green, gold stripes, Earl\'s whole heart on four wheels. Somebody boosted it last week.'),
      L('dre', 'Word is it\'s sittin\' at Eastside Auto. Leones chop shop. We go in, we get it, we bring it home. Nothing too crazy.'),
      P('You said that last time.'),
      L('dre', 'And last time was FINE. Mostly. Let\'s roll.'),
    ],
    steps: [
      { start(c) {
          const p = G.player; c.data.dre = c.ally('dre', p.x + 1.5, p.z + 1, { lines: ['Eastside smell like tacos and trouble.', 'Stay frosty.', 'If anybody asks, we\'re lost tourists.'] });
          const ch = loc('chop'); c.m = c.mark(ch.x, ch.z, { label: 'Eastside Auto' }); c.obj('Grab a car and head to Eastside Auto with Dre.');
        },
        update(c, dt) { keepAboard(c, c.data.dre, dt); const ch = loc('chop'); if (c.near(ch.x, ch.z, 28)) c.next(); } },
      { start(c) {
          c.unmark(c.m); const e = loc('emerald');
          c.data.car = c.veh('emerald', e.x, e.z, Math.PI / 2, {}); c.data.car.gift = 'brass';
          c.guards = [[-4, -3], [4, -2], [0, 4]].map(([dx, dz]) => c.enemy(LEON, e.x + dx, e.z + dz, { faction: 'leon', name: 'Leones', skill: 0.35, range: 9, leash: 30 }));
          c.m = c.mark(e.x, e.z, { r: 3, color: '#3fd16a', label: 'The Emerald', follow: c.data.car });
          c.sub('dre', 'There she is. Look at her. Three Leones on her. I\'ll hold \'em, you grab the car!');
          c.obj('Get The Emerald. The Leones watching it won\'t make it easy.');
        },
        update(c) {
          const v = c.data.car; if (v.wrecked) { c.fail('You wrecked Earl\'s car. You can never go home.'); return; }
          if (G.player.vehicle === v) { c.unmark(c.m); c.next(); }
        } },
      { start(c) {
          const v = c.data.car, d = c.data.dre;
          if (!d.ride && d.down <= 0) d.board(v);
          c.sub('dre', 'GO GO GO! Lowriders on our tail!');
          c.hunters = [hunter(c, 'lowrider', '#7a1f2b', LEON(), [40, 80]), hunter(c, 'lowrider', '#3a1a5a', LEON(), [50, 95])];
          const b = loc('brassCar'); c.dest = c.mark(b.x, b.z, { label: 'Gym', r: 5 });
          c.obj('Bring The Emerald back to the gym. Every dent comes out of your pay.');
          G.Score.play('chase');
        },
        update(c, dt) {
          const v = c.data.car;
          if (v.wrecked) { c.fail('The Emerald is scrap. Earl is going to cry.'); return; }
          G.UI.raceInfo('EMERALD ' + Math.round(v.health / v.type.hp * 100) + '%');
          if (G.player.vehicle !== v) { c.obj('Get back in The Emerald!'); return; }
          c.obj('Bring The Emerald back to the gym. Every dent comes out of your pay.');
          keepAboard(c, c.data.dre, dt);
          chatter(c, c.data.dre, ['Lowriders bouncin\' at us like it\'s a car show!', 'Earl gonna kiss this car. On the mouth. Like, the hood.', 'Hydraulics are NOT a combat feature, Leones!'], dt, 6);
          if (c.near(c.dest.x, c.dest.z, 6) && v.speed < 5) c.next();
        } },
      { start(c) {
          G.Score.stop(); G.UI.raceInfo('');
          const v = c.data.car, f = v.health / v.type.hp; c.data.bonus = Math.round(800 * f / 10) * 10;
          const h = loc('brassHQ'); c.data.earl = c.npc(G.Sprites.CAST.earl.app, h.door.x + 1, h.door.z + 1.5, { name: 'Big Earl', cast: 'earl' });
          c.say([
            L('earl', 'Is that...? Is that my BABY?'),
            L('earl', f > 0.8 ? 'Not a scratch! Not a single scratch! ' + name() + ', you just became my favorite person in this zip code.' : f > 0.45 ? 'She\'s... dinged. She\'s been through some things. So have I. We\'ll heal together.' : 'WHAT DID THEY DO TO HER. ...What did YOU do to her?!'),
            L('dre', 'Leones had her stripped half down. We got her back though. Team effort. Mostly me.'),
            P('Mostly you?'),
            L('dre', 'Emotionally, mostly me.'),
            L('earl', 'Leones took my car. Kids are gonna want to hit back. Tell \'em to hold. Somethin\' about this smells wrong.'),
          ], () => c.win());
        } },
    ],
    cleanup(c) { G.Score.stop(); G.UI.raceInfo(''); if (c.data.car && !c.data.car.wrecked) { c.data.car.gift = 'brass'; } },
  });

  // =====================================================================
  // CHAPTER 3 - Hands On (combat tutorial, then the real thing)
  // =====================================================================
  G.SparAI = class {
    constructor(c, ctx) { this.c = c; this.ctx = ctx; this.cool = 1; this.skill = 0.3; this.slow = 1.35; }
    onHit() { }
    update(dt) {
      const c = this.c, p = G.player, ph = this.ctx.phase, d = G.U.dist(c.x, c.z, p.x, p.z);
      if (c.down > 0) { c.stop(); return; }
      c.lockOn = p; c.faceTo(p.x, p.z);
      if (d > 2.2) c.moveToward(p.x, p.z, 3); else if (d < 1.2) c.moveDir(c.x - p.x, c.z - p.z, 2); else c.stop();
      this.cool -= dt;
      if (ph === 'kick') { c.block(0.3); return; }
      if (ph === 'block' && this.cool <= 0 && d < 2.3) { this.cool = 1.6; c.attack(G.U.pick(['jab', 'cross'])); }
      if (ph === 'dodge' && this.cool <= 0 && d < 2.6) { this.cool = 2.0; c.attack('kick'); }
      if (ph === 'down') G.Combat.fight(c, this, p, dt);
    }
  };
  M.register({
    id: 'S3', story: true, chapter: 3, title: 'Hands On', giver: 'dre', at: 'court', atOff: [6, 2], usesDre: true, usesPooh: true, reward: 900, rep: { brass: 10, leon: -8 }, dre: 5,
    req: () => (M.done('S2') ? true : 'Finish chapter 2'),
    retryAt: offset('court', 0, 2),
    intro: () => [
      L('dre', 'After the Emerald thing, Leones gonna come lookin\'. Earl wants you able to throw hands. Proper.'),
      L('dre', 'So I volunteered. Spar session, right here on the court.'),
      L('dre', 'Rules: no biting, no crying, and don\'t hit the face. It\'s my moneymaker.'),
    ],
    steps: [
      { start(c) {
          const ct = loc('court');
          const d = c.data.dre = c.npc(G.Sprites.CAST.dre.app, ct.x + 2, ct.z, { name: "Dre'Shawn", cast: 'dre', team: 'spar', health: 600, kind: 'ally' });
          d.power = 0.25; d.ai = new G.SparAI(d, c);
          c.setPhase = (ph) => {
            c.phase = ph; c.cnt = 0;
            const O = { kick: 'SPAR 2/5: Dre is blocking. KICK breaks a guard (F / K).', block: 'SPAR 3/5: Hold BLOCK (Q) as Dre swings. Blocks cost stamina.', dodge: 'SPAR 4/5: DODGE (R / L) through Dre\'s kick. Dodging has a moment of no damage.', down: 'SPAR 5/5: Knock Dre down. Hooks and kicks floor people.' };
            c.obj(O[ph]); G.Audio.play('ok');
          };
          c.phase = 'combo'; c.cnt = 0; c.obj('SPAR 1/5: Land a three-hit combo. Tap PUNCH in rhythm (SPACE / J).');
          c.sub('dre', 'Aight, hands up. Hit me with the one-two-three. Jab, cross, hook.');
        },
        update(c, dt) {
          const p = G.player, d = c.data.dre;
          if (c.phase === 'block' && G.player.blocking) c.blockSeen = true;
          if (c.phase === 'dodge' && p.dodgeT > 0 && d.atk && !d.atk.done && U.dist(p.x, p.z, d.x, d.z) < 3.2) { if (!c.dodged) { c.dodged = 1; c.cnt++; c.sub('dre', c.cnt >= 2 ? 'Okay, Matrix. Last thing.' : 'Slippery! Again!'); if (c.cnt >= 2) c.setPhase('down'); } } else c.dodged = 0;
          if (c.phase === 'down' && d.down > 0) { c.next(); }
          if (p.health < 30) p.health = 30; // sparring, not dying
          if (d.health < 200) d.health = 200;
        } },
      { start(c) {
          const d = c.data.dre; d.ai = null; d.stop();
          c.say([L('dre', '*from the floor* ...Okay. OKAY. You got hands. I\'m layin\' down \'cause I want to.'), P('Sure you are.'), L('pooh', 'YO! YO! Lowrider comin\' up the block! Leones!')], () => c.next());
        } },
      { start(c) {
          const ct = loc('court'), d = c.data.dre;
          d.down = 0; d.health = 220; d.maxHealth = 220; d.power = 1; d.team = 'player';
          d.ai = new G.AllyAI(d, { skill: 0.55, follow: true });
          c.data.pooh = c.ally('pooh', ct.x - 5, ct.z + 3, { skill: 0.35, health: 120 });
          const sp = { x: ct.x - 10, z: ct.z - 9 };
          c.lr = c.veh('lowrider', sp.x, sp.z, 0, { color: '#7a1f2b' }); c.lr.noCrime = false;
          c.foes = [0, 1, 2, 3].map((i) => c.enemy(LEON, sp.x + (i % 2 ? 2 : -2), sp.z + 2 + i, { faction: 'leon', name: i === 0 ? 'Leones Captain' : 'Leones', skill: 0.38 + i * 0.03, health: i === 0 ? 130 : 95 }));
          G.UI.bubble(c.foes[0], 'Earl wants his car? Come get the rest of the bill!', 2.5);
          c.sub('dre', 'Here we go. Remember what I taught you. Like, five minutes ago.');
          c.obj('The Leones crashed the court! Fight them off with Dre and Pooh.');
          G.Score.play('rival');
        },
        update(c) {
          const n = c.downCount(c.foes);
          G.UI.raceInfo('LEONES DOWN ' + n + '/' + c.foes.length);
          if (n >= c.foes.length) c.next();
        } },
      { start(c) {
          G.UI.raceInfo(''); G.Score.stop();
          c.say([
            L('pooh', 'WE WON! Westside! Westside!'),
            L('dre', 'Okay but did y\'all see me? The spin move? Nobody saw the spin move?'),
            P('There was no spin move.'),
            L('dre', 'There was a spin move in my HEART.'),
            L('dre', 'Real talk though... that captain said "the rest of the bill." Like somebody\'s sendin\' invoices. Weird.'),
          ], () => c.win());
        } },
    ],
    onPunch(c, t, by, type) {
      const d = c.data.dre, p = G.player;
      if (!d || c.step !== 0) return;
      if (c.phase === 'combo' && t === d && by === p && type === 'hook') { c.sub('dre', 'Ooh! Okay, that\'s a combo. Now I\'m gonna cover up. Break my guard with a KICK.'); c.setPhase('kick'); }
      else if (c.phase === 'kick' && t === d && by === p && type === 'kick') { c.sub('dre', 'Guard broke! Now my turn. Hold BLOCK when I swing.'); c.setPhase('block'); }
      else if (c.phase === 'block' && t === p && by === d && p.blocking) { c.cnt++; if (c.cnt >= 2) { c.cnt = 0; c.sub('dre', 'Good! Now dodge my kick. Tap DODGE when I wind up.'); c.setPhase('dodge'); } else c.sub('dre', 'Blocked! One more.'); }
    },
    cleanup() { G.UI.raceInfo(''); G.Score.stop(); },
  });

  // =====================================================================
  // CHAPTER 4 - Fragile Cargo
  // =====================================================================
  M.register({
    id: 'S4', story: true, chapter: 4, title: 'Fragile Cargo', giver: 'tasha', at: 'brassHQ', atOff: [-5, 3], usesPooh: true, reward: 1400, rep: { brass: 8 }, dre: 2,
    req: () => (M.done('S3') ? true : 'Finish chapter 3'),
    hint: 'Tasha\'s lookin\' for you at the gym. She got the clipboard face on.',
    retryAt: offset('brassCar', 0, 4),
    intro: () => [
      L('tasha', 'Block party Saturday. Southgate Mall gave us the stage, which took me three months of paperwork.'),
      L('tasha', 'Pooh\'s sound system is in the van out back. Get it there in ninety seconds or the permit lady leaves and my paperwork dies.'),
      L('pooh', 'Them speakers are worth more than my LIFE. Drive like you\'re carrying eggs. Expensive eggs.'),
    ],
    steps: [
      { start(c) {
          const b = loc('brassCar'); c.data.van = c.veh('van', b.x, b.z, 0, { color: '#2fae5a' }); c.data.van.gift = 'brass';
          c.data.pooh = c.ally('pooh', b.x + 3, b.z + 2, { skill: 0.3 });
          c.m = c.mark(b.x, b.z, { r: 3, label: 'Van', follow: c.data.van }); c.obj('Get in the van. Pooh is riding with his speakers.');
        },
        update(c, dt) { keepAboard(c, c.data.pooh, dt); if (G.player.vehicle === c.data.van) { c.unmark(c.m); c.next(); } } },
      { start(c) {
          const m = W().curb(2, 11, 'n'); c.dest = c.mark(m.x, m.z, { label: 'Southgate Mall stage', r: 5 });
          c.obj('Get the sound system to Southgate Mall. Keep it in one piece.'); c.timerSet(95, 'The permit lady left. Tasha is drafting your obituary.');
          c.wave = 0; c.waveT = 14;
        },
        update(c, dt) {
          const v = c.data.van;
          if (v.wrecked) { c.fail('The van is toast. So are the speakers.'); return; }
          const f = v.health / v.type.hp, integ = Math.max(0, Math.round((f - 0.4) / 0.6 * 100));
          G.UI.raceInfo('SPEAKERS ' + integ + '%');
          if (integ <= 0) { c.fail('The speakers are destroyed. Pooh is inconsolable.'); return; }
          if (G.player.vehicle !== v) { c.obj('Get back in the van!'); return; }
          c.obj('Get the sound system to Southgate Mall. Keep it in one piece.');
          keepAboard(c, c.data.pooh, dt);
          if (c.lastF !== undefined && c.lastF - f > 0.04 && c.data.pooh.ride) c.sub('pooh', U.pick(['MY SPEAKERS!', 'EGGS! EXPENSIVE EGGS!', 'I felt that in my subwoofer!', 'Tasha gonna kill us. Both of us. Twice.']));
          c.lastF = f;
          c.waveT -= dt;
          if (c.wave < 2 && c.waveT <= 0) { c.wave++; c.waveT = 22; hunter(c, 'chopper', '#1c1c1c', LEON(), [40, 80], { cap: 30 }); hunter(c, 'chopper', '#7a1f2b', LEON(), [50, 90], { cap: 30 }); G.UI.msg('Leones choppers coming in hot!', '#ff8a3a', 2.5); c.sub('pooh', 'Bikes! Why they on BIKES?!'); }
          if (c.near(c.dest.x, c.dest.z, 6) && v.speed < 5) { c.timerClear(); c.data.bonus = integ * 6; c.next(); }
        } },
      { start(c) {
          G.UI.raceInfo('');
          const m = c.dest; c.unmark(c.dest);
          const rv = c.veh('van', m.x + 9, m.z + 4, Math.PI / 2, { color: '#f2f2f2' });
          c.suits = [c.npc(SUIT(), m.x + 7, m.z + 1, { name: 'Man in a suit' }), c.npc(SUIT(), m.x + 10, m.z + 1.5, { name: 'Man in a suit' })];
          c.suits.forEach((s) => s.faceTo(m.x, m.z)); G.UI.bubble(c.suits[0], '*click* *click*', 2);
          c.say([
            L('pooh', 'We made it! ...Yo, who\'s the suits takin\' pictures of the mall?'),
            { who: 'Man in a suit', app: c.suits[0].app, text: 'Nothing to see. Vance Renewal Group. We\'re simply... surveying. Wonderful neighborhood. For now.' },
            P('"For now"?'),
            { who: 'Man in a suit', app: c.suits[0].app, text: 'Enjoy your party.' },
            L('pooh', 'That was mad creepy. Like, horror-movie-opening creepy. I\'m tellin\' Tasha.'),
          ], () => { G.Game.flags.sawSuits = 1; c.win(); });
        } },
    ],
    cleanup() { G.UI.raceInfo(''); },
  });

  // =====================================================================
  // CHAPTER 5 - Fast Lane (street race vs Rico Rapido)
  // =====================================================================
  const S5CPS = [[8, 5], [8, 3], [11, 3], [11, 1], [13, 1], [13, 4], [10, 4], [10, 5], [6, 5]];
  M.register({
    id: 'S5', story: true, chapter: 5, title: 'Fast Lane', giver: 'dre', at: 'court', atOff: [6, 2], reward: 1800, rep: { brass: 6, leon: 4 }, dre: 5,
    req: () => (M.done('S4') ? true : 'Finish chapter 4'),
    retryAt: () => ({ x: G.icx(5) - 2 * G.T, z: G.icx(5) + G.T * 0.5 }),
    intro: () => [
      L('dre', 'Rico Rapido. Leones\' racer. Been tellin\' EVERYBODY Westside can\'t drive.'),
      L('dre', 'He wants a race through Downtown. If we win, the Leones gotta show us respect. Respect is how wars don\'t happen.'),
      L('dre', 'If we lose, I\'m movin\' to Ohio. I left a loaner by the start line. Don\'t ask where I got it.'),
      P('Where\'d you get it?'),
      L('dre', 'I said don\'t ask.'),
    ],
    steps: G.raceSteps({
      key: 'S5', loaner: true, cps: S5CPS,
      start: () => ({ x: G.icx(5) + 3 * G.T, z: G.icx(5) + G.T / 2, a: 0 }),
      racers: [{ type: 'sports', color: '#7a1f2b', name: 'Rico Rapido', app: () => G.Sprites.CAST.rico.app }, { type: 'muscle', color: '#1c1c1c', name: 'Leones', app: LEON }, { type: 'sports', color: '#c9a03a', name: 'Leones', app: LEON }],
      onLine(c) { c.sub('rico', 'Hey Westside! Try to keep my taillights in view. They\'re the red ones.'); },
      during(c, dt) { if (!c.taunt && c.pcp === 4) { c.taunt = 1; c.sub('rico', c.racers[0].cp > c.pcp ? 'Adiós, amigo!' : 'What?! Where\'d YOU come from?!'); } },
      loseMsg: 'Rico won\'t let Westside hear the end of this.',
      win(c) { G.Game.flags.ricoLost = 1; c.say([L('rico', '...You cheated.'), P('How?'), L('rico', 'I don\'t KNOW how! That\'s how good the cheating was!'), L('rico', 'Fine. Respect. Tell Dre\'Shawn I said... nothing. Tell him nothing.'), L('dre', '(phone) I HEARD THAT. Ohio is cancelled!')], () => c.win()); },
    }),
    cleanup(c) { G.raceCleanup(c); },
  });

  // =====================================================================
  // CHAPTER 6 - Quick Stop (Slick's test)
  // =====================================================================
  M.register({
    id: 'S6', story: true, chapter: 6, title: 'Quick Stop', giver: 'slick', at: 'brassHQ', atOff: [6, 4], usesSlick: true, reward: 600, rep: (c) => (c.data.robbed ? { brass: 6 } : { brass: 3 }), dre: (c) => (c.data.robbed ? -15 : 10),
    req: () => (M.done('S5') ? true : 'Finish chapter 5'),
    hint: 'Slick wants you. Outside the gym. I don\'t love it, but go see what he wants.',
    intro: () => [
      L('slick', 'Well, well. Earl\'s new favorite. Let\'s see if you\'re useful or just decorative.'),
      L('slick', 'Kim\'s Corner Market. Kim\'s been "forgettin\'" to pay the neighborhood fee.'),
      L('slick', 'Walk in, empty the register, bring it here. Earl don\'t need to know. Earl don\'t need to know a LOT of things.'),
    ],
    steps: [
      { start(c) { const s = loc('store0'); c.m = c.mark(s.x, s.z, { label: "Kim's Corner Market", r: 2.6 }); c.obj('Go into Kim\'s Corner Market.'); G.Game.flags.robbed = G.Game.flags.robbed || {}; G.Game.flags.robbed[0] = -99999; },
        update(c) { if (G.space === 'interior' && G.Interiors.lastId === 'store' && G.Interiors.door && G.Interiors.door.data.store === 0) { c.unmark(c.m); c.next(); } } },
      { start(c) { c.go = 0.8; c.obj(''); },
        update(c, dt) {
          if (c.asked) { if (c.choice === 'rob' && G.space === 'world') c.fail('You walked out without the money.'); return; }
          c.go -= dt; if (c.go > 0) return; c.asked = true;
          c.say([
            L('kim', 'Welcome! ...Oh. You came from the gym. Slick sent you?'),
            L('kim', 'I pay what I can. Business is slow. Men in suits keep coming, offering to buy my store. They say the gangs will burn it down soon anyway.'),
            L('kim', 'Please. Thirty years I am here.', { choices: [
              { text: 'Empty the register. (Slick gets paid. Dre won\'t like it.)', fn: () => { c.choice = 'rob'; c.obj('Rob the register (walk to it and press E).'); const r = G.Interiors.register; if (r) G.Interiors.hint(r.x, r.z + 2, '#ff5a3a'); } },
              { text: 'Relax, Mr. Kim. I\'m not doing this.', fn: () => { c.choice = 'spare'; c.data.saved = true; G.Game.flags.savedKim = 1; c.say([L('kim', 'You... thank you. Here, take a soda. And listen to me.'), L('kim', 'The suits. Their van says "Vance Renewal Group." Last week one of them was in a car with Slick. Laughing.'), P('With Slick?'), L('kim', 'I am old, not blind.')], () => c.goto(3)); } },
            ] }),
          ]);
        } },
      { start(c) { c.obj('Get out and lose the cops.'); }, update(c) { if (G.space === 'world' && G.Police.level === 0) c.next(); else if (G.space === 'world') c.obj('Lose the cops!'); } },
      { start(c) {
          const h = loc('brassHQ'); c.data.slick = c.npc(G.Sprites.CAST.slick.app, h.x + 6, h.z + 4, { name: 'Slick', cast: 'slick' });
          c.m = c.mark(h.x + 6, h.z + 4, { r: 2.5, label: 'Slick' }); c.obj(c.data.robbed ? 'Bring the cash to Slick.' : 'Go tell Slick no.');
        },
        update(c) {
          if (G.space !== 'world') return;
          if (c.data.robbed && G.Police.level > 0) { c.obj('Lose the cops before you go to Slick.'); return; }
          if (c.near(c.m.x, c.m.z, 3) && !G.player.vehicle && !c.talked) {
            c.talked = true; c.unmark(c.m);
            if (c.data.robbed) c.say([L('slick', 'Look at that. A natural. Here\'s your cut. Rest goes... where it goes.'), L('slick', 'Dre\'s gonna be mad. Dre\'s always mad about somethin\'. Don\'t worry about Dre.')], () => { G.Game.addMoney(-Math.round((c.data.cash || 0) * 0.5)); c.win(); });
            else c.say([L('slick', 'You WHAT?'), P('Kim\'s good people. Find another way.'), L('slick', '..."Good people." Hm. Earl\'s gonna love you. I don\'t.'), L('slick', 'Run along, hero.')], () => c.win());
          }
        } },
    ],
    onRob(c, n, cash) { if (n !== 0 || c.step !== 1 || c.choice === 'spare') return; c.asked = true; c.choice = 'rob'; c.data.robbed = true; c.data.cash = cash; G.Game.flags.robbedKim = 1; c.next(); },
    after(c) { if (c.data.robbed) M.call('dre', [L('dre', 'You robbed KIM? Mr. Kim? The man gave me a free soda when I was nine, ' + name() + '.'), L('dre', 'I... need a minute. Don\'t call me.')]); else M.call('dre', [L('dre', 'Kim called me. CRYING. Happy crying. You told Slick no?'), L('dre', 'That\'s real. That\'s REAL. ...But watch your back. Slick don\'t like the word "no".')]); },
  });

  // =====================================================================
  // CHAPTER 7 - Night Shift (stealth at Pier 9, task force chase)
  // =====================================================================
  M.register({
    id: 'S7', story: true, chapter: 7, title: 'Night Shift', giver: 'tasha', at: 'brassHQ', atOff: [-5, 3], night: true, stealth: 'docksWH', music: 'tension', reward: 2200, rep: { brass: 10 }, dre: 2,
    req: () => (M.done('S6') ? true : 'Finish chapter 6'),
    hint: 'Tasha needs you at the gym. Tonight. She said "tonight" like a movie villain.',
    retryAt: offset('docksWH', -8, 6),
    intro: () => [
      L('tasha', 'Somebody\'s paying both sides to fight. Money leaves a trail. Trails lead to books.'),
      L('tasha', 'Pier 9 warehouse keeps the books for half the Docks. Get me their ledger.'),
      L('tasha', 'Quietly. Crouch (C) and stay out of the flashlights. If they see you, you run.'),
    ],
    steps: [
      { start(c) {
          const w = loc('docksWH'); c.m = c.mark(w.x, w.z, { label: 'Pier 9 Warehouse', r: 2.6 }); c.obj('Break into the Pier 9 warehouse at the Docks.');
          const H = G.Interiors.hooks;
          H.crateLabel = 'Take the ledger';
          H.spotted = () => { if (c.alarm) return; c.alarm = true; G.Audio.play('alarm'); G.UI.msg('SPOTTED! Grab the ledger and get out!', '#ff3a3a', 3); c.timerSet(30, 'Task force security caught you inside.'); };
          H.crate = () => { if (c.data.ledger) return; c.data.ledger = true; G.Audio.play('pickup'); G.UI.msg('Got the ledger!', '#ffe14a', 2); if (G.Interiors.targetRing) G.Interiors.targetRing.visible = false; c.obj('Get out of the warehouse with the ledger!'); };
        },
        update(c) { if (G.space === 'interior' && G.Interiors.lastId === 'warehouse') { c.unmark(c.m); c.next(); } } },
      { start(c) { c.obj(c.alarm ? 'ALARM! Grab the ledger and get out!' : 'Find the ledger (yellow ring). Stay out of the guards\' sight.'); },
        update(c) {
          if (c.data.ledger && G.space === 'world') { c.timerClear(); c.next(); }
          else if (!c.data.ledger && G.space === 'world' && c.stepT > 1) { c.fail('You left without the ledger.'); }
        } },
      { start(c) {
          c.sub('player', 'Black SUVs. No plates. That\'s not Docks security.');
          c.hunters = [hunter(c, 'taskSUV', '#0e0f12', TASK(), [35, 70]), hunter(c, 'taskSUV', '#0e0f12', TASK(), [45, 85])];
          c.obj('Unmarked SUVs! Lose them (get far away) or wreck them.');
          G.Score.play('chase');
        },
        update(c) {
          const n = c.hunters.filter((v) => !v.wrecked && !v.removed).length;
          G.UI.raceInfo('SUVs ' + n);
          if (c.stepT > 6 && lost(c, c.hunters, 150)) c.next();
        } },
      { start(c) { G.UI.raceInfo(''); G.Score.stop(); const h = loc('brassHQ'); c.m = c.mark(h.x, h.z, { label: 'Gym' }); c.obj('Bring the ledger to Tasha at the gym.'); },
        update(c) { if (G.space === 'interior' && G.Interiors.lastId === 'gym') c.next(); } },
      { start(c) { c.go = 0.8; c.obj(''); },
        update(c, dt) {
          if (c.read) return; c.go -= dt; if (c.go > 0) return; c.read = true;
          c.say([
            L('tasha', 'Let me see. ...Shipping, shipping, bribes, bribes... here.'),
            L('tasha', 'Payments every two weeks. To "M.R." From "V.R.G." Countersigned "Cmdr. H."'),
            L('prof', 'V.R.G. Vance Renewal Group. The company buying every building on both sides of the line.'),
            L('earl', 'And Cmdr. H... Commander Hale. Runs that new police task force. The black SUVs.'),
            L('tasha', 'The drive-bys started the week the payments did. Somebody\'s buying a war so they can buy the neighborhood after.'),
            L('earl', 'And somebody in here is cashing the checks. M.R.'),
            L('pooh', 'Who\'s M.R.? ...Mister... Rogers?'),
            L('tasha', 'Pooh.'),
            L('pooh', 'Sorry.'),
          ], () => c.win());
        } },
    ],
    cleanup() { G.UI.raceInfo(''); G.Score.stop(); },
  });

  // =====================================================================
  // CHAPTER 8 - Gone Missing
  // =====================================================================
  M.register({
    id: 'S8', story: true, chapter: 8, title: 'Gone Missing', giver: 'pooh', auto: true, autoDelay: 25, usesDre: true, music: 'rival', reward: 2500, rep: { brass: 10 }, dre: 15,
    req: () => (M.done('S7') ? true : 'Finish chapter 7'),
    retryAt: offset('factoryYard', 18, 10),
    steps: [
      { start(c) { G.Game.flags.dreMissing = 1; if (G.Cine && G.Cine.has('kidnap')) G.Cine.play('kidnap', () => c.next()); else c.next(); } },
      ringStep('pooh', () => [
        L('pooh', name() + '! They took Dre! They TOOK him! Black SUV, guys in red bandanas, threw him in the back like groceries!'),
        P('Red bandanas? The Leones wear burgundy.'),
        L('pooh', 'I don\'t know colors, I was HIDING! They went toward the old textile mill in Old Carlington!'),
        L('pooh', 'Hurry. Please.'),
      ]),
      { start(c) { const f = loc('factoryYard'); c.m = c.mark(f.x, f.z, { label: 'Old Textile Mill' }); c.obj('Get to the old textile mill in Old Carlington. Find Dre.'); },
        update(c) { const f = loc('factoryYard'); if (c.near(f.x, f.z, 30)) c.next(); } },
      { start(c) {
          c.unmark(c.m); const f = loc('factoryYard');
          c.data.dre = c.npc(G.Sprites.CAST.dre.app, f.x, f.z, { name: "Dre'Shawn", cast: 'dre', sit: true, team: 'player', health: 200 });
          c.foes = [[-5, -3], [5, -2], [-4, 4], [4, 5], [0, -6]].map(([dx, dz], i) => c.enemy(FAKE, f.x + dx, f.z + dz, { faction: null, name: i === 0 ? 'Kidnapper' : 'Fake Leon', skill: 0.5, health: 100 }));
          c.sub('dre', 'Took you long enough! These fools ain\'t Leones, they ain\'t even GOOD at bein\' fake!');
          c.obj('Take down the kidnappers.');
        },
        update(c) { const n = c.downCount(c.foes); G.UI.raceInfo('DOWN ' + n + '/' + c.foes.length); if (n >= c.foes.length) c.next(); } },
      { start(c) { G.UI.raceInfo(''); c.m = c.mark(c.data.dre.x, c.data.dre.z, { r: 1.6, label: 'Dre' }); c.obj('Untie Dre\'Shawn.'); c.cd = 0; },
        update(c, dt) {
          c.cd -= dt;
          if (c.cd <= 0 && !G.player.vehicle && U.dist(G.player.x, G.player.z, c.data.dre.x, c.data.dre.z) < 2.2) {
            c.cd = 1.5;
            G.Mini.start('mash', { title: 'UNTIE DRE', hint: 'MASH E TO PULL THE ROPES LOOSE' }, (r) => { if (r.ok) c.next(); else G.UI.msg('Those knots are tight. Try again.', '#ffcc33'); });
          }
        } },
      { start(c) {
          c.unmark(c.m); const d = c.data.dre; d.sitting = false; G.Game.flags.dreMissing = 0;
          c.say([
            L('dre', 'Took you long enough.'),
            L('dre', '...Thank you. For real.'),
            P('Look at their boots. Polished. Police issue.'),
            L('dre', 'Fake Leones in cop boots. Somebody WANTS Brass blamin\' the Leones for this. Hit the Leones back, everybody goes to war.'),
            L('dre', 'And the only people who knew I\'d be alone tonight was... people in the gym.', { choices: [
              { text: 'You okay, Dre?', fn: () => { G.Dre.change(5, 'you checked on him'); c.say([L('dre', 'I\'m good. My pride got a black eye, though. Let\'s go.')], () => c.next()); } },
              { text: 'You\'re heavier than you look, man.', fn: () => { G.Dre.change(2, 'banter'); c.say([L('dre', 'It\'s muscle. Dense, beautiful muscle. Let\'s go before they send more.')], () => c.next()); } },
            ] }),
          ]);
        } },
      { start(c) {
          const d = c.data.dre; d.ai = new G.AllyAI(d, { skill: 0.55, lines: ['Westside. Now. Please.', 'I owe you a soda. A big one.'] }); d.kind = 'ally';
          c.hunters = [hunter(c, 'taskSUV', '#0e0f12', TASK(), [45, 80]), hunter(c, 'taskSUV', '#0e0f12', TASK(), [55, 90])];
          const ct = loc('court'); c.dest = c.mark(ct.x, ct.z, { label: 'The court', r: 5 });
          c.obj('Get Dre back to the Westside court. More SUVs are coming.');
          G.Score.play('chase');
        },
        update(c, dt) {
          const d = c.data.dre;
          if (d.health <= 0) { c.fail('Dre\'Shawn went down.'); return; }
          keepAboard(c, d, dt);
          if (c.near(c.dest.x, c.dest.z, 7) && (d.ride || U.dist(d.x, d.z, c.dest.x, c.dest.z) < 12)) { G.Game.flags.rescued = 1; c.win(); }
        } },
    ],
    cleanup(c, ok) { G.UI.raceInfo(''); G.Score.stop(); if (!ok) G.Game.flags.dreMissing = 0; },
  });

  // =====================================================================
  // CHAPTER 9 - Common Ground
  // =====================================================================
  M.register({
    id: 'S9', story: true, chapter: 9, title: 'Common Ground', giver: 'dre', at: 'court', atOff: [6, 2], usesDre: true, usesSlick: true, reward: 3000, rep: { leon: 20, brass: 5 }, dre: 5,
    req: () => (M.done('S8') ? true : 'Finish chapter 8'),
    retryAt: offset('taqueria', 4, 4),
    intro: () => [
      L('dre', 'I been thinkin\'. About the ledger. "M.R."'),
      L('dre', 'Marcus Reed. Slick. I\'ve known that man since the third grade. He taught me how to ride a bike.'),
      L('dre', 'If Slick\'s gettin\' paid to start a war, the Leones are bein\' played the same as us.'),
      L('dre', 'Sofia Leon wants to talk. El Rey Taqueria, Eastside. Neutral ground. You drive, I\'ll... process my feelings.'),
    ],
    steps: [
      { start(c) {
          const p = G.player; c.data.dre = c.ally('dre', p.x + 1.5, p.z + 1, {});
          const t = loc('taqueria'); c.m = c.mark(t.x, t.z, { label: 'El Rey Taqueria' }); c.obj('Drive Dre to El Rey Taqueria in the Eastside.');
        },
        update(c, dt) { keepAboard(c, c.data.dre, dt); chatter(c, c.data.dre, ['Third grade, man. Third. Grade.', 'If I start cryin\', no I\'m not.', 'Sofia\'s smart. Like, Tasha smart. Don\'t say nothin\' dumb. ...I\'m talkin\' to myself.'], dt, 9); const t = loc('taqueria'); if (c.near(t.x, t.z, 7) && !G.player.vehicle) c.next(); else if (c.near(t.x, t.z, 9)) c.obj('Get out and meet Sofia.'); } },
      { start(c) {
          c.unmark(c.m); const t = loc('taqueria');
          c.data.sofia = c.npc(G.Sprites.CAST.sofia.app, t.x + 2, t.z - 1, { name: 'Sofia Leon', cast: 'sofia', team: 'player', health: 160 });
          c.data.hector = c.npc(G.Sprites.CAST.hector.app, t.x + 4, t.z, { name: 'Hector', cast: 'hector', team: 'player', health: 200 });
          c.say([
            L('sofia', 'Dre\'Shawn. And the famous ' + name() + '. You have two minutes before Hector finishes his burrito.'),
            L('hector', '...'),
            L('hector', '*chews louder*'),
            L('dre', 'We didn\'t hit your nephew\'s car. Somebody\'s payin\' people to make it LOOK like us. And they snatched me wearin\' red bandanas to make it look like y\'all.', { choices: [
              { text: '"We\'re not your enemy. Somebody wants us to think we are."', fn: () => { G.Game.addRep('leon', 5); c.data.calm = 1; c.next(); } },
              { text: '"Your people chased us across Eastside too. Let\'s be honest."', fn: () => { G.Game.addRep('leon', -2); c.say([L('sofia', 'Fair. We were angry. Anger is cheap. Somebody bought a lot of it.')], () => c.next()); } },
            ] }),
          ]);
        } },
      { start(c) {
          c.say([
            L('sofia', 'Show me.'),
            { who: 'LEDGER', text: 'Payments to M.R. ... from V.R.G. ... approved, Cmdr. H.' },
            L('sofia', 'Vance Renewal. They offered my father money for the shop. Twice. The second time it sounded like a threat.'),
            L('sofia', 'My father needs to hear this from you, not from me. St. Jude Church, Old Carlington. Neutral ground for fifty years.'),
            L('sofia', 'Drive me. Hector, follow us. If anyone touches this car, eat them.'),
            L('hector', '...Okay.'),
          ], () => c.next());
        } },
      { start(c) {
          const s = c.data.sofia; s.ai = new G.AllyAI(s, { skill: 0.6, lines: ['Is this how you always drive?', 'Left. LEFT.', 'My father is going to love you. Or shoot you. Fifty-fifty.'] }); s.kind = 'ally';
          const h = c.data.hector; h.ai = new G.AllyAI(h, { skill: 0.5, follow: false });
          const ch = loc('church'); c.dest = c.mark(ch.x, ch.z, { label: 'St. Jude Church', r: 6 });
          c.obj('Drive Sofia to St. Jude Church in Old Carlington. Protect her.'); c.ambush = 0;
        },
        update(c, dt) {
          const s = c.data.sofia;
          if (s.health <= 0) { c.fail('Sofia went down. The truce died with her trust.'); return; }
          keepAboard(c, s, dt); keepAboard(c, c.data.dre, dt);
          if (!c.ambush && c.stepT > 18 && G.player.vehicle) { c.ambush = 1; c.hunters = [hunter(c, 'taskSUV', '#0e0f12', TASK(), [45, 85])]; c.sub('sofia', 'Black SUV! They followed us from the taqueria!'); }
          if (c.near(c.dest.x, c.dest.z, 9)) c.next();
        } },
      { start(c) {
          c.unmark(c.dest); const ch = loc('church');
          c.foes = [[-8, -6], [8, -6], [-9, 4], [9, 5], [0, 9]].map(([dx, dz], i) => c.enemy(TASK, ch.x + dx, ch.z + dz, { name: i === 0 ? 'Task Force Sgt.' : 'Task Force', skill: 0.55, health: 110, power: 1.1 }));
          [c.data.dre, c.data.sofia].forEach((a) => { if (a.ride) a.unboard(); });
          c.sub('dre', 'Out the car! It\'s an ambush! At a CHURCH?!');
          c.obj('Ambush! Fight off the task force at St. Jude.');
          G.Score.play('rival');
        },
        update(c) { const n = c.downCount(c.foes); G.UI.raceInfo('TASK FORCE ' + n + '/' + c.foes.length); if (c.data.sofia.health <= 0) { c.fail('Sofia went down.'); return; } if (n >= c.foes.length) c.next(); } },
      { start(c) {
          G.UI.raceInfo(''); G.Score.stop();
          const ch = loc('church');
          c.data.aurelio = c.npc(G.Sprites.CAST.aurelio.app, ch.x - 3, ch.z + 2, { name: 'Don Aurelio', cast: 'aurelio' });
          c.data.earl = c.npc(G.Sprites.CAST.earl.app, ch.x + 3, ch.z + 2, { name: 'Big Earl', cast: 'earl' });
          c.say([
            L('aurelio', 'Earl.'),
            L('earl', 'Aurelio.'),
            L('aurelio', 'You look old.'),
            L('earl', 'You look older.'),
            L('sofia', 'Papá. Police task force. They tried to kill us on church steps. The same people who are paying to start this war.'),
            L('aurelio', '...Forty years ago, Earl and I boxed in this church basement. He broke my nose. I broke his heart, I won the girl.'),
            L('earl', 'She left you for a dentist.'),
            L('aurelio', 'She left me for a DENTIST. Yes.'),
            L('aurelio', 'Enough. If someone is buying our blood, they will find it is not for sale. The Leones and the Brass Knuckles have a truce. For now.'),
            L('earl', 'For now is plenty.'),
            L('dre', 'Somebody pinch me. Not hard. ' + name() + ', I said not hard.'),
          ], () => { G.Game.flags.truce = 1; c.win(); });
        } },
    ],
    onWin() { G.Game.setTurf(1, 'both'); },
    cleanup() { G.UI.raceInfo(''); G.Score.stop(); },
  });

  // =====================================================================
  // CHAPTER 10 - Brass & Bone (finale)
  // =====================================================================
  const FLEE = [[10, 9], [12, 9], [12, 12], [9, 12], [9, 10], [7, 10], [7, 13], [4, 13], [4, 10], [6, 9], [8, 9]];
  M.register({
    id: 'S10', story: true, chapter: 10, title: 'Brass & Bone', giver: 'earl', at: 'brassHQ', atOff: [-5, 3], usesDre: true, usesSlick: true, night: true, music: 'finale', reward: 10000, rep: { brass: 20, leon: 15 }, dre: 5,
    req: () => (M.done('S9') ? true : 'Finish chapter 9'),
    hint: 'Earl wants everybody at the gym. Both crews. It\'s time.',
    retryAt: offset('docksYard', -20, -10),
    intro: () => [
      L('earl', 'Tonight. Pier 9. Slick\'s meeting Hale\'s people and the Renewal money.'),
      L('tasha', 'A container full of green bandanas, Leones jackets and unregistered guns. Planted at a hundred crime scenes, it ends both crews by Christmas.'),
      L('sofia', 'So we go together. Brass and Leones. Hector is already there. He brought snacks.'),
      L('dre', 'This is it, ' + name() + '. Nothing too crazy. ...Okay, this one\'s crazy. But I\'ll be right there.'),
    ],
    steps: [
      { start(c) { const y = loc('docksYard'); c.m = c.mark(y.x, y.z, { label: 'Pier 9 yard' }); c.obj('Get to the Pier 9 yard at the Docks.'); const p = G.player; c.data.dre = c.ally('dre', p.x + 1.5, p.z + 1, { skill: 0.6, health: 200 }); },
        update(c, dt) { keepAboard(c, c.data.dre, dt); chatter(c, c.data.dre, ['Whatever happens... I\'m glad it\'s you. Weird, right?', 'Slick taught me to ride a bike. I\'m about to teach him to ride the floor.'], dt, 12); const y = loc('docksYard'); if (c.near(y.x, y.z, 26)) c.next(); } },
      { start(c) {
          c.unmark(c.m); const y = loc('docksYard');
          [c.data.dre].forEach((a) => { if (a.ride) a.unboard(); });
          c.data.tasha = c.ally('tasha', y.x - 6, y.z - 4, { skill: 0.55, health: 170 });
          c.data.hector = c.ally('hector', y.x - 4, y.z + 5, { skill: 0.5, health: 260, power: 1.3 });
          c.foes = [[8, -5], [10, 2], [6, 8], [12, -2], [9, 6]].map(([dx, dz], i) => c.enemy(TASK, y.x + dx, y.z + dz, { name: 'Task Force', skill: 0.55, health: 110, power: 1.1 }));
          c.sub('tasha', 'Brass on the left, Leones on the right. GO!');
          c.obj('Take the yard. Brass and Leones, side by side.'); c.wave = 1;
        },
        update(c) {
          const n = c.downCount(c.foes);
          G.UI.raceInfo('TASK FORCE ' + n + '/' + c.foes.length);
          if (n >= c.foes.length && c.wave === 1) {
            c.wave = 2; const y = loc('docksYard');
            c.foes = c.foes.concat([[14, 6], [14, -6], [16, 0], [12, 10]].map(([dx, dz]) => c.enemy(TASK, y.x + dx, y.z + dz, { name: 'Task Force', skill: 0.6, health: 120, power: 1.15 })));
            c.sub('dre', 'More of \'em! Where they keep comin\' from, a clown car?!');
          } else if (n >= c.foes.length && c.wave === 2) c.next();
        } },
      { start(c) {
          G.UI.raceInfo(''); const y = loc('docksYard');
          const v = c.data.scar = c.veh('sports', y.x + 18, y.z, Math.PI, { color: '#2fae5a' }); v.noCrime = false; v.tune.engine = 2; v.setTune({});
          c.driver(v, G.Sprites.CAST.slick.app, fleeAI(v, FLEE, 'S10f'));
          c.tag(v, '#3fd16a', { blip: true, label: 'Slick' });
          c.say([L('slick', '(through the car window) Y\'all were supposed to KILL each other! That was the WHOLE plan!'), L('dre', 'SLICK! Get out the car!'), L('slick', 'Catch me, Dre! Like old times!')], () => { c.obj('Slick is running! Chase his green car and wreck it.'); G.Score.play('chase'); });
        },
        update(c) {
          const v = c.data.scar, p = G.player, t = p.vehicle || p;
          if (G.Game.state !== 'play') return;
          G.UI.raceInfo('SLICK\'S CAR ' + Math.max(0, Math.round(v.health / v.type.hp * 100)) + '%');
          if (U.dist(v.x, v.z, t.x, t.z) > 230) { c.fail('Slick got away.'); return; }
          if (v.health < v.type.hp * 0.3 || v.wrecked) c.next();
        } },
      { start(c) {
          const v = c.data.scar; v.ai = null; v.driver = null; v.ctl.thr = 0; v.ctl.hb = true; G.UI.raceInfo(''); G.Score.play('finale');
          const ca = Math.cos(v.a), sa = Math.sin(v.a);
          const s = c.data.slick = c.enemy(G.Sprites.CAST.slick.app, v.x + sa * 2.2, v.z - ca * 2.2, { name: 'Slick', cast: 'slick', skill: 0.8, health: 280, power: 1.25, range: 40, leash: 200 });
          s.maxHealth = 280;
          if (G.Game.dre >= 50) { const d = c.data.dre; if (!d.removed) { if (d.ride) d.unboard(); d.place(G.player.x + 2, G.player.z + 1); d.health = Math.max(d.health, 150); } c.sub('dre', 'Not without me, Marcus!'); }
          else { const d = c.data.dre; if (d && !d.removed) { if (d.ride) d.unboard(); d.ai = null; G.Peds.remove(d); } c.sub('slick', 'Where\'s your boy Dre? Oh right. He don\'t trust you neither.'); }
          c.say([L('slick', 'Fine. Old school. Hands.'), L('slick', 'You know what Vance pays for a block of Westside? More than Earl made in his LIFE. I just wanted to get paid before the bulldozers came anyway.')], () => c.obj('Beat Slick.'));
          c.lines = 0;
        },
        update(c) {
          const s = c.data.slick, f = s.health / s.maxHealth;
          if (c.lines === 0 && f < 0.7) { c.lines = 1; c.sub('slick', 'You think Earl\'s gonna save this neighborhood? Earl can\'t save his own CAR!'); }
          if (c.lines === 1 && f < 0.4) { c.lines = 2; c.sub('slick', 'Stay down! Why won\'t you STAY DOWN?!'); }
          if (s.health <= 0 || (s.down > 0 && f < 0.12)) c.next();
        } },
      { start(c) {
          G.Score.stop();
          const run = () => c.next();
          if (G.Cine && G.Cine.has('finale')) G.Cine.play('finale', run); else run();
        } },
      { start(c) {
          const d = G.Game.dre, lr = G.Game.rep.leon || 0, n = name();
          const lines = [
            L('hale', 'Nobody move! NCPD Task Force! This is a crime scene and every one of you is under ar-'),
            L('tasha', 'Commander Hale. Before you finish that sentence: copies of your ledger are at the Carlington Courier, Internal Affairs, and the District Attorney\'s fax machine.'),
            L('tasha', 'I sent them an hour ago. I\'m very organized.'),
            L('hale', '...'),
            { who: 'IA Officer', app: G.Sprites.PRESETS.cop(), text: 'Wade Hale, you\'re relieved of duty. Hands where I can see them.' },
            L('sofia', 'And Vance Renewal\'s "surveyors"? The Courier\'s front page tomorrow. Bulldozers don\'t move when the whole city is watching.'),
            L('earl', 'Slick... Marcus. You grew up in my gym.'),
            L('slick', '*from the ground* ...Gym had a leaky roof, Earl.'),
            L('earl', 'It still does. You could\'ve fixed it with us.'),
          ];
          if (d >= 75) lines.push(L('dre', 'Yo. ' + n + '. Come here.'), L('dre', 'A year ago I ain\'t have nobody I\'d jump in front of a car for. Now I got you. Day ones, for real.'), L('dre', 'When this all calms down, we\'re opening a garage. Fix Brass AND Leones cars. "Day Ones Auto." I already made a logo. It\'s us. It\'s just a drawing of us.'));
          else if (d >= 50) lines.push(L('dre', 'We did it, ' + n + '. Nothing too crazy, huh?'), P('You always say that.'), L('dre', 'And I always come back, don\'t I? ...So do you. That\'s why we good.'));
          else if (d >= 25) lines.push(L('dre', 'Good work tonight.'), L('dre', 'We\'re cool. I mean that. Just... I need to sit with some stuff. Kim. Slick. All of it. I\'ll see you around.'));
          else lines.push(L('dre', 'You did right by the city. I\'ll give you that.'), L('dre', 'Not by me, though. Take care of yourself, ' + n + '.'), { who: '', text: 'Dre\'Shawn walks off toward the water without looking back.' });
          if (lr >= 30) lines.push(L('aurelio', 'South Carlington belongs to everybody now. Brass, Leones. Kids can wear what they want there.'), L('earl', 'Old man finally said something smart.'), L('aurelio', 'I always say something smart. You just never listen.'));
          else lines.push(L('aurelio', 'The truce holds. The Leones keep the Eastside. You keep the Westside. Your friend ' + n + ' keeps... whatever they want, it seems.'));
          c.say(lines, () => { G.Game.flags.ending = d >= 75 ? 'dayones' : d >= 50 ? 'homies' : d >= 25 ? 'cool' : 'alone'; c.win(); });
        } },
    ],
    onWin() { G.Game.setTurf(1, (G.Game.rep.leon || 0) >= 30 ? 'both' : 'brass'); G.Game.flags.storyDone = 1; },
    after() { G.UI.credits(); },
    afterDelay: 3,
    cleanup() { G.UI.raceInfo(''); G.Score.stop(); },
  });
})();
