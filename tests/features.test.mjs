// Tests for powders/additives and scent-blend recommendations. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADDITIVES, computeAdditives, formatTsp, roundTsp, BASE_SOAP_HEX } from '../js/additives.js';
import { CURATED_BLENDS, recommendBlends, autoBlend, maxShareAt, EO_FAMILY } from '../js/blends.js';
import { computeEOs, LIMITS } from '../js/chem.js';
import { EO_BY_ID, EOS } from '../js/essential-oils.js';

// ---- Additives ----

test('additive table is sane', () => {
  assert.ok(ADDITIVES.length >= 15);
  for (const a of ADDITIVES) {
    assert.ok(a.min > 0 && a.max >= a.min, a.id);
    assert.match(a.hex, /^#[0-9a-f]{6}$/, a.id);
    assert.ok(['oil', 'trace'].includes(a.mix), a.id);
  }
  for (const id of ['spirulina', 'charcoal', 'red-clay']) assert.ok(ADDITIVES.some(a => a.id === id), id);
});

test('teaspoons scale with batch size and round to 1/8', () => {
  const r = computeAdditives(1000, [{ id: 'spirulina', ratePer500: 0.75 }]);
  assert.deepEqual(r.errors, []);
  assert.equal(r.items[0].tsp, 1.5);
  assert.equal(r.items[0].display, '1½ tsp');
  assert.equal(computeAdditives(690, [{ id: 'charcoal', ratePer500: 0.5 }]).items[0].tsp, roundTsp(0.69));
});

test('powder clamped to its max with a warning', () => {
  const r = computeAdditives(500, [{ id: 'charcoal', ratePer500: 3 }]);
  assert.equal(r.items[0].clamped, true);
  assert.equal(r.items[0].tsp, 1);
  assert.ok(r.warnings.some(w => w.code === 'powder-clamped'));
});

test('too much powder overall warns; clays add trace note', () => {
  const r = computeAdditives(500, [{ id: 'red-clay', ratePer500: 3 }, { id: 'kaolin', ratePer500: 3 }, { id: 'cocoa', ratePer500: 2 }]);
  assert.ok(r.warnings.some(w => w.code === 'powder-total'));
  assert.ok(r.warnings.some(w => w.code === 'clay-trace'));
});

test('invalid powder input is refused', () => {
  for (const id of ['nope', 'constructor', '__proto__', 'toString']) {
    assert.ok(computeAdditives(1000, [{ id, ratePer500: 1 }]).errors.length > 0, id);
  }
  assert.ok(computeAdditives(1000, [{ id: 'kaolin', ratePer500: 1 }, { id: 'kaolin', ratePer500: 1 }]).errors.length > 0);
  assert.ok(computeAdditives(1000, [{ id: 'kaolin', ratePer500: 0 }]).errors.length > 0);
  assert.ok(computeAdditives(1000, [{ id: 'kaolin', ratePer500: NaN }]).errors.length > 0);
  assert.ok(computeAdditives(NaN, [{ id: 'kaolin', ratePer500: 1 }]).errors.length > 0);
});

test('formatTsp only shows exact tablespoons', () => {
  assert.equal(formatTsp(0.125), '⅛ tsp');
  assert.equal(formatTsp(0.25), '¼ tsp');
  assert.equal(formatTsp(1.75), '1¾ tsp');
  assert.equal(formatTsp(3), '3 tsp (1 tbsp)');
  assert.equal(formatTsp(4.5), '4½ tsp (1½ tbsp)');
  assert.equal(formatTsp(3.125), '3⅛ tsp');
  assert.equal(formatTsp(0.01), 'a pinch');
});

test('preview colour: base when no colourants, darker with charcoal, speckles for exfoliants', () => {
  assert.equal(computeAdditives(1000, []).previewHex, BASE_SOAP_HEX);
  const lum = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) & 255) + ((n >> 8) & 255) + (n & 255); };
  const dark = computeAdditives(1000, [{ id: 'charcoal', ratePer500: 1 }]).previewHex;
  assert.ok(lum(dark) < lum(BASE_SOAP_HEX) / 2);
  const s = computeAdditives(1000, [{ id: 'poppy-seed', ratePer500: 1 }]);
  assert.equal(s.speckles.length, 1);
});

// ---- Blend recommendations ----

test('every curated blend uses known oils with families', () => {
  for (const bl of CURATED_BLENDS) {
    for (const x of bl.blend) {
      assert.ok(EO_BY_ID[x.id], `${bl.id}: ${x.id}`);
      assert.ok(x.parts > 0);
    }
  }
  for (const e of EOS) assert.ok(EO_FAMILY[e.id], `family for ${e.id}`);
});

test('no curated blend is clamped even at the 5% usage ceiling', () => {
  for (const bl of CURATED_BLENDS) {
    const r = computeEOs(1000, LIMITS.eoUsage.max, bl.blend.map(x => ({ ...x })));
    assert.deepEqual(r.errors, [], bl.id);
    assert.ok(!r.items.some(i => i.clamped), `${bl.id} clamps at 5%`);
  }
});

test('recommendations: ready vs. missing one', () => {
  const { ready, almost } = recommendBlends(['lavender', 'cedarwood', 'rosemary', 'eucalyptus'], 3);
  assert.ok(ready.some(r => r.id === 'lavender-fields'));
  const forest = almost.find(r => r.id === 'forest-walk');
  assert.deepEqual(forest.missing, ['vetiver']);
  assert.ok(ready.every(r => r.missing.length === 0));
});

test('auto blend picks one oil per note without clamping at 5%', () => {
  const auto = autoBlend(['orange-1x', 'lavender', 'patchouli', 'clove-bud']);
  assert.ok(auto);
  const ids = auto.blend.map(x => x.id);
  assert.ok(ids.includes('patchouli') && ids.includes('lavender') && ids.includes('orange-1x'));
  assert.ok(!ids.includes('clove-bud'), 'clove cannot take a 50% middle share');
  const r = computeEOs(1000, 5, auto.blend);
  assert.ok(!r.items.some(i => i.clamped));
  assert.equal(autoBlend(['lavender']), null);
  assert.equal(autoBlend([]), null);
});

test('recommendations ignore bogus owned ids', () => {
  const { ready, almost } = recommendBlends(['constructor', '__proto__', 'nope'], 3);
  assert.equal(ready.length, 0);
  assert.ok(almost.every(r => r.missing.length === 1));
});

test('maxShareAt', () => {
  assert.equal(maxShareAt('lavender', 5), 100);
  assert.equal(maxShareAt('clove-bud', 5), 10);
});

test('powders refuse out-of-limits batches (same limits as lye)', () => {
  assert.ok(computeAdditives(0.1, [{ id: 'kaolin', ratePer500: 1 }]).errors.length > 0);
  assert.ok(computeAdditives(1e9, [{ id: 'kaolin', ratePer500: 1 }]).errors.length > 0);
  assert.deepEqual(computeAdditives(LIMITS.minOilsG, [{ id: 'kaolin', ratePer500: 1 }]).errors, []);
});

test('formatTsp rejects NaN', () => assert.throws(() => formatTsp(NaN)));

test('kaolin suggestion carries no amount (amounts come from computeAdditives)', () => {
  const r = computeEOs(690, 3, [{ id: 'orange-1x', parts: 1 }]);
  const k = r.suggestions.find(s => s.code === 'kaolin');
  assert.ok(k);
  assert.doesNotMatch(k.text, /1\.5|1⅜|1\.38/, 'no batch-specific amount for 690 g');
  assert.match(k.text, /per 500 g/);
});
