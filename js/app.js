// App shell: wires the guided steps, live summary, drawer and the single update() pipeline.
// SAFETY: this app never computes lye, water, superfat or EO amounts. Every such number shown comes
// from computeRecipe() / computeEOs() output and is only formatted. Powder amounts come from
// computeAdditives().display. Numbers are never animated or counted up.

import { computeRecipe, LIMITS } from './chem.js';
import { computeAdditives, BASE_SOAP_HEX } from './additives.js';
import { h, $, clear } from './ui/dom.js';
import { state, ui, computeBatch, currentRecipe } from './ui/state.js';
import { STEP_TITLES, stepStatuses, syncNames } from './ui/shared.js';
import { logo, uiIcon } from './ui/art.js';
import { createStepper } from './ui/stepper.js';
import { createSummary } from './ui/summary.js';
import { createDrawer } from './ui/drawer.js';
import { createStepBatch } from './ui/step-batch.js';
import { createStepOils } from './ui/step-oils.js';
import { createStepLye } from './ui/step-lye.js';
import { createStepScent } from './ui/step-scent.js';
import { createStepColour } from './ui/step-colour.js';
import { createStepRecipe } from './ui/step-recipe.js';
import * as store from './storage.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const STEP_KEY = 'cpsoap.step';

// ---------- Build the shell ----------
$('logo-slot').append(logo());
const stepModules = [createStepBatch(), createStepOils(), createStepLye(), createStepScent(), createStepColour(), createStepRecipe()];
const summary = createSummary();
const stepper = createStepper((i) => goto(i, { focus: true }));
const drawer = createDrawer({ loadRecipe, opener: $('btn-recipes') });
$('btn-recipes').addEventListener('click', () => drawer.open());
$('drawer-slot').append(drawer.el);
$('stepper-slot').append(stepper.el);
$('summary-slot').append(summary.el);

const panels = stepModules.map((m, i) => {
  const title = h('h2', { class: 'step-title', tabindex: '-1', id: `step-title-${i + 1}` }, h('span', { class: 'step-kicker' }, `Step ${i + 1} of ${STEP_TITLES.length}`), STEP_TITLES[i]);
  const p = h('section', { class: 'step-panel', id: `step-${i + 1}`, 'aria-labelledby': `step-title-${i + 1}`, hidden: true }, title, m.el);
  return { el: p, title };
});
$('panels').append(...panels.map(p => p.el));

const backBtn = h('button', { type: 'button', class: 'btn secondary', id: 'btn-back', onclick: () => goto(cur - 1, { focus: true }) }, uiIcon('left', 16), ' Back');
const nextBtn = h('button', { type: 'button', class: 'btn', id: 'btn-next', onclick: () => goto(cur + 1, { focus: true }) });
$('step-nav').append(backBtn, nextBtn);

// ---------- Step navigation ----------
let cur = -1;
function goto(i, { focus = false } = {}) {
  i = Math.max(0, Math.min(STEP_TITLES.length - 1, i));
  if (i === cur) return;
  const dir = i > cur ? 'fwd' : 'back';
  if (cur >= 0) panels[cur].el.hidden = true;
  const p = panels[i].el;
  p.hidden = false;
  p.classList.remove('enter-fwd', 'enter-back');
  if (cur >= 0 && !reduced()) { void p.offsetWidth; p.classList.add(`enter-${dir}`); }
  const first = cur < 0;
  cur = i;
  stepper.setStep(i);
  backBtn.disabled = i === 0;
  nextBtn.hidden = i === STEP_TITLES.length - 1;
  clear(nextBtn); nextBtn.append(`Next: ${STEP_TITLES[Math.min(i + 1, STEP_TITLES.length - 1)]} `, uiIcon('right', 16));
  try { sessionStorage.setItem(STEP_KEY, String(i)); } catch { /* private mode */ }
  stepModules[i].onShow?.();
  if (!first) {
    window.scrollTo({ top: Math.max(0, $('stepper-slot').getBoundingClientRect().top + window.scrollY - 8), behavior: reduced() ? 'auto' : 'smooth' });
    if (focus) panels[i].title.focus({ preventScroll: true });
  }
}
ui.goto = goto;

// ---------- Announcements ----------
const live = $('live');
let liveTimer = 0;
ui.announce = (t) => { live.textContent = ''; setTimeout(() => { live.textContent = t; }, 30); };
function announceStatus(ctx) {
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => {
    live.textContent = ctx.result.ok
      ? 'Recipe is valid and up to date.'
      : `Recipe has a problem: ${ctx.result.errors[0]}`;
  }, 800);
}

