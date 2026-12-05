// UI + state. SAFETY: this file never computes lye, water, superfat or EO amounts.
// Every such number shown comes from computeRecipe() output and is only formatted here.

import {
  computeRecipe, scaleRecipe, moldVolumeMl, oilsFromVolume, percentFromGrams,
  round1, gToOz, ozToG, LIMITS, WATER_DEFAULTS, QUALITY_RANGES,
} from './chem.js';
import { OILS, OIL_BY_ID, FATTY_ACIDS } from './oils.js';
import { EOS, EO_BY_ID } from './essential-oils.js';
import { buildInstructions } from './instructions.js';
import * as store from './storage.js';

const $ = (id) => document.getElementById(id);

/** Tiny DOM builder (text only, never innerHTML). */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const clear = (el) => el.replaceChildren();

// ---------- State (inputs only; always grams internally) ----------
const state = {
  unit: 'g',
  name: 'My first soap',
  batchMode: 'preset', presetG: 1000, dims: { L: 24, W: 8, H: 6, unit: 'cm' }, volumeMl: 1000, factor: 0.69,
  oilEntry: 'pct',
  rows: [{ id: 'olive', val: 40 }, { id: 'coconut-76', val: 30 }, { id: 'palm', val: 30 }], // val = % or grams per oilEntry
  superfat: LIMITS.superfat.default,
  waterMode: 'percentOfOils',
  waterValues: { ratio: WATER_DEFAULTS.ratio, concentration: WATER_DEFAULTS.concentration, percentOfOils: WATER_DEFAULTS.percentOfOils },
  eoUsage: LIMITS.eoUsage.default,
  blend: [],
  owned: store.getOwnedEos(),
  currentId: null,
  totalOilsG: NaN,
  heldPcts: null, // percentages kept while weight fields are blank (batch size invalid)
  result: null,
};

// ---------- Formatting (display only) ----------
const num = (el) => (el.value.trim() === '' ? NaN : Number(el.value));
const toG = (v) => (state.unit === 'oz' ? ozToG(v) : v);
const g1 = (g) => round1(g).toFixed(1);
const fmtW = (g) => (state.unit === 'oz' ? `${gToOz(g).toFixed(2)} oz` : `${g1(g)} g`);
const fmtWBoth = (g) => (state.unit === 'oz' ? `${gToOz(g).toFixed(2)} oz (${g1(g)} g)` : `${g1(g)} g`);
const inputWeight = (g) => (!Number.isFinite(g) ? '' : state.unit === 'oz' ? String(Number(gToOz(g).toFixed(2))) : String(round1(g)));
const fmtEo = (g) => (state.unit === 'oz' ? `${g1(g)} g (${gToOz(g).toFixed(2)} oz)` : `${g1(g)} g`); // essential oils: always grams to 0.1 g
const pct1 = (p) => (Number.isFinite(p) ? Number(p.toFixed(1)).toString() : '');
const pct2 = (p) => (Number.isFinite(p) ? Number(p.toFixed(2)).toString() : '');
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// ---------- Batch ----------
function computeBatch() {
  try {
    if (state.batchMode === 'preset') return { grams: state.presetG, error: null };
    if (state.batchMode === 'dims') {
      const { L, W, H, unit } = state.dims;
      return { grams: oilsFromVolume(moldVolumeMl(L, W, H, unit), state.factor), error: null };
    }
    return { grams: oilsFromVolume(state.volumeMl, state.factor), error: null };
  } catch (e) {
    return { grams: NaN, error: e.message };
  }
}

function renderPresets() {
  const box = $('preset-buttons');
  clear(box);
  for (const g of [500, 1000, 1500]) {
    box.append(h('button', {
      type: 'button', class: 'btn secondary', 'aria-pressed': String(state.presetG === g),
      onclick: () => { state.presetG = g; $('in-total').value = inputWeight(g); renderPresets(); update(); },
    }, state.unit === 'oz' ? `${gToOz(g).toFixed(1)} oz (${g} g)` : `${g} g`));
  }
}

// ---------- Oils ----------
function derivedPcts() {
  if (state.oilEntry === 'pct') return state.rows.map(r => r.val);
  if (state.heldPcts && state.heldPcts.length === state.rows.length) return state.heldPcts;
  try { return percentFromGrams(state.rows.map(r => ({ id: r.id, grams: r.val }))).map(r => r.pct); }
  catch { return state.rows.map(() => NaN); }
}

