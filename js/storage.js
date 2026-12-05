// localStorage persistence. Stores recipe INPUTS only (never lye/water numbers).

import { OIL_BY_ID } from './oils.js';
import { EO_BY_ID } from './essential-oils.js';
import { ADDITIVE_BY_ID } from './additives.js';

const RECIPES_KEY = 'cpsoap.recipes.v1';
const OWNED_KEY = 'cpsoap.ownedEos.v1';
const OWNED_OILS_KEY = 'cpsoap.ownedOils.v1';
const WATER_MODES = ['ratio', 'concentration', 'percentOfOils'];
const fin = (x) => typeof x === 'number' && Number.isFinite(x);

const memory = {};
// The in-memory copy is the source of truth once this page has written a key, so a failed
// setItem never loses (or resurrects stale) data within the session.
function read(key, fallback) {
  if (Object.hasOwn(memory, key)) return memory[key];
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) return JSON.parse(raw);
  } catch { /* unreadable storage: use fallback */ }
  return fallback;
}
function write(key, value) {
  memory[key] = value;
  try { window.localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

/** Validate an untrusted recipe object; return {ok, recipe} (inputs only, copied) or {ok:false, error}. */
export function sanitizeRecipe(input) {
  const raw = input && typeof input === 'object' && input.recipe && typeof input.recipe === 'object' ? input.recipe : input;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'This is not a recipe object.' };
  const problems = [];
  if (!fin(raw.totalOilsG) || raw.totalOilsG <= 0) problems.push('totalOilsG must be a positive number');
  if (!fin(raw.superfatPct)) problems.push('superfatPct must be a number');
  if (!raw.water || !WATER_MODES.includes(raw.water.mode) || !fin(raw.water.value)) problems.push('water must have a valid mode and numeric value');

  const oils = [];
  if (!Array.isArray(raw.oils) || raw.oils.length === 0) problems.push('oils must be a non-empty list');
  else {
    const unknown = [], seen = new Set();
    for (const o of raw.oils) {
      if (!o || typeof o.id !== 'string' || !fin(o.pct)) { problems.push('each oil needs an id and a numeric pct'); break; }
      if (!Object.hasOwn(OIL_BY_ID, o.id)) unknown.push(o.id);
      else if (seen.has(o.id)) problems.push(`oil "${o.id}" is listed twice`);
      else { seen.add(o.id); oils.push({ id: o.id, pct: o.pct }); }
    }
    if (unknown.length) problems.push(`unknown oil id(s): ${unknown.join(', ')}`);
  }

  let eo = null;
  if (raw.eo !== undefined && raw.eo !== null) {
    if (!fin(raw.eo.usagePct) || !Array.isArray(raw.eo.blend)) problems.push('eo needs usagePct and a blend list');
    else {
      const unknown = [], blend = [], seen = new Set();
      for (const b of raw.eo.blend) {
        if (!b || typeof b.id !== 'string' || !fin(b.parts)) { problems.push('each essential oil needs an id and numeric parts'); break; }
        if (!Object.hasOwn(EO_BY_ID, b.id)) unknown.push(b.id);
        else if (seen.has(b.id)) problems.push(`essential oil "${b.id}" is listed twice`);
        else { seen.add(b.id); blend.push({ id: b.id, parts: b.parts }); }
      }
      if (unknown.length) problems.push(`unknown essential oil id(s): ${unknown.join(', ')}`);
      eo = { usagePct: raw.eo.usagePct, blend };
    }
  }
  // Powders are optional: recipes saved before powders existed have no `additives` and load as [].
  const additives = [];
  if (raw.additives !== undefined && raw.additives !== null) {
    if (!Array.isArray(raw.additives)) problems.push('additives must be a list');
    else {
      const unknown = [], seen = new Set();
      for (const a of raw.additives) {
        if (!a || typeof a.id !== 'string' || !fin(a.ratePer500) || a.ratePer500 <= 0) { problems.push('each powder needs an id and a ratePer500 above 0'); break; }
        if (!Object.hasOwn(ADDITIVE_BY_ID, a.id)) unknown.push(a.id);
        else if (seen.has(a.id)) continue; // duplicate: keep the first, drop the rest
        else { seen.add(a.id); additives.push({ id: a.id, ratePer500: Math.min(a.ratePer500, ADDITIVE_BY_ID[a.id].max) }); }
      }
      if (unknown.length) problems.push(`unknown powder id(s): ${unknown.join(', ')}`);
    }
  }
  if (problems.length) return { ok: false, error: `Invalid recipe: ${problems.join('; ')}.` };
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 100) : 'Imported recipe';
  return {
    ok: true,
    recipe: { name, totalOilsG: raw.totalOilsG, oils, superfatPct: raw.superfatPct, water: { mode: raw.water.mode, value: raw.water.value }, eo, additives },
  };
}

