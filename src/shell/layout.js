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
    <div class="side-scrim" aria-hidden="true"></div>
    <div class="main">
      <header class="topbar">
        <button class="btn ghost icon-btn menu-btn" type="button" aria-label="Menu">☰</button>
        <nav class="crumbs" aria-label="Breadcrumb"></nav>
        <div class="top-actions">
          <span class="chip" data-streak title="Daily streak"></span>
          <a class="btn sm ghost" href="#/lab" title="Kivi Lab and settings">⚙︎ Settings</a>
          <button class="btn ghost icon-btn" type="button" data-theme-toggle aria-label="Switch theme">◐</button>
        </div>
      </header>
      <main class="page" id="page"></main>
    </div>
  </div>`;
  const side = app.querySelector('.side');
  app.querySelector('.menu-btn').addEventListener('click', () => side.classList.toggle('open'));
  // Tap outside the drawer, or press Esc, to close it.
  app.querySelector('.side-scrim').addEventListener('click', () => side.classList.remove('open'));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && side.classList.contains('open')) side.classList.remove('open'); });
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
  // Opening a skill page or one of its games opens that skill once; after that the user's clicks decide.
  if (activeSkill && !open.has(activeSkill)) { open.add(activeSkill); setting('openSkills', [...open]); }
  const item = (href, ico, label, on, extra = '') => `<a class="nav-item ${on ? 'on' : ''}" href="${href}" title="${label}"><i class="ni">${ico}</i><span>${label}</span>${extra}</a>`;
  side.innerHTML = `
    <a class="logo" href="#/"><span class="logo-mark">🎙</span><span>BOLO<small>Voice games · built for Kivi</small></span></a>
    <button class="search-btn" type="button" data-search title="Search games"><i class="ni">⌕</i><span>Search games</span><span class="kbd">⌘K</span></button>
    ${item('#/', '⌂', 'Home', route.name === 'home')}
    ${item('#/games', '🎮', 'All games', route.name === 'games')}
    ${item('#/progress', '📈', 'My progress', ['progress', 'report', 'check'].includes(route.name))}
    <div class="nav-label">Games by skill</div>
    ${SKILLS.map((s) => {
      const games = gamesForSkill(s.id);
      const isOpen = open.has(s.id);
      const grade = grades[s.id].grade;
      return `<div class="nav-group ${isOpen ? 'open' : ''}" data-skill="${s.id}">
        <button class="nav-item skill-row ${route.name === 'skill' && route.id === s.id ? 'on' : ''}" type="button" data-toggle="${s.id}" aria-expanded="${isOpen}" title="${s.name}: ${esc(s.goal)}" style="--c:${skillColor(s.id)}">
          <span class="tile-ico">${s.emoji}</span><span>${s.name}</span><span class="count">${grade ? `<b class="g">${grade}</b>` : games.length}</span><span class="caret" aria-hidden="true">▸</span>
        </button>
        <div class="nav-sub"><div>
          <a href="#/skill/${s.id}" class="sub-all ${route.name === 'skill' && route.id === s.id ? 'on' : ''}"><span>About ${esc(s.name.toLowerCase())} →</span></a>
          ${games.map((g) => `<a href="#/play/${g.id}" class="${activeGame?.id === g.id ? 'on' : ''}"><span>${g.emoji} ${esc(g.short || g.name)}</span></a>`).join('')}
        </div></div>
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
  // One click opens a skill's game list, the next click closes it.
  side.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.toggle;
    // The icon rail during play shows no lists: go to the skill page instead.
    if (document.querySelector('.app')?.classList.contains('playing') && !side.classList.contains('open')) { location.hash = `#/skill/${id}`; return; }
    const group = b.closest('.nav-group');
    const nowOpen = !group.classList.contains('open');
    group.classList.toggle('open', nowOpen);
    b.setAttribute('aria-expanded', nowOpen);
    const list = new Set(getState().settings.openSkills || []);
    nowOpen ? list.add(id) : list.delete(id);
    setting('openSkills', [...list]);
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
  } else if (route.name !== 'home') parts.push(`<b>${{ games: 'All games', progress: 'My progress', report: 'Report card', check: 'Find my weak spot', lab: 'Kivi Lab and settings' }[route.name] || ''}</b>`);
  el.innerHTML = parts.join('<span>/</span>');
}

export function renderStreak(el) {
  const s = currentStreak();
  el.textContent = s ? `🔥 ${s}-day streak` : '🔥 Start a streak';
}
