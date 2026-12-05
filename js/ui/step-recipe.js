// Step 6: recipe card (printable) and instructions timeline.

import { QUALITY_RANGES } from '../chem.js';
import { h, clear, renderIfChanged } from './dom.js';
import { state } from './state.js';
import { fmtWBoth, fmtEo, pct1, cap } from './format.js';
import { buildInstructions } from '../instructions.js';
import { noteItem, errorList, makeNameInput, addKaolin, visibleSuggestions } from './shared.js';
import { icon, uiIcon } from './art.js';

const row = (label, value) => [h('dt', {}, label), h('dd', {}, value)];

export function createStepRecipe() {
  const cardBody = h('div', { id: 'card-body' });
  const stepsBody = h('div', { id: 'steps-body' });
  const progress = h('p', { class: 'timeline-progress', role: 'status', 'aria-live': 'polite' });
  const done = new Set(); // in-memory only
  const nameInput = makeNameInput('in-name-card');
  const printBtn = h('button', { type: 'button', class: 'btn secondary no-print', id: 'btn-print', onclick: () => window.print() }, uiIcon('print', 16), ' Print');

  const card = h('section', { class: 'card recipe-card', id: 'recipe-card', 'aria-labelledby': 'h-card', tabindex: '-1' },
    h('div', { class: 'card-head' }, h('h2', { id: 'h-card', tabindex: '-1' }, 'Recipe card'), printBtn), cardBody);
  const instr = h('section', { class: 'card', id: 'instructions', 'aria-labelledby': 'h-steps' },
    h('h2', { id: 'h-steps' }, 'Instructions'), h('p', { class: 'hint no-print' }, 'Tick each step as you go. Ticks are not saved.'), progress, stepsBody);

  const el = h('div', { class: 'step-body' },
    h('label', { class: 'field name-field no-print' }, 'Recipe name', nameInput), card, instr);

  function renderCard(ctx) {
    const { result, add } = ctx;
    clear(cardBody);
    cardBody.append(h('p', {}, h('strong', { class: 'card-name' }, state.name || 'Untitled recipe')));
    if (!result.ok) {
      cardBody.append(h('p', { class: 'msg error' }, 'No lye or water amounts can be shown until the problems below are fixed.'), errorList(result.errors));
      return;
    }
    cardBody.append(
      h('dl', { class: 'kv' }, row('Total oils', fmtWBoth(result.totalOilsG))),
      h('div', { class: 'table-wrap card-oils' }, h('table', { class: 'data' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Oil'), h('th', { scope: 'col', class: 'r' }, '%'), h('th', { scope: 'col', class: 'r' }, 'Weight'))),
        h('tbody', {}, result.oils.map(o => h('tr', {}, h('td', {}, o.name), h('td', { class: 'num r' }, `${pct1(o.pct)}%`), h('td', { class: 'num r' }, fmtWBoth(o.grams))))))),
      h('dl', { class: 'kv big' },
        row('Sodium hydroxide (NaOH)', fmtWBoth(result.naohG)), row('Distilled water', fmtWBoth(result.waterG)),
        row('Total batch weight', fmtWBoth(result.batchWeightG)),
        row('Superfat', `${pct1(result.superfatPct)}%`), row('Lye concentration', `${result.lyeConcentrationPct.toFixed(1)}%`), row('Lye : water', `1 : ${result.waterToLyeRatio.toFixed(2)}`)),
      h('p', { class: 'hint' }, 'Total batch weight = oils + NaOH + water + essential oils, before cure. Powders are measured in teaspoons and are not included.'));
    if (result.eo) {
      cardBody.append(h('h3', {}, 'Essential oils'),
        h('dl', { class: 'kv' }, result.eo.items.flatMap(i => row(`${i.name} (${i.pct.toFixed(2)}%)${i.clamped ? ' - clamped' : ''}`, fmtEo(i.grams))),
          row('Total essential oils', `${fmtEo(result.eo.totalG)} (${result.eo.totalPct.toFixed(2)}%)`), row('Blend retention', result.eo.tier)));
    }
    if (state.additives.length) {
      cardBody.append(h('h3', {}, 'Powders (level teaspoons)'));
      if (add.errors.length) cardBody.append(errorList(add.errors), h('p', { class: 'hint' }, 'Powder amounts are hidden until the powder errors are fixed (step 5).'));
      else cardBody.append(h('dl', { class: 'kv' }, add.items.flatMap(i => row(`${i.name} (${i.mix === 'oil' ? 'in oil' : 'at trace'})`, i.display))),
        h('p', { class: 'hint' }, 'Powders do not change lye or water amounts.'));
    }
    const q = result.qualities;
    cardBody.append(h('h3', {}, 'Soap qualities'),
      h('p', { class: 'num' }, Object.keys(QUALITY_RANGES).map(k => `${k === 'ins' ? 'INS' : cap(k)} ${Math.round(q[k])}`).join(' \u00b7 ')));
    const warns = [...result.warnings, ...(add.errors.length ? [] : add.warnings)];
    if (warns.length) cardBody.append(h('h3', {}, 'Warnings'), h('ul', { class: 'notes' }, warns.map(noteItem)));
    // The engine's kaolin tip is dropped once kaolin is already one of the powders.
    const sugs = visibleSuggestions(result.suggestions);
    if (sugs.length) cardBody.append(h('h3', {}, 'Suggestions'), h('ul', { class: 'notes' }, sugs.map(s => h('li', { class: 'suggest' }, h('span', { class: 'tag' }, 'Suggestion:'), ' ', s.text,
      s.code === 'kaolin' ? h('span', { class: 'no-print' }, ' ', h('button', { type: 'button', class: 'btn small', onclick: () => { addKaolin(); document.getElementById('h-card')?.focus({ preventScroll: true }); } }, 'Add kaolin')) : null))));
    cardBody.append(h('p', { class: 'hint' }, 'Verify on a second calculator before your first batch. Oil values from SoapCalc.'));
  }

  function renderSteps(ctx) {
    const { result, add } = ctx;
    if (!result.ok) {
      stepsBody.dataset.sig = '';
      clear(stepsBody); progress.textContent = '';
      stepsBody.append(h('p', { class: 'hint' }, 'Instructions with your amounts appear here once the recipe is valid.'));
      return;
    }
    const steps = buildInstructions(result, fmtWBoth, fmtEo, add);
    const sig = JSON.stringify(steps);
    const updateProgress = () => { progress.textContent = `${[...done].filter(t => steps.some(s => s.title === t)).length} of ${steps.length} steps done`; };
    if (stepsBody.dataset.sig !== sig) {
      stepsBody.dataset.sig = sig;
      clear(stepsBody);
      stepsBody.append(h('ol', { class: 'timeline' }, steps.map((st, i) => {
        const cb = h('input', { type: 'checkbox', checked: done.has(st.title), 'aria-label': `Mark step ${i + 1} done: ${st.title}`,
          onchange: (e) => { if (e.target.checked) done.add(st.title); else done.delete(st.title); li.classList.toggle('is-done', e.target.checked); updateProgress(); } });
        const li = h('li', { class: `tl-item${done.has(st.title) ? ' is-done' : ''}` },
          h('span', { class: 'tl-icon' }, icon(st.icon, 22)),
          h('div', { class: 'tl-body' }, h('h3', {}, h('span', { class: 'tl-num' }, `${i + 1}.`), ' ', st.title), h('p', {}, st.text)),
          h('label', { class: 'tl-check no-print' }, cb, h('span', {}, 'Done')));
        return li;
      })));
    }
    updateProgress();
  }

  return {
    el,
    sync() {},
    blank() {
      stepsBody.dataset.sig = '';
      clear(cardBody); clear(stepsBody); progress.textContent = '';
    },
    refresh(ctx) { renderCard(ctx); renderSteps(ctx); },
  };
}