export function exportRecipe(recipe) {
  const s = sanitizeRecipe(recipe);
  if (!s.ok) throw new Error(s.error);
  return JSON.stringify({ format: 'cold-process-soap-recipe', version: 1, recipe: s.recipe }, null, 2);
}

export function importRecipe(text) {
  let obj;
  try { obj = JSON.parse(text); } catch { return { ok: false, error: 'That is not valid JSON.' }; }
  return sanitizeRecipe(obj);
}

function newId() {
  return (globalThis.crypto && crypto.randomUUID) ? crypto.randomUUID() : `r${Date.now()}${Math.random().toString(16).slice(2)}`;
}

// Raw stored array (unfiltered). Mutators operate on this so entries that fail
// sanitizeRecipe are never erased; only listing/display filters.
function rawAll() {
  const all = read(RECIPES_KEY, []);
  return Array.isArray(all) ? all : [];
}
export function listRecipes() {
  return rawAll().filter(r => r && typeof r.id === 'string' && sanitizeRecipe(r.recipe).ok)
    .map(r => ({ id: r.id, name: String(r.name), savedAt: r.savedAt, recipe: sanitizeRecipe(r.recipe).recipe }));
}
const saveAll = (list) => write(RECIPES_KEY, list);

/** Returns the saved record, or null if it could not be persisted. */
export function saveRecipe(name, recipe) {
  const s = sanitizeRecipe(recipe);
  if (!s.ok) throw new Error(s.error);
  const n = name.trim() || s.recipe.name;
  const rec = { id: newId(), name: n, savedAt: Date.now(), recipe: { ...s.recipe, name: n } };
  return saveAll([...rawAll(), rec]) ? rec : null;
}
/** Returns true on success. */
export function updateRecipe(id, recipe) {
  const s = sanitizeRecipe(recipe);
  if (!s.ok) throw new Error(s.error);
  const raw = rawAll();
  if (!raw.some(r => r && r.id === id)) return false;
  return saveAll(raw.map(r => r && r.id === id ? { ...r, savedAt: Date.now(), name: s.recipe.name, recipe: s.recipe } : r));
}
export function renameRecipe(id, name) {
  const n = name.trim();
  if (!n) return false;
  const raw = rawAll();
  if (!raw.some(r => r && r.id === id)) return false;
  return saveAll(raw.map(r => r && r.id === id
    ? { ...r, name: n, recipe: r.recipe && typeof r.recipe === 'object' ? { ...r.recipe, name: n } : r.recipe } : r));
}
/** Returns the copy, or null if the source is missing or it could not be persisted. */
export function duplicateRecipe(id) {
  const src = listRecipes().find(r => r.id === id);
  if (!src) return null;
  const copy = { ...src, id: newId(), savedAt: Date.now(), name: `${src.name} (copy)`, recipe: { ...src.recipe, name: `${src.name} (copy)` } };
  return saveAll([...rawAll(), copy]) ? copy : null;
}
export function deleteRecipe(id) { return saveAll(rawAll().filter(r => !(r && r.id === id))); }

export function getOwnedEos() {
  const v = read(OWNED_KEY, []);
  return Array.isArray(v) ? v.filter(id => typeof id === 'string' && Object.hasOwn(EO_BY_ID, id)) : [];
}
export function setOwnedEos(ids) { return write(OWNED_KEY, ids.filter(id => typeof id === 'string' && Object.hasOwn(EO_BY_ID, id))); }

/** Base oils the user has on hand (used by the oil designer). Unknown ids are dropped. */
export function getOwnedOils() {
  const v = read(OWNED_OILS_KEY, []);
  return Array.isArray(v) ? [...new Set(v.filter(id => typeof id === 'string' && Object.hasOwn(OIL_BY_ID, id)))] : [];
}
export function setOwnedOils(ids) { return write(OWNED_OILS_KEY, [...new Set(ids.filter(id => typeof id === 'string' && Object.hasOwn(OIL_BY_ID, id)))]); }
