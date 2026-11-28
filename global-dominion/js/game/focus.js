// Global Dominion — national focus logic.
import { G, C, news, archive } from './core.js';
import { treeFor, UNIQUE_TREES } from '../data/focus.js';
import { applyFx } from './effects.js';
import { weightedPick } from '../util.js';

const treeCache = new Map();
export function assignFocusTree(c) {
  const spec = c.spec || {};
  c.focusTree = spec.focus && UNIQUE_TREES.includes(spec.focus) ? spec.focus : null;
  c.focusDone = {}; c.focus = null;
  treeCache.delete(c.tag);
}
export function getTree(c) {
  let t = treeCache.get(c.tag);
  if (!t || t.ver !== c.focusTree) { t = { ver: c.focusTree, list: treeFor(c) }; t.map = Object.fromEntries(t.list.map(f => [f.id, f])); treeCache.set(c.tag, t); }
  return t;
}
export function focusState(c, f) {
  if (c.focusDone[f.id]) return 'done';
  if (c.focus?.id === f.id) return 'active';
  if (f.excl.some(e => c.focusDone[e] || c.focus?.id === e)) return 'blocked';
  if (!f.req.every(group => group.some(id => c.focusDone[id]))) return 'locked';
  if (f.avail && !f.avail(c)) return 'unavailable';
  return 'available';
}
export function startFocus(c, id) {
  const t = getTree(c);
  const f = t.map[id];
  if (!f) return 'Unknown focus';
  if (c.focus) return 'Already working on a focus';
  const s = focusState(c, f);
  if (s !== 'available') return 'Focus not available (' + s + ')';
  c.focus = { id, prog: 0 };
  return null;
}
export function cancelFocus(c) { c.focus = null; }
export function focusDay(c) {
  if (!c.focus) return;
  const t = getTree(c);
  const f = t.map[c.focus.id];
  if (!f) { c.focus = null; return; }
  c.focus.prog += 1;
  if (c.focus.prog >= f.days) {
    c.focusDone[f.id] = G.state.day;
    c.focus = null;
    const lines = applyFx(c, f.fx, { name: f.name, reason: f.name });
    G.bus.emit('focusDone', { tag: c.tag, focus: f, lines });
    if (c.tag === G.state.player) news(`Focus completed: ${f.name}. ${lines.join(', ')}`, { type: 'focus', tags: [c.tag] });
    if (f.ai >= 5 || f.fx.gov || f.fx.faction || f.fx.war || f.fx.org) archive('focus', `${c.name} completed the national focus “${f.name}”.`, [c.tag]);
  }
}
export function aiPickFocus(c) {
  if (c.focus) return;
  const t = getTree(c);
  const av = t.list.filter(f => focusState(c, f) === 'available');
  if (!av.length) return;
  const p = c.personality || c.ai?.personality || {};
  const f = weightedPick(G.rng, av, f => {
    let w = typeof f.ai === 'function' ? f.ai(c) : f.ai;
    if (!w) return 0;
    if (/mil|arsenal|army|doctrine|mobil/.test(f.id)) w *= 0.6 + (p.aggr || 0.3);
    if (/civ|industry|infra|heavy|rail|power/.test(f.id)) w *= 1.2;
    if (f.y < 2) w *= 1.3;
    if (w >= 8) w *= 5; // historical path of the great powers
    return w;
  });
  if (f) startFocus(c, f.id);
}
