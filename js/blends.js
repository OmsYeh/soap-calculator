// Scent blend recommendations from the essential oils the user owns.
//
// Deterministic: curated classic blends (aesthetic choices, not safety data) plus one
// auto-built top/middle/base blend from the user's own oils. Every recommendation is a list of
// relative parts; gram amounts and safety clamps are still computed by computeEOs() in chem.js.
//
// Curated blends are designed so that no oil exceeds its maximum even at the 5% usage ceiling
// (share of blend × 5% ≤ maxPct). tests/chem.test.mjs checks this.

import { EOS, EO_BY_ID } from './essential-oils.js';
import { computeEOs, LIMITS } from './chem.js';

export const EO_FAMILY = Object.freeze(Object.assign(Object.create(null), {
  patchouli: 'earthy', vetiver: 'earthy', cedarwood: 'woody', sandalwood: 'woody', benzoin: 'resinous',
  'clove-bud': 'spicy', 'cinnamon-leaf': 'spicy', 'cinnamon-bark': 'spicy',
  litsea: 'citrus', 'orange-10x': 'citrus', 'orange-1x': 'citrus', lemon: 'citrus', lime: 'citrus',
  bergamot: 'citrus', grapefruit: 'citrus', lemongrass: 'citrus',
  lavender: 'floral', geranium: 'floral', 'ylang-ylang': 'floral',
  rosemary: 'herbal', eucalyptus: 'fresh', peppermint: 'fresh', 'tea-tree': 'fresh',
}));

export const CURATED_BLENDS = Object.freeze([
  b('lavender-fields', 'Lavender Fields', 'Soft, calming lavender grounded with cedar.', ['calming', 'floral'],
    [['lavender', 6], ['cedarwood', 3], ['rosemary', 1]]),
  b('citrus-grove', 'Anchored Citrus Grove', 'Bright orange and lemony litsea that lasts, thanks to folded orange and cedar.', ['bright', 'citrus'],
    [['orange-10x', 5], ['litsea', 1.5], ['lemongrass', 1], ['cedarwood', 2.5]]),
  b('forest-walk', 'Forest Walk', 'Green, woody and fresh, like a pine trail after rain.', ['fresh', 'woody'],
    [['cedarwood', 4], ['rosemary', 3], ['eucalyptus', 2], ['vetiver', 1]]),
  b('spa-mint', 'Spa Mint', 'Cool, clean and wakeful. Great for a morning bar.', ['fresh', 'invigorating'],
    [['peppermint', 4], ['eucalyptus', 3], ['rosemary', 2], ['tea-tree', 1]]),
  b('patchouli-orange', 'Patchouli Orange', 'A sweet, earthy classic with a hint of spice.', ['earthy', 'warm'],
    [['orange-10x', 5], ['patchouli', 4], ['clove-bud', 1]]),
  b('spiced-orange', 'Spiced Orange', 'Cosy orange, clove and cinnamon leaf over warm benzoin.', ['warm', 'spicy'],
    [['orange-1x', 4], ['orange-10x', 2], ['clove-bud', 1], ['cinnamon-leaf', 1], ['benzoin', 2]]),
  b('floral-garden', 'Floral Garden', 'Lavender and rosy geranium with a touch of ylang ylang.', ['floral', 'romantic'],
    [['lavender', 5], ['geranium', 3], ['ylang-ylang', 1], ['patchouli', 1]]),
  b('clean-zest', 'Clean & Zesty', 'Tea tree softened with lavender and lifted by lemony notes.', ['fresh', 'clean'],
    [['tea-tree', 4], ['lavender', 4], ['lemongrass', 1], ['litsea', 1]]),
  b('woodland-bergamot', 'Woodland Bergamot', 'Earl-grey-like bergamot over cedar and smoky vetiver.', ['woody', 'elegant'],
    [['cedarwood', 4], ['bergamot', 2], ['lavender', 2], ['vetiver', 2]]),
  b('sandalwood-dream', 'Sandalwood Dream', 'Creamy sandalwood with lavender and a rosy heart.', ['warm', 'calming'],
    [['sandalwood', 4], ['lavender', 3], ['geranium', 2], ['benzoin', 1]]),
  b('grapefruit-mint', 'Grapefruit Mint', 'Juicy grapefruit and peppermint, anchored with cedar.', ['bright', 'invigorating'],
    [['grapefruit', 4], ['peppermint', 3], ['litsea', 1], ['cedarwood', 2]]),
  b('lemon-herb', 'Lemon Herb Garden', 'Lemon and rosemary, kept from fading by litsea and cedar.', ['bright', 'herbal'],
    [['lemon', 3], ['rosemary', 3], ['litsea', 1.5], ['cedarwood', 2.5]]),
  b('earth-and-wood', 'Earth & Wood', 'Deep, grounding patchouli, vetiver and cedar. Very long-lasting.', ['earthy', 'grounding'],
    [['cedarwood', 5], ['patchouli', 3], ['vetiver', 2]]),
]);

