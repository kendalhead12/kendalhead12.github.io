// Global Dominion — original orchestral-style soundtrack and UI sounds, synthesised with WebAudio.
// Three themes (all original compositions): "Dominion" (menu), "Fields of Industry" (peace), "Iron Front" (war).
const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
// scales as semitone offsets
const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11];
const deg = (root, scale, d, oct = 0) => { const i = ((d % 7) + 7) % 7, o = Math.floor(d / 7); return root + scale[i] + 12 * (o + oct); };

const TRACKS = {
  menu: { root: 62, scale: MINOR, bpm: 66, chords: [[0, 2, 4], [5, 7, 9], [2, 4, 6], [6, 8, 10], [0, 2, 4], [3, 5, 7], [4, 6, 8], [4, 6, 8]],
    melodies: [
      [[4, 2], [5, 1], [4, 1], [2, 2], [0, 2], [2, 3], [1, 1], [0, 4], [7, 2], [6, 1], [4, 1], [5, 2], [4, 2], [2, 3], [3, 1], [4, 4]],
      [[0, 1], [2, 1], [4, 2], [7, 3], [6, 1], [5, 2], [4, 2], [2, 4], [3, 2], [4, 2], [5, 2], [6, 2], [7, 3], [6, 1], [4, 4]],
    ], lead: 'brass', pad: 'strings', perc: 'timpani', arp: false },
  peace: { root: 67, scale: MAJOR, bpm: 84, chords: [[0, 2, 4], [4, 6, 8], [5, 7, 9], [3, 5, 7], [0, 2, 4], [3, 5, 7], [1, 3, 5], [4, 6, 8]],
    melodies: [
      [[2, 1], [4, 1], [7, 2], [6, 1], [4, 1], [5, 2], [4, 1], [2, 1], [3, 2], [2, 2], [1, 2], [2, 1], [4, 1], [7, 3], [8, 1], [7, 2], [6, 2], [4, 4]],
      [[4, 2], [2, 1], [4, 1], [5, 2], [7, 2], [6, 1], [5, 1], [4, 2], [2, 2], [3, 1], [4, 1], [5, 2], [3, 2], [2, 2], [1, 2], [0, 4]],
    ], lead: 'flute', pad: 'strings', perc: null, arp: true },
  war: { root: 60, scale: MINOR, bpm: 112, chords: [[0, 2, 4], [0, 2, 4], [3, 5, 7], [4, 6, 8], [5, 7, 9], [6, 8, 10], [4, 6, 8], [0, 2, 4]],
    melodies: [
      [[4, 1.5], [4, 0.5], [5, 1], [4, 1], [7, 2], [6, 1], [5, 1], [4, 1.5], [3, 0.5], [2, 1], [1, 1], [0, 2], [4, 2], [3, 1.5], [2, 0.5], [3, 1], [4, 1], [5, 2], [4, 2]],
      [[0, 1], [0, 0.5], [0, 0.5], [3, 1], [4, 1], [7, 2], [5, 2], [6, 1.5], [5, 0.5], [4, 1], [3, 1], [4, 4], [2, 1], [3, 1], [4, 2], [7, 3], [6, 1]],
    ], lead: 'brass', pad: 'strings', perc: 'timpani', ostinato: true },
};

