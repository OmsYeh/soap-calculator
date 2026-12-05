// Step 1: batch size.

import { gToOz } from '../chem.js';
import { h, s, clear, setText } from './dom.js';
import { state, ui, num } from './state.js';
import { fmtWBoth, inputWeight, toG } from './format.js';
import { moldDrawing } from './art.js';

const MODES = [
  { id: 'preset', title: 'Oil weight', desc: 'Pick a size or type the weight of oils.', art: () => scaleArt() },
  { id: 'dims', title: 'Mold dimensions', desc: 'Length \u00d7 width \u00d7 height of your mold.', art: () => dimsArt() },
  { id: 'volume', title: 'Mold volume', desc: 'You know the volume in millilitres.', art: () => volArt() },
];

function scaleArt() {
  return s('svg', { viewBox: '0 0 48 40', width: 56, height: 46, 'aria-hidden': 'true', fill: 'none', stroke: '#47643f', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    s('path', { d: 'M8 34h32 M24 34V12 M12 14h24 M12 14l-5 11a5 5 0 0 0 10 0z M36 14l-5 11a5 5 0 0 0 10 0z M20 8h8' }));
}
function dimsArt() {
  return s('svg', { viewBox: '0 0 48 40', width: 56, height: 46, 'aria-hidden': 'true', fill: 'none', stroke: '#47643f', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    s('path', { d: 'M6 16h26v18H6z M6 16l9-8h26l-9 8 M41 8v18l-9 8' }));
}
function volArt() {
  return s('svg', { viewBox: '0 0 48 40', width: 56, height: 46, 'aria-hidden': 'true', fill: 'none', stroke: '#47643f', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    s('path', { d: 'M12 6h24l-3 28a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3z M13.5 18h21 M17 25h14 M12 6c0 3 24 3 24 0' }));
}

export function createStepBatch() {
  const cards = h('div', { class: 'opt-cards', role: 'radiogroup', 'aria-label': 'How do you want to set the batch size?' });
  const radios = {};
  for (const m of MODES) {
    const input = h('input', { type: 'radio', name: 'batchmode', value: m.id, class: 'opt-radio', onchange: () => { state.batchMode = m.id; showPanel(); ui.update(); } });
    radios[m.id] = input;
    cards.append(h('label', { class: 'opt-card' }, input, h('span', { class: 'opt-art' }, m.art()), h('span', { class: 'opt-title' }, m.title), h('span', { class: 'opt-desc' }, m.desc)));
  }

  const presetBox = h('div', { class: 'btn-row', role: 'group', 'aria-label': 'Preset batch sizes' });
  const inTotal = h('input', { type: 'number', id: 'in-total', min: '0', step: 'any', inputmode: 'decimal', oninput: (e) => { const v = num(e.target); state.presetG = Number.isFinite(v) ? toG(v) : NaN; renderPresets(); ui.update(); } });
  const unitLabel = h('span', { class: 'unit-label' }, 'g');
  const panelPreset = h('div', { class: 'panel' }, presetBox, h('label', { class: 'field' }, h('span', {}, 'Total oils (', unitLabel, ')'), inTotal));

  const dimInputs = {};
  const dimIn = (key, label) => h('label', { class: 'field' }, label, dimInputs[key] = h('input', { type: 'number', id: `in-${key}`, min: '0', step: 'any', inputmode: 'decimal', oninput: (e) => { state.dims[key] = num(e.target); ui.update(); } }));
  const dimUnit = h('select', { id: 'in-dimunit', onchange: (e) => { state.dims.unit = e.target.value; ui.update(); } }, h('option', { value: 'cm' }, 'cm'), h('option', { value: 'in' }, 'inches'));
  const panelDims = h('div', { class: 'panel dims-panel' },
    h('div', {}, h('div', { class: 'grid3' }, dimIn('L', 'Length (L)'), dimIn('W', 'Width (W)'), dimIn('H', 'Height (H, filled)')), h('label', { class: 'field' }, 'Dimension unit', dimUnit)),
    h('div', { class: 'mold-art' }, moldDrawing()));
  const inVol = h('input', { type: 'number', id: 'in-volume', min: '0', step: 'any', inputmode: 'decimal', oninput: (e) => { state.volumeMl = num(e.target); ui.update(); } });
  const panelVol = h('div', { class: 'panel' }, h('label', { class: 'field' }, 'Mold volume (ml)', inVol));

  const fRange = h('input', { type: 'range', id: 'in-factor-range', min: '0.6', max: '0.75', step: '0.01', 'aria-label': 'Oils-to-volume factor slider', oninput: () => { state.factor = Number(fRange.value); fNum.value = fRange.value; ui.update(); } });
  const fNum = h('input', { type: 'number', id: 'in-factor', min: '0.6', max: '0.75', step: '0.01', inputmode: 'decimal', 'aria-label': 'Oils-to-volume factor', oninput: () => { const v = num(fNum); state.factor = v; if (Number.isFinite(v)) fRange.value = v; ui.update(); } });
  const factorBox = h('div', { class: 'panel factor' },
    h('label', { class: 'field', for: 'in-factor' }, 'How full will the mold be? Oils-to-volume factor (0.60\u20130.75, default 0.69)'),
    h('div', { class: 'slider-row' }, h('span', { class: 'range-end' }, 'Less'), fRange, h('span', { class: 'range-end' }, 'More'), fNum),
    h('p', { class: 'hint' }, 'Batter takes up more room than the oils alone. 0.69 suits most molds; go lower if you add lots of powder or want headroom.'));

  const total = h('div', { class: 'big-total', 'aria-live': 'off' }, h('span', { class: 'bt-label' }, 'Total oils'), h('strong', { class: 'bt-val num' }, '\u2013'));
  const msg = h('p', { class: 'msg error', role: 'alert', hidden: true });

  function showPanel() {
    panelPreset.hidden = state.batchMode !== 'preset';
    panelDims.hidden = state.batchMode !== 'dims';
    panelVol.hidden = state.batchMode !== 'volume';
    factorBox.hidden = state.batchMode === 'preset';
  }
  // Built once; only aria-pressed and the label change, so keyboard focus stays on the chip.
  const presetBtns = [500, 1000, 1500].map(g => h('button', {
    type: 'button', class: 'chip big', 'aria-pressed': 'false',
    onclick: () => { state.presetG = g; inTotal.value = inputWeight(g); renderPresets(); ui.update(); },
  }));
  presetBox.append(...presetBtns);
  function renderPresets() {
    [500, 1000, 1500].forEach((g, i) => {
      presetBtns[i].setAttribute('aria-pressed', String(state.presetG === g));
      presetBtns[i].textContent = state.unit === 'oz' ? `${gToOz(g).toFixed(1)} oz (${g} g)` : `${g} g`;
    });
  }

  const el = h('div', { class: 'step-body' },
    h('p', { class: 'lead' }, 'How much soap do you want to make? Choose how you would like to set the size.'),
    cards, panelPreset, panelDims, panelVol, factorBox,
    h('div', { class: 'total-card' }, total, msg));

  return {
    el,
    sync() {
      radios[state.batchMode].checked = true;
      el.querySelectorAll('.unit-label').forEach(x => { x.textContent = state.unit; });
      inTotal.value = inputWeight(state.presetG);
      for (const k of ['L', 'W', 'H']) dimInputs[k].value = state.dims[k]; dimUnit.value = state.dims.unit;
      inVol.value = state.volumeMl;
      fNum.value = state.factor; fRange.value = state.factor;
      showPanel(); renderPresets();
    },
    blank() { total.querySelector('.bt-val').textContent = '–'; },
    refresh(ctx) {
      const g = ctx.batch.grams;
      setText(total.querySelector('.bt-val'), Number.isFinite(g) ? fmtWBoth(g) : '\u2013');
      msg.hidden = !ctx.batch.error;
      msg.textContent = ctx.batch.error || '';
    },
  };
}
