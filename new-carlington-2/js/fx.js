'use strict';
// ============================================================
// FX: pooled pixel particles (smoke, fire, sparks, dust, stars, flash)
// ============================================================
G.FX = (function () {
  const pool = [], live = [];
  const KINDS = {
    smoke: { tex: '#6b6b6b', life: 1.6, size: 1.6, grow: 1.6, vy: 2.2, op: 0.7 },
    dsmoke: { tex: '#2a2a2a', life: 1.8, size: 2.0, grow: 2.0, vy: 2.6, op: 0.8 },
    fire: { tex: '#ff8a1a', life: 0.6, size: 1.4, grow: -0.8, vy: 3.2, op: 1, add: true },
    flame: { tex: '#ffd23a', life: 0.4, size: 1.0, grow: -0.6, vy: 3.8, op: 1, add: true },
    spark: { tex: '#ffe08a', life: 0.35, size: 0.35, grow: 0, vy: 2, op: 1, add: true, grav: 18 },
    dust: { tex: '#9a9080', life: 0.7, size: 0.9, grow: 1.4, vy: 0.6, op: 0.6 },
    flash: { tex: '#fff2c0', life: 0.35, size: 9, grow: 14, vy: 0, op: 0.9, add: true },
    exhaust: { tex: '#8a8a8a', life: 0.6, size: 0.5, grow: 0.8, vy: 0.6, op: 0.4 },
    cash: { tex: '#3ad13a', life: 1.0, size: 0.6, grow: 0, vy: 4, op: 1, grav: 9 },
    water: { tex: '#9ad0f0', life: 0.5, size: 0.5, grow: 0.5, vy: 2, op: 0.8, grav: 10 },
    hitflash: { tex: '#ffffff', life: 0.12, size: 1.2, grow: 6, vy: 0, op: 0.9, add: true },
    glass: { tex: '#cfe8ff', life: 0.7, size: 0.22, grow: 0, vy: 3, op: 1, grav: 16 },
    star: { tex: '#ffe14a', life: 0.8, size: 0.3, grow: 0, vy: 0.5, op: 1, add: true },
    neon: { tex: '#3fd16a', life: 1.2, size: 0.4, grow: -0.2, vy: 1.5, op: 1, add: true },
  };
  // skid marks: ring buffer of instanced dark quads on the road
  const SKN = 700; let skidMesh = null, skidI = 0; const skidD = new THREE.Object3D();
  function skidInit() {
    skidMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.32), new THREE.MeshBasicMaterial({ color: 0x0c0c0c, transparent: true, opacity: 0.42, depthWrite: false }), SKN);
    skidD.position.set(0, -100, 0); skidD.updateMatrix(); for (let i = 0; i < SKN; i++) skidMesh.setMatrixAt(i, skidD.matrix);
    skidMesh.frustumCulled = false; scene.add(skidMesh);
  }
  let scene = null;
  const mats = {};
  function mat(kind) {
    const k = KINDS[kind];
    return new THREE.SpriteMaterial({ map: G.Tex.puff(k.tex), transparent: true, depthWrite: false, opacity: k.op, blending: k.add ? THREE.AdditiveBlending : THREE.NormalBlending });
  }
  function get() {
    let p = pool.pop();
    if (!p) { p = { s: new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })) }; scene.add(p.s); }
    p.s.visible = true; return p;
  }
  return {
    init(sc) { scene = sc; },
    spawn(kind, x, y, z, opt = {}) {
      if (!scene || live.length > 260) return;
      const k = KINDS[kind], p = get();
      p.kind = kind; p.k = k; p.t = 0; p.life = k.life * (opt.life || 1) * G.U.rand(0.8, 1.2);
      y += G.hAt(x, z);
      p.x = x; p.y = y; p.z = z;
      p.vx = (opt.vx || 0) + G.U.rand(-1, 1) * (opt.spread || 0.6); p.vz = (opt.vz || 0) + G.U.rand(-1, 1) * (opt.spread || 0.6);
      p.vy = (opt.vy !== undefined ? opt.vy : k.vy) * G.U.rand(0.7, 1.2);
      p.size = k.size * (opt.size || 1);
      const m = p.s.material; const ref = mats[kind] || (mats[kind] = mat(kind));
      m.map = ref.map; m.blending = ref.blending; m.opacity = k.op; m.needsUpdate = true;
      p.s.scale.set(p.size, p.size, 1); p.s.position.set(x, y, z);
      live.push(p);
    },
    burst(kind, x, y, z, n, opt) { for (let i = 0; i < n; i++) this.spawn(kind, x, y, z, opt); },
    skid(v, dt) {
      if (!scene) return; if (!skidMesh) skidInit();
      v._skT = (v._skT || 0) - dt; if (v._skT > 0) return; v._skT = 0.035;
      const ca = Math.cos(v.a), sa = Math.sin(v.a), bx = -ca * (v.type.len / 2 - 0.8), bz = -sa * (v.type.len / 2 - 0.8);
      const offs = v.type.bike ? [0] : [-1, 1];
      for (const k of offs) {
        const ox = -sa * k * (v.type.wid / 2 - 0.15), oz = ca * k * (v.type.wid / 2 - 0.15);
        skidD.position.set(v.x + bx + ox, 0.06 + G.hAt(v.x + bx + ox, v.z + bz + oz), v.z + bz + oz); skidD.rotation.set(-Math.PI / 2, 0, -Math.atan2(v.vz, v.vx)); skidD.scale.set(Math.max(0.6, v.speed * 0.04), 1, 1); skidD.updateMatrix();
        skidMesh.setMatrixAt(skidI, skidD.matrix); skidI = (skidI + 1) % SKN;
      }
      skidMesh.instanceMatrix.needsUpdate = true;
      if (Math.random() < 0.3) this.spawn('dust', v.x + bx, 0.3, v.z + bz, { spread: 0.4, life: 0.8 });
      if (v === (G.player && G.player.vehicle)) G.Audio.skid && G.Audio.skid();
    },
    glass(x, z) { this.burst('glass', x, 1.2, z, 8, { spread: 4 }); },
    explosion(x, z) {
      this.spawn('flash', x, 1.5, z);
      this.burst('fire', x, 1, z, 18, { spread: 6, vy: 5 });
      this.burst('dsmoke', x, 1.5, z, 14, { spread: 4, vy: 4, life: 1.6 });
      this.burst('spark', x, 1, z, 16, { spread: 12, vy: 9 });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i]; p.t += dt;
        if (p.t >= p.life) { p.s.visible = false; live.splice(i, 1); pool.push(p); continue; }
        const f = p.t / p.life, k = p.k;
        if (k.grav) p.vy -= k.grav * dt;
        p.x += p.vx * dt; p.y = Math.max(0.1, p.y + p.vy * dt); p.z += p.vz * dt;
        p.vx *= 0.97; p.vz *= 0.97;
        const s = Math.max(0.05, p.size + k.grow * p.t);
        p.s.scale.set(s, s, 1); p.s.position.set(p.x, p.y, p.z);
        p.s.material.opacity = k.op * (1 - f * f);
      }
    },
    clear() {
      live.forEach((p) => { p.s.visible = false; pool.push(p); }); live.length = 0;
      if (skidMesh) { skidD.position.set(0, -100, 0); skidD.rotation.set(0, 0, 0); skidD.scale.set(1, 1, 1); skidD.updateMatrix(); for (let i = 0; i < SKN; i++) skidMesh.setMatrixAt(i, skidD.matrix); skidMesh.instanceMatrix.needsUpdate = true; }
    },
  };
})();
