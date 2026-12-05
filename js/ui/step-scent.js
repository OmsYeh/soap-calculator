// Step 4: scent. Owned oils, recommended blends, blend builder, pyramid, suggestions.

import { LIMITS } from '../chem.js';
import { EOS, EO_BY_ID } from '../essential-oils.js';
import { EO_FAMILY, recommendBlends } from '../blends.js';
import { h, clear, renderIfChanged, keepFocus } from './dom.js';
import { state, ui, num } from './state.js';
import { fmtEo } from './format.js';
import { createMixBar, createPyramid, tierBadge, SERIES } from './charts.js';
import { sliderPair, noteItem, addKaolin, hasKaolin, visibleSuggestions } from './shared.js';
import { uiIcon } from './art.js';
import * as store from '../storage.js';

const FAMILY_COLOR = { earthy: '#8a6d4b', woody: '#a0703a', resinous: '#c28a3a', spicy: '#c4553a', citrus: '#e0a21c', floral: '#d1789c', herbal: '#5a9a5a', fresh: '#3aa0a8', other: '#9aa0a6' };
const FAMILY_ORDER = ['citrus', 'floral', 'herbal', 'fresh', 'woody', 'earthy', 'resinous', 'spicy', 'other'];

const sameBlend = (a, b) => a.length === b.length && a.every(x => b.some(y => y.id === x.id && y.parts === x.parts));

