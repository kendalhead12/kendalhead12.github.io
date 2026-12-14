'use strict';
// ============================================================
// Audio: synthesized retro SFX, engine/siren loops, procedural radio
// Drop your own tracks into /music and list them in G.MUSIC_FILES
// (see music/README.txt) to add file-based radio stations.
// ============================================================
G.MUSIC_FILES = G.MUSIC_FILES || []; // e.g. [{ name: 'MY FM 99.9', files: ['music/track1.mp3'] }]

G.Audio = (function () {
  const A = {
    ctx: null, ok: false, master: null, sfx: null, music: null, amb: null, noiseBuf: null,
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch (e) { return; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = 0.9; this.master.connect(c.destination);
      this.sfx = c.createGain(); this.sfx.connect(this.master);
      this.music = c.createGain(); this.music.connect(this.master);
      this.amb = c.createGain(); this.amb.gain.value = 1; this.ambF = c.createBiquadFilter(); this.ambF.type = 'lowpass'; this.ambF.frequency.value = 20000; this.amb.connect(this.ambF); this.ambF.connect(this.sfx);
      this.setVolumes();
      const len = c.sampleRate * 2;
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.brownBuf = c.createBuffer(1, len, c.sampleRate);
      const b = this.brownBuf.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = last * 3.5; }
      this.buildLoops();
      this.ok = true;
    },
    setVolumes() {
      if (!this.ctx) return;
      this.sfx.gain.value = G.settings.sfx;
      this.music.gain.value = G.settings.music * 0.55;
    },
    noiseSrc(buf) { const s = this.ctx.createBufferSource(); s.buffer = buf || this.noiseBuf; s.loop = true; return s; },
    buildLoops() {
      const c = this.ctx;
      // engine
      this.eng = { o1: c.createOscillator(), o2: c.createOscillator(), f: c.createBiquadFilter(), g: c.createGain() };
      this.eng.o1.type = 'sawtooth'; this.eng.o2.type = 'square';
      this.eng.f.type = 'lowpass'; this.eng.f.frequency.value = 500;
      this.eng.g.gain.value = 0;
      this.eng.o3 = c.createOscillator(); this.eng.o3.type = 'sawtooth';
      const ws = c.createWaveShaper(), curve = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 2.5); } ws.curve = curve;
      this.eng.o1.connect(this.eng.f); this.eng.o2.connect(this.eng.f); this.eng.o3.connect(ws); ws.connect(this.eng.f); this.eng.f.connect(this.eng.g); this.eng.g.connect(this.sfx);
      this.eng.o1.start(); this.eng.o2.start(); this.eng.o3.start();
      // helicopter rotor: noise chopped by an LFO
      { const s2 = this.noiseSrc(this.brownBuf), f2 = c.createBiquadFilter(), am = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
        f2.type = 'lowpass'; f2.frequency.value = 600; lfo.frequency.value = 13; lg.gain.value = 0.5; am.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
        this.heliG = c.createGain(); this.heliG.gain.value = 0; s2.connect(f2); f2.connect(am); am.connect(this.heliG); this.heliG.connect(this.sfx); s2.start(); lfo.start(); }
      // tyre screech
      this.scr = { s: this.noiseSrc(), f: c.createBiquadFilter(), g: c.createGain() };
      this.scr.f.type = 'bandpass'; this.scr.f.frequency.value = 2400; this.scr.f.Q.value = 6; this.scr.g.gain.value = 0;
      this.scr.s.connect(this.scr.f); this.scr.f.connect(this.scr.g); this.scr.g.connect(this.sfx); this.scr.s.start();
      // siren
      this.sir = { o: c.createOscillator(), lfo: c.createOscillator(), lg: c.createGain(), g: c.createGain(), f: c.createBiquadFilter() };
      this.sir.o.type = 'square'; this.sir.o.frequency.value = 850; this.sir.lfo.frequency.value = 0.45; this.sir.lg.gain.value = 320;
      this.sir.lfo.connect(this.sir.lg); this.sir.lg.connect(this.sir.o.frequency);
      this.sir.f.type = 'lowpass'; this.sir.f.frequency.value = 1800;
      this.sir.o.connect(this.sir.f); this.sir.f.connect(this.sir.g); this.sir.g.gain.value = 0; this.sir.g.connect(this.sfx);
      this.sir.o.start(); this.sir.lfo.start();
      // traffic ambience
      this.ambT = { s: this.noiseSrc(this.brownBuf), f: c.createBiquadFilter(), g: c.createGain() };
      this.ambT.f.type = 'lowpass'; this.ambT.f.frequency.value = 380; this.ambT.g.gain.value = 0;
      this.ambT.s.connect(this.ambT.f); this.ambT.f.connect(this.ambT.g); this.ambT.g.connect(this.amb); this.ambT.s.start();
      // rain
      this.rain = { s: this.noiseSrc(), f: c.createBiquadFilter(), g: c.createGain() };
      this.rain.f.type = 'highpass'; this.rain.f.frequency.value = 2500; this.rain.g.gain.value = 0;
      this.rain.s.connect(this.rain.f); this.rain.f.connect(this.rain.g); this.rain.g.connect(this.amb); this.rain.s.start();
      // horn
      this.hornG = c.createGain(); this.hornG.gain.value = 0; this.hornG.connect(this.sfx);
      [330, 415].forEach((f) => { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1400; o.connect(fl); fl.connect(this.hornG); o.start(); });
    },
    set(param, v, t = 0.05) { if (this.ctx) param.setTargetAtTime(v, this.ctx.currentTime, t); },
    engine(on, rpm, thr, cls) {
      if (!this.ok) return;
      const k = { Muscle: [0.72, 1.35], Motorcycle: [1.55, 0.9], Sports: [1.2, 1.0], Truck: [0.55, 1.2], SUV: [0.8, 1.1], Lowrider: [0.8, 1.15], Van: [0.85, 1] }[cls] || [1, 1];
      const f = (34 + rpm * 118) * k[0];
      this.set(this.eng.o1.frequency, f); this.set(this.eng.o2.frequency, f * 0.5); this.set(this.eng.o3.frequency, f * 0.25 + Math.sin(this.ctx.currentTime * 31) * 2);
      this.set(this.eng.f.frequency, 260 + rpm * 900 + thr * 380);
      this.set(this.eng.g.gain, on ? (0.045 + thr * 0.05 + rpm * 0.03) * k[1] : 0, 0.08);
    },
    heli(v) { if (this.ok) this.set(this.heliG.gain, G.U.clamp(v, 0, 1) * 0.16, 0.3); },
    skid() { this.skidT = 0.15; },
    setInterior(id) { if (!this.ok) return; this.set(this.ambF.frequency, id ? 300 : 20000, 0.3); this.interior = id; },
    // district ambience: birds by day, crickets at night, ship horns, distant dogs
    ambientTick(dt, d, night, inside) {
      if (!this.ok) return;
      this.ambT2 = (this.ambT2 || 0) - dt;
      if (this.skidT > 0) { this.skidT -= dt; this.screech(0.9); } else if (this.skidT !== undefined && this.skidT > -1) { this.skidT = -2; this.screech(0); }
      if (this.ambT2 > 0 || inside) return;
      this.ambT2 = G.U.rand(1.5, 4);
      const r = Math.random();
      if (night > 0.5) { if (d !== 3 && r < 0.6) for (let i = 0; i < 3; i++) this.tone(4200 + Math.random() * 300, 0.04, 'sine', 0.012, i * 0.09, 0, this.amb); }
      else if ((d === 0 || d === 1 || d === 2) && r < 0.5) { const f = 2400 + Math.random() * 1600; this.tone(f, 0.08, 'sine', 0.02, 0, 1.3, this.amb); this.tone(f * 1.1, 0.06, 'sine', 0.016, 0.12, 0.8, this.amb); }
      if (d === 5 && r > 0.85) { this.tone(110, 2.2, 'sawtooth', 0.05, 0, 0.98, this.amb); this.tone(138, 2.2, 'sawtooth', 0.035, 0, 0.98, this.amb); }
      if ((d === 0 || d === 4) && r > 0.9) { this.tone(520, 0.1, 'square', 0.015, 0, 0.6, this.amb); this.tone(480, 0.12, 'square', 0.015, 0.18, 0.6, this.amb); }
      if (d === 3 && r > 0.75) this.tone(900 + Math.random() * 400, 0.18, 'square', 0.012, 0, 1, this.amb);
    },
    screech(a) { if (this.ok) this.set(this.scr.g.gain, U.clamp(a, 0, 1) * 0.12, 0.05); },
    siren(v) { if (this.ok) this.set(this.sir.g.gain, U.clamp(v, 0, 1) * 0.06, 0.1); },
    ambience(traffic, rain) { if (this.ok) { this.set(this.ambT.g.gain, traffic * 0.18, 0.5); this.set(this.rain.g.gain, rain * 0.09, 0.8); } },
    horn(on) { if (this.ok) this.set(this.hornG.gain, on ? 0.09 : 0, 0.01); },

    // one-shot helpers
    tone(freq, dur, type = 'square', vol = 0.15, when = 0, slide = 0, dest) {
      if (!this.ok) return;
      const c = this.ctx, t = c.currentTime + when;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + 0.02);
    },
    noise(dur, freq = 1000, vol = 0.2, type = 'lowpass', when = 0, dest) {
      if (!this.ok) return;
      const c = this.ctx, t = c.currentTime + when;
      const s = c.createBufferSource(); s.buffer = this.noiseBuf;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.02);
    },
    play(name, vol = 1) {
      if (!this.ok) return;
      switch (name) {
        case 'menu': this.tone(880, 0.05, 'square', 0.08 * vol); break;
        case 'select': this.tone(660, 0.06, 'square', 0.1); this.tone(990, 0.08, 'square', 0.1, 0.06); break;
        case 'back': this.tone(440, 0.08, 'square', 0.1); this.tone(330, 0.1, 'square', 0.08, 0.06); break;
        case 'door': this.noise(0.12, 400, 0.3); this.tone(120, 0.15, 'triangle', 0.2); break;
        case 'crash': this.noise(0.35, 900, 0.45 * vol); this.tone(90, 0.3, 'sawtooth', 0.25 * vol, 0, 0.5); break;
        case 'bump': this.noise(0.12, 600, 0.25 * vol); break;
        case 'punch': this.noise(0.08, 1200, 0.35); this.tone(140, 0.08, 'square', 0.2, 0, 0.6); break;
        case 'whoosh': this.noise(0.12, 2500, 0.08, 'bandpass'); break;
        case 'step': this.noise(0.04, 1800, 0.05 * vol, 'highpass'); break;
        case 'cash': [988, 1319, 1568].forEach((f, i) => this.tone(f, 0.09, 'square', 0.09, i * 0.06)); break;
        case 'pickup': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.08, 'square', 0.09, i * 0.05)); break;
        case 'pass': [523, 659, 784, 659, 784, 1046].forEach((f, i) => this.tone(f, i === 5 ? 0.5 : 0.13, 'square', 0.12, i * 0.13)); [262, 330, 392].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.1, 0.65 + i * 0.01)); break;
        case 'fail': [392, 370, 349, 262].forEach((f, i) => this.tone(f, i === 3 ? 0.6 : 0.2, 'sawtooth', 0.1, i * 0.22)); break;
        case 'wanted': this.tone(700, 0.12, 'square', 0.12); this.tone(1050, 0.18, 'square', 0.12, 0.12); break;
        case 'explode': this.noise(1.2, 500, 0.7); this.tone(60, 1.0, 'sawtooth', 0.4, 0, 0.3); break;
        case 'alarm': for (let i = 0; i < 6; i++) this.tone(i % 2 ? 1200 : 900, 0.16, 'square', 0.1, i * 0.17); break;
        case 'tick': this.tone(1500, 0.03, 'square', 0.08); break;
        case 'ok': this.tone(1046, 0.08, 'square', 0.12); this.tone(1568, 0.12, 'square', 0.12, 0.07); break;
        case 'bad': this.tone(180, 0.25, 'sawtooth', 0.15, 0, 0.7); break;
        case 'thunder': this.noise(2.5, 160, 0.6); break;
        case 'brake': this.noise(0.25, 3000, 0.08, 'bandpass'); break;
        case 'honk': this.tone(370, 0.25, 'square', 0.05 * vol); this.tone(466, 0.25, 'square', 0.05 * vol); break;
        case 'beep': this.tone(1000, 0.1, 'square', 0.12); break;
        case 'count': this.tone(523, 0.25, 'square', 0.15); break;
        case 'go': this.tone(1046, 0.5, 'square', 0.15); break;
        case 'talk': this.tone(300 + Math.random() * 300, 0.03, 'square', 0.04); break;
        case 'punchHeavy': this.noise(0.14, 900, 0.5); this.tone(95, 0.16, 'square', 0.28, 0, 0.5); this.tone(60, 0.2, 'sine', 0.3, 0.01, 0.6); break;
        case 'kickWhoosh': this.noise(0.2, 1400, 0.12, 'bandpass'); break;
        case 'dodge': this.noise(0.16, 3200, 0.08, 'bandpass'); this.noise(0.1, 600, 0.06, 'lowpass', 0.12); break;
        case 'block': this.tone(260, 0.06, 'square', 0.12, 0, 0.8); this.noise(0.05, 2000, 0.15, 'bandpass'); break;
        case 'guardBreak': this.tone(180, 0.25, 'sawtooth', 0.18, 0, 0.4); this.noise(0.2, 1500, 0.3); break;
        case 'ko': [300, 240, 180].forEach((f, i) => this.tone(f, 0.15, 'square', 0.12, i * 0.1)); break;
        case 'phone': for (let i = 0; i < 2; i++) { this.tone(1320, 0.12, 'square', 0.07, i * 0.3); this.tone(1100, 0.12, 'square', 0.07, i * 0.3 + 0.12); } break;
        case 'cheer': this.noise(1.4, 1500, 0.2, 'bandpass'); this.noise(1.0, 800, 0.15, 'bandpass', 0.2); break;
        case 'bell': this.tone(1568, 0.8, 'sine', 0.15); this.tone(2093, 0.6, 'sine', 0.08, 0.01); break;
        case 'hydraulic': this.noise(0.15, 300, 0.2); this.tone(80, 0.12, 'square', 0.1, 0, 2); break;
        case 'unlock': this.tone(220, 0.05, 'square', 0.1); this.tone(330, 0.05, 'square', 0.1, 0.05); this.noise(0.08, 3000, 0.1, 'highpass', 0.1); break;
      }
    },
  };
  const U = G.U;
  return A;
})();

