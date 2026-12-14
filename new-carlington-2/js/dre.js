'use strict';
// ============================================================
// Dre'Shawn: friendship / rivalry, reactions, phone calls,
// hanging out; plus the named people standing around the city
// and what they say when you talk to them.
// ============================================================
G.Dre = {
  TIERS: [
    { min: 75, name: 'Day Ones', color: '#3fd16a' },
    { min: 50, name: 'Homies', color: '#9aff5a' },
    { min: 25, name: 'Cool', color: '#ffd23f' },
    { min: 0, name: 'Rivals', color: '#ff6a4a' },
  ],
  companion: null, callT: 200, hangT: 0,
  get v() { return G.Game.dre; },
  tier(v = G.Game.dre) { return this.TIERS.find((t) => v >= t.min); },
  change(d, why, quiet) {
    const before = this.tier();
    G.Game.dre = G.U.clamp(Math.round(G.Game.dre + d), 0, 100);
    const after = this.tier();
    if (!quiet) G.UI.msg('Dre\'Shawn ' + (d > 0 ? '▲ +' : '▼ ') + d + (why ? '  ' + why : ''), d > 0 ? '#3fd16a' : '#ff8a6a', 2.6);
    if (after !== before) G.UI.msg('Dre\'Shawn: ' + after.name.toUpperCase(), after.color, 3.5);
    G.Game.stats.dreLog = (G.Game.stats.dreLog || []).concat([[Math.round(G.Game.day() * 10) / 10, d, why || '']]).slice(-12);
  },
  // one-liners that react to what you just did
  react(kind) {
    const t = this.tier().name, n = G.Game.name;
    const R = {
      later: { 'Day Ones': ['Bet. I ain\'t goin\' nowhere.', 'Take your time, I got snacks.'], Homies: ['Cool, cool. Holler at me.', 'Aight, I\'ll be right here. Lookin\' good.'], Cool: ['Hm. Aight.', 'Whenever you ready, I guess.'], Rivals: ['Yeah. Figured.', 'Typical.'] },
      hit: { 'Day Ones': ['YO. That was my FACE, ' + n + '!', 'Okay, okay, I felt that. Why tho?'], Homies: ['Yo! Chill!', 'Bro what is WRONG with you?'], Cool: ['Touch me again. See what happens.', 'Really?'], Rivals: ['Oh you wanna go? We can go.', 'I KNEW it.'] },
      crime: { 'Day Ones': ['Bro... the cops. THE COPS.', 'I love you, but you crazy.'], Homies: ['Aaand now we got heat. Great.', 'Could we NOT do that next time?'], Cool: ['That\'s on you, not me.', 'Leave me out of that.'], Rivals: ['This why I don\'t ride with you.', 'Every. Single. Time.'] },
      crash: { 'Day Ones': ['My SPINE, ' + n + '!', 'Who taught you to drive? Don\'t say me.'], Homies: ['Easy! Easy!', 'Brakes are the OTHER pedal!'], Cool: ['You tryna kill us?', 'Wow.'], Rivals: ['Let me out.', 'Unbelievable.'] },
      win: { 'Day Ones': ['THAT\'S my day one right there!', 'We untouchable, fam!'], Homies: ['Ayyy! Told you we\'d be good!', 'Smooth like butter.'], Cool: ['Not bad. Not bad at all.', 'Aight, you got skills.'], Rivals: ['...Fine. That was decent.', 'Don\'t let it go to your head.'] },
    }[kind];
    if (!R) return null;
    return G.U.pick(R[t]);
  },
  // greeting when you walk up to him
  greet() {
    const F = G.Game.flags, n = G.Game.name, t = this.tier().name, h = G.Game.clock / 60;
    if (F.robbedKim && !F.dreKimTalk) { F.dreKimTalk = 1; return 'Mr. Kim gave me a free soda when I was nine. NINE, ' + n + '. And you stuck him up. I\'m still mad.'; }
    if (F.savedKim && !F.dreKimTalk) { F.dreKimTalk = 1; return 'Kim told me what you did. Or didn\'t do. That\'s real, ' + n + '. That\'s REAL.'; }
    if (F.rescued && !F.dreThanked) { F.dreThanked = 1; return 'I ain\'t gonna get all soft... but you came for me. Nobody comes for nobody out here. Except you.'; }
    if (G.Missions.done('S10')) return G.U.pick(['Look at us. Still standin\'.', 'City feels different, right? Lighter.', 'You want some free advice? Don\'t. Ever. Change.']);
    if (h < 6) return G.U.pick(['It\'s ' + G.U.clock(G.Game.clock) + ', ' + n + '. Why we awake?', 'Night shift. Respect.']);
    return G.U.pick({
      'Day Ones': ['There go my day one!', n + '! My favorite person in this whole zip code.', 'Yo! I was JUST talkin\' about you. Good things. Mostly.'],
      Homies: ['Yo! There you are. I been lookin\' all over for you.', 'What\'s good, ' + n + '?', 'Ayy, look who it is.'],
      Cool: ['Oh. Hey.', 'What\'s up, ' + n + '.', 'You need somethin\'?'],
      Rivals: ['Mm. You.', 'If it ain\'t trouble itself.', 'Say what you gotta say.'],
    }[t]);
  },
  companionLines() {
    const t = this.tier().name;
    return {
      'Day Ones': ['You ever think about how we met? Destiny, man.', 'When this is all over we opening a car wash. "Brass & Bubbles."', 'I got your back. Always.', 'This city loud, but you louder. In a good way.'],
      Homies: ['Nice day for nothin\' to go wrong.', 'You hungry? I\'m hungry.', 'I\'m just sayin\', green is a lifestyle.', 'Pooh think he the next big thing. He might be.'],
      Cool: ['So... what we doin\'?', 'Walkin\'. Cool. Love that.', 'You good?'],
      Rivals: ['I\'m only here \'cause Earl said so.', '...', 'Don\'t touch the radio.'],
    }[t];
  },
  // ----- hanging out -----
  hang() {
    if (this.companion && !this.companion.removed) return;
    const p = G.player, w = G.Cast.find('dre');
    const x = w ? w.x : p.x + 1.5, z = w ? w.z : p.z + 1;
    if (w) G.Cast.despawn('dre');
    const c = G.Peds.ally(G.Sprites.CAST.dre.app, x, z, { name: "Dre'Shawn", cast: 'dre', lines: this.companionLines(), health: 160 });
    c.mission = false; c.persist = true; c.companion = true; c.ai.chatT = 4;
    this.companion = c; this.hangT = 0;
    G.UI.bubble(c, G.U.pick(['Let\'s ride!', 'Say less.', 'I\'m in.']), 2);
    G.UI.objective('Hanging out with Dre\'Shawn. Talk to him to split up.');
  },
  dismiss(line) {
    const c = this.companion; this.companion = null;
    if (!c || c.removed) return;
    if (c.ride) c.unboard();
    if (line) G.UI.bubble(c, line, 2);
    c.persist = false; c.companion = false;
    c.ai = new G.PedAI(c, { bx: 0, by: 0, c: 0 }); c.ai.cur = c.ai.nearestNode() || c.ai.cur; c.ai.mode = 'return'; c.team = null;
    if (!G.Missions.active) G.UI.objective('');
  },
  reset() { this.companion = null; this.callT = 200; this.hangT = 0; },
  update(dt) {
    const c = this.companion;
    if (c) {
      if (c.removed) this.companion = null;
      else {
        this.hangT += dt;
        if (this.hangT > 90) { this.hangT = 0; const day = Math.floor(G.Game.day()), F = G.Game.flags; if ((F.hangDay || -1) !== day) { F.hangDay = day; F.hangN = 0; } if ((F.hangN || 0) < 6) { F.hangN = (F.hangN || 0) + 1; this.change(1, 'hanging out'); } }
        if (c.health < 40 && c.down > 0) { this.dismiss(); G.UI.msg('Dre\'Shawn got knocked out and limped home.', '#ff8a6a', 3); }
        if (G.Missions.active) this.dismiss();
      }
    }
    // the phone: Dre checks in on you
    if (!G.Missions.active && G.Game.started) {
      this.callT -= dt;
      if (this.callT <= 0) {
        this.callT = G.U.rand(260, 420);
        if (G.Missions.calm() && !G.Missions.calls.length && !G.Game.flags.dreMissing) G.Missions.call('dre', this.randomCall());
      }
    }
  },
  randomCall() {
    const next = G.Missions.storyNext(), n = G.Game.name, t = this.tier().name;
    const hint = next && next.giver === 'dre' ? ['Yo, ' + n + '. Swing by the court when you ready. Got somethin\'. Nothing too crazy. Well... hopefully.']
      : next && next.hint ? [next.hint] : null;
    if (hint && Math.random() < 0.7) return hint;
    const bank = {
      'Day Ones': [['Yo! Nothin\'. I just wanted to say what\'s up.', 'Okay bye. Love you, man. In a normal way.'], ['You eat yet? Because I didn\'t. Starlite Diner, Downtown. Their pie is a religious experience.'], ['Pooh made a song about you. It\'s... a lot of rhymes with ' + n + '. Brace yourself.']],
      Homies: [['Ayy, you seen the new Renewal billboards? "A Brighter Carlington." Brighter for WHO?', 'Anyway. Be safe out there.'], ['Yo, if you get bored, I\'m at the court. Bring your jumper. Or don\'t, I\'ll still cook you.'], ['Fresh Cutz got a new barber. Lineups so sharp they legally a weapon. Go see him.']],
      Cool: [['Hey. Just checkin\' you still alive.', 'Cool. Bye.'], ['Earl says you been workin\'. ...That\'s good, I guess.']],
      Rivals: [['Earl told me to call you. So. I called you.', 'This conversation is over.'], ['You know people talk, right? About you. Not good stuff.']],
    }[t];
    return G.U.pick(bank);
  },
};

