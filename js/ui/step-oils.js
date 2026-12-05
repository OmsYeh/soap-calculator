// Step 2: oils (templates, picker, rows, oil-mix chart, qualities, fatty acids, warnings).

import { percentFromGrams, LIMITS } from '../chem.js';
import { OILS, OIL_BY_ID, FATTY_ACIDS } from '../oils.js';
import { h, clear, renderIfChanged } from './dom.js';
import { state, ui, num, derivedPcts } from './state.js';
import { fmtW, fmtWBoth, inputWeight, pct2, cap, toG } from './format.js';
import { createMixBar, createQualityBars } from './charts.js';
import { oilSegments, noteItem, rowColor } from './shared.js';
import { uiIcon } from './art.js';

export const TEMPLATES = [
  { id: 'classic', name: 'Classic beginner', note: 'Olive, coconut, palm', oils: [['olive', 40], ['coconut-76', 30], ['palm', 30]] },
  { id: 'palm-free', name: 'Palm-free beginner', note: 'Olive, coconut, shea, castor, cocoa', oils: [['olive', 45], ['coconut-76', 25], ['shea', 20], ['castor', 5], ['cocoa', 5]] },
  { id: 'castile', name: 'Castile', note: '100% olive', oils: [['olive', 100]] },
  { id: 'bastille', name: 'Bastille', note: 'Olive and coconut', oils: [['olive', 80], ['coconut-76', 20]] },
  { id: 'lard', name: 'Lard bar', note: 'Lard, olive, coconut', oils: [['lard', 60], ['olive', 25], ['coconut-76', 15]] },
  { id: 'butter', name: 'Butter luxury', note: 'Shea, cocoa, almond', oils: [['olive', 35], ['coconut-76', 25], ['shea', 20], ['cocoa', 10], ['castor', 5], ['sweet-almond', 5]] },
];