// ============================================================
// Radio: procedural original stations (hip-hop, electronic, funk,
// retro action) + G.Score (cinematic cues) + G.Voice (speech)
// ============================================================
G.Radio = (function () {
  const R = {
    stations: [
      { name: 'BRASS FM 88.4 - HIP-HOP', style: 'hiphop', seed: 21 },
      { name: 'KNC 97.1 NEON DRIVE - ELECTRONIC', style: 'electro', seed: 7 },
      { name: 'LOWRIDER 104.9 - FUNK', style: 'funk', seed: 12 },
      { name: 'RED LINE 93.3 - RETRO ACTION', style: 'action', seed: 5 },
      { name: 'RADIO OFF', style: 'off' },
    ],
    cur: 0, playing: false, step: 0, nextTime: 0, out: null, pattern: null, el: null,
    init() {
      (G.MUSIC_FILES || []).forEach((st) => this.stations.splice(this.stations.length - 1, 0, { name: st.name, style: 'file', files: st.files }));
    },
    start(idx) {
      const A = G.Audio; if (!A.ok) return;
      if (idx !== undefined) this.cur = idx;
      this.stop();
      const st = this.stations[this.cur];
      if (st.style === 'off') return;
      this.playing = true;
      this.out = A.ctx.createGain(); this.out.gain.value = 1; this.out.connect(A.music);
      if (st.style === 'file') {
        try { this.el = new Audio(st.files[Math.floor(Math.random() * st.files.length)]); this.el.loop = true; this.el.volume = G.settings.music; this.el.play().catch(() => { }); } catch (e) { }
        return;
      }
      this.pattern = this.compose(st);
      this.step = 0; this.nextTime = A.ctx.currentTime + 0.08;
    },
    stop() {
      this.playing = false;
      if (this.out) { const o = this.out; try { o.gain.setTargetAtTime(0, G.Audio.ctx.currentTime, 0.05); setTimeout(() => o.disconnect(), 400); } catch (e) { } this.out = null; }
      if (this.el) { this.el.pause(); this.el = null; }
    },
    next() { this.cur = (this.cur + 1) % this.stations.length; this.start(); return this.stations[this.cur].name; },
    name() { return this.stations[this.cur].name; },
    compose(st, fixedSeed) {
      const rng = G.U.rng(st.seed * 1000 + (fixedSeed != null ? fixedSeed : Math.floor(Math.random() * 999)));
      const minor = [0, 2, 3, 5, 7, 8, 10], dorian = [0, 2, 3, 5, 7, 9, 10], penta = [0, 3, 5, 7, 10];
      const p = { style: st.style };
      if (st.style === 'electro') { p.bpm = 118 + rng.int(0, 8); p.root = 45 + rng.int(0, 4); p.scale = minor; p.prog = [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 3]][rng.int(0, 2)]; }
      else if (st.style === 'hiphop') { p.bpm = 88 + rng.int(0, 8); p.root = 41 + rng.int(0, 5); p.scale = penta; p.prog = [[0, 0, 3, 2], [0, 2, 3, 1]][rng.int(0, 1)]; }
      else if (st.style === 'funk') { p.bpm = 104 + rng.int(0, 8); p.root = 40 + rng.int(0, 5); p.scale = dorian; p.prog = [[0, 0, 3, 3], [0, 3, 0, 4], [0, 1, 0, 3]][rng.int(0, 2)]; }
      else { p.bpm = 140 + rng.int(0, 12); p.root = 45 + rng.int(0, 4); p.scale = minor; p.prog = [[0, 5, 6, 4], [0, 0, 5, 6], [0, 3, 6, 4]][rng.int(0, 2)]; }
      const mk = () => { const m = []; let deg = rng.int(0, 4); for (let i = 0; i < 16; i++) { if (rng() < (st.style === 'hiphop' ? 0.3 : st.style === 'funk' ? 0.4 : 0.55)) { deg = G.U.clamp(deg + rng.int(-2, 2), -2, 9); m.push(deg); } else m.push(null); } return m; };
      p.melA = mk(); p.melB = mk();
      p.arp = [0, 2, 4, 2, 0, 4, 2, 4].map((x) => x + (rng() < 0.2 ? 7 : 0));
      p.kick = st.style === 'hiphop' ? [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0] : st.style === 'funk' ? [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0] : [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
      p.snare = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, rng() < 0.5 ? 1 : 0];
      p.funkBass = [0, null, 0, 7, null, 0, 5, null, 0, null, 3, 4, null, 0, 7, 5].map((x) => x);
      return p;
    },
    midi(n) { return 440 * Math.pow(2, (n - 69) / 12); },
    deg(p, d, oct = 0) { const s = p.scale, L = s.length; const o = Math.floor(d / L); return p.root + s[((d % L) + L) % L] + 12 * (o + oct); },
    tick() {
      const A = G.Audio;
      if (!this.playing || !this.pattern || !A.ok) return;
      const p = this.pattern, spb = 60 / p.bpm / 4;
      while (this.nextTime < A.ctx.currentTime + 0.18) {
        R.playStep(p, this.step, this.nextTime, this.out);
        let dt = spb;
        if (p.style === 'hiphop' || p.style === 'funk') dt = this.step % 2 === 0 ? spb * 1.16 : spb * 0.84;
        this.nextTime += dt; this.step++;
      }
    },
    playStep(p, s, t, out) {
      const A = G.Audio, c = A.ctx; if (!out) return;
      const bar = Math.floor(s / 16), st = s % 16, chord = p.prog[bar % p.prog.length];
      const when = Math.max(0, t - c.currentTime);
      const note = (n, dur, type, vol) => A.tone(this.midi(n), dur, type, vol, when, 0, out);
      const intro = p.intro && bar < p.intro;
      if (p.kick[st] && !intro) A.tone(110, 0.18, 'sine', 0.5, when, 0.3, out);
      if (p.snare[st] && !intro) { A.noise(0.14, p.style === 'action' ? 3200 : 2200, 0.22, 'highpass', when, out); A.tone(190, 0.08, 'triangle', 0.15, when, 0.6, out); }
      if ((p.style === 'hiphop' || p.style === 'funk') ? st % 2 === 0 : st % 2 === 1) A.noise(0.03, 8000, 0.05, 'highpass', when, out);
      if (p.style === 'funk' && st % 4 === 2) A.noise(0.08, 6000, 0.04, 'highpass', when, out);
      const bassN = this.deg(p, chord, -1);
      if (p.style === 'electro') { if (st % 2 === 0) note(bassN + (st % 4 === 2 ? 12 : 0), 0.14, 'sawtooth', 0.09); }
      else if (p.style === 'hiphop') { if (st === 0 || st === 7 || st === 10) note(bassN, 0.4, 'triangle', 0.2); }
      else if (p.style === 'funk') { const b = p.funkBass[st]; if (b !== null) note(this.deg(p, chord + b, -1), 0.1, 'square', 0.1); }
      else { note(bassN + (st % 8 === 6 ? 12 : 0), 0.08, 'sawtooth', 0.08); if (st % 4 === 0) A.tone(140 - st * 3, 0.15, 'sine', 0.2, when, 0.6, out); }
      if (p.style === 'electro') { note(this.deg(p, chord + p.arp[st % 8], 1), 0.09, 'square', 0.025); if (st === 0) [0, 2, 4].forEach((d) => note(this.deg(p, chord + d), 1.8, 'sawtooth', 0.018)); }
      else if (p.style === 'hiphop') { if (st === 0 || st === 6) [0, 2, 4].forEach((d) => note(this.deg(p, chord + d, 1), 0.5, 'sine', 0.035)); }
      else if (p.style === 'funk') { if (st === 2 || st === 6 || st === 11 || st === 14) [0, 2, 4, 6].forEach((d) => note(this.deg(p, chord + d, 1), 0.07, 'sawtooth', 0.016)); if (bar % 4 === 3 && (st === 12 || st === 14)) [0, 4].forEach((d) => note(this.deg(p, chord + d, 1), 0.15, 'sawtooth', 0.04)); }
      else { if (st === 0 || st === 3 || st === 6) [0, 4, 7].forEach((d) => note(this.deg(p, chord, 0) + d, 0.25, 'sawtooth', 0.025)); note(this.deg(p, chord + p.arp[st % 8], 2), 0.06, 'square', 0.02); }
      const phrase = [p.melA, p.melA, p.melB, p.melA][bar % 4];
      const m = phrase[st];
      if (m !== null && bar % 8 >= 2 && !intro) note(this.deg(p, chord + m, p.style === 'hiphop' || p.style === 'funk' ? 1 : 2), p.style === 'hiphop' ? 0.3 : 0.12, p.style === 'action' ? 'square' : 'triangle', 0.045);
    },
  };
  return R;
})();

