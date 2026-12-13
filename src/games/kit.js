// Small helpers shared by the backlog games.
import { findPhrases, escapeHtml } from '../engine/text.js';

export const card = (k, t, extra = '') => `<div class="k">${k}</div><div class="t">${t}</div>${extra}`;
export const checkRow = (ok, title, sub = '') => `<div class="check ${ok ? 'ok' : ok === false ? 'no' : ''}"><span class="box">${ok ? '✓' : ok === false ? '✗' : '·'}</span><span><b>${escapeHtml(title)}</b>${sub ? `<br><span class="faint" style="font-size:12px">${sub}</span>` : ''}</span></div>`;
// Which phrases from the list appear (distinct, case-insensitive)?
export const found = (text, list) => [...new Set(findPhrases(text, list).map((m) => m.key))];
export const hasAny = (text, list) => found(text, list).length > 0;
export const starsFrom = (score, [a, b, c] = [50, 70, 90]) => (score >= c ? 3 : score >= b ? 2 : score >= a ? 1 : 0);
export const clamp100 = (v) => Math.max(0, Math.min(100, Math.round(v)));
export const pickSeeded = (ctx, arr) => arr[Math.floor((ctx.daily ? ctx.rand : Math.random)() * arr.length)];
