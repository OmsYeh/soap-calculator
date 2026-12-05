// Tests for the oil-ratio designer. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { designOils, GOALS, OIL_CAPS, DESIGN_KEYS } from '../js/optimizer.js';
import { computeRecipe, computeQualities } from '../js/chem.js';
import { HIGH_LAURIC } from '../js/oils.js';

const HAVE = ['olive', 'coconut-76', 'palm', 'shea', 'castor', 'sweet-almond', 'cocoa'];
const total = (r) => r.oils.reduce((s, o) => s + o.pct, 0);

test('every goal gives whole percentages summing to 100 within caps', () => {
  for (const [name, g] of Object.entries(GOALS)) {
    const r = designOils({ oilIds: HAVE, targets: g.targets });
    assert.equal(r.ok, true, name);
    assert.equal(total(r), 100, name);
    for (const o of r.oils) {
      assert.ok(Number.isInteger(o.pct) && o.pct > 0, `${name} ${o.id}`);
      assert.ok(o.pct <= (OIL_CAPS[o.id] ?? 100), `${name} ${o.id} cap`);
    }
    const lauric = r.oils.filter(o => HIGH_LAURIC.includes(o.id)).reduce((s, o) => s + o.pct, 0);
    assert.ok(lauric <= 31, `${name} lauric ${lauric}`);
  }
});

test('results are valid recipes for the lye engine', () => {
  const r = designOils({ oilIds: HAVE, targets: GOALS.balanced.targets });
  const rec = computeRecipe({ oils: r.oils.map(o => ({ id: o.id, pct: o.pct })), totalOilsG: 1000, superfatPct: 5, water: { mode: 'percentOfOils', value: 38 } });
  assert.equal(rec.ok, true);
});

test('reported qualities are the engine qualities of the rounded recipe', () => {
  const r = designOils({ oilIds: HAVE, targets: GOALS.creamy.targets });
  const q = computeQualities(r.oils.map(o => ({ id: o.id, pct: o.pct })));
  for (const k of DESIGN_KEYS) assert.equal(r.qualities[k], q[k]);
});

test('balanced goal lands near its targets with a rich oil set', () => {
  const r = designOils({ oilIds: HAVE, targets: GOALS.balanced.targets });
  for (const k of DESIGN_KEYS) assert.ok(Math.abs(r.gaps[k]) <= 4, `${k} gap ${r.gaps[k]}`);
  assert.deepEqual(r.unreachable, []);
});

test('moving the hardness slider up makes a harder bar', () => {
  const soft = designOils({ oilIds: HAVE, targets: { ...GOALS.balanced.targets, hardness: 35 } });
  const hard = designOils({ oilIds: HAVE, targets: { ...GOALS.balanced.targets, hardness: 50 } });
  assert.ok(hard.qualities.hardness > soft.qualities.hardness + 5);
});

test('moving the bubbly slider up makes a bubblier bar', () => {
  const lo = designOils({ oilIds: HAVE, targets: { ...GOALS.balanced.targets, bubbly: 15 } });
  const hi = designOils({ oilIds: HAVE, targets: { ...GOALS.balanced.targets, bubbly: 40 } });
  assert.ok(hi.qualities.bubbly > lo.qualities.bubbly + 3);
});

test('deterministic: same input → same output', () => {
  const a = designOils({ oilIds: HAVE, targets: GOALS.hard.targets });
  const b = designOils({ oilIds: HAVE, targets: GOALS.hard.targets });
  assert.deepEqual(a, b);
});

test('locks are respected', () => {
  const r = designOils({ oilIds: HAVE, targets: GOALS.balanced.targets, locks: { olive: 50 } });
  assert.equal(r.oils.find(o => o.id === 'olive').pct, 50);
  assert.equal(r.oils.find(o => o.id === 'olive').locked, true);
  assert.equal(total(r), 100);
});

