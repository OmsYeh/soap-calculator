// Deterministic soap chemistry engine. SAFETY-CRITICAL.
// Pure functions only: no DOM, no randomness, no estimates. All internal math in grams.
// Every lye / water / fragrance number shown to the user must come from computeRecipe().

import { OIL_BY_ID, HIGH_LAURIC, HARD_OILS, FATTY_ACIDS } from './oils.js';
import { EO_BY_ID } from './essential-oils.js';

// SoapCalc converts KOH SAP to NaOH SAP with 40/56.1 (molar masses NaOH / KOH as used by
// SoapCalc; verified in its calculator source). Using the same constant keeps results
// identical to SoapCalc.
export const NAOH_PER_KOH = 40 / 56.1;
export const G_PER_OZ = 28.349523125;
export const ML_PER_CUBIC_INCH = 16.387064;

export const LIMITS = Object.freeze({
  superfat: { min: 0, max: 15, default: 5 },
  moldFactor: { min: 0.60, max: 0.75, default: 0.69 },
  eoUsage: { min: 0.5, max: 5, default: 3 },
  // Resulting lye concentration (NaOH / (NaOH + water)) must stay in this band.
  lyeConcentration: { min: 20, max: 40, warnBelow: 25, warnAbove: 35 },
  pctTolerance: 0.01,
  minOilsG: 10, // below this, 0.1 g lye resolution is meaningless
  maxOilsG: 50000, // sanity cap against unit typos
  largeBatchG: 5000,
});

export const WATER_DEFAULTS = Object.freeze({ ratio: 2.3, concentration: 30, percentOfOils: 38 });

export const QUALITY_RANGES = Object.freeze({
  hardness: [29, 54], cleansing: [12, 22], conditioning: [44, 69], bubbly: [14, 46],
  creamy: [16, 48], iodine: [41, 70], ins: [136, 165],
});

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const oilById = (id) => (typeof id === 'string' && Object.hasOwn(OIL_BY_ID, id) ? OIL_BY_ID[id] : undefined);
const eoById = (id) => (typeof id === 'string' && Object.hasOwn(EO_BY_ID, id) ? EO_BY_ID[id] : undefined);

/** Round to 0.1 g (half away from zero, guarded against binary float error). */
export function round1(x) {
  return Math.sign(x) * Math.round(Math.abs(x) * 10 + 1e-9) / 10;
}

export const gToOz = (g) => g / G_PER_OZ;
export const ozToG = (oz) => oz * G_PER_OZ;

// ---------- Batch size ----------

/** Mold volume in ml from inner dimensions. unit: 'cm' | 'in'. */
export function moldVolumeMl(L, W, H, unit) {
  if (![L, W, H].every(v => isNum(v) && v > 0)) throw new Error('Mold dimensions must be positive numbers.');
  const v = L * W * H;
  if (unit === 'cm') return v;
  if (unit === 'in') return v * ML_PER_CUBIC_INCH;
  throw new Error(`Unknown unit "${unit}".`);
}

/** Total oil weight (g) for a mold volume: oils_g = volume_ml × factor (0.60–0.75). */
export function oilsFromVolume(volumeMl, factor = LIMITS.moldFactor.default) {
  if (!isNum(volumeMl) || volumeMl <= 0) throw new Error('Mold volume must be a positive number.');
  const { min, max } = LIMITS.moldFactor;
  if (!isNum(factor) || factor < min - 1e-12 || factor > max + 1e-12) {
    throw new Error(`Mold factor must be between ${min} and ${max}.`);
  }
  return volumeMl * factor;
}

// ---------- Oils ----------

/** Convert [{id, grams}] to [{id, pct}]. */
export function percentFromGrams(rows) {
  const total = rows.reduce((s, r) => s + r.grams, 0);
  if (!(total > 0)) throw new Error('Oil weights must add up to more than 0 g.');
  return rows.map(r => ({ id: r.id, pct: (r.grams / total) * 100 }));
}

function validateOils(oilRows, errors) {
  if (!Array.isArray(oilRows) || oilRows.length === 0) { errors.push('Choose at least one oil.'); return; }
  const seen = new Set();
  let sum = 0;
  for (const r of oilRows) {
    const oil = oilById(r?.id);
    if (!oil || !isNum(oil.sapKOH) || oil.sapKOH <= 0) {
      errors.push(`"${r.id}" has no SAP value in the data table and cannot be used.`);
      continue;
    }
    if (seen.has(r.id)) errors.push(`${oil.name} is listed twice.`);
    seen.add(r.id);
    if (!isNum(r.pct) || r.pct < 0) errors.push(`${oil.name}: percentage must be 0 or more.`);
    else sum += r.pct;
  }
  if (Math.abs(sum - 100) > LIMITS.pctTolerance) {
    errors.push(`Oil percentages total ${round1(sum)}%, not 100%.`);
  }
}

