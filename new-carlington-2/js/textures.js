'use strict';
// ============================================================
// Procedural low-res pixel textures (nearest-neighbour filtered)
// ============================================================
G.Tex = (function () {
  const U = G.U;
  const cache = {};

  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function tex(c, wrap = true, mip = false) {
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter;
    if (mip) { t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; }
    else { t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
    if (wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    return t;
  }
  function rgb(hex) {
    const h = hex.replace('#', '');
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }
  function css(r, g, b) { return 'rgb(' + (U.clamp(r, 0, 255) | 0) + ',' + (U.clamp(g, 0, 255) | 0) + ',' + (U.clamp(b, 0, 255) | 0) + ')'; }
  function shade(hex, f) { const c = rgb(hex); return css(c[0] * f, c[1] * f, c[2] * f); }
  function mix(a, b, t) { const x = rgb(a), y = rgb(b); return css(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t); }

  // per-pixel brightness noise
  function noise(ctx, x, y, w, h, base, amt, rng, density = 1) {
    const c = rgb(base);
    ctx.fillStyle = base; ctx.fillRect(x, y, w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (rng() > density) continue;
      const f = 1 + (rng() - 0.5) * amt;
      ctx.fillStyle = css(c[0] * f, c[1] * f, c[2] * f); ctx.fillRect(x + i, y + j, 1, 1);
    }
  }

  // ---------- 3x5 bitmap font ----------
  const F = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
    F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
    K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
    P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
    Z: '111001010100111', 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110',
    4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111',
    9: '111101111001110', ' ': '000000000000000', '-': '000000111000000', '&': '010101010101011', '/': '001001010100100',
    '$': '011110010011110', '.': '000000000000010', '!': '010010010000010', "'": '010010000000000', '+': '000010111010000',
  };
  function drawText(ctx, text, x, y, color, scale = 1) {
    ctx.fillStyle = color;
    text = String(text).toUpperCase();
    for (let i = 0; i < text.length; i++) {
      const g = F[text[i]] || F[' '];
      for (let p = 0; p < 15; p++) if (g[p] === '1') ctx.fillRect(x + (i * 4 + (p % 3)) * scale, y + Math.floor(p / 3) * scale, scale, scale);
    }
  }
  function textWidth(text, scale = 1) { return (String(text).length * 4 - 1) * scale; }

  function sign(text, fg = '#ffffff', bg = '#222222', border = null) {
    const key = 'sign|' + text + fg + bg + border;
    if (cache[key]) return cache[key];
    const w = textWidth(text) + 6, h = 9;
    const c = canvas(w, h), ctx = c.getContext('2d');
    ctx.fillStyle = border || shade(bg, 0.6); ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = bg; ctx.fillRect(1, 1, w - 2, h - 2);
    drawText(ctx, text, 3, 2, fg);
    const t = tex(c, false); t.userData = { w, h };
    return (cache[key] = t);
  }

  // ---------- glow (stepped radial) ----------
  // smooth light falloff (used by street lamps, neon, headlights)
  function smooth(c) { const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; }
  function glow() {
    if (cache.glow) return cache.glow;
    const c = canvas(128, 128), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 63);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,0.78)'); g.addColorStop(0.45, 'rgba(255,255,255,0.32)'); g.addColorStop(0.75, 'rgba(255,255,255,0.09)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    return (cache.glow = smooth(c));
  }

  // ---------- wall textures: 32x32 px = 8x8 world units (2 floors) ----------
  const WALLS = {
    glass: { base: '#38618a', win: '#1c3550', lit: '#ffe39a', cols: 4, rows: 4, ww: 6, wh: 6, frame: '#7e9bbb' },
    glass2: { base: '#3d6b5f', win: '#1a3b33', lit: '#fff1b8', cols: 4, rows: 4, ww: 6, wh: 6, frame: '#7fb2a2' },
    office: { base: '#8d8a83', win: '#28313d', lit: '#ffd77a', cols: 4, rows: 4, ww: 4, wh: 5 },
    office2: { base: '#6e737c', win: '#232a33', lit: '#ffe08a', cols: 4, rows: 4, ww: 5, wh: 4 },
    brick: { base: '#8a3d2c', win: '#262b33', lit: '#ffcf6b', cols: 2, rows: 2, ww: 6, wh: 9, brick: true, sill: '#d8d0c0' },
    brick2: { base: '#6e4a3a', win: '#22262d', lit: '#ffcf6b', cols: 2, rows: 2, ww: 6, wh: 9, brick: true, sill: '#bdb3a0' },
    apartment: { base: '#c7b38a', win: '#37475a', lit: '#ffd98a', cols: 3, rows: 2, ww: 6, wh: 7, balcony: '#6b5b45', ac: true },
    apartment2: { base: '#a8b2b8', win: '#2f3c4a', lit: '#ffd98a', cols: 3, rows: 2, ww: 6, wh: 7, balcony: '#55606a', ac: true },
    house: { base: '#d8c9a3', win: '#3a4b5c', lit: '#ffd27a', cols: 1, rows: 2, ww: 8, wh: 8, siding: true },
    house2: { base: '#a9c4d4', win: '#3a4b5c', lit: '#ffd27a', cols: 1, rows: 2, ww: 8, wh: 8, siding: true },
    house3: { base: '#d4a9a2', win: '#3a4b5c', lit: '#ffd27a', cols: 1, rows: 2, ww: 8, wh: 8, siding: true },
    house4: { base: '#b9d1a6', win: '#3a4b5c', lit: '#ffd27a', cols: 1, rows: 2, ww: 8, wh: 8, siding: true },
    shop: { base: '#c94f3d', win: '#2c3e50', lit: '#fff0b0', shopfront: true },
    shop2: { base: '#3d7cc9', win: '#2c3e50', lit: '#fff0b0', shopfront: true },
    shop3: { base: '#4fa35a', win: '#2c3e50', lit: '#fff0b0', shopfront: true },
    shop4: { base: '#d6a33a', win: '#2c3e50', lit: '#fff0b0', shopfront: true },
    warehouse: { base: '#7c8288', corrugated: true, win: '#2a2f35', lit: '#ffd070', cols: 4, rows: 1, ww: 4, wh: 3, high: true },
    warehouse2: { base: '#8c6d4f', corrugated: true, win: '#2a2f35', lit: '#ffd070', cols: 4, rows: 1, ww: 4, wh: 3, high: true },
    vipers: { base: '#5a2424', corrugated: true, win: '#1a1a1a', lit: '#ff5a3a', cols: 4, rows: 1, ww: 4, wh: 3, high: true },
    factory: { base: '#6b4b3b', win: '#3a3f2f', lit: '#ffc060', cols: 4, rows: 1, ww: 5, wh: 6, brick: true, high: true },
    abandoned: { base: '#4b4740', win: '#0e0e10', lit: '#000000', cols: 3, rows: 2, ww: 6, wh: 7, broken: true },
    club: { base: '#1d1424', win: '#3a1a4a', lit: '#ff3fb4', cols: 2, rows: 2, ww: 10, wh: 3, neon: '#ff3fb4' },
    stucco: { base: '#d9c49b', win: '#2f4a3a', lit: '#ffcf80', cols: 2, rows: 2, ww: 6, wh: 9, arch: true, shutter: '#2f5d3a' },
    stucco2: { base: '#c9a083', win: '#3a2f2a', lit: '#ffcf80', cols: 2, rows: 2, ww: 6, wh: 9, arch: true, shutter: '#6b2f2a' },
    marble: { base: '#d6d1c6', win: '#3a4656', lit: '#ffe3a0', cols: 2, rows: 2, ww: 4, wh: 11, columns: true },
    police: { base: '#c4c8cf', win: '#2b3a55', lit: '#d9e6ff', cols: 4, rows: 4, ww: 4, wh: 5, stripe: '#2a4fa0' },
    hospital: { base: '#e3e3df', win: '#3a6ea5', lit: '#e6f2ff', cols: 4, rows: 4, ww: 5, wh: 5, stripe: '#c0392b' },
    garage: { base: '#6f7378', corrugated: true, win: '#2b2b2b', lit: '#ffcc66', door: true },
    concrete: { base: '#8a8780', win: '#2b2b2b', lit: '#ffd27a', cols: 2, rows: 2, ww: 4, wh: 4 },
    gym: { base: '#7a4232', win: '#1f2a2a', lit: '#fff1b8', cols: 2, rows: 1, ww: 12, wh: 8, brick: true, trim: '#2fae5a', high: true, sill: '#d8d0c0' },
    stone: { base: '#8f8a80', win: '#1a1a24', lit: '#ffd27a', cols: 2, rows: 1, ww: 5, wh: 13, stone: true, gothic: true, stained: true, high: true },
    leon: { base: '#c98f6a', win: '#2a1d18', lit: '#ffc070', cols: 2, rows: 2, ww: 6, wh: 9, arch: true, shutter: '#7a1f2b', trim: '#e0a83a' },
    renewal: { base: '#1f2a3a', win: '#0f1622', lit: '#9fd4ff', cols: 4, rows: 4, ww: 7, wh: 6, frame: '#3a5a7a' },
    hotel: { base: '#e0d6c2', win: '#33404f', lit: '#ffe3a0', cols: 3, rows: 4, ww: 5, wh: 5, columns: true, ac: true },
    projects: { base: '#b59a7a', win: '#2f3540', lit: '#ffd98a', cols: 3, rows: 2, ww: 5, wh: 6, brick: true, ac: true, sill: '#c8c0b0' },
  };
  const ROOFS = {
    court: { base: '#3a6a4a' }, slate: { base: '#4a4e58', shingle: true },
    concrete: { base: '#8f8c84', vents: true }, gravel: { base: '#77736a', speck: true }, tar: { base: '#3f3e3c', patch: true },
    metal: { base: '#8a9097', ribs: true }, metal2: { base: '#9a6a48', ribs: true }, red: { base: '#8a3b2d', ribs: true },
    shingle: { base: '#7a3328', shingle: true }, shingle2: { base: '#4f5257', shingle: true }, shingle3: { base: '#5e4a35', shingle: true },
    garden: { base: '#4d7a3a', speck: true }, helipad: { base: '#7d7a73', heli: true }, white: { base: '#cfcfc9', vents: true },
  };

  // 64x64 px = 8x8 world units (2 floors): every design pixel is 2x2, with 1px detail on top
  function wall(name, variant = 0) {
    const key = 'wall|' + name + '|' + variant;
    if (cache[key]) return cache[key];
    const s = WALLS[name] || WALLS.office;
    const rng = U.rng(name.length * 977 + variant * 131 + 7);
    const c = canvas(64, 64), ctx = c.getContext('2d');
    const e = canvas(64, 64), ex = e.getContext('2d');
    ex.fillStyle = '#000'; ex.fillRect(0, 0, 64, 64);
    const R = (x, y, w, h, col, k = ctx) => { k.fillStyle = col; k.fillRect(x * 2, y * 2, w * 2, h * 2); };
    const px = (x, y, w, h, col, k = ctx) => { k.fillStyle = col; k.fillRect(x, y, w, h); };
    noise(ctx, 0, 0, 64, 64, s.base, 0.08, rng);
    if (s.brick) {
      const m = shade(s.base, 0.72);
      for (let y = 0; y < 64; y += 5) { px(0, y, 64, 1, m); for (let x = (y / 5) % 2 ? 0 : 5; x < 64; x += 10) px(x, y, 1, 5, m); }
      for (let i = 0; i < 40; i++) px((rng() * 60) | 0, (rng() * 62) | 0, 4, 2, shade(s.base, 0.85 + rng() * 0.3));
    }
    if (s.stone) {
      for (let y = 0; y < 64; y += 8) { px(0, y, 64, 1, shade(s.base, 0.65)); for (let x = (y / 8) % 2 ? 0 : 6; x < 64; x += 12) px(x, y, 1, 8, shade(s.base, 0.65)); }
      for (let i = 0; i < 30; i++) px((rng() * 58) | 0, (rng() * 60) | 0, 5, 3, shade(s.base, 0.88 + rng() * 0.24));
    }
    if (s.siding) { for (let y = 2; y < 64; y += 5) { px(0, y, 64, 1, shade(s.base, 0.82)); px(0, y + 1, 64, 1, shade(s.base, 1.06)); } }
    if (s.corrugated) { for (let x = 0; x < 64; x += 4) { px(x, 0, 2, 64, shade(s.base, 0.82)); px(x + 2, 0, 1, 64, shade(s.base, 1.1)); } }
    if (s.columns) { for (let x = 0; x < 64; x += 16) { px(x, 0, 4, 64, shade(s.base, 1.1)); px(x + 4, 0, 2, 64, shade(s.base, 0.78)); } px(0, 30, 64, 2, shade(s.base, 0.8)); }
    if (s.stripe) { R(0, 14, 32, 2, s.stripe); R(0, 30, 32, 2, s.stripe); px(0, 28, 64, 1, shade(s.stripe, 1.3)); }
    if (s.trim) { R(0, 0, 32, 1, s.trim); R(0, 15, 32, 1, s.trim); px(0, 32, 64, 1, shade(s.trim, 0.6)); }
    if (s.neon) { px(0, 4, 64, 2, s.neon, ctx); px(0, 36, 64, 2, s.neon); px(0, 4, 64, 2, s.neon, ex); px(0, 36, 64, 2, s.neon, ex); }
    // floor ledges
    if (!s.corrugated && !s.shopfront) { px(0, 31, 64, 1, shade(s.base, 0.7)); px(0, 32, 64, 1, shade(s.base, 1.12)); px(0, 63, 64, 1, shade(s.base, 0.7)); }
    if (s.shopfront) {
      R(0, 0, 32, 16, shade(s.base, 0.92));
      for (let q = 0; q < 2; q++) { const x = q ? 38 : 6; px(x - 2, 7, 24, 16, shade(s.base, 0.6)); px(x, 8, 20, 14, s.win); px(x, 8, 20, 1, shade(s.win, 1.8)); for (let k = 0; k < 4; k++) px(x + 3 + k * 2, 9 + k * 3, 6, 1, 'rgba(255,255,255,0.12)'); if (rng() < 0.6) px(x, 8, 20, 14, s.lit, ex); px(x - 2, 22, 24, 2, '#d8d0c0'); }
      for (let x = 0; x < 64; x += 8) { R(x / 2, 16, 4, 3, (x / 8) % 2 ? '#f2efe6' : shade(s.base, 1.2)); }
      px(0, 38, 64, 1, 'rgba(0,0,0,0.35)'); px(0, 39, 64, 1, 'rgba(0,0,0,0.18)');
      R(2, 20, 28, 11, '#1e2730');
      R(3, 21, 12, 9, '#5d7d96'); R(17, 21, 12, 9, '#5d7d96');
      px(6, 42, 24, 18, s.lit, ex); px(34, 42, 24, 18, s.lit, ex);
      for (let k = 0; k < 3; k++) { px(8 + k * 6, 44 + k * 3, 8, 1, '#9fc2d8'); px(36 + k * 6, 44 + k * 3, 8, 1, '#9fc2d8'); }
      px(30, 40, 4, 22, '#2a2f36');
    } else if (s.door) {
      R(3, 10, 26, 22, '#4a4d52');
      for (let y = 22; y < 64; y += 6) { px(8, y, 48, 4, '#5c6066'); px(8, y + 4, 48, 1, '#3a3d42'); }
      for (let x = 6; x < 58; x += 8) { px(x, 16, 4, 4, '#d9b22a'); px(x + 4, 16, 4, 4, '#222'); }
    } else {
      const cw = 32 / s.cols, rh = 32 / s.rows;
      for (let r = 0; r < s.rows; r++) for (let q = 0; q < s.cols; q++) {
        const x = Math.round(q * cw + (cw - s.ww) / 2), y = Math.round(r * rh + (s.high ? 2 : (rh - s.wh) / 2));
        const X = x * 2, Y = y * 2, W = s.ww * 2, H = s.wh * 2;
        if (s.arch) { R(x - 2, y, 2, s.wh, s.shutter); R(x + s.ww, y, 2, s.wh, s.shutter); for (let k = 0; k < H; k += 3) { px(X - 4, Y + k, 4, 1, shade(s.shutter, 0.75)); px(X + W, Y + k, 4, 1, shade(s.shutter, 0.75)); } }
        px(X - 2, Y - 2, W + 4, H + 4, s.frame || shade(s.base, 0.6));
        px(X - 2, Y - 2, W + 4, 1, shade(s.frame || shade(s.base, 0.6), 1.35));
        px(X, Y, W, H, s.win);
        // glass: sky gradient + diagonal reflection
        px(X, Y, W, 2, mix(s.win, '#9fb8cc', 0.35));
        for (let k = 0; k < Math.min(W, H); k += 1) if (k % 5 < 2) px(X + Math.min(W - 1, k + 1), Y + k, 1, 1, 'rgba(255,255,255,0.14)');
        if (W >= 10) px(X + (W >> 1), Y, 1, H, s.frame || shade(s.base, 0.55));
        if (H >= 12) px(X, Y + (H >> 1), W, 1, s.frame || shade(s.base, 0.55));
        if (s.arch || s.gothic) { px(X - 2, Y - 2, 2, 2, s.base); px(X + W, Y - 2, 2, 2, s.base); px(X, Y - 2, 1, 1, s.base); px(X + W - 1, Y - 2, 1, 1, s.base); }
        if (s.broken) {
          if (rng() < 0.5) for (let k = 0; k < H; k += 3) px(X, Y + k, W, 2, '#6b4a2a');
          else { px(X, Y, W, H, '#0a0a0a'); px(X + 2, Y + 2, 2, 4, '#555'); px(X + 5, Y + 6, 4, 1, '#555'); px(X + 1, Y + H - 3, 3, 3, '#3a3a3a'); }
        } else if (s.stained) {
          const cols = ['#c0392b', '#2e86ab', '#e8c547', '#27ae60'];
          for (let yy = 0; yy < H; yy += 3) for (let xx = 0; xx < W; xx += 3) { const col = cols[(xx + yy + q) % 4]; px(X + xx, Y + yy, 2, 2, shade(col, 0.6)); px(X + xx, Y + yy, 2, 2, col, ex); }
        } else if (rng() < 0.45) {
          px(X, Y, W, H, s.lit, ex);
          px(X, Y + H - 2, W, 2, mix(s.win, s.lit, 0.3));
          if (rng() < 0.5) { px(X + 1, Y + 1, (W >> 1) - 1, H - 2, mix(s.win, s.lit, 0.12)); }
        } else if (rng() < 0.3) { // blinds
          for (let k = 1; k < H; k += 2) px(X, Y + k, W, 1, mix(s.win, '#d8d0c0', 0.25));
        }
        if (s.sill) { px(X - 2, Y + H, W + 4, 2, s.sill); px(X - 2, Y + H + 2, W + 4, 1, 'rgba(0,0,0,0.25)'); }
        if (s.balcony) { px(X - 2, Y + H + 2, W + 4, 4, s.balcony); for (let k = 0; k < W + 4; k += 3) px(X - 2 + k, Y + H - 2, 1, 4, s.balcony); px(X - 2, Y + H - 2, W + 4, 1, s.balcony); }
        if (s.ac && rng() < 0.35) { px(X + W - 6, Y + H + 1, 6, 4, '#c8ccd0'); px(X + W - 5, Y + H + 2, 4, 1, '#888c90'); }
      }
    }
    // grime / ambient occlusion toward the bottom of each texture tile (street level reads darker)
    for (let k = 0; k < 6; k++) px(0, 58 + k, 64, 1, 'rgba(0,0,0,' + (0.03 + k * 0.025) + ')');
    for (let i = 0; i < 6; i++) { const x = (rng() * 60) | 0; px(x, 0, 1, 64, 'rgba(0,0,0,0.04)'); }
    const map = tex(c, true, true), em = tex(e, true, true);
    return (cache[key] = { map, em });
  }

  function roof(name) {
    const key = 'roof|' + name;
    if (cache[key]) return cache[key];
    const s = ROOFS[name] || ROOFS.concrete;
    const rng = U.rng(name.length * 313 + 3);
    const c = canvas(32, 32), ctx = c.getContext('2d');
    noise(ctx, 0, 0, 32, 32, s.base, 0.14, rng);
    if (s.ribs) for (let x = 0; x < 32; x += 3) { ctx.fillStyle = shade(s.base, 0.78); ctx.fillRect(x, 0, 1, 32); }
    if (s.shingle) for (let y = 0; y < 32; y += 4) { ctx.fillStyle = shade(s.base, 0.7); ctx.fillRect(0, y, 32, 1); for (let x = (y / 4) % 2 ? 2 : 0; x < 32; x += 4) ctx.fillRect(x, y, 1, 4); }
    if (s.speck) for (let i = 0; i < 70; i++) { ctx.fillStyle = shade(s.base, rng() < 0.5 ? 0.7 : 1.3); ctx.fillRect((rng() * 32) | 0, (rng() * 32) | 0, 1, 1); }
    if (s.patch) for (let i = 0; i < 5; i++) { ctx.fillStyle = shade(s.base, 0.8 + rng() * 0.4); ctx.fillRect((rng() * 26) | 0, (rng() * 26) | 0, 4 + (rng() * 5) | 0, 3 + (rng() * 4) | 0); }
    if (s.vents) {
      for (let i = 0; i < 2; i++) {
        const x = 3 + (rng() * 22) | 0, y = 3 + (rng() * 22) | 0;
        ctx.fillStyle = '#5b5e62'; ctx.fillRect(x + 1, y + 1, 6, 5); ctx.fillStyle = '#b6b9bd'; ctx.fillRect(x, y, 6, 5);
        ctx.fillStyle = '#7d8185'; ctx.fillRect(x + 1, y + 1, 4, 1); ctx.fillRect(x + 1, y + 3, 4, 1);
      }
    }
    if (s.heli) {
      ctx.fillStyle = '#d9d36a'; for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI * 2; ctx.fillRect(16 + Math.cos(t) * 12 | 0, 16 + Math.sin(t) * 12 | 0, 1, 1); }
      drawText(ctx, 'H', 15, 14, '#f2f2f2');
    }
    // upscale to 64 with soft edge shading for a smoother read
    const c2 = canvas(64, 64), x2 = c2.getContext('2d'); x2.imageSmoothingEnabled = false; x2.drawImage(c, 0, 0, 64, 64);
    x2.fillStyle = 'rgba(255,255,255,0.08)'; x2.fillRect(0, 0, 64, 2); x2.fillStyle = 'rgba(0,0,0,0.12)'; x2.fillRect(0, 62, 64, 2);
    return (cache[key] = tex(c2, true, true));
  }

  function solid(color) {
    const key = 'solid|' + color;
    if (cache[key]) return cache[key];
    const c = canvas(4, 4), ctx = c.getContext('2d'); ctx.fillStyle = color; ctx.fillRect(0, 0, 4, 4);
    return (cache[key] = tex(c));
  }

  function water() {
    if (cache.water) return cache.water;
    const rng = U.rng(99);
    const c = canvas(32, 32), ctx = c.getContext('2d');
    noise(ctx, 0, 0, 32, 32, '#1f4f6e', 0.1, rng);
    for (let i = 0; i < 14; i++) { const x = (rng() * 30) | 0, y = (rng() * 32) | 0; ctx.fillStyle = '#3f7a9a'; ctx.fillRect(x, y, 3, 1); ctx.fillStyle = '#2b6080'; ctx.fillRect(x + 1, y + 1, 2, 1); }
    return (cache.water = tex(c));
  }

  function container() {
    if (cache.container) return cache.container;
    const c = canvas(16, 16), ctx = c.getContext('2d');
    ctx.fillStyle = '#e8e8e8'; ctx.fillRect(0, 0, 16, 16);
    for (let x = 0; x < 16; x += 2) { ctx.fillStyle = '#bdbdbd'; ctx.fillRect(x, 0, 1, 16); }
    ctx.fillStyle = '#999'; ctx.fillRect(0, 0, 16, 1); ctx.fillRect(0, 15, 16, 1);
    return (cache.container = tex(c));
  }

  function crate() {
    if (cache.crate) return cache.crate;
    const c = canvas(16, 16), ctx = c.getContext('2d');
    ctx.fillStyle = '#9b7442'; ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = '#6e4f2a'; ctx.fillRect(0, 0, 16, 2); ctx.fillRect(0, 14, 16, 2); ctx.fillRect(0, 0, 2, 16); ctx.fillRect(14, 0, 2, 16);
    for (let i = 0; i < 14; i++) { ctx.fillRect(1 + i, 1 + i, 2, 1); }
    ctx.fillStyle = '#b48a55'; ctx.fillRect(3, 5, 4, 1); ctx.fillRect(9, 10, 4, 1);
    return (cache.crate = tex(c));
  }

  // interior floors
  function floor(kind) {
    const key = 'floor|' + kind;
    if (cache[key]) return cache[key];
    const rng = U.rng(kind.length * 51 + 11);
    const c = canvas(16, 16), ctx = c.getContext('2d');
    if (kind === 'checker') { for (let y = 0; y < 16; y += 4) for (let x = 0; x < 16; x += 4) { ctx.fillStyle = ((x + y) / 4) % 2 ? '#e9e4d8' : '#3a3d45'; ctx.fillRect(x, y, 4, 4); } }
    else if (kind === 'wood') { noise(ctx, 0, 0, 16, 16, '#8a5a32', 0.15, rng); ctx.fillStyle = '#6a4224'; for (let y = 0; y < 16; y += 4) { ctx.fillRect(0, y, 16, 1); ctx.fillRect((y * 3) % 16, y, 1, 4); } }
    else if (kind === 'carpet') { noise(ctx, 0, 0, 16, 16, '#6b1e24', 0.12, rng); ctx.fillStyle = '#c9a03a'; ctx.fillRect(0, 0, 16, 1); ctx.fillRect(0, 0, 1, 16); }
    else if (kind === 'tile') { noise(ctx, 0, 0, 16, 16, '#cfd6d8', 0.06, rng); ctx.fillStyle = '#9aa5a8'; for (let i = 0; i < 16; i += 4) { ctx.fillRect(0, i, 16, 1); ctx.fillRect(i, 0, 1, 16); } }
    else { noise(ctx, 0, 0, 16, 16, '#6c6a64', 0.18, rng); ctx.fillStyle = '#5a5852'; ctx.fillRect(0, 7, 16, 1); ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(3, 3, 3, 2); }
    return (cache[key] = tex(c));
  }

  // pixel arrow (for markers)
  function arrow(color) {
    const key = 'arrow|' + color;
    if (cache[key]) return cache[key];
    const c = canvas(16, 16), ctx = c.getContext('2d');
    const rows = ['0000011111100000', '0000011111100000', '0000011111100000', '0000011111100000', '0000011111100000', '0000011111100000', '0111111111111110', '0011111111111100', '0001111111111000', '0000111111110000', '0000011111100000', '0000001111000000', '0000000110000000'];
    rows.forEach((r, y) => { for (let x = 0; x < 16; x++) if (r[x] === '1') { ctx.fillStyle = (x === 0 || r[x - 1] === '0' || r[x + 1] === '0' || y === rows.length - 1) ? shade(color, 0.55) : color; ctx.fillRect(x, y + 2, 1, 1); } });
    return (cache[key] = tex(c, false));
  }

  // ring marker texture
  function ring(color) {
    const key = 'ring|' + color;
    if (cache[key]) return cache[key];
    const c = canvas(128, 128), ctx = c.getContext('2d');
    ctx.strokeStyle = color; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(64, 64, 54, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(64, 64, 48, 0, Math.PI * 2); ctx.stroke();
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 50); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, color);
    ctx.globalAlpha = 0.35; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(64, 64, 49, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    return (cache[key] = smooth(c));
  }

  // pixel puff for particles
  function puff(color) {
    const key = 'puff|' + color;
    if (cache[key]) return cache[key];
    const c = canvas(8, 8), ctx = c.getContext('2d');
    const m = ['00111100', '01111110', '11111111', '11111111', '11111111', '11111111', '01111110', '00111100'];
    m.forEach((r, y) => { for (let x = 0; x < 8; x++) if (r[x] === '1') { ctx.fillStyle = (x + y) % 3 === 0 ? shade(color, 0.85) : color; ctx.fillRect(x, y, 1, 1); } });
    return (cache[key] = tex(c, false));
  }
  function star() {
    if (cache.star) return cache.star;
    const c = canvas(7, 7), ctx = c.getContext('2d');
    ctx.fillStyle = '#ffe14a';
    ['0001000', '0001000', '1111111', '0111110', '0011100', '0110110', '1100011'].forEach((r, y) => { for (let x = 0; x < 7; x++) if (r[x] === '1') ctx.fillRect(x, y, 1, 1); });
    return (cache.star = tex(c, false));
  }

  return { canvas, tex, rgb, css, shade, mix, noise, drawText, textWidth, sign, glow, wall, roof, solid, water, container, crate, floor, arrow, ring, puff, star, WALLS, ROOFS, cache };
})();
