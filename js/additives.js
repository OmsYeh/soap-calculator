// Natural powders for colour, texture and exfoliation in cold-process soap.
//
// Powders do not react with lye and do not change the NaOH or water amounts. Amounts are in
// level teaspoons, scaled to the batch: tsp = rate (tsp per 500 g oils) × oils_g / 500.
// We use teaspoons, not grams, because powder density varies a lot by product and grinding
// and a guessed density would make a fake-precise gram figure.
//
// SOURCE / BASIS: min–max are typical starting ranges used by cold-process soapmakers
// (community practice; supplier guidance commonly quoted per pound of oils, rescaled here to
// per 500 g). They are starting points for colour/texture, not safety limits. `max` is where
// typical problems begin (grey lather, scratchy bars, crumbly or dry soap, staining), so the
// tool clamps to it and warns.
//
// hex: approximate colour of the cured bar at the middle of the range, for the preview only.
// strength: how strongly the powder tints relative to others (preview only).
// mix: 'oil' = disperse in a little of the measured liquid oil before adding (avoids clumps
//      and speckles); 'trace' = stir in dry at light trace (exfoliants, meant to stay visible).

export const ADDITIVES = Object.freeze([
  // Clays
  a('kaolin',        'Kaolin (white) clay',   'clay',      ['texture'],       1,    3,   '#f1ece2', 0.2, 'oil',   'Silky slip, helps anchor scent, slightly lighter bar. Absorbs liquid, so trace can come a little faster.'),
  a('rose-clay',     'Rose clay',             'clay',      ['color', 'texture'], 1, 3,   '#d89a94', 0.7, 'oil',   'Soft dusty pink. Absorbs liquid, so trace can come a little faster.'),
  a('red-clay',      'Red Moroccan clay',     'clay',      ['color', 'texture'], 1, 3,   '#a4503a', 0.9, 'oil',   'Warm rust red to brick. Absorbs liquid, so trace can come a little faster.'),
  a('french-green',  'French green clay',     'clay',      ['color', 'texture'], 1, 3,   '#8f9f72', 0.7, 'oil',   'Muted sage green. Absorbs liquid, so trace can come a little faster.'),
  a('rhassoul',      'Rhassoul clay',         'clay',      ['color', 'texture'], 1, 3,   '#9a7b62', 0.6, 'oil',   'Warm tan-brown, creamy slip.'),
  a('bentonite',     'Bentonite clay',        'clay',      ['texture'],       1,    2,   '#cfc8b4', 0.3, 'oil',   'Adds slip; swells with water, so stay at the low end.'),
  // Plant and mineral colourants
  a('spirulina',     'Spirulina powder',      'botanical', ['color'],         0.5,  1,   '#5f8a4a', 1.0, 'oil',   'Bright to sage green that fades over months, faster in light. Store bars out of the sun.'),
  a('nettle',        'Nettle leaf powder',    'botanical', ['color'],         0.5,  1,   '#7d8a4e', 0.7, 'oil',   'Olive green; may speckle and fade toward khaki.'),
  a('charcoal',      'Activated charcoal',    'mineral',   ['color'],         0.25, 1,   '#3a3a3c', 1.6, 'oil',   'Grey to black. More than about 1 tsp per 500 g oils can give grey lather and stain washcloths.'),
  a('indigo',        'Indigo powder',         'botanical', ['color'],         0.125, 0.5, '#3f5f8f', 2.0, 'oil',  'Blue to denim. Very strong: start tiny. High amounts can tint lather.'),
  a('madder',        'Madder root powder',    'botanical', ['color'],         0.5,  2,   '#b86a73', 0.9, 'oil',   'Pink to mauve-red. Infused or well dispersed in oil gives even colour; added dry it speckles.'),
  a('alkanet',       'Alkanet root powder',   'botanical', ['color'],         0.5,  1,   '#7a5c86', 0.9, 'oil',   'Purple to grey-purple; the final shade depends on the batch and can drift toward blue-grey.'),
  a('annatto',       'Annatto seed powder',   'botanical', ['color'],         0.25, 1,   '#e09a3b', 1.2, 'oil',   'Yellow-orange. Can speckle if not well dispersed.'),
  a('turmeric',      'Turmeric powder',       'botanical', ['color'],         0.25, 1,   '#d89a2b', 1.2, 'oil',   'Golden yellow to orange. Higher amounts speckle and can stain washcloths.'),
  a('paprika',       'Paprika powder',        'botanical', ['color'],         0.25, 1,   '#d07a4f', 1.0, 'oil',   'Peach to orange; speckles at higher amounts.'),
  a('cocoa',         'Cocoa powder',          'botanical', ['color'],         1,    3,   '#7a5236', 1.0, 'oil',   'Tan to chocolate brown. High amounts give brown lather.'),
  a('beetroot',      'Beetroot powder',       'botanical', ['color'],         0.5,  1,   '#b98a72', 0.6, 'oil',   'Usually turns tan or brownish in cold process, not pink. Use for warm neutrals only.'),
  // Texture and exfoliants
  a('oatmeal',       'Colloidal oatmeal',     'botanical', ['texture'],       1,    3,   '#e6dcc6', 0.2, 'oil',   'Gentle, creamy feel; slightly beige.'),
  a('poppy-seed',    'Poppy seeds',           'exfoliant', ['exfoliant'],     1,    2,   '#2f3340', 0.0, 'trace', 'Mild scrub with dark speckles. Stir in at light trace so they stay suspended.'),
  a('coffee',        'Coffee grounds (dried)', 'exfoliant', ['exfoliant', 'color'], 1, 3, '#5b3f2c', 0.4, 'trace', 'Medium scrub, brown speckles. Use used, fully dried grounds; stir in at light trace.'),
]);

