// Live summary: sticky sidebar on wide screens, collapsible bottom sheet on narrow ones.
// Shows engine numbers only when the recipe is valid; never stale values.

import { h, setText, renderIfChanged } from './dom.js';
import { fmtWBoth, fmtEo, pct1 } from './format.js';
import { createSoapBar, createMixBar } from './charts.js';
import { oilSegments, errorList } from './shared.js';
import { uiIcon } from './art.js';
import { state } from './state.js';

export function createSummary() {
  const bar = createSoapBar();
  const mix = createMixBar({ label: 'Oil mix' });
  const stat = (label, cls = '') => { const v = h('strong', { class: 'num' }, '\u2013'); return { v, el: h('div', { class: `stat ${cls}` }, h('span', { class: 'stat-label' }, label), v) }; };
  const sOils = stat('Total oils'), sNaoh = stat('NaOH', 'hero'), sWater = stat('Water', 'hero'), sSf = stat('Superfat'), sEo = stat('Essential oils'), sBatch = stat('Total batch');
  const errBox = h('div', { class: 'sum-errors', hidden: true });
  const collapsedText = h('span', { class: 'sum-peek num' }, '');
  const chevron = h('span', { class: 'chev' }, uiIcon('chevup', 18));
  const body = h('div', { class: 'summary-body', id: 'summary-body' },
    h('div', { class: 'sum-top' }, bar.el, h('div', { class: 'stats' }, sNaoh.el, sWater.el, sOils.el, sSf.el, sEo.el, sBatch.el)),
    errBox,
    h('div', { class: 'sum-mix' }, h('h3', {}, 'Oil mix'), mix.el));
  const toggle = h('button', { type: 'button', class: 'summary-toggle', 'aria-expanded': 'false', 'aria-controls': 'summary-body',
    onclick: () => { const open = el.classList.toggle('is-open'); toggle.setAttribute('aria-expanded', String(open)); chevron.replaceChildren(uiIcon(open ? 'chevdown' : 'chevup', 18)); } },
    h('span', { class: 'sum-title' }, 'Batch summary'), collapsedText, chevron);
  const el = h('aside', { class: 'summary', id: 'summary', 'aria-label': 'Live batch summary' }, toggle, body);

  return {
    el,
    blank() {
      for (const s of [sOils, sNaoh, sWater, sSf, sEo, sBatch]) s.v.textContent = '–';
      collapsedText.textContent = '';
      mix.update(oilSegments({ ok: false }), { total: 100 });
    },
    refresh(ctx) {
      const { result, add } = ctx;
      bar.update(add.previewHex, add.speckles);
      mix.update(oilSegments(result), { total: Math.max(100, oilSegments(result).reduce((t, x) => t + x.pct, 0)) });
      errBox.hidden = result.ok;
      renderIfChanged(errBox, result.ok ? '' : JSON.stringify(result.errors), (box) => { if (!result.ok) box.append(h('p', { class: 'msg error' }, 'Amounts are hidden until every input is valid.'), errorList(result.errors)); });
      if (result.ok) {
        setText(sOils.v, fmtWBoth(result.totalOilsG));
        setText(sNaoh.v, fmtWBoth(result.naohG));
        setText(sWater.v, fmtWBoth(result.waterG));
        setText(sSf.v, `${pct1(result.superfatPct)}%`);
        setText(sEo.v, result.eo ? fmtEo(result.eo.totalG) : 'none');
        setText(sBatch.v, fmtWBoth(result.batchWeightG));
        // Non-breaking spaces keep each number with its label and unit; lines may only break at the dot.
        const nb = (s) => s.replace(/ /g, '\u00a0');
        collapsedText.textContent = `${nb(`NaOH ${fmtWBoth(result.naohG)}`)} \u00b7 ${nb(`Water ${fmtWBoth(result.waterG)}`)}`;
      } else {
        for (const s of [sOils, sNaoh, sWater, sSf, sEo, sBatch]) setText(s.v, '\u2013');
        collapsedText.textContent = 'Fix the highlighted steps';
      }
      el.classList.toggle('is-invalid', !result.ok);
    },
  };
}