test('unreachable targets suggest oils that actually help', () => {
  const r = designOils({ oilIds: ['olive', 'coconut-76'], targets: GOALS.hard.targets });
  const h = r.unreachable.find(u => u.key === 'hardness');
  assert.ok(h && h.direction === 'higher');
  assert.ok(h.suggestions.length > 0);
  assert.ok(!h.suggestions.some(id => HIGH_LAURIC.includes(id)), 'lauric group is already full');
});

test('invalid input is refused', () => {
  const t = GOALS.balanced.targets;
  assert.equal(designOils({ oilIds: [], targets: t }).ok, false);
  for (const id of ['nope', 'constructor', '__proto__']) assert.equal(designOils({ oilIds: ['olive', id], targets: t }).ok, false, id);
  assert.equal(designOils({ oilIds: ['olive'], targets: { ...t, hardness: NaN } }).ok, false);
  assert.equal(designOils({ oilIds: ['olive'], targets: { ...t, bubbly: 150 } }).ok, false);
  assert.equal(designOils({ oilIds: HAVE, targets: t, locks: { olive: 60, shea: 50 } }).ok, false);
  assert.equal(designOils({ oilIds: HAVE, targets: t, locks: { olive: 40.5 } }).ok, false);
  assert.equal(designOils({ oilIds: HAVE, targets: t, locks: { lard: 20 } }).ok, false);
  assert.equal(designOils(null).ok, false);
});

test('oils that cannot reach 100% within their limits are refused with advice', () => {
  const r = designOils({ oilIds: ['castor', 'cocoa'], targets: GOALS.balanced.targets });
  assert.equal(r.ok, false);
  assert.match(r.errors[0], /olive/);
});

test('single oil is fine (100%)', () => {
  const r = designOils({ oilIds: ['olive'], targets: GOALS.gentle.targets });
  assert.deepEqual(r.oils.map(o => [o.id, o.pct]), [['olive', 100]]);
});

test('fast enough for live sliders', () => {
  const t0 = performance.now();
  for (let i = 0; i < 5; i++) designOils({ oilIds: HAVE, targets: { ...GOALS.bubbly.targets, hardness: 40 + i } });
  assert.ok((performance.now() - t0) / 5 < 150, 'average under 150 ms');
});

test('lauric group stays at or under 30% after rounding (owned coconut + palm kernel)', () => {
  const r = designOils({
    oilIds: ['coconut-76', 'palm-kernel', 'olive', 'lard', 'shea'],
    targets: { hardness: 15, cleansing: 67, conditioning: 25, bubbly: 68, creamy: 91 },
  });
  assert.equal(r.ok, true);
  assert.equal(total(r), 100);
  const lauric = r.oils.filter(o => HIGH_LAURIC.includes(o.id)).reduce((s, o) => s + o.pct, 0);
  assert.ok(lauric <= 30, `lauric ${lauric}`);
  for (const o of r.oils) assert.ok(o.pct <= (OIL_CAPS[o.id] ?? 100), o.id);
  const q = computeQualities(r.oils.map(o => ({ id: o.id, pct: o.pct })));
  for (const k of DESIGN_KEYS) assert.equal(r.qualities[k], q[k]);
});

test('all "don\'t care" (weights 0) still returns a valid 100% recipe', () => {
  const weights = Object.fromEntries(DESIGN_KEYS.map(k => [k, 0]));
  const r = designOils({ oilIds: HAVE, targets: GOALS.balanced.targets, weights });
  assert.equal(r.ok, true);
  assert.equal(total(r), 100);
});

test('suggest:false skips the search but still lists unreachable targets', () => {
  const input = { oilIds: ['olive'], targets: GOALS.hard.targets };
  const a = designOils({ ...input, suggest: false });
  const b = designOils(input);
  assert.equal(a.ok, true);
  assert.deepEqual(a.unreachable.map(u => u.key), b.unreachable.map(u => u.key));
  assert.ok(a.unreachable.length > 0);
  assert.ok(a.unreachable.every(u => u.suggestions.length === 0));
});
