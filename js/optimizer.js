// Oil-ratio designer: choose oil percentages from the user's oils to hit target soap qualities.
//
// This only proposes PERCENTAGES. Lye, water and every gram amount are still computed by
// computeRecipe() in chem.js from those percentages, exactly as for a hand-made recipe.
// The quality numbers shown come from computeQualities() on the final rounded percentages.
//
// Method (deterministic, no randomness): soap qualities are linear in the oil percentages, so
// we minimise a convex objective over the "capped simplex" {0 ≤ p_i ≤ cap_i, Σp = 100}:
//   Σ_k w_k ((q_k(p) − target_k) / scale_k)²            distance from the slider targets
//   + Σ_h μ (max(0, g_h(p)) / scale_h)²                  soft limits (lauric ≤ 30%, PUFA ≤ 15%,
//                                                        iodine 41–70, INS 136–165)
//   + λ Σ_i (p_i / 100)²                                 small tie-breaker: prefer spreading
// using accelerated projected gradient (FISTA). Oils left under MIN_SHARE are dropped and the
// problem is solved again, then percentages are rounded to whole numbers (largest remainder).

import { OILS, OIL_BY_ID, HIGH_LAURIC } from './oils.js';
import { computeQualities, QUALITY_RANGES } from './chem.js';

export const DESIGN_KEYS = Object.freeze(['hardness', 'cleansing', 'conditioning', 'bubbly', 'creamy']);

// Typical practical maximum % for some oils (soapmaking rules of thumb, not safety limits):
// castor and jojoba get sticky/soft above ~10%, cocoa butter turns brittle above ~15%,
// shea and mango above ~20% can soften lather; single high-lauric oils ≤ 30% (drying).
export const OIL_CAPS = Object.freeze(Object.assign(Object.create(null), {
  castor: 10, jojoba: 10, cocoa: 15, shea: 20, mango: 20,
  'coconut-76': 30, 'palm-kernel': 30, babassu: 30,
}));

export const GOALS = Object.freeze({
  balanced: { label: 'Balanced', description: 'A good all-round bar.', targets: { hardness: 42, cleansing: 15, conditioning: 55, bubbly: 25, creamy: 30 } },
  hard:     { label: 'Extra hard', description: 'Long-lasting, firm bar.', targets: { hardness: 52, cleansing: 18, conditioning: 46, bubbly: 22, creamy: 40 } },
  bubbly:   { label: 'Bubbly', description: 'Big, fluffy lather.', targets: { hardness: 40, cleansing: 20, conditioning: 50, bubbly: 40, creamy: 30 } },
  gentle:   { label: 'Gentle', description: 'Mild and conditioning.', targets: { hardness: 33, cleansing: 12, conditioning: 66, bubbly: 18, creamy: 28 } },
  creamy:   { label: 'Creamy', description: 'Dense, lotion-like lather.', targets: { hardness: 45, cleansing: 14, conditioning: 52, bubbly: 22, creamy: 45 } },
});

const SCALE = { hardness: 25, cleansing: 10, conditioning: 25, bubbly: 32, creamy: 32 };
const MIN_SHARE = 3;       // % below which an oil is dropped from the proposal
const LAMBDA = 0.02;
const MU = 40;
const ITER = 2500;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const oilById = (id) => (typeof id === 'string' && Object.hasOwn(OIL_BY_ID, id) ? OIL_BY_ID[id] : undefined);

/** Per-oil contribution of one percent of that oil to each quality (and iodine/INS/PUFA). */
function coeffs(oil) {
  const f = oil.fattyAcids;
  return {
    hardness: (f.lauric + f.myristic + f.palmitic + f.stearic) / 100,
    cleansing: (f.lauric + f.myristic) / 100,
    conditioning: (f.oleic + f.ricinoleic + f.linoleic + f.linolenic) / 100,
    bubbly: (f.lauric + f.myristic + f.ricinoleic) / 100,
    creamy: (f.palmitic + f.stearic + f.ricinoleic) / 100,
    iodine: oil.iodine / 100,
    ins: oil.ins / 100,
    pufa: (f.linoleic + f.linolenic) / 100,
    lauricGroup: HIGH_LAURIC.includes(oil.id) ? 1 : 0,
  };
}

