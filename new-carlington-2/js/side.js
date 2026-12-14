'use strict';
// ============================================================
// Side jobs for both crews, the underground fight club and
// gym training
// ============================================================
(function () {
  const M = G.Missions, U = G.U, L = G.L, P = G.PL;
  const W = () => G.world, loc = (n) => G.world.locs[n];
  const LEON = () => G.Sprites.PRESETS.leon();
  const leaveStep = { start(c) { c.obj('Head outside.'); }, update(c) { if (G.space === 'world') c.next(); } };
  const truceRep = (o) => () => { const r = Object.assign({}, o); if (G.Game.flags.truce) for (const f in r) if (r[f] < 0) delete r[f]; return r; };

  // ---------------- LEONES: Hector ----------------
  M.register({
    id: 'L1', faction: 'leon', giver: 'hector', title: 'Taco Run', reward: 600, rep: truceRep({ leon: 6, brass: -2 }), replay: true,
    intro: () => [L('hector', '...'), L('hector', 'Three orders. Eastside. Hot.'), L('paco', 'He means you deliver tacos for El Rey before they get cold. Ninety seconds. Hector takes cold tacos personally.'), L('hector', 'Personally.')],
    steps: [leaveStep,
      { start(c) {
          const s = loc('leonCar'); c.bike = c.veh('bike', s.x, s.z, 0, { color: '#7a1f2b' }); c.bike.gift = 'leon';
          c.m = c.mark(s.x, s.z, { r: 2, label: 'Delivery bike', follow: c.bike });
          c.drops = [W().curb(7, 7, 'e'), W().curb(11, 6, 's'), W().curb(12, 8, 'n')].sort(() => Math.random() - 0.5);
          c.obj('Hop on the delivery bike (or any ride).');
        },
        update(c) { if (G.player.vehicle) { c.unmark(c.m); c.next(); } } },
      { start(c) { c.i = 0; c.place = () => { c.clearMarks(); const d = c.drops[c.i]; c.mark(d.x, d.z, { r: 3.5, label: 'Taco order ' + (c.i + 1) + '/3' }); c.obj('Deliver taco order ' + (c.i + 1) + ' of 3.'); }; c.timerSet(95, 'The tacos went cold. Hector is... disappointed.'); c.place(); },
        update(c) {
          const d = c.drops[c.i];
          if (c.near(d.x, d.z, 4.5) && (!G.player.vehicle || G.player.vehicle.speed < 6)) {
            G.Audio.play('cash'); const cu = c.npc(LEON(), d.x + 1.5, d.z, {}); G.UI.bubble(cu, U.pick(['¡Gracias!', 'Still hot! Respect.', 'Tell Hector he\'s a saint.']), 2);
            c.i++; c.timer += 12;
            if (c.i >= c.drops.length) { c.timerClear(); c.win(); return; }
            c.place();
          }
        } },
    ],
  });

  // ---------------- LEONES: Rico's rematch ----------------
  M.register({
    id: 'L2', faction: 'leon', giver: 'rico', title: 'Rapido\'s Rematch', reward: 2000, rep: { leon: 8 }, replay: true,
    req: () => (M.done('S5') ? true : 'After "Fast Lane"'),
    intro: () => [L('rico', 'You got lucky Downtown. Lucky lucky lucky.'), L('rico', 'Eastside and the Docks. My streets. My loop. Eight checkpoints. No loaners this time.')],
    steps: [leaveStep].concat(G.raceSteps({
      key: 'L2', cps: [[10, 6], [13, 6], [13, 9], [13, 12], [10, 12], [10, 9], [8, 9], [8, 6]],
      start: () => ({ x: G.icx(8) + 3 * G.T, z: G.icx(6) + G.T / 2, a: 0 }),
      racers: [{ type: 'sports', color: '#7a1f2b', name: 'Rico Rapido', app: () => G.Sprites.CAST.rico.app }, { type: 'muscle', color: '#c9a03a', name: 'Leones', app: LEON }, { type: 'sports', color: '#1c1c1c', name: 'Leones', app: LEON }],
      onLine(c) { c.sub('rico', 'This time I tuned the car. And my soul.'); },
      loseMsg: 'Rico is unbearable now.',
      win(c) { c.say([L('rico', 'Two times?! TWO TIMES?!'), L('rico', '...Okay. You\'re fast. Don\'t tell anyone I said it. I will deny it with my whole chest.')], () => c.win()); },
    })),
    cleanup(c) { G.raceCleanup(c); },
  });

  // ---------------- LEONES: Paco ----------------
  M.register({
    id: 'L3', faction: 'leon', giver: 'paco', title: 'Sticky Fingers', reward: 2500, rep: truceRep({ leon: 10, brass: -3 }), minRep: { leon: 10 }, dropGarage: 'leonCustoms',
    intro: () => [L('paco', 'The cops impounded my Bajito. My BAJITO. Twelve coats of candy apple!'), L('paco', 'It\'s sitting behind NCPD headquarters Downtown. Get it back to the shop. Without the cops following you. The Don will kill me. Then the cops will kill me. Then the Don again.')],
    steps: [leaveStep,
      { start(c) {
          const s = W().curb(8, 2, 's'); c.car = c.veh('lowrider', s.x, s.z, Math.PI / 2, { color: '#b0122a' }); c.car.lockDiff = 1; c.car.locked = true; c.car.noCrime = false; c.car.gift = null;
          c.m = c.mark(s.x, s.z, { r: 2.5, color: '#e0a83a', label: 'Bajito', follow: c.car }); c.obj('Steal Paco\'s candy-red Bajito from the NCPD impound downtown.');
        },
        update(c) { if (c.car.wrecked) { c.fail('Twelve coats... gone.'); return; } if (G.player.vehicle === c.car) { c.unmark(c.m); G.Police.setMin(2); G.Audio.play('alarm'); G.UI.msg('Impound alarm!', '#ff5a3a', 2); c.next(); } } },
      { start(c) { const g = W().garages.find((x) => x.id === 'leonCustoms'); c.g = g; c.dest = c.mark(g.x, g.z, { label: 'Casa Leon Customs', r: 4, color: '#e0a83a' }); },
        update(c) {
          if (c.car.wrecked) { c.fail('Twelve coats... gone.'); return; }
          if (G.player.vehicle !== c.car) { c.obj('Get back in the Bajito!'); return; }
          c.obj(G.Police.level > 0 ? 'Lose the cops before you go to the shop!' : 'Bring the Bajito to Casa Leon Customs.');
          if (G.Police.level === 0 && c.near(c.dest.x, c.dest.z, 5) && c.car.speed < 4) { c.data.bonus = Math.round(1200 * c.car.health / c.car.type.hp / 10) * 10; G.Game.exitCar(); c.car.locked = true; c.win(); }
        } },
    ],
    onWin() { G.UI.msg('Paco: "MY BABY!"', '#e0a83a', 3); },
  });

  // ---------------- BRASS: Tasha ----------------
  M.register({
    id: 'B1', faction: 'brass', giver: 'tasha', title: 'Corner Patrol', reward: 700, rep: { brass: 5 }, replay: true,
    intro: () => [L('tasha', 'Some wannabes are shaking down a corner store on our side. They wear no colors. Somebody\'s paying them to make us look bad.'), L('tasha', 'Run them off. Don\'t hurt the shopkeeper. Don\'t break anything I have to apologize for.')],
    steps: [leaveStep,
      { start(c) {
          const opts = [[1, 5, 's'], [3, 6, 'e'], [0, 8, 'n'], [4, 8, 's'], [2, 9, 'e'], [5, 6, 'w']];
          const [bx, by, sd] = U.pick(opts), p = W().curb(bx, by, sd);
          c.spot = p; c.m = c.mark(p.x, p.z, { label: 'Corner', r: 4 });
          c.obj('Get to the corner and run off the wannabes.');
        },
        update(c) {
          const p = c.spot;
          if (!c.foes && c.near(p.x, p.z, 30)) {
            c.keeper = c.npc(G.Sprites.PRESETS.clerk(), p.x, p.z, { name: 'Shopkeeper' });
            const app = () => G.Sprites.random(Math.random, { top: U.pick(['hoodie', 'tee']), shirt: U.pick(['#6a6e74', '#3a3d42', '#8a8f96']), acc: U.pick(['none', 'beanie']) });
            c.foes = [0, 1, 2].map((i) => c.enemy(app, p.x + [-2, 2, 0][i], p.z + [1.5, 1.5, -2][i], { name: 'Wannabe', skill: 0.3 + Math.random() * 0.15, health: 80, range: 11 }));
            G.UI.bubble(c.foes[0], 'Pay up, old man!', 2);
          }
          if (c.foes) { const n = c.downCount(c.foes); G.UI.raceInfo('WANNABES ' + n + '/3'); if (n >= 3) { G.UI.raceInfo(''); G.UI.bubble(c.keeper, 'Thank you! Tell Tasha thank you!', 2.5); c.win(); } }
        } },
    ],
    cleanup() { G.UI.raceInfo(''); },
  });
})();