function a(id, name, group, roles, min, max, hex, strength, mix, note) {
  return Object.freeze({ id, name, group, roles: Object.freeze(roles), min, max, hex, strength, mix, note });
}

import { LIMITS } from './chem.js';

// Null-prototype map so ids like "constructor" or "__proto__" never resolve to anything.
export const ADDITIVE_BY_ID = Object.freeze(Object.assign(Object.create(null), Object.fromEntries(ADDITIVES.map(x => [x.id, x]))));

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const byId = (id) => (typeof id === 'string' && Object.hasOwn(ADDITIVE_BY_ID, id) ? ADDITIVE_BY_ID[id] : undefined);

/** Above this many tsp per 500 g of all powders together, bars can turn dry or crumbly. */
export const TOTAL_POWDER_WARN_PER500 = 6;
export const BASE_SOAP_HEX = '#f3ead8';

/** Round teaspoons to the nearest 1/8. */
export const roundTsp = (t) => Math.round(t * 8) / 8;

const FRACTIONS = { 0: '', 1: '⅛', 2: '¼', 3: '⅜', 4: '½', 5: '⅝', 6: '¾', 7: '⅞' };
/** "1¾ tsp", "⅛ tsp", "4½ tsp (1½ tbsp)". Input is rounded to 1/8 first. */
export function formatTsp(t) {
  if (!Number.isFinite(t)) throw new Error('formatTsp: not a number');
  const eighths = Math.round(t * 8);
  if (eighths <= 0) return 'a pinch';
  const whole = Math.floor(eighths / 8), frac = FRACTIONS[eighths % 8];
  const tsp = `${whole || ''}${frac}` || '0';
  // Show tablespoons only when the conversion is exact in quarter-tablespoons (¾ tsp = 6/8 tsp).
  if (eighths >= 24 && eighths % 6 === 0) {
    const quarters = eighths / 6; // quarter-tablespoons
    const tw = Math.floor(quarters / 4), tf = FRACTIONS[(quarters % 4) * 2];
    return `${tsp} tsp (${tw || ''}${tf} tbsp)`;
  }
  return `${tsp} tsp`;
}