// ============================================================
// Named people out in the world, and conversations with the cast
// ============================================================
G.Cast = {
  live: {}, t: 0,
  // who stands where, and when
  SPOTS: {
    dre: { at: 'court', off: [3, -1], when: () => !G.Game.flags.dreMissing && !G.Dre.companion && !G.Missions.active?.def.usesDre, idle: ['*dribbles*', 'Swish. Nothin\' but net.', 'Y\'all see that?', 'Ayy!'] },
    pooh: { at: 'court', off: [-3, 2], when: () => G.Game.clock > 480 && G.Game.clock < 1320 && !G.Missions.active?.def.usesPooh, idle: ['🎤 Uh, yeah, uh...', 'Westside, baby!', 'Beat go hard though.'] },
    slick: { at: 'brassHQ', off: [5, 2], when: () => !G.Missions.done('S9') && !G.Missions.active?.def.usesSlick, idle: ['*checks reflection*', 'Clean. Always clean.', 'Money moves only.'] },
  },
  find(id) { const c = this.live[id]; return c && !c.removed ? c : null; },
  despawn(id) { const c = this.live[id]; if (c && !c.removed) G.Peds.remove(c); delete this.live[id]; },
  clear() { for (const k in this.live) this.despawn(k); },
  update(dt) {
    this.t -= dt; if (this.t > 0) return; this.t = 1;
    if (G.space !== 'world' || !G.Game.started) { this.fresh = true; return; }
    const p = G.player;
    for (const id in this.SPOTS) {
      const s = this.SPOTS[id], L = G.world.locs[s.at]; if (!L) continue;
      const x = L.x + s.off[0], z = L.z + s.off[1], d = G.U.dist(x, z, p.x, p.z);
      const want = s.when() && d < 110 && !G.Peds.list.some((c) => c.cast === id && c !== this.live[id]);
      const c = this.find(id);
      if (want && !c) {
        if (G.Game.onScreen(x, z, 1.1) && d > 9 && d < 60 && !this.fresh) continue; // don't pop in on camera (unless you're standing right there)
        const cd = G.Sprites.CAST[id];
        const n = G.Peds.add(new G.Character(cd.app, { x, z, name: cd.name, cast: id, kind: 'npc', team: 'brass', persist: true, health: 200 }));
        n.ai = new G.CastAI(n, s); this.live[id] = n;
      } else if (c && (!want || d > 140)) this.despawn(id);
    }
    this.fresh = false;
  },
  nearTalk() {
    const p = G.player; let best = null, bd = 2.6;
    const cands = Object.values(this.live).filter((c) => !c.removed);
    if (G.Dre.companion && !G.Dre.companion.removed) cands.push(G.Dre.companion);
    for (const c of cands) { if (c.down > 0) continue; const d = G.U.dist(c.x, c.z, p.x, p.z); if (d < bd) { bd = d; best = c; } }
    if (!best) return null;
    return { label: 'Talk to ' + best.name, fn: () => this.talk(best.cast, best) };
  },
  castHere(id) {
    if (id === 'pooh' && G.Missions.active?.def.usesPooh) return false;
    return true;
  },
  // ----------------------------------------------------------
  talk(id, c) {
    if (c && c.faceTo) { c.faceTo(G.player.x, G.player.z); c.talkT = 2; }
    const L = (t, e) => G.L(id, t, e), M = G.Missions, F = G.Game.flags, n = G.Game.name;
    const rep = (f) => G.Game.rep[f] || 0;
    const lines = [];
    const choices = [];
    const busy = !!M.active;
    // jobs this person hands out
    const jobs = M.jobsFrom(id).filter((d) => !(M.done(d.id) && !d.replay));
    if (!busy) jobs.forEach((d) => { const ck = M.check(d), r = M.reward(d); choices.push({ text: 'Job: ' + d.title + (ck.ok ? (r ? '  ' + G.U.money(r) : '') : '  (' + ck.why + ')'), disabled: !ck.ok, fn: () => M.offer(d) }); });
    const bye = { text: 'Later.', fn: () => { } };
    switch (id) {
      case 'dre': {
        if (c && c.companion) {
          lines.push(L(G.U.pick(['Where we goin\'?', 'I\'m right behind you.', 'You good?'])));
          choices.push({ text: 'I gotta handle something solo. Catch you later.', fn: () => { G.Dre.dismiss(G.U.pick(['Bet. Holler at me.', 'Aight, be safe!'])); } });
          choices.push({ text: 'Just checkin\' on you.', fn: () => { G.UI.bubble(c, G.U.pick(G.Dre.companionLines()), 2.5); } });
          break;
        }
        lines.push(L(G.Dre.greet()));
        const next = M.storyNext();
        if (!busy) {
          choices.push({ text: 'Wanna roll with me for a bit?', disabled: G.Dre.tier().name === 'Rivals', fn: () => G.Dre.hang() });
          choices.push({ text: 'Shoot some hoops?', fn: () => this.hoops(c) });
        }
        choices.push({ text: 'What\'s goin\' on around here?', fn: () => G.UI.dialogue(this.dreLore()) });
        choices.push({ text: 'How we doin\', me and you?', fn: () => { const t = G.Dre.tier(); G.UI.dialogue([L({ 'Day Ones': 'Day one. Ride or die. Don\'t make it weird.', Homies: 'We good, fam. We good.', Cool: 'We\'re... cool. Don\'t push it.', Rivals: 'Honestly? I don\'t trust you. Prove me wrong.' }[t.name]), { who: 'FRIENDSHIP', text: 'Dre\'Shawn: ' + G.Game.dre + '/100  -  ' + t.name.toUpperCase() + '.  He remembers what you do: missions you finish, how you treat people, the choices you make.' }]); } });
        if (next && next.giver === 'dre' && !busy) lines.push(L('Also, I got somethin\' for you. Step in the circle when you ready. ★'));
        break;
      }
      case 'slick': {
        lines.push(L(M.done('S6') ? (F.robbedKim ? 'Ayyy, there go my earner! Kim still shakin\'. Beautiful.' : 'Mm. You fumbled the Kim thing. Earl might like you. I don\'t.') : G.U.pick(['Look at this suit. Look at it. Now look at you.', 'You the new face Dre keeps talkin\' about? Hm. We\'ll see.', 'Every war got winners, ' + n + '. Be one.'])));
        if (M.done('S7') && !M.done('S9')) lines.push(L('Heard y\'all found some papers at the docks. Probably fake. People fake stuff all the time.'));
        choices.push({ text: 'What\'s your deal, Slick?', fn: () => G.UI.dialogue([L('My deal? Money don\'t care what color you wear. Remember that, it\'s the only free advice you gettin\'.'), G.PL('Sounds like somethin\' a snake would say.'), L('Snakes live long, baby.')]) });
        break;
      }
      case 'pooh': {
        lines.push(L(G.U.pick(['Yo yo yo! ' + n + ' in the BUILDING!', 'You wanna hear my new verse? ...No? Okay, later.', 'They gon\' know my name one day. Lil\'. Pooh. Remember it.'])));
        const tapes = G.Game.packages.length;
        choices.push({ text: 'About your lost tapes... (' + tapes + '/15 found)', fn: () => this.tapes() });
        break;
      }
      case 'earl': {
        lines.push(L(rep('brass') <= -30 ? 'You got some nerve walkin\' in my gym.' : M.done('S10') ? 'Sit down, ' + n + '. Nothin\' to fight about today. Feels strange. Feels good.' : G.U.pick(['Gloves up, chin down. That goes for life too.', n + '. Good. I got a minute.', 'Hm. You eat today? You look skinny.'])));
        choices.push({ text: 'Tell me about the Brass Knuckles.', fn: () => G.UI.dialogue([L('Started this gym in \'89. Kids needed somewhere to be that wasn\'t the corner. Some of \'em turned the gym INTO a corner. That\'s on me.'), L('Brass Knuckles protect Westside. That\'s the job. We don\'t sell to kids, we don\'t hurt nobody that ain\'t swingin\'.'), L('Leones? Old Aurelio and me used to box. Long time ago. Now look at us.')]) });
        if (M.done('S7') && !M.done('S10')) choices.push({ text: 'What do you make of the ledger?', fn: () => G.UI.dialogue([L('"M.R." gettin\' paid by "V.R.G."... and a Commander H. signin\' off.'), L('Somebody wants Westside and Eastside to bleed each other dry. When a city wants a neighborhood empty, it don\'t send a bulldozer first. It sends a war.')]) });
        choices.push({ text: 'Train with me? (heavy bag)', disabled: busy, fn: () => G.Game.train() });
        break;
      }
      case 'tasha': {
        lines.push(L(rep('brass') <= -30 ? 'I\'m watchin\' you.' : G.U.pick(['Talk. I\'m busy.', 'Clipboard says you\'re useful. Don\'t prove the clipboard wrong.', n + '. Good timing.'])));
        choices.push({ text: 'Why do they call you the brains?', fn: () => G.UI.dialogue([L('Because everybody else in here is the muscle.'), L('Earl swings. Slick talks. Pooh... raps. Somebody has to count, plan and read the fine print.')]) });
        break;
      }
      case 'prof': {
        lines.push(L(G.U.pick(['Ah, ' + n + '. Sit, sit. Knowledge is free, chairs are not.', 'Did you know this gym was a bank in 1931? Vaults make great storage.'])));
        choices.push({ text: 'Teach me something about fighting.', fn: () => G.UI.dialogue([L('Jab, cross, hook. Press punch in rhythm and they chain. The hook drops people.'), L('A kick breaks a block. Hold block to eat a punch on the arms instead of the face. Blocking costs stamina, so watch the yellow bar.'), L('Dodge has a small window where nothing touches you. Use it on a wind-up, then punish.'), L('And never fight four people at once. Fight one person, four times.')]) });
        choices.push({ text: 'Tell me about the city.', fn: () => G.UI.dialogue([L('New Carlington. Six districts, one lie: that anybody\'s in charge.'), L('Downtown builds up. Old Carlington crumbles. The Docks move everything that can\'t be said out loud.'), L('And lately, a company called Vance Renewal buys up anything that sits still long enough.')]) });
        break;
      }
      case 'kim': {
        lines.push(L(F.robbedKim ? 'You! ...Buy something or go. I have a bat now.' : F.savedKim ? n + '! My hero. Take a soda. No, no, it is free. Take two.' : G.U.pick(['Welcome! Everything fresh. Mostly.', 'No loitering. Unless you buy chips.'])));
        if (F.savedKim) choices.push({ text: 'Any more trouble with the suits?', fn: () => G.UI.dialogue([L(M.done('S10') ? 'They took the Renewal sign down this morning. I sold the man a coffee to celebrate. Full price.' : 'They came back. Left a card. "Vance Renewal Group." I used it to fix my table leg.')]) });
        break;
      }
      case 'aurelio': {
        lines.push(L(rep('leon') <= -30 ? 'You are not welcome in my house.' : F.truce ? 'Ah, ' + n + '. The one who made two old men sit at the same table. Sit.' : G.U.pick(['You are the one who runs with Dre\'Shawn. Interesting.', 'In my house, we speak softly. Speak.', 'Respect is paid in small coins, ' + n + '. Every day.'])));
        choices.push({ text: 'Why fight the Brass Knuckles?', fn: () => G.UI.dialogue([L('Fight? I am sixty-three years old. I do not want to fight. But somebody shot up my nephew\'s car on Calle Ocho, and a green bandana was left on the seat.'), L('Earl swears it was not his people. Earl has never lied to me. And yet...'), L('...and yet the bandana.')]) });
        break;
      }
      case 'sofia': {
        lines.push(L(F.truce ? 'Partner. I still can\'t believe that word works.' : rep('leon') <= -30 ? 'Leave. Before my father notices you.' : G.U.pick(['My father thinks in decades. I think in quarters. Talk fast.', 'You\'re not Brass. Not Leones. So what are you?'])));
        choices.push({ text: 'What do you want for the Eastside?', fn: () => G.UI.dialogue([L('A shop that sells cars, not parts of them. Kids who aren\'t scared of the color of a shirt.'), L('And whoever is lighting the fuse between us... I want them to pay for every match.')]) });
        break;
      }
      case 'rico': {
        lines.push(L(M.done('S5') ? (G.Game.flags.ricoLost ? 'The rematch is coming, ' + n + '. Rapido doesn\'t lose twice.' : 'You again? Still slower than me. Barely.') : G.U.pick(['Rico Rapido! Fastest wheels in the 6-1-8. Ask anyone.', 'What, you drive? You look like you drive a minivan.'])));
        break;
      }
      case 'hector': {
        lines.push(L(G.U.pick(['...', 'Hm.', 'You hungry?'])));
        choices.push({ text: 'You don\'t talk much, huh?', fn: () => G.UI.dialogue([L('...'), L('I talk when the food is late.')]) });
        break;
      }
      case 'paco': {
        lines.push(L(G.U.pick(['Yo! You like the paint on the Bajito? Candy apple, twelve coats. TWELVE.', 'I\'m an artist, man. The Don calls me a "mechanic." Ugh.'])));
        break;
      }
      case 'hale': lines.push(L('Move along, citizen.')); break;
      default: lines.push(L('Hey.'));
    }
    choices.push(bye);
    if (busy && id !== 'dre') lines.push(L(G.U.pick(['You look busy. Handle your business.', 'Come back when you\'re done with that.'])));
    lines[lines.length - 1].choices = choices;
    G.UI.dialogue(lines);
  },
  dreLore() {
    const M = G.Missions, L = (t) => G.L('dre', t), n = G.Game.name;
    if (!M.done('S2')) return [L('Okay so. Brass Knuckles, that\'s us. Westside. Earl runs the gym, Tasha runs Earl. Don\'t tell him I said that.'), L('Leones run Eastside. The Don, Sofia, Rico, Hector... they cool on paper. Lately? Everybody\'s jumpy.'), L('Somebody hit a Leones car. Somebody hit one of ours. Now nobody\'s sleepin\'.')];
    if (!M.done('S7')) return [L('Cops been weird. New task force in black SUVs, no plates. They don\'t arrest nobody, they just... watch.'), L('And these Renewal people buyin\' up buildings on both sides of the line? Funny timing.')];
    if (!M.done('S9')) return [L('That ledger got my head spinnin\', ' + n + '. "M.R." ...I know a M.R.'), L('I just don\'t wanna say it out loud yet.')];
    if (!M.done('S10')) return [L('Brass and Leones... at the same table. My grandma would faint.'), L('One more job. Then we find out who\'s really pullin\' the strings.')];
    return [L('It\'s quiet. I don\'t trust quiet. ...Nah, I\'m playin\'. I love quiet.'), L('Go have fun. Race Rico, train with Earl, find Pooh\'s tapes. You earned it.')];
  },
  hoops(c) {
    const day = Math.floor(G.Game.day()), F = G.Game.flags;
    G.Mini.start('train', { title: 'HOOPS WITH DRE', hint: 'SHOOT (E / SPACE) WHEN THE BAR IS IN THE GREEN', need: 5, max: 8, speed: 1.45 }, (r) => {
      if (r.cancel) return;
      if (r.ok) {
        G.UI.dialogue([G.L('dre', G.U.pick(['Okay, OKAY. You got a jumper. Who knew.', 'Splash! Fine, you win this one.', 'I let you win. ...I did not let you win.']))]);
        if (F.hoopDay !== day) { F.hoopDay = day; G.Dre.change(3, 'hoops'); }
      } else {
        G.UI.dialogue([G.L('dre', G.U.pick(['Brick city! Population: you.', 'It\'s aight. Not everybody can be me.', 'You shoot like you mad at the rim.']))]);
        if (F.hoopDay !== day) { F.hoopDay = day; G.Dre.change(1, 'hoops'); }
      }
      if (c && !c.removed) G.UI.bubble(c, r.ok ? 'Rematch tomorrow!' : 'Ha!', 2);
    });
  },
  tapes() {
    const n = G.Game.packages.length, F = G.Game.flags, L = (t) => G.L('pooh', t);
    const lines = [];
    if (!F.tapesExplained) { F.tapesExplained = 1; lines.push(L('Okay so. My demo tapes. Fifteen of \'em. I had \'em in a backpack and the backpack... had a hole.'), L('They all over the city now. Rooftops, alleys, the docks... I don\'t know how one got in a church but it did.'), L('Find \'em and I\'ll pay you. And put you in the liner notes!')); }
    const tiers = [[5, 1500, 't5'], [10, 3000, 't10'], [15, 8000, 't15']];
    let paid = 0;
    tiers.forEach(([need, cash, key]) => { if (n >= need && !F[key]) { F[key] = 1; paid += cash; } });
    if (paid) { G.Game.addMoney(paid); G.Game.addRep('brass', 5, true); lines.push(L(n >= 15 ? 'ALL FIFTEEN! The mixtape is COMPLETE. "Westside Story." Dre already hates the title. Here, take this!' : 'Yo you found ' + n + '?! You a legend. Here, that\'s for you.')); G.Audio.play('cash'); }
    else lines.push(L(n === 0 ? 'Still zero? They glow a little, gold, kinda shiny. You can\'t miss \'em. Well. You can. You did.' : 'You got ' + n + ' so far. ' + (n < 5 ? 'Get me 5 and I got you.' : n < 10 ? 'Ten gets you paid again.' : 'Fifteen and I\'m dropping the album.')));
    G.UI.dialogue(lines);
  },
};