// ============================================================
// G.Side: fight club and training (activities, not missions)
// ============================================================
G.Side = {
  fc: null,
  LADDER: [
    { name: 'Big Tony', skill: 0.3, hp: 90, odds: 1.5, app: { skin: '#e0ac69', hair: '#151515', hairStyle: 'buzz', top: 'tank', shirt: '#f2f2f2', pants: '#3a5f8a', shoes: '#111', acc: 'none' } },
    { name: '"Knuckles" Ng', skill: 0.42, hp: 110, odds: 2, app: { skin: '#e9b98f', hair: '#151515', hairStyle: 'mohawk', top: 'tank', shirt: '#c0392b', pants: '#1c1c1c', shoes: '#111', acc: 'headband', accColor: '#c0392b' } },
    { name: 'Mama Bear', skill: 0.5, hp: 140, odds: 2.5, app: { skin: '#8d5a35', hair: '#3a2a1a', hairStyle: 'ponytail', top: 'tank', shirt: '#2a5d2a', pants: '#2a2a2a', shoes: '#111', acc: 'headband', accColor: '#f2f2f2' } },
    { name: 'Dr. Danger', skill: 0.58, hp: 160, odds: 3, app: { skin: '#f6d7bf', hair: '#c9a03a', hairStyle: 'slick', top: 'button', shirt: '#f2f2f2', pants: '#1c1c1c', shoes: '#111', acc: 'glasses' } },
    { name: 'IRON MIKE-L', skill: 0.72, hp: 210, odds: 4, app: { skin: '#3a2414', hair: '#151515', hairStyle: 'bald', top: 'tank', shirt: '#151515', pants: '#7a1f2b', shoes: '#e8c547', acc: 'chain', accColor: '#e8c547' } },
  ],
  fightClub() {
    const F = G.Game.flags, rank = F.fcRank || 0;
    const who = { who: 'Bookie', app: { skin: '#d39a6a', hair: '#3a3a3a', hairStyle: 'slick', top: 'button', shirt: '#4a3a6a', pants: '#1c1c1c', shoes: '#111', acc: 'fedora' } };
    if (this.fc) { G.UI.dialogue([Object.assign({ text: 'You\'re in a fight right now, genius.' }, who)]); return; }
    if (rank >= this.LADDER.length) {
      G.UI.dialogue([Object.assign({ text: 'Champ! Nobody wants to fight you anymore. You want a rematch with somebody anyway? Purse is smaller.', choices: [
        { text: 'Rematch Iron Mike-L ($300 purse)', fn: () => this.startFight(this.LADDER.length - 1, 0, true) }, { text: 'Nah.', fn: () => { } }] }, who)]);
      return;
    }
    const o = this.LADDER[rank], m = G.Game.money;
    G.UI.dialogue([
      Object.assign({ text: rank === 0 ? 'New face. Welcome to The Cellar. Rules: no weapons, no cops, no crying. Win and you climb the ladder.' : 'Back for more? The crowd loves you. Kinda.' }, who),
      Object.assign({ text: 'Fight ' + (rank + 1) + '/5: ' + o.name + '. Odds ' + o.odds + ' to 1. Purse $' + (150 + rank * 150) + '. Wanna bet on yourself?', choices: [
        { text: 'Bet $100', disabled: m < 100, fn: () => this.startFight(rank, 100) },
        { text: 'Bet $500', disabled: m < 500, fn: () => this.startFight(rank, 500) },
        { text: 'No bet, just fight', fn: () => this.startFight(rank, 0) },
        { text: 'Not tonight.', fn: () => { } }] }, who),
    ]);
  },
  startFight(rank, bet, rematch) {
    const o = this.LADDER[rank], I = G.Interiors, rc = I.ringC; if (!rc) return;
    if (bet) G.Game.addMoney(-bet);
    G.UI.fade(() => {
      const p = G.player; p.place(rc.x - 3, rc.z); p.face = 0; p.health = p.maxHealth; p.stamina = p.maxStamina;
      const c = I.addChar(o.app, rc.x + 3, rc.z, { name: o.name, kind: 'fighter', team: 'enemy', health: o.hp, power: 0.9 + rank * 0.08 });
      c.maxHealth = o.hp; c.face = Math.PI; c.ai = new G.FighterAI(c, { skill: o.skill, range: 30, leash: 30 });
      this.fc = { opp: c, bet, rank, odds: o.odds, rematch, t: 0 };
      G.Audio.play('bell'); G.UI.big('ROUND 1', o.name.toUpperCase(), '#e0a83a', 1.6); G.Audio.play('cheer');
      G.UI.objective('Fight club: beat ' + o.name + '.');
    });
  },
  softKO() {
    const f = this.fc; if (!f) return false;
    this.endFight(false); return true;
  },
  endFight(won) {
    const f = this.fc; if (!f) return; this.fc = null;
    const p = G.player, F = G.Game.flags;
    G.Audio.play('bell'); G.UI.objective('');
    if (f.opp && !f.opp.removed) f.opp.ai = null;
    if (won) {
      const purse = f.rematch ? 300 : 150 + f.rank * 150, pay = Math.round(f.bet * f.odds) + purse;
      G.Game.addMoney(pay); G.Audio.play('cheer');
      if (!f.rematch) F.fcRank = f.rank + 1;
      G.UI.big('YOU WIN', '+' + G.U.money(pay), '#3fd16a', 3);
      G.Game.stats.fcWins = (G.Game.stats.fcWins || 0) + 1;
      if (F.fcRank === this.LADDER.length && !F.fcChamp) { F.fcChamp = 1; G.Game.addRep('brass', 5); G.UI.msg('Cellar Champion! Word gets around...', '#e0a83a', 4); }
    } else {
      p.health = Math.max(30, p.health); p.down = Math.max(p.down, 2.5);
      G.UI.big('KNOCKED OUT', f.bet ? 'Lost your $' + f.bet + ' bet' : 'The crowd boos.', '#ff5a3a', 3);
    }
    setTimeout(() => { if (f.opp && !f.opp.removed) { const i = G.Interiors.chars.indexOf(f.opp); if (i >= 0) G.Interiors.chars.splice(i, 1); f.opp.remove(); } }, 2500);
  },
  update(dt) {
    const f = this.fc; if (!f) return;
    if (G.space !== 'interior' || G.Interiors.lastId !== 'fightclub') { this.fc = null; G.UI.objective(''); G.UI.msg('You walked out of the fight. Bet forfeited.', '#ffcc33'); return; }
    f.t += dt;
    if (f.opp.health <= 0) this.endFight(true);
    else if (Math.random() < dt * 0.3) G.UI.bubbleAt(G.Interiors.ringC.x + G.U.rand(-9, 9), G.Interiors.ringC.z - 8, G.U.pick(['HIT HIM!', 'Ooooh!', 'GET UP!', 'Ha ha!', 'Money on the new kid!', 'BOOO!']), 1.2);
  },
  train() {
    const F = G.Game.flags, day = Math.floor(G.Game.day()), S = G.Game.stats;
    if (F.trainDay !== day) { F.trainDay = day; F.trainN = 0; }
    if (F.trainN >= 3) { G.UI.msg('Your arms are noodles. Train again tomorrow.', '#ffcc33', 2.5); return; }
    G.Mini.start('train', { need: 4, max: 6, speed: 1.25 + (S.power || 1) * 0.15 }, (r) => {
      if (r.cancel) return;
      F.trainN++;
      if (r.ok) {
        S.power = Math.min(1.5, (S.power || 1) + 0.04); S.stam = Math.min(160, (S.stam || 100) + 6);
        G.Game.applyStats(); G.UI.msg('Training paid off: power ' + Math.round(S.power * 100) + '%, stamina ' + S.stam, '#3fd16a', 3);
        G.Audio.play('ok');
      } else G.UI.msg('Sloppy. Earl shakes his head.', '#ffcc33', 2);
    });
  },
};
G.Missions.fightClub = () => G.Side.fightClub();
