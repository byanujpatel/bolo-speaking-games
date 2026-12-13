// ⌘K search across games, skills and pages.
import { GAMES, SKILLS, skillById } from '../games/registry.js';
import { h, esc } from '../engine/ui.js';

const PAGES = [
  { label: 'My progress', sub: 'Words spoken, trends, coach', href: '#/progress', e: '📈' },
  { label: 'Find my weak spot', sub: '30-second check', href: '#/check', e: '🎯' },
  { label: 'Report card', sub: 'Weekly grades', href: '#/report', e: '📒' },
  { label: 'Kivi Lab and settings', sub: 'Test Kivi, mic, theme, voice', href: '#/lab', e: '⚙️' },
];

export function openSearch() {
  if (document.querySelector('.scrim[data-search]')) return;
  const items = [
    ...GAMES.map((g) => ({ label: g.name, sub: `${skillById(g.skill).name} · ${g.hook}`, href: `#/play/${g.id}`, e: g.emoji, k: `${g.name} ${g.hook} ${g.skill} ${g.also.join(' ')}` })),
    ...SKILLS.map((s) => ({ label: s.name, sub: s.goal, href: `#/skill/${s.id}`, e: s.emoji, k: `${s.name} ${s.goal} ${s.desc}` })),
    ...PAGES.map((p) => ({ ...p, k: p.label + ' ' + p.sub })),
  ];
  const scrim = h(`<div class="scrim" data-search role="dialog" aria-label="Search"><div class="modal"><input placeholder="Search games and skills: “filler”, “hindi”, “tiger”…" aria-label="Search" /><div class="results"></div></div></div>`);
  const input = scrim.querySelector('input'), list = scrim.querySelector('.results');
  let sel = 0, shown = [];
  const draw = () => {
    const q = input.value.toLowerCase().trim();
    shown = (q ? items.filter((i) => q.split(/\s+/).every((w) => i.k.toLowerCase().includes(w))) : items).slice(0, 12);
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    list.innerHTML = shown.length ? shown.map((i, n) => `<a class="res ${n === sel ? 'on' : ''}" href="${i.href}"><span style="font-size:22px">${i.e}</span><span><b>${esc(i.label)}</b><br><span class="faint" style="font-size:12px">${esc(i.sub)}</span></span></a>`).join('') : '<div class="faint" style="padding:14px">Nothing found.</div>';
  };
  const close = () => scrim.remove();
  input.addEventListener('input', () => { sel = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, shown.length - 1); draw(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); }
    if (e.key === 'Enter' && shown[sel]) { location.hash = shown[sel].href; close(); }
    if (e.key === 'Escape') close();
  });
  scrim.addEventListener('click', (e) => { if (e.target === scrim || e.target.closest('.res')) setTimeout(close, 0); });
  document.body.append(scrim);
  draw();
  input.focus();
}
