// Tiny DOM helpers shared by the shell and games.
export { escapeHtml as esc } from './text.js';

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.childElementCount === 1 ? t.content.firstElementChild : t.content;
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const fmt = (n) => (n == null || Number.isNaN(n) ? '–' : Math.round(n).toLocaleString('en-IN'));
export const fmt1 = (n) => (n == null || Number.isNaN(n) ? '–' : (Math.round(n * 10) / 10).toLocaleString('en-IN'));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

let toastBox = null;
export function toast(msg, cls = '', ms = 2600) {
  if (!toastBox) { toastBox = h('<div class="toasts" aria-live="polite"></div>'); document.body.append(toastBox); }
  const el = h(`<div class="toast ${cls}"></div>`);
  el.textContent = msg;
  toastBox.append(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 320); }, ms);
}

export function stars(n, max = 3) {
  let s = '';
  for (let i = 0; i < max; i++) s += `<span class="${i < n ? '' : 'off'}">⭐</span>`;
  return `<div class="stars" aria-label="${n} of ${max} stars">${s}</div>`;
}

// SVG sparkline. values: numbers (nulls skipped). goodUp: colour rule.
export function sparkline(values, { w = 160, h = 36, color = 'var(--accent)' } = {}) {
  const v = values.map((x, i) => [i, x]).filter(([, x]) => x != null && !Number.isNaN(x));
  if (v.length < 2) return `<svg class="spark" viewBox="0 0 ${w} ${h}"><line x1="0" y1="${h - 4}" x2="${w}" y2="${h - 4}" stroke="var(--line-2)" stroke-dasharray="3 4"/></svg>`;
  const xs = v.map(([i]) => i), ys = v.map(([, y]) => y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const X = (i) => ((i - x0) / Math.max(1, x1 - x0)) * (w - 6) + 3;
  const Y = (y) => h - 4 - ((y - y0) / Math.max(1e-9, y1 - y0)) * (h - 10);
  const d = v.map(([i, y], k) => `${k ? 'L' : 'M'}${X(i).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  const [li, ly] = v[v.length - 1];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><circle cx="${X(li)}" cy="${Y(ly)}" r="3" fill="${color}"/></svg>`;
}

// Count-up animation for big numbers.
export function countUp(el, to, ms = 700) {
  const from = Number(el.dataset.v || 0);
  el.dataset.v = to;
  if (reducedMotion() || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / ms);
    el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