export function createStepOils() {
  const search = h('input', { type: 'search', id: 'oil-search', placeholder: 'e.g. olive', autocomplete: 'off', oninput: renderPicker });
  const picker = h('div', { class: 'chip-grid', role: 'group', 'aria-label': 'Available oils' });
  const tbody = h('tbody');
  const valHead = h('th', { scope: 'col', class: 'r' }, '%');
  const weightHint = h('p', { class: 'hint', hidden: true }, 'Weights are used only to work out each oil\'s percentage. The batch size sets the real total.');
  const empty = h('p', { class: 'hint' }, 'No oils yet. Pick a template or add at least one oil above.');
  const totalEl = h('span', { class: 'status', role: 'status', 'aria-live': 'polite' });
  const normBtn = h('button', { type: 'button', class: 'btn secondary', onclick: normalize }, 'Normalize to 100%');
  const radios = {};
  const entry = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Enter oils by' },
    ...['pct', 'weight'].map(v => h('label', {}, radios[v] = h('input', { type: 'radio', name: 'oilentry', value: v, onchange: () => setOilEntry(v) }), h('span', {}, v === 'pct' ? 'Enter by %' : 'Enter by weight'))));
  const tplBox = h('div', { class: 'chip-row', role: 'group', 'aria-label': 'Recipe templates' });
  for (const t of TEMPLATES) {
    tplBox.append(h('button', { type: 'button', class: 'chip tpl', title: t.note, onclick: () => applyTemplate(t) }, h('strong', {}, t.name), h('span', { class: 'chip-sub' }, t.note)));
  }
  const mix = createMixBar({ toggle: true, label: 'Oil mix' });
  const quals = createQualityBars();
  const faList = h('ul', { class: 'fa-list' });
  const qualsBox = h('div', { hidden: true }, h('h3', {}, 'Soap qualities'), h('p', { class: 'hint' }, 'The shaded band is the usual recommended range. The line is your recipe.'), quals.el, h('h3', {}, 'Fatty acid profile'), faList);
  const warnList = h('ul', { class: 'notes' });
  const warnBox = h('div', { hidden: true }, h('h3', {}, 'Warnings'), warnList);
  const mixNote = h('p', { class: 'hint' });

  const table = h('table', { class: 'data oil-table' },
    h('caption', { class: 'sr-only' }, 'Oils in this recipe'),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Oil'), valHead, h('th', { scope: 'col', class: 'r' }, 'Weight'), h('th', { scope: 'col' }, h('span', { class: 'sr-only' }, 'Remove')))), tbody);

  let weightCells = [];

  function applyTemplate(t) {
    state.oilEntry = 'pct'; state.heldPcts = null;
    state.rows = t.oils.map(([id, val]) => ({ id, val }));
    radios.pct.checked = true;
    renderRows(); ui.update();
    ui.announce(`${t.name} template applied.`);
  }

  function setOilEntry(mode) {
    if (mode === state.oilEntry) return;
    const pcts = derivedPcts();
    const total = state.totalOilsG;
    if (mode === 'weight') {
      // Convenience conversion of the entry fields only; the engine recomputes everything.
      if (!pcts.every(Number.isFinite)) state.rows.forEach(r => { r.val = NaN; });
      else if (!(total > 0)) { state.heldPcts = pcts; state.rows.forEach(r => { r.val = NaN; }); }
      else state.rows.forEach((r, i) => { r.val = total * pcts[i] / 100; });
    } else {
      state.rows.forEach((r, i) => { r.val = pcts[i]; });
      state.heldPcts = null;
    }
    state.oilEntry = mode;
    renderRows(); ui.update();
  }

  function normalize() {
    const vals = state.rows.map(r => r.val);
    const sum = vals.reduce((t, v) => t + v, 0);
    if (!(sum > 0) || !vals.every(Number.isFinite)) return;
    const target = state.oilEntry === 'pct' ? 100 : state.totalOilsG;
    if (!(target > 0)) return;
    state.heldPcts = null;
    state.rows.forEach(r => { r.val = r.val * target / sum; });
    renderRows(); ui.update();
  }

  function renderPicker() {
    const q = search.value.trim().toLowerCase();
    clear(picker);
    const used = new Set(state.rows.map(r => r.id));
    const matches = OILS.filter(o => o.name.toLowerCase().includes(q));
    if (!matches.length) picker.append(h('p', { class: 'hint' }, 'No oils match.'));
    for (const o of matches) {
      picker.append(used.has(o.id)
        ? h('button', { type: 'button', class: 'chip on', disabled: true, 'aria-label': `${o.name} (already added)` }, uiIcon('check', 14), o.name)
        : h('button', { type: 'button', class: 'chip', 'aria-label': `Add ${o.name}`, onclick: () => { state.heldPcts = null; state.rows.push({ id: o.id, val: 0 }); renderRows(); ui.update(); focusRow(state.rows.length - 1); } }, uiIcon('plus', 14), o.name));
    }
  }
  function focusRow(i) { const inp = tbody.querySelectorAll('input')[i]; if (inp) inp.focus({ preventScroll: false }); }

  function renderRows() {
    const weightMode = state.oilEntry === 'weight';
    radios[state.oilEntry].checked = true;
    valHead.textContent = weightMode ? state.unit : '%';
    weightHint.hidden = !weightMode;
    empty.hidden = state.rows.length > 0;
    table.hidden = state.rows.length === 0;
    clear(tbody);
    weightCells = [];
    state.rows.forEach((row, i) => {
      if (!Object.hasOwn(OIL_BY_ID, row.id)) return;
      const oil = OIL_BY_ID[row.id];
      const input = h('input', {
        type: 'number', min: '0', step: 'any', inputmode: 'decimal', 'aria-label': `${oil.name} ${weightMode ? `weight in ${state.unit}` : 'percent'}`,
        value: weightMode ? inputWeight(row.val) : pct2(row.val),
        oninput: (e) => { state.heldPcts = null; const v = num(e.target); row.val = weightMode ? (Number.isFinite(v) ? toG(v) : NaN) : v; ui.update(); },
      });
      const wcell = h('td', { class: 'num r oil-wt' }, '\u2013');
      weightCells[i] = wcell;
      tbody.append(h('tr', {},
        h('th', { scope: 'row' }, h('span', { class: 'dot', 'data-row': i }), oil.name),
        h('td', { class: 'num r' }, input), wcell,
        h('td', {}, h('button', { type: 'button', class: 'btn small danger', 'aria-label': `Remove ${oil.name}`, onclick: () => { state.heldPcts = null; state.rows.splice(i, 1); renderRows(); ui.update(); } }, 'Remove'))));
    });
    tbody.querySelectorAll('.dot').forEach(d => { d.style.background = rowColor(Number(d.dataset.row)); });
    normBtn.disabled = !state.rows.length;
    renderPicker();
  }

  // Total oil weight metric. Value comes only from the engine result (result.totalOilsG);
  // class bt-val is also swept by app.js panic().
  const totalWeightVal = h('strong', { class: 'bt-val num' }, '–');
  const batchWeightVal = h('strong', { class: 'bt-val num' }, '–');
  const totalWeight = h('div', { class: 'oil-total-metric' },
    h('div', { class: 'big-total' }, h('span', { class: 'bt-label' }, 'Oils only'), totalWeightVal),
    h('div', { class: 'big-total' }, h('span', { class: 'bt-label' }, 'Total batch (oils + lye solution + essential oils)'), batchWeightVal),
    h('p', { class: 'hint' }, 'Oil weight is set in step 1. The batch total adds the NaOH, water and essential oils: the raw weight going into your mold, before cure. Powders are measured in teaspoons and are not included.'));

  const el = h('div', { class: 'step-body' },
    h('p', { class: 'lead' }, 'Choose your base oils. Start from a template, then fine-tune.'),
    h('h3', { class: 'first' }, 'Start from a template'), tplBox,
    h('h3', {}, 'Your oils'),
    h('div', { class: 'row-between' }, entry),
    weightHint,
    h('div', { class: 'table-wrap' }, table), empty,
    h('div', { class: 'total-row' }, totalEl, normBtn),
    totalWeight,
    h('h3', {}, 'Add more oils'),
    h('label', { class: 'field search' }, 'Search oils', search), picker,
    h('h3', {}, 'Oil mix'), mix.el, mixNote,
    qualsBox, warnBox);

  return {
    el,
    sync() { renderRows(); },
    blank() {
      weightCells.forEach(td => { td.textContent = '–'; });
      totalWeightVal.textContent = '–';
      batchWeightVal.textContent = '–';
      mix.update(oilSegments({ ok: false }), { total: 100 }); // no gram detail in tips, labels or the table
    },
    refresh(ctx) {
      const { result } = ctx;
      const weightMode = state.oilEntry === 'weight';
      const vals = state.rows.map(r => r.val);
      const sum = vals.reduce((t, v) => t + v, 0);
      const pctSum = derivedPcts().reduce((t, v) => t + v, 0);
      let text, ok = false;
      if (!state.rows.length) text = 'Must total 100%: add at least one oil.';
      else if (!vals.every(Number.isFinite) || (weightMode && !(sum > 0))) text = weightMode ? 'Oil weights must add up to more than 0.' : 'Enter a percentage for every oil. Must total 100%.';
      else {
        ok = Math.abs(pctSum - 100) <= LIMITS.pctTolerance;
        const extra = weightMode ? ` (${fmtW(sum)} entered)` : '';
        text = ok ? `Total ${pct2(pctSum)}%${extra}: OK` : `Total ${pct2(pctSum)}%${extra}: must total 100%`;
      }
      totalEl.textContent = text;
      totalEl.className = `status ${ok ? 'ok' : 'bad'}`;
      totalWeightVal.textContent = result.ok ? fmtWBoth(result.totalOilsG) : '–';
      batchWeightVal.textContent = result.ok ? fmtWBoth(result.batchWeightG) : '–';
      weightCells.forEach((td, i) => {
        const r = result.ok && state.rows[i] ? result.oils.find(o => o.id === state.rows[i].id) : null;
        td.textContent = r ? fmtWBoth(r.grams) : '\u2013';
      });
      const segs = oilSegments(result);
      const total = Math.max(100, segs.reduce((t, x) => t + x.pct, 0));
      mix.update(segs, { total });
      mixNote.textContent = segs.length ? 'Each colour is one oil, in the order of your list. Hover or focus a segment for details.' : 'Add oils to see the mix.';
      qualsBox.hidden = !result.ok;
      if (result.ok) {
        quals.update(result.qualities);
        clear(faList);
        for (const k of FATTY_ACIDS) {
          const v = Math.round(result.qualities.fattyAcids[k]);
          faList.append(h('li', {}, h('span', { class: 'fa-name' }, cap(k)), h('span', { class: 'fa-bar' }, h('i', { style: `width:${Math.min(100, v)}%` })), h('span', { class: 'num fa-val' }, `${v}%`)));
        }
      }
      const items = result.ok ? result.warnings.filter(w => /^(high-lauric|castor|all-soft|dos|range-)/.test(w.code)) : [];
      warnBox.hidden = !items.length;
      renderIfChanged(warnList, JSON.stringify(items.map(w => w.text)), (box) => items.forEach(w => box.append(noteItem(w))));
    },
  };
}
