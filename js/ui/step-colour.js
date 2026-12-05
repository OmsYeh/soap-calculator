// Step 5: natural powders for colour and texture.

import { ADDITIVES, ADDITIVE_BY_ID } from '../additives.js';
import { h, clear, renderIfChanged, keepFocus } from './dom.js';
import { state, ui } from './state.js';
import { createSoapBar, swatch } from './charts.js';
import { noteItem, errorList } from './shared.js';
import { uiIcon } from './art.js';

const FILTERS = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'color', label: 'Colour', test: (a) => a.roles.includes('color') },
  { id: 'texture', label: 'Texture', test: (a) => a.roles.includes('texture') },
  { id: 'exfoliant', label: 'Exfoliant', test: (a) => a.roles.includes('exfoliant') },
  { id: 'clay', label: 'Clay', test: (a) => a.group === 'clay' },
];
const ROLE_LABEL = { color: 'Colour', texture: 'Texture', exfoliant: 'Exfoliant' };
const isSpeckled = (a) => a.roles.includes('exfoliant');
const snap8 = (x) => Math.round(x * 8) / 8;
export const defaultRate = (a) => Math.min(a.max, Math.max(a.min, snap8((a.min + a.max) / 2)));

function level(a, rate) {
  if (a.max <= a.min) return 'Medium';
  const f = (rate - a.min) / (a.max - a.min);
  return f < 0.34 ? 'Light' : f < 0.67 ? 'Medium' : 'Strong';
}