function setOilEntry(mode) {
  if (mode === state.oilEntry) return;
  const pcts = derivedPcts();
  const total = state.totalOilsG;
  if (mode === 'weight') {
    // Convenience conversion of the entry fields only; the engine recomputes everything.
    if (!pcts.every(Number.isFinite)) state.rows.forEach(r => { r.val = NaN; });
    else if (!(total > 0)) { state.heldPcts = pcts; state.rows.forEach(r => { r.val = NaN; }); } // keep percentages, blank weights
    else state.rows.forEach((r, i) => { r.val = total * pcts[i] / 100; });
  } else {
    state.rows.forEach((r, i) => { r.val = pcts[i]; });
    state.heldPcts = null;
  }
  state.oilEntry = mode;
  renderOilRows();
  update();
}

function renderOilList() {
  const q = $('oil-search').value.trim().toLowerCase();
  const list = $('oil-list');
  clear(list);
  const used = new Set(state.rows.map(r => r.id));
  const matches = OILS.filter(o => o.name.toLowerCase().includes(q));
  if (!matches.length) list.append(h('li', {}, 'No oils match.'));
  for (const o of matches) {
    list.append(h('li', {}, h('span', {}, o.name), used.has(o.id)
      ? h('span', { class: 'hint' }, 'added')
      : h('button', { type: 'button', class: 'btn small secondary', 'aria-label': `Add ${o.name}`, onclick: () => { state.heldPcts = null; state.rows.push({ id: o.id, val: 0 }); renderOilRows(); update(); } }, 'Add')));
  }
}

function renderOilRows() {
  const body = $('oil-rows');
  clear(body);
  const weightMode = state.oilEntry === 'weight';
  $('oil-val-head').textContent = weightMode ? state.unit : '%';
  $('oil-weight-hint').hidden = !weightMode;
  $('oil-empty').hidden = state.rows.length > 0;
  state.rows.forEach((row, i) => {
    if (!Object.hasOwn(OIL_BY_ID, row.id)) return;
    const oil = OIL_BY_ID[row.id];
    const input = h('input', {
      type: 'number', min: '0', step: 'any', inputmode: 'decimal', 'aria-label': `${oil.name} ${weightMode ? `weight in ${state.unit}` : 'percent'}`,
      value: weightMode ? inputWeight(row.val) : pct2(row.val),
      oninput: (e) => { state.heldPcts = null; const v = num(e.target); row.val = weightMode ? (Number.isFinite(v) ? toG(v) : NaN) : v; update(); },
    });
    body.append(h('tr', {},
      h('th', { scope: 'row' }, oil.name),
      h('td', { class: 'num' }, input),
      h('td', { class: 'num', dataset: { oilGrams: row.id } }, '–'),
      h('td', {}, h('button', { type: 'button', class: 'btn small danger', 'aria-label': `Remove ${oil.name}`, onclick: () => { state.heldPcts = null; state.rows.splice(i, 1); renderOilRows(); update(); } }, 'Remove')),
    ));
  });
  renderOilList();
}

/** UI convenience: proportionally rescale the entered values. The engine still validates the result. */
function normalize() {
  const vals = state.rows.map(r => r.val);
  const sum = vals.reduce((s, v) => s + v, 0);
  if (!(sum > 0) || !vals.every(Number.isFinite)) return;
  const target = state.oilEntry === 'pct' ? 100 : state.totalOilsG;
  if (!(target > 0)) return;
  state.heldPcts = null;
  state.rows.forEach(r => { r.val = r.val * target / sum; });
  renderOilRows();
  update();
}

// ---------- Engine input (inputs only) ----------
function currentRecipe() {
  const pcts = derivedPcts();
  return {
    name: state.name,
    totalOilsG: state.totalOilsG,
    oils: state.rows.map((r, i) => ({ id: r.id, pct: pcts[i] })),
    superfatPct: state.superfat,
    water: { mode: state.waterMode, value: state.waterValues[state.waterMode] },
    eo: state.blend.length ? { usagePct: state.eoUsage, blend: state.blend.map(b => ({ id: b.id, parts: b.parts })) } : null,
  };
}

