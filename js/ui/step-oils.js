// Step 2: oils (templates, picker, rows, oil-mix chart, qualities, fatty acids, warnings).

import { LIMITS, QUALITY_RANGES } from '../chem.js';
import { OILS, OIL_BY_ID, FATTY_ACIDS } from '../oils.js';
import { designOils, GOALS, DESIGN_KEYS, OIL_CAPS } from '../optimizer.js';
import * as store from '../storage.js';
import { h, clear, renderIfChanged, keepFocus, uid } from './dom.js';
import { state, ui, num, derivedPcts, OIL_MODE_KEY } from './state.js';
import { QUALITY_LABELS, copyTargets, toggleOwned, parseLockInput, pruneLocks, buildDesignInput, mapDesignRows, activeGoal, readText, valueText, unreachableText } from './design.js';
import { fmtW, fmtWBoth, inputWeight, pct2, cap, toG } from './format.js';
import { createMixBar, createQualityBars } from './charts.js';
import { oilSegments, noteItem, errorList, rowColor } from './shared.js';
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
  // ---------- "Design for me" ----------
  const D = state.design;
  const modeRadios = {};
  const modeSeg = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'How to choose oil percentages' },
    ...[['design', 'Design for me'], ['manual', 'Set % myself']].map(([v, t]) => h('label', {}, modeRadios[v] = h('input', { type: 'radio', name: 'oilmode', value: v, onchange: () => setMode(v) }), h('span', {}, t))));
  const ownedBox = h('div', { class: 'chip-grid', role: 'group', 'aria-label': 'Oils I have' });
  const ownedChips = {};
  for (const o of OILS) {
    const c = OIL_CAPS[o.id];
    ownedChips[o.id] = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', 'data-key': `own-${o.id}`, onclick: () => changeOwned(toggleOwned(D.owned, o.id)) },
      o.name, c ? h('span', { class: 'chip-cap' }, `\u2264${c}%`) : null);
    ownedBox.append(ownedChips[o.id]);
  }
  const goalBtns = {};
  const goalBox = h('div', { class: 'chip-row', role: 'group', 'aria-label': 'Goal' });
  for (const [key, g] of Object.entries(GOALS)) {
    goalBtns[key] = h('button', { type: 'button', class: 'chip tpl', 'aria-pressed': 'false', title: g.description, onclick: () => pickGoal(key) }, h('strong', {}, g.label), h('span', { class: 'chip-sub' }, g.description));
    goalBox.append(goalBtns[key]);
  }
  const customTag = h('span', { class: 'dz-custom', hidden: true }, 'Custom targets');
  const qRows = {};
  const slidersBox = h('div', { class: 'dz-sliders' });
  for (const k of DESIGN_KEYS) {
    const [lo, hi] = QUALITY_RANGES[k];
    const id = uid('dz');
    const input = h('input', { type: 'range', min: '0', max: '100', step: '1', id, class: 'dz-input', value: String(D.targets[k]), oninput: (e) => onSlider(k, Number(e.target.value), false), onchange: () => { schedule(true); } });
    const marker = h('div', { class: 'dz-marker', 'aria-hidden': 'true' });
    const read = h('span', { class: 'dz-read num' });
    const care = h('input', { type: 'checkbox', onchange: (e) => { if (e.target.checked) D.dontCare[k] = true; else delete D.dontCare[k]; clearSnapshot(); renderDesignUI(); schedule(); } });
    const note = h('div', { class: 'dz-note', hidden: true });
    const row = h('div', { class: 'dz-row' },
      h('div', { class: 'dz-head' }, h('label', { class: 'dz-name', for: id }, QUALITY_LABELS[k]), read, h('label', { class: 'dz-care' }, care, " Don't care")),
      h('div', { class: 'dz-slider' },
        h('div', { class: 'dz-track', 'aria-hidden': 'true' }, h('div', { class: 'dz-band', style: `left:calc(12px + (100% - 24px) * ${lo / 100});width:calc((100% - 24px) * ${(hi - lo) / 100})` })),
        input, marker), note);
    qRows[k] = { row, input, marker, read, care, note };
    slidersBox.append(row);
  }
  const droppedNote = h('p', { class: 'hint dz-dropped', hidden: true });
  const designErr = h('div', { class: 'dz-err', hidden: true });
  const unlockBtn = h('button', { type: 'button', class: 'btn secondary small', onclick: () => { D.locks = {}; clearSnapshot(); renderRows(); updateUnlockBtn(); schedule(); } }, 'Unlock all');
  const lockErr = h('p', { class: 'msg error', role: 'alert', hidden: true });
  const gapLive = h('div', { class: 'sr-only', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const undoBtn = h('button', { type: 'button', class: 'btn secondary small', onclick: undoDesign }, 'Undo');
  const undoBox = h('p', { class: 'hint dz-undo', hidden: true }, undoBtn, ' Restore my previous oils');
  const designPanel = h('div', { class: 'design-panel', hidden: true },
    h('p', { class: 'hint first-hint' }, 'Move a slider and the oil percentages update automatically. Lye and water are recalculated from the new oils every time.'),
    h('h4', {}, 'Oils I have'), ownedBox,
    h('h4', {}, 'What I want'), goalBox, customTag,
    slidersBox, gapLive, droppedNote, designErr, undoBox);

  const entryBox = h('div', { class: 'row-between' }, entry);
  const addBox = h('div', {}, h('h3', {}, 'Add more oils'), h('label', { class: 'field search' }, 'Search oils', search), picker);
  const mix = createMixBar({ toggle: true, label: 'Oil mix' });
  const quals = createQualityBars();
  const faList = h('ul', { class: 'fa-list' });
  const qualsBox = h('div', { hidden: true }, h('h3', {}, 'Soap qualities'), h('p', { class: 'hint' }, 'The shaded band is the usual recommended range. The line is your recipe.'), quals.el, h('h3', {}, 'Fatty acid profile'), faList);
  const warnList = h('ul', { class: 'notes' });
  const warnBox = h('div', { hidden: true }, h('h3', {}, 'Warnings'), warnList);
  const mixNote = h('p', { class: 'hint' });

  const table = h('table', { class: 'data oil-table' },
    h('caption', { class: 'sr-only' }, 'Oils in this recipe'),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Oil'), valHead, h('th', { scope: 'col', class: 'r' }, 'Weight'), h('th', { scope: 'col', class: 'lock-col' }, h('span', { class: 'sr-only' }, 'Lock')), h('th', { scope: 'col' }, h('span', { class: 'sr-only' }, 'Remove')))), tbody);

  let weightCells = [];
  let rowRefs = [];

  function applyTemplate(t) {
    if (state.oilMode !== 'manual') setMode('manual', { quiet: true });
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
    weightHint.hidden = designing() || !weightMode;
    empty.hidden = state.rows.length > 0;
    table.hidden = state.rows.length === 0;
    clear(tbody);
    weightCells = [];
    rowRefs = [];
    table.classList.toggle('is-design', designing());
    state.rows.forEach((row, i) => {
      if (!Object.hasOwn(OIL_BY_ID, row.id)) return;
      const oil = OIL_BY_ID[row.id];
      const input = h('input', {
        type: 'number', min: '0', step: 'any', inputmode: 'decimal', 'aria-label': `${oil.name} ${weightMode ? `weight in ${state.unit}` : 'percent'}`, 'data-key': `pct-${row.id}`,
        value: weightMode ? inputWeight(row.val) : pct2(row.val),
        onchange: (e) => { if (designing()) lockFromInput(row.id, e.target); },
        oninput: (e) => {
          if (designing()) return; // design mode: the typed value is applied on change (blur / Enter)
          const v = num(e.target);
          state.heldPcts = null; row.val = weightMode ? (Number.isFinite(v) ? toG(v) : NaN) : v; ui.update();
        },
      });
      const lockBtn = h('button', { type: 'button', class: 'icon-btn lock-btn', 'aria-pressed': 'false', 'data-key': `lock-${row.id}`, onclick: () => toggleLock(row.id) });
      const wcell = h('td', { class: 'num r oil-wt' }, '\u2013');
      weightCells[i] = wcell;
      tbody.append(h('tr', {},
        h('th', { scope: 'row' }, h('span', { class: 'dot', 'data-row': i }), oil.name),
        h('td', { class: 'num r' }, input), wcell,
        h('td', { class: 'lock-col' }, lockBtn),
        h('td', {}, h('button', { type: 'button', class: 'btn small danger', 'data-key': `rm-${row.id}`, 'aria-label': `Remove ${oil.name}`, onclick: () => removeRow(i) }, 'Remove'))));
      rowRefs[i] = { id: row.id, input, lockBtn };
      decorateLock(rowRefs[i]);
    });
    tbody.querySelectorAll('.dot').forEach(d => { d.style.background = rowColor(Number(d.dataset.row)); });
    normBtn.disabled = !state.rows.length;
    renderPicker();
  }

  // ---------- design-mode logic ----------
  // SAFETY: designOils() only returns percentages; they are written into state.rows and the normal
  // update() pipeline computes lye, water and grams from them via computeRecipe().
  const designing = () => state.oilMode === 'design';
  let timer = 0;
  let pendingLocks = null; // locks to restore if the re-solve fails after a typed lock

  function removeRow(i) {
    const id = state.rows[i]?.id;
    if (designing()) {
      if (!id) return;
      changeOwned(D.owned.filter(x => x !== id));
      // The Remove button disappears when the table is rebuilt: move focus to the oil's chip now.
      (ownedChips[id] || tbody.querySelector('input'))?.focus();
      return;
    }
    state.heldPcts = null; state.rows.splice(i, 1); renderRows(); ui.update();
  }

  function decorateLock(ref) {
    const oil = OIL_BY_ID[ref.id];
    const locked = Object.hasOwn(D.locks, ref.id);
    const row = state.rows.find(r => r.id === ref.id);
    const shown = locked ? D.locks[ref.id] : Math.round(row?.val ?? 0);
    ref.lockBtn.setAttribute('aria-pressed', String(locked));
    ref.lockBtn.setAttribute('aria-label', `Lock ${oil.name} at ${shown}%`);
    ref.lockBtn.title = locked ? `Locked at ${shown}%. Click to unlock.` : `Lock ${oil.name} at ${shown}%`;
    clear(ref.lockBtn); ref.lockBtn.append(uiIcon(locked ? 'lock' : 'unlock', 20));
  }

  function toggleLock(id) {
    if (Object.hasOwn(D.locks, id)) delete D.locks[id];
    else { const r = parseLockInput(String(Math.round(state.rows.find(r => r.id === id)?.val))); if (!r.ok) return; D.locks[id] = r.value; }
    clearSnapshot(); setLockErr('');
    rowRefs.forEach(decorateLock);
    updateUnlockBtn();
    schedule();
  }
  function setLockErr(text) { lockErr.textContent = text; lockErr.hidden = !text; }
  /** A typed oil % in design mode (on change): lock it as a whole number, or explain and put the old value back. */
  function lockFromInput(id, input) {
    const r = parseLockInput(input.value);
    if (!r.ok) {
      setLockErr(r.error);
      const row = state.rows.find(x => x.id === id);
      input.value = pct2(row ? row.val : NaN);
      return;
    }
    setLockErr('');
    clearSnapshot();
    input.value = String(r.value);
    if (!pendingLocks) pendingLocks = { ...D.locks };
    D.locks[id] = r.value;
    rowRefs.forEach(decorateLock);
    updateUnlockBtn();
    schedule();
  }
  function updateUnlockBtn() {
    const hide = !designing() || !Object.keys(D.locks).length;
    // Never hide a focused button: hand focus to the first lock button (or the table) first.
    if (hide && !unlockBtn.hidden && document.activeElement === unlockBtn) (rowRefs[0]?.lockBtn || tbody.querySelector('input') || modeRadios.design).focus({ preventScroll: true });
    unlockBtn.hidden = hide;
  }

  function changeOwned(next) {
    clearSnapshot(); setLockErr('');
    D.owned = next;
    D.locks = pruneLocks(D.locks, next);
    store.setOwnedOils(next);
    renderDesignUI();
    schedule();
  }
  function pickGoal(key) { clearSnapshot(); D.targets = copyTargets(GOALS[key].targets); for (const k of DESIGN_KEYS) qRows[k].input.value = String(D.targets[k]); renderDesignUI(); schedule(); }
  function onSlider(k, v, suggest) { clearSnapshot(); D.targets[k] = v; renderDesignUI(); schedule(suggest); }
  // suggest=false while a slider is being dragged (skips the slower "oils that would help" search).
  function schedule(suggest = true) { clearTimeout(timer); timer = setTimeout(() => runDesign({ suggest }), 120); }

  // Snapshot of the oils before "Design for me" overwrote them (for Undo). Cleared by any later change.
  let snapshot = null;
  let lastGood = false; // a design has been applied since entering design mode
  function clearSnapshot() { if (snapshot) { snapshot = null; undoBox.hidden = true; } }
  function undoDesign() {
    const snap = snapshot;
    if (!snap) return;
    snapshot = null; undoBox.hidden = true;
    clearTimeout(timer); pendingLocks = null; setLockErr('');
    state.oilEntry = snap.oilEntry; state.heldPcts = snap.heldPcts ? [...snap.heldPcts] : null;
    state.rows = snap.rows.map(r => ({ ...r }));
    try { setMode('manual', { quiet: true }); }
    finally { ui.update(); }
    modeRadios.manual.focus({ preventScroll: true });
  }

  /** Solve now. On success write the percentages into state.rows and run the normal update. On failure change nothing. */
  function runDesign({ update = true, suggest = true } = {}) {
    clearTimeout(timer);
    if (!designing()) return;
    const res = designOils(buildDesignInput({ owned: D.owned, targets: D.targets, dontCare: D.dontCare, locks: D.locks, suggest }));
    if (res.ok) {
      const newRows = mapDesignRows(state.rows, res.oils); // computed first: nothing changes if this throws
      D.result = res; D.errors = []; lastGood = true;
      try {
        state.oilEntry = 'pct'; state.heldPcts = null;
        state.rows = newRows;
        for (const o of res.oils) if (!o.locked) delete D.locks[o.id];
        pendingLocks = null;
        syncRows();
        renderDesignUI();
      } finally {
        if (update) ui.update(); // rows changed: the lye/water numbers must be recomputed
      }
    } else {
      D.result = null; D.errors = res.errors;
      if (pendingLocks) { D.locks = pendingLocks; syncRows(true); }
      pendingLocks = null;
      renderDesignUI();
      if (update) ui.update();
    }
  }

  /** Bring the oil table in line with state.rows. In place when the oils are the same (keeps focus), otherwise rebuild. */
  function syncRows(force = false) {
    const same = rowRefs.length === state.rows.length && rowRefs.every((r, i) => r.id === state.rows[i].id);
    if (!same) { keepFocus(el, renderRows, tbody.querySelector('input')); return; }
    rowRefs.forEach((r, i) => {
      if (force || document.activeElement !== r.input) r.input.value = pct2(state.rows[i].val);
      decorateLock(r);
    });
    updateUnlockBtn();
  }

  function setMode(mode, { quiet = false } = {}) {
    modeRadios[mode].checked = true;
    if (mode === state.oilMode && !quiet) { applyModeUI(); return; }
    const entering = mode === 'design' && state.oilMode !== 'design';
    if (entering) snapshot = { rows: state.rows.map(r => ({ ...r })), oilEntry: state.oilEntry, heldPcts: state.heldPcts ? [...state.heldPcts] : null };
    state.oilMode = mode;
    try { sessionStorage.setItem(OIL_MODE_KEY, mode); } catch { /* private mode */ }
    if (mode === 'design') {
      if (state.oilEntry !== 'pct') setOilEntry('pct');
      mergeRowsIntoOwned();
      D.locks = {}; D.result = null; D.errors = []; lastGood = false; setLockErr('');
      applyModeUI();
      renderRows();
      runDesign({ update: !quiet });
    } else {
      clearTimeout(timer); pendingLocks = null; snapshot = null; setLockErr('');
      applyModeUI();
      renderRows();
    }
  }

  /** Oils already in the recipe count as "oils I have" (persisted). */
  function mergeRowsIntoOwned() {
    const ids = state.rows.map(r => r.id).filter(id => Object.hasOwn(OIL_BY_ID, id));
    const next = [...new Set([...D.owned, ...ids])];
    if (next.length !== D.owned.length) { D.owned = next; store.setOwnedOils(next); }
  }

  function applyModeUI() {
    const d = designing();
    modeRadios[d ? 'design' : 'manual'].checked = true;
    designPanel.hidden = !d;
    entryBox.hidden = d; weightHint.hidden = d || state.oilEntry !== 'weight'; addBox.hidden = d; normBtn.hidden = d;
    table.classList.toggle('is-design', d);
    updateUnlockBtn();
    renderDesignUI();
  }

  /** Update sliders' text, markers, notes in place (never rebuilds an input). */
  const q0 = (k) => qRows[k];
  function renderDesignUI() {
    const r = D.result;
    for (const [id, chip] of Object.entries(ownedChips)) chip.setAttribute('aria-pressed', String(D.owned.includes(id)));
    const g = activeGoal(D.targets);
    for (const [key, b] of Object.entries(goalBtns)) b.setAttribute('aria-pressed', String(key === g));
    customTag.hidden = g !== null;
    for (const k of DESIGN_KEYS) {
      const q = qRows[k];
      const got = r ? r.qualities[k] : NaN;
      const t = D.targets[k];
      q.read.textContent = readText(t, got);
      q.input.setAttribute('aria-valuetext', valueText(k, t, got));
      q.row.classList.toggle('is-off', !!D.dontCare[k]);
      q.care.checked = !!D.dontCare[k];
      q.input.disabled = !!D.dontCare[k];
      q.marker.hidden = !Number.isFinite(got);
      if (Number.isFinite(got)) q.marker.style.left = `calc(12px + (100% - 24px) * ${Math.max(0, Math.min(100, got)) / 100})`;
      const u = r && !D.dontCare[k] ? r.unreachable.find(x => x.key === k) : null;
      q.note.hidden = !u;
      renderIfChanged(q.note, u ? JSON.stringify([u.key, Math.round(got), t, u.suggestions, r.suggested]) : '', (box) => {
        if (!u) return;
        box.append(h('p', { class: 'dz-note-text' }, unreachableText(got, t), ...(r.suggested ? [' ', u.suggestions.length ? 'Oils that would help:' : "Can't reach this with any single extra oil; try another goal."] : [])));
        if (u.suggestions.length) {
          const row = h('span', { class: 'dz-sugg' });
          for (const id of u.suggestions) row.append(h('button', { type: 'button', class: 'chip', 'data-key': `sug-${k}-${id}`, 'aria-label': `Add ${OIL_BY_ID[id].name} to oils I have`, onclick: () => { changeOwned(toggleOwned(D.owned, id)); ownedChips[id].focus({ preventScroll: true }); } }, uiIcon('plus', 14), OIL_BY_ID[id].name));
          box.lastChild.append(' ', row);
        }
      });
    }
    // One polite live region for all gap notes; its text only changes when the notes do.
    const live = DESIGN_KEYS.filter(k => !q0(k).note.hidden).map(k => `${QUALITY_LABELS[k]}: ${q0(k).note.querySelector('.dz-note-text')?.textContent ?? ''}`).join(' ');
    if (gapLive.textContent !== live) gapLive.textContent = live;
    const dropped = r ? r.dropped.filter(id => Object.hasOwn(OIL_BY_ID, id)).map(id => OIL_BY_ID[id].name) : [];
    droppedNote.hidden = !dropped.length;
    droppedNote.textContent = dropped.length ? `Not used: ${dropped.join(', ')} (they didn't help reach your targets)` : '';
    designErr.hidden = !D.errors.length;
    undoBox.hidden = !snapshot || !designing();
    renderIfChanged(designErr, JSON.stringify([D.errors, lastGood]), (box) => { if (D.errors.length) box.append(errorList(D.errors), h('p', { class: 'msg error' }, lastGood ? 'Your oils were not changed. Your recipe still uses the last working design.' : 'Your oils were not changed.')); });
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
    modeSeg, designPanel,
    entryBox,
    weightHint,
    h('div', { class: 'table-wrap' }, table), lockErr, empty,
    h('div', { class: 'total-row' }, totalEl, unlockBtn, normBtn),
    totalWeight,
    addBox,
    h('h3', {}, 'Oil mix'), mix.el, mixNote,
    qualsBox, warnBox);

  return {
    el,
    // Called by the header unit toggle and after loading a recipe: re-render only. Locks and the last result
    // are kept; the one exception is the first sync in design mode (page load), which has nothing yet.
    sync() {
      clearTimeout(timer); pendingLocks = null;
      const first = designing() && !D.result && !D.errors.length;
      if (first) {
        mergeRowsIntoOwned();
        D.locks = {}; lastGood = false;
        state.oilEntry = 'pct'; state.heldPcts = null;
      }
      if (!designing()) { snapshot = null; setLockErr(''); }
      applyModeUI();
      renderRows();
      if (first) runDesign({ update: false });
    },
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
