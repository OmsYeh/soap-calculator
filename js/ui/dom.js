// Tiny DOM helpers. Text only, never innerHTML.

const SVGNS = 'http://www.w3.org/2000/svg';
const PROPS = new Set(['value', 'checked', 'disabled', 'hidden', 'selected']);

function fill(el, props, kids, isSvg) {
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'style' && typeof v === 'string') el.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (!isSvg && PROPS.has(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

/** HTML element builder. */
export function h(tag, props = {}, ...kids) { return fill(document.createElement(tag), props, kids, false); }
/** SVG element builder. */
export function s(tag, props = {}, ...kids) { return fill(document.createElementNS(SVGNS, tag), props, kids, true); }

export const $ = (id) => document.getElementById(id);
export const clear = (el) => el.replaceChildren();

/** Set text; if it changed, play a brief highlight (never a count-up: the final text is shown at once). */
export function setText(el, text) {
  if (el.textContent === text) return;
  el.textContent = text;
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
}

/** Re-render a container only when its signature changed (keeps focus and hover on stable content). */
export function renderIfChanged(box, sig, fn) {
  if (box.dataset.sig === sig) return false;
  box.dataset.sig = sig;
  clear(box);
  fn(box);
  return true;
}

let counter = 0;
export const uid = (p = 'id') => `${p}-${++counter}`;

/** Run fn (which rebuilds part of `container`), then restore focus to the element with the same data-key, or `fallback`. */
export function keepFocus(container, fn, fallback = null) {
  const a = document.activeElement;
  const key = a && a !== document.body && container.contains(a) ? a.dataset.key : undefined;
  fn();
  if (key === undefined) return;
  const t = [...container.querySelectorAll('[data-key]')].find(e => e.dataset.key === key);
  (t || fallback)?.focus({ preventScroll: true });
}