// ---------- Main update ----------
function renderAll(result) {
  renderOilTotals(result);
  renderQualities(result);
  renderWarnings(result);
  renderLye(result);
  renderEO(result);
  renderCard(result);
  renderSteps(result);
}

function update() {
  let result;
  try {
    const batch = computeBatch();
    state.totalOilsG = batch.grams;
    $('batch-total').textContent = Number.isFinite(batch.grams) ? fmtWBoth(batch.grams) : '–';
    $('batch-msg').hidden = !batch.error;
    $('batch-msg').textContent = batch.error || '';
    if (state.oilEntry === 'weight' && state.heldPcts && state.totalOilsG > 0 && state.heldPcts.length === state.rows.length) {
      // Batch size became valid again: re-derive the weight entry fields from the kept percentages.
      state.rows.forEach((r, i) => { r.val = state.totalOilsG * state.heldPcts[i] / 100; });
      state.heldPcts = null;
      renderOilRows();
    }
    result = computeRecipe({ ...currentRecipe(), ownedEoIds: state.owned });
    state.result = result;
    renderAll(result);
  } catch (e) {
    // Never leave stale numbers on screen: render exactly like an invalid recipe.
    result = { ok: false, errors: [(e && e.message) || 'Unexpected error while calculating.'] };
    state.result = result;
    $('batch-msg').hidden = false;
    $('batch-msg').textContent = result.errors[0];
    try { renderAll(result); } catch { /* last resort below */ }
    for (const id of ['eo-out', 'steps-body', 'qualities', 'fatty', 'warnings']) clear($(id));
    $('qualities-wrap').hidden = true;
    $('warnings-wrap').hidden = true;
  }
  $('btn-update').disabled = !state.currentId;
}

function renderOilTotals(result) {
  const weightMode = state.oilEntry === 'weight';
  const vals = state.rows.map(r => r.val);
  const sum = vals.reduce((s, v) => s + v, 0);
  const pctSum = derivedPcts().reduce((s, v) => s + v, 0);
  const el = $('oil-total');
  let text, ok = false;
  if (!state.rows.length) text = 'Must total 100%: add at least one oil.';
  else if (!vals.every(Number.isFinite) || (weightMode && !(sum > 0))) text = weightMode ? 'Oil weights must add up to more than 0.' : 'Enter a percentage for every oil. Must total 100%.';
  else {
    ok = Math.abs(pctSum - 100) <= LIMITS.pctTolerance;
    const extra = weightMode ? ` (${fmtW(sum)} entered)` : '';
    text = ok ? `Total ${pct2(pctSum)}%${extra}: OK` : `Total ${pct2(pctSum)}%${extra}: must total 100%`;
  }
  el.textContent = text;
  el.className = `status ${ok ? 'ok' : 'bad'}`;
  $('btn-normalize').disabled = !state.rows.length;
  document.querySelectorAll('[data-oil-grams]').forEach(td => {
    const r = result.ok ? result.oils.find(o => o.id === td.dataset.oilGrams) : null;
    td.textContent = r ? fmtWBoth(r.grams) : '–';
  });
}

function renderQualities(result) {
  $('qualities-wrap').hidden = !result.ok;
  if (!result.ok) return;
  const scale = { hardness: 100, cleansing: 100, conditioning: 100, bubbly: 100, creamy: 100, iodine: 150, ins: 250 };
  const box = $('qualities');
  clear(box);
  for (const k of Object.keys(QUALITY_RANGES)) {
    const [lo, hi] = QUALITY_RANGES[k];
    const v = Math.round(result.qualities[k]);
    const inRange = v >= lo && v <= hi;
    const pos = (x) => `${Math.max(0, Math.min(100, x / scale[k] * 100))}%`;
    box.append(h('div', { class: `q-row ${inRange ? 'in' : 'out'}` },
      h('span', {}, k === 'ins' ? 'INS' : cap(k)),
      h('div', { class: 'q-bar', role: 'img', 'aria-label': `${k} ${v}, recommended ${lo} to ${hi}, ${inRange ? 'in range' : 'out of range'}` },
        h('div', { class: 'q-range', style: `left:${pos(lo)};width:${(hi - lo) / scale[k] * 100}%` }),
        h('div', { class: 'q-dot', style: `left:${pos(v)}` })),
      h('span', { class: 'q-text' }, `${v} (${lo}–${hi}) ${inRange ? 'in range' : 'out of range'}`)));
  }
  const fa = $('fatty');
  clear(fa);
  for (const k of FATTY_ACIDS) fa.append(h('li', {}, h('span', {}, cap(k)), h('span', { class: 'num' }, `${Math.round(result.qualities.fattyAcids[k])}%`)));
}