// standing-around brain for named people in the world
G.CastAI = class {
  constructor(c, spot) { this.c = c; this.spot = spot; this.home = { x: c.x, z: c.z }; this.t = G.U.rand(2, 6); this.mad = 0; }
  onHit(x, z, by) {
    if (by !== G.player) return;
    const c = this.c;
    if (c.cast === 'dre') { G.UI.bubble(c, G.Dre.react('hit'), 2); if (!this.hitCd || G.simTime - this.hitCd > 6) { this.hitCd = G.simTime; G.Dre.change(-4, 'you hit him'); } }
    else { this.mad = 8; G.UI.bubble(c, G.U.pick(['Yo what?!', 'Watch it!', 'Oh, it\'s like that?']), 1.6); if (c.faction || c.team === 'brass') G.Game.addRep('brass', -2); }
  }
  update(dt) {
    const c = this.c, p = G.player;
    if (c.down > 0) { c.stop(); return; }
    if (this.mad > 0 && !p.vehicle) { this.mad -= dt; G.Combat.fight(c, this, p, dt); return; }
    c.lockOn = null; G.Combat.release(c);
    const d = G.U.dist(c.x, c.z, p.x, p.z);
    if (d < 5 && !p.vehicle) { c.stop(); c.faceTo(p.x, p.z); }
    else if (G.U.dist(c.x, c.z, this.home.x, this.home.z) > 1.2) c.moveToward(this.home.x, this.home.z, 2.4);
    else c.stop();
    this.t -= dt;
    if (this.t <= 0) { this.t = G.U.rand(6, 12); if (d < 22 && this.spot.idle) G.UI.bubble(c, G.U.pick(this.spot.idle), 2); }
  }
};

// interiors and the main loop reach the cast through the mission system
G.Missions.talk = (id, c) => G.Cast.talk(id, c);
G.Missions.castHere = (id) => G.Cast.castHere(id);
G.Missions.nearTalk = () => G.Cast.nearTalk();
