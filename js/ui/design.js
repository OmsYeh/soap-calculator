// Pure helpers for the "Design for me" mode (no DOM, no storage access).
// SAFETY: these only deal with oil PERCENTAGES. Lye, water and grams always come from computeRecipe().

import { OIL_BY_ID } from '../oils.js';
import { GOALS, DESIGN_KEYS } from '../optimizer.js';

export const QUALITY_LABELS = Object.freeze({ hardness: 'Hardness', cleansing: 'Cleansing', conditioning: 'Conditioning', bubbly: 'Bubbly', creamy: 'Creamy' });
export const DEFAULT_GOAL = 'balanced';
export const copyTargets = (t) => Object.fromEntries(DESIGN_KEYS.map(k => [k, t[k]]));

/** Keep only known, unique oil ids (order preserved). */
export function sanitizeOwnedOils(ids) {
  if (!Array.isArray(ids)) return [];
  return [...new Set(ids.filter(id => typeof id === 'string' && Object.hasOwn(OIL_BY_ID, id)))];
}

/** Add or remove an oil id from the owned list. */
export function toggleOwned(owned, id) {
  if (typeof id !== 'string' || !Object.hasOwn(OIL_BY_ID, id)) return owned.slice();
  return owned.includes(id) ? owned.filter(x => x !== id) : [...owned, id];
}

/** A typed percentage becomes a whole-number lock (1..100), or null if it cannot be one. */
export function lockValue(v) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return null;
  const r = Math.min(100, Math.round(v));
  return r >= 1 ? r : null;
}

export const LOCK_INPUT_ERROR = 'Enter a whole % from 1 to 100';

/** Parse the text of a lock field: { ok: true, value } (rounded to a whole 1..100) or { ok: false, error }. */
export function parseLockInput(text) {
  const bad = { ok: false, error: LOCK_INPUT_ERROR };
  if (typeof text !== 'string' || text.trim() === '') return bad;
  const v = Number(text);
  if (!Number.isFinite(v) || v < 1 || v > 100) return bad;
  return { ok: true, value: Math.round(v) };
}

/** Locks only make sense for oils the user has. */
export function pruneLocks(locks, owned) {
  return Object.fromEntries(Object.entries(locks).filter(([id]) => owned.includes(id)));
}

/** Arguments for designOils(). `dontCare` is {quality: true}. */
export function buildDesignInput({ owned, targets, dontCare = {}, locks = {}, suggest = true }) {
  const own = sanitizeOwnedOils(owned);
  return {
    oilIds: own,
    targets: copyTargets(targets),
    locks: pruneLocks(locks, own),
    suggest: suggest !== false,
    weights: Object.fromEntries(DESIGN_KEYS.map(k => [k, dontCare[k] ? 0 : 1])),
  };
}

/** Rows (entry mode %) from a designOils() result: oils already on screen keep their order, new ones follow by size. */
export function mapDesignRows(prevRows, oils) {
  const byId = new Map(oils.map(o => [o.id, o]));
  const kept = prevRows.filter(r => byId.has(r.id)).map(r => r.id);
  const fresh = oils.filter(o => !kept.includes(o.id)).sort((a, b) => b.pct - a.pct).map(o => o.id);
  return [...kept, ...fresh].map(id => ({ id, val: byId.get(id).pct }));
}

/** Key of the goal whose targets equal the sliders, or null ("Custom"). */
export function activeGoal(targets) {
  for (const [key, g] of Object.entries(GOALS)) if (DESIGN_KEYS.every(k => g.targets[k] === targets[k])) return key;
  return null;
}

export const readText = (target, got) => `Target ${target} \u00b7 You get ${Number.isFinite(got) ? Math.round(got) : '\u2013'}`;
export const valueText = (key, target, got) => `${QUALITY_LABELS[key]} target ${target}${Number.isFinite(got) ? `, recipe gives ${Math.round(got)}` : ''}`;
export const unreachableText = (got, wanted) => `Can't reach with your oils (you get ${Math.round(got)}, wanted ${wanted}).`;