/**
 * selections: [{id, ratePer500}] — chosen rate in tsp per 500 g oils.
 * Returns items with scaled teaspoons, clamps to each powder's max, warnings and a preview colour.
 */
export function computeAdditives(totalOilsG, selections) {
  const errors = [], warnings = [];
  if (!Array.isArray(selections) || selections.length === 0) return { errors, warnings, items: [], previewHex: BASE_SOAP_HEX, speckles: [] };
  if (!isNum(totalOilsG) || totalOilsG < LIMITS.minOilsG || totalOilsG > LIMITS.maxOilsG) {
    errors.push(`Total oil weight must be between ${LIMITS.minOilsG} g and ${LIMITS.maxOilsG / 1000} kg.`);
  }
  const seen = new Set();
  for (const s of selections) {
    const ad = byId(s?.id);
    if (!ad) { errors.push(`Unknown powder "${s?.id}".`); continue; }
    if (seen.has(ad.id)) errors.push(`${ad.name} is listed twice.`);
    seen.add(ad.id);
    if (!isNum(s.ratePer500) || s.ratePer500 <= 0) errors.push(`${ad.name}: amount must be more than 0.`);
  }
  if (errors.length) return { errors, warnings, items: [], previewHex: BASE_SOAP_HEX, speckles: [] };

  let totalPer500 = 0;
  const items = selections.map(s => {
    const ad = byId(s.id);
    let rate = s.ratePer500, clamped = false;
    if (rate > ad.max) { rate = ad.max; clamped = true; }
    if (clamped) warnings.push({ code: 'powder-clamped', level: 'warn', text: `${ad.name} reduced to its maximum of ${formatTsp(ad.max)} per 500 g oils. ${ad.note}` });
    totalPer500 += rate;
    const tsp = roundTsp(rate * totalOilsG / 500);
    return { id: ad.id, name: ad.name, group: ad.group, roles: ad.roles, mix: ad.mix, note: ad.note, hex: ad.hex,
      ratePer500: rate, requestedPer500: s.ratePer500, clamped, belowMin: rate < ad.min, tsp, display: formatTsp(tsp) };
  });
  if (totalPer500 > TOTAL_POWDER_WARN_PER500) warnings.push({ code: 'powder-total', level: 'warn', text: `Powders total ${formatTsp(totalPer500)} per 500 g oils. That much powder can make bars dry, scratchy or crumbly and can speed up trace.` });
  if (items.some(i => i.group === 'clay')) warnings.push({ code: 'clay-trace', level: 'info', text: 'Clays absorb liquid and can speed up trace a little: disperse them well and pour at light trace.' });

  const { hex, speckles } = previewColour(items);
  return { errors, warnings, items, previewHex: hex, speckles };
}

// ---- Preview colour (illustration only, never used for amounts) ----

function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbToHex(c) { return '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join(''); }

function previewColour(items) {
  const base = hexToRgb(BASE_SOAP_HEX);
  let wSum = 0; const acc = [0, 0, 0];
  for (const i of items) {
    const ad = ADDITIVE_BY_ID[i.id];
    if (ad.strength <= 0) continue;
    const mid = (ad.min + ad.max) / 2;
    const w = ad.strength * Math.min(1.5, i.ratePer500 / mid);
    const c = hexToRgb(ad.hex);
    for (let k = 0; k < 3; k++) acc[k] += c[k] * w;
    wSum += w;
  }
  const speckles = items.filter(i => i.mix === 'trace').map(i => ({ id: i.id, hex: i.hex, density: Math.min(1, i.ratePer500 / ADDITIVE_BY_ID[i.id].max) }));
  if (wSum === 0) return { hex: BASE_SOAP_HEX, speckles };
  const mix = acc.map(v => v / wSum);
  const t = Math.min(0.92, 0.55 + 0.25 * Math.min(1, wSum / 1.5)); // how far from base toward the mix
  return { hex: rgbToHex(base.map((b, k) => b + (mix[k] - b) * t)), speckles };
}
