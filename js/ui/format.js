// Display formatting only. Numbers come from the engine; this just rounds and adds units.

import { round1, gToOz, ozToG } from '../chem.js';
import { state } from './state.js';

export const toG = (v) => (state.unit === 'oz' ? ozToG(v) : v);
export const g1 = (g) => round1(g).toFixed(1);
export const fmtW = (g) => (state.unit === 'oz' ? `${gToOz(g).toFixed(2)} oz` : `${g1(g)} g`);
export const fmtWBoth = (g) => (state.unit === 'oz' ? `${gToOz(g).toFixed(2)} oz (${g1(g)} g)` : `${g1(g)} g`);
export const inputWeight = (g) => (!Number.isFinite(g) ? '' : state.unit === 'oz' ? String(Number(gToOz(g).toFixed(2))) : String(round1(g)));
/** Essential oils: always grams to 0.1 g (oz alongside in oz mode), never drops. */
export const fmtEo = (g) => (state.unit === 'oz' ? `${g1(g)} g (${gToOz(g).toFixed(2)} oz)` : `${g1(g)} g`);
export const pct1 = (p) => (Number.isFinite(p) ? Number(p.toFixed(1)).toString() : '');
export const pct2 = (p) => (Number.isFinite(p) ? Number(p.toFixed(2)).toString() : '');
export const cap = (s) => s[0].toUpperCase() + s.slice(1);
