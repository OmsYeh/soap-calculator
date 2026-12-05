// Base-oil data table. SAFETY-CRITICAL: lye amounts are computed only from these values.
//
// SOURCE: SoapCalc (https://soapcalc.net), oil database embedded in the live calculator
// (bundle _next/static/chunks/694-a7684a4a8f980124.js, the same data shown at
// https://soapcalc.net/oil-list). Values copied verbatim on 2026-12-05.
//   - `sapKOH` is SoapCalc's KOH SAP value (g KOH per g oil). SoapCalc derives NaOH as
//     sapKOH * 40/56.1 (see NAOH_PER_KOH in chem.js); we do exactly the same, so results
//     match SoapCalc. `soapcalcName` / `soapcalcId` identify the source row.
//   - Fatty acids are % of the oil's fatty-acid profile, as published.
//   - Iodine and INS are SoapCalc's per-oil values.
// Do NOT edit numbers here without a cited source. An oil without a SAP value must not be
// added: the engine refuses any oil that is not in this table.

export const FATTY_ACIDS = Object.freeze(['lauric', 'myristic', 'palmitic', 'stearic', 'ricinoleic', 'oleic', 'linoleic', 'linolenic']);

export const OILS = Object.freeze([
  o('olive',        'Olive oil',                 'Olive Oil',                        34, 0.190,  85, 105, [0, 0, 14,  3,  0, 69, 12, 1]),
  o('olive-pomace', 'Olive oil, pomace',         'Olive Oil  pomace',                52, 0.188,  84, 104, [0, 0, 14,  3,  0, 69, 12, 2]),
  o('coconut-76',   'Coconut oil, 76°',          'Coconut Oil, 76 deg',              10, 0.257,  10, 258, [48, 19, 9, 3,  0,  8,  2, 0]),
  o('palm',         'Palm oil',                  'Palm Oil',                         36, 0.199,  53, 145, [0, 1, 44,  5,  0, 39, 10, 0]),
  o('palm-kernel',  'Palm kernel oil',           'Palm Kernel Oil',                  35, 0.247,  20, 227, [49, 16, 8, 2,  0, 15,  3, 0]),
  o('shea',         'Shea butter',               'Shea Butter',                      44, 0.179,  59, 116, [0, 0,  5, 40,  0, 48,  6, 0]),
  o('cocoa',        'Cocoa butter',              'Cocoa Butter',                      9, 0.194,  37, 157, [0, 0, 28, 33,  0, 35,  3, 0]),
  o('mango',        'Mango seed butter',         'Mango Seed Butter',                29, 0.191,  45, 146, [0, 0,  7, 42,  0, 45,  3, 0]),
  o('castor',       'Castor oil',                'Castor Oil',                        8, 0.180,  86,  95, [0, 0,  0,  0, 90,  4,  4, 0]),
  o('sweet-almond', 'Sweet almond oil',          'Almond Oil, sweet',                 1, 0.195,  99,  97, [0, 0,  7,  0,  0, 71, 18, 0]),
  o('avocado',      'Avocado oil',               'Avocado Oil',                       3, 0.186,  86,  99, [0, 0, 20,  2,  0, 58, 12, 0]),
  o('sunflower-ho', 'Sunflower oil, high oleic', 'Sunflower Oil, high oleic',        71, 0.189,  83, 106, [0, 0,  3,  4,  0, 83,  4, 1]),
  o('rice-bran',    'Rice bran oil (refined)',   'Rice Bran Oil, refined',           41, 0.187, 100,  87, [0, 1, 22,  3,  0, 38, 34, 2]),
  o('apricot',      'Apricot kernel oil',        'Apricot Kernal Oil',                2, 0.195, 100,  91, [0, 0,  6,  0,  0, 66, 27, 0]),
  o('jojoba',       'Jojoba oil (liquid wax)',   'Jojoba Oil (a Liquid Wax Ester)',  21, 0.092,  83,  11, [0, 0,  0,  0,  0, 12,  0, 0]),
  o('lard',         'Lard',                      'Lard, Pig Tallow (Manteca)',       26, 0.198,  57, 139, [0, 1, 28, 13,  0, 46,  6, 0]),
  o('tallow',       'Tallow, beef',              'Tallow Beef',                      48, 0.200,  45, 147, [2, 6, 28, 22,  0, 36,  3, 1]),
  o('babassu',      'Babassu oil',               'Babassu Oil',                       4, 0.245,  15, 230, [50, 20, 11, 4, 0, 10,  0, 0]),
]);

// Rule groups used by warnings (classification, not chemistry).
export const HIGH_LAURIC = Object.freeze(['coconut-76', 'palm-kernel', 'babassu']);
// Oils/fats that are solid at room temperature and give a hard bar.
export const HARD_OILS = Object.freeze(['coconut-76', 'palm', 'palm-kernel', 'shea', 'cocoa', 'mango', 'lard', 'tallow', 'babassu']);

function o(id, name, soapcalcName, soapcalcId, sapKOH, iodine, ins, fa) {
  const fattyAcids = {};
  FATTY_ACIDS.forEach((k, i) => { fattyAcids[k] = fa[i]; });
  return Object.freeze({ id, name, soapcalcName, soapcalcId, sapKOH, iodine, ins, fattyAcids: Object.freeze(fattyAcids) });
}

// Null-prototype map so ids like "constructor" or "__proto__" never resolve to anything.
export const OIL_BY_ID = Object.freeze(Object.assign(Object.create(null), Object.fromEntries(OILS.map(x => [x.id, x]))));
