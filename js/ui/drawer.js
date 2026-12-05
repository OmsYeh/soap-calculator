// "My recipes" slide-in drawer: save / load / rename / duplicate / delete / scale / export / import.

import { scaleRecipe } from '../chem.js';
import { h, clear } from './dom.js';
import { state, ui, num, currentRecipe } from './state.js';
import { fmtW, g1, toG } from './format.js';
import { makeNameInput, syncNames } from './shared.js';
import { uiIcon } from './art.js';
import * as store from '../storage.js';

const SAVE_FAIL = 'Could not save \u2014 storage full or blocked. Export the recipe as JSON instead.';

export function createDrawer({ loadRecipe, opener }) {
  const msgEl = h('p', { class: 'msg', id: 'rec-msg', role: 'status', 'aria-live': 'polite' });
  const msg = (text, kind = '') => { msgEl.textContent = text; msgEl.className = `msg ${kind}`; };
  const nameIn = makeNameInput('in-name');
  const btnSave = h('button', { type: 'button', class: 'btn', id: 'btn-save', onclick: () => saveCurrent(false) }, 'Save as new');
  const btnUpdate = h('button', { type: 'button', class: 'btn secondary', id: 'btn-update', disabled: true, onclick: () => saveCurrent(true) }, 'Update loaded recipe');
  const saved = h('ul', { class: 'saved', id: 'saved-list' });
  const scaleIn = h('input', { type: 'number', id: 'in-scale', min: '0', step: 'any', inputmode: 'decimal' });
  const scaleUnit = h('span', { class: 'unit-label' }, state.unit);
  const json = h('textarea', { id: 'in-json', rows: '5', spellcheck: 'false' });
  const file = h('input', { type: 'file', id: 'in-file', accept: '.json,application/json', onchange: async (e) => { const f = e.target.files[0]; if (!f) return; const text = await f.text(); json.value = text; importText(text); e.target.value = ''; } });

  const closeBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close my recipes', onclick: close }, uiIcon('close', 20));
  const panel = h('div', { class: 'drawer-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'drawer-title', tabindex: '-1' },
    h('div', { class: 'drawer-head' }, h('h2', { id: 'drawer-title' }, 'My recipes'), closeBtn),
    h('div', { class: 'drawer-scroll' },
      h('label', { class: 'field' }, 'Recipe name', nameIn),
      h('div', { class: 'btn-row' }, btnSave, btnUpdate), msgEl,
      h('h3', {}, 'Saved on this device'), saved,
      h('h3', {}, 'Scale'),
      h('div', { class: 'scale-row' }, h('label', { class: 'field' }, h('span', {}, 'New total oils (', scaleUnit, ')'), scaleIn), h('button', { type: 'button', class: 'btn secondary', id: 'btn-scale', onclick: scaleCurrent }, 'Scale current recipe')),
      h('p', { class: 'hint' }, 'Scaling keeps all percentages and recomputes lye, water, fragrance and powders from scratch.'),
      h('h3', {}, 'Export / import'),
      h('label', { class: 'field' }, 'Recipe JSON', json),
      h('div', { class: 'btn-row' },
        h('button', { type: 'button', class: 'btn secondary', id: 'btn-export', onclick: exportCurrent }, 'Export current'),
        h('button', { type: 'button', class: 'btn secondary', id: 'btn-import', onclick: () => importText(json.value) }, 'Import from text'),
        h('label', { class: 'btn secondary file-btn' }, 'Choose file', file))));
  const backdrop = h('div', { class: 'drawer-backdrop', onclick: close });
  const el = h('div', { class: 'drawer', id: 'drawer', hidden: true }, backdrop, panel);

  const focusables = () => [...panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(n => !n.disabled && n.offsetParent !== null);
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const f = focusables(); if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  let hideTimer = 0;
  function open() {
    clearTimeout(hideTimer);
    renderSaved();
    el.hidden = false;
    document.body.classList.add('drawer-open');
    document.getElementById('app-main')?.setAttribute('inert', '');
    requestAnimationFrame(() => { el.classList.add('is-open'); nameIn.focus(); });
    document.addEventListener('keydown', onKey);
  }
  function close() {
    if (el.hidden) return;
    el.classList.remove('is-open');
    document.body.classList.remove('drawer-open');
    document.getElementById('app-main')?.removeAttribute('inert');
    document.removeEventListener('keydown', onKey);
    const done = () => { el.hidden = true; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else hideTimer = setTimeout(done, 260);
    opener.focus();
  }

  function renderSaved() {
    clear(saved);
    const all = store.listRecipes();
    if (!all.length) { saved.append(h('li', {}, h('span', { class: 'hint' }, 'No saved recipes yet.'))); return; }
    for (const r of all) {
      saved.append(h('li', { class: r.id === state.currentId ? 'current' : '' },
        h('span', {}, h('strong', {}, r.name), ' ', h('span', { class: 'meta' }, `${new Date(r.savedAt).toLocaleDateString()}, ${fmtW(r.recipe.totalOilsG)} oils`)),
        h('span', { class: 'btn-row' },
          h('button', { type: 'button', class: 'btn small', 'aria-label': `Load ${r.name}`, onclick: () => { loadRecipe(r.recipe, r.id); msg(`Loaded "${r.name}".`, 'ok'); renderSaved(); } }, 'Load'),
          h('button', { type: 'button', class: 'btn small secondary', 'aria-label': `Rename ${r.name}`, onclick: () => {
            const n = window.prompt('New name', r.name);
            if (n && n.trim()) {
              if (!store.renameRecipe(r.id, n)) { msg(SAVE_FAIL, 'error'); return; }
              if (state.currentId === r.id) { state.name = n.trim(); syncNames(); ui.update(); }
              renderSaved();
            }
          } }, 'Rename'),
          h('button', { type: 'button', class: 'btn small secondary', 'aria-label': `Duplicate ${r.name}`, onclick: () => { if (!store.duplicateRecipe(r.id)) { msg(SAVE_FAIL, 'error'); return; } renderSaved(); msg(`Duplicated "${r.name}".`, 'ok'); } }, 'Duplicate'),
          h('button', { type: 'button', class: 'btn small danger', 'aria-label': `Delete ${r.name}`, onclick: () => {
            if (window.confirm(`Delete "${r.name}"? This cannot be undone.`)) {
              if (!store.deleteRecipe(r.id)) { msg(SAVE_FAIL, 'error'); return; }
              if (state.currentId === r.id) state.currentId = null;
              renderSaved(); ui.update();
            }
          } }, 'Delete'))));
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
      const savedRec = store.saveRecipe(rec.name, s.recipe);
      if (!savedRec) { msg(SAVE_FAIL, 'error'); return; }
      state.currentId = savedRec.id; msg(`Saved "${savedRec.name}".`, 'ok');
    }
    renderSaved(); ui.update();
  }

  function scaleCurrent() {
    const v = num(scaleIn);
    try {
      const s = store.sanitizeRecipe(currentRecipe());
      if (!s.ok) throw new Error(s.error);
      const scaled = scaleRecipe(s.recipe, toG(v));
      // A scaled recipe is a new, unsaved recipe.
      loadRecipe({ ...scaled, name: `${s.recipe.name} (scaled to ${g1(scaled.totalOilsG)} g)`.slice(0, 100) }, null);
      scaleIn.value = '';
      msg(`Scaled to ${fmtW(scaled.totalOilsG)} of oils. Save to keep it.`, 'ok');
      renderSaved();
    } catch (e) { msg(e.message, 'error'); }
  }

  function exportCurrent() {
    const rec = currentRecipe();
    rec.name = (state.name || '').trim() || 'Untitled recipe';
    try {
      const text = store.exportRecipe(rec);
      json.value = text;
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = h('a', { href: url, download:`${rec.name.replace(/[^\w-]+/g, '_')}.json` });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      msg('Exported (also shown in the box above).', 'ok');
    } catch (e) { msg(e.message, 'error'); }
  }
  function importText(text) {
    const res = store.importRecipe(text);
    if (!res.ok) { msg(res.error, 'error'); return; }
    loadRecipe(res.recipe, null);
    msg(`Imported "${res.recipe.name}". Save it to keep it.`, 'ok');
    renderSaved();
  }

  return {
    el, open, close, msg,
    sync() { scaleUnit.textContent = state.unit; },
    refresh() { btnUpdate.disabled = !state.currentId; },
    blank() { /* renders no computed amounts */ },
  };
}
