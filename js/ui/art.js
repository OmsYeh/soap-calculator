// Inline SVG artwork: logo, instruction icons, mold drawing, lye-into-water callout.

import { s } from './dom.js';

export function logo() {
  return s('svg', { class: 'logo', viewBox: '0 0 48 40', width: 44, height: 36, 'aria-hidden': 'true', focusable: 'false' },
    s('ellipse', { cx: 24, cy: 35, rx: 18, ry: 3.2, fill: 'rgba(70,55,30,.25)' }),
    s('polygon', { points: '30,12 41,6 41,24 30,31', fill: '#a9bf9d', stroke: '#a9bf9d', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('polygon', { points: '7,12 30,12 30,31 7,31', fill: '#7d9c75', stroke: '#7d9c75', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('polygon', { points: '7,12 30,12 41,6 18,6', fill: '#d6e4cd', stroke: '#d6e4cd', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('rect', { x: 12, y: 17, width: 13, height: 9, rx: 3, fill: 'none', stroke: '#fff', 'stroke-opacity': 0.55, 'stroke-width': 1.2 }),
    s('circle', { cx: 38, cy: 5, r: 3, fill: 'none', stroke: '#cfe0c6', 'stroke-width': 1.2 }),
    s('circle', { cx: 43, cy: 11, r: 1.8, fill: 'none', stroke: '#cfe0c6', 'stroke-width': 1.2 }));
}

// 24x24 stroke icons for instruction steps.
const ICONS = {
  shield: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z M9 12l2 2 4-4',
  flask: 'M9 3h6 M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3 M8 15h8',
  pot: 'M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z M2 10h2 M20 10h2 M8 6c0-1.5 1.5-1.5 1.5-3 M13 6c0-1.5 1.5-1.5 1.5-3',
  thermo: 'M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z M12 9v7',
  blend: 'M12 3v9 M9 12h6l-1 9h-4z M7 7l2 2 M17 7l-2 2',
  drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5',
  mold: 'M3 9l9-4 9 4-9 4z M3 9v7l9 4 9-4V9 M12 13v7',
  blanket: 'M3 8c3-2 6 2 9 0s6 2 9 0v9c-3 2-6-2-9 0s-6-2-9 0z M3 12.5c3-2 6 2 9 0s6 2 9 0',
  hand: 'M8 12V6a1.5 1.5 0 0 1 3 0v5 M11 11V4.5a1.5 1.5 0 0 1 3 0V11 M14 11V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1a5 5 0 0 1-4-2l-2-3a1.5 1.5 0 0 1 2.4-1.8L8 14',
  knife: 'M4 20l10-10 M13 6l5-3 3 3-3 5-3 3z M4 20l3-1',
  calendar: 'M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4 M8 14h2 M12 14h2 M8 17h2',
  zap: 'M13 3L5 14h6l-1 7 8-11h-6z',
  sponge: 'M4 10a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z M8 13h.01 M12 14h.01 M16 12h.01 M9 8V6 M15 8V5',
};
export function icon(name, size = 22) {
  return s('svg', { class: 'icon', viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' },
    s('path', { d: ICONS[name] || ICONS.drop }));
}

/** Small icons used by UI chrome. */
const UI = {
  check: 'M5 12.5l4.5 4.5L19 7',
  warn: 'M12 7v6 M12 17h.01',
  chevup: 'M6 14l6-6 6 6',
  chevdown: 'M6 10l6 6 6-6',
  plus: 'M12 5v14 M5 12h14',
  close: 'M6 6l12 12 M18 6L6 18',
  book: 'M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z M5 17a3 3 0 0 1 3-3h10',
  print: 'M7 9V3h10v6 M7 17H4v-7h16v7h-3 M7 14h10v7H7z',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  lock: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3',
  unlock: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 7.5-1',
  leaf: 'M5 19c0-9 5-14 14-14 0 9-5 14-14 14z M5 19l8-8',
};
export function uiIcon(name, size = 18) {
  return s('svg', { class: 'icon', viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' }, s('path', { d: UI[name] }));
}

/** Isometric mold drawing labelled L / W / H. */
export function moldDrawing() {
  const line = { stroke: '#47643f', 'stroke-width': 1.4, 'stroke-linecap': 'round', fill: 'none' };
  const t = (x, y, txt) => s('text', { x, y, class: 'dim-label', 'text-anchor': 'middle' }, txt);
  return s('svg', { class: 'mold-svg', viewBox: '0 0 240 150', role: 'img', 'aria-label': 'Mold drawing: L is length, W is width, H is the filled height' },
    s('polygon', { points: '40,60 150,60 150,112 40,112', fill: '#d9c9a8', stroke: '#b9a57c', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('polygon', { points: '150,60 200,34 200,86 150,112', fill: '#c4b088', stroke: '#b9a57c', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('polygon', { points: '40,60 150,60 200,34 90,34', fill: '#efe3c8', stroke: '#b9a57c', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('polygon', { points: '48,63 142,63 186,41 98,41', fill: '#fbf7ec', opacity: 0.75 }),
    s('path', { d: 'M40 124 L150 124 M40 120 v8 M150 120 v8', ...line }), t(95, 141, 'L'),
    s('path', { d: 'M158 118 L208 92 M156 114 l5 8 M206 88 l5 8', ...line }), t(196, 112, 'W'),
    s('path', { d: 'M26 60 L26 112 M22 60 h8 M22 112 h8', ...line }), t(15, 90, 'H'));
}

/** Lye into water: cup pours into a jug. Plays once when `.play` is added to the svg. */
export function lyeCallout() {
  const granules = [0, 1, 2, 3, 4, 5].map(i => s('circle', { class: 'gran', cx: 92 + (i % 3) * 5, cy: 52, r: 2.2, style: `animation-delay:${0.9 + i * 0.16}s` }));
  return s('svg', { class: 'lye-svg', viewBox: '0 0 300 150', role: 'img', 'aria-label': 'Illustration: the lye cup pours into the jug of water. Always add lye to water, never water to lye.' },
    // jug
    s('g', { transform: 'translate(-40 0)' },
      s('path', { d: 'M196 52h62l4 80a8 8 0 0 1-8 8h-54a8 8 0 0 1-8-8z', fill: '#f4f8f3', stroke: '#7d9c75', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
      s('path', { class: 'water', d: 'M200 84h58l2 46a6 6 0 0 1-6 6h-50a6 6 0 0 1-6-6z', fill: '#bfe0e6' }),
      s('path', { d: 'M262 66h12a8 8 0 0 1 8 8v16a8 8 0 0 1-8 8h-10', fill: 'none', stroke: '#7d9c75', 'stroke-width': 3, 'stroke-linecap': 'round' }),
      s('ellipse', { class: 'ripple', cx: 229, cy: 86, rx: 12, ry: 3, fill: 'none', stroke: '#fff', 'stroke-width': 1.6 })
),
    // arrow
    s('path', { class: 'arrow', d: 'M108 34c16-10 36-10 52 2 M154 26l8 11-13 3', fill: 'none', stroke: '#47643f', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
    s('text', { x: 134, y: 18, 'text-anchor': 'middle', class: 'callout-label' }, 'lye \u2192 water'),
    // cup (tilts when played)
    s('g', { class: 'cup' },
      s('path', { d: 'M46 52h48l-5 56a7 7 0 0 1-7 6H58a7 7 0 0 1-7-6z', fill: '#fff', stroke: '#47643f', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
      s('path', { d: 'M49 74h42l-2 32a5 5 0 0 1-5 5H56a5 5 0 0 1-5-5z', fill: '#e9e2d2' }),
      s('text', { x: 70, y: 98, 'text-anchor': 'middle', class: 'cup-label' }, 'NaOH')),
    s('g', { class: 'grans' }, granules));
}
