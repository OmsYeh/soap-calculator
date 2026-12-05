// Tests for the pure helpers behind "Design for me" (no DOM). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeOwnedOils, toggleOwned, lockValue, pruneLocks, buildDesignInput, mapDesignRows, activeGoal, readText, valueText, unreachableText } from '../js/ui/design.js';
import { getOwnedOils, setOwnedOils } from '../js/storage.js';
import { designOils, GOALS, DESIGN_KEYS } from '../js/optimizer.js';
import { computeRecipe } from '../js/chem.js';

test('owned oils: unknown, duplicate and non-string ids are dropped', () => {
  assert.deepEqual(sanitizeOwnedOils(['olive', 'olive', 'nope', 3, '__proto__', 'palm']), ['olive', 'palm']);
  assert.deepEqual(sanitizeOwnedOils('olive'), []);
  assert.deepEqual(sanitizeOwnedOils(null), []);
});

test('owned oils storage helpers validate (in-memory when localStorage is missing)', () => {
  setOwnedOils(['olive', 'bogus', 'castor', 'olive']);
  assert.deepEqual(getOwnedOils(), ['olive', 'castor']);
});

test('toggleOwned adds, removes and ignores unknown ids', () => {
  assert.deepEqual(toggleOwned(['olive'], 'palm'), ['olive', 'palm']);
  assert.deepEqual(toggleOwned(['olive', 'palm'], 'olive'), ['palm']);
  assert.deepEqual(toggleOwned(['olive'], 'nope'), ['olive']);
});

test('lockValue rounds to whole numbers and rejects junk', () => {
  assert.equal(lockValue(40.4), 40);
  assert.equal(lockValue(40.5), 41);
  assert.equal(lockValue(150), 100);
  for (const bad of [0, 0.4, -5, NaN, Infinity, '40', null, undefined]) assert.equal(lockValue(bad), null);
});

test('pruneLocks drops locks for oils not owned', () => {
  assert.deepEqual(pruneLocks({ olive: 40, palm: 20 }, ['olive']), { olive: 40 });
});

test('buildDesignInput: weights 0 for "don\'t care", locks pruned, targets copied', () => {
  const t = { ...GOALS.hard.targets };
  const inp = buildDesignInput({ owned: ['olive', 'palm', 'x'], targets: t, dontCare: { bubbly: true }, locks: { olive: 50, castor: 5 } });
  assert.deepEqual(inp.oilIds, ['olive', 'palm']);
  assert.deepEqual(inp.locks, { olive: 50 });
  assert.equal(inp.weights.bubbly, 0);
  assert.equal(inp.weights.hardness, 1);
  assert.notEqual(inp.targets, t);
  assert.deepEqual(inp.targets, t);
});

test('mapDesignRows keeps existing order, appends new oils by size, values are the percentages', () => {
  const prev = [{ id: 'olive', val: 40 }, { id: 'coconut-76', val: 30 }, { id: 'palm', val: 30 }];
  const rows = mapDesignRows(prev, [{ id: 'shea', pct: 10 }, { id: 'palm', pct: 40 }, { id: 'olive', pct: 50 }]);
  assert.deepEqual(rows, [{ id: 'olive', val: 50 }, { id: 'palm', val: 40 }, { id: 'shea', val: 10 }]);
});

test('activeGoal finds a matching goal or null for custom', () => {
  assert.equal(activeGoal({ ...GOALS.bubbly.targets }), 'bubbly');
  assert.equal(activeGoal({ ...GOALS.bubbly.targets, bubbly: 41 }), null);
});

test('texts', () => {
  assert.equal(readText(42, 41.4), 'Target 42 \u00b7 You get 41');
  assert.equal(valueText('hardness', 42, 41.4), 'Hardness target 42, recipe gives 41');
  assert.match(unreachableText(36.2, 52), /you get 36, wanted 52/);
});

test('end to end: designed percentages feed computeRecipe, which stays valid', () => {
  const inp = buildDesignInput({ owned: ['olive', 'coconut-76', 'palm', 'shea', 'castor', 'sweet-almond', 'cocoa'], targets: GOALS.hard.targets });
  const res = designOils(inp);
  assert.equal(res.ok, true);
  const rows = mapDesignRows([], res.oils);
  assert.equal(rows.reduce((s, r) => s + r.val, 0), 100);
  const r = computeRecipe({ name: 't', totalOilsG: 1000, oils: rows.map(x => ({ id: x.id, pct: x.val })), superfatPct: 5, water: { mode: 'percentOfOils', value: 33 }, eo: null });
  assert.equal(r.ok, true);
  assert.ok(res.qualities.hardness >= 48);
  for (const k of DESIGN_KEYS) assert.ok(Number.isFinite(res.qualities[k]));
});

test('a failing design reports errors and no oils', () => {
  const res = designOils(buildDesignInput({ owned: ['castor', 'cocoa'], targets: GOALS.balanced.targets }));
  assert.equal(res.ok, false);
  assert.ok(res.errors.length > 0);
});

test('parseLockInput rounds valid whole percents and rejects junk', async () => {
  const { parseLockInput, LOCK_INPUT_ERROR } = await import('../js/ui/design.js');
  assert.deepEqual(parseLockInput('33.5'), { ok: true, value: 34 });
  assert.deepEqual(parseLockInput(' 40 '), { ok: true, value: 40 });
  assert.deepEqual(parseLockInput('1'), { ok: true, value: 1 });
  assert.deepEqual(parseLockInput('100'), { ok: true, value: 100 });
  assert.deepEqual(parseLockInput('99.6'), { ok: true, value: 100 });
  for (const bad of ['', '  ', 'abc', '0', '0.9', '-5', '100.5', '101', 'NaN', 'Infinity', null, undefined, 40]) {
    assert.deepEqual(parseLockInput(bad), { ok: false, error: LOCK_INPUT_ERROR }, String(bad));
  }
});

test('buildDesignInput passes the suggest option (default true)', () => {
  const base = { owned: ['olive'], targets: GOALS.balanced.targets };
  assert.equal(buildDesignInput(base).suggest, true);
  assert.equal(buildDesignInput({ ...base, suggest: false }).suggest, false);
});