function noteItem(w) {
  return h('li', { class: w.level === 'warn' ? 'warn' : 'info' }, h('span', { class: 'tag' }, w.level === 'warn' ? 'Warning:' : 'Note:'), w.text);
}

function renderWarnings(result) {
  const list = $('warnings');
  clear(list);
  const items = result.ok ? result.warnings : [];
  $('warnings-wrap').hidden = !items.length;
  items.forEach(w => list.append(noteItem(w)));
}

function errorList(errors) {
  return h('ul', { class: 'notes', role: 'alert' }, errors.map(e => h('li', { class: 'warn' }, h('span', { class: 'tag' }, 'Error:'), e)));
}

function renderLye(result) {
  const box = $('lye-out');
  clear(box);
  if (!result.ok) {
    box.append(h('p', { class: 'msg error' }, 'Lye and water are not shown until every input is valid.'), errorList(result.errors));
    return;
  }
  box.append(h('dl', { class: 'kv big' },
    h('dt', {}, 'Sodium hydroxide (NaOH)'), h('dd', {}, fmtWBoth(result.naohG)),
    h('dt', {}, 'Water'), h('dd', {}, fmtWBoth(result.waterG)),
    h('dt', {}, 'Lye concentration'), h('dd', {}, `${result.lyeConcentrationPct.toFixed(1)}%`),
    h('dt', {}, 'Lye : water ratio'), h('dd', {}, `1 : ${result.waterToLyeRatio.toFixed(2)}`)));
}

function syncWaterInput() {
  const mode = state.waterMode;
  $('water-label').textContent = { ratio: 'Water parts per 1 part lye (1 : x)', concentration: 'Lye concentration (%)', percentOfOils: 'Water as % of oils' }[mode];
  $('in-water').value = Number.isFinite(state.waterValues[mode]) ? state.waterValues[mode] : '';
  $('in-watermode').value = mode;
  updateWaterHint();
}
function updateWaterHint() {
  const v = state.waterValues[state.waterMode];
  $('water-hint').textContent = state.waterMode === 'ratio' ? `${Number.isFinite(v) ? `Ratio 1 : ${v}. ` : ''}Typical 1 : 2 to 1 : 2.5.`
    : state.waterMode === 'concentration' ? 'Typical 28-33%. Allowed 20-40%.' : 'Typical 33-40% of oil weight.';
}

// ---------- Essential oils ----------
function renderOwned() {
  const box = $('owned-list');
  clear(box);
  for (const eo of EOS) {
    if (!Object.hasOwn(EO_BY_ID, eo.id)) continue;
    box.append(h('label', {}, h('input', {
      type: 'checkbox', checked: state.owned.includes(eo.id),
      onchange: (e) => {
        state.owned = e.target.checked ? [...state.owned, eo.id] : state.owned.filter(x => x !== eo.id);
        store.setOwnedEos(state.owned);
        renderEoSelect(); update();
      },
    }), ` ${eo.name}`));
  }
}
function renderEoSelect() {
  const sel = $('eo-select');
  clear(sel);
  const inBlend = new Set(state.blend.map(b => b.id));
  const options = EOS.filter(e => Object.hasOwn(EO_BY_ID, e.id) && state.owned.includes(e.id) && !inBlend.has(e.id));
  if (!options.length) sel.append(h('option', { value: '' }, state.owned.length ? 'All owned oils are in the blend' : 'Tick oils you own first'));
  options.forEach(e => sel.append(h('option', { value: e.id }, e.name)));
  $('btn-eo-add').disabled = !options.length;
}
function addToBlend(id, parts = 1) {
  if (!Object.hasOwn(EO_BY_ID, id) || state.blend.some(b => b.id === id)) return;
  if (!state.owned.includes(id)) { state.owned.push(id); store.setOwnedEos(state.owned); renderOwned(); }
  state.blend.push({ id, parts });
  renderBlendRows(); update();
}
function renderBlendRows() {
  const body = $('blend-rows');
  clear(body);
  $('blend-table').hidden = !state.blend.length;
  $('blend-empty').hidden = state.blend.length > 0;
  state.blend.forEach((b, i) => {
    if (!Object.hasOwn(EO_BY_ID, b.id)) return;
    const eo = EO_BY_ID[b.id];
    body.append(h('tr', {},
      h('th', { scope: 'row' }, eo.name),
      h('td', { class: 'num' }, h('input', {
        type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: Number.isFinite(b.parts) ? String(b.parts) : '', 'aria-label': `${eo.name} parts`,
        oninput: (e) => { b.parts = num(e.target); update(); },
      })),
      h('td', {}, h('button', { type: 'button', class: 'btn small danger', 'aria-label': `Remove ${eo.name}`, onclick: () => { state.blend.splice(i, 1); renderBlendRows(); update(); } }, 'Remove'))));
  });
  renderEoSelect();
}