export function createStepScent() {
  // (a) owned oils
  const ownedBox = h('div', { class: 'family-groups' });
  const ownedBtns = new Map();
  const groups = {};
  for (const eo of EOS) (groups[EO_FAMILY[eo.id] || 'other'] ||= []).push(eo);
  for (const fam of FAMILY_ORDER) {
    if (!groups[fam]) continue;
    const row = h('div', { class: 'chip-row' });
    for (const eo of groups[fam]) {
      const b = h('button', { type: 'button', class: 'chip eo-chip', 'aria-pressed': 'false', onclick: () => toggleOwned(eo.id) },
        h('span', { class: 'fam-dot', style: `background:${FAMILY_COLOR[fam]}` }), eo.name);
      ownedBtns.set(eo.id, b); row.append(b);
    }
    ownedBox.append(h('div', { class: 'family' }, h('span', { class: 'family-name' }, h('span', { class: 'fam-dot', style: `background:${FAMILY_COLOR[fam]}` }), fam[0].toUpperCase() + fam.slice(1)), row));
  }
  const ownedCount = h('span', { class: 'hint' });
  function toggleOwned(id) {
    state.owned = state.owned.includes(id) ? state.owned.filter(x => x !== id) : [...state.owned, id];
    store.setOwnedEos(state.owned);
    syncOwned(); renderEoSelect(); ui.update();
  }
  function syncOwned() {
    for (const [id, b] of ownedBtns) b.setAttribute('aria-pressed', String(state.owned.includes(id)));
    ownedCount.textContent = state.owned.length ? `${state.owned.length} selected` : 'None selected yet';
  }

  // (b) recommendations
  const recBox = h('div', { class: 'rec-box' });

  // (c) builder
  const usage = sliderPair({ id: 'in-eo-usage', min: LIMITS.eoUsage.min, max: LIMITS.eoUsage.max, step: 0.1, label: 'Essential oil usage (% of oil weight)', key: 'eoUsage' });
  const eoSelect = h('select', { id: 'eo-select', 'aria-label': 'Add an essential oil to the blend' });
  const addBtn = h('button', { type: 'button', class: 'btn', id: 'btn-eo-add', onclick: () => { if (eoSelect.value) addToBlend(eoSelect.value, 1); } }, 'Add');
  const tbody = h('tbody');
  const tfoot = h('tfoot');
  const table = h('table', { class: 'data blend-table', hidden: true },
    h('caption', { class: 'sr-only' }, 'Essential oil blend'),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Essential oil'), h('th', { scope: 'col', class: 'r' }, 'Parts'),
      ['Share', 'Target', 'Applied', 'Grams', 'Max'].map(t => h('th', { scope: 'col', class: 'r' }, t)), h('th', { scope: 'col' }, h('span', { class: 'sr-only' }, 'Remove')))), tbody, tfoot);
  const blendEmpty = h('p', { class: 'hint' }, 'Pick a recommended blend above, or add your own oils here. Parts are relative: 2 and 1 means two thirds and one third.');
  const eoMsg = h('p', { class: 'msg error', hidden: true });
  const eoWarn = h('ul', { class: 'notes' });
  let cells = [];

  function renderEoSelect() {
    clear(eoSelect);
    const inBlend = new Set(state.blend.map(b => b.id));
    const options = EOS.filter(e => state.owned.includes(e.id) && !inBlend.has(e.id));
    if (!options.length) eoSelect.append(h('option', { value: '' }, state.owned.length ? 'All owned oils are in the blend' : 'Tick oils you own first'));
    options.forEach(e => eoSelect.append(h('option', { value: e.id }, e.name)));
    addBtn.disabled = !options.length;
  }
  function addToBlend(id, parts = 1) {
    if (!Object.hasOwn(EO_BY_ID, id) || state.blend.some(b => b.id === id)) return;
    if (!state.owned.includes(id)) { state.owned = [...state.owned, id]; store.setOwnedEos(state.owned); syncOwned(); }
    state.blend.push({ id, parts });
    renderBlendRows(); ui.update();
  }
  function renderBlendRows() {
    clear(tbody); cells = [];
    table.hidden = !state.blend.length; blendEmpty.hidden = state.blend.length > 0;
    state.blend.forEach((b, i) => {
      if (!Object.hasOwn(EO_BY_ID, b.id)) return;
      const eo = EO_BY_ID[b.id];
      const badges = h('span', { class: 'badges' });
      const c = { share: h('td', { class: 'num r' }, '\u2013'), target: h('td', { class: 'num r' }, '\u2013'), applied: h('td', { class: 'num r' }, '\u2013'), grams: h('td', { class: 'num r strong amt' }, '\u2013'), max: h('td', { class: 'num r' }, '\u2013'), badges };
      cells[i] = c;
      tbody.append(h('tr', {},
        h('th', { scope: 'row' }, h('span', { class: 'dot', style: `background:${SERIES[i % SERIES.length]}` }), eo.name, h('span', { class: 'chip-sub' }, `${eo.note} note`), badges),
        h('td', { class: 'num r' }, h('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', value: Number.isFinite(b.parts) ? String(b.parts) : '', 'aria-label': `${eo.name} parts`, oninput: (e) => { b.parts = num(e.target); ui.update(); } })),
        c.share, c.target, c.applied, c.grams, c.max,
        h('td', {}, h('button', { type: 'button', class: 'btn small danger', 'data-key': `rm-${b.id}`, 'aria-label': `Remove ${eo.name}`, onclick: () => {
          state.blend.splice(i, 1); renderBlendRows(); ui.update();
          // The pressed button is gone: focus the row that took its place, else the one above, else the heading.
          const btns = tbody.querySelectorAll('button[data-key^="rm-"]');
          (btns[i] || btns[i - 1] || blendHeading).focus({ preventScroll: true });
        } }, 'Remove'))));
    });
    renderEoSelect();
  }

  // (d) pyramid
  const pyramid = createPyramid();
  const pyrTier = h('p', { class: 'pyr-tier' });
  // (e) suggestions
  const sugBox = h('div', {});

  const recHeading = h('h3', { tabindex: '-1' }, 'Recommended for you');
  const blendHeading = h('h3', { tabindex: '-1' }, 'Blend builder');
  const sugHeading = h('h3', { tabindex: '-1' }, 'Suggestions');
  const el = h('div', { class: 'step-body' },
    h('p', { class: 'lead' }, 'Tell us which essential oils you own and we will suggest blends you can make right now.'),
    h('h3', { class: 'first' }, 'Essential oils I have'), h('div', { class: 'row-between' }, h('p', { class: 'hint' }, 'Tap to tick or untick. Your choice is remembered on this device.'), ownedCount), ownedBox,
    recHeading, recBox,
    blendHeading,
    h('label', { class: 'field', for: 'in-eo-usage' }, 'Usage (% of total oil weight, 0.5\u20135)'), usage.el,
    h('div', { class: 'eo-add' }, h('label', { class: 'field' }, 'Add to blend', eoSelect), addBtn),
    h('div', { class: 'table-wrap' }, table), blendEmpty, eoMsg, eoWarn,
    h('h3', {}, 'Scent pyramid'), h('div', { class: 'pyramid-wrap' }, pyramid.el, pyrTier),
    sugHeading, sugBox);

  function useBlend(rec) {
    state.blend = rec.blend.map(b => ({ id: b.id, parts: b.parts }));
    for (const b of state.blend) if (!state.owned.includes(b.id)) state.owned.push(b.id);
    store.setOwnedEos(state.owned);
    syncOwned(); renderBlendRows(); ui.update();
    ui.announce(`${rec.name} blend selected.`);
  }

  function recCard(rec, isReady) {
    const inUse = isReady && state.blend.length && sameBlend(state.blend, rec.blend);
    const total = rec.blend.reduce((t, b) => t + b.parts, 0);
    const bar = createMixBar({ small: true, legend: false, label: `${rec.name} parts` });
    bar.update(rec.blend.map((b, i) => ({ name: EO_BY_ID[b.id].name, pct: b.parts / total * 100, color: SERIES[i % SERIES.length], detail: `${b.parts} part${b.parts === 1 ? '' : 's'}` })));
    const missingNames = rec.missing.map(id => EO_BY_ID[id].name);
    return h('article', { class: `rec-card${isReady ? '' : ' almost'}` },
      h('header', {}, h('h4', {}, rec.name), isReady && rec.tier ? tierBadge(rec.tier) : null),
      h('p', { class: 'rec-desc' }, rec.description),
      h('div', { class: 'tags' }, rec.tags.map(t => h('span', { class: 'tag-chip' }, t))),
      bar.el,
      h('p', { class: 'rec-parts' }, rec.blend.map((b, i) => h('span', { class: 'rp' }, h('span', { class: 'dot', style: `background:${SERIES[i % SERIES.length]}` }), `${EO_BY_ID[b.id].name} ${b.parts}`))),
      isReady && rec.clamped ? h('p', { class: 'hint' }, 'At your usage rate one oil is capped at its safe maximum.') : null,
      isReady
        ? h('button', { type: 'button', 'data-key': `use-${rec.id}`, class: `btn${inUse ? ' secondary' : ''}`, 'aria-pressed': String(!!inUse), onclick: () => useBlend(rec) }, inUse ? 'In use' : 'Use this blend')
        : h('p', { class: 'needs' }, `Needs: ${missingNames.join(', ')}`));
  }

  function renderRecs() {
    const u = Number.isFinite(state.eoUsage) && state.eoUsage >= LIMITS.eoUsage.min && state.eoUsage <= LIMITS.eoUsage.max ? state.eoUsage : LIMITS.eoUsage.default;
    const total = Number.isFinite(state.totalOilsG) && state.totalOilsG > 0 ? state.totalOilsG : 1000;
    const { ready, almost } = recommendBlends(state.owned, u, total);
    const sig = JSON.stringify([ready.map(r => [r.id, r.tier, r.clamped, r.blend]), almost.map(r => [r.id, r.missing]), state.blend]);
    keepFocus(recBox, () => renderIfChanged(recBox, sig, (box) => {
      if (!state.owned.length) {
        box.append(h('div', { class: 'empty-state' }, uiIcon('leaf', 28), h('p', {}, h('strong', {}, 'Tick the oils you own.'), ' We will suggest scent blends you can make with them right away.')));
        return;
      }
      if (!ready.length) box.append(h('div', { class: 'empty-state' }, uiIcon('leaf', 28), h('p', {}, 'No complete blends yet. Tick a few more oils, or see what is one oil away below.')));
      else box.append(h('div', { class: 'rec-grid' }, ready.map(r => recCard(r, true))));
      if (almost.length) box.append(h('h4', { class: 'sub-h' }, 'Almost there: one oil away'), h('div', { class: 'rec-grid' }, almost.map(r => recCard(r, false))));
    }), recHeading);
  }

  function renderSuggestions(result) {
    const list = result.ok ? visibleSuggestions(result.suggestions) : [];
    const sig = JSON.stringify([list, state.blend.map(b => b.id)]);
    keepFocus(sugBox, () => renderIfChanged(sugBox, sig, (box) => {
      if (!list.length) { box.append(h('p', { class: 'hint' }, result.ok ? 'No suggestions right now. Your blend looks balanced.' : 'Suggestions appear once the recipe is valid.')); return; }
      box.append(h('ul', { class: 'notes' }, list.map(s => h('li', { class: 'suggest' }, h('span', { class: 'tag' }, 'Suggestion:'), ' ', s.text,
        s.anchorIds && s.anchorIds.length ? h('div', { class: 'btn-row' }, s.anchorIds.filter(id => Object.hasOwn(EO_BY_ID, id)).map(id => h('button', {
          type: 'button', class: 'btn small secondary', 'data-key': `anchor-${id}`,
          onclick: () => {
            // Blend ratio only (not a safety quantity): parts = sum/3 makes the new oil ~25% of the blend.
            const sum = state.blend.reduce((t, b) => t + (Number.isFinite(b.parts) && b.parts > 0 ? b.parts : 0), 0);
            addToBlend(id, Math.max(0.1, Number((sum / 3).toFixed(2))));
          },
        }, `Add ${EO_BY_ID[id].name} (~25%)`))) : null,
        s.code === 'kaolin' ? h('div', { class: 'btn-row' }, h('button', { type: 'button', class: 'btn small', 'data-key': 'add-kaolin', onclick: addKaolin }, 'Add kaolin')) : null))));
    }), sugHeading);
  }

  return {
    el,
    sync() { syncOwned(); usage.set(state.eoUsage); renderBlendRows(); },
    blank() {
      for (const c of cells) {
        if (!c) continue;
        c.share.textContent = c.target.textContent = c.applied.textContent = c.grams.textContent = '–';
        clear(c.max); c.max.append('–');
      }
      clear(tfoot);
    },
    refresh(ctx) {
      const { result } = ctx;
      renderRecs();
      renderSuggestions(result);
      const byNote = { top: [], middle: [], base: [] };
      for (const b of state.blend) if (Object.hasOwn(EO_BY_ID, b.id)) byNote[EO_BY_ID[b.id].note].push(EO_BY_ID[b.id].name);
      pyramid.update(byNote);
      clear(pyrTier);
      if (!state.blend.length) pyrTier.append('Build a blend to see its pyramid.');
      else if (result.ok && result.eo) pyrTier.append('Blend scent retention after cure: ', h('strong', {}, result.eo.tier), h('span', { class: 'hint' }, ' (community consensus, not a measurement)'));
      else pyrTier.append('Retention is shown once the recipe is valid.');

      eoMsg.hidden = !(state.blend.length && !result.ok);
      eoMsg.textContent = 'Essential oil amounts are not shown until every input is valid.';
      const eo = result.ok ? result.eo : null;
      cells.forEach((c, i) => {
        const it = eo && state.blend[i] ? eo.items.find(x => x.id === state.blend[i].id) : null;
        c.share.textContent = it ? `${it.sharePct.toFixed(1)}%` : '\u2013';
        c.target.textContent = it ? `${it.targetPct.toFixed(2)}%` : '\u2013';
        c.applied.textContent = it ? `${it.pct.toFixed(2)}%` : '\u2013';
        c.grams.textContent = it ? fmtEo(it.grams) : '\u2013';
        clear(c.max);
        if (it) c.max.append(it.noData ? h('span', { class: 'badge', title: 'No max-usage data. Only the overall 5% ceiling applies.' }, 'no data') : h('span', { title: it.maxBasis }, `${it.maxPct}%`));
        else c.max.append('\u2013');
        clear(c.badges);
        if (it && it.trace === 'accelerates') c.badges.append(h('span', { class: 'badge warn' }, 'accelerates trace'));
        if (it && it.clamped) c.badges.append(h('span', { class: 'badge warn' }, 'clamped'));
      });
      clear(tfoot);
      if (eo) tfoot.append(h('tr', {}, h('th', { scope: 'row', colspan: 3 }, 'Total'), h('td', { class: 'num r' }, ''), h('td', { class: 'num r' }, `${eo.totalPct.toFixed(2)}%`), h('td', { class: 'num r strong' }, fmtEo(eo.totalG)), h('td', { colspan: 2 })));
      const warns = eo ? eo.warnings : [];
      renderIfChanged(eoWarn, JSON.stringify(warns.map(w => w.text)), (box) => warns.forEach(w => box.append(noteItem(w))));
    },
  };
}
