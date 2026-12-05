// Charts and graphics: soap bar preview, oil-mix bar, quality bullet bars, scent pyramid.
// Display only. Any gram figures arrive as pre-formatted strings from the caller.

import { h, s, clear, uid, setText } from './dom.js';
import { QUALITY_RANGES } from '../chem.js';

// ---------- colour helpers ----------
function hexToRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbToHex(c) { return '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join(''); }
export function mix(hex, target, t) {
  const a = hexToRgb(hex), b = hexToRgb(target);
  return rgbToHex(a.map((v, i) => v + (b[i] - v) * t));
}
export const lighten = (hex, t) => mix(hex, '#ffffff', t);
export const darken = (hex, t) => mix(hex, '#000000', t);

// Deterministic PRNG so speckles never jump between renders.
function hashSeed(str) { let x = 2166136261; for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
export function rng(seedStr) {
  let a = hashSeed(seedStr);
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- soap bar preview ----------
// 3/4 view: front face 160x60, depth offset (52,-34).
const O = { x: 28, y: 80 }, W = 160, H = 60, DX = 52, DY = -34;
const FACES = {
  top: (u, v) => [O.x + u * W + v * DX, O.y + v * DY],
  front: (u, v) => [O.x + u * W, O.y + v * H],
  right: (u, v) => [O.x + W + u * DX, O.y + u * DY + v * H],
};

export function createSoapBar({ caption = true } = {}) {
  const id = uid('bar');
  const poly = (pts, cls) => s('polygon', { class: `bar-face ${cls}`, points: pts.map(p => p.join(',')).join(' '), 'stroke-width': 8, 'stroke-linejoin': 'round' });
  const right = poly([[O.x + W, O.y], [O.x + W + DX, O.y + DY], [O.x + W + DX, O.y + DY + H], [O.x + W, O.y + H]], 'right');
  const front = poly([[O.x, O.y], [O.x + W, O.y], [O.x + W, O.y + H], [O.x, O.y + H]], 'front');
  const top = poly([[O.x, O.y], [O.x + W, O.y], [O.x + W + DX, O.y + DY], [O.x + DX, O.y + DY]], 'top');
  const speckleG = s('g', { class: 'bar-speckles' });
  const svg = s('svg', { class: 'soap-bar', viewBox: '0 0 260 170', role: 'img', 'aria-label': 'Soap bar preview, approximate colour' },
    s('defs', {},
      s('filter', { id: `${id}-blur`, x: '-20%', y: '-50%', width: '140%', height: '200%' }, s('feGaussianBlur', { stdDeviation: 5 })),
      s('linearGradient', { id: `${id}-sheen`, x1: 0, y1: 0, x2: 1, y2: 1 },
        s('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.5 }), s('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 0 })),
      s('linearGradient', { id: `${id}-shade`, x1: 0, y1: 0, x2: 0, y2: 1 },
        s('stop', { offset: 0, 'stop-color': '#000', 'stop-opacity': 0 }), s('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': 0.12 }))),
    s('ellipse', { cx: 142, cy: 150, rx: 122, ry: 10, fill: 'rgba(70,55,30,.28)', filter: `url(#${id}-blur)` }),
    right, front, top,
    s('polygon', { points: `${O.x},${O.y} ${O.x + W},${O.y} ${O.x + W + DX},${O.y + DY} ${O.x + DX},${O.y + DY}`, fill: `url(#${id}-sheen)`, 'pointer-events': 'none' }),
    s('rect', { x: O.x, y: O.y, width: W, height: H, rx: 3, fill: `url(#${id}-shade)`, 'pointer-events': 'none' }),
    s('rect', { class: 'bar-stamp', x: O.x + 14, y: O.y + 11, width: W - 28, height: H - 22, rx: 8, fill: 'none', 'stroke-width': 1.5 }),
    speckleG,
    s('path', { d: `M${O.x + 3},${O.y + 1} L${O.x + W - 2},${O.y + 1}`, stroke: '#fff', 'stroke-opacity': 0.6, 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
    s('path', { d: `M${O.x + W + 1},${O.y + 4} L${O.x + W + 1},${O.y + H - 5}`, stroke: '#fff', 'stroke-opacity': 0.25, 'stroke-width': 1.4, 'stroke-linecap': 'round' }));
  const el = h('figure', { class: 'bar-figure' }, svg, caption ? h('figcaption', {}, 'Approximate colour') : null);

  let lastSig = '';
  function update(hex, speckles = []) {
    const faces = { top: lighten(hex, 0.2), front: darken(hex, 0.07), right: darken(hex, 0.2) };
    for (const [k, node] of [['top', top], ['front', front], ['right', right]]) {
      node.style.fill = faces[k]; node.style.stroke = faces[k];
    }
    svg.style.setProperty('--bar-line', darken(hex, 0.16));
    const sig = JSON.stringify(speckles.map(sp => [sp.id, sp.hex, Math.round(sp.density * 40)]));
    if (sig === lastSig) return;
    lastSig = sig;
    clear(speckleG);
    for (const sp of speckles) {
      const n = Math.round(10 + Math.min(1, Math.max(0, sp.density)) * 38);
      const per = { top: Math.round(n * 0.3), front: Math.round(n * 0.45), right: Math.round(n * 0.25) };
      for (const face of ['top', 'front', 'right']) {
        const r = rng(`${sp.id}:${face}`);
        for (let i = 0; i < per[face]; i++) {
          const u = 0.04 + r() * 0.92, v = 0.1 + r() * 0.8, rad = 0.8 + r() * 1.3;
          const [x, y] = FACES[face](u, v);
          speckleG.append(s('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: rad.toFixed(2), fill: sp.hex, 'fill-opacity': 0.88 }));
        }
      }
    }
  }
  return { el, update };
}

/** Small round swatch; exfoliants get a speckled one. */
export function swatch(hex, speckled = false, size = 36) {
  const id = uid('sw');
  const dots = [];
  if (speckled) {
    const r = rng(`swatch:${hex}`);
    for (let i = 0; i < 16; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 13;
      dots.push(s('circle', { cx: (18 + Math.cos(a) * d).toFixed(1), cy: (18 + Math.sin(a) * d).toFixed(1), r: (1 + r() * 1.2).toFixed(2), fill: hex }));
    }
  }
  return s('svg', { class: 'swatch', width: size, height: size, viewBox: '0 0 36 36', 'aria-hidden': 'true', focusable: 'false' },
    s('defs', {}, s('clipPath', { id }, s('circle', { cx: 18, cy: 18, r: 16 }))),
    s('circle', { cx: 18, cy: 18, r: 16.5, fill: speckled ? '#f1e8d4' : hex, stroke: 'rgba(43,42,39,.22)', 'stroke-width': 1 }),
    speckled ? s('g', { 'clip-path': `url(#${id})` }, dots) : s('ellipse', { cx: 13, cy: 11, rx: 7, ry: 4, fill: '#fff', 'fill-opacity': 0.28 }));
}

// ---------- oil-mix segmented bar ----------
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const OTHER = '#9aa0a6';
export const seriesColor = (i) => (i < SERIES.length ? SERIES[i] : OTHER);

/** Fold slot 9+ into one grey "Other" segment. segs: [{name, pct, detail?}] in row order. */
export function colourSegments(segs) {
  const main = segs.slice(0, SERIES.length).map((x, i) => ({ ...x, color: SERIES[i] }));
  const rest = segs.slice(SERIES.length);
  if (rest.length) main.push({ name: 'Other', pct: rest.reduce((t, x) => t + x.pct, 0), color: OTHER, detail: rest.map(x => x.name).join(', ') });
  return main;
}

const fmtPct = (p) => `${Number(p.toFixed(1))}%`;

/**
 * Part-to-whole bar (not a donut). update(segs, {total}) where segs = [{name, pct, color, detail?}].
 * Pooled DOM so width changes animate. Legend shown for 2+ segments.
 */
export function createMixBar({ small = false, legend = true, toggle = false, label = 'Mix' } = {}) {
  const bar = h('div', { class: `mixbar${small ? ' small' : ''}`, role: 'list', 'aria-label': label });
  const legendEl = h('ul', { class: 'mix-legend' });
  const table = h('table', { class: 'data mix-table' });
  const visual = h('div', { class: 'mix-visual' }, bar, legend ? legendEl : null);
  const tableBox = h('div', { class: toggle ? 'table-wrap' : 'sr-only', hidden: toggle }, table);
  const wrap = h('div', { class: 'mix' }, visual, tableBox);
  let btn = null;
  if (toggle) {
    btn = h('button', { type: 'button', class: 'link-btn', 'aria-pressed': 'false', onclick: () => {
      const on = tableBox.hidden;
      tableBox.hidden = !on; visual.hidden = on;
      btn.setAttribute('aria-pressed', String(on)); btn.textContent = on ? 'View as chart' : 'View as table';
    } }, 'View as table');
    wrap.append(btn);
  }

  function update(segs, { total } = {}) {
    const list = segs.filter(x => Number.isFinite(x.pct) && x.pct > 0);
    const sum = list.reduce((t, x) => t + x.pct, 0);
    const whole = Math.max(total ?? sum, sum, 1e-9);
    const items = list.map(x => ({ ...x }));
    if (whole - sum > 0.05) items.push({ empty: true, name: 'Not yet assigned', pct: whole - sum });
    while (bar.children.length > items.length) bar.lastChild.remove();
    items.forEach((it, i) => {
      let seg = bar.children[i];
      if (!seg) {
        seg = h('div', { class: 'seg', role: 'listitem', tabindex: '0', style: 'flex-grow:0' }, h('span', { class: 'seg-label' }));
        bar.append(seg);
        void seg.offsetWidth;
      }
      const tip = it.empty ? `${it.name}\n${fmtPct(it.pct)}` : `${it.name}\n${fmtPct(it.pct)}${it.detail ? `\n${it.detail}` : ''}`;
      seg.dataset.tip = tip;
      seg.setAttribute('aria-label', tip.replace(/\n/g, ', '));
      seg.classList.toggle('empty', !!it.empty);
      seg.style.background = it.empty ? '' : it.color;
      seg.style.flexGrow = String(it.pct);
      const lab = seg.firstChild;
      lab.textContent = !it.empty && !small && it.pct / whole >= 0.12 ? fmtPct(it.pct) : '';
      lab.hidden = !lab.textContent;
    });
    clear(legendEl);
    const real = items.filter(x => !x.empty);
    legendEl.hidden = real.length < 2;
    for (const it of real) {
      legendEl.append(h('li', {}, h('span', { class: 'sw', style: `background:${it.color}` }), h('span', { class: 'lg-name' }, it.name), h('span', { class: 'lg-val num' }, fmtPct(it.pct))));
    }
    clear(table);
    table.append(h('caption', { class: 'sr-only' }, `${label} as a table`),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Item'), h('th', { scope: 'col', class: 'r' }, '%'), h('th', { scope: 'col' }, 'Detail'))),
      h('tbody', {}, real.map(it => h('tr', {}, h('th', { scope: 'row' }, it.name), h('td', { class: 'num r' }, fmtPct(it.pct)), h('td', {}, it.detail || '')))));
    bar.hidden = items.length === 0;
    if (btn) btn.hidden = real.length === 0;
  }
  update([]);
  return { el: wrap, update };
}

// ---------- soap-quality bullet bars ----------
const SCALE = { hardness: 100, cleansing: 100, conditioning: 100, bubbly: 100, creamy: 100, iodine: 100, ins: 300 };
const LABELS = { hardness: 'Hardness', cleansing: 'Cleansing', conditioning: 'Conditioning', bubbly: 'Bubbly', creamy: 'Creamy', iodine: 'Iodine', ins: 'INS' };
const STATUS_ICON = {
  ok: 'M4 12.5l5 5 11-12',
  low: 'M12 4v14M6 12l6 7 6-7',
  high: 'M12 20V6M6 12l6-7 6 7',
};
function statusIcon(kind) {
  return s('svg', { class: 'st-icon', viewBox: '0 0 24 24', width: 14, height: 14, 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s('path', { d: STATUS_ICON[kind] }));
}

export function createQualityBars() {
  const rows = {};
  const list = h('div', { class: 'qbars' });
  const table = h('table', { class: 'data' });
  for (const k of Object.keys(QUALITY_RANGES)) {
    const [lo, hi] = QUALITY_RANGES[k], sc = SCALE[k];
    const marker = h('div', { class: 'q-marker' });
    const track = h('div', { class: 'q-track', role: 'img' },
      h('div', { class: 'q-band', style: `left:${lo / sc * 100}%;width:${(hi - lo) / sc * 100}%` }), marker);
    const val = h('span', { class: 'q-val num' });
    const status = h('span', { class: 'q-status' });
    const row = h('div', { class: 'q-row' }, h('span', { class: 'q-name' }, LABELS[k]), track, h('span', { class: 'q-read' }, val, status));
    list.append(row);
    rows[k] = { row, marker, track, val, status, lo, hi, sc };
  }
  const tableBox = h('div', { class: 'table-wrap', hidden: true }, table);
  const btn = h('button', { type: 'button', class: 'link-btn', 'aria-pressed': 'false', onclick: () => {
    const on = tableBox.hidden; tableBox.hidden = !on; list.hidden = on;
    btn.setAttribute('aria-pressed', String(on)); btn.textContent = on ? 'View as bars' : 'View as table';
  } }, 'View as table');
  const el = h('div', { class: 'qualities' }, list, tableBox, btn);

  function update(q) {
    const trs = [];
    for (const [k, r] of Object.entries(rows)) {
      const v = Math.round(q[k]);
      const kind = v < r.lo ? 'low' : v > r.hi ? 'high' : 'ok';
      const word = kind === 'ok' ? 'in range' : kind;
      r.marker.style.left = `${Math.max(0, Math.min(100, v / r.sc * 100))}%`;
      r.val.textContent = String(v);
      r.row.dataset.status = kind;
      clear(r.status); r.status.append(statusIcon(kind), ` ${word}`);
      r.track.setAttribute('aria-label', `${LABELS[k]} ${v}, recommended ${r.lo} to ${r.hi}, ${word}`);
      trs.push(h('tr', {}, h('th', { scope: 'row' }, LABELS[k]), h('td', { class: 'num r' }, String(v)), h('td', { class: 'num' }, `${r.lo}\u2013${r.hi}`), h('td', {}, word)));
    }
    clear(table);
    table.append(h('caption', { class: 'sr-only' }, 'Soap qualities'),
      h('thead', {}, h('tr', {}, ['Quality', 'Value', 'Recommended', 'Status'].map((t, i) => h('th', { scope: 'col', class: i === 1 ? 'r' : '' }, t)))), h('tbody', {}, trs));
  }
  return { el, update };
}

// ---------- scent pyramid ----------
const PYRAMID_TIERS = [
  { note: 'top', label: 'Top', fill: '#e1ebd9', y0: 8, y1: 62 },
  { note: 'middle', label: 'Middle', fill: '#c4d8ba', y0: 66, y1: 124 },
  { note: 'base', label: 'Base', fill: '#a6c298', y0: 128, y1: 186 },
];
function wrapWords(words, max) {
  const lines = []; let cur = '';
  for (const w of words) {
    if (cur && (cur + ', ' + w).length > max) { lines.push(cur + ','); cur = w; } else cur = cur ? `${cur}, ${w}` : w;
  }
  if (cur) lines.push(cur);
  return lines;
}
/** byNote: {top:[names], middle:[names], base:[names]} */
export function createPyramid() {
  const svg = s('svg', { class: 'pyramid', viewBox: '0 0 340 194', role: 'img' });
  function update(byNote) {
    clear(svg);
    const cx = 80, apexY = 8, baseY = 186, halfBase = 78;
    const halfAt = (y) => (y - apexY) / (baseY - apexY) * halfBase;
    const label = [];
    PYRAMID_TIERS.forEach((t) => {
      const names = byNote[t.note] || [];
      const hw0 = halfAt(t.y0), hw1 = halfAt(t.y1);
      svg.append(s('polygon', { class: 'tier', fill: t.fill, points: `${cx - hw0},${t.y0} ${cx + hw0},${t.y0} ${cx + hw1},${t.y1} ${cx - hw1},${t.y1}`, 'stroke-linejoin': 'round' }));
      const midY = (t.y0 + t.y1) / 2;
      svg.append(s('text', { x: cx, y: midY + 4, 'text-anchor': 'middle', class: 'tier-name' }, t.label));
      const lines = names.length ? wrapWords(names, 24) : ['\u2014'];
      const startY = midY - ((lines.length - 1) * 14) / 2 + 4;
      lines.slice(0, 4).forEach((ln, i) => svg.append(s('text', { x: 172, y: startY + i * 14, class: names.length ? 'tier-oils' : 'tier-oils none' }, ln)));
      label.push(`${t.label}: ${names.length ? names.join(', ') : 'none'}`);
    });
    svg.setAttribute('aria-label', `Scent pyramid. ${label.join('. ')}.`);
  }
  update({});
  return { el: svg, update };
}

/** "Strength" meter: word badge for scent retention tier. */
export function tierBadge(tier) {
  const n = { High: 3, Medium: 2, Low: 1 }[tier] || 0;
  return h('span', { class: `tier-badge t-${String(tier).toLowerCase()}`, title: 'How well the scent is expected to survive cure (community consensus, not a measurement)' },
    h('span', { class: 'dots', 'aria-hidden': 'true' }, [1, 2, 3].map(i => h('i', { class: i <= n ? 'on' : '' }))), `${tier} retention`);
}

export { setText };