// Cinematic score cues (intro, title, tension, finale) built from the same synth
G.Score = (function () {
  const CUES = {
    night: { style: 'night', bpm: 72, root: 45, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 3, 4] },
    rival: { style: 'action', seed: 9, intro: 1 },
    chase: { style: 'electro', seed: 3 },
    title: { style: 'funk', seed: 77 },
    tension: { style: 'night', bpm: 64, root: 40, scale: [0, 1, 3, 5, 7, 8, 10], prog: [0, 1, 0, 6] },
    finale: { style: 'action', seed: 31 },
    menu: { style: 'hiphop', seed: 44 },
  };
  const S = {
    out: null, p: null, step: 0, next: 0, name: null,
    play(name) {
      const A = G.Audio; if (!A.ok) return;
      this.stop(); const cue = CUES[name]; if (!cue) return;
      this.name = name; this.out = A.ctx.createGain(); this.out.gain.value = 0; this.out.gain.setTargetAtTime(1, A.ctx.currentTime, 0.3); this.out.connect(A.music);
      if (cue.style === 'night') this.p = Object.assign({ pad: true }, cue);
      else { this.p = G.Radio.compose({ style: cue.style, seed: cue.seed }, 1); if (cue.intro) this.p.intro = cue.intro; }
      this.step = 0; this.next = A.ctx.currentTime + 0.05;
    },
    stop(fade = 0.4) {
      if (this.out) { const o = this.out; try { o.gain.setTargetAtTime(0, G.Audio.ctx.currentTime, fade / 3); setTimeout(() => o.disconnect(), fade * 1000 + 300); } catch (e) { } }
      this.out = null; this.p = null; this.name = null;
    },
    tick() {
      const A = G.Audio; if (!this.p || !A.ok) return;
      const p = this.p, spb = 60 / p.bpm / 4;
      while (this.next < A.ctx.currentTime + 0.2) {
        if (p.pad) this.padStep(p, this.step, this.next); else G.Radio.playStep(p, this.step, this.next, this.out);
        let dt = spb; if (p.style === 'hiphop' || p.style === 'funk') dt = this.step % 2 === 0 ? spb * 1.16 : spb * 0.84;
        this.next += dt; this.step++;
      }
    },
    padStep(p, s, t) {
      const A = G.Audio, when = Math.max(0, t - A.ctx.currentTime), out = this.out;
      const bar = Math.floor(s / 16), st = s % 16, ch = p.prog[bar % p.prog.length];
      const deg = (d, o = 0) => { const L = p.scale.length; return p.root + p.scale[((d % L) + L) % L] + 12 * (Math.floor(d / L) + o); };
      const n = (m, dur, type, vol) => A.tone(440 * Math.pow(2, (m - 69) / 12), dur, type, vol, when, 0, out);
      if (st === 0) { [0, 2, 4].forEach((d) => n(deg(ch + d), 4.2, 'sawtooth', 0.012)); n(deg(ch, -1), 4, 'triangle', 0.08); }
      if (st % 4 === 0 && Math.random() < 0.6) n(deg(ch + [0, 2, 4, 6][(s >> 2) % 4], 1), 0.9, 'sine', 0.035);
      if (st === 8 && bar % 2) A.noise(0.6, 300, 0.05, 'lowpass', when, out);
    },
  };
  return S;
})();