function renderEO(result) {
  const box = $('eo-out');
  clear(box);
  if (!state.blend.length) return;
  if (!result.ok) { box.append(h('p', { class: 'msg error' }, 'Essential oil amounts are not shown until every input is valid.')); return; }
  const eo = result.eo;
  if (!eo) return;
  const rows = eo.items.map(i => h('tr', {},
    h('th', { scope: 'row' }, i.name, i.trace === 'accelerates' ? h('span', { class: 'badge warn' }, 'accelerates trace') : null, i.clamped ? h('span', { class: 'badge warn' }, 'clamped') : null),
    h('td', {}, i.note), h('td', {}, i.tier),
    h('td', { class: 'num' }, `${i.sharePct.toFixed(1)}%`), h('td', { class: 'num' }, `${i.targetPct.toFixed(2)}%`),
    h('td', { class: 'num' }, `${i.pct.toFixed(2)}%`), h('td', { class: 'num' }, fmtEo(i.grams)),
    h('td', { class: 'num' }, i.noData ? h('span', { class: 'badge', title: 'No max-usage data. Only the overall 5% ceiling applies.' }, 'no data') : h('span', { title: i.maxBasis }, `${i.maxPct}%`))));
  box.append(
    h('p', {}, 'Blend retention: ', h('strong', {}, eo.tier)),
    h('div', { class: 'table-wrap' }, h('table', { class: 'data' },
      h('thead', {}, h('tr', {}, ['Essential oil', 'Note', 'Retention'].map(t => h('th', { scope: 'col' }, t)), ['Share', 'Target', 'Applied', 'Grams', 'Max'].map(t => h('th', { scope: 'col', class: 'r' }, t)))),
      h('tbody', {}, rows),
      h('tfoot', {}, h('tr', {}, h('th', { scope: 'row', colspan: 5 }, 'Total'), h('td', { class: 'num' }, `${eo.totalPct.toFixed(2)}%`), h('td', { class: 'num' }, fmtEo(eo.totalG)), h('td'))))),
    h('p', { class: 'hint' }, 'Max is the dermal maximum as % of oil weight (Tisserand & Young 2014). Hover a maximum for its basis.'));
  if (eo.suggestions.length) box.append(suggestionList(eo.suggestions));
}

function suggestionList(suggestions) {
  return h('ul', { class: 'notes' }, suggestions.map(s => h('li', { class: 'suggest' },
    h('span', { class: 'tag' }, 'Suggestion:'), s.text,
    s.anchorIds && s.anchorIds.length ? h('div', { class: 'btn-row' }, s.anchorIds.filter(id => Object.hasOwn(EO_BY_ID, id)).map(id => h('button', {
      type: 'button', class: 'btn small secondary no-print',
      onclick: () => {
        // Blend ratio only (not a safety quantity): parts = sum/3 makes the new oil ~25% of the blend.
        const sum = state.blend.reduce((t, b) => t + (Number.isFinite(b.parts) && b.parts > 0 ? b.parts : 0), 0);
        addToBlend(id, Math.max(0.1, Number((sum / 3).toFixed(2))));
      },
    }, `Add ${EO_BY_ID[id].name} (~25%)`))) : null)));
}

