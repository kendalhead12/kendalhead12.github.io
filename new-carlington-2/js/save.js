'use strict';
// ============================================================
// Save / load (localStorage; slot 0 = autosave)
// ============================================================
G.Save = {
  key(i) { return 'nc2_save_' + i; },
  read(i) { try { const s = localStorage.getItem(this.key(i)); return s ? JSON.parse(s) : null; } catch (e) { return null; } },
  exists(i) { return !!this.read(i); },
  info(i) { const d = this.read(i); if (!d) return null; return { name: d.name, money: d.money, pct: d.pct || 0, date: d.date || '', ch: d.ch || 0 }; },
  serialize() {
    const g = G.Game, p = G.player;
    let pos;
    if (G.space !== 'world' && G.Interiors.door) { const d = G.Interiors.door; pos = { x: d.x + d.nx * 2.4, z: d.z + d.nz * 2.4 }; }
    else { const t = p.vehicle || p; pos = { x: t.x, z: t.z, a: p.vehicle ? p.vehicle.a : 0 }; }
    const pv = p.vehicle;
    const v = pv && !pv.wrecked && !pv.mission ? { type: pv.typeId, color: pv.color, health: pv.health, neon: pv.neon, tune: pv.tune } : null;
    const ch = G.Missions.defs.filter((d) => d.story && G.Missions.done(d.id)).length;
    return {
      v: 2, name: g.name, app: g.app, money: g.money, health: p.health, rep: g.rep, dre: g.dre, completed: g.completed, flags: g.flags,
      owned: g.owned, garage: g.garage, garageCap: g.garageCap, packages: g.packages, clock: g.clock, days: g.days, turf: g.turf,
      pos, veh: v, stats: g.stats, weather: g.weather, pct: g.percent(), ch, date: new Date().toLocaleString(),
    };
  },
  save(i, auto) {
    if (!auto && G.Missions.active) { G.UI.msg('You can\'t save during a mission.', '#ff5a3a'); G.Audio.play('bad'); return false; }
    try { localStorage.setItem(this.key(i), JSON.stringify(this.serialize())); } catch (e) { G.UI.msg('Saving is unavailable in this browser.', '#ff5a3a'); return false; }
    if (auto) G.UI.msg('Autosaved', '#9fd8ff', 1.5);
    return true;
  },
  load(i) {
    const d = this.read(i);
    if (!d) { G.UI.msg('That slot is empty.', '#ff5a3a'); return false; }
    G.UI.screen(null);
    G.Game.loadState(d);
    return true;
  },
};