/** Soap qualities, weighted by oil fraction (same method as SoapCalc). */
export function computeQualities(oilRows) {
  const fa = Object.fromEntries(FATTY_ACIDS.map(k => [k, 0]));
  let iodine = 0, ins = 0;
  for (const r of oilRows) {
    const oil = oilById(r.id);
    const f = r.pct / 100;
    for (const k of FATTY_ACIDS) fa[k] += oil.fattyAcids[k] * f;
    iodine += oil.iodine * f;
    ins += oil.ins * f;
  }
  return {
    fattyAcids: fa,
    hardness: fa.lauric + fa.myristic + fa.palmitic + fa.stearic,
    cleansing: fa.lauric + fa.myristic,
    conditioning: fa.oleic + fa.ricinoleic + fa.linoleic + fa.linolenic,
    bubbly: fa.lauric + fa.myristic + fa.ricinoleic,
    creamy: fa.palmitic + fa.stearic + fa.ricinoleic,
    iodine,
    ins,
  };
}

function oilWarnings(oilRows, q) {
  const w = [];
  const pctOf = (ids) => oilRows.filter(r => ids.includes(r.id)).reduce((s, r) => s + r.pct, 0);
  const lauric = pctOf(HIGH_LAURIC);
  if (lauric > 30) w.push({ code: 'high-lauric', level: 'warn', text: `Coconut / palm kernel / babassu total ${round1(lauric)}% (over 30%): bar may be drying. Consider a higher superfat or reduce these oils.` });
  const castor = pctOf(['castor']);
  if (castor > 10) w.push({ code: 'castor', level: 'warn', text: `Castor oil is ${round1(castor)}% (over 10%): bar may be sticky or soft.` });
  if (pctOf(HARD_OILS) === 0) w.push({ code: 'all-soft', level: 'warn', text: 'All oils are soft/liquid: expect a soft bar and a long cure (8+ weeks for high-olive soaps).' });
  const poly = q.fattyAcids.linoleic + q.fattyAcids.linolenic;
  if (poly > 15) w.push({ code: 'dos', level: 'warn', text: `Linoleic + linolenic is ${round1(poly)}% (over 15%): higher risk of rancidity / dreaded orange spots (DOS). Use fresh oils and store bars cool and dry.` });
  for (const [k, [lo, hi]] of Object.entries(QUALITY_RANGES)) {
    const v = q[k];
    if (v < lo || v > hi) w.push({ code: `range-${k}`, level: 'info', text: `${k[0].toUpperCase() + k.slice(1)} ${Math.round(v)} is outside the usual range ${lo}–${hi}.` });
  }
  return w;
}

// ---------- Lye & water ----------

/** NaOH (g) = Σ(oil_g × SAP_KOH × 40/56.1) × (1 − superfat). Unrounded. */
export function naohGrams(oilGrams, superfatPct) {
  let sap = 0;
  for (const r of oilGrams) {
    const oil = oilById(r.id);
    if (!oil) throw new Error(`Unknown oil "${r.id}".`);
    sap += r.grams * oil.sapKOH * NAOH_PER_KOH;
  }
  return sap * (1 - superfatPct / 100);
}

/** Water (g). mode: 'ratio' (water parts per 1 lye), 'concentration' (% lye), 'percentOfOils'. */
export function waterGrams(mode, value, naohG, oilsG) {
  if (!isNum(value) || value <= 0) throw new Error('Water setting must be a positive number.');
  if (mode === 'ratio') return naohG * value;
  if (mode === 'concentration') {
    if (value >= 100) throw new Error('Lye concentration must be below 100%.');
    return naohG * (100 - value) / value;
  }
  if (mode === 'percentOfOils') return oilsG * value / 100;
  throw new Error(`Unknown water mode "${mode}".`);
}

// ---------- Essential oils ----------

const TIER_SCORE = { High: 3, Medium: 2, Low: 1 };

/**
 * blend: [{id, parts}] — relative parts of the blend (normalized to 100%).
 * ownedEoIds: EO ids the user owns (for anchor suggestions).
 */
