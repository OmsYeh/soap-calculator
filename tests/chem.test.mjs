// Acceptance tests for the chemistry engine. Run: node --test tests/
// Expected values marked "SoapCalc live" were produced by running the live calculator at
// https://soapcalc.net/calculator on 2026-12-05 (NaOH, grams, water 38% of oils).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRecipe, computeEOs, naohGrams, waterGrams, round1, oilsFromVolume, moldVolumeMl,
  percentFromGrams, scaleRecipe, kaolinTsp, gToOz, ozToG, NAOH_PER_KOH,
} from '../js/chem.js';
import { OILS } from '../js/oils.js';
import { EOS } from '../js/essential-oils.js';

const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg ?? ''} expected ${expected} ±${tol}, got ${actual}`);

const recipe = (oils, totalOilsG, superfatPct, water = { mode: 'percentOfOils', value: 38 }) =>
  ({ oils: oils.map(([id, pct]) => ({ id, pct })), totalOilsG, superfatPct, water });

// ---- Brief acceptance tests ----

test('1000 g olive, 5% SF → NaOH ≈ 128.5 g (SoapCalc live: 128.70)', () => {
  const r = computeRecipe(recipe([['olive', 100]], 1000, 5));
  assert.equal(r.ok, true);
  near(r.naohG, 128.5, 0.5, 'brief target');
  near(r.naohG, 128.70, 0.01, 'SoapCalc live');
  assert.equal(round1(r.naohG), 128.7);
});

test('1000 g coconut 76, 5% SF → SoapCalc live 174.08 g', () => {
  // The brief lists ≈172.0 g. SoapCalc itself (sap 0.257 KOH × 40/56.1 × 0.95 × 1000)
  // gives 174.08 g, so 172.0 is not reproducible from the mandated source data.
  // We match SoapCalc and do not adjust data to hit 172.0.
  const r = computeRecipe(recipe([['coconut-76', 100]], 1000, 5));
  near(r.naohG, 174.08, 0.01, 'SoapCalc live');
  assert.equal(round1(r.naohG), 174.1);
});

const MIXED = [
  { name: 'R1 olive40/coconut30/palm30, 1000 g, SF5', oils: [['olive', 40], ['coconut-76', 30], ['palm', 30]], w: 1000, sf: 5,
    naoh: 144.14, water: 380.00, q: { hardness: 46, cleansing: 20, conditioning: 51, bubbly: 20, creamy: 25, iodine: 53, ins: 163 } },
  { name: 'R2 six oils, 750 g, SF6', oils: [['olive', 35], ['coconut-76', 25], ['shea', 15], ['castor', 5], ['sweet-almond', 10], ['cocoa', 10]], w: 750, sf: 6,
    naoh: 103.30, water: 285.00, q: { hardness: 39, cleansing: 17, conditioning: 57, bubbly: 21, creamy: 27, iodine: 59, ins: 149 } },
  { name: 'R3 lard50/olive25/coconut20/castor5, 1200 g, SF8', oils: [['lard', 50], ['olive', 25], ['coconut-76', 20], ['castor', 5]], w: 1200, sf: 8,
    naoh: 162.86, water: 456.00, q: { hardness: 41, cleansing: 14, conditioning: 53, bubbly: 18, creamy: 32, iodine: 56, ins: 152 } },
];

for (const m of MIXED) {
  test(`SoapCalc cross-check: ${m.name}`, () => {
    const r = computeRecipe(recipe(m.oils, m.w, m.sf));
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    near(r.naohG, m.naoh, 0.5, 'NaOH within 0.5 g');
    near(r.naohG, m.naoh, 0.01, 'NaOH exact');
    near(r.waterG, m.water, 0.01, 'water');
    for (const [k, v] of Object.entries(m.q)) assert.equal(Math.round(r.qualities[k]), v, k);
  });
}

// ---- Data integrity ----

test('oil table: every oil has a positive SAP and fatty acids ≤ 100%', () => {
  assert.equal(OILS.length, 18);
  for (const o of OILS) {
    assert.ok(o.sapKOH > 0.05 && o.sapKOH < 0.3, o.id);
    const sum = Object.values(o.fattyAcids).reduce((a, b) => a + b, 0);
    assert.ok(sum <= 100, `${o.id} FA sum ${sum}`);
  }
});

test('EO table: maxPct is null or positive, tiers/notes valid', () => {
  for (const e of EOS) {
    assert.ok(e.maxPct === null || e.maxPct > 0, e.id);
    assert.ok(e.maxPct === null || typeof e.maxBasis === 'string', e.id);
    assert.ok(['High', 'Medium', 'Low'].includes(e.tier), e.id);
    assert.ok(['top', 'middle', 'base'].includes(e.note), e.id);
  }
});

test('NaOH constant is SoapCalc 40/56.1', () => near(NAOH_PER_KOH, 0.71301, 0.00001));

// ---- Validation (no lye numbers when inputs are unsafe) ----

test('unknown oil is refused and no NaOH is returned', () => {
  const r = computeRecipe(recipe([['olive', 50], ['mystery', 50]], 1000, 5));
  assert.equal(r.ok, false);
  assert.equal(r.naohG, undefined);
  assert.match(r.errors.join(' '), /no SAP value/);
});

test('percentages must total 100', () => {
  const r = computeRecipe(recipe([['olive', 60], ['coconut-76', 30]], 1000, 5));
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /90%/);
  assert.equal(computeRecipe(recipe([['olive', 66.67], ['coconut-76', 33.33]], 1000, 5)).ok, true);
});

test('superfat outside 0–15 is refused', () => {
  assert.equal(computeRecipe(recipe([['olive', 100]], 1000, 16)).ok, false);
  assert.equal(computeRecipe(recipe([['olive', 100]], 1000, -1)).ok, false);
  assert.equal(computeRecipe(recipe([['olive', 100]], 1000, 0)).ok, true);
  assert.equal(computeRecipe(recipe([['olive', 100]], 1000, 15)).ok, true);
});

test('duplicate oil and zero weight are refused', () => {
  assert.equal(computeRecipe(recipe([['olive', 50], ['olive', 50]], 1000, 5)).ok, false);
  assert.equal(computeRecipe(recipe([['olive', 100]], 0, 5)).ok, false);
  assert.equal(computeRecipe(recipe([['olive', 100]], NaN, 5)).ok, false);
});

test('lye concentration outside 20–40% is refused', () => {
  assert.equal(computeRecipe(recipe([['olive', 100]], 1000, 5, { mode: 'concentration', value: 45 })).ok, false);
  assert.equal(computeRecipe(recipe([['olive', 100]], 1000, 5, { mode: 'ratio', value: 5 })).ok, false);
});

// ---- Water modes ----

test('water modes', () => {
  const lye = naohGrams([{ id: 'olive', grams: 1000 }], 5);
  near(waterGrams('ratio', 2.3, lye, 1000), lye * 2.3, 1e-9);
  near(waterGrams('concentration', 30, lye, 1000), lye * 70 / 30, 1e-9);
  near(waterGrams('percentOfOils', 38, lye, 1000), 380, 1e-9);
  const r = computeRecipe(recipe([['olive', 100]], 1000, 5, { mode: 'concentration', value: 30 }));
  near(r.lyeConcentrationPct, 30, 1e-9);
  const r2 = computeRecipe(recipe([['olive', 100]], 1000, 5, { mode: 'ratio', value: 2.3 }));
  near(r2.waterToLyeRatio, 2.3, 1e-9);
});

// ---- Batch size & units ----

test('mold volume → oils', () => {
  near(oilsFromVolume(1000), 690, 1e-9);
  near(oilsFromVolume(1000, 0.6), 600, 1e-9);
  assert.throws(() => oilsFromVolume(1000, 0.8));
  assert.throws(() => oilsFromVolume(-5));
  near(moldVolumeMl(10, 10, 10, 'cm'), 1000, 1e-9);
  near(moldVolumeMl(1, 1, 1, 'in'), 16.387064, 1e-9);
  assert.throws(() => moldVolumeMl(0, 1, 1, 'cm'));
});

test('unit conversion and rounding', () => {
  near(ozToG(1), 28.349523125, 1e-12);
  near(gToOz(ozToG(12.5)), 12.5, 1e-12);
  assert.equal(round1(128.65), 128.7);
  assert.equal(round1(0.05), 0.1);
  assert.equal(round1(174.0816), 174.1);
});

test('percentFromGrams and scaling', () => {
  const p = percentFromGrams([{ id: 'olive', grams: 300 }, { id: 'coconut-76', grams: 100 }]);
  near(p[0].pct, 75, 1e-9);
  const base = recipe([['olive', 40], ['coconut-76', 30], ['palm', 30]], 1000, 5);
  const scaled = scaleRecipe(base, 1500);
  near(computeRecipe(scaled).naohG, 144.143 * 1.5, 0.01);
  assert.equal(base.totalOilsG, 1000, 'original untouched');
});

// ---- Oil warnings ----

const codes = (r) => r.warnings.map(w => w.code);

test('rule-based oil warnings', () => {
  assert.ok(codes(computeRecipe(recipe([['olive', 65], ['coconut-76', 35]], 1000, 5))).includes('high-lauric'));
  assert.ok(!codes(computeRecipe(recipe([['olive', 70], ['coconut-76', 30]], 1000, 5))).includes('high-lauric'));
  assert.ok(codes(computeRecipe(recipe([['olive', 50], ['coconut-76', 15], ['babassu', 16], ['shea', 19]], 1000, 5))).includes('high-lauric'));
  assert.ok(codes(computeRecipe(recipe([['olive', 88], ['castor', 12]], 1000, 5))).includes('castor'));
  assert.ok(codes(computeRecipe(recipe([['olive', 100]], 1000, 5))).includes('all-soft'));
  assert.ok(!codes(computeRecipe(recipe([['olive', 90], ['shea', 10]], 1000, 5))).includes('all-soft'));
  assert.ok(codes(computeRecipe(recipe([['rice-bran', 60], ['olive', 40]], 1000, 5))).includes('dos'));
});

// ---- Essential oils ----

test('EO grams at default 3%', () => {
  const r = computeEOs(1000, 3, [{ id: 'lavender', parts: 2 }, { id: 'patchouli', parts: 1 }]);
  assert.deepEqual(r.errors, []);
  near(r.items[0].grams, 20, 1e-9);
  near(r.items[1].grams, 10, 1e-9);
  near(r.totalG, 30, 1e-9);
});

test('EO clamped to its max and warned', () => {
  const r = computeEOs(1000, 3, [{ id: 'clove-bud', parts: 1 }, { id: 'lavender', parts: 1 }]);
  const clove = r.items.find(i => i.id === 'clove-bud');
  assert.equal(clove.clamped, true);
  near(clove.pct, 0.5, 1e-12);
  near(clove.grams, 5, 1e-9);
  assert.ok(r.warnings.some(w => w.code === 'eo-clamped'));
  assert.ok(r.warnings.some(w => w.code === 'eo-accelerates'));
  assert.ok(r.totalPct <= 3);
});

test('EO usage outside 0.5–5% is refused', () => {
  assert.ok(computeEOs(1000, 6, [{ id: 'lavender', parts: 1 }]).errors.length > 0);
  assert.ok(computeEOs(1000, 0.4, [{ id: 'lavender', parts: 1 }]).errors.length > 0);
});

test('citrus-heavy blend suggests anchor + kaolin, tier is Low', () => {
  const r = computeEOs(1000, 3, [{ id: 'orange-1x', parts: 3 }, { id: 'lavender', parts: 1 }], ['vetiver', 'lavender', 'orange-1x']);
  assert.equal(r.tier, 'Low');
  const anchor = r.suggestions.find(s => s.code === 'anchor');
  assert.deepEqual(anchor.anchorIds, ['vetiver']);
  assert.ok(r.suggestions.some(s => s.code === 'kaolin'));
  assert.equal(kaolinTsp(1000), 2);
  assert.equal(kaolinTsp(690), 1.5);
});

test('EO blend tier', () => {
  assert.equal(computeEOs(1000, 3, [{ id: 'patchouli', parts: 1 }]).tier, 'High');
  assert.equal(computeEOs(1000, 3, [{ id: 'lavender', parts: 1 }]).tier, 'Medium');
});

test('recipe with EO includes EO block; invalid EO blocks whole recipe', () => {
  const ok = computeRecipe({ ...recipe([['olive', 100]], 1000, 5), eo: { usagePct: 3, blend: [{ id: 'lavender', parts: 1 }] } });
  near(ok.eo.totalG, 30, 1e-9);
  const bad = computeRecipe({ ...recipe([['olive', 100]], 1000, 5), eo: { usagePct: 9, blend: [{ id: 'lavender', parts: 1 }] } });
  assert.equal(bad.ok, false);
});

// ---- Regression tests from code review ----

test('concentration >= 100 returns ok:false instead of throwing', () => {
  for (const value of [100, 150]) {
    const r = computeRecipe(recipe([['olive', 100]], 1000, 5, { mode: 'concentration', value }));
    assert.equal(r.ok, false);
    assert.equal(r.naohG, undefined);
  }
});

test('prototype keys are never valid oil or EO ids', () => {
  for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    assert.equal(computeRecipe(recipe([[id, 100]], 1000, 5)).ok, false, `oil ${id}`);
    assert.ok(computeEOs(1000, 3, [{ id, parts: 1 }]).errors.length > 0, `eo ${id}`);
    const r = computeRecipe({ ...recipe([['olive', 100]], 1000, 5), eo: { usagePct: 3, blend: [{ id, parts: 1 }] } });
    assert.equal(r.ok, false, `recipe eo ${id}`);
  }
});

test('duplicate EO ids are refused (cannot double a capped oil)', () => {
  const r = computeEOs(1000, 5, [{ id: 'cinnamon-bark', parts: 1 }, { id: 'cinnamon-bark', parts: 1 }]);
  assert.ok(r.errors.some(e => /twice/.test(e)));
  assert.equal(r.items.length, 0);
});

test('NaN / non-numeric / negative inputs are refused', () => {
  assert.equal(computeRecipe(recipe([['olive', 100]], 1e-320, 5, { mode: 'ratio', value: 2.3 })).ok, false);
  assert.equal(computeRecipe(recipe([['olive', 100]], 1000, NaN)).ok, false);
  assert.equal(computeRecipe(recipe([['olive', 100]], 1000, '5')).ok, false);
  assert.equal(computeRecipe(recipe([['olive', 100]], Infinity, 5)).ok, false);
  assert.equal(computeRecipe(recipe([['olive', 110], ['coconut-76', -10]], 1000, 5)).ok, false);
  assert.equal(computeRecipe(recipe([['olive', '100']], 1000, 5)).ok, false);
  assert.equal(computeRecipe(recipe([['olive', 100]], 1000, 5, { mode: 'ratio', value: NaN })).ok, false);
  assert.equal(computeRecipe(null).ok, false);
});

test('batch-size sanity cap and large-batch warning', () => {
  assert.equal(computeRecipe(recipe([['olive', 100]], 60000, 5)).ok, false);
  assert.ok(codes(computeRecipe(recipe([['olive', 100]], 8000, 5))).includes('large-batch'));
});

test('kaolin minimum 1/4 tsp', () => {
  assert.equal(kaolinTsp(50), 0.25);
});

test('anchor already present: no re-suggestion of owned anchors', () => {
  const r = computeEOs(1000, 3, [{ id: 'orange-1x', parts: 3 }, { id: 'vetiver', parts: 1 }], ['vetiver', 'patchouli']);
  const a = r.suggestions.find(s => s.code === 'anchor');
  assert.deepEqual(a.anchorIds, []);
  assert.match(a.text, /already has a base-note anchor/);
});

test('batch weight = oils + NaOH + water + EOs (SoapCalc live: 1524.64 g incl. 0.5 g fragrance)', () => {
  // SoapCalc R1 (olive40/coconut30/palm30, 1000 g, SF5, water 38%) showed
  // "Soap weight before CP cure" 1524.64 g including its default 0.5 g fragrance → 1524.14 g without.
  const r = computeRecipe(recipe([['olive', 40], ['coconut-76', 30], ['palm', 30]], 1000, 5));
  near(r.batchWeightG, 1524.14, 0.01);
  const withEo = computeRecipe({ ...recipe([['olive', 40], ['coconut-76', 30], ['palm', 30]], 1000, 5), eo: { usagePct: 3, blend: [{ id: 'lavender', parts: 1 }] } });
  near(withEo.batchWeightG, 1524.14 + 30, 0.01);
  assert.equal(computeRecipe(recipe([['olive', 60]], 1000, 5)).batchWeightG, undefined);
});