// ---------- The one update pipeline ----------
const EMPTY_ADD = () => ({ errors: [], warnings: [], items: [], previewHex: BASE_SOAP_HEX, speckles: [] });
const refreshers = [...stepModules, summary, drawer];

/** Refresh every module independently. Returns the modules that threw (an empty list means all fine). */
function refreshAll(ctx) {
  const failed = [];
  for (const m of refreshers) {
    try { m.refresh(ctx); } catch { failed.push(m); }
  }
  try { stepper.setStatus(stepStatuses(ctx)); } catch { failed.push(stepper); }
  return failed;
}

/** Remove every computed amount from every module, so one throwing module can never leave stale numbers elsewhere. */
function blankAll() {
  for (const m of refreshers) { try { m.blank?.(); } catch { /* swept by panic() */ } }
}

function panic() {
  // Last resort: never leave stale amounts on screen.
  document.querySelectorAll('#summary .stat strong, .tile strong, .bt-val, .pw-amount, td.oil-wt, .blend-table td.amt').forEach(e => { e.textContent = '\u2013'; });
  document.querySelectorAll('.sum-peek').forEach(e => { e.textContent = ''; });
  document.querySelectorAll('.blend-table tfoot').forEach(e => e.remove());
  document.querySelectorAll('.mixbar .seg').forEach(e => { e.removeAttribute('data-tip'); e.setAttribute('aria-label', 'Amounts hidden'); });
  document.querySelectorAll('.mix-table td:last-child').forEach(e => { e.textContent = ''; });
  for (const id of ['card-body', 'steps-body']) { const e = $(id); if (e) clear(e); }
  $('card-body')?.append(h('p', { class: 'msg error' }, 'Something went wrong while calculating. No amounts are shown. Reload the page.'));
}

function update() {
  let ctx;
  try {
    const batch = computeBatch();
    state.totalOilsG = batch.grams;
    if (state.oilEntry === 'weight' && state.heldPcts && state.totalOilsG > 0 && state.heldPcts.length === state.rows.length) {
      // Batch size became valid again: re-derive the weight entry fields from the kept percentages.
      state.rows.forEach((r, i) => { r.val = state.totalOilsG * state.heldPcts[i] / 100; });
      state.heldPcts = null;
      stepModules[1].sync();
    }
    const result = computeRecipe({ ...currentRecipe(), ownedEoIds: state.owned });
    const add = computeAdditives(state.totalOilsG, state.additives);
    ctx = { batch, result, add };
    if (refreshAll(ctx).length) throw new Error('Part of the page failed to update.');
  } catch (e) {
    const message = (e && e.message) || 'Unexpected error while calculating.';
    ctx = { batch: { grams: NaN, error: message }, result: { ok: false, errors: [message] }, add: { ...EMPTY_ADD(), errors: [message] } };
    blankAll();
    if (refreshAll(ctx).length) { blankAll(); panic(); }
  }
  announceStatus(ctx);
}
ui.update = update;

function syncAll() {
  $('unit-' + state.unit).checked = true;
  syncNames();
  for (const m of stepModules) m.sync();
  drawer.sync();
}
ui.syncAll = syncAll;

function loadRecipe(r, id = null) {
  state.name = r.name;
  state.batchMode = 'preset'; state.presetG = r.totalOilsG;
  state.oilEntry = 'pct';
  state.oilMode = 'manual'; // a loaded recipe is shown as-is, not re-designed
  state.rows = r.oils.map(o => ({ id: o.id, val: o.pct }));
  state.superfat = r.superfatPct;
  state.waterMode = r.water.mode; state.waterValues[r.water.mode] = r.water.value;
  state.eoUsage = r.eo ? r.eo.usagePct : LIMITS.eoUsage.default;
  state.blend = r.eo ? r.eo.blend.map(b => ({ id: b.id, parts: b.parts })) : [];
  state.additives = (Array.isArray(r.additives) ? r.additives : []).map(a => ({ id: a.id, ratePer500: a.ratePer500 })); // old recipes: none
  state.heldPcts = null;
  let changed = false;
  for (const b of state.blend) if (!state.owned.includes(b.id)) { state.owned.push(b.id); changed = true; }
  if (changed) store.setOwnedEos(state.owned);
  state.currentId = id;
  syncAll();
  update();
}

// ---------- Header controls ----------
document.querySelectorAll('input[name=unit]').forEach(r => r.addEventListener('change', () => { state.unit = r.value; syncAll(); update(); }));

// ---------- Start ----------
syncAll();
update();
let start = 0;
try { start = Number(sessionStorage.getItem(STEP_KEY)); } catch { /* ignore */ }
if (!Number.isInteger(start)) start = 0;
goto(Math.max(0, Math.min(STEP_TITLES.length - 1, start)));