// ---------- Recipe card ----------
const row = (label, value) => [h('dt', {}, label), h('dd', {}, value)];

function renderCard(result) {
  const box = $('card-body');
  clear(box);
  box.append(h('p', {}, h('strong', { class: 'card-name' }, state.name || 'Untitled recipe')));
  if (!result.ok) {
    box.append(h('p', { class: 'msg error' }, 'No lye or water amounts can be shown until the problems below are fixed.'), errorList(result.errors));
    return;
  }
  box.append(
    h('dl', { class: 'kv' }, row('Total oils', fmtWBoth(result.totalOilsG))),
    h('div', { class: 'table-wrap card-oils' }, h('table', { class: 'data' },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Oil'), h('th', { scope: 'col', class: 'r' }, '%'), h('th', { scope: 'col', class: 'r' }, 'Weight'))),
      h('tbody', {}, result.oils.map(o => h('tr', {}, h('td', {}, o.name), h('td', { class: 'num' }, `${pct1(o.pct)}%`), h('td', { class: 'num' }, fmtWBoth(o.grams))))))),
    h('dl', { class: 'kv big' },
      row('Sodium hydroxide (NaOH)', fmtWBoth(result.naohG)),
      row('Distilled water', fmtWBoth(result.waterG)),
      row('Superfat', `${pct1(result.superfatPct)}%`),
      row('Lye concentration', `${result.lyeConcentrationPct.toFixed(1)}%`),
      row('Lye : water', `1 : ${result.waterToLyeRatio.toFixed(2)}`)));
  if (result.eo) {
    box.append(h('h3', {}, 'Essential oils'),
      h('dl', { class: 'kv' }, result.eo.items.flatMap(i => row(`${i.name} (${i.pct.toFixed(2)}%)${i.clamped ? ' - clamped' : ''}`, fmtEo(i.grams))),
        row('Total essential oils', `${fmtEo(result.eo.totalG)} (${result.eo.totalPct.toFixed(2)}%)`), row('Blend retention', result.eo.tier)));
  }
  const q = result.qualities;
  box.append(h('h3', {}, 'Soap qualities'),
    h('p', { class: 'num' }, Object.keys(QUALITY_RANGES).map(k => `${k === 'ins' ? 'INS' : cap(k)} ${Math.round(q[k])}`).join(' · ')));
  if (result.warnings.length) box.append(h('h3', {}, 'Warnings'), h('ul', { class: 'notes' }, result.warnings.map(noteItem)));
  if (result.suggestions.length) box.append(h('h3', {}, 'Suggestions'), suggestionList(result.suggestions));
  box.append(h('p', { class: 'hint' }, 'Verify on a second calculator before your first batch. Oil values from SoapCalc.'));
}

function renderSteps(result) {
  const box = $('steps-body');
  clear(box);
  if (!result.ok) { box.append(h('p', { class: 'hint' }, 'Instructions with your amounts appear here once the recipe is valid.')); return; }
  box.append(h('ol', { class: 'steps' }, buildInstructions(result, fmtWBoth, fmtEo).map(s => h('li', {}, h('strong', {}, s.title), s.text))));
}

// ---------- Recipes (save / load) ----------
const SAVE_FAIL = 'Could not save \u2014 storage full or blocked. Export the recipe as JSON instead.';
function msg(text, kind = '') { const el = $('rec-msg'); el.textContent = text; el.className = `msg ${kind}`; }

function loadRecipe(r, id = null) {
  state.name = r.name;
  state.batchMode = 'preset'; state.presetG = r.totalOilsG;
  state.oilEntry = 'pct';
  state.rows = r.oils.map(o => ({ id: o.id, val: o.pct }));
  state.superfat = r.superfatPct;
  state.waterMode = r.water.mode; state.waterValues[r.water.mode] = r.water.value;
  state.eoUsage = r.eo ? r.eo.usagePct : LIMITS.eoUsage.default;
  state.blend = r.eo ? r.eo.blend.map(b => ({ id: b.id, parts: b.parts })) : [];
  state.heldPcts = null;
  let changed = false;
  for (const b of state.blend) if (Object.hasOwn(EO_BY_ID, b.id) && !state.owned.includes(b.id)) { state.owned.push(b.id); changed = true; }
  if (changed) store.setOwnedEos(state.owned);
  state.currentId = id;
  syncAll();
  update();
}

