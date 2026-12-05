// Essential-oil data table.
//
// maxPct = maximum % of TOTAL OIL WEIGHT allowed for that EO. null means "no data":
// the tool shows "no data" and only the global 5% usage ceiling applies. Never fill a null
// with a guess.
//
// SOURCES / BASIS
//  - Numeric maxima are Tisserand & Young, "Essential Oil Safety" 2nd ed. (2014), dermal
//    maximums. Those are set for LEAVE-ON products, so applying them to rinse-off cold
//    process soap is conservative (IFRA Category 9 rinse-off limits are generally higher).
//    They are recorded here from that reference and should be re-verified against the
//    supplier's IFRA certificate for the specific oil before selling soap.
//  - Citrus phototoxicity limits (bergamot, lemon, lime, grapefruit) apply to leave-on skin
//    products only, so they are not used as soap limits; those entries are null (no data).
//  - Retention tiers: High/Medium/Low behaviour in cold process after a 4–6 week cure, per the
//    project brief (soapmaking community consensus). Not a measured value.
//  - trace: 'accelerates' for oils widely reported by soapmakers to speed trace (spice oils
//    high in eugenol/cinnamaldehyde, and several florals).

export const EOS = Object.freeze([
  // High retention
  e('patchouli',   'Patchouli',               'base',   'High',   'normal',      null, null),
  e('vetiver',     'Vetiver',                 'base',   'High',   'normal',      null, null),
  e('cedarwood',   'Cedarwood (Atlas)',       'base',   'High',   'normal',      null, null),
  e('sandalwood',  'Sandalwood',              'base',   'High',   'normal',      null, null),
  e('benzoin',     'Benzoin resinoid',        'base',   'High',   'normal',      2.0,  'Tisserand & Young 2014 dermal max (sensitisation)'),
  e('clove-bud',   'Clove bud',               'middle', 'High',   'accelerates', 0.5,  'Tisserand & Young 2014 dermal max (eugenol)'),
  e('litsea',      'Litsea cubeba',           'top',    'High',   'normal',      0.8,  'Tisserand & Young 2014 dermal max (citral)'),
  e('orange-10x',  'Orange, 10x (folded)',    'top',    'High',   'normal',      null, null),
  // Medium retention
  e('lavender',    'Lavender',                'middle', 'Medium', 'normal',      null, null),
  e('rosemary',    'Rosemary',                'middle', 'Medium', 'normal',      null, null),
  e('eucalyptus',  'Eucalyptus (globulus)',   'top',    'Medium', 'normal',      20,   'Tisserand & Young 2014 dermal max'),
  e('peppermint',  'Peppermint',              'top',    'Medium', 'normal',      5.4,  'Tisserand & Young 2014 dermal max (menthofuran/pulegone)'),
  e('tea-tree',    'Tea tree',                'middle', 'Medium', 'normal',      15,   'Tisserand & Young 2014 dermal max (oxidation products)'),
  e('geranium',    'Geranium',                'middle', 'Medium', 'accelerates', 17.5, 'Tisserand & Young 2014 dermal max (citral/geraniol)'),
  e('ylang-ylang', 'Ylang ylang',             'middle', 'Medium', 'accelerates', 0.8,  'Tisserand & Young 2014 dermal max (sensitisation)'),
  e('lemongrass',  'Lemongrass',              'top',    'Medium', 'normal',      0.7,  'Tisserand & Young 2014 dermal max (citral)'),
  // Low retention
  e('orange-1x',   'Sweet orange (single-fold)', 'top', 'Low',    'normal',      null, null),
  e('lemon',       'Lemon',                   'top',    'Low',    'normal',      null, null),
  e('lime',        'Lime',                    'top',    'Low',    'normal',      null, null),
  e('bergamot',    'Bergamot',                'top',    'Low',    'normal',      null, null),
  e('grapefruit',  'Grapefruit',              'top',    'Low',    'normal',      null, null),
  // Spice (trace accelerator example from the brief)
  e('cinnamon-leaf', 'Cinnamon leaf',         'middle', 'Medium', 'accelerates', 0.6,  'Tisserand & Young 2014 dermal max (eugenol)'),
  e('cinnamon-bark', 'Cinnamon bark',         'middle', 'Medium', 'accelerates', 0.07, 'Tisserand & Young 2014 dermal max (cinnamaldehyde)'),
]);

function e(id, name, note, tier, trace, maxPct, maxBasis) {
  return Object.freeze({ id, name, note, tier, trace, maxPct, maxBasis });
}

// Null-prototype map so ids like "constructor" or "__proto__" never resolve to anything.
export const EO_BY_ID = Object.freeze(Object.assign(Object.create(null), Object.fromEntries(EOS.map(x => [x.id, x]))));