export function createStepColour() {
  let filter = 'all';
  const filterBox = h('div', { class: 'chip-row', role: 'group', 'aria-label': 'Filter powders' });
  const grid = h('div', { class: 'powder-grid' });
  const addedBox = h('div', { class: 'added-list' });
  const warnBox = h('div', {});
  const bar = createSoapBar();
  const live = {}; // id -> {amount, lvl, rate, slider, badges}

  // Filter chips are built once; only aria-pressed changes, so keyboard focus stays on the chip.
  const filterBtns = FILTERS.map(f => h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: () => { filter = f.id; renderFilters(); renderGrid(); } }, f.label));
  filterBox.append(...filterBtns);
  function renderFilters() { FILTERS.forEach((f, i) => filterBtns[i].setAttribute('aria-pressed', String(filter === f.id))); }
  const gridHeading = h('h3', { class: 'first', tabindex: '-1' }, 'Choose powders');
  const yourHeading = h('h3', { tabindex: '-1' }, 'Your powders');
  function renderGrid() { keepFocus(grid, buildGrid, gridHeading); }
  function buildGrid() {
    clear(grid);
    const f = FILTERS.find(x => x.id === filter);
    for (const a of ADDITIVES.filter(f.test)) {
      const added = state.additives.some(x => x.id === a.id);
      grid.append(h('button', {
        type: 'button', 'data-key': `card-${a.id}`, title: a.note, class: `powder-card${added ? ' added' : ''}`, 'aria-disabled': added ? 'true' : null,
        'aria-label': added ? `${a.name}, already added` : `Add ${a.name}`,
        onclick: () => addPowder(a.id),
      }, swatch(a.hex, isSpeckled(a), 40),
      h('span', { class: 'pc-main' }, h('span', { class: 'pc-name' }, a.name),
        h('span', { class: 'pc-tags' }, a.roles.map(r => h('span', { class: 'tag-chip' }, ROLE_LABEL[r]))),
        h('span', { class: 'pc-note' }, a.note)),
      h('span', { class: 'pc-add', 'aria-hidden': 'true' }, added ? uiIcon('check', 18) : uiIcon('plus', 18))));
    }
  }
  function addPowder(id) {
    if (!Object.hasOwn(ADDITIVE_BY_ID, id) || state.additives.some(x => x.id === id)) return;
    state.additives.push({ id, ratePer500: defaultRate(ADDITIVE_BY_ID[id]) });
    ui.update(); // refresh() rebuilds the grid and the list, keeping focus on the same card
    ui.announce(`${ADDITIVE_BY_ID[id].name} added.`);
  }

  function renderAdded() { keepFocus(addedBox, buildAdded, yourHeading); }
  function buildAdded() {
    addedBox.dataset.ids = state.additives.map(x => x.id).join(',');
    for (const k of Object.keys(live)) delete live[k];
    clear(addedBox);
    if (!state.additives.length) {
      addedBox.append(h('div', { class: 'empty-state' }, uiIcon('leaf', 28), h('p', {}, 'No powders yet. Tap a card above to add one. Powders are optional.')));
      return;
    }
    for (const sel of state.additives) {
      const a = ADDITIVE_BY_ID[sel.id];
      if (!a) continue;
      const amount = h('strong', { class: 'num pw-amount' }, '\u2013');
      const lvl = h('span', { class: 'pw-level' });
      // Slider range always includes the true stored rate, so slider and state never disagree (e.g. a loaded rate below the usual minimum).
      const slider = h('input', { type: 'range', min: String(Math.min(a.min, sel.ratePer500)), max: String(Math.max(a.max, sel.ratePer500)), step: '0.125', value: String(sel.ratePer500), 'aria-label': `${a.name} intensity`,
        oninput: () => { sel.ratePer500 = Number(slider.value); ui.update(); } });
      const badges = h('span', { class: 'badges' });
      live[a.id] = { amount, lvl, slider, badges, sel, a };
      addedBox.append(h('article', { class: 'added-row' },
        swatch(a.hex, isSpeckled(a), 40),
        h('div', { class: 'ar-main' },
          h('div', { class: 'ar-head' }, h('strong', {}, a.name), badges),
          h('div', { class: 'ar-slider' }, h('span', { class: 'range-end' }, 'Light'), slider, h('span', { class: 'range-end' }, 'Strong'), lvl),
          h('p', { class: 'ar-how' }, a.mix === 'oil' ? 'How to add: disperse in a little oil before adding lye, then add at trace.' : 'How to add: stir in by hand at light trace.'),
          h('p', { class: 'pc-note' }, a.note)),
        h('div', { class: 'ar-amount' }, h('span', { class: 'tile-label' }, 'For this batch'), amount),
        h('button', { type: 'button', class: 'btn small danger', 'data-key': `rm-${a.id}`, 'aria-label': `Remove ${a.name}`, onclick: () => {
          const at = state.additives.findIndex(x => x.id === a.id);
          state.additives = state.additives.filter(x => x.id !== a.id);
          ui.update(); // refresh() rebuilds the list and grid
          // The pressed button is gone: focus the row that took its place, else the one above, else the list heading.
          const btns = addedBox.querySelectorAll('button[data-key^="rm-"]');
          (btns[at] || btns[at - 1] || yourHeading).focus({ preventScroll: true });
        } }, 'Remove')));
    }
  }

  const el = h('div', { class: 'step-body' },
    h('p', { class: 'lead' }, 'Add natural powders for colour, softness or a gentle scrub. All of this is optional.'),
    h('div', { class: 'callout-note' }, h('p', {}, h('strong', {}, 'Powders don\'t change your lye or water amounts.'), ' They are measured in level teaspoons and scale with your batch size.')),
    h('div', { class: 'colour-layout' },
      h('div', { class: 'colour-main' },
        gridHeading, filterBox, grid,
        yourHeading, addedBox, warnBox),
      h('div', { class: 'colour-preview' }, h('div', { class: 'preview-card' }, h('h3', { class: 'first' }, 'Preview'), bar.el, h('p', { class: 'hint' }, 'Colour preview is approximate. Real bars shift with your oils, cure and light.')))));

  return {
    el,
    sync() { renderFilters(); renderGrid(); renderAdded(); },
    blank() {
      for (const l of Object.values(live)) l.amount.textContent = '–';
      for (const e of addedBox.querySelectorAll('.pw-amount')) e.textContent = '–';
    },
    refresh(ctx) {
      const { add } = ctx;
      // Amounts need a valid recipe and valid powders; otherwise show the errors and no teaspoon amounts.
      const showAmounts = ctx.result.ok && !add.errors.length;
      const errors = [...(ctx.result.ok ? [] : ctx.result.errors), ...add.errors];
      // Rebuild the added list only when the set of powders changed (keeps slider focus while dragging).
      const ids = state.additives.map(x => x.id).join(',');
      if (addedBox.dataset.ids !== ids) { renderAdded(); renderGrid(); }
      for (const l of Object.values(live)) {
        const it = !showAmounts ? null : add.items.find(x => x.id === l.a.id);
        l.amount.textContent = it ? it.display : '\u2013';
        l.lvl.textContent = level(l.a, it ? it.ratePer500 : l.sel.ratePer500);
        clear(l.badges);
        if (it && it.clamped) l.badges.append(h('span', { class: 'badge warn' }, 'capped at max'));
        if (it && it.belowMin) l.badges.append(h('span', { class: 'badge' }, 'below usual minimum'));
      }
      bar.update(add.previewHex, add.speckles);
      renderIfChanged(warnBox, JSON.stringify([errors, add.warnings.map(w => w.text)]), (box) => {
        if (errors.length) box.append(errorList(errors));
        else if (add.warnings.length) box.append(h('ul', { class: 'notes' }, add.warnings.map(noteItem)));
      });
    },
    bar,
  };
}