// Soft limits h: value(p) = Σ a_i p_i; penalise value above `max` or below `min`.
const SOFT = [
  { key: 'lauricGroup', max: 30, scale: 5 },
  { key: 'pufa', max: 15, scale: 3 },
  { key: 'iodine', min: QUALITY_RANGES.iodine[0], max: QUALITY_RANGES.iodine[1], scale: 8 },
  { key: 'ins', min: QUALITY_RANGES.ins[0], max: QUALITY_RANGES.ins[1], scale: 15 },
];

/** Euclidean projection of x onto {0 ≤ y ≤ u, Σy = B} (bisection on the shift τ). */
function projectCappedSimplex(x, u, B) {
  let lo = Math.min(...x.map((v, i) => v - u[i])) - 1, hi = Math.max(...x) + 1;
  const sumAt = (t) => x.reduce((s, v, i) => s + Math.min(u[i], Math.max(0, v - t)), 0);
  for (let it = 0; it < 100; it++) {
    const mid = (lo + hi) / 2;
    if (sumAt(mid) > B) lo = mid; else hi = mid;
  }
  const t = (lo + hi) / 2;
  return x.map((v, i) => Math.min(u[i], Math.max(0, v - t)));
}

function solve(free, lockedPcts, lockedCoefs, caps, B, targets, weights, iters = ITER) {
  const n = free.length;
  const C = free.map(coeffs);
  // Constant contributions from locked oils.
  const base = {};
  for (const k of [...DESIGN_KEYS, 'iodine', 'ins', 'pufa', 'lauricGroup']) {
    base[k] = lockedCoefs.reduce((s, c, j) => s + c[k] * lockedPcts[j], 0);
  }
  const val = (p, k) => base[k] + p.reduce((s, v, i) => s + v * C[i][k], 0);

  const grad = (p) => {
    const g = new Array(n).fill(0);
    for (const k of DESIGN_KEYS) {
      const w = weights[k] ?? 1;
      if (!w) continue;
      const d = 2 * w * (val(p, k) - targets[k]) / (SCALE[k] ** 2);
      for (let i = 0; i < n; i++) g[i] += d * C[i][k];
    }
    for (const h of SOFT) {
      const v = val(p, h.key);
      let ex = 0;
      if (h.max !== undefined && v > h.max) ex = v - h.max;
      else if (h.min !== undefined && v < h.min) ex = v - h.min;
      if (ex) { const d = 2 * MU * ex / (h.scale ** 2); for (let i = 0; i < n; i++) g[i] += d * C[i][h.key]; }
    }
    for (let i = 0; i < n; i++) g[i] += 2 * LAMBDA * p[i] / 10000;
    return g;
  };

  // Lipschitz bound on the gradient (Frobenius norms), for a safe fixed step.
  let L = 2 * LAMBDA / 10000;
  for (const k of DESIGN_KEYS) L += 2 * (weights[k] ?? 1) / (SCALE[k] ** 2) * C.reduce((s, c) => s + c[k] ** 2, 0);
  for (const h of SOFT) L += 2 * MU / (h.scale ** 2) * C.reduce((s, c) => s + c[h.key] ** 2, 0);
  const step = 1 / L;

  let x = projectCappedSimplex(new Array(n).fill(B / n), caps, B);
  let y = x.slice(), t = 1;
  for (let it = 0; it < iters; it++) {
    const g = grad(y);
    const xNew = projectCappedSimplex(y.map((v, i) => v - step * g[i]), caps, B);
    const tNew = (1 + Math.sqrt(1 + 4 * t * t)) / 2;
    y = xNew.map((v, i) => v + ((t - 1) / tNew) * (v - x[i]));
    x = xNew; t = tNew;
  }
  return x;
}