export function computeEOs(totalOilsG, usagePct, blend, ownedEoIds = []) {
  const errors = [], warnings = [], suggestions = [];
  const { min, max } = LIMITS.eoUsage;
  if (!blend || blend.length === 0) return { errors, warnings, suggestions, items: [], totalG: 0, totalPct: 0, tier: null };
  if (!isNum(usagePct) || usagePct < min || usagePct > max) errors.push(`Essential oil usage must be between ${min}% and ${max}% of oil weight.`);
  const partsSum = blend.reduce((s, b) => s + (isNum(b.parts) && b.parts > 0 ? b.parts : 0), 0);
  const seenEo = new Set();
  for (const b of blend) {
    const eo = eoById(b?.id);
    if (!eo) { errors.push(`Unknown essential oil "${b?.id}".`); continue; }
    if (seenEo.has(eo.id)) errors.push(`${eo.name} is listed twice in the blend.`);
    seenEo.add(eo.id);
    if (!isNum(b.parts) || b.parts <= 0) errors.push(`${eo.name}: blend parts must be more than 0.`);
  }
  if (errors.length) return { errors, warnings, suggestions, items: [], totalG: 0, totalPct: 0, tier: null };

  let score = 0, lowShare = 0;
  const items = blend.map(b => {
    const eo = eoById(b.id);
    const sharePct = b.parts / partsSum * 100;
    const targetPct = usagePct * sharePct / 100;
    let pct = targetPct, clamped = false;
    if (eo.maxPct !== null && targetPct > eo.maxPct) { pct = eo.maxPct; clamped = true; }
    if (clamped) warnings.push({ code: 'eo-clamped', level: 'warn', text: `${eo.name} reduced from ${targetPct.toFixed(2)}% to its maximum of ${eo.maxPct}% of oil weight (${eo.maxBasis}).` });
    score += TIER_SCORE[eo.tier] * sharePct / 100;
    if (eo.tier === 'Low') lowShare += sharePct;
    return { id: eo.id, name: eo.name, note: eo.note, tier: eo.tier, trace: eo.trace, sharePct, targetPct, pct, grams: totalOilsG * pct / 100, clamped, maxPct: eo.maxPct, maxBasis: eo.maxBasis, noData: eo.maxPct === null };
  });

  const accel = items.filter(i => i.trace === 'accelerates');
  if (accel.length) warnings.push({ code: 'eo-accelerates', level: 'warn', text: `${accel.map(i => i.name).join(', ')} can accelerate trace: work fast, soap at the lower end of the temperature range (~35 °C), and stick blend only to light trace.` });
  const noData = items.filter(i => i.noData);
  if (noData.length) warnings.push({ code: 'eo-no-data', level: 'info', text: `No max-usage data for ${noData.map(i => i.name).join(', ')}; only the overall ${max}% ceiling is applied. Check your supplier's IFRA certificate.` });

  if (lowShare > 50) {
    const inBlend = new Set(blend.map(b => b.id));
    const anchors = ownedEoIds.map(eoById).filter(eo => eo && eo.note === 'base' && !inBlend.has(eo.id));
    const anchorShare = items.filter(i => i.note === 'base').reduce((s, i) => s + i.sharePct, 0);
    suggestions.push({
      code: 'anchor',
      text: anchorShare >= 20
        ? `Your blend already has a base-note anchor (${Math.round(anchorShare)}% of the blend), but over half is low-retention citrus, so the scent will still fade during cure. Consider 10x (folded) orange in place of single-fold citrus.`
        : anchors.length
        ? `Over half the blend is low-retention citrus. Add a base-note anchor at 20–30% of the blend: ${anchors.map(a => a.name).join(', ')}.`
        : 'Over half the blend is low-retention citrus. A base-note anchor (e.g. patchouli, vetiver, cedarwood) at 20–30% of the blend would help; none is in your owned list.',
      anchorIds: anchorShare >= 20 ? [] : anchors.map(a => a.id),
    });
    // No amount here: powder amounts come only from computeAdditives() (step 5).
    suggestions.push({ code: 'kaolin', text: 'Add kaolin clay as a scent anchor at about 1 tsp per 500 g oils (step 5).' });
  }

  const tier = score >= 2.5 ? 'High' : score >= 1.75 ? 'Medium' : 'Low';
  const totalG = items.reduce((s, i) => s + i.grams, 0);
  const totalPct = items.reduce((s, i) => s + i.pct, 0);
  return { errors, warnings, suggestions, items, totalG, totalPct, tier };
}

/** Kaolin teaspoons, 1 tsp per 500 g oils, rounded to the nearest 1/4 tsp (minimum 1/4 tsp). */
export function kaolinTsp(totalOilsG) {
  return Math.max(0.25, Math.round(totalOilsG / 500 * 4) / 4);
}

// ---------- Full recipe ----------

/**
 * recipe = {
 *   oils: [{id, pct}], totalOilsG, superfatPct,
 *   water: {mode: 'ratio'|'concentration'|'percentOfOils', value},
 *   eo: {usagePct, blend: [{id, parts}]} (optional), ownedEoIds (optional)
 * }
 * Returns ok:false with errors (and NO lye numbers) if any input is invalid.
 */
