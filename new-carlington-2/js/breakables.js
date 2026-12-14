'use strict';
// ============================================================
// Breakables: street lamps, traffic lights, trees and street furniture
// that cars knock over. Slow bumps still stop the car; fast hits snap the
// object off its base and it topples or tumbles with simple physics.
// Knocked-down objects quietly come back when the player is far away.
// ============================================================
G.Break = (function () {
  const CELL = 16;
  let hash = new Map(), list = [], debris = [], scene = null;
  const M4 = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0), COL = new THREE.Color();
  // speed (units/s) needed to snap it, how much it slows the car (0-1), mode, height
  const SPEC = {
    lamp: { brk: 7, drag: 0.16, mode: 'topple', h: 5.4, fx: 'spark', dmg: 3 },
    tlight: { brk: 7, drag: 0.16, mode: 'topple', h: 4.9, fx: 'spark', dmg: 3 },
    tree: { brk: 12, drag: 0.32, mode: 'topple', h: 4.5, fx: 'leaf', dmg: 6 },
    palm: { brk: 10, drag: 0.24, mode: 'topple', h: 6.5, fx: 'leaf', dmg: 5 },
    hydrant: { brk: 3, drag: 0.06, mode: 'fly', fx: 'water', dmg: 1 },
    trash: { brk: 2, drag: 0.03, mode: 'fly', fx: 'dust', dmg: 0 },
    newsbox: { brk: 2, drag: 0.04, mode: 'fly', fx: 'dust', dmg: 0 },
    mailbox: { brk: 2.5, drag: 0.05, mode: 'fly', fx: 'dust', dmg: 1 },
    bench: { brk: 3, drag: 0.06, mode: 'fly', fx: 'dust', dmg: 1 },
    barrel: { brk: 2, drag: 0.04, mode: 'fly', fx: 'dust', dmg: 0 },
    planter: { brk: 4, drag: 0.08, mode: 'fly', fx: 'dust', dmg: 1 },
    tires: { brk: 2, drag: 0.03, mode: 'fly', fx: 'dust', dmg: 0 },
    grill: { brk: 2, drag: 0.03, mode: 'fly', fx: 'spark', dmg: 0 },
    boombox: { brk: 1.5, drag: 0.01, mode: 'fly', fx: 'spark', dmg: 0 },
    pump: { brk: 6, drag: 0.14, mode: 'fly', fx: 'spark', dmg: 3 },
    dumpster: { brk: 8, drag: 0.22, mode: 'fly', fx: 'dust', dmg: 3 },
    booth: { brk: 8, drag: 0.2, mode: 'fly', fx: 'glass', dmg: 3 },
  };
  const matCache = {};
  function partMat(mesh, i) {
    if (!mesh.instanceColor) return mesh.material;
    mesh.getColorAt(i, COL); const k = mesh.material.uuid + COL.getHex();
    if (!matCache[k]) { const m = mesh.material.clone(); m.color.copy(COL); matCache[k] = m; }
    return matCache[k];
  }
  function cellKey(x, z) { return Math.floor(x / CELL) + ',' + Math.floor(z / CELL); }

  // build a free-standing copy of the object (pivot at its base) and hide the instances
  function detach(b) {
    const g = new THREE.Group(); b.h0 = G.hAt(b.x, b.z);
    b.saved = [];
    for (const [mesh, i] of b.parts) {
      mesh.getMatrixAt(i, M4); b.saved.push(M4.clone());
      const m = new THREE.Mesh(mesh.geometry, partMat(mesh, i));
      m.matrixAutoUpdate = false; m.matrix.copy(M4); m.matrix.elements[12] -= b.x; m.matrix.elements[13] -= b.h0; m.matrix.elements[14] -= b.z;
      m.castShadow = mesh.castShadow; g.add(m);
      mesh.setMatrixAt(i, ZERO); mesh.instanceMatrix.needsUpdate = true;
    }
    b.savedH = (b.hide || []).map(([mesh, i]) => { mesh.getMatrixAt(i, M4); const m = M4.clone(); mesh.setMatrixAt(i, ZERO); mesh.instanceMatrix.needsUpdate = true; return m; });
    g.position.set(b.x, b.h0, b.z); scene.add(g);
    return g;
  }
  function restore(b) {
    b.parts.forEach(([mesh, i], k) => { mesh.setMatrixAt(i, b.saved[k]); mesh.instanceMatrix.needsUpdate = true; });
    (b.hide || []).forEach(([mesh, i], k) => { mesh.setMatrixAt(i, b.savedH[k]); mesh.instanceMatrix.needsUpdate = true; });
    b.alive = true; if (b.circle) b.circle.dead = false;
    if (b.lamp !== undefined && G.world.lamps[b.lamp]) G.world.lamps[b.lamp].dead = false;
  }

  function knock(b, vx, vz, power) {
    if (!b.alive || !scene) return;
    const s = SPEC[b.kind];
    b.alive = false; b.downT = 0; if (b.circle) b.circle.dead = true;
    if (b.lamp !== undefined && G.world.lamps[b.lamp]) G.world.lamps[b.lamp].dead = true;
    const g = detach(b);
    const sp = Math.hypot(vx, vz) || 1, nx = vx / sp, nz = vz / sp;
    const d = { b, g, t: 0, mode: s.mode, x: b.x, z: b.z, y: 0, vx: vx * 0.55, vz: vz * 0.55, vy: 0, settled: false };
    if (s.mode === 'topple') {
      // tip over around the horizontal axis perpendicular to the push
      d.axis = new THREE.Vector3(nz, 0, -nx); d.th = 0; d.w = Math.min(3.2, 0.9 + power * 0.08); d.vx *= 0.35; d.vz *= 0.35;
    } else {
      d.vy = 3 + Math.min(9, power * 0.45); d.y = 0.05;
      d.axis = new THREE.Vector3(G.U.rand(-1, 1), G.U.rand(-0.4, 0.4), G.U.rand(-1, 1)).normalize(); d.th = 0; d.w = G.U.rand(5, 11);
    }
    d.q0 = g.quaternion.clone();
    debris.push(d);
    // effects
    const near = G.player && G.U.dist(b.x, b.z, G.player.x, G.player.z) < 60;
    if (near) G.Audio.play(s.mode === 'topple' ? 'crash' : 'bump', G.U.clamp(power / 18, 0.35, 1));
    if (s.fx === 'spark') G.FX.burst('spark', b.x, 1, b.z, 10, { spread: 4 });
    else if (s.fx === 'glass') { G.FX.burst('glass', b.x, 1.4, b.z, 12, { spread: 3 }); }
    else if (s.fx === 'leaf') G.FX.burst('dust', b.x, 1.5, b.z, 6, { spread: 2 });
    else G.FX.burst('dust', b.x, 0.6, b.z, 4, { spread: 1.5 });
    if (b.kind === 'hydrant') b.geyser = 9;
    if (b.kind === 'lamp' && G.FX.glass && near) G.FX.glass(b.x + nx * 1.6, b.z + nz * 1.6);
    if (b.kind === 'tlight' || b.kind === 'lamp') { G.Peds.disturb && G.Peds.disturb(b.x, b.z, 10, 2); }
    G.Events.emit('propSmash', b);
  }

  function stepDebris(d, dt) {
    d.t += dt;
    const g = d.g;
    if (d.mode === 'topple') {
      if (!d.settled) {
        d.w += Math.sin(Math.max(0.05, d.th)) * 7.5 * dt; d.th += d.w * dt;
        if (d.th >= Math.PI / 2) {
          d.th = Math.PI / 2;
          if (d.w > 1.2) { d.w = -d.w * 0.22; G.FX.burst('dust', d.x + d.axis.z * -2, 0.4, d.z + d.axis.x * 2, 3, { spread: 1.5 }); if (G.player && G.U.dist(d.x, d.z, G.player.x, G.player.z) < 50) G.Audio.play('bump', 0.5); }
          else { d.w = 0; d.settled = true; }
        }
      }
      const f = Math.exp(-3 * dt); d.vx *= f; d.vz *= f;
      d.x += d.vx * dt; d.z += d.vz * dt;
      g.quaternion.setFromAxisAngle(d.axis, d.th);
    } else {
      if (!d.settled) {
        d.vy -= 22 * dt; d.y += d.vy * dt; d.x += d.vx * dt; d.z += d.vz * dt; d.th += d.w * dt;
        if (d.y <= 0) {
          d.y = 0;
          if (Math.abs(d.vy) > 2.5) { d.vy = -d.vy * 0.32; d.vx *= 0.6; d.vz *= 0.6; d.w *= 0.6; }
          else { d.vy = 0; d.vx *= Math.exp(-6 * dt); d.vz *= Math.exp(-6 * dt); d.w *= Math.exp(-8 * dt); if (Math.hypot(d.vx, d.vz) < 0.2 && d.w < 0.3) d.settled = true; }
        }
        // stop at walls
        const res = G.world.grid.collideCircle(d.x, d.z, 0.4, true);
        if (res.hit) { d.x = res.x; d.z = res.z; const vn = d.vx * res.nx + d.vz * res.nz; if (vn < 0) { d.vx -= 1.5 * vn * res.nx; d.vz -= 1.5 * vn * res.nz; } }
      }
      // lie on the side once it lands: lerp toward a resting tilt
      g.quaternion.setFromAxisAngle(d.axis, d.th);
    }
    const gh = G.hAt(d.x, d.z);
    g.position.set(d.x, d.y + gh, d.z);
    // fade out by sinking after a while
    if (d.t > 30) { g.position.y = gh + d.y - (d.t - 30) * 0.6; if (d.t > 33) return false; }
    return true;
  }

  return {
    SPEC,
    init(sc, world) {
      scene = sc; hash = new Map(); debris.forEach((d) => scene.remove(d.g)); debris = [];
      list = (world.breakables || []).filter((b) => SPEC[b.kind]);
      for (const b of list) {
        b.alive = true; b.spec = SPEC[b.kind];
        const k = cellKey(b.x, b.z); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(b);
      }
    },
    count() { return list.filter((b) => !b.alive).length; },
    near(x, z, r, fn) {
      const c0 = Math.floor((x - r) / CELL), c1 = Math.floor((x + r) / CELL), r0 = Math.floor((z - r) / CELL), r1 = Math.floor((z + r) / CELL);
      for (let cz = r0; cz <= r1; cz++) for (let cx = c0; cx <= c1; cx++) { const l = hash.get(cx + ',' + cz); if (l) for (const b of l) fn(b); }
    },
    knock,
    // car vs breakables: called every frame for each moving vehicle
    vehicle(v) {
      if (!scene || G.space !== 'world') return;
      const sp = Math.hypot(v.vx, v.vz); if (sp < 0.3) return;
      const circ = v._circ; if (!circ) return;
      this.near(v.x, v.z, v.type.len, (b) => {
        if (!b.alive) return;
        for (const cc of circ) {
          const dx = cc.x - b.x, dz = cc.z - b.z, rs = cc.r + b.r, d2 = dx * dx + dz * dz;
          if (d2 >= rs * rs) continue;
          const d = Math.sqrt(d2) || 0.01, nx = dx / d, nz = dz / d;
          const vn = v.vx * nx + v.vz * nz; // negative = moving into it
          const s = b.spec;
          if (-vn >= s.brk || (sp >= s.brk * 1.4 && -vn > s.brk * 0.5)) {
            knock(b, v.vx, v.vz, sp);
            const keep = 1 - s.drag * Math.min(1, 1.5 / v.type.mass);
            v.vx *= keep; v.vz *= keep;
            if (s.dmg) v.damage(s.dmg * (G.player && G.player.vehicle === v ? 0.5 : 1));
            if (G.player && G.player.vehicle === v) G.shake = Math.min(1.2, (G.shake || 0) + 0.25 + s.drag);
          } else {
            // solid: push the car out and bounce like a wall
            const p = rs - d; v.x += nx * p; v.z += nz * p; for (const o of circ) { o.x += nx * p; o.z += nz * p; }
            if (vn < 0) { v.vx -= 1.3 * vn * nx; v.vz -= 1.3 * vn * nz; if (-vn > 3) v.impact(-vn, null); }
          }
          return;
        }
      });
    },
    // explosions knock over everything close by
    blast(x, z, r) {
      this.near(x, z, r, (b) => { if (!b.alive) return; const d = G.U.dist(x, z, b.x, b.z); if (d < r) { const k = (r - d) * 3 + 6; knock(b, (b.x - x) / (d || 1) * k, (b.z - z) / (d || 1) * k, k * 1.5); } });
    },
    update(dt) {
      if (!scene) return;
      for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        if (!stepDebris(d, dt)) { scene.remove(d.g); debris.splice(i, 1); }
      }
      // hydrant geysers + respawn of broken things far from the player
      const p = G.player; if (!p) return;
      for (const b of list) {
        if (b.alive) continue;
        b.downT += dt;
        if (b.geyser > 0) { b.geyser -= dt; if (Math.random() < dt * 30) G.FX.spawn('water', b.x + G.U.rand(-0.2, 0.2), 0.6, b.z + G.U.rand(-0.2, 0.2), { vy: G.U.rand(7, 11), spread: 0.8, size: 1.3 }); }
        if (b.downT > 60 && G.U.dist(b.x, b.z, p.x, p.z) > 90 && !debris.some((d) => d.b === b) && !G.Game.onScreen(b.x, b.z, 1.3)) restore(b);
      }
    },
    // put everything back (new game / load)
    reset() {
      debris.forEach((d) => scene && scene.remove(d.g)); debris = [];
      for (const b of list) if (!b.alive && b.saved) restore(b);
    },
  };
})();
