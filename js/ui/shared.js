// Helpers shared by several steps: oil segments, step status, warning lists.

import { LIMITS, computeEOs } from '../chem.js';
import { OIL_BY_ID } from '../oils.js';
import { h } from './dom.js';
import { state, derivedPcts, num, ui } from './state.js';
import { fmtWBoth, cap } from './format.js';
import { colourSegments, seriesColor } from './charts.js';

export const STEP_TITLES = ['Batch size', 'Oils', 'Lye & water', 'Scent', 'Colour & texture', 'Your recipe'];

/** Segments for the oil-mix bar, in oil-row order. Gram detail only when the engine result is ok. */
export function oilSegments(result) {
  const pcts = derivedPcts();
  const segs = [];
  state.rows.forEach((r, i) => {
    if (!Object.hasOwn(OIL_BY_ID, r.id) || !Number.isFinite(pcts[i]) || !(pcts[i] > 0)) return;
    const seg = { name: OIL_BY_ID[r.id].name, pct: pcts[i], idx: segs.length };
    if (result.ok) { const o = result.oils.find(x => x.id === r.id); if (o) seg.detail = fmtWBoth(o.grams); }
    segs.push(seg);
  });
  return colourSegments(segs);
}

/** Series colour of an oil row (same fixed order as the bar). */
export const rowColor = (i) => seriesColor(i);

export function noteItem(w) {
  return h('li', { class: w.level === 'warn' ? 'warn' : 'info' }, h('span', { class: 'tag' }, w.level === 'warn' ? 'Warning:' : 'Note:'), ' ', w.text);
}
export function errorList(errors) {
  return h('ul', { class: 'notes', role: 'alert' }, errors.map(e => h('li', { class: 'warn' }, h('span', { class: 'tag' }, 'Error:'), ' ', e)));
}

/** Per-step status: 'ok' | 'error' | 'idle' (optional step left empty / not started). */
export function stepStatuses(ctx) {
  const { result, add, batch } = ctx;
  const g = state.totalOilsG;
  const s1 = !batch.error && Number.isFinite(g) && g >= LIMITS.minOilsG && g <= LIMITS.maxOilsG;
  const pcts = derivedPcts();
  const sum = pcts.reduce((t, v) => t + v, 0);
  const s2 = state.rows.length > 0 && pcts.every(p => Number.isFinite(p) && p >= 0) && Math.abs(sum - 100) <= LIMITS.pctTolerance
    && new Set(state.rows.map(r => r.id)).size === state.rows.length;
  const { min, max } = LIMITS.superfat;
  const wv = state.waterValues[state.waterMode];
  const concErr = !result.ok && result.errors.some(e => /concentration/i.test(e));
  const s3 = Number.isFinite(state.superfat) && state.superfat >= min && state.superfat <= max && Number.isFinite(wv) && wv > 0 && !concErr;
  let s4 = 'idle';
  if (state.blend.length) {
    s4 = computeEOs(1000, state.eoUsage, state.blend.map(b => ({ id: b.id, parts: b.parts }))).errors.length ? 'error' : 'ok';
  }
  const s5 = state.additives.length ? (add.errors.length ? 'error' : 'ok') : 'idle';
  return [s1 ? 'ok' : 'error', s2 ? 'ok' : 'error', s3 ? 'ok' : 'error', s4, s5, result.ok && !add.errors.length ? 'ok' : 'error'];
}

export { cap };

/** The kaolin suggestion adds this rate (tsp per 500 g oils); the amount itself always comes from computeAdditives(). */
export const KAOLIN_RATE = 1;
export const hasKaolin = () => state.additives.some(a => a.id === 'kaolin');
export function addKaolin() {
  if (hasKaolin()) return;
  state.additives.push({ id: 'kaolin', ratePer500: KAOLIN_RATE });
  ui.update();
  ui.announce('Kaolin added to your powders.');
}
/** Suggestions to show: the engine's kaolin tip is dropped once kaolin is already a powder. */
export const visibleSuggestions = (list) => list.filter(s => !(s.code === 'kaolin' && hasKaolin()));

/** Linked range + number input writing to state[key]. */
export function sliderPair({ id, min, max, step, label, key }) {
  const range = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-label': `${label} slider`,
    oninput: () => { numIn.value = range.value; state[key] = Number(range.value); ui.update(); } });
  const numIn = h('input', { type: 'number', id, min: String(min), max: String(max), step: String(step), inputmode: 'decimal', 'aria-label': label,
    oninput: () => { const v = num(numIn); state[key] = v; if (Number.isFinite(v)) range.value = v; ui.update(); } });
  return {
    el: h('div', { class: 'slider-row' }, range, numIn),
    set(v) { numIn.value = Number.isFinite(v) ? v : ''; if (Number.isFinite(v)) range.value = v; },
  };
}

// Recipe-name inputs (step 6 and the drawer) stay in sync with state.name.
const nameInputs = [];
export function makeNameInput(id) {
  const input = h('input', { type: 'text', id, maxlength: '100', autocomplete: 'off', value: state.name,
    oninput: (e) => { state.name = e.target.value; syncNames(e.target); ui.update(); } });
  nameInputs.push(input);
  return input;
}
export function syncNames(except) { for (const i of nameInputs) if (i !== except) i.value = state.name; }