// Voices: browser speech synthesis with a distinct voice per character
G.Voice = {
  ok: typeof window !== 'undefined' && 'speechSynthesis' in window,
  pick() {
    if (this.voices || !this.ok) return this.voices;
    try { const v = speechSynthesis.getVoices().filter((x) => /^en/i.test(x.lang)); if (v.length) this.voices = v; } catch (e) { }
    return this.voices;
  },
  say(castId, text) {
    if (!this.ok || !G.settings.voices) return;
    try {
      speechSynthesis.cancel();
      const cd = (G.Sprites.CAST[castId] || {}).voice || (castId === 'player' ? { pitch: 1, rate: 1.05 } : { pitch: 1, rate: 1 });
      const u = new SpeechSynthesisUtterance(String(text).replace(/\*[^*]*\*/g, '').replace(/[—–]/g, ', '));
      u.pitch = cd.pitch; u.rate = cd.rate; u.volume = Math.min(1, G.settings.sfx + 0.2);
      const vs = this.pick();
      if (vs && vs.length) { const i = Math.abs([...castId].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)) % vs.length; u.voice = vs[i]; }
      speechSynthesis.speak(u);
    } catch (e) { }
  },
  stop() { try { if (this.ok) speechSynthesis.cancel(); } catch (e) { } },
};
