'use strict';
// ============================================================
// NEW CARLINGTON 2 - full 3D cinematics
// A separate perspective scene with modelled characters and
// cars, used ONLY for the intro and story cutscenes. Gameplay
// stays top-down with pixel-art characters.
// ============================================================
G.Cine = (function () {
  const U = G.U;
  const $ = (id) => document.getElementById(id);
  const PITCH = 36, ROAD = 10, NBK = 9; // city grid for the cinematic set
  let scene, cam, built = false;

  // ---------------- materials & textures ----------------
  const matCache = {};
  const lam = (c) => matCache['l' + c] || (matCache['l' + c] = new THREE.MeshLambertMaterial({ color: new THREE.Color(c) }));
  const pho = (c, sh = 60) => matCache['p' + c + sh] || (matCache['p' + c + sh] = new THREE.MeshPhongMaterial({ color: new THREE.Color(c), shininess: sh, specular: 0x555555 }));
  const emi = (c, i = 1) => matCache['e' + c + i] || (matCache['e' + c + i] = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) }));
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function glowTex(inner = 'rgba(255,255,255,1)') {
    const c = canvas(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, inner); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  }
  function facade(kind, seed) {
    const r = U.rng(seed), S = 128;
    const base = canvas(S, S), b = base.getContext('2d'), lit = canvas(S, S), l = lit.getContext('2d');
    const wall = { glass: '#1a2433', brick: '#3a2622', office: '#4a4c52' }[kind];
    b.fillStyle = wall; b.fillRect(0, 0, S, S);
    l.fillStyle = '#000'; l.fillRect(0, 0, S, S);
    const cols = kind === 'glass' ? 8 : 4, rows = kind === 'glass' ? 6 : 4, cw = S / cols, rh = S / rows;
    for (let yy = 0; yy < rows; yy++) for (let xx = 0; xx < cols; xx++) {
      const x0 = xx * cw + (kind === 'glass' ? 1 : cw * 0.2), y0 = yy * rh + rh * 0.22, w = kind === 'glass' ? cw - 2 : cw * 0.6, h = rh * 0.56;
      b.fillStyle = kind === 'glass' ? '#22344a' : '#15181e'; b.fillRect(x0, y0, w, h);
      const on = r() < (kind === 'glass' ? 0.42 : 0.35);
      if (on) { const warm = r() < (kind === 'brick' ? 0.8 : 0.45); l.fillStyle = warm ? ['#ffcf7a', '#ffb85a', '#ffe0a0'][r.int(0, 2)] : ['#bfe2ff', '#e8f4ff', '#9fd0ff'][r.int(0, 2)]; l.globalAlpha = 0.55 + r() * 0.45; l.fillRect(x0, y0, w, h); l.globalAlpha = 1; }
    }
    if (kind === 'brick') { b.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < S; y += 4) b.fillRect(0, y, S, 1); }
    const t1 = new THREE.CanvasTexture(base), t2 = new THREE.CanvasTexture(lit);
    [t1, t2].forEach((t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; });
    return new THREE.MeshLambertMaterial({ map: t1, emissive: 0xffffff, emissiveMap: t2, emissiveIntensity: 1 });
  }
  function roadTex() {
    const S = 512, c = canvas(S, S), x = c.getContext('2d'), k = S / PITCH;
    x.fillStyle = '#2a2c30'; x.fillRect(0, 0, S, S); // sidewalk / block base
    x.fillStyle = '#16171a'; x.fillRect(0, 0, S, ROAD / 2 * k); x.fillRect(0, S - ROAD / 2 * k, S, ROAD / 2 * k); x.fillRect(0, 0, ROAD / 2 * k, S); x.fillRect(S - ROAD / 2 * k, 0, ROAD / 2 * k, S);
    x.fillStyle = '#c9a03a'; for (let i = 0; i < S; i += 28) { x.fillRect(i, 0, 14, 2); x.fillRect(i, S - 2, 14, 2); x.fillRect(0, i, 2, 14); x.fillRect(S - 2, i, 2, 14); }
    x.fillStyle = '#3a3c42'; x.fillRect(ROAD / 2 * k, ROAD / 2 * k, S - ROAD * k, S - ROAD * k);
    x.fillStyle = '#44464c'; x.fillRect((ROAD / 2 + 2) * k, (ROAD / 2 + 2) * k, S - (ROAD + 4) * k, S - (ROAD + 4) * k);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  }
  function signTex(text, fg, bg, glow) {
    const c = canvas(512, 96), x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, 512, 96);
    x.font = 'bold 54px Impact, "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = glow || fg; x.shadowBlur = 18; x.fillStyle = fg; x.fillText(text, 256, 52); x.shadowBlur = 0;
    return new THREE.CanvasTexture(c);
  }

  // ---------------- 3D people ----------------
  function box(w, h, d, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; return o; }
  function cyl(r1, r2, h, m, seg = 10) { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); o.castShadow = true; return o; }
  function person(app, o = {}) {
    const sc = o.scale || 1;
    const root = new THREE.Group(), hips = new THREE.Group(); root.add(hips); hips.position.y = 0.94;
    const skin = lam(app.skin || '#8d5524'), shirt = lam(app.shirt || '#444'), shirt2 = lam(app.shirt2 || '#ddd'), pants = lam(app.pants || '#222'), shoe = lam(app.shoes || '#111'), hairM = lam(app.hair || '#151515');
    const top = app.top || 'tee', longSleeve = top === 'jacket' || top === 'hoodie' || top === 'button' || top === 'flannel';
    // torso
    const torso = new THREE.Group(); hips.add(torso);
    torso.add(box(0.46, 0.6, 0.26, shirt, 0, 0.32, 0));
    torso.add(box(0.44, 0.14, 0.25, pants, 0, -0.02, 0)); // belt line
    if (top === 'jacket' || top === 'hoodie') { torso.add(box(0.1, 0.56, 0.02, shirt2, 0, 0.33, 0.135)); }
    if (top === 'jersey' || top === 'tank') { torso.add(box(0.47, 0.06, 0.27, shirt2, 0, 0.6, 0)); }
    if (top === 'button' || top === 'flannel') { torso.add(box(0.03, 0.5, 0.02, shirt2, 0, 0.33, 0.135)); torso.add(box(0.24, 0.06, 0.2, shirt, 0, 0.64, 0.04)); }
    if (top === 'hoodie') torso.add(box(0.36, 0.14, 0.12, shirt, 0, 0.62, -0.15));
    if (app.acc === 'chain') { const ch = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 6, 16), pho('#e8c547', 120)); ch.rotation.x = Math.PI / 2.4; ch.position.set(0, 0.6, 0.05); torso.add(ch); }
    if (app.acc === 'badge') torso.add(box(0.06, 0.07, 0.02, pho('#e8c547', 120), 0.12, 0.45, 0.135));
    // head
    const head = new THREE.Group(); head.position.set(0, 0.72, 0); torso.add(head);
    head.add(box(0.12, 0.1, 0.12, skin, 0, -0.04, 0));
    const skull = box(0.3, 0.34, 0.3, skin, 0, 0.16, 0); head.add(skull);
    head.add(box(0.05, 0.04, 0.02, lam('#141414'), -0.07, 0.19, 0.152)); head.add(box(0.05, 0.04, 0.02, lam('#141414'), 0.07, 0.19, 0.152));
    head.add(box(0.1, 0.025, 0.02, lam('#5a2a22'), 0, 0.07, 0.152));
    const hs = app.hairStyle || 'short';
    if (hs === 'dreads') {
      head.add(box(0.32, 0.1, 0.32, hairM, 0, 0.33, 0));
      const r = U.rng(7);
      for (let i = 0; i < 22; i++) {
        const a = Math.PI * 0.15 + (i / 21) * Math.PI * 1.7, rr = 0.155;
        const len = 0.42 + r() * 0.22, d = cyl(0.028, 0.022, len, hairM, 5);
        const px = Math.sin(a) * rr, pz = -Math.cos(a) * rr;
        if (pz > 0.08) continue; // keep the face clear
        d.position.set(px, 0.3 - len / 2, pz); d.rotation.z = -px * 0.9; d.rotation.x = pz * 0.6;
        head.add(d);
      }
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 6, 12), lam('#2fae5a')); tie.position.set(0, 0.36, -0.12); tie.rotation.x = 1.2; head.add(tie);
    } else if (hs === 'afro') { const a = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), hairM); a.position.set(0, 0.32, -0.03); a.scale.set(1, 0.85, 1); a.castShadow = true; head.add(a); }
    else if (hs === 'braids') { head.add(box(0.32, 0.06, 0.32, hairM, 0, 0.34, 0)); for (let i = 0; i < 5; i++) head.add(box(0.03, 0.3, 0.03, hairM, -0.1 + i * 0.05, 0.12, -0.16)); }
    else if (hs === 'ponytail') { head.add(box(0.32, 0.08, 0.32, hairM, 0, 0.34, 0)); const pt = cyl(0.05, 0.03, 0.3, hairM, 6); pt.position.set(0, 0.22, -0.2); pt.rotation.x = 0.5; head.add(pt); }
    else if (hs === 'long') { head.add(box(0.33, 0.08, 0.33, hairM, 0, 0.34, 0)); head.add(box(0.33, 0.4, 0.06, hairM, 0, 0.12, -0.16)); }
    else if (hs === 'slick') { head.add(box(0.31, 0.06, 0.33, pho(app.hair || '#151515', 140), 0, 0.345, -0.01)); }
    else if (hs === 'mohawk') { head.add(box(0.06, 0.16, 0.3, hairM, 0, 0.4, 0)); }
    else if (hs === 'curly') { for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), hairM); s.position.set(-0.12 + (i % 4) * 0.08, 0.34 + (i > 3 ? 0.03 : 0), -0.06 + (i > 3 ? 0.08 : 0)); head.add(s); } }
    else if (hs !== 'bald') head.add(box(0.31, hs === 'buzz' || hs === 'fade' ? 0.03 : 0.07, 0.31, hairM, 0, 0.34, -0.005));
    const acc = app.acc, ac = lam(app.accColor || '#222');
    if (acc === 'shades') head.add(box(0.28, 0.06, 0.03, pho('#0a0a0a', 160), 0, 0.2, 0.16));
    if (acc === 'glasses') head.add(box(0.28, 0.05, 0.02, lam('#d8d8d8'), 0, 0.2, 0.16));
    if (acc === 'cap' || acc === 'backcap') { head.add(box(0.32, 0.09, 0.32, ac, 0, 0.37, 0)); head.add(box(0.26, 0.02, 0.14, ac, 0, 0.33, acc === 'cap' ? 0.2 : -0.2)); }
    if (acc === 'beanie') head.add(box(0.33, 0.14, 0.33, ac, 0, 0.37, 0));
    if (acc === 'bandana' || acc === 'headband') head.add(box(0.32, 0.05, 0.32, ac, 0, 0.29, 0));
    if (acc === 'fedora') { const br = cyl(0.26, 0.26, 0.02, lam('#2a2a2a'), 16); br.position.y = 0.36; head.add(br); const cr = cyl(0.15, 0.17, 0.13, lam('#2a2a2a'), 12); cr.position.y = 0.43; head.add(cr); head.add(box(0.33, 0.03, 0.33, lam('#7a1f2b'), 0, 0.38, 0)); }
    // arms
    const arm = (side) => {
      const sh = new THREE.Group(); sh.position.set(side * 0.3, 0.56, 0); torso.add(sh);
      sh.add(box(0.13, 0.3, 0.14, shirt, 0, -0.14, 0));
      const el = new THREE.Group(); el.position.set(0, -0.3, 0); sh.add(el);
      el.add(box(0.11, 0.27, 0.12, longSleeve ? shirt : skin, 0, -0.13, 0));
      el.add(box(0.1, 0.1, 0.1, skin, 0, -0.31, 0));
      return { sh, el };
    };
    const L = arm(-1), R = arm(1);
    const leg = (side) => {
      const hp = new THREE.Group(); hp.position.set(side * 0.12, -0.06, 0); hips.add(hp);
      hp.add(box(0.17, 0.44, 0.18, pants, 0, -0.21, 0));
      const kn = new THREE.Group(); kn.position.set(0, -0.44, 0); hp.add(kn);
      kn.add(box(0.15, 0.42, 0.16, pants, 0, -0.2, 0));
      kn.add(box(0.16, 0.08, 0.28, shoe, 0, -0.42, 0.05));
      return { hp, kn };
    };
    const LL = leg(-1), RL = leg(1);
    root.scale.setScalar(sc * (o.big ? 1.12 : 1));
    const P = { root, hips, torso, head, L, R, LL, RL, mode: o.mode || 'idle', t: Math.random() * 5, speed: 0, ph: Math.random() * 6 };
    P.update = (dt) => animate(P, dt);
    return P;
  }
  function animate(P, dt) {
    P.t += dt; const t = P.t, m = P.mode;
    const set = (g, x, y, z) => { g.rotation.set(x || 0, y || 0, z || 0); };
    P.hips.position.y = 0.94; P.torso.rotation.set(0, 0, 0); P.head.rotation.set(0, 0, 0);
    if (m === 'walk' || m === 'run') {
      const f = m === 'run' ? 11 : 6.5, a = m === 'run' ? 0.9 : 0.55, s = Math.sin(t * f);
      set(P.LL.hp, s * a); set(P.RL.hp, -s * a); set(P.LL.kn, Math.max(0, -Math.cos(t * f)) * a * 1.2); set(P.RL.kn, Math.max(0, Math.cos(t * f)) * a * 1.2);
      set(P.L.sh, -s * a * 0.8, 0, 0.06); set(P.R.sh, s * a * 0.8, 0, -0.06); set(P.L.el, -0.4 - (m === 'run' ? 0.6 : 0)); set(P.R.el, -0.4 - (m === 'run' ? 0.6 : 0));
      P.hips.position.y = 0.94 + Math.abs(Math.cos(t * f)) * (m === 'run' ? 0.06 : 0.03); P.torso.rotation.x = m === 'run' ? 0.18 : 0.03;
      return;
    }
    const br = Math.sin(t * 2) * 0.015;
    set(P.LL.hp); set(P.RL.hp); set(P.LL.kn); set(P.RL.kn);
    set(P.L.sh, 0, 0, 0.08); set(P.R.sh, 0, 0, -0.08); set(P.L.el, -0.1); set(P.R.el, -0.1);
    P.torso.rotation.x = br;
    if (m === 'cross') { set(P.L.sh, -0.9, 0.5, 0.25); set(P.L.el, -1.7, 0, 0); set(P.R.sh, -0.9, -0.5, -0.25); set(P.R.el, -1.7, 0, 0); P.head.rotation.y = Math.sin(t * 0.6) * 0.15; }
    else if (m === 'lean') { P.torso.rotation.x = -0.12; set(P.L.sh, -0.9, 0.5, 0.25); set(P.L.el, -1.7); set(P.R.sh, -0.9, -0.5, -0.25); set(P.R.el, -1.7); set(P.RL.hp, 0.35, 0, -0.1); set(P.RL.kn, 0.7); set(P.LL.hp, -0.05); P.head.rotation.y = Math.sin(t * 0.5) * 0.12; }
    else if (m === 'talk') { set(P.R.sh, -0.6 - Math.sin(t * 3) * 0.3, 0, -0.3); set(P.R.el, -0.8 + Math.sin(t * 4.2) * 0.3); set(P.L.sh, -0.2, 0, 0.15); set(P.L.el, -0.5); P.head.rotation.y = Math.sin(t * 1.7) * 0.15; P.head.rotation.x = Math.sin(t * 3.1) * 0.05; }
    else if (m === 'point') { set(P.R.sh, -1.45, 0, -0.1); set(P.R.el, -0.1); P.head.rotation.x = -0.05; }
    else if (m === 'wave') { set(P.R.sh, -2.6, 0, -0.3); set(P.R.el, -0.4 + Math.sin(t * 9) * 0.4); }
    else if (m === 'angry') { set(P.R.sh, -1.2 - Math.abs(Math.sin(t * 5)) * 0.5, 0, -0.2); set(P.R.el, -0.6); set(P.L.sh, -0.3, 0, 0.3); set(P.L.el, -1.3); P.torso.rotation.x = 0.12 + Math.sin(t * 5) * 0.04; P.head.rotation.x = Math.sin(t * 5) * 0.08; }
    else if (m === 'struggle') { set(P.L.sh, -0.8 + Math.sin(t * 13) * 0.5, 0, 0.6); set(P.R.sh, -0.8 + Math.cos(t * 11) * 0.5, 0, -0.6); P.torso.rotation.z = Math.sin(t * 8) * 0.15; set(P.LL.hp, Math.sin(t * 9) * 0.4); set(P.RL.hp, -Math.sin(t * 9) * 0.4); }
    else if (m === 'grab') { set(P.L.sh, -1.3, 0, 0.2); set(P.R.sh, -1.3, 0, -0.2); set(P.L.el, -0.3); set(P.R.el, -0.3); P.torso.rotation.x = 0.2; }
    else if (m === 'crouch') { P.hips.position.y = 0.55; set(P.LL.hp, -1.4); set(P.RL.hp, -1.4); set(P.LL.kn, 2.2); set(P.RL.kn, 2.2); P.torso.rotation.x = 0.35; set(P.L.sh, -0.8); set(P.R.sh, -0.8); }
    else if (m === 'cheer') { const k = Math.abs(Math.sin(t * 6)); set(P.L.sh, -2.7 - k * 0.3, 0, 0.3); set(P.R.sh, -2.7 - k * 0.3, 0, -0.3); P.hips.position.y = 0.94 + k * 0.12; }
    else if (m === 'dribble') { set(P.R.sh, -0.7 + Math.sin(t * 8) * 0.25, 0, -0.1); set(P.R.el, -0.6); P.torso.rotation.x = 0.15; set(P.LL.hp, 0.25); set(P.LL.kn, 0.35); set(P.RL.hp, -0.2); }
    else if (m === 'hold') { set(P.L.sh, -0.5, 0, 0.2); set(P.L.el, -1.2); }
  }

  // ---------------- 3D cars ----------------
  function car(color, type = 'sedan', o = {}) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const D = { sedan: [4.6, 0.62, 1.9, 0.58, 2.3, 0.6], muscle: [4.9, 0.66, 2.0, 0.45, 2.0, 0.5], lowrider: [5.3, 0.55, 2.1, 0.32, 2.5, 0.55], suv: [5.0, 0.95, 2.2, 0.62, 3.1, 0.85], sports: [4.5, 0.55, 1.95, 0.4, 1.9, 0.45] }[type];
    const [len, h, wid, ride, cabL, cabH] = D;
    const paint = new THREE.MeshPhongMaterial({ color: new THREE.Color(color), shininess: 110, specular: 0x8a8a8a });
    const glass = new THREE.MeshPhongMaterial({ color: 0x0b0f16, shininess: 160, specular: 0xbfd0ff });
    const chas = box(len, h, wid, paint, 0, ride + h / 2, 0); body.add(chas);
    const cg = new THREE.BoxGeometry(cabL, cabH, wid * 0.86), pos = cg.attributes.position;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0) { pos.setX(i, pos.getX(i) * (type === 'suv' ? 0.92 : 0.7) - 0.08); pos.setZ(i, pos.getZ(i) * 0.9); }
    cg.computeVertexNormals();
    const cab = new THREE.Mesh(cg, [glass, glass, paint, paint, glass, glass]); cab.position.set(type === 'suv' ? -0.3 : -0.2, ride + h + cabH / 2, 0); cab.castShadow = true; body.add(cab);
    if (o.stripes) { body.add(box(len + 0.01, 0.02, 0.18, emi(o.stripes, 0.9), 0, ride + h + 0.005, 0.2)); body.add(box(len + 0.01, 0.02, 0.18, emi(o.stripes, 0.9), 0, ride + h + 0.005, -0.2)); }
    // lights
    const hl = emi('#fff6d8', 1.2), tl = emi('#ff2a2a', 1);
    [-1, 1].forEach((s) => { body.add(box(0.06, 0.14, 0.34, hl, len / 2 + 0.01, ride + h * 0.65, s * wid * 0.33)); body.add(box(0.06, 0.12, 0.4, tl, -len / 2 - 0.01, ride + h * 0.7, s * wid * 0.32)); });
    body.add(box(0.08, 0.18, wid * 0.5, lam('#1a1a1a'), len / 2 + 0.02, ride + h * 0.35, 0));
    if (o.police) { const bar = new THREE.Group(); bar.position.set(-0.2, ride + h + cabH + 0.08, 0); const r = box(0.3, 0.12, 0.5, emi('#ff2020', 1.6), 0, 0, -0.3), b = box(0.3, 0.12, 0.5, emi('#2050ff', 1.6), 0, 0, 0.3); bar.add(r); bar.add(b); body.add(bar); g.userData.bar = [r, b]; }
    // wheels
    const tire = lam('#111'), rim = o.chrome ? pho('#e8e8e0', 160) : pho('#8a8e94', 90); const wheels = [];
    [[len * 0.32, 1], [len * 0.32, -1], [-len * 0.32, 1], [-len * 0.32, -1]].forEach(([x, s]) => {
      const w = new THREE.Group(); w.position.set(x, 0.38, s * (wid / 2 - 0.08));
      const tr = cyl(0.38, 0.38, 0.26, tire, 16); tr.rotation.x = Math.PI / 2; w.add(tr);
      const rm = cyl(0.24, 0.24, 0.28, rim, 10); rm.rotation.x = Math.PI / 2; w.add(rm);
      g.add(w); wheels.push(w);
    });
    // light pools on the ground
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ map: G.Cine._glow, color: 0xfff0c0, transparent: true, opacity: o.lights === false ? 0 : 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    gl.rotation.x = -Math.PI / 2; gl.position.set(len / 2 + 4.4, 0.03, 0); g.add(gl);
    g.userData = Object.assign(g.userData, { body, wheels, len, speed: 0, hop: 0, type });
    return g;
  }
  function carUpdate(c, dt, t) {
    const u = c.userData; u.wheels.forEach((w) => { w.children.forEach((m) => (m.rotation.y -= u.speed * dt / 0.38)); });
    if (u.type === 'lowrider' && u.hop) { const k = Math.max(0, Math.sin(t * 5 + (u.ph || 0))); u.body.position.y = k * 0.55 * u.hop; u.body.rotation.z = Math.sin(t * 5 + (u.ph || 0)) * 0.08 * u.hop; }
    else u.body.position.y = Math.sin(t * 30) * 0.008 * Math.min(1, u.speed / 10);
    if (u.bar) { const on = Math.floor(t * 6) % 2; u.bar[0].visible = !!on; u.bar[1].visible = !on; }
  }

  // ---------------- the city set ----------------
  function build() {
    G.Cine._glow = glowTex();
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0c1224, 0.0032);
    cam = new THREE.PerspectiveCamera(50, 1, 0.3, 3000);
    // sky dome
    const sky = new THREE.SphereGeometry(1800, 24, 16), col = [], p = sky.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 1800, c = new THREE.Color(0x05070f).lerp(new THREE.Color(0x24204a), U.clamp(1 - y * 2.2, 0, 1)).lerp(new THREE.Color(0x6a3a4a), U.clamp(1 - y * 9, 0, 1) * 0.7); col.push(c.r, c.g, c.b); }
    sky.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    scene.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })));
    const sp = []; const r = U.rng(4); for (let i = 0; i < 900; i++) { const a = r() * Math.PI * 2, e = 0.12 + r() * 1.3; sp.push(Math.cos(a) * Math.cos(e) * 1700, Math.sin(e) * 1700, Math.sin(a) * Math.cos(e) * 1700); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 })));
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,250,235,1)'), color: 0xfff6e0, fog: false, depthWrite: false }));
    moon.position.set(-700, 520, -1100); moon.scale.set(260, 260, 1); scene.add(moon);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(34, 32), new THREE.MeshBasicMaterial({ color: 0xfffbea, fog: false })); disc.position.copy(moon.position); disc.lookAt(0, 0, 0); scene.add(disc);
    // lights
    scene.add(new THREE.HemisphereLight(0x5060a0, 0x201810, 0.55));
    const mo = new THREE.DirectionalLight(0xa8b8ff, 0.55); mo.position.set(-120, 200, -160); mo.castShadow = true; mo.shadow.mapSize.set(2048, 2048);
    const scm = mo.shadow.camera; scm.left = -40; scm.right = 40; scm.top = 40; scm.bottom = -40; scm.near = 10; scm.far = 600; mo.shadow.bias = -0.0008;
    scene.add(mo); scene.add(mo.target); G.Cine._moon = mo;
    // ground with the street grid
    const SX = 720, SZ = 864, rt = roadTex(); rt.repeat.set(SX / PITCH, SZ / PITCH); rt.offset.set(0.5, 0.5);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(SX, SZ), new THREE.MeshPhongMaterial({ map: rt, shininess: 40, specular: 0x222233 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(-54, 0, 18); ground.receiveShadow = true; scene.add(ground);
    // keep these blocks empty for the sets
    const reserved = new Set(['-3,1', '3,1', '0,0', '0,1', '-1,1', '1,1', '0,-1', '5,3', '6,3', '6,2', '5,2']);
    const mats = { glass: facade('glass', 3), brick: facade('brick', 5), office: facade('office', 9) }, geos = { glass: [], brick: [], office: [] }, roofs = [], tops = [];
    const rr = U.rng(2004);
    for (let bz = -NBK; bz < NBK; bz++) for (let bx = -NBK; bx < NBK; bx++) {
      if (reserved.has(bx + ',' + bz)) continue;
      if (bx >= 7) continue; // the docks and water live east
      const cx = bx * PITCH + PITCH / 2, cz = bz * PITCH + PITCH / 2, dc = Math.hypot(cx + 40, cz + 160);
      const tall = dc < 190, n = tall ? rr.int(1, 2) : rr.int(2, 4);
      for (let k = 0; k < n; k++) {
        const w = tall ? rr.range(12, 22) : rr.range(8, 12), d = tall ? rr.range(12, 22) : rr.range(8, 12);
        const h = tall ? rr.range(40, 150) * (1 - dc / 300) + 30 : rr.range(8, 26);
        const ox = n === 1 ? 0 : ((k % 2) ? 1 : -1) * (PITCH - ROAD - w) / 2 * 0.95, oz = n <= 2 ? 0 : (k < 2 ? -1 : 1) * (PITCH - ROAD - d) / 2 * 0.95;
        const kind = tall ? (rr() < 0.7 ? 'glass' : 'office') : rr() < 0.65 ? 'brick' : 'office';
        const geo = new THREE.BoxGeometry(w, h, d); G.boxUV(geo, w, h, d, kind === 'glass' ? 16 : 10, kind === 'glass' ? 12 : 8, 1000); geo.translate(cx + ox, h / 2, cz + oz);
        geos[kind].push(geo);
        const rf = new THREE.BoxGeometry(w + 0.6, 0.6, d + 0.6); rf.translate(cx + ox, h + 0.3, cz + oz); roofs.push(rf);
        if (h > 70) tops.push(cx + ox, h + 4, cz + oz);
      }
    }
    for (const k in geos) if (geos[k].length) { const m = new THREE.Mesh(G.mergeGeos(geos[k]), mats[k]); m.castShadow = true; m.receiveShadow = true; scene.add(m); }
    scene.add(new THREE.Mesh(G.mergeGeos(roofs), lam('#16181c')));
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tops, 3));
    G.Cine._blink = new THREE.Points(tg, new THREE.PointsMaterial({ color: 0xff2a2a, size: 6, map: G.Cine._glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    scene.add(G.Cine._blink);
    // street lamps: glowing heads + warm pools on the asphalt
    const heads = [], pools = [];
    for (let i = -NBK; i <= NBK; i++) for (let j = -NBK; j < NBK; j++) {
      if (i * PITCH > 7 * PITCH) continue;
      const a = j * PITCH + PITCH / 2;
      heads.push(i * PITCH + 4.5, 7, a, a, 7, i * PITCH - 4.5); pools.push([i * PITCH + 3.5, a], [a, i * PITCH - 3.5]);
    }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(heads, 3));
    scene.add(new THREE.Points(hg, new THREE.PointsMaterial({ color: 0xffc070, size: 5, map: G.Cine._glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    const pm = new THREE.InstancedMesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ map: G.Cine._glow, color: 0xff9a40, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }), pools.length);
    const dm = new THREE.Object3D(); pools.forEach(([x, z], i) => { dm.position.set(x, 0.05, z); dm.rotation.set(-Math.PI / 2, 0, 0); dm.updateMatrix(); pm.setMatrixAt(i, dm.matrix); }); scene.add(pm);
    const poleG = []; pools.forEach(([x, z], i) => { if (i % 2) return; const g = new THREE.CylinderGeometry(0.12, 0.15, 7, 6); g.translate(x + 1, 3.5, z); poleG.push(g); });
    scene.add(new THREE.Mesh(G.mergeGeos(poleG), lam('#2a2c30')));
    // ambient traffic: instanced bodies + headlight/taillight points
    const NT = 90, tb = new THREE.InstancedMesh(new THREE.BoxGeometry(4.2, 1.3, 1.9), new THREE.MeshPhongMaterial({ shininess: 90 }), NT);
    const cars = [], cr = U.rng(17), tcol = new THREE.Color();
    for (let i = 0; i < NT; i++) { const ax = cr() < 0.5, lane = cr.int(-NBK, NBK - 1) * PITCH + (cr() < 0.5 ? 2.2 : -2.2), dir = cr() < 0.5 ? 1 : -1; cars.push({ ax, lane: ax ? lane : lane, s: cr.range(-NBK * PITCH, NBK * PITCH), v: cr.range(12, 22) * dir }); tb.setColorAt(i, tcol.setHex(cr.pick([0x8a1a1a, 0x1a3a8a, 0xd8d8d8, 0x1a1a1a, 0x2a6a3a, 0xc9a03a, 0x5a5a62]))); }
    scene.add(tb);
    const lp = new THREE.BufferGeometry(); lp.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NT * 6), 3)); lp.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(NT * 6), 3));
    const lpts = new THREE.Points(lp, new THREE.PointsMaterial({ size: 4, map: G.Cine._glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); lpts.frustumCulled = false; scene.add(lpts);
    G.Cine._traffic = { tb, cars, lp, dm: new THREE.Object3D() };
    // docks & water to the east
    const water = new THREE.Mesh(new THREE.PlaneGeometry(1600, 2600), new THREE.MeshPhongMaterial({ color: 0x0a1a2a, shininess: 120, specular: 0x6a8ab0 }));
    water.rotation.x = -Math.PI / 2; water.position.set(8.5 * PITCH + 800, -0.4, 0); scene.add(water);
    const cont = [], cc = U.rng(9), ccol = ['#8a2a1a', '#1a4a7a', '#2a6a3a', '#c9a03a', '#5a5a62', '#7a1f2b'];
    const cMats = {}; ccol.forEach((c) => (cMats[c] = []));
    for (let i = 0; i < 70; i++) { const x = 7 * PITCH + 6 + cc.int(0, 7) * 6.5, z = -5 * PITCH + cc.int(0, 30) * 9, st = cc.int(1, 3); if (Math.abs(x - (7 * PITCH + 20)) < 22 && Math.abs(z - 2 * PITCH) < 26) continue; for (let s = 0; s < st; s++) { const g = new THREE.BoxGeometry(6, 2.6, 2.5); g.rotateY(Math.PI / 2); g.translate(x, 1.3 + s * 2.6, z); cMats[cc.pick(ccol)].push(g); } }
    for (const c in cMats) if (cMats[c].length) { const m = new THREE.Mesh(G.mergeGeos(cMats[c]), lam(c)); m.castShadow = true; m.receiveShadow = true; scene.add(m); }
    [[8.3 * PITCH, -60], [8.3 * PITCH, 90]].forEach(([x, z]) => { const cr2 = new THREE.Group(); cr2.add(box(1.2, 40, 1.2, lam('#c9a03a'), -4, 20, -4), box(1.2, 40, 1.2, lam('#c9a03a'), 4, 20, -4), box(1.2, 40, 1.2, lam('#c9a03a'), -4, 20, 4), box(1.2, 40, 1.2, lam('#c9a03a'), 4, 20, 4), box(40, 2, 2, lam('#c9a03a'), 12, 41, 0)); cr2.position.set(x, 0, z); scene.add(cr2); });

    buildSets();
    built = true;
  }

  // ---------------- story sets ----------------
  const SET = {};
  function sign(text, fg, bg, x, y, z, ry, w = 10, h = 1.9) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: signTex(text, fg, bg), transparent: false }));
    m.position.set(x, y, z); m.rotation.y = ry || 0; scene.add(m); return m;
  }
  function plight(c, i, d, x, y, z) { const l = new THREE.PointLight(c, i, d, 2); l.position.set(x, y, z); scene.add(l); return l; }
  function buildSets() {
    const C = G.Sprites.CAST, PR = G.Sprites.PRESETS;
    // Leones: Casa Leon Customs garage, block (-3,1)
    const lx = -3 * PITCH + PITCH / 2, lz = 1 * PITCH + PITCH / 2;
    const gar = new THREE.Group(); scene.add(gar);
    gar.add(box(22, 9, 1, lam('#3a2a22'), lx, 4.5, lz - 8), box(1, 9, 14, lam('#3a2a22'), lx - 11, 4.5, lz - 1), box(1, 9, 14, lam('#3a2a22'), lx + 11, 4.5, lz - 1), box(23, 0.8, 15, lam('#241a16'), lx, 9.2, lz - 1));
    sign('CASA LEON CUSTOMS', '#ffcf6a', '#2a0e12', lx, 7.4, lz + 6.6, 0, 14, 2.2);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 18), new THREE.MeshPhongMaterial({ color: 0x3a3a3e, shininess: 90, specular: 0x444444 })); floor.rotation.x = -Math.PI / 2; floor.position.set(lx, 0.04, lz); floor.receiveShadow = true; scene.add(floor);
    plight(0xffa040, 2.2, 30, lx, 7, lz + 2); plight(0xff4060, 1.2, 22, lx - 8, 3, lz - 4);
    const lr1 = car('#7a1f2b', 'lowrider', { chrome: true }); lr1.position.set(lx - 4.5, 0, lz + 1); lr1.rotation.y = Math.PI / 2 - 0.25; lr1.userData.hop = 1; lr1.userData.ph = 0; scene.add(lr1);
    const lr2 = car('#3a1a5a', 'lowrider', { chrome: true }); lr2.position.set(lx + 4.5, 0, lz + 1); lr2.rotation.y = Math.PI / 2 + 0.25; lr2.userData.hop = 1; lr2.userData.ph = 1.7; scene.add(lr2);
    const ppl = (app, x, z, ry, mode, o) => { const p = person(app, Object.assign({ mode }, o)); p.root.position.set(x, 0, z); p.root.rotation.y = ry; scene.add(p.root); return p; };
    SET.leon = { x: lx, z: lz, cars: [lr1, lr2], people: [ppl(C.aurelio.app, lx, lz + 4, 0, 'cross'), ppl(C.sofia.app, lx + 1.6, lz + 3.5, -0.2, 'idle'), ppl(C.hector.app, lx - 1.8, lz + 3.2, 0.2, 'cross', { big: true }), ppl(C.rico.app, lx + 7, lz + 4.5, -0.6, 'talk'), ppl(PR.leon(), lx - 7, lz + 4.2, 0.5, 'idle'), ppl(C.paco.app, lx + 8.5, lz - 2, -1.2, 'idle')] };
    // Brass: the court and the gym, block (3,1)
    const bx = 3 * PITCH + PITCH / 2, bz = 1 * PITCH + PITCH / 2;
    const court = new THREE.Mesh(new THREE.PlaneGeometry(16, 24), new THREE.MeshPhongMaterial({ color: 0x245c33, shininess: 30 })); court.rotation.x = -Math.PI / 2; court.position.set(bx, 0.05, bz); court.receiveShadow = true; scene.add(court);
    const key = new THREE.Mesh(new THREE.PlaneGeometry(5, 6), lam('#1f4a2a')); key.rotation.x = -Math.PI / 2; key.position.set(bx, 0.06, bz - 9); scene.add(key);
    [[-1, 'n'], [1, 's']].forEach(([s]) => { const pole = cyl(0.12, 0.12, 4, lam('#3a3c42')); pole.position.set(bx, 2, bz + s * 12.5); scene.add(pole); scene.add(box(1.8, 1.1, 0.1, lam('#e8e8e0'), bx, 3.9, bz + s * 12)); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 6, 14), lam('#ff6a2a')); rim.rotation.x = Math.PI / 2; rim.position.set(bx, 3.3, bz + s * 11.6); scene.add(rim); });
    for (let i = -6; i <= 6; i++) { scene.add(box(0.06, 3, 0.06, lam('#6a6e74'), bx - 8.5, 1.5, bz + i * 2)); scene.add(box(0.06, 3, 0.06, lam('#6a6e74'), bx + 8.5, 1.5, bz + i * 2)); }
    const fence = new THREE.MeshBasicMaterial({ color: 0x8a8e94, transparent: true, opacity: 0.18, side: THREE.DoubleSide }); [[-8.5], [8.5]].forEach(([dx]) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(24, 3), fence); f.rotation.y = Math.PI / 2; f.position.set(bx + dx, 1.5, bz); scene.add(f); });
    scene.add(box(14, 10, 8, lam('#2a3a2e'), bx + 4, 5, bz - 17));
    sign('BRASS KNUCKLE GYM', '#e8c547', '#0e2614', bx + 4, 8, bz - 12.9, 0, 12, 2);
    plight(0x3fd16a, 2.0, 34, bx, 6, bz - 4); plight(0xffd090, 1.4, 26, bx + 3, 6, bz + 7);
    const em = car('#1f8a45', 'muscle', { stripes: '#e8c547' }); em.position.set(bx - 12.5, 0, bz + 4); em.rotation.y = Math.PI / 2; scene.add(em);
    SET.brass = { x: bx, z: bz, cars: [em], people: [ppl(C.earl.app, bx + 1, bz - 6, Math.PI, 'cross', { big: true }), ppl(C.tasha.app, bx + 2.6, bz - 5.5, Math.PI + 0.3, 'idle'), ppl(C.pooh.app, bx - 2.5, bz + 1, Math.PI - 0.4, 'dribble'), ppl(C.slick.app, bx - 6, bz - 4, Math.PI * 0.6, 'lean'), ppl(PR.brass(), bx + 5, bz - 2, -2.2, 'talk'), ppl(PR.brass(), bx + 6, bz - 3, 2.2, 'idle')] };
    // the chase road runs along z = -PITCH
    SET.chase = { a: car('#1f8a45', 'muscle', { stripes: '#e8c547' }), b: car('#7a1f2b', 'lowrider', { chrome: true }), c: car('#141414', 'suv') };
    [SET.chase.a, SET.chase.b, SET.chase.c].forEach((c) => { c.visible = false; scene.add(c); });
    // the standoff: intersection (0, 2*PITCH)
    const ix = 0, iz = 2 * PITCH;
    plight(0xffc080, 2.2, 30, ix + 4, 7, iz + 4);
    SET.stand = { x: ix, z: iz, brass: [ppl(PR.brass(), ix - 3.4, iz + 0.6, Math.PI / 2, 'angry'), ppl(C.pooh.app, ix - 4.6, iz - 1.2, Math.PI / 2, 'idle'), ppl(PR.brass(), ix - 5, iz + 1.8, Math.PI / 2, 'cross')], leon: [ppl(PR.leon(), ix + 3.4, iz + 0.4, -Math.PI / 2, 'angry'), ppl(C.rico.app, ix + 4.6, iz - 1.2, -Math.PI / 2, 'point'), ppl(PR.leon(), ix + 5.2, iz + 1.6, -Math.PI / 2, 'cross')] };
    // Dre and his Stallion: block (0,0) south curb
    const dx = PITCH / 2 + 2, dz = PITCH - ROAD / 2 - 1.2;
    const dcar = car('#2fae5a', 'muscle', { stripes: null }); dcar.position.set(dx, 0, dz + 3.3); dcar.rotation.y = 0; scene.add(dcar);
    plight(0xffc890, 2.4, 26, dx + 2, 7.5, dz + 1); plight(0x3fd16a, 0.9, 16, dx - 4, 2, dz - 3);
    const dre = person(C.dre.app, { mode: 'lean' }); dre.root.position.set(dx, 0, dz + 1.75); dre.root.rotation.y = Math.PI; scene.add(dre.root);
    const parked = car('#5a5a62', 'sedan', { lights: false }); parked.position.set(dx + 8.5, 0, dz + 3.4); scene.add(parked);
    SET.dre = { x: dx, z: dz, car: dcar, dre, player: null };
    // the kidnap set reuses Dre's street; the finale lives at the docks
    SET.kid = { suv: car('#0e0f12', 'suv'), men: [0, 1, 2].map(() => { const p = person(Object.assign(PR.leon(), { acc: 'bandana', accColor: '#d0202a', shirt: '#9a1a1a', top: 'flannel', shoes: '#0a0a0a' }), { mode: 'idle' }); p.root.visible = false; scene.add(p.root); return p; }), dre: person(C.dre.app, { mode: 'walk' }), pooh: person(C.pooh.app, { mode: 'crouch' }) };
    SET.kid.suv.visible = false; scene.add(SET.kid.suv); [SET.kid.dre, SET.kid.pooh].forEach((p) => { p.root.visible = false; scene.add(p.root); });
    const fx = 7 * PITCH + 20, fz = 2 * PITCH;
    plight(0xff3030, 1.4, 40, fx - 6, 4, fz + 10); plight(0x3050ff, 1.4, 40, fx + 6, 4, fz + 10); plight(0xffc890, 1.8, 40, fx, 9, fz);
    const wreck = car('#1f6a35', 'sports', { lights: false }); wreck.position.set(fx + 9, 0, fz - 6); wreck.rotation.set(0, 0.6, 0.06); scene.add(wreck);
    const smoke = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Array(60).fill(0).map((_, i) => (i % 3 === 1 ? Math.random() * 6 + 1 : (Math.random() - 0.5) * 2)), 3)), new THREE.PointsMaterial({ color: 0x555a60, size: 3.5, map: G.Cine._glow, transparent: true, opacity: 0.45, depthWrite: false }));
    smoke.position.set(fx + 9, 0, fz - 6); scene.add(smoke);
    const hsuv = car('#0e0f12', 'suv'); hsuv.position.set(fx - 30, 0, fz + 1); hsuv.rotation.y = 0; hsuv.visible = false; scene.add(hsuv);
    const ia = car('#f2f2f2', 'sedan', { police: true }); ia.position.set(fx - 30, 0, fz + 7); ia.visible = false; scene.add(ia);
    SET.fin = { x: fx, z: fz, wreck, smoke, hsuv, ia,
      brass: [ppl(C.earl.app, fx - 2, fz + 14, Math.PI, 'walk', { big: true }), ppl(C.tasha.app, fx - 3.6, fz + 15, Math.PI, 'walk'), ppl(C.pooh.app, fx - 5.2, fz + 15.6, Math.PI, 'walk')],
      leon: [ppl(C.aurelio.app, fx + 2, fz + 14, Math.PI, 'walk'), ppl(C.sofia.app, fx + 3.6, fz + 15, Math.PI, 'walk'), ppl(C.hector.app, fx + 5.4, fz + 15.4, Math.PI, 'walk', { big: true }), ppl(C.rico.app, fx + 7, fz + 16, Math.PI, 'walk')],
      hale: ppl(C.hale.app, fx - 27, fz + 3, Math.PI / 2, 'idle'), dre: ppl(C.dre.app, fx - 1, fz - 2, 0, 'idle'), slick: ppl(C.slick.app, fx + 6, fz - 3, -1.2, 'crouch') };
    SET.fin.hale.root.visible = false;
    SET.all = [SET.leon.people, SET.brass.people, SET.stand.brass, SET.stand.leon, [SET.dre.dre], SET.kid.men, [SET.kid.dre, SET.kid.pooh], SET.fin.brass, SET.fin.leon, [SET.fin.hale, SET.fin.dre, SET.fin.slick]].flat();
    SET.cars = [SET.leon.cars, SET.brass.cars, [SET.chase.a, SET.chase.b, SET.chase.c, SET.dre.car, SET.kid.suv, SET.fin.hsuv, SET.fin.ia, SET.fin.wreck]].flat();
  }
  function playerFigure(where) {
    if (!G.Game || !G.Game.app || !G.Game.started && !G.Game.introWithPlayer) return null;
    if (SET.player) { scene.remove(SET.player.root); SET.player = null; }
    const p = person(G.Game.app, { mode: 'idle' }); scene.add(p.root); SET.player = p; return p;
  }

  // ---------------- camera helpers ----------------
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ease = (u) => u * u * (3 - 2 * u);
  function camPath(pts, look, u, e = true) {
    const k = e ? ease(U.clamp(u, 0, 1)) : U.clamp(u, 0, 1);
    const c = pts.length > 2 ? new THREE.CatmullRomCurve3(pts).getPoint(k) : pts[0].clone().lerp(pts[1], k);
    cam.position.copy(c);
    const l = look.length > 1 ? look[0].clone().lerp(look[1], k) : look[0];
    cam.lookAt(l);
  }
  function focusShadow(x, z, r = 40) { const m = G.Cine._moon; m.position.set(x - 120, 200, z - 160); m.target.position.set(x, 0, z); const s = m.shadow.camera; s.left = -r; s.right = r; s.top = r; s.bottom = -r; s.updateProjectionMatrix(); }

  // ---------------- overlay ----------------
  function cap(text, small) { const e = $('cine-cap'); if (!e) return; e.textContent = text || ''; e.classList.toggle('on', !!text); e.classList.toggle('small', !!small); }
  function sub(who, text) { const e = $('cine-sub'); if (!e) return; e.innerHTML = text ? (who ? '<b>' + who + '</b>' : '') + text.replace(/</g, '&lt;') : ''; e.classList.toggle('on', !!text); }
  function title(on) { const e = $('cine-title'); if (e) e.classList.toggle('on', on); }

  // ---------------- scripts ----------------
  const SCRIPTS = {
    intro: { len: 49, music: [[0, 'night'], [22, 'rival'], [41, 'title']], shots: [
      { t: 0, enter() { focusShadow(0, 0, 60); cap('NEW CARLINGTON, 2004'); }, run(u) { camPath([V(-520, 340, 420), V(-300, 260, 260), V(-120, 210, 120)], [V(-40, 40, -160), V(-30, 30, -120)], u, false); if (u > 0.55) cap('SEVEN YEARS AFTER THE LAST WAR'); } },
      { t: 7, enter() { cap(''); focusShadow(SET.leon.x, SET.leon.z); }, run(u) { camPath([V(-120, 210, 120), V(-140, 90, 130), V(SET.leon.x + 14, 14, SET.leon.z + 40)], [V(-60, 20, -40), V(SET.leon.x, 3, SET.leon.z)], u); } },
      { t: 12, enter() { cap('THE LEONES  ·  EASTSIDE', true); G.Audio.play('hydraulic'); }, run(u) { const s = SET.leon; camPath([V(s.x + 14, 2.2, s.z + 16), V(s.x - 10, 2.6, s.z + 15)], [V(s.x + 2, 1.6, s.z + 3), V(s.x - 1, 1.8, s.z + 3)], u, false); } },
      { t: 17, enter() { cap('THE BRASS KNUCKLES  ·  WESTSIDE', true); focusShadow(SET.brass.x, SET.brass.z); }, run(u) { const s = SET.brass, a = -0.6 + u * 1.3; camPath([V(s.x + Math.sin(a) * 15, 3 + u * 1.5, s.z + Math.cos(a) * 15 - 4), V(s.x + Math.sin(a + 0.1) * 14, 3.2, s.z + Math.cos(a + 0.1) * 14 - 4)], [V(s.x, 1.6, s.z - 3)], u, false); } },
      { t: 22, enter() { cap(''); const c = SET.chase; [c.a, c.b].forEach((v) => (v.visible = true)); c.a.userData.speed = 34; c.b.userData.speed = 33; G.Audio.play('brake'); }, run(u, lt) { const c = SET.chase, z = -PITCH + 2.3, x = -240 + lt * 34; c.a.position.set(x, 0, z); c.b.position.set(x - 10 + Math.sin(lt * 2) * 1.5, 0, z - 0.8 + Math.sin(lt * 3) * 0.9); c.b.rotation.y = Math.sin(lt * 3) * 0.05; focusShadow(x, z, 30); camPath(u < 0.5 ? [V(x + 9, 1.4, z + 5.5), V(x + 3, 1.6, z + 6)] : [V(x - 18, 2.5, z - 6), V(x - 14, 4, z - 9)], [V(x - 4, 1, z)], u < 0.5 ? u * 2 : (u - 0.5) * 2, false); } },
      { t: 28, enter() { const c = SET.chase; [c.a, c.b].forEach((v) => (v.visible = false)); cap('SOMEBODY WANTS A WAR.'); focusShadow(SET.stand.x, SET.stand.z, 25); }, run(u) { const s = SET.stand; camPath([V(s.x, 1.7, s.z + 12), V(s.x, 1.6, s.z + 4.2)], [V(s.x, 1.6, s.z)], u); if (u > 0.5) cap(''); } },
      { t: 33, enter() { cap("DRE'SHAWN", true); const s = SET.dre; focusShadow(s.x, s.z, 20); s.dre.mode = 'lean'; const p = playerFigure(); if (p) { p.root.position.set(s.x - 7, 0, s.z - 0.5); p.root.rotation.y = Math.PI / 2; p.mode = 'walk'; } }, run(u, lt) {
          const s = SET.dre; camPath([V(s.x + 1.2, 1.5, s.z - 9), V(s.x + 0.6, 1.65, s.z - 3.4)], [V(s.x, 1.5, s.z + 1.7), V(s.x, 1.75, s.z + 1.7)], u);
          if (SET.player) { const p = SET.player; if (lt < 3.2) p.root.position.x = s.x - 7 + lt * 1.4; else { p.mode = 'idle'; p.root.rotation.y = 2.3; } }
          if (lt > 2.6 && !s.said) { s.said = 1; s.dre.mode = 'wave'; sub("DRE'SHAWN", 'Welcome to New Carlington.'); G.Voice.say('dre', 'Welcome to New Carlington.'); }
          if (lt > 4.8) { s.dre.mode = 'lean'; cap(''); } if (lt > 6.5) sub('');
        } },
      { t: 41, enter() { sub(''); cap(''); title(true); G.Audio.play('cheer'); }, run(u) { const s = SET.dre; camPath([V(s.x + 0.6, 1.7, s.z - 3.4), V(s.x - 20, 40, s.z - 50), V(-80, 220, -260)], [V(s.x, 1.5, s.z), V(-40, 60, -300)], u); } },
    ] },
    kidnap: { len: 16, music: [[0, 'tension']], shots: [
      { t: 0, enter() { const k = SET.kid, s = SET.dre; s.dre.root.visible = false; k.dre.root.visible = true; k.dre.mode = 'walk'; s.car.visible = false; k.dre.root.position.set(s.x - 14, 0, s.z + 0.3); k.dre.root.rotation.y = Math.PI / 2; k.pooh.root.visible = true; k.pooh.root.position.set(s.x + 8, 0, s.z + 1.7); k.pooh.root.rotation.y = -Math.PI / 2; focusShadow(s.x, s.z, 25); cap('LATER THAT NIGHT', true); sub("DRE'SHAWN", 'Spicy chips, cold soda, warm night. Life is GOOD.'); G.Voice.say('dre', 'Spicy chips, cold soda, warm night. Life is good.'); },
        run(u, lt) { const k = SET.kid, s = SET.dre; k.dre.root.position.x = s.x - 14 + lt * 1.6; camPath([V(s.x - 2, 1.6, s.z - 8), V(s.x - 4, 1.8, s.z - 7)], [V(k.dre.root.position.x, 1.4, s.z + 0.3)], u); } },
      { t: 4, enter() { cap(''); sub(''); const k = SET.kid, s = SET.dre; k.suv.visible = true; k.suv.position.set(s.x - 60, 0, s.z + 3.6); k.suv.userData.speed = 30; G.Audio.play('brake'); }, run(u, lt) { const k = SET.kid, s = SET.dre; const x = Math.min(s.x - 1, s.x - 60 + lt * 22 * (1.4 - u)); k.suv.position.x = x; k.suv.userData.speed = 30 * (1 - u); k.dre.root.position.x = s.x - 7.6 + Math.min(lt, 1) * 1.4; k.dre.mode = lt > 1.5 ? 'idle' : 'walk'; k.dre.root.rotation.y = lt > 1.5 ? Math.PI : Math.PI / 2; camPath([V(s.x - 4, 0.6, s.z - 3), V(s.x - 3, 0.7, s.z - 3.5)], [V(x, 1, s.z + 3.6)], u); } },
      { t: 7, enter() { const k = SET.kid, s = SET.dre; k.men.forEach((m, i) => { m.root.visible = true; m.root.position.set(s.x - 2.2 + i * 1.4, 0, s.z + 2.4); m.root.rotation.y = Math.PI; m.mode = 'grab'; }); k.dre.mode = 'struggle'; sub("DRE'SHAWN", 'Yo yo YO! Hands off the merch!'); G.Voice.say('dre', 'Yo yo yo! Hands off the merch!'); G.Audio.play('punchHeavy'); },
        run(u, lt) { const k = SET.kid, s = SET.dre; k.men.forEach((m) => { m.root.position.z = s.z + 2.4 - Math.min(1, lt) * 1.3; if (lt > 2.4) m.root.position.z += (lt - 2.4) * 1.6; }); if (lt > 2.4) k.dre.root.position.z = s.z + 0.3 + (lt - 2.4) * 1.6; camPath([V(s.x + 4, 1.4, s.z - 3.5), V(s.x + 2.5, 1.5, s.z - 3.2)], [V(s.x - 0.6, 1.3, s.z + 1)], u); } },
      { t: 11, enter() { const k = SET.kid; k.dre.root.visible = false; k.men.forEach((m) => (m.root.visible = false)); k.suv.userData.speed = 0; G.Audio.play('door'); sub(''); }, run(u, lt) { const k = SET.kid, s = SET.dre; if (lt > 0.6) { k.suv.userData.speed = 34; k.suv.position.x = s.x - 1 + (lt - 0.6) * (lt - 0.6) * 18; } if (lt > 1.4 && !k.pooh.said) { k.pooh.said = 1; sub("LIL' POOH", '...they took Dre.'); G.Voice.say('pooh', 'they took Dre.'); } camPath([V(s.x + 10.2, 0.95, s.z + 1.4), V(s.x + 9.9, 1.05, s.z + 1.2)], [V(s.x, 1, s.z + 3)], u); } },
      { t: 15, enter() { cap(''); }, run() { } },
    ] },
    finale: { len: 20, music: [[0, 'finale']], shots: [
      { t: 0, enter() { const f = SET.fin; focusShadow(f.x, f.z, 35); cap('PIER 9  ·  4:12 AM'); f.brass.concat(f.leon).forEach((p) => (p.mode = 'walk')); }, run(u) { const f = SET.fin; camPath([V(f.x + 40, 24, f.z + 30), V(f.x + 22, 9, f.z + 18)], [V(f.x, 2, f.z), V(f.x + 4, 1, f.z - 2)], u); } },
      { t: 5, enter() { cap(''); }, run(u, lt) { const f = SET.fin; f.brass.concat(f.leon).forEach((p, i) => { p.root.position.z = f.z + 14 + (i % 4) * 0.4 - Math.min(lt, 4.2) * 1.6; if (lt > 4.2) p.mode = 'idle'; }); camPath([V(f.x, 1.7, f.z + 2), V(f.x, 1.8, f.z + 3.5)], [V(f.x, 1.6, f.z + 10), V(f.x, 1.7, f.z + 8)], u); } },
      { t: 10, enter() { const f = SET.fin; f.hsuv.visible = true; f.ia.visible = true; f.hale.root.visible = true; f.hale.mode = 'point'; G.Audio.play('brake'); }, run(u, lt) { const f = SET.fin; f.hsuv.position.x = f.x - 30 + Math.min(lt, 1.5) * 8; f.hsuv.userData.speed = lt < 1.5 ? 12 : 0; f.ia.position.x = f.x - 38 + Math.min(lt, 2.5) * 8; f.ia.userData.speed = lt < 2.5 ? 12 : 0; f.hale.root.position.set(f.hsuv.position.x + 1.5, 0, f.z + 3.4); const a = 2.2 + u * 1.3; camPath([V(f.x - 10 + Math.cos(a) * 18, 5, f.z + Math.sin(a) * 18), V(f.x - 10 + Math.cos(a + 0.2) * 17, 4.5, f.z + Math.sin(a + 0.2) * 17)], [V(f.x - 12, 1.5, f.z + 4)], u, false); } },
      { t: 15, enter() { const f = SET.fin, p = playerFigure(); f.dre.mode = G.Game.dre >= 25 ? 'idle' : 'cross'; if (p) { p.root.position.set(f.x - 2.4, 0, f.z - 2); p.root.rotation.y = 0; p.mode = 'idle'; } if (G.Game.dre < 25) f.dre.root.position.set(f.x + 4, 0, f.z - 5); }, run(u, lt) { const f = SET.fin; if (lt > 2 && G.Game.dre >= 50) f.dre.mode = 'wave'; camPath([V(f.x - 1.7, 1.6, f.z + 3), V(f.x - 1.7, 3, f.z + 6), V(f.x - 1.7, 30, f.z + 40)], [V(f.x - 1.7, 1.5, f.z - 2), V(f.x - 1.7, 6, f.z - 60)], u); } },
    ] },
  };

  // ---------------- runtime ----------------
  const C = {
    active: null,
    has(n) { return !!SCRIPTS[n]; },
    play(name, cb) {
      try {
        if (!built) build();
        const S = SCRIPTS[name]; if (!S) { cb && cb(); return; }
        this.active = { name, S, t: 0, shot: -1, cb, mi: 0 };
        SET.all.forEach((p) => { p.root.visible = !(SET.kid.men.includes(p) || p === SET.kid.dre || p === SET.kid.pooh || p === SET.fin.hale); });
        SET.dre.dre.root.visible = true; SET.dre.car.visible = true; SET.dre.said = 0; SET.kid.pooh.said = 0;
        if (SET.player) { scene.remove(SET.player.root); SET.player = null; }
        [SET.chase.a, SET.chase.b, SET.chase.c, SET.kid.suv, SET.fin.hsuv, SET.fin.ia].forEach((c) => (c.visible = false));
        const ov = $('cine'); if (ov) ov.hidden = false; title(false); cap(''); sub('');
        G.Game.pushState('cine'); G.Radio.stop(); G.Audio.engine(false, 0, 0); G.Audio.siren(0);
        this.resize(); this.skipT = 0;
      } catch (e) { console.error(e); this.active = null; cb && cb(); }
    },
    resize() { if (!cam) return; cam.aspect = window.innerWidth / window.innerHeight; cam.updateProjectionMatrix(); },
    skip() { if (!this.active) return; this.finish(); },
    finish() {
      const a = this.active; if (!a) return; this.active = null;
      G.UI.fade(() => {
        const ov = $('cine'); if (ov) ov.hidden = true; title(false); cap(''); sub(''); G.Voice.stop();
        G.Score.stop(0.6);
        G.Game.popState(); G.Game.resize();
        a.cb && a.cb();
      });
    },
    update(dt) {
      const a = this.active; if (!a) return;
      const In = G.Input;
      this.skipT += dt;
      if (this.skipT > 0.8 && (In.anyHit('Escape', 'Enter', 'Space', 'KeyE') || this.tapped)) { this.tapped = false; this.skip(); return; }
      this.tapped = false;
      a.t += dt;
      while (a.mi < a.S.music.length && a.t >= a.S.music[a.mi][0]) { G.Score.play(a.S.music[a.mi][1]); a.mi++; }
      let si = 0; for (let i = 0; i < a.S.shots.length; i++) if (a.t >= a.S.shots[i].t) si = i;
      const sh = a.S.shots[si], nt = si + 1 < a.S.shots.length ? a.S.shots[si + 1].t : a.S.len;
      if (si !== a.shot) { a.shot = si; sh.enter && sh.enter(); }
      sh.run((a.t - sh.t) / (nt - sh.t), a.t - sh.t);
      // world animation
      const t = a.t;
      SET.all.forEach((p) => p.root.visible && p.update(dt));
      SET.cars.forEach((c) => c.visible && carUpdate(c, dt, t));
      const tr = G.Cine._traffic, pa = tr.lp.attributes.position.array, ca = tr.lp.attributes.color.array, L = NBK * PITCH;
      tr.cars.forEach((c, i) => {
        c.s += c.v * dt; if (c.s > L) c.s -= 2 * L; if (c.s < -L) c.s += 2 * L;
        const x = c.ax ? c.s : c.lane, z = c.ax ? c.lane : c.s, ry = c.ax ? (c.v > 0 ? 0 : Math.PI) : (c.v > 0 ? -Math.PI / 2 : Math.PI / 2);
        tr.dm.position.set(x, 1.05, z); tr.dm.rotation.set(0, ry, 0); tr.dm.updateMatrix(); tr.tb.setMatrixAt(i, tr.dm.matrix);
        const dx = c.ax ? Math.sign(c.v) : 0, dz = c.ax ? 0 : Math.sign(c.v);
        pa.set([x + dx * 2.2, 0.9, z + dz * 2.2, x - dx * 2.2, 0.9, z - dz * 2.2], i * 6); ca.set([1, 0.95, 0.75, 1, 0.1, 0.1], i * 6);
      });
      tr.tb.instanceMatrix.needsUpdate = true; tr.lp.attributes.position.needsUpdate = true; tr.lp.attributes.color.needsUpdate = true;
      G.Cine._blink.material.opacity = Math.floor(t * 1.3) % 2 ? 1 : 0.2;
      if (SET.fin.smoke) SET.fin.smoke.rotation.y += dt * 0.3;
      if (a.t >= a.S.len) this.finish();
    },
    render(r) { if (scene && cam) r.render(scene, cam); },
  };
  return C;
})();
