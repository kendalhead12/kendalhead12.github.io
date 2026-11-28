// Global Dominion — event engine: historical (dated) events, random national events and player choices.
import { G, C, news, archive } from './core.js';
import { HISTORICAL, RANDOM } from '../data/events.js';
import { applyFx, describeFx } from './effects.js';
import { parseDate, weightedPick } from '../util.js';
import { makeGeneral } from './military.js';

const HIST = Object.fromEntries(HISTORICAL.map(e => [e.id, e]));
const RAND = Object.fromEntries(RANDOM.map(e => [e.id, e]));
export const eventDef = id => HIST[id] || RAND[id];

// daily: dated historical events
export function historicalDay() {
  const st = G.state;
  for (const e of HISTORICAL) {
    if (!e.date || st.firedEvents[e.id]) continue;
    if (st.day < parseDate(e.date)) continue;
    // events older than 2 years past their date are skipped (different history)
    if (st.day > parseDate(e.date) + 730) { st.firedEvents[e.id] = -1; continue; }
    const tag = e.tag;
    if (tag && !C(tag)?.alive) continue;
    let ok = false; try { ok = e.cond ? e.cond() : true; } catch (err) { ok = false; }
    if (!ok) continue;
    if (e.mtth && G.rng() > 1 / (e.mtth * 30)) continue;
    fire(e, tag);
  }
}
// monthly: random events for every living country
export function randomEventsMonth(c) {
  const st = G.state;
  for (const e of RANDOM) {
    const last = c.flags['ev_' + e.id];
    if (last && st.day - last < 365 * 2) continue;
    let ok = false; try { ok = e.trigger(c); } catch (err) { ok = false; }
    if (!ok) continue;
    if (G.rng() > 1 / e.mtth) continue;
    c.flags['ev_' + e.id] = st.day;
    fire(e, c.tag);
    break; // at most one random event per country per month
  }
  // undated historical events with mtth (e.g. ceasefire offers)
  for (const e of HISTORICAL) {
    if (e.date || !e.mtth || e.tag !== c.tag || st.firedEvents[e.id]) continue;
    let ok = false; try { ok = e.cond(); } catch (err) { ok = false; }
    if (ok && G.rng() < 1 / e.mtth) fire(e, c.tag);
  }
}
// triggered by focus effects (e.g. Anschluss ultimatum)
export function triggerEvent(id, tagOverride) {
  const e = HIST[id] || RAND[id];
  if (!e) return;
  const tag = tagOverride && e.tag && !C(e.tag) ? tagOverride : e.tag || tagOverride;
  if (tag && !C(tag)?.alive) return;
  let ok = true; try { ok = e.cond ? e.cond() : true; } catch (err) { ok = false; }
  if (!ok) return;
  fire(e, tag);
}
function fire(e, tag) {
  const st = G.state;
  st.firedEvents[e.id] = st.day;
  const c = tag ? C(tag) : null;
  const desc = typeof e.desc === 'function' ? e.desc(c) : e.desc;
  if (tag && tag === st.player && !st.spectator) {
    st.pendingEvents.push({ id: e.id, tag, title: e.title, desc, day: st.day, options: e.options.map((o, i) => ({ i, text: o.text, tip: (o.tip ? [o.tip] : []).concat(describeFx(o.fx)) })) });
    G.bus.emit('eventQueued');
    return;
  }
  const opt = weightedPick(G.rng, e.options, o => o.ai ?? 1) || e.options[0];
  resolve(e, tag, e.options.indexOf(opt), true);
}
export function resolve(e, tag, idx, ai = false) {
  const c = tag ? C(tag) : null;
  const o = e.options[idx] || e.options[0];
  let lines = [];
  try {
    if (o.fn) o.fn(c);
    if (o.fx && c) lines = applyFx(c, o.fx, { name: e.title, reason: e.title });
  } catch (err) { console.error('event error', e.id, err); }
  if (e.date || HIST[e.id]) {
    const txt = `${e.title}${c ? ` (${c.name})` : ''}: ${o.text}.`;
    news(txt, { type: 'event', tags: tag ? [tag] : [], important: true });
    archive('event', txt, tag ? [tag] : []);
  } else if (c && G.state.player && tag !== G.state.player && G.rng() < 0.15) news(`${c.name}: ${e.title} — ${o.text}.`, { type: 'event', tags: [tag] });
  return lines;
}
export function answerPlayerEvent(pe, idx) {
  const st = G.state;
  st.pendingEvents = st.pendingEvents.filter(x => x !== pe);
  const e = eventDef(pe.id);
  if (!e) return [];
  return resolve(e, pe.tag, idx);
}
G.bus.on('triggerEvent', ({ id, tag }) => triggerEvent(id, tag));
G.bus.on('newGeneral', tag => { const c = C(tag); if (c) { const g = makeGeneral(c, G.rng); g.skill = Math.min(5, g.skill + 1); c.generals.push(g); news(`${g.name} has been promoted to general in ${c.name}.`, { type: 'military', tags: [tag] }); } });
