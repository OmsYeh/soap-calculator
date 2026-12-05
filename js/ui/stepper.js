// Stepper: clickable pills with a progress line, status check / warning dot, aria-current.

import { h } from './dom.js';
import { STEP_TITLES } from './shared.js';
import { uiIcon } from './art.js';

export function createStepper(onGo) {
  const pills = STEP_TITLES.map((title, i) => {
    const mark = h('span', { class: 'pill-mark', 'aria-hidden': 'true' }, String(i + 1));
    const b = h('button', { type: 'button', class: 'pill', id: `pill-${i + 1}`, onclick: () => onGo(i) },
      mark, h('span', { class: 'pill-label' }, title));
    return { b, mark, title };
  });
  const fill = h('div', { class: 'progress-fill' });
  const list = h('ol', { class: 'pills' }, pills.map(p => h('li', {}, p.b)));
  const current = h('p', { class: 'step-current', 'aria-hidden': 'true' });
  const el = h('nav', { class: 'stepper', 'aria-label': 'Steps' }, h('div', { class: 'progress-line' }, fill), list, current);
  return {
    el,
    setStep(i) {
      pills.forEach((p, k) => { p.b.classList.toggle('is-active', k === i); if (k === i) p.b.setAttribute('aria-current', 'step'); else p.b.removeAttribute('aria-current'); });
      fill.style.width = `${i / (pills.length - 1) * 100}%`;
      current.textContent = `Step ${i + 1} of ${pills.length}: ${STEP_TITLES[i]}`;
    },
    setStatus(statuses) {
      pills.forEach((p, k) => {
        const st = statuses[k];
        p.b.dataset.status = st;
        p.mark.replaceChildren(...(st === 'ok' ? [uiIcon('check', 16)] : [String(k + 1)]));
        p.b.setAttribute('aria-label', `Step ${k + 1}: ${p.title}${st === 'ok' ? ', complete' : st === 'error' ? ', needs attention' : ''}`);
      });
    },
  };
}
