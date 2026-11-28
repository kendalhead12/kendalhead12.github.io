// Global Dominion — shared game context and fundamental operations used by every system.
import { Emitter, fmtDate } from '../util.js';
import { TECH } from '../data/techs.js';
import { LAWS } from '../data/rules.js';

export const G = {
  world: null, state: null, bus: new Emitter(), rng: null,
  cache: { owned: null, ctrl: null, dirty: true, mods: new Map() },
};
export const S = () => G.state;
export const C = tag => G.state.countries[tag];
export const P = () => G.state.prov;
export const tagAt = idx => idx < 0 ? null : G.state.tags[idx];
export const idxOf = tag => G.state.countries[tag]?.idx ?? -1;
export const ownerOf = pid => tagAt(G.state.prov.owner[pid]);
export const ctrlOf = pid => tagAt(G.state.prov.ctrl[pid]);
export const alive = () => G.state.tags.filter(t => G.state.countries[t].alive);
export const nameOf = tag => G.state.countries[tag]?.name || tag;

function rebuildCache() {
  const st = G.state, N = st.prov.owner.length;
  const owned = {}, ctrl = {};
  for (const t of st.tags) { owned[t] = []; ctrl[t] = []; }
  for (let p = 0; p < N; p++) {
    const o = st.prov.owner[p], c = st.prov.ctrl[p];
    if (o >= 0) owned[st.tags[o]].push(p);
    if (c >= 0) ctrl[st.tags[c]].push(p);
  }
  G.cache.owned = owned; G.cache.ctrl = ctrl; G.cache.dirty = false;
}
export function owned(tag) { if (G.cache.dirty || !G.cache.owned) rebuildCache(); return G.cache.owned[tag] || []; }
export function controlled(tag) { if (G.cache.dirty || !G.cache.owned) rebuildCache(); return G.cache.ctrl[tag] || []; }
export function invalidate() { G.cache.dirty = true; }

// ---- modifiers: techs + laws + timed/permanent modifiers (focuses, events) -------------
export function modSum(c, key) {
  const k = c.tag + '|' + key;
  const m = G.cache.mods.get(k);
  if (m !== undefined) return m;
  let v = 0;
  for (const id in c.techs) { const t = TECH[id]; if (t && t.fx[key]) v += t.fx[key]; }
  for (const lk in c.laws) { const opt = LAWS[lk]?.opts.find(o => o.id === c.laws[lk]); if (opt?.fx?.[key]) v += opt.fx[key]; }
  for (const md of c.mods) if (md.fx[key] && (!md.until || md.until > G.state.day)) v += md.fx[key];
  G.cache.mods.set(k, v);
  return v;
}
export function clearModCache(tag) {
  if (!tag) { G.cache.mods.clear(); return; }
  for (const k of [...G.cache.mods.keys()]) if (k.startsWith(tag + '|')) G.cache.mods.delete(k);
}
export function addMod(c, name, fx, days) {
  c.mods.push({ name, fx, until: days ? G.state.day + days : 0 });
  clearModCache(c.tag);
}
export function hasUnlock(c, what) {
  for (const id in c.techs) { const t = TECH[id]; if (t?.fx.unlock?.includes(what)) return true; }
  return false;
}
export function gen(c, kind) { // equipment generation from techs (cached with modifiers)
  const k = c.tag + '|gen_' + kind;
  const m = G.cache.mods.get(k);
  if (m !== undefined) return m;
  let g = c.baseGen?.[kind] ?? 1;
  for (const id in c.techs) { const t = TECH[id]; if (t?.fx['gen_' + kind]) g += t.fx['gen_' + kind]; }
  G.cache.mods.set(k, g);
  return g;
}

// ---- news & archive ---------------------------------------------------------------------
export function news(text, opts = {}) {
  const st = G.state;
  const item = { day: st.day, text, type: opts.type || 'info', tags: opts.tags || [], prov: opts.prov ?? -1, important: !!opts.important };
  st.news.unshift(item);
  if (st.news.length > 160) st.news.length = 160;
  G.bus.emit('news', item);
  return item;
}
// World History Archive entry. type: war, peace, government, independence, formation, dissolution, border,
// crisis, tech, alliance, election, event, battle, civilwar, focus, economy
export function archive(type, text, tags = [], extra = {}) {
  const st = G.state;
  const e = { day: st.day, type, text, tags: [...new Set(tags.filter(Boolean))], ...extra };
  st.history.archive.push(e);
  G.bus.emit('archive', e);
  return e;
}
export const dateStr = () => fmtDate(G.state.day);

