// App shell: JellyKit-style sidebar (skills with counts, expandable game lists) and the top bar.
import { SKILLS, gamesForSkill, skillColor, gameById, skillById } from '../games/registry.js';
import { totals, skillGrades } from '../engine/stats.js';
import { currentStreak, levelFor } from '../engine/rewards.js';
import { getState, setting } from '../engine/store.js';
import { h, esc, fmt, countUp } from '../engine/ui.js';

export function buildShell(app) {
  app.innerHTML = `
  <div class="app">
    <aside class="side" aria-label="Main navigation"></aside>
    <div class="main">
      <header class="topbar">
        <button class="btn ghost icon-btn menu-btn" type="button" aria-label="Menu">☰</button>
        <nav class="crumbs" aria-label="Breadcrumb"></nav>
        <div class="top-actions">
          <span class="chip" data-streak title="Daily streak"></span>
          <a class="btn sm ghost" href="#/lab" title="Kivi Lab and settings">⚙︎ Kivi Lab</a>
          <button class="btn ghost icon-btn" type="button" data-theme-toggle aria-label="Switch theme">◐</button>
        </div>
      </header>
      <main class="page" id="page"></main>
    </div>
  </div>`;
  const side = app.querySelector('.side');
  app.querySelector('.menu-btn').addEventListener('click', () => side.classList.toggle('open'));
  app.querySelector('[data-theme-toggle]').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    setting('theme', next);
  });
  return { side, page: app.querySelector('#page'), crumbs: app.querySelector('.crumbs'), streak: app.querySelector('[data-streak]') };
}

export function renderSide(side, route) {
  const t = totals();
  const grades = skillGrades();
  const lv = levelFor(t.xp);
  const open = new Set(getState().settings.openSkills || []);
  const activeGame = route.name === 'play' ? gameById(route.id) : null;
  const activeSkill = route.name === 'skill' ? route.id : activeGame?.skill;
  if (activeSkill) open.add(activeSkill);
  const item = (href, ico, label, on, extra = '') => `<a class="nav-item ${on ? 'on' : ''}" href="${href}" title="${label}"><i class="ni">${ico}</i><span>${label}</span>${extra}</a>`;
  side.innerHTML = `
    <a class="logo" href="#/"><span class="logo-mark">🎙</span><span>BOLO<small>Speaking games for Kivi</small></span></a>
    <button class="search-btn" type="button" data-search title="Search games"><i class="ni">⌕</i><span>Search games</span><span class="kbd">⌘K</span></button>
    ${item('#/', '⌂', 'Home', route.name === 'home')}
    ${item('#/progress', '📈', 'My progress', route.name === 'progress')}
    ${item('#/check', '🎯', 'Find my weak spot', route.name === 'check')}
    ${item('#/report', '📒', 'Report card', route.name === 'report')}
    <div class="nav-label">Skills</div>
    ${SKILLS.map((s) => {
      const games = gamesForSkill(s.id);
      const isOpen = open.has(s.id);
      return `<div class="nav-group" data-skill="${s.id}">
        <a class="nav-item ${route.name === 'skill' && route.id === s.id ? 'on' : ''}" href="#/skill/${s.id}" title="${s.name}" style="--c:${skillColor(s.id)}">
          <span class="tile-ico">${s.emoji}</span><span>${s.name}</span><span class="count">${grades[s.id].grade || games.length}</span>
          <span class="caret" data-caret="${s.id}" role="button" aria-label="Show ${s.name} games" style="margin-left:4px;font-size:11px;opacity:.6">${isOpen ? '▾' : '▸'}</span>
        </a>
        ${isOpen ? `<div class="nav-sub">${games.map((g) => `<a href="#/play/${g.id}" class="${activeGame?.id === g.id ? 'on' : ''}"><span>${g.emoji} ${esc(g.short || g.name)}</span></a>`).join('')}</div>` : ''}
      </div>`;
    }).join('')}
    <div class="side-foot">
      <div class="me-card">
        <div class="me-row"><span>Words spoken</span><span>${currentStreak() ? `🔥 ${currentStreak()}` : ''}</span></div>
        <div class="big" data-words>${fmt(t.words)}</div>
        <div class="me-row"><span>Today ${fmt(t.today)}</span><span>${lv.e} ${lv.name}</span></div>
        <div class="xpbar" title="${fmt(t.xp)} XP"><i style="width:${Math.round(lv.progress * 100)}%"></i></div>
      </div>
    </div>`;
  side.querySelectorAll('[data-caret]').forEach((c) => c.addEventListener('click', (e) => {
    e.preventDefault(); e.stopPropagation();
    const id = c.dataset.caret;
    const list = new Set(getState().settings.openSkills || []);
    list.has(id) ? list.delete(id) : list.add(id);
    setting('openSkills', [...list]);
    renderSide(side, route);
  }));
}

export function bumpWords(side) {
  const el = side.querySelector('[data-words]');
  if (el) countUp(el, totals().words);
}

export function renderCrumbs(el, route) {
  const parts = [`<a href="#/">Home</a>`];
  if (route.name === 'skill') parts.push(`<b>${esc(skillById(route.id)?.name || '')}</b>`);
  else if (route.name === 'play') {
    const g = gameById(route.id);
    if (g) parts.push(`<a href="#/skill/${g.skill}">${esc(skillById(g.skill).name)}</a>`, `<b>${esc(g.short || g.name)}</b>`);
  } else if (route.name !== 'home') parts.push(`<b>${{ progress: 'My progress', report: 'Report card', check: 'Find my weak spot', lab: 'Kivi Lab and settings' }[route.name] || ''}</b>`);
  el.innerHTML = parts.join('<span>/</span>');
}

export function renderStreak(el) {
  const s = currentStreak();
  el.textContent = s ? `🔥 ${s}-day streak` : '🔥 Start a streak';
}
