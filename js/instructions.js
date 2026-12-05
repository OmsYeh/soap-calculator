// Builds the ordered step-by-step instructions from a computeRecipe() result.
// Display only: every gram figure is taken from the result and formatted by `fmt`.

import { HARD_OILS } from './oils.js';
import { kaolinTsp } from './chem.js';

/**
 * @param {object} result  an ok:true result from computeRecipe()
 * @param {(g:number)=>string} fmt  weight formatter (e.g. "144.1 g")
 * @param {(g:number)=>string} [fmtEo]  essential-oil weight formatter (always grams to 0.1 g)
 * @returns {{title:string, text:string}[]}
 */
export function buildInstructions(result, fmt, fmtEo = fmt) {
  if (!result || !result.ok) return [];
  const list = (rows) => rows.map(r => `${r.name} ${fmt(r.grams)}`).join(', ');
  const hard = result.oils.filter(r => HARD_OILS.includes(r.id) && r.grams > 0);
  const liquid = result.oils.filter(r => !HARD_OILS.includes(r.id) && r.grams > 0);
  const eo = result.eo && result.eo.items.length ? result.eo : null;
  const accelerates = eo ? eo.items.some(i => i.trace === 'accelerates') : false;
  const kaolinAmt = result.suggestions.some(s => s.code === 'kaolin') ? kaolinTsp(result.totalOilsG) : 0;
  const kaolin = Number.isFinite(kaolinAmt) && kaolinAmt > 0;
  const oliveShare = result.oils.filter(r => r.id === 'olive' || r.id === 'olive-pomace').reduce((s, r) => s + r.pct, 0);
  const slowCure = result.warnings.some(w => w.code === 'all-soft') || oliveShare >= 50;

  const steps = [];
  steps.push({
    title: 'Prep and safety',
    text: 'Wear splash goggles, chemical-resistant gloves and long sleeves. Work in a well-ventilated area and keep children and pets away. '
      + 'Use distilled water only. Use only stainless steel or PP#5 plastic for the lye: never aluminum (reacts and releases hydrogen) and never glass (can crack from heat shock and is etched by lye). '
      + 'Label the lye container and keep it out of reach of children and pets. '
      + 'Keep vinegar out of the process. If lye touches skin, flush with plenty of cool running water for 15 minutes or more and do not apply acid; '
      + 'if it gets in your eyes, flush with water and seek medical help immediately. Weigh everything on a digital scale in grams.',
  });
  steps.push({
    title: 'Make the lye solution',
    text: `Weigh ${fmt(result.waterG)} distilled water into a heat-safe container: stainless steel or PP#5 plastic only, never aluminum (reacts and releases hydrogen) and never glass (can crack from heat shock and is etched by lye). Label the lye container and keep it out of reach of children and pets. `
      + `Then slowly add ${fmt(result.naohG)} sodium hydroxide (NaOH) to the water. ALWAYS add lye to water, never water to lye. `
      + 'Stir until the solution is clear. It heats up quickly (about 80-90 \u00b0C) and gives off fumes: do not breathe them in. Set it aside to cool.',
  });
  steps.push({
    title: 'Melt and combine the oils',
    text: `Melt the hard oils and butters${hard.length ? ` (${list(hard)})` : ''} and combine them with the liquid oils${liquid.length ? ` (${list(liquid)})` : ''}. `
      + `Total oils: ${fmt(result.totalOilsG)}.`
      + (kaolin ? ` Disperse the kaolin clay (about ${kaolinAmt} tsp) in a little of the liquid oil first.` : ''),
  });
  steps.push({
    title: 'Check temperatures',
    text: 'Bring the lye solution and the oils to about 35-45 \u00b0C, within about 5 \u00b0C of each other.'
      + (accelerates ? ' One or more of your essential oils accelerates trace, so aim for the low end of this range.' : ''),
  });
  steps.push({
    title: 'Combine and blend to trace',
    text: 'Pour the lye solution into the oils gently, along a spatula to avoid bubbles. Stick blend in short bursts, stirring in between, until the batter reaches light to medium trace.',
  });
  steps.push({
    title: 'Add essential oils',
    text: eo
      ? `At trace, add the essential oils (${eo.items.map(i => `${i.name} ${fmtEo(i.grams)}`).join(', ')}; total ${fmtEo(eo.totalG)}). Stir by hand or blend very briefly.`
      : 'No essential oils are in this recipe. If you want fragrance, add them to the blend builder so the amounts are calculated and checked against their maximums.',
  });
  steps.push({ title: 'Pour into the mold', text: 'Pour the batter into the mold and tap it on the counter to release air bubbles.' });
  steps.push({
    title: 'Insulate',
    text: 'Cover the mold and insulate it for 24-48 hours. Watch for overheating or cracks; if the soap overheats or cracks, remove the insulation.',
  });
  steps.push({
    title: 'Unmold',
    text: 'Unmold when the soap is firm, usually after 24-48 hours (longer for high-olive or soft recipes). Wear gloves: fresh soap is still caustic.',
  });
  steps.push({ title: 'Cut', text: 'Cut the loaf into bars. Fresh soap is still caustic, so keep gloves on.' });
  steps.push({
    title: 'Cure',
    text: slowCure
      ? 'Cure for 8 or more weeks (this recipe is high in olive oil or made of soft oils) in a ventilated, shaded spot, turning the bars weekly.'
      : 'Cure for 4-6 weeks in a ventilated, shaded spot, turning the bars weekly.',
  });
  steps.push({
    title: 'Zap test before use',
    text: 'After curing, lightly touch your tongue to the bar. A "zap" like a 9 V battery means excess lye: do not use that bar. pH strips are an alternative.',
  });
  steps.push({
    title: 'Clean-up',
    text: 'Wipe lye-contaminated tools with paper towel and wash them with gloves on.',
  });
  return steps;
}