export function computeRecipe(recipe) {
  const errors = [];
  const oils = recipe?.oils ?? [];
  validateOils(oils, errors);
  const totalOilsG = recipe?.totalOilsG;
  if (!isNum(totalOilsG) || totalOilsG <= 0) errors.push('Total oil weight must be more than 0 g.');
  else if (totalOilsG < LIMITS.minOilsG) errors.push(`Total oil weight must be at least ${LIMITS.minOilsG} g.`);
  else if (totalOilsG > LIMITS.maxOilsG) errors.push(`Total oil weight over ${LIMITS.maxOilsG / 1000} kg — check your units.`);
  const sf = recipe?.superfatPct;
  const { min: sfMin, max: sfMax } = LIMITS.superfat;
  if (!isNum(sf) || sf < sfMin || sf > sfMax) errors.push(`Superfat must be between ${sfMin}% and ${sfMax}%.`);
  const water = recipe?.water ?? {};
  if (!['ratio', 'concentration', 'percentOfOils'].includes(water.mode)) errors.push('Choose a water method.');
  else if (!isNum(water.value) || water.value <= 0) errors.push('Water setting must be a positive number.');
  else if (water.mode === 'concentration' && water.value >= 100) errors.push('Lye concentration must be below 100%.');
  if (errors.length) return { ok: false, errors };

  const oilGrams = oils.map(r => ({ id: r.id, name: oilById(r.id).name, pct: r.pct, grams: totalOilsG * r.pct / 100 }));
  const naohG = naohGrams(oilGrams, sf);
  const waterG = waterGrams(water.mode, water.value, naohG, totalOilsG);
  const lyeConcentrationPct = naohG / (naohG + waterG) * 100;
  const lc = LIMITS.lyeConcentration;
  // Written as a positive range check so NaN is rejected too.
  if (!(lyeConcentrationPct >= lc.min - 1e-9 && lyeConcentrationPct <= lc.max + 1e-9)) {
    return { ok: false, errors: [`This water setting gives a lye concentration of ${lyeConcentrationPct.toFixed(1)}%. It must be between ${lc.min}% and ${lc.max}%.`] };
  }

  const qualities = computeQualities(oils);
  const warnings = oilWarnings(oils, qualities);
  if (lyeConcentrationPct > lc.warnAbove) warnings.push({ code: 'lye-strong', level: 'warn', text: `Lye concentration ${lyeConcentrationPct.toFixed(1)}% is strong: faster trace and more heat. 28–33% is typical.` });
  if (lyeConcentrationPct < lc.warnBelow) warnings.push({ code: 'lye-weak', level: 'warn', text: `Lye concentration ${lyeConcentrationPct.toFixed(1)}% is weak: slower to unmold, more soda ash, possible glycerin rivers.` });
  if (totalOilsG > LIMITS.largeBatchG) warnings.push({ code: 'large-batch', level: 'warn', text: `Large batch (${round1(totalOilsG / 1000)} kg of oils): double-check you meant grams, not ounces.` });
  if (sf === 0) warnings.push({ code: 'sf-zero', level: 'warn', text: '0% superfat leaves no margin for SAP variation or weighing error. 5% is recommended.' });

  const eo = recipe.eo && recipe.eo.blend && recipe.eo.blend.length
    ? computeEOs(totalOilsG, recipe.eo.usagePct, recipe.eo.blend, recipe.ownedEoIds ?? [])
    : null;
  if (eo && eo.errors.length) return { ok: false, errors: eo.errors };

  return {
    ok: true,
    errors: [],
    totalOilsG,
    oils: oilGrams,
    superfatPct: sf,
    naohG,
    waterG,
    water: { ...water },
    lyeConcentrationPct,
    waterToLyeRatio: waterG / naohG,
    // Raw batch weight before cure: oils + NaOH + water + essential oils.
    // Powders are measured in teaspoons (no reliable density), so they are not included.
    batchWeightG: totalOilsG + naohG + waterG + (eo ? eo.totalG : 0),
    qualities,
    eo,
    warnings: [...warnings, ...(eo ? eo.warnings : [])],
    suggestions: eo ? eo.suggestions : [],
  };
}

/** Returns a copy of a stored recipe scaled to a new total oil weight. Chemistry is recomputed, never scaled. */
export function scaleRecipe(recipe, newTotalOilsG) {
  if (!isNum(newTotalOilsG) || newTotalOilsG <= 0) throw new Error('New batch size must be more than 0 g.');
  return { ...recipe, totalOilsG: newTotalOilsG, oils: recipe.oils.map(r => ({ ...r })), eo: recipe.eo ? { ...recipe.eo, blend: recipe.eo.blend.map(b => ({ ...b })) } : recipe.eo };
}
