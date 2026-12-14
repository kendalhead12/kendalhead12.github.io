'use strict';
// ============================================================
// 2D pixel-art character sprite sheets (generated at runtime)
// NC2: 32x48 frames (4x the detail of the first game), shaded,
// outlined, with combat frames.
// Sheet: 20 frames x 4 rows (front, left, right, back)
// Frames: 0 idle, 1-4 walk, 5-8 run, 9 jab, 10 cross, 11 hook,
//         12 kick wind-up, 13 kick, 14 block, 15 hit, 16 down,
//         17 talk, 18 sit, 19 dodge
// ============================================================
G.Sprites = (function () {
  const FW = 32, FH = 48, COLS = 20, ROWS = 4;
  const SKINS = ['#f6d7bf', '#e9b98f', '#d39a6a', '#b87a4b', '#8d5a35', '#6b4128', '#4a2c1b', '#33200f'];
  const SHIRTS = ['#d7263d', '#f46036', '#ffd23f', '#2e86ab', '#1b998b', '#5d2e8c', '#f2f2f2', '#232323', '#8fbf3f', '#ff70a6', '#7a5c3e', '#9aa5b1', '#2fae5a', '#7a1f2b'];
  const PANTS = ['#1f2a44', '#333333', '#5a4632', '#7a7a7a', '#2f4f2f', '#6b1e1e', '#c2b280', '#111111', '#3a5f8a'];
  const HAIRS = ['#151515', '#3b2a1a', '#6b4423', '#c9a15b', '#e8d8a0', '#b03a2e', '#8a8a8a', '#4a7bd4', '#e86ab0'];
  const HAIRSTYLES = ['short', 'fade', 'buzz', 'bald', 'afro', 'dreads', 'braids', 'curly', 'long', 'ponytail', 'slick', 'mohawk'];
  const TOPS = ['tee', 'tank', 'hoodie', 'jacket', 'button', 'jersey', 'flannel'];
  const ACCS = ['none', 'cap', 'backcap', 'shades', 'glasses', 'bandana', 'headband', 'chain', 'beanie', 'fedora'];
  const ACC_COLORS = ['#c0392b', '#2c3e50', '#27ae60', '#f1c40f', '#8e44ad', '#ecf0f1', '#111111', '#e67e22'];
  const SHOES = ['#1c1c1c', '#3a2a1a', '#ecebe6', '#5a2a2a', '#2a3a6a', '#d0a030'];
  const OUT = [20, 15, 24];

  const S = (c, f) => G.Tex.shade(c, f);
  const L = (c, t) => G.Tex.mix(c, '#ffffff', t);

  // ---------- frame drawing ----------
  function drawFrame(ctx, ox, oy, a, view, frame) {
    const P = (x, y, w, h, c) => { if (w <= 0 || h <= 0) return; ctx.fillStyle = c; ctx.fillRect(ox + x, oy + y, w, h); };
    const E = (cx, cy, rx, ry, c) => { ctx.fillStyle = c; for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.01)))); ctx.fillRect(ox + cx - w, oy + cy + y, w * 2 + 1, 1); } };
    // shaded block: light from top-left
    const B = (x, y, w, h, c, side) => { P(x, y, w, h, c); if (w > 2) { P(x + w - (w > 5 ? 2 : 1), y, w > 5 ? 2 : 1, h, S(c, 0.78)); P(x, y, 1, h, L(c, 0.12)); } if (side !== false && h > 3) P(x, y, w, 1, L(c, 0.18)); };
    const skin = a.skin, shirt = a.shirt, sh2 = a.shirt2 || S(a.shirt, 0.55), pants = a.pants, hair = a.hair, shoes = a.shoes || '#1c1c1c';
    const top = a.top || 'tee';
    if (frame === 16) { drawDown(P, E, B, a); return; }
    if (frame === 19) { drawDodge(P, E, B, a, view); return; }
    let walk = 0, run = false;
    if (frame >= 1 && frame <= 4) walk = frame;
    if (frame >= 5 && frame <= 8) { walk = frame - 4; run = true; }
    const atk = { 9: 'jab', 10: 'cross', 11: 'hook', 12: 'wind', 13: 'kick', 14: 'block', 15: 'hit', 17: 'talk', 18: 'sit' }[frame] || null;
    const bob = (walk === 2 || walk === 4) ? 1 : 0;
    const y0 = -bob + (atk === 'hit' ? 1 : 0) + (atk === 'wind' ? 1 : 0);
    const lift = walk ? (run ? [[0, 4], [0, 1], [4, 0], [1, 0]] : [[0, 2], [0, 0], [2, 0], [0, 0]])[walk - 1] : [0, 0];
    const swing = walk ? [1, 0, -1, 0][walk - 1] * (run ? 3 : 2) : 0;
    const longSleeve = top === 'hoodie' || top === 'jacket' || top === 'flannel';
    const noSleeve = top === 'tank' || top === 'jersey';
    const shirtAt = (yy) => (top === 'flannel' && ((yy >> 1) % 2) ? S(shirt, 0.8) : shirt);

    if (view === 'side') {
      const lean = atk === 'hit' ? -1 : (atk === 'jab' || atk === 'cross' || atk === 'hook') ? 1 : 0;
      // ---- legs ----
      if (atk === 'sit') {
        B(12, 31 + y0, 10, 5, pants); B(19, 35 + y0, 4, 8, S(pants, 0.92)); P(19, 43 + y0, 7, 4, shoes);
      } else if (atk === 'kick' || atk === 'wind') {
        // back leg planted, front leg raised
        B(12, 32 + y0, 5, 11, S(pants, 0.85)); P(11, 43 + y0, 7, 4, shoes);
        if (atk === 'kick') { B(16, 31 + y0, 12, 5, pants); P(27, 30 + y0, 4, 7, shoes); }
        else { B(16, 31 + y0, 5, 6, pants); B(18, 36 + y0, 4, 5, pants); P(18, 41 + y0, 6, 3, shoes); }
      } else {
        const s = swing;
        // far leg
        B(14 - s, 32 + y0, 5, 11 - lift[1], S(pants, 0.8)); P(14 - s, 43 + y0 - lift[1], 7, 4, S(shoes, 0.85));
        // near leg
        B(14 + s, 32 + y0, 5, 11 - lift[0], pants); P(14 + s, 43 + y0 - lift[0], 7, 4, shoes); P(14 + s, 46 + y0 - lift[0], 7, 1, '#e8e4da');
      }
      // ---- torso ----
      const tx = 11 + lean;
      for (let yy = 18; yy < 32; yy++) P(tx, yy + y0, 10, 1, shirtAt(yy));
      P(tx + 8, 18 + y0, 2, 14, S(shirt, 0.75)); P(tx, 18 + y0, 1, 14, L(shirt, 0.15));
      if (top === 'hoodie') { P(tx - 1, 17 + y0, 4, 4, S(shirt, 0.85)); }
      if (top === 'jacket') { P(tx + 7, 19 + y0, 2, 12, sh2); }
      if (top === 'jersey') { P(tx + 1, 24 + y0, 7, 1, sh2); }
      if (top === 'button') { P(tx + 8, 19 + y0, 1, 12, L(shirt, 0.3)); }
      P(tx, 30 + y0, 10, 2, S(pants, 0.6));
      // neck + head
      P(15 + lean, 16 + y0, 4, 3, S(skin, 0.85));
      const hx = 10 + lean + (atk === 'hit' ? -1 : 0);
      B(hx, 4 + y0, 12, 13, skin, false);
      P(hx + 12, 10 + y0, 2, 3, skin); P(hx + 12, 12 + y0, 1, 1, S(skin, 0.75)); // nose
      P(hx + 8, 9 + y0, 2, 2, '#1b1410'); P(hx + 8, 9 + y0, 1, 1, '#f4f0e8'); // eye
      if (atk === 'hit') P(hx + 8, 9 + y0, 2, 2, S(skin, 0.6));
      P(hx + 9, 14 + y0, 3, 1, atk === 'talk' ? S(skin, 0.45) : S(skin, 0.7));
      P(hx + 3, 9 + y0, 2, 3, S(skin, 0.8)); // ear
      hairSide(P, E, a, hx, y0);
      // ---- near arm ----
      const ax = 14 + lean;
      const sleeve = (x, y, w, h) => { if (noSleeve) { B(x, y, w, h, skin); } else { B(x, y, w, h, shirt); } };
      if (atk === 'jab' || atk === 'cross') {
        const ext = atk === 'cross' ? 14 : 11;
        sleeve(ax, 20 + y0, 5, 4); P(ax + 4, 20 + y0, ext - 4, 3, longSleeve ? shirt : skin); B(ax + ext, 19 + y0, 4, 4, skin);
      } else if (atk === 'hook') {
        sleeve(ax, 19 + y0, 5, 4); P(ax + 4, 17 + y0, 6, 3, longSleeve ? shirt : skin); B(ax + 9, 15 + y0, 4, 4, skin);
      } else if (atk === 'block') {
        sleeve(ax + 1, 19 + y0, 4, 5); P(ax + 4, 11 + y0, 3, 10, longSleeve ? shirt : skin); B(ax + 4, 9 + y0, 4, 4, skin);
      } else if (atk === 'talk') {
        sleeve(ax, 19 + y0, 4, 6); P(ax + 3, 20 + y0, 6, 3, longSleeve ? shirt : skin); B(ax + 8, 18 + y0, 3, 3, skin);
      } else if (atk === 'kick' || atk === 'wind') {
        sleeve(ax - 2, 19 + y0, 4, 6); B(ax - 3, 25 + y0, 3, 4, skin);
      } else {
        const as = run ? -swing : (swing > 0 ? -1 : swing < 0 ? 1 : 0);
        sleeve(ax + as, 19 + y0, 4, noSleeve ? 9 : longSleeve ? 9 : 5);
        if (!longSleeve && !noSleeve) P(ax + as, 24 + y0, 4, 4, skin);
        B(ax + as, 28 + y0, 4, 3, skin);
      }
      accSide(P, a, hx, y0);
      return;
    }

    const back = view === 'back';
    // ---- legs ----
    if (atk === 'sit') {
      B(9, 31 + y0, 7, 6, pants); B(16, 31 + y0, 7, 6, S(pants, 0.9)); P(9, 37 + y0, 6, 5, pants); P(17, 37 + y0, 6, 5, S(pants, 0.9));
      P(8, 42 + y0, 7, 4, shoes); P(17, 42 + y0, 7, 4, shoes);
    } else if (atk === 'kick' && !back) {
      B(9, 32 + y0, 6, 11, S(pants, 0.9)); P(8, 43 + y0, 8, 4, shoes);
      B(16, 31 + y0, 7, 7, pants); P(15, 36 + y0, 9, 6, shoes); P(16, 37 + y0, 7, 1, '#e8e4da');
    } else {
      B(10, 32 + y0, 6, 11 - lift[0], pants); P(9, 43 + y0 - lift[0], 7, 4, shoes); P(9, 46 + y0 - lift[0], 7, 1, '#e8e4da');
      B(16, 32 + y0, 6, 11 - lift[1], S(pants, 0.88)); P(16, 43 + y0 - lift[1], 7, 4, S(shoes, 0.9)); P(16, 46 + y0 - lift[1], 7, 1, '#d8d4ca');
      P(15, 33 + y0, 2, 9, S(pants, 0.6));
    }
    // ---- torso ----
    for (let yy = 18; yy < 32; yy++) P(8, yy + y0, 16, 1, shirtAt(yy));
    P(21, 18 + y0, 3, 14, S(shirt, 0.74)); P(8, 18 + y0, 1, 14, L(shirt, 0.16)); P(9, 18 + y0, 12, 1, L(shirt, 0.2));
    if (top === 'flannel') for (let xx = 9; xx < 21; xx += 4) P(xx, 18 + y0, 1, 14, S(shirt, 0.7));
    if (!back) {
      if (top === 'tee' || top === 'flannel') { P(13, 18 + y0, 6, 2, S(skin, 0.9)); P(14, 20 + y0, 4, 1, S(skin, 0.8)); }
      if (top === 'tank') { P(11, 18 + y0, 10, 3, skin); P(12, 21 + y0, 8, 1, S(skin, 0.85)); }
      if (top === 'jersey') { P(11, 18 + y0, 10, 2, skin); P(10, 18 + y0, 1, 14, sh2); P(21, 18 + y0, 1, 14, sh2); drawNum(P, a.num || 7, 13, 22 + y0, sh2); }
      if (top === 'hoodie') { P(12, 18 + y0, 8, 2, S(shirt, 0.7)); P(14, 20 + y0, 1, 5, '#e8e4da'); P(17, 20 + y0, 1, 5, '#e8e4da'); P(11, 26 + y0, 10, 4, S(shirt, 0.85)); }
      if (top === 'jacket') { P(13, 18 + y0, 6, 13, sh2); P(12, 18 + y0, 1, 13, S(shirt, 0.6)); P(19, 18 + y0, 1, 13, S(shirt, 0.6)); P(13, 18 + y0, 6, 2, S(skin, 0.9)); }
      if (top === 'button') { P(15, 18 + y0, 2, 13, L(shirt, 0.25)); for (let yy = 21; yy < 31; yy += 3) P(15, yy + y0, 1, 1, S(shirt, 0.5)); P(12, 18 + y0, 3, 2, L(shirt, 0.35)); P(17, 18 + y0, 3, 2, L(shirt, 0.35)); P(15, 18 + y0, 2, 2, S(skin, 0.9)); }
    } else {
      if (top === 'hoodie') { P(11, 17 + y0, 10, 5, S(shirt, 0.82)); P(12, 18 + y0, 8, 3, S(shirt, 0.7)); }
      if (top === 'jersey') { P(10, 18 + y0, 1, 14, sh2); P(21, 18 + y0, 1, 14, sh2); drawNum(P, a.num || 7, 13, 21 + y0, sh2); }
      if (top === 'tank') { P(12, 18 + y0, 8, 2, skin); }
    }
    // belt
    P(8, 30 + y0, 16, 2, S(pants, 0.55)); if (!back) P(15, 30 + y0, 2, 2, '#c9a64a');
    // ---- arms ----
    const sleeveC = noSleeve ? skin : shirt;
    const arm = (x, dy, shade, hand) => {
      const c = shade === 1 ? sleeveC : S(sleeveC, shade);
      if (noSleeve) B(x, 19 + y0 + dy, 3, 11, c, false);
      else if (longSleeve) B(x, 19 + y0 + dy, 3, 11, c, false);
      else { B(x, 19 + y0 + dy, 3, 6, c, false); P(x, 25 + y0 + dy, 3, 5, S(skin, shade === 1 ? 1 : 0.92)); }
      if (hand) B(x, 29 + y0 + dy, 3, 3, skin, false);
    };
    if (atk === 'jab' || atk === 'cross' || atk === 'hook') {
      arm(5, 0, 0.95, true);
      if (back) { P(24, 20 + y0, 3, 6, sleeveC); }
      else if (atk === 'hook') { P(21, 18 + y0, 5, 4, sleeveC); P(18, 15 + y0, 5, 4, longSleeve ? sleeveC : skin); B(15, 13 + y0, 5, 5, skin); }
      else { const big = atk === 'cross'; P(19, 21 + y0, 6, 4, sleeveC); B(big ? 14 : 16, big ? 21 : 22, big ? 7 : 6, big ? 7 : 6, skin); P(big ? 15 : 17, big ? 22 : 23, 2, 1, L(skin, 0.3)); }
    } else if (atk === 'block' && !back) {
      P(6, 19 + y0, 3, 5, sleeveC); P(23, 19 + y0, 3, 5, S(sleeveC, 0.85));
      P(8, 13 + y0, 7, 4, longSleeve ? sleeveC : skin); P(17, 13 + y0, 7, 4, longSleeve ? S(sleeveC, 0.9) : S(skin, 0.92));
      B(11, 10 + y0, 5, 4, skin); B(16, 10 + y0, 5, 4, S(skin, 0.95));
    } else if (atk === 'talk' && !back) {
      arm(5, 0, 0.95, true); P(24, 18 + y0, 3, 5, sleeveC); P(25, 14 + y0, 3, 5, longSleeve ? sleeveC : skin); B(25, 11 + y0, 4, 4, skin);
    } else if (atk === 'hit') {
      arm(4, -1, 0.95, true); arm(25, -1, 0.8, true);
    } else {
      const aL = swing, aR = -swing;
      arm(5, aL > 0 ? 1 : aL < 0 ? -1 : 0, 0.95, true);
      arm(24, aR > 0 ? 1 : aR < 0 ? -1 : 0, 0.8, true);
    }
    // ---- neck + head ----
    P(14, 16 + y0, 4, 3, S(skin, 0.82));
    const hy = 4 + y0 + (atk === 'hit' ? 1 : 0), hx = 10 + (atk === 'hit' ? (back ? 1 : -1) : 0);
    B(hx, hy, 12, 13, skin, false);
    P(hx + 1, hy + 12, 10, 1, S(skin, 0.85));
    if (!back) {
      P(hx - 1, hy + 5, 1, 3, S(skin, 0.85)); P(hx + 12, hy + 5, 1, 3, S(skin, 0.78)); // ears
      if (atk === 'hit') { P(hx + 2, hy + 6, 3, 1, '#1b1410'); P(hx + 7, hy + 6, 3, 1, '#1b1410'); }
      else {
        P(hx + 2, hy + 5, 3, 3, '#f4f0e8'); P(hx + 7, hy + 5, 3, 3, '#f4f0e8');
        P(hx + 3, hy + 6, 2, 2, '#2a1a10'); P(hx + 8, hy + 6, 2, 2, '#2a1a10');
        P(hx + 2, hy + 4, 3, 1, S(hair, 0.9)); P(hx + 7, hy + 4, 3, 1, S(hair, 0.9));
      }
      P(hx + 5, hy + 8, 2, 2, S(skin, 0.86)); // nose
      if (atk === 'talk') { P(hx + 4, hy + 10, 4, 2, S(skin, 0.4)); } else P(hx + 4, hy + 10, 4, 1, S(skin, 0.62));
    }
    hairFront(P, E, a, hx, hy, back);
    accFront(P, a, hx, hy, back, y0);
  }

  function drawNum(P, n, x, y, c) {
    const D = { 0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110' };
    String(n).slice(0, 2).split('').forEach((ch, i) => { const g = D[ch] || D[0]; for (let p = 0; p < 15; p++) if (g[p] === '1') P(x + i * 4 + (p % 3), y + Math.floor(p / 3), 1, 1, c); });
  }

  function drawDown(P, E, B, a) {
    // lying on the back, head to the left
    B(14, 37, 12, 7, a.shirt); B(26, 38, 4, 5, a.pants); P(29, 37, 3, 7, a.shoes || '#1c1c1c');
    B(3, 35, 11, 10, a.skin); P(5, 39, 2, 1, '#1b1410'); P(9, 39, 2, 1, '#1b1410'); P(6, 42, 4, 1, G.Tex.shade(a.skin, 0.6));
    if (a.hairStyle !== 'bald') { P(2, 35, 3, 10, a.hair); if (a.hairStyle === 'dreads' || a.hairStyle === 'long') P(0, 34, 3, 12, G.Tex.shade(a.hair, 0.85)); }
    P(16, 44, 8, 2, G.Tex.shade(a.skin, 0.9));
    P(6, 31, 1, 1, '#ffe14a'); P(10, 30, 1, 1, '#ffe14a'); P(13, 32, 1, 1, '#ffe14a');
  }
  function drawDodge(P, E, B, a, view) {
    // tucked roll
    E(16, 34, 9, 8, a.shirt); E(16, 38, 8, 5, a.pants); P(10, 41, 6, 3, a.shoes || '#1c1c1c'); P(17, 42, 6, 3, a.shoes || '#1c1c1c');
    E(view === 'side' ? 20 : 16, 26, 5, 5, a.skin);
    if (a.hairStyle !== 'bald') E(view === 'side' ? 19 : 16, 23, 5, 3, a.hair);
    P(9, 33, 2, 3, G.Tex.shade(a.shirt, 0.7));
  }

  // ---------- hair ----------
  function locks(P, x, y, len, c, n, gap = 2) {
    for (let i = 0; i < n; i++) { const xx = x + i * gap, l = len - ((i * 7) % 3); P(xx, y, 2, l, i % 2 ? c : G.Tex.shade(c, 0.78)); P(xx, y + l - 1, 2, 1, G.Tex.shade(c, 0.6)); if (l > 8) P(xx, y + Math.floor(l / 2), 2, 1, G.Tex.mix(c, '#c9a64a', 0.45)); }
  }
  function hairFront(P, E, a, hx, hy, back) {
    const h = a.hair, s = a.hairStyle, hl = G.Tex.mix(h, '#ffffff', 0.22), dk = G.Tex.shade(h, 0.75);
    switch (s) {
      case 'bald': P(hx + 2, hy + 1, 4, 1, G.Tex.mix(a.skin, '#ffffff', 0.25)); return;
      case 'buzz': P(hx, hy, 12, 2, G.Tex.mix(h, a.skin, 0.35)); if (back) P(hx, hy, 12, 7, G.Tex.mix(h, a.skin, 0.4)); return;
      case 'fade': P(hx, hy - 1, 12, 3, h); P(hx + 1, hy - 2, 10, 1, h); P(hx, hy + 2, 1, 4, G.Tex.mix(h, a.skin, 0.5)); P(hx + 11, hy + 2, 1, 4, G.Tex.mix(h, a.skin, 0.5)); P(hx + 2, hy - 1, 4, 1, hl); if (back) { P(hx, hy + 2, 12, 4, G.Tex.mix(h, a.skin, 0.3)); P(hx, hy + 6, 12, 4, G.Tex.mix(h, a.skin, 0.6)); } return;
      case 'afro': E(hx + 6, hy + 2, 9, 7, h); E(hx + 5, hy, 6, 3, hl); if (!back) P(hx + 1, hy + 4, 10, 1, S(h, 0.85)); else E(hx + 6, hy + 6, 8, 6, h); return;
      case 'curly': for (let i = 0; i < 6; i++) { E(hx + 1 + i * 2, hy - 1 + (i % 2), 2, 2, i % 2 ? h : hl); } P(hx, hy, 12, 3, h); if (back) { P(hx, hy, 12, 8, h); for (let i = 0; i < 5; i++) P(hx + 1 + i * 2, hy + 3 + (i % 2) * 2, 2, 2, hl); } return;
      case 'mohawk': P(hx + 4, hy - 4, 4, 6, h); P(hx + 5, hy - 4, 1, 5, hl); P(hx, hy + 1, 12, 1, G.Tex.mix(h, a.skin, 0.6)); if (back) P(hx + 4, hy, 4, 9, h); return;
      case 'braids': P(hx, hy - 1, 12, 4, h); for (let x = 1; x < 12; x += 3) P(hx + x, hy - 1, 1, 4, hl); P(hx, hy + 3, 1, 3, h); P(hx + 11, hy + 3, 1, 3, h); if (back) { P(hx, hy, 12, 10, h); for (let x = 1; x < 12; x += 3) P(hx + x, hy, 1, 10, hl); } return;
      case 'slick': P(hx, hy - 1, 12, 4, h); P(hx + 1, hy - 2, 10, 1, h); P(hx + 2, hy - 1, 6, 1, L(h, 0.45)); P(hx + 3, hy + 1, 5, 1, hl); if (back) P(hx, hy, 12, 8, h); return;
      case 'dreads': {
        P(hx - 1, hy - 2, 14, 5, h); P(hx + 1, hy - 3, 10, 1, h); for (let x = 0; x < 13; x += 2) P(hx + x, hy - 2, 1, 4, hl);
        if (back) { locks(P, hx - 2, hy, 26, h, 8); }
        else { locks(P, hx - 3, hy + 1, 24, h, 2); locks(P, hx + 11, hy + 1, 24, h, 2); P(hx, hy + 2, 2, 3, h); P(hx + 10, hy + 2, 2, 3, h); }
        return;
      }
      case 'long': P(hx - 1, hy - 1, 14, 4, h); P(hx + 2, hy - 1, 5, 1, hl); P(hx - 2, hy + 2, 3, 15, dk); P(hx + 11, hy + 2, 3, 15, dk); if (back) P(hx - 1, hy + 2, 14, 16, h); return;
      case 'ponytail': P(hx, hy - 1, 12, 4, h); P(hx + 2, hy - 1, 4, 1, hl); P(hx, hy + 3, 1, 3, h); P(hx + 11, hy + 3, 1, 3, h); if (back) { P(hx, hy, 12, 7, h); P(hx + 4, hy + 7, 4, 10, dk); P(hx + 4, hy + 7, 4, 1, a.accColor || '#c0392b'); } return;
      default: // short
        P(hx, hy - 1, 12, 4, h); P(hx + 1, hy - 2, 10, 1, h); P(hx + 2, hy - 1, 4, 1, hl); P(hx, hy + 3, 2, 2, h); P(hx + 10, hy + 3, 2, 2, h);
        if (back) P(hx, hy, 12, 7, h);
    }
  }
  function hairSide(P, E, a, hx, y0) {
    const h = a.hair, s = a.hairStyle, hl = G.Tex.mix(h, '#ffffff', 0.22), hy = 4 + y0;
    switch (s) {
      case 'bald': return;
      case 'buzz': P(hx, hy, 11, 2, G.Tex.mix(h, a.skin, 0.35)); P(hx, hy, 4, 6, G.Tex.mix(h, a.skin, 0.4)); return;
      case 'fade': P(hx + 1, hy - 1, 10, 3, h); P(hx, hy + 2, 5, 5, G.Tex.mix(h, a.skin, 0.45)); return;
      case 'afro': E(hx + 5, hy + 2, 8, 7, h); E(hx + 4, hy, 5, 3, hl); return;
      case 'curly': for (let i = 0; i < 5; i++) E(hx + 1 + i * 2, hy - 1 + (i % 2), 2, 2, i % 2 ? h : hl); P(hx, hy, 6, 8, h); return;
      case 'mohawk': P(hx + 3, hy - 4, 7, 5, h); P(hx + 4, hy - 4, 5, 1, hl); return;
      case 'braids': P(hx, hy - 1, 12, 4, h); P(hx, hy, 5, 9, h); for (let y = 0; y < 9; y += 3) P(hx, hy + y, 5, 1, hl); return;
      case 'slick': P(hx, hy - 1, 12, 4, h); P(hx, hy, 5, 7, h); P(hx + 3, hy - 1, 6, 1, L(h, 0.45)); return;
      case 'dreads': P(hx - 1, hy - 2, 13, 5, h); for (let x = 0; x < 12; x += 2) P(hx + x, hy - 2, 1, 4, hl); locks(P, hx - 4, hy, 25, h, 4); return;
      case 'long': P(hx, hy - 1, 12, 4, h); P(hx - 1, hy + 2, 6, 15, G.Tex.shade(h, 0.8)); return;
      case 'ponytail': P(hx, hy - 1, 12, 4, h); P(hx, hy, 5, 6, h); P(hx - 4, hy + 4, 4, 10, G.Tex.shade(h, 0.8)); P(hx - 2, hy + 4, 2, 1, a.accColor || '#c0392b'); return;
      default: P(hx, hy - 1, 12, 4, h); P(hx, hy, 5, 6, h); P(hx + 2, hy - 1, 5, 1, hl);
    }
  }
  // ---------- accessories ----------
  function accFront(P, a, hx, hy, back, y0) {
    const c = a.accColor || '#c0392b';
    switch (a.acc) {
      case 'cap': P(hx - 1, hy - 2, 14, 5, c); P(hx + 1, hy - 3, 10, 1, c); P(hx + 2, hy - 2, 4, 1, L(c, 0.3)); if (!back) { P(hx - 2, hy + 3, 16, 2, S(c, 0.65)); } break;
      case 'backcap': P(hx - 1, hy - 2, 14, 5, c); P(hx + 1, hy - 3, 10, 1, c); if (back) P(hx - 1, hy + 3, 14, 2, S(c, 0.65)); else P(hx + 4, hy, 4, 2, S(c, 0.75)); break;
      case 'beanie': P(hx - 1, hy - 3, 14, 6, c); P(hx - 1, hy + 2, 14, 2, S(c, 0.75)); P(hx + 5, hy - 4, 2, 1, L(c, 0.3)); break;
      case 'fedora': P(hx + 1, hy - 4, 10, 5, '#2a2420'); P(hx + 1, hy - 1, 10, 1, '#7a1e1e'); P(hx - 3, hy + 1, 18, 2, '#1c1814'); break;
      case 'shades': if (!back) { P(hx + 1, hy + 5, 10, 3, '#0d0d10'); P(hx + 2, hy + 5, 2, 1, '#6a8aa8'); P(hx + 7, hy + 5, 2, 1, '#6a8aa8'); P(hx - 1, hy + 5, 2, 1, '#0d0d10'); P(hx + 11, hy + 5, 2, 1, '#0d0d10'); } break;
      case 'glasses': if (!back) { P(hx + 1, hy + 5, 4, 3, '#2a2a2a'); P(hx + 7, hy + 5, 4, 3, '#2a2a2a'); P(hx + 2, hy + 6, 2, 1, '#cfe4f2'); P(hx + 8, hy + 6, 2, 1, '#cfe4f2'); P(hx + 5, hy + 5, 2, 1, '#2a2a2a'); } break;
      case 'bandana': P(hx - 1, hy + 1, 14, 3, c); P(hx + 1, hy + 2, 2, 1, L(c, 0.35)); P(hx + 7, hy + 2, 2, 1, L(c, 0.35)); if (back) { P(hx + 4, hy + 4, 4, 4, S(c, 0.8)); } break;
      case 'headband': P(hx - 1, hy + 2, 14, 2, c); break;
      case 'chain': if (!back) { const g = '#e8c547'; P(12, 20 + y0, 1, 2, g); P(13, 22 + y0, 2, 1, g); P(15, 23 + y0, 2, 1, g); P(17, 22 + y0, 2, 1, g); P(19, 20 + y0, 1, 2, g); P(15, 24 + y0, 2, 2, '#fff2a0'); } break;
      case 'badge': P(hx - 1, hy - 3, 14, 5, '#1d2747'); P(hx + 4, hy - 2, 4, 2, '#e8c547'); if (!back) { P(hx - 2, hy + 2, 16, 2, '#111833'); P(10, 21 + y0, 3, 3, '#e8c547'); } break;
      case 'tactical': P(hx - 1, hy - 3, 14, 5, '#1a1c20'); if (!back) { P(hx + 1, hy + 5, 10, 3, '#0d0d10'); P(9, 20 + y0, 14, 9, '#22252b'); P(11, 22 + y0, 3, 2, '#3a3f48'); P(18, 22 + y0, 3, 2, '#3a3f48'); } else P(9, 20 + y0, 14, 10, '#22252b'); break;
    }
  }
  function accSide(P, a, hx, y0) {
    const c = a.accColor || '#c0392b', hy = 4 + y0;
    switch (a.acc) {
      case 'cap': P(hx, hy - 2, 12, 5, c); P(hx + 11, hy + 2, 5, 2, S(c, 0.65)); break;
      case 'backcap': P(hx, hy - 2, 12, 5, c); P(hx - 4, hy + 2, 5, 2, S(c, 0.65)); break;
      case 'beanie': P(hx - 1, hy - 3, 13, 6, c); P(hx - 1, hy + 2, 13, 2, S(c, 0.75)); break;
      case 'fedora': P(hx + 1, hy - 4, 10, 5, '#2a2420'); P(hx - 2, hy + 1, 17, 2, '#1c1814'); break;
      case 'shades': P(hx + 7, hy + 5, 6, 3, '#0d0d10'); P(hx + 3, hy + 5, 4, 1, '#0d0d10'); break;
      case 'glasses': P(hx + 7, hy + 5, 5, 3, '#2a2a2a'); P(hx + 8, hy + 6, 3, 1, '#cfe4f2'); P(hx + 3, hy + 5, 4, 1, '#2a2a2a'); break;
      case 'bandana': P(hx - 1, hy + 1, 13, 3, c); P(hx - 3, hy + 3, 3, 4, S(c, 0.8)); break;
      case 'headband': P(hx - 1, hy + 2, 13, 2, c); break;
      case 'chain': P(19, 21 + y0, 2, 3, '#e8c547'); break;
      case 'badge': P(hx, hy - 3, 12, 5, '#1d2747'); P(hx + 11, hy + 1, 4, 2, '#111833'); P(17, 22 + y0, 2, 2, '#e8c547'); break;
      case 'tactical': P(hx, hy - 3, 12, 5, '#1a1c20'); P(hx + 7, hy + 5, 6, 3, '#0d0d10'); P(11, 20 + y0, 11, 9, '#22252b'); break;
    }
  }

  // ---------- post: outline + soft rim ----------
  function outline(ctx, w, h) {
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    const out = new Uint8ClampedArray(d);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] !== 0) continue;
      const fx = x % FW, fy = y % FH;
      const n = (fx > 0 && d[i - 4 + 3]) || (fx < FW - 1 && d[i + 4 + 3]) || (fy > 0 && d[i - w * 4 + 3]) || (fy < FH - 1 && d[i + w * 4 + 3]);
      if (n) { out[i] = OUT[0]; out[i + 1] = OUT[1]; out[i + 2] = OUT[2]; out[i + 3] = 255; continue; }
      // diagonal neighbours get a half-alpha outline: rounds off staircase corners
      const dg = (fx > 0 && fy > 0 && d[i - w * 4 - 4 + 3]) || (fx < FW - 1 && fy > 0 && d[i - w * 4 + 4 + 3]) || (fx > 0 && fy < FH - 1 && d[i + w * 4 - 4 + 3]) || (fx < FW - 1 && fy < FH - 1 && d[i + w * 4 + 4 + 3]);
      if (dg) { out[i] = OUT[0]; out[i + 1] = OUT[1]; out[i + 2] = OUT[2]; out[i + 3] = 110; }
    }
    img.data.set(out); ctx.putImageData(img, 0, 0);
  }

  function drawSheet(c, a) {
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    for (let f = 0; f < COLS; f++) {
      drawFrame(ctx, f * FW, 0, a, 'front', f);
      drawFrame(ctx, f * FW, FH * 2, a, 'side', f);
      drawFrame(ctx, f * FW, FH * 3, a, 'back', f);
    }
    for (let f = 0; f < COLS; f++) {
      ctx.save(); ctx.translate(f * FW + FW, FH); ctx.scale(-1, 1);
      ctx.drawImage(c, f * FW, FH * 2, FW, FH, 0, 0, FW, FH);
      ctx.restore();
    }
    outline(ctx, c.width, c.height);
  }

  function makeTex(c) {
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
    return t;
  }
  function create(app) {
    const c = G.Tex.canvas(FW * COLS, FH * ROWS);
    drawSheet(c, app);
    const t = makeTex(c);
    t.repeat.set(1 / COLS, 1 / ROWS);
    return { canvas: c, texture: t };
  }
  function redraw(sheet, app) { drawSheet(sheet.canvas, app); sheet.texture.needsUpdate = true; }
  function setFrame(sheet, row, col) { sheet.texture.offset.set(col / COLS, 1 - (row + 1) / ROWS); }

  function random(rng = Math.random, opts = {}) {
    const p = (arr) => arr[Math.floor(rng() * arr.length)];
    const a = {
      skin: p(SKINS), shirt: p(SHIRTS), shirt2: p(['#f2f2f2', '#232323', '#d8d0c0', '#3a3a3a']), pants: p(PANTS), hair: p(HAIRS.slice(0, 7)),
      hairStyle: p(HAIRSTYLES), top: p(TOPS), acc: rng() < 0.35 ? p(['cap', 'shades', 'beanie', 'chain', 'glasses', 'backcap']) : 'none', accColor: p(ACC_COLORS),
      shoes: p(SHOES), num: Math.floor(rng() * 99),
    };
    if (a.hairStyle === 'mohawk' && rng() < 0.6) a.hairStyle = 'short';
    return Object.assign(a, opts);
  }
  const darkSkins = SKINS.slice(4), medSkins = SKINS.slice(2, 6);
  const PRESETS = {
    // Brass Knuckles: greens, brass (gold) chains, caps
    brass: (r = Math.random) => random(r, { skin: darkSkins[Math.floor(r() * darkSkins.length)], shirt: ['#2fae5a', '#1f7a3a', '#3fd16a', '#245c33'][Math.floor(r() * 4)], shirt2: '#e8c547', top: ['tee', 'hoodie', 'jersey', 'jacket'][Math.floor(r() * 4)], pants: ['#1f2a44', '#2a2a2a', '#3a5f8a', '#5a4632'][Math.floor(r() * 4)], hairStyle: ['fade', 'braids', 'dreads', 'buzz', 'afro', 'short'][Math.floor(r() * 6)], acc: ['chain', 'backcap', 'cap', 'none', 'chain'][Math.floor(r() * 5)], accColor: '#2fae5a' }),
    // Leones: burgundy and black, gold, a lion on the back (implied)
    leon: (r = Math.random) => random(r, { skin: medSkins[Math.floor(r() * medSkins.length)], shirt: ['#7a1f2b', '#5a1420', '#1c1c1c', '#f2f2f2'][Math.floor(r() * 4)], shirt2: '#e0a83a', top: ['button', 'flannel', 'tank', 'jersey', 'button'][Math.floor(r() * 5)], pants: ['#111111', '#1f1f24', '#c2b280'][Math.floor(r() * 3)], hair: '#151515', hairStyle: ['buzz', 'slick', 'fade', 'short'][Math.floor(r() * 4)], acc: ['chain', 'bandana', 'shades', 'none'][Math.floor(r() * 4)], accColor: '#7a1f2b' }),
    cop: (r) => random(r, { shirt: '#2c4a9a', pants: '#1d2747', top: 'button', acc: 'badge', hairStyle: 'short', shoes: '#111' }),
    swat: (r) => random(r, { shirt: '#2a2d33', pants: '#1c1e22', top: 'jacket', shirt2: '#1c1e22', acc: 'tactical', shoes: '#111' }),
    task: (r) => random(r, { shirt: '#1a1c20', pants: '#141518', top: 'jacket', shirt2: '#2a2d33', acc: 'tactical', hairStyle: 'buzz', shoes: '#111' }),
    guard: (r) => random(r, { shirt: '#5b6470', pants: '#2c3138', top: 'button', acc: 'cap', accColor: '#2c3138' }),
    clerk: (r) => random(r, { shirt: '#2e8b57', top: 'tee', acc: 'none' }),
  };

  // named cast (shared by dialogue portraits, sprites and the 3D cutscenes)
  const CAST = {
    dre: { name: "Dre'Shawn", app: { skin: '#5a3620', hair: '#1a120c', hairStyle: 'dreads', top: 'tee', shirt: '#2fae5a', shirt2: '#e8c547', pants: '#2a3550', shoes: '#ecebe6', acc: 'shades', accColor: '#111111' }, voice: { pitch: 0.82, rate: 1.06 } },
    earl: { name: 'Big Earl', app: { skin: '#3a2414', hair: '#8a8a8a', hairStyle: 'buzz', top: 'jacket', shirt: '#1f5a30', shirt2: '#f2f2f2', pants: '#1c1c1c', shoes: '#111', acc: 'chain', accColor: '#e8c547' }, voice: { pitch: 0.6, rate: 0.88 } },
    tasha: { name: 'Tasha', app: { skin: '#6b4128', hair: '#1a120c', hairStyle: 'braids', top: 'jacket', shirt: '#2fae5a', shirt2: '#151515', pants: '#151515', shoes: '#ecebe6', acc: 'none' }, voice: { pitch: 1.15, rate: 1.05 } },
    slick: { name: 'Slick', app: { skin: '#4a2c1b', hair: '#151515', hairStyle: 'slick', top: 'button', shirt: '#3fd16a', shirt2: '#f2f2f2', pants: '#f2f2f2', shoes: '#ecebe6', acc: 'chain', accColor: '#e8c547' }, voice: { pitch: 0.95, rate: 1.12 } },
    pooh: { name: "Lil' Pooh", app: { skin: '#8d5a35', hair: '#151515', hairStyle: 'afro', top: 'jersey', shirt: '#3fd16a', shirt2: '#f2f2f2', pants: '#3a5f8a', shoes: '#d0a030', acc: 'none', num: 23 }, voice: { pitch: 1.35, rate: 1.2 } },
    prof: { name: 'Professor', app: { skin: '#6b4128', hair: '#3a3a3a', hairStyle: 'short', top: 'button', shirt: '#c2b280', shirt2: '#2fae5a', pants: '#5a4632', shoes: '#3a2a1a', acc: 'glasses' }, voice: { pitch: 0.92, rate: 0.95 } },
    aurelio: { name: 'Don Aurelio', app: { skin: '#b87a4b', hair: '#d8d8d8', hairStyle: 'slick', top: 'button', shirt: '#f2f2f2', shirt2: '#7a1f2b', pants: '#1c1c1c', shoes: '#111', acc: 'fedora' }, voice: { pitch: 0.7, rate: 0.85 } },
    sofia: { name: 'Sofia Leon', app: { skin: '#d39a6a', hair: '#151515', hairStyle: 'ponytail', top: 'jacket', shirt: '#7a1f2b', shirt2: '#1c1c1c', pants: '#1c1c1c', shoes: '#111', acc: 'none', accColor: '#e0a83a' }, voice: { pitch: 1.1, rate: 1.0 } },
    rico: { name: 'Rico Rapido', app: { skin: '#b87a4b', hair: '#151515', hairStyle: 'fade', top: 'tank', shirt: '#f2f2f2', shirt2: '#7a1f2b', pants: '#111111', shoes: '#7a1f2b', acc: 'backcap', accColor: '#7a1f2b' }, voice: { pitch: 1.05, rate: 1.22 } },
    hector: { name: 'Hector', app: { skin: '#8d5a35', hair: '#151515', hairStyle: 'buzz', top: 'flannel', shirt: '#7a1f2b', shirt2: '#1c1c1c', pants: '#1c1c1c', shoes: '#111', acc: 'bandana', accColor: '#1c1c1c' }, voice: { pitch: 0.55, rate: 0.9 } },
    paco: { name: 'Paco', app: { skin: '#d39a6a', hair: '#3b2a1a', hairStyle: 'curly', top: 'tee', shirt: '#7a1f2b', pants: '#3a5f8a', shoes: '#ecebe6', acc: 'none' }, voice: { pitch: 1.3, rate: 1.25 } },
    hale: { name: 'Commander Hale', app: { skin: '#f6d7bf', hair: '#8a7a60', hairStyle: 'buzz', top: 'jacket', shirt: '#1a1c20', shirt2: '#2c4a9a', pants: '#141518', shoes: '#111', acc: 'none' }, voice: { pitch: 0.75, rate: 0.95 } },
    kim: { name: 'Mr. Kim', app: { skin: '#e9b98f', hair: '#8a8a8a', hairStyle: 'short', top: 'button', shirt: '#2e8b57', pants: '#333333', shoes: '#111', acc: 'glasses' }, voice: { pitch: 0.9, rate: 0.95 } },
  };

  function single(app, view, frame) {
    const tmp = G.Tex.canvas(FW, FH), t = tmp.getContext('2d');
    if (view === 'left') { const s2 = G.Tex.canvas(FW, FH); drawFrame(s2.getContext('2d'), 0, 0, app, 'side', frame); t.translate(FW, 0); t.scale(-1, 1); t.drawImage(s2, 0, 0); t.setTransform(1, 0, 0, 1, 0, 0); }
    else drawFrame(t, 0, 0, app, view === 'right' ? 'side' : view, frame);
    outline(t, FW, FH);
    return tmp;
  }
  // portrait for dialogue: head + shoulders scaled
  function portrait(app, scale = 3) {
    const tmp = single(app, 'front', 0);
    const c = G.Tex.canvas(28 * scale, 28 * scale), ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 2, 0, 28, 28, 0, 0, 28 * scale, 28 * scale);
    return c;
  }
  function preview(ctx, app, view, frame, x, y, scale) {
    const tmp = single(app, view, frame);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, FW, FH, x, y, FW * scale, FH * scale);
  }

  return { FW, FH, COLS, ROWS, SKINS, SHIRTS, PANTS, HAIRS, HAIRSTYLES, TOPS, ACCS, ACC_COLORS, SHOES, PRESETS, CAST, create, redraw, setFrame, random, portrait, preview };
})();
