// Global Dominion — save games: IndexedDB slots (manual + rotating autosaves), file export/import.
import { G, invalidate, clearModCache, resetPassCache } from './game/core.js';
import { taToB64, b64ToTa, fmtDate } from './util.js';
import { resetOpinionCache } from './game/diplomacy.js';

const DB = 'global-dominion', STORE = 'saves';
const TYPES = { Int16Array, Int32Array, Uint8Array, Float32Array, Float64Array, Uint16Array };
let dbPromise = null;
function openDB() {
  if (!dbPromise) dbPromise = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => { dbPromise = null; rej(r.error); };
  });
  return dbPromise;
}
async function tx(mode, fn) {
  const db = await openDB();
  return new Promise((res, rej) => { const t = db.transaction(STORE, mode); const s = t.objectStore(STORE); const out = fn(s); t.oncomplete = () => res(out.result ?? out); t.onerror = () => rej(t.error); });
}
export function serialize(state) {
  state.rngState = G.rng.getState();
  return JSON.stringify(state, (k, v) => {
    if (ArrayBuffer.isView(v)) return { __ta: v.constructor.name, d: taToB64(v) };
    if (v instanceof Set) return { __set: [...v] };
    return v;
  });
}
export function deserialize(text) {
  return JSON.parse(text, (k, v) => {
    if (v && typeof v === 'object' && v.__ta) return b64ToTa(v.d, TYPES[v.__ta]);
    if (v && typeof v === 'object' && v.__set) return new Set(v.__set);
    return v;
  });
}
async function compress(text) {
  if (typeof CompressionStream === 'undefined') return new Blob([text], { type: 'application/json' });
  const s = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return await new Response(s).blob();
}
async function decompress(blob) {
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b && typeof DecompressionStream !== 'undefined') return await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return await blob.text();
}
export function metaOf(state, name) {
  const c = state.player ? state.countries[state.player] : null;
  return { name: name || (c ? `${c.name} — ${fmtDate(state.day)}` : `Spectator — ${fmtDate(state.day)}`), day: state.day, date: fmtDate(state.day), scenario: state.scenarioName, player: state.player, playerName: c?.name || 'Spectator', saved: Date.now(), isScenario: !!state.isCustomScenario };
}
export async function saveSlot(slot, name) {
  // slots hold plain JSON text: IndexedDB stores a few MB of string quickly, while streaming
  // compression is scheduled between animation frames and can stall a save for seconds.
  const st = G.state;
  const text = serialize(st);
  const meta = { ...metaOf(st, name), slot, size: text.length };
  await tx('readwrite', s => s.put({ meta, text }, slot));
  return meta;
}
export async function listSaves() {
  try {
    const db = await openDB();
    return await new Promise((res, rej) => {
      const out = []; const t = db.transaction(STORE, 'readonly'); const c = t.objectStore(STORE).openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out.push(cur.value.meta); cur.continue(); } else res(out.sort((a, b) => b.saved - a.saved)); };
      c.onerror = () => rej(c.error);
    });
  } catch (e) { console.warn('IndexedDB unavailable', e); return []; }
}
export async function loadSlot(slot) {
  const rec = await tx('readonly', s => s.get(slot));
  if (!rec) throw new Error('Save not found');
  return deserialize(rec.text ?? await decompress(rec.blob));
}
export async function deleteSlot(slot) { await tx('readwrite', s => s.delete(slot)); }
export async function exportFile() {
  const st = G.state;
  const blob = await compress(serialize(st));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `global-dominion-${(st.player || 'world').replace(/[^A-Za-z0-9]/g, '')}-${fmtDate(st.day, true).replace(/ /g, '-')}.gdsave`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export async function importFile(file) { return deserialize(await decompress(file)); }
// install a loaded state as the running game
export function installState(state) {
  G.state = state;
  G.rng.setState(state.rngState || 1);
  G.cache.mods.clear(); clearModCache(); invalidate(); resetPassCache(); resetOpinionCache();
  G.cache.divVer = (G.cache.divVer || 0) + 1;
}