// ---- territory ---------------------------------------------------------------------------
// Change owner (and/or controller) of a province. cause: 'war','peace','purchase','independence','civilwar','editor','annex','treaty'
export function setOwner(pid, tag, opts = {}) {
  const st = G.state, pr = st.prov;
  const ni = tag ? idxOf(tag) : -1;
  const oldO = pr.owner[pid], oldC = pr.ctrl[pid];
  const ctrlTag = opts.ctrl === undefined ? tag : opts.ctrl;
  const nc = ctrlTag ? idxOf(ctrlTag) : -1;
  if (oldO === ni && oldC === nc) return;
  pr.owner[pid] = ni; pr.ctrl[pid] = nc;
  invalidate();
  if (oldO !== ni) {
    st.history.changes.push([st.day, pid, ni, nc, opts.cause || 'treaty', oldO]);
    pr.ownedSince[pid] = st.day;
  } else st.history.changes.push([st.day, pid, ni, nc, 'control', oldO]);
  G.bus.emit('territory', { pid, owner: tag, ctrl: ctrlTag, oldOwner: tagAt(oldO), oldCtrl: tagAt(oldC), from: opts.from ?? -1, cause: opts.cause });
}
export function setController(pid, tag, from = -1) {
  const st = G.state, pr = st.prov, nc = tag ? idxOf(tag) : -1;
  if (pr.ctrl[pid] === nc) return;
  const oldC = pr.ctrl[pid];
  pr.ctrl[pid] = nc;
  invalidate();
  st.history.changes.push([st.day, pid, pr.owner[pid], nc, 'control', pr.owner[pid]]);
  G.bus.emit('territory', { pid, owner: tagAt(pr.owner[pid]), ctrl: tag, oldOwner: tagAt(pr.owner[pid]), oldCtrl: tagAt(oldC), from, cause: 'control' });
}

// ---- diplomacy helpers ---------------------------------------------------------------------
const trIdx = { arr: null, len: -1, m: new Map() };
export function treaty(type, a, b) {
  const arr = G.state.treaties;
  if (trIdx.arr !== arr || trIdx.len !== arr.length) {
    trIdx.arr = arr; trIdx.len = arr.length; trIdx.m.clear();
    for (const t of arr) { trIdx.m.set(t.type + t.a + '|' + t.b, t); if (!t.dir) trIdx.m.set(t.type + t.b + '|' + t.a, t); }
  }
  return trIdx.m.get(type + a + '|' + b);
}
export function factionOf(tag) { const id = C(tag)?.faction; return id ? G.state.factions.find(f => f.id === id) : null; }
export function orgsOf(tag) { return G.state.factions.filter(f => f.members.includes(tag)); }
export function warsOf(tag) { return G.state.wars.filter(w => w.attackers.includes(tag) || w.defenders.includes(tag)); }
export function sideOf(war, tag) { return war.attackers.includes(tag) ? 'attackers' : war.defenders.includes(tag) ? 'defenders' : null; }
export function atWar(a, b) {
  if (!a || !b || a === b) return false;
  for (const w of G.state.wars) {
    if ((w.attackers.includes(a) && w.defenders.includes(b)) || (w.defenders.includes(a) && w.attackers.includes(b))) return true;
  }
  return false;
}
export function enemiesOf(tag) {
  const out = new Set();
  for (const w of warsOf(tag)) for (const t of (w.attackers.includes(tag) ? w.defenders : w.attackers)) out.add(t);
  return [...out];
}
export function isAtWar(tag) { return warsOf(tag).length > 0; }
export function overlordOf(tag) { return C(tag)?.overlord || null; }
export function subjectsOf(tag) { return G.state.tags.filter(t => C(t).alive && C(t).overlord === tag); }
export function allied(a, b) {
  if (a === b) return true;
  const ca = C(a), cb = C(b);
  if (!ca || !cb) return false;
  if (ca.faction && ca.faction === cb.faction && G.state.factions.find(f => f.id === ca.faction)?.type === 'military') return true;
  if (ca.overlord === b || cb.overlord === a || (ca.overlord && ca.overlord === cb.overlord)) return true;
  if (treaty('alliance', a, b)) return true;
  return false;
}
// can units of `tag` enter province pid? (relationship cached per day)
const passCache = { day: -1, m: new Map() };
export function passable(tag, c) {
  if (passCache.day !== G.state.day) { passCache.day = G.state.day; passCache.m.clear(); }
  const k = tag + '>' + c;
  let v = passCache.m.get(k);
  if (v !== undefined) return v;
  v = atWar(tag, c) || allied(tag, c) || !!treaty('access', c, tag);
  if (!v) for (const w of warsOf(tag)) { const sd = sideOf(w, tag); if (w[sd].includes(c)) { v = true; break; } }
  passCache.m.set(k, v);
  return v;
}
export function resetPassCache() { passCache.day = -1; }
export function canEnter(tag, pid) {
  const pr = G.state.prov;
  const ci = pr.ctrl[pid];
  if (ci < 0) return true;
  const c = G.state.tags[ci];
  if (c === tag || G.state.tags[pr.owner[pid]] === tag) return true;
  return passable(tag, c);
}

// ---- province helpers ------------------------------------------------------------------------
export function provName(pid) { return G.state.prov.names[pid] || G.world.provinces[pid].name; }
export function cityName(pid, i) { return G.state.prov.cityNames?.[pid + ':' + i] || G.world.provinces[pid].cities[i]?.name; }
export function capitalOf(tag) { return C(tag)?.capital ?? -1; }
export function countryGdpPc(c) { return c.gdp / Math.max(1, c.pop); }