function renderSaved() {
  const list = $('saved-list');
  clear(list);
  const all = store.listRecipes();
  if (!all.length) { list.append(h('li', {}, h('span', { class: 'hint' }, 'No saved recipes yet.'))); return; }
  for (const r of all) {
    list.append(h('li', { class: r.id === state.currentId ? 'current' : '' },
      h('span', {}, h('strong', {}, r.name), ' ', h('span', { class: 'meta' }, `${new Date(r.savedAt).toLocaleDateString()}, ${fmtW(r.recipe.totalOilsG)} oils`)),
      h('span', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn small', onclick: () => { loadRecipe(r.recipe, r.id); msg(`Loaded "${r.name}".`, 'ok'); renderSaved(); } }, 'Load'),
        h('button', { type: 'button', class: 'btn small secondary', onclick: () => { const n = window.prompt('New name', r.name); if (n && n.trim()) { if (!store.renameRecipe(r.id, n)) { msg(SAVE_FAIL, 'error'); return; } if (state.currentId === r.id) { state.name = n.trim(); $('in-name').value = state.name; update(); } renderSaved(); } } }, 'Rename'),
        h('button', { type: 'button', class: 'btn small secondary', onclick: () => { if (!store.duplicateRecipe(r.id)) { msg(SAVE_FAIL, 'error'); return; } renderSaved(); msg(`Duplicated "${r.name}".`, 'ok'); } }, 'Duplicate'),
        h('button', { type: 'button', class: 'btn small danger', onclick: () => { if (window.confirm(`Delete "${r.name}"? This cannot be undone.`)) { if (!store.deleteRecipe(r.id)) { msg(SAVE_FAIL, 'error'); return; } if (state.currentId === r.id) state.currentId = null; renderSaved(); update(); } } }, 'Delete'))));
  }
}

function saveCurrent(updateExisting) {
  const rec = currentRecipe();
  rec.name = (state.name || '').trim() || 'Untitled recipe';
  if (!Number.isFinite(rec.totalOilsG)) { msg('Fix the batch size before saving.', 'error'); return; }
  const s = store.sanitizeRecipe(rec);
  if (!s.ok) { msg(s.error, 'error'); return; }
  if (updateExisting && state.currentId) {
    if (!store.updateRecipe(state.currentId, s.recipe)) { msg(SAVE_FAIL, 'error'); return; }
    msg('Updated.', 'ok');
  } else {
    const saved = store.saveRecipe(rec.name, s.recipe);
    if (!saved) { msg(SAVE_FAIL, 'error'); return; }
    state.currentId = saved.id; msg(`Saved "${saved.name}".`, 'ok');
  }
  renderSaved(); update();
}

function scaleCurrent() {
  const v = num($('in-scale'));
  try {
    const s = store.sanitizeRecipe(currentRecipe());
    if (!s.ok) throw new Error(s.error);
    const scaled = scaleRecipe(s.recipe, toG(v));
    // A scaled recipe is a new, unsaved recipe.
    loadRecipe({ ...scaled, name: `${s.recipe.name} (scaled to ${g1(scaled.totalOilsG)} g)`.slice(0, 100) }, null);
    $('in-scale').value = '';
    msg(`Scaled to ${fmtW(scaled.totalOilsG)} of oils. Save to keep it.`, 'ok');
  } catch (e) { msg(e.message, 'error'); }
}

function exportCurrent() {
  const rec = currentRecipe();
  rec.name = (state.name || '').trim() || 'Untitled recipe';
  try {
    const text = store.exportRecipe(rec);
    $('in-json').value = text;
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: `${rec.name.replace(/[^\w-]+/g, '_')}.json` });
    document.body.append(a); a.click(); a.remove();
    msg('Exported (also shown in the box above).', 'ok');
  } catch (e) { msg(e.message, 'error'); }
}
function importText(text) {
  const res = store.importRecipe(text);
  if (!res.ok) { msg(res.error, 'error'); return; }
  loadRecipe(res.recipe, null);
  msg(`Imported "${res.recipe.name}". Save it to keep it.`, 'ok');
}