export class Audio {
  constructor(settings) {
    this.vol = { music: settings.music ?? 0.35, sfx: settings.sfx ?? 0.5 };
    this.ctx = null; this.track = null; this.next = 0; this.bar = 0;
    const start = () => { this.init(); window.removeEventListener('pointerdown', start); window.removeEventListener('keydown', start); };
    window.addEventListener('pointerdown', start); window.addEventListener('keydown', start);
  }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(ctx.destination);
    this.music = ctx.createGain(); this.music.gain.value = this.vol.music;
    this.sfxG = ctx.createGain(); this.sfxG.gain.value = this.vol.sfx; this.sfxG.connect(this.master);
    // reverb: generated impulse response
    const len = ctx.sampleRate * 2.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.rev = ctx.createConvolver(); this.rev.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.42; const dry = ctx.createGain(); dry.gain.value = 0.75;
    this.music.connect(dry); this.music.connect(this.rev); this.rev.connect(wet); dry.connect(this.master); wet.connect(this.master);
    this.timer = setInterval(() => this.schedule(), 120);
    if (this.want) this.play(this.want);
  }
  setVolumes(m, s) { this.vol = { music: m, sfx: s }; if (this.ctx) { this.music.gain.setTargetAtTime(m, this.ctx.currentTime, 0.2); this.sfxG.gain.setTargetAtTime(s, this.ctx.currentTime, 0.05); } }
  play(name) {
    this.want = name;
    if (!this.ctx || this.trackName === name) return;
    this.trackName = name; this.track = TRACKS[name]; this.bar = 0; this.mel = 0; this.melPos = 0; this.melT = 0;
    this.next = this.ctx.currentTime + 0.3;
  }
  // ---------------------------------------------------------------- sequencer
  schedule() {
    const ctx = this.ctx; if (!ctx || !this.track || this.vol.music <= 0) return;
    if (ctx.state === 'suspended') return;
    const T = this.track, beat = 60 / T.bpm;
    while (this.next < ctx.currentTime + 0.6) {
      const t = this.next, ch = T.chords[this.bar % T.chords.length];
      const barLen = beat * 4;
      // pad chord
      const notes = ch.map(d => deg(T.root, T.scale, d, -1));
      for (const n of notes) this.strings(n, t, barLen * 1.02, 0.05);
      this.strings(deg(T.root, T.scale, ch[0], -2), t, barLen, 0.07);
      // ostinato / arpeggio
      if (T.ostinato) for (let i = 0; i < 8; i++) this.pluck(deg(T.root, T.scale, ch[i % 2 === 0 ? 0 : 2], -1), t + i * beat / 2, beat * 0.45, 0.09, 'sawtooth', 900);
      if (T.arp) for (let i = 0; i < 8; i++) this.pluck(deg(T.root, T.scale, ch[[0, 1, 2, 1][i % 4]] + (i >= 4 ? 7 : 0), 0), t + i * beat / 2, beat * 1.2, 0.07, 'triangle', 3000);
      if (T.perc === 'timpani') { this.timpani(deg(T.root, T.scale, ch[0], -2), t, 0.5); if (this.bar % 2 === 1) this.timpani(deg(T.root, T.scale, 4, -2), t + beat * 3, 0.32); if (T.ostinato) this.timpani(deg(T.root, T.scale, ch[0], -2), t + beat * 2, 0.28); }
      // melody: plays over the bar using the current phrase
      let mt = 0;
      const mel = T.melodies[this.mel % T.melodies.length];
      while (mt < 4 && this.bar >= 2) {
        const [d, len] = mel[this.melPos % mel.length];
        const startT = t + (this.melT + mt) * 0;
        void startT;
        const st = t + mt * beat;
        const dur = len * beat;
        if (T.lead === 'brass') this.brass(deg(T.root, T.scale, d, 0), st, dur * 0.95, 0.075);
        else this.flute(deg(T.root, T.scale, d, 1), st, dur * 0.95, 0.06);
        mt += len; this.melPos++;
        if (this.melPos % mel.length === 0) { this.mel += 1; this.melPos = 0; if (Math.random() < 0.3) this.mel++; break; }
      }
      this.next += barLen;
      this.bar++;
      if (this.bar % 16 === 0 && Math.random() < 0.5) this.bar += 0; // phrase repeat point
    }
  }
  env(g, t, a, peak, dur, rel) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, dur - rel)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
  }
  strings(n, t, dur, vol) {
    const ctx = this.ctx, f = NOTE(n);
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.4;
    for (const det of [-7, 0, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 4.8 + Math.random(); lg.gain.value = 4; lfo.connect(lg); lg.connect(o.detune); o.connect(lp); o.start(t); o.stop(t + dur + 1.4); lfo.start(t); lfo.stop(t + dur + 1.4); }
    lp.connect(g); g.connect(this.music);
    this.env(g, t, 0.45, vol, dur, 1.1);
  }
  brass(n, t, dur, vol) {
    const ctx = this.ctx, f = NOTE(n);
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2;
    lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(2200, t + 0.12); lp.frequency.exponentialRampToValueAtTime(1100, t + dur);
    for (const [type, det] of [['sawtooth', 0], ['sawtooth', 5], ['square', -4]]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + dur + 0.5); }
    lp.connect(g); g.connect(this.music);
    this.env(g, t, 0.07, vol, dur, 0.25);
  }
  flute(n, t, dur, vol) {
    const ctx = this.ctx, f = NOTE(n);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2; const g2 = ctx.createGain(); g2.gain.value = 0.15; o2.connect(g2);
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.2; lg.gain.value = 6; lfo.connect(lg); lg.connect(o.detune);
    const g = ctx.createGain(); o.connect(g); g2.connect(g); g.connect(this.music);
    this.env(g, t, 0.08, vol, dur, 0.3);
    for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + dur + 0.6); }
  }
  pluck(n, t, dur, vol, type = 'triangle', cutoff = 2500) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = NOTE(n);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(this.music); o.start(t); o.stop(t + dur + 0.05);
  }
  timpani(n, t, vol) {
    const ctx = this.ctx, f = NOTE(n);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + 1.7);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 0.25, ctx.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const ns = ctx.createBufferSource(); ns.buffer = nb; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 180; const ng = ctx.createGain(); ng.gain.value = vol * 0.6;
    ns.connect(bp); bp.connect(ng); ng.connect(this.music); ns.start(t);
  }
  // ---------------------------------------------------------------- effects
  sfx(kind) {
    const ctx = this.ctx; if (!ctx || this.vol.sfx <= 0) return;
    const t = ctx.currentTime + 0.01;
    const tone = (f, dt, dur, type = 'sine', v = 0.15) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t + dt); g.gain.exponentialRampToValueAtTime(0.0001, t + dt + dur); o.connect(g); g.connect(this.sfxG); o.start(t + dt); o.stop(t + dt + dur + 0.05); };
    if (kind === 'click') tone(1400, 0, 0.05, 'triangle', 0.08);
    else if (kind === 'order') { tone(660, 0, 0.08, 'square', 0.05); tone(880, 0.07, 0.1, 'square', 0.05); }
    else if (kind === 'note') { tone(1046, 0, 0.35, 'sine', 0.07); tone(1568, 0.05, 0.4, 'sine', 0.04); }
    else if (kind === 'event') { [523, 659, 784].forEach((f, i) => tone(f, i * 0.06, 0.8, 'triangle', 0.07)); }
    else if (kind === 'war') { tone(70, 0, 0.9, 'sine', 0.4); tone(55, 0.15, 1.1, 'sine', 0.35); }
  }
}