/** Round to whole percents summing to B (largest remainder), never above a cap. */
function roundToWhole(p, caps, B) {
  const fl = p.map((v, i) => Math.min(Math.floor(v + 1e-9), Math.floor(caps[i])));
  let rest = B - fl.reduce((s, v) => s + v, 0);
  const order = p.map((v, i) => [v - Math.floor(v + 1e-9), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let pass = 0; rest > 0 && pass < 3; pass++) {
    for (const [, i] of order) { if (rest <= 0) break; if (fl[i] + 1 <= caps[i] + 1e-9) { fl[i] += 1; rest -= 1; } }
  }
  return rest === 0 ? fl : null;
}

/**
 * Enforce the lauric group cap (≤ 30% in total) and each oil's own cap on whole percentages, one point at a
 * time: take from the largest offending non-locked oil, give to the non-locked oil with the most headroom.
 * Deterministic. Stops (leaving the rest as is) when nothing can move, e.g. when locked oils alone break a cap.
 */
function enforceCaps(free, whole, caps, lockedLauric) {
  const isL = free.map(id => HIGH_LAURIC.includes(id));
  const lauricSum = () => lockedLauric + whole.reduce((s, v, i) => s + (isL[i] ? v : 0), 0);
  const room = (i) => caps[i] - whole[i];
  const pick = (ok) => {
    let best = -1;
    for (let i = 0; i < whole.length; i++) {
      if (!ok(i) || room(i) < 1 - 1e-9) continue;
      if (best < 0 || room(i) > room(best) + 1e-9 || (Math.abs(room(i) - room(best)) < 1e-9 && whole[i] > whole[best])) best = i;
    }
    return best;
  };
  for (let guard = 0; guard < 400; guard++) {
    let from = -1, to = -1;
    if (lauricSum() > 30) {
      for (let i = 0; i < whole.length; i++) if (isL[i] && whole[i] > 0 && (from < 0 || whole[i] > whole[from])) from = i;
      if (from >= 0) to = pick(i => !isL[i]);
    }
    if (from < 0 || to < 0) {
      from = -1; to = -1;
      for (let i = 0; i < whole.length; i++) if (whole[i] > caps[i] + 1e-9) { from = i; break; }
      if (from >= 0) to = pick(i => i !== from && (!isL[i] || lauricSum() < 30));
    }
    if (from < 0 || to < 0) break;
    whole[from] -= 1; whole[to] += 1;
  }
  return whole;
}

/**
 * Design oil percentages.
 * input = { oilIds: string[], targets: {hardness,…}, locks?: {oilId: wholePct}, weights?: {quality: number},
 *           suggest?: boolean (default true; false skips the "oils that would help" search) }
 * Returns { ok, errors, oils: [{id, pct}], qualities (from computeQualities), gaps: {quality: achieved − target},
 *           unreachable: [{key, direction, suggestions: [oilId]}], dropped: [oilId] }
 */
export function designOils(input) {
  const r = designCore(input, ITER);
  if (!r.ok) return r;
  r.suggested = input?.suggest !== false; // false = the "oils that would help" search was skipped
  r.unreachable = suggestOils(input, r, r.suggested);
  return r;
}

function designCore(input, iters) {
  const errors = [];
  const oilIds = Array.isArray(input?.oilIds) ? input.oilIds : [];
  const ids = [...new Set(oilIds)];
  for (const id of ids) if (!oilById(id)) errors.push(`"${id}" is not in the oil table.`);
  if (ids.length === 0) errors.push('Choose at least one oil you have.');
  const targets = {};
  for (const k of DESIGN_KEYS) {
    const v = input?.targets?.[k];
    if (!isNum(v) || v < 0 || v > 100) errors.push(`Target for ${k} must be a number from 0 to 100.`);
    targets[k] = v;
  }
  const weights = {};
  for (const k of DESIGN_KEYS) {
    const w = input?.weights?.[k];
    weights[k] = w === undefined ? 1 : w;
    if (!isNum(weights[k]) || weights[k] < 0) errors.push(`Weight for ${k} must be 0 or more.`);
  }
  const locks = input?.locks ?? {};
  const lockIds = Object.keys(locks).filter(id => ids.includes(id));
  for (const id of Object.keys(locks)) {
    if (!ids.includes(id)) errors.push(`Locked oil "${id}" is not in your oil list.`);
    const v = locks[id];
    if (!Number.isInteger(v) || v < 0 || v > 100) errors.push(`Locked percentage for ${oilById(id)?.name ?? id} must be a whole number from 0 to 100.`);
  }
  if (errors.length) return { ok: false, errors };

  const lockedSum = lockIds.reduce((s, id) => s + locks[id], 0);
  const B = 100 - lockedSum;
  if (B < 0) return { ok: false, errors: [`Locked oils add up to ${lockedSum}%, over 100%.`] };
  let free = ids.filter(id => !lockIds.includes(id));
  if (free.length === 0 && B !== 0) return { ok: false, errors: [`Locked oils add up to ${lockedSum}%. Unlock an oil or add another so the total can reach 100%.`] };

  const capOf = (id) => Math.min(OIL_CAPS[id] ?? 100, B);
  const capSum = free.reduce((s, id) => s + capOf(id), 0);
  if (capSum < B) {
    return { ok: false, errors: [`These oils can only make up ${capSum}% within their usual limits (${free.map(id => `${oilById(id).name} ≤ ${capOf(id)}%`).join(', ')}). Add a liquid oil such as olive or high-oleic sunflower.`] };
  }

  const lockedOils = lockIds.map(oilById);
  const lockedPcts = lockIds.map(id => locks[id]);
  const lockedCoefs = lockedOils.map(coeffs);

  let p = [];
  const dropped = [];
  if (free.length) {
    p = solve(free.map(oilById), lockedPcts, lockedCoefs, free.map(capOf), B, targets, weights, iters);
    // Drop negligible oils (only if the rest can still reach the budget) and re-solve.
    const keep = free.filter((id, i) => p[i] >= MIN_SHARE);
    if (keep.length && keep.length < free.length && keep.reduce((s, id) => s + capOf(id), 0) >= B) {
      for (const id of free) if (!keep.includes(id)) dropped.push(id);
      free = keep;
      p = solve(free.map(oilById), lockedPcts, lockedCoefs, free.map(capOf), B, targets, weights, iters);
    }
  }
  const whole = free.length ? roundToWhole(p, free.map(capOf), B) : [];
  if (whole === null) return { ok: false, errors: ['Could not round the proposal to whole percentages within the oil limits.'] };
  if (free.length) enforceCaps(free, whole, free.map(capOf), lockIds.reduce((s, id) => s + (HIGH_LAURIC.includes(id) ? locks[id] : 0), 0));

  const oils = [
    ...lockIds.map(id => ({ id, pct: locks[id], locked: true })),
    ...free.map((id, i) => ({ id, pct: whole[i], locked: false })),
  ].filter(o => o.pct > 0);
  const qualities = computeQualities(oils.map(o => ({ id: o.id, pct: o.pct })));
  const gaps = Object.fromEntries(DESIGN_KEYS.map(k => [k, qualities[k] - targets[k]]));
  return { ok: true, errors: [], oils, qualities, targets, gaps, unreachable: [], dropped };
}

const GAP_LIMIT = 4;        // quality points: beyond this a target counts as "not reachable"
const SUGGEST_ITER = 700;   // lighter solves for trial runs

/**
 * For each target that is off by more than GAP_LIMIT, suggest up to two oils the user does not
 * have that would actually help: re-solve with each candidate added and rank by how much the
 * gap for that quality shrinks (needs ≥ 2 points of improvement).
 */
function suggestOils(input, r, search = true) {
  const weights = input.weights ?? {};
  const off = DESIGN_KEYS.filter(k => (weights[k] ?? 1) > 0 && Math.abs(r.gaps[k]) > GAP_LIMIT);
  if (!off.length) return [];
  if (!search) return off.map(k => ({ key: k, direction: r.gaps[k] < 0 ? 'higher' : 'lower', suggestions: [] }));
  const have = new Set(input.oilIds);
  const trials = OILS.filter(o => !have.has(o.id)).map(o => {
    const t = designCore({ ...input, oilIds: [...input.oilIds, o.id] }, SUGGEST_ITER);
    return { id: o.id, r: t };
  }).filter(t => t.r.ok);
  return off.map(k => {
    const base = Math.abs(r.gaps[k]);
    const higher = r.gaps[k] < 0;
    // The oil itself must push this quality the right way (not just help through trade-offs).
    const pushes = (id) => { const v = coeffs(OIL_BY_ID[id])[k] * 100; return higher ? v > r.qualities[k] : v < r.qualities[k]; };
    const suggestions = trials
      .filter(t => pushes(t.id))
      .map(t => ({ id: t.id, gain: base - Math.abs(t.r.gaps[k]) }))
      .filter(x => x.gain >= 2)
      .sort((a, b) => b.gain - a.gain || OILS.findIndex(o => o.id === a.id) - OILS.findIndex(o => o.id === b.id))
      .slice(0, 2).map(x => x.id);
    return { key: k, direction: r.gaps[k] < 0 ? 'higher' : 'lower', suggestions };
  });
}