function b(id, name, description, tags, parts) {
  return Object.freeze({ id, name, description, tags: Object.freeze(tags), blend: Object.freeze(parts.map(([eo, p]) => Object.freeze({ id: eo, parts: p }))) });
}

/** Largest share of the blend (%) an oil can have without being clamped at usagePct. */
export function maxShareAt(eoId, usagePct) {
  const eo = EO_BY_ID[eoId];
  if (!eo || eo.maxPct === null) return 100;
  return Math.min(100, eo.maxPct / usagePct * 100);
}

const TIER_RANK = { High: 3, Medium: 2, Low: 1 };
// Classic perfumery-style split for a balanced blend.
const NOTE_SHARE = { top: 30, middle: 50, base: 20 };

/**
 * Build one balanced blend (top 30 / middle 50 / base 20) from owned oils. For each note it
 * picks the owned oil with the best scent retention that can take that share without being
 * clamped at the 5% ceiling. Missing notes are redistributed. Returns null if fewer than 2 oils fit.
 */
export function autoBlend(ownedIds) {
  const owned = ownedIds.filter(id => typeof id === 'string' && Object.hasOwn(EO_BY_ID, id)).map(id => EO_BY_ID[id]);
  const picks = [];
  for (const note of ['base', 'middle', 'top']) {
    const share = NOTE_SHARE[note];
    const cands = owned
      .filter(e => e.note === note && !picks.some(p => p.eo.id === e.id) && maxShareAt(e.id, LIMITS.eoUsage.max) >= share)
      .sort((x, y) => TIER_RANK[y.tier] - TIER_RANK[x.tier] || EOS.indexOf(x) - EOS.indexOf(y));
    if (cands.length) picks.push({ eo: cands[0], share });
  }
  if (picks.length < 2) return null;
  const total = picks.reduce((s, p) => s + p.share, 0);
  const blend = picks.map(p => ({ id: p.eo.id, parts: Math.round(p.share / total * 100) }));
  // Rescaling can raise a share; drop it back under the cap if needed.
  for (const x of blend) x.parts = Math.min(x.parts, Math.floor(maxShareAt(x.id, LIMITS.eoUsage.max)));
  return {
    id: 'auto-balanced', name: 'Balanced blend from your oils',
    description: `A top / middle / base blend built from what you own: ${picks.map(p => `${p.eo.name} (${p.eo.note})`).join(', ')}.`,
    tags: ['auto'], blend,
  };
}

/**
 * Recommend blends for the user's owned oils at a usage rate.
 * Returns { ready: [...], almost: [...] } — ready = every oil owned; almost = missing exactly one.
 * Each entry: {id, name, description, tags, blend, missing, tier, clamped, families}.
 */
export function recommendBlends(ownedIds, usagePct = LIMITS.eoUsage.default, totalOilsG = 1000) {
  const owned = new Set(ownedIds.filter(id => typeof id === 'string' && Object.hasOwn(EO_BY_ID, id)));
  const describe = (rec) => {
    const r = computeEOs(totalOilsG, usagePct, rec.blend.map(x => ({ ...x })), [...owned]);
    const missing = rec.blend.filter(x => !owned.has(x.id)).map(x => x.id);
    return {
      ...rec, missing, tier: r.errors.length ? null : r.tier,
      clamped: r.items.some(i => i.clamped),
      families: [...new Set(rec.blend.map(x => EO_FAMILY[x.id]).filter(Boolean))],
    };
  };
  const all = CURATED_BLENDS.map(describe);
  const sortKey = (x) => -(TIER_RANK[x.tier] ?? 0);
  const ready = all.filter(x => x.missing.length === 0).sort((x, y) => sortKey(x) - sortKey(y));
  const almost = all.filter(x => x.missing.length === 1).sort((x, y) => sortKey(x) - sortKey(y));
  const auto = autoBlend([...owned]);
  if (auto && !ready.some(r => sameBlend(r.blend, auto.blend))) ready.push(describe(auto));
  return { ready, almost };
}

function sameBlend(a, b) {
  if (a.length !== b.length) return false;
  const ids = new Set(a.map(x => x.id));
  return b.every(x => ids.has(x.id));
}