// ---------- Static inputs ----------
function syncAll() {
  document.querySelectorAll('.unit-label').forEach(el => { el.textContent = state.unit; });
  document.querySelector(`input[name=unit][value=${state.unit}]`).checked = true;
  document.querySelector(`input[name=batchmode][value=${state.batchMode}]`).checked = true;
  document.querySelector(`input[name=oilentry][value=${state.oilEntry}]`).checked = true;
  $('in-name').value = state.name;
  $('in-total').value = inputWeight(state.presetG);
  $('in-L').value = state.dims.L; $('in-W').value = state.dims.W; $('in-H').value = state.dims.H; $('in-dimunit').value = state.dims.unit;
  $('in-volume').value = state.volumeMl;
  $('in-factor').value = state.factor; $('in-factor-range').value = state.factor;
  $('in-sf').value = state.superfat; $('in-sf-range').value = state.superfat;
  $('in-eo-usage').value = state.eoUsage; $('in-eo-range').value = state.eoUsage;
  showBatchPanel();
  syncWaterInput();
  renderPresets(); renderOilRows(); renderBlendRows(); renderOwned(); renderSaved();
}
function showBatchPanel() {
  $('batch-preset').hidden = state.batchMode !== 'preset';
  $('batch-dims').hidden = state.batchMode !== 'dims';
  $('batch-volume').hidden = state.batchMode !== 'volume';
  $('factor-wrap').hidden = state.batchMode === 'preset';
}

function linkSlider(rangeId, numId, key) {
  const range = $(rangeId), n = $(numId);
  range.addEventListener('input', () => { n.value = range.value; state[key] = Number(range.value); update(); });
  n.addEventListener('input', () => { const v = num(n); state[key] = v; if (Number.isFinite(v)) range.value = v; update(); });
}

function wire() {
  document.querySelectorAll('input[name=unit]').forEach(r => r.addEventListener('change', () => { state.unit = r.value; $('in-scale').value = ''; syncAll(); update(); }));
  document.querySelectorAll('input[name=batchmode]').forEach(r => r.addEventListener('change', () => { state.batchMode = r.value; showBatchPanel(); update(); }));
  document.querySelectorAll('input[name=oilentry]').forEach(r => r.addEventListener('change', () => setOilEntry(r.value)));
  $('in-total').addEventListener('input', (e) => { const v = num(e.target); state.presetG = Number.isFinite(v) ? toG(v) : NaN; renderPresets(); update(); });
  for (const k of ['L', 'W', 'H']) $(`in-${k}`).addEventListener('input', (e) => { state.dims[k] = num(e.target); update(); });
  $('in-dimunit').addEventListener('change', (e) => { state.dims.unit = e.target.value; update(); });
  $('in-volume').addEventListener('input', (e) => { state.volumeMl = num(e.target); update(); });
  linkSlider('in-factor-range', 'in-factor', 'factor');
  linkSlider('in-sf-range', 'in-sf', 'superfat');
  linkSlider('in-eo-range', 'in-eo-usage', 'eoUsage');
  $('oil-search').addEventListener('input', renderOilList);
  $('btn-normalize').addEventListener('click', normalize);
  $('in-watermode').addEventListener('change', (e) => { state.waterMode = e.target.value; syncWaterInput(); update(); });
  $('in-water').addEventListener('input', (e) => { state.waterValues[state.waterMode] = num(e.target); updateWaterHint(); update(); });
  $('btn-eo-add').addEventListener('click', () => { const id = $('eo-select').value; if (id) addToBlend(id, 1); });
  $('in-name').addEventListener('input', (e) => { state.name = e.target.value; update(); });
  $('btn-save').addEventListener('click', () => saveCurrent(false));
  $('btn-update').addEventListener('click', () => saveCurrent(true));
  $('btn-scale').addEventListener('click', scaleCurrent);
  $('btn-export').addEventListener('click', exportCurrent);
  $('btn-import').addEventListener('click', () => importText($('in-json').value));
  $('in-file').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const text = await f.text(); $('in-json').value = text; importText(text); e.target.value = '';
  });
  $('btn-print').addEventListener('click', () => window.print());
}

wire();
syncAll();
update();
