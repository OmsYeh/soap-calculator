// Shared UI state (inputs only; always grams internally) and engine-input helpers.
// SAFETY: nothing here computes lye, water, superfat or EO amounts.

import { moldVolumeMl, oilsFromVolume, percentFromGrams, LIMITS, WATER_DEFAULTS } from '../chem.js';
import * as store from '../storage.js';
import { GOALS } from '../optimizer.js';

export const OIL_MODE_KEY = 'cpsoap.oilMode';
function savedOilMode() { try { return sessionStorage.getItem(OIL_MODE_KEY) === 'design' ? 'design' : 'manual'; } catch { return 'manual'; } }

export const DEFAULT_ROWS = () => [{ id: 'olive', val: 40 }, { id: 'coconut-76', val: 30 }, { id: 'palm', val: 30 }];

export const state = {
  unit: 'g',
  name: 'My first soap',
  batchMode: 'preset', presetG: 1000, dims: { L: 24, W: 8, H: 6, unit: 'cm' }, volumeMl: 1000, factor: LIMITS.moldFactor.default,
  oilEntry: 'pct',
  oilMode: savedOilMode(), // 'manual' (set % myself) | 'design' (Design for me)
  design: {
    owned: store.getOwnedOils(),
    targets: { ...GOALS.balanced.targets },
    dontCare: {}, // {quality: true} = weight 0
    locks: {}, // {oilId: wholePct}
    result: null, // last successful designOils() result (for the achieved markers)
    errors: [],
  },
  rows: DEFAULT_ROWS(), // val = % or grams per oilEntry
  superfat: LIMITS.superfat.default,
  waterMode: 'percentOfOils',
  waterValues: { ratio: WATER_DEFAULTS.ratio, concentration: WATER_DEFAULTS.concentration, percentOfOils: WATER_DEFAULTS.percentOfOils },
  eoUsage: LIMITS.eoUsage.default,
  blend: [],
  additives: [], // [{id, ratePer500}]
  owned: store.getOwnedEos(),
  currentId: null,
  totalOilsG: NaN,
  heldPcts: null, // percentages kept while weight fields are blank (batch size invalid)
};

/** Hooks registered by app.js so step modules can request work without circular imports. */
export const ui = {
  update: () => {},
  syncAll: () => {},
  goto: (_i) => {},
  announce: (_t) => {},
};

export function computeBatch() {
  try {
    if (state.batchMode === 'preset') return { grams: state.presetG, error: null };
    if (state.batchMode === 'dims') {
      const { L, W, H, unit } = state.dims;
      return { grams: oilsFromVolume(moldVolumeMl(L, W, H, unit), state.factor), error: null };
    }
    return { grams: oilsFromVolume(state.volumeMl, state.factor), error: null };
  } catch (e) {
    return { grams: NaN, error: e.message };
  }
}

export function derivedPcts() {
  if (state.oilEntry === 'pct') return state.rows.map(r => r.val);
  if (state.heldPcts && state.heldPcts.length === state.rows.length) return state.heldPcts;
  try { return percentFromGrams(state.rows.map(r => ({ id: r.id, grams: r.val }))).map(r => r.pct); }
  catch { return state.rows.map(() => NaN); }
}

/** Inputs only (this is also what gets saved). */
export function currentRecipe() {
  const pcts = derivedPcts();
  return {
    name: state.name,
    totalOilsG: state.totalOilsG,
    oils: state.rows.map((r, i) => ({ id: r.id, pct: pcts[i] })),
    superfatPct: state.superfat,
    water: { mode: state.waterMode, value: state.waterValues[state.waterMode] },
    eo: state.blend.length ? { usagePct: state.eoUsage, blend: state.blend.map(b => ({ id: b.id, parts: b.parts })) } : null,
    additives: state.additives.map(a => ({ id: a.id, ratePer500: a.ratePer500 })),
  };
}

export const num = (el) => (el.value.trim() === '' ? NaN : Number(el.value));
