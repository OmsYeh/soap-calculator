// Tests for UI-adjacent logic that needs no DOM: recipe sanitising and instruction building. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeRecipe } from '../js/storage.js';
import { buildInstructions } from '../js/instructions.js';
import { computeRecipe } from '../js/chem.js';
import { computeAdditives, ADDITIVE_BY_ID } from '../js/additives.js';

const base = () => ({
  name: 'T', totalOilsG: 1000, superfatPct: 5,
  oils: [{ id: 'olive', pct: 40 }, { id: 'coconut-76', pct: 30 }, { id: 'palm', pct: 30 }],
  water: { mode: 'percentOfOils', value: 33 },
  eo: null,
});
const withAdd = (additives) => sanitizeRecipe({ ...base(), additives });

test('old recipes without additives load with an empty list', () => {
  const s = sanitizeRecipe(base());
  assert.equal(s.ok, true);
  assert.deepEqual(s.recipe.additives, []);
});

test('unknown and prototype-ish powder ids are rejected', () => {
  for (const id of ['nope', '__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
    const s = withAdd([{ id, ratePer500: 1 }]);
    assert.equal(s.ok, false, id);
    assert.match(s.error, /unknown powder/);
  }
});

test('invalid powder rates are rejected', () => {
  for (const r of [-1, 0, NaN, Infinity, '1', null]) assert.equal(withAdd([{ id: 'kaolin', ratePer500: r }]).ok, false, String(r));
});

test('duplicate powders keep the first and drop the rest', () => {
  const s = withAdd([{ id: 'kaolin', ratePer500: 1 }, { id: 'kaolin', ratePer500: 2 }]);
  assert.equal(s.ok, true);
  assert.deepEqual(s.recipe.additives, [{ id: 'kaolin', ratePer500: 1 }]);
});

test('powder rates above the max are clamped to it', () => {
  const s = withAdd([{ id: 'indigo', ratePer500: 99 }]);
  assert.equal(s.ok, true);
  assert.equal(s.recipe.additives[0].ratePer500, ADDITIVE_BY_ID.indigo.max);
});

// ---- instructions ----
const recipe = computeRecipe({ ...base() });
const fmt = (g) => `${g.toFixed(1)} g`;
const text = (steps) => steps.map(s => `${s.title}\n${s.text}`).join('\n');
const count = (hay, needle) => hay.split(needle).length - 1;

test('recipe computes for the fixture', () => assert.equal(recipe.ok, true));

test('instructions with powders keep every safety line', () => {
  const add = computeAdditives(1000, [{ id: 'kaolin', ratePer500: 1 }]);
  const t = text(buildInstructions(recipe, fmt, fmt, add));
  assert.match(t, /ALWAYS add lye to water/);
  assert.match(t, /never aluminum/);
  assert.match(t, /vinegar/i);
  assert.match(t, /35-45/);
  assert.match(t, /zap/i);
});

test('each powder display amount appears; kaolin appears exactly once', () => {
  const add = computeAdditives(1000, [{ id: 'kaolin', ratePer500: 1 }, { id: 'spirulina', ratePer500: 0.75 }, { id: 'poppy-seed', ratePer500: 1.5 }]);
  assert.deepEqual(add.errors, []);
  const t = text(buildInstructions(recipe, fmt, fmt, add));
  for (const it of add.items) assert.ok(t.includes(`${it.name} ${it.display}`), it.id);
  assert.equal(count(t, ADDITIVE_BY_ID.kaolin.name), 1);
  assert.match(t, /1 tbsp of the measured oils \(melted, if your oils are all solid\) per tsp of powder/);
});

test('"a pinch" amounts read gracefully', () => {
  const pinch = { errors: [], warnings: [], items: [{ id: 'indigo', name: 'Indigo powder', mix: 'oil', display: 'a pinch' }] };
  const t = text(buildInstructions(recipe, fmt, fmt, pinch));
  assert.match(t, /Indigo powder: a pinch/);
  assert.doesNotMatch(t, /per tsp of powder/);
});

test('invalid powders produce a "Powders skipped" note and no powder amounts', () => {
  const add = computeAdditives(1000, [{ id: 'kaolin', ratePer500: -1 }]);
  assert.ok(add.errors.length);
  const t = text(buildInstructions(recipe, fmt, fmt, add));
  assert.match(t, /Powders skipped: fix the powder errors in step 5/);
  assert.equal(count(t, ADDITIVE_BY_ID.kaolin.name), 0);
  const ok = text(buildInstructions(recipe, fmt, fmt, computeAdditives(1000, [])));
  assert.doesNotMatch(ok, /Powders skipped/);
});
