// Step 3: superfat, water method, lye and water results, "lye into water" callout.

import { LIMITS } from '../chem.js';
import { h, setText, renderIfChanged } from './dom.js';
import { state, ui, num } from './state.js';
import { fmtWBoth } from './format.js';
import { sliderPair, noteItem, errorList } from './shared.js';
import { lyeCallout } from './art.js';

const MODES = [
  { id: 'ratio', label: 'Lye : water ratio', field: 'Water parts per 1 part lye (1 : x)' },
  { id: 'concentration', label: 'Lye concentration', field: 'Lye concentration (%)' },
  { id: 'percentOfOils', label: '% of oils', field: 'Water as % of oils' },
];

export function createStepLye() {
  const sf = sliderPair({ id: 'in-sf', min: LIMITS.superfat.min, max: LIMITS.superfat.max, step: 0.5, label: 'Superfat (%)', key: 'superfat' });
  const radios = {};
  const seg = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Water method' },
    ...MODES.map(m => h('label', {}, radios[m.id] = h('input', { type: 'radio', name: 'watermode', value: m.id, onchange: () => { state.waterMode = m.id; syncWater(); ui.update(); } }), h('span', {}, m.label))));
  const waterLabel = h('span', {});
  const waterIn = h('input', { type: 'number', id: 'in-water', min: '0', step: 'any', inputmode: 'decimal', oninput: (e) => { state.waterValues[state.waterMode] = num(e.target); syncHint(); ui.update(); } });
  const hint = h('p', { class: 'hint' });

  const tile = (label, cls = '') => { const v = h('strong', { class: 'num' }, '\u2013'); return { v, el: h('div', { class: `tile ${cls}` }, h('span', { class: 'tile-label' }, label), v) }; };
  const tNaoh = tile('Sodium hydroxide (NaOH)', 'hero'), tWater = tile('Distilled water', 'hero'), tConc = tile('Lye concentration'), tRatio = tile('Lye : water ratio');
  const tiles = h('div', { class: 'tiles' }, tNaoh.el, tWater.el, tConc.el, tRatio.el);
  const errBox = h('div', { class: 'err-box', hidden: true });
  const warnList = h('ul', { class: 'notes' });
  const warnBox = h('div', { hidden: true }, warnList);

  const callout = h('div', { class: 'callout' }, lyeCallout(),
    h('div', {}, h('strong', { class: 'callout-title' }, 'Always add lye to water, never water to lye.'),
      h('p', {}, 'Pour the lye slowly into the water and stir. Adding water onto lye can erupt and splash. Use stainless steel or PP#5 plastic, never aluminum or glass.')));

  function syncWater() {
    const m = MODES.find(x => x.id === state.waterMode);
    radios[m.id].checked = true;
    waterLabel.textContent = m.field;
    const v = state.waterValues[m.id];
    waterIn.value = Number.isFinite(v) ? v : '';
    syncHint();
  }
  function syncHint() {
    const v = state.waterValues[state.waterMode];
    hint.textContent = state.waterMode === 'ratio' ? `${Number.isFinite(v) ? `Ratio 1 : ${v}. ` : ''}Typical 1 : 2 to 1 : 2.5.`
      : state.waterMode === 'concentration' ? 'Typical 28\u201333%. Allowed 20\u201340%.' : 'Typical 33\u201340% of oil weight.';
  }

  const el = h('div', { class: 'step-body' },
    h('p', { class: 'lead' }, 'Set how gentle the bar is (superfat) and how much water dissolves the lye.'),
    h('div', { class: 'two-col' },
      h('div', {},
        h('label', { class: 'field', for: 'in-sf' }, 'Superfat (%, 0\u201315)'), sf.el,
        h('p', { class: 'hint' }, 'Superfat leaves some oil unsaponified for a gentler bar. 5% is a good start.'),
        h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Water method'), seg),
        h('label', { class: 'field' }, waterLabel, waterIn), hint),
      h('div', {}, h('h3', { class: 'first' }, 'Your lye solution'), errBox, tiles, warnBox)),
    callout);

  let played = false;
  return {
    el,
    sync() { sf.set(state.superfat); syncWater(); },
    onShow() { if (!played) { played = true; callout.classList.add('play'); } },
    blank() { for (const t of [tNaoh, tWater, tConc, tRatio]) t.v.textContent = '–'; },
    refresh(ctx) {
      const { result } = ctx;
      errBox.hidden = result.ok;
      tiles.hidden = !result.ok;
      renderIfChanged(errBox, result.ok ? '' : JSON.stringify(result.errors), (box) => { if (!result.ok) box.append(h('p', { class: 'msg error' }, 'Lye and water are not shown until every input is valid.'), errorList(result.errors)); });
      if (result.ok) {
        setText(tNaoh.v, fmtWBoth(result.naohG)); setText(tWater.v, fmtWBoth(result.waterG));
        setText(tConc.v, `${result.lyeConcentrationPct.toFixed(1)}%`); setText(tRatio.v, `1 : ${result.waterToLyeRatio.toFixed(2)}`);
      } else {
        // Never keep stale amounts in the DOM, even hidden.
        for (const t of [tNaoh, tWater, tConc, tRatio]) t.v.textContent = '–';
      }
      const items = result.ok ? result.warnings.filter(w => /^(lye-|sf-zero|large-batch)/.test(w.code)) : [];
      warnBox.hidden = !items.length;
      renderIfChanged(warnList, JSON.stringify(items.map(w => w.text)), (box) => items.forEach(w => box.append(noteItem(w))));
    },
  };
}
