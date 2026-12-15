// Home (pick a skill) and skill pages (pick a game).
import { SKILLS, GAMES, skillById, gamesForSkill, alsoForSkill, skillColor, gameById } from '../games/registry.js';
import { totals, skillGrades, trend, METRICS, lastPlayed } from '../engine/stats.js';
import { dailyChallenge, currentStreak } from '../engine/rewards.js';
import { coachTips } from '../engine/coach.js';
import { getState } from '../engine/store.js';
import { esc, fmt, fmt1 } from '../engine/ui.js';

const micLabel = { needed: '🎙️ Mic', helps: '🎙️ Mic optional', none: '⌨︎ Kivi edit mode' };

export function gameCard(g) {
  const best = getState().games[g.id]?.best;
  return `<a class="game-card" href="#/play/${g.id}" style="--c:${skillColor(g.skill)}">
    <div class="art"><span class="tag">${esc(skillById(g.skill).name)}</span>${best ? `<span class="best grade">Best ${best}</span>` : ''}${g.emoji}</div>
    <div class="body">
      <h3>${esc(g.name)}</h3>
      <p class="hook">${esc(g.hook)}</p>
      <div class="foot"><span class="chip">${g.time}</span><span class="chip">${micLabel[g.mic]}</span></div>
    </div>
  </a>`;
}

export function tipCard(t) {
  const href = t.link || (t.game ? `#/play/${t.game.id}` : '#/');
  const cta = t.cta || (t.game ? `Play ${esc(t.game.short || t.game.name)}` : 'Go');
  return `<div class="tip" style="--c:${t.game ? skillColor(t.game.skill) : 'var(--accent)'}">
    <div class="n">${t.e}</div>
    <div><h4>${esc(t.title)}</h4><p>${t.body}</p></div>
    <a class="btn sm" href="${href}">${cta} →</a>
  </div>`;
}

// The six games a first-time player sees, each with a line a 10-year-old gets at once.
export const STARTERS = [
  ['word-bridge', 'Every word you say builds a bridge. Every "um" makes a hole.'],
  ['mind-garden', 'Talk about a topic and grow a tree full of flowers.'],
  ['talk-city', 'Keep talking and a whole city grows. Stop, and floors fall.'],
  ['hot-seat', 'Be the guest on a live podcast and answer the host.'],
  ['tiger', 'Keep talking to run. Go quiet and the tiger catches you!'],
  ['sound-shootout', 'Say each word clearly to hit every target.'],
];

function starterCard([id, line], i) {
  const g = gameById(id);
  if (!g) return '';
  const best = getState().games[id]?.best;
  return `<a class="starter-card" href="#/play/${id}" style="--c:${skillColor(g.skill)};--i:${i}">
    <div class="sc-art"><span class="sc-emoji">${g.emoji}</span>${best ? `<span class="sc-best">Best ${best}</span>` : ''}</div>
    <div class="sc-body"><h3>${esc(g.short || g.name)}</h3><p>${esc(line)}</p><span class="sc-play">▶ Play</span></div>
  </a>`;
}

export function renderHome(page) {
  const t = totals();
  const recent = lastPlayed(1);
  const first = !t.words && !recent.length;
  const daily = dailyChallenge();
  const streak = currentStreak();
  const tip = first ? null : coachTips(1)[0];
  const cont = recent[0]?.game;
  page.innerHTML = `
  <section class="welcome">
    <span class="welcome-badge">🎙️ Free games you play with your voice</span>
    <h1>Talk to play.<br><span class="pill-hl">Play to speak better.</span></h1>
    <p class="lead">Pick a game, press <kbd class="fn">fn</kbd> and talk. The game listens to you and reacts to what you say.</p>
    <div class="welcome-cta">
      ${first || !cont
        ? `<a class="btn primary xl" href="#/play/word-bridge">▶ Play your first game</a>`
        : `<a class="btn primary xl" href="#/play/${cont.id}">▶ Continue ${esc(cont.short || cont.name)}</a><a class="btn lg" href="#/play/${daily.game.id}?daily">📅 Today's challenge: ${esc(daily.game.short || daily.game.name)}</a>`}
      <a class="btn ghost lg" href="#/games">See all ${GAMES.length} games</a>
    </div>
  </section>

  ${first ? `
  <section class="steps" aria-label="How to play">
    <div class="step"><span class="step-e">🎮</span><div><h3><b class="step-n">1</b>Pick a game</h3><p>Each game trains one speaking skill.</p></div></div>
    <div class="step"><span class="step-e">🎙️</span><div><h3><b class="step-n">2</b>Press fn and talk</h3><p>Kivi types what you say. No Kivi? Just type.</p></div></div>
    <div class="step"><span class="step-e">⭐</span><div><h3><b class="step-n">3</b>Get your score</h3><p>Plus one tip to do better next time.</p></div></div>
  </section>` : `
  <section class="welcome-back">
    <div class="wb-stat"><span>Words spoken</span><b>${fmt(t.words)}</b></div>
    <div class="wb-stat"><span>Today</span><b>${fmt(t.today)}</b></div>
    <div class="wb-stat"><span>Streak</span><b>${streak ? `🔥 ${streak} day${streak === 1 ? '' : 's'}` : '–'}</b></div>
    ${tip ? `<div class="wb-tip"><span>${tip.e}</span><div><b>${esc(tip.title)}</b><small>${tip.body}</small></div>${tip.link || tip.game ? `<a class="btn sm" href="${tip.link || `#/play/${tip.game.id}`}">${tip.cta || 'Play'} →</a>` : ''}</div>` : ''}
  </section>`}

  <div class="section-h"><h2>${first ? 'Start with one of these' : 'Popular games'}</h2><a class="btn sm ghost" href="#/games">All games →</a></div>
  <div class="starter-grid">${STARTERS.map(starterCard).join('')}</div>
  <p class="home-foot">Not sure what to practise? <a href="#/check">Take the 30-second check →</a><br><span class="faint">Built for Kivi voice typing. Everything you say stays in this browser.</span></p>`;
}

// All games, with one row of skill filters.
export function renderGames(page, _id, query) {
  const want = query?.get?.('skill');
  const sel = SKILLS.some((s) => s.id === want) ? want : 'all';
  page.innerHTML = `
  <div class="games-head"><h1>All games</h1><p class="lead">${GAMES.length} games. Pick one, press <kbd class="fn">fn</kbd> and talk.</p></div>
  <div class="filter-chips" role="tablist">
    <button class="fchip ${sel === 'all' ? 'on' : ''}" type="button" data-f="all">All</button>
    ${SKILLS.map((s) => `<button class="fchip ${sel === s.id ? 'on' : ''}" type="button" data-f="${s.id}" style="--c:${skillColor(s.id)}" title="${esc(s.goal)}">${s.emoji} ${s.name}</button>`).join('')}
  </div>
  <p class="faint fgoal" data-goal></p>
  <div class="grid auto" data-list>${GAMES.map((g) => gameCard(g).replace('<a class="game-card"', `<a data-skill="${g.skill}" class="game-card"`)).join('')}</div>`;
  const apply = (f) => {
    page.querySelectorAll('.fchip').forEach((b) => b.classList.toggle('on', b.dataset.f === f));
    page.querySelectorAll('[data-list] > a').forEach((a) => { a.hidden = f !== 'all' && a.dataset.skill !== f; });
    const s = skillById(f);
    page.querySelector('[data-goal]').textContent = s ? `${s.name}: ${s.goal}. ${s.desc}` : 'Every game works the same way: press fn, talk, get your score.';
  };
  page.querySelectorAll('.fchip').forEach((b) => b.addEventListener('click', () => apply(b.dataset.f)));
  apply(sel);
}

const SKILL_METRICS = {
  fluency: ['fillers', 'pauses'], clarity: ['wpm', 'sentLen'], precision: ['sentLen', 'coherence'], persuasion: ['hedges', 'coherence'],
  structure: ['coherence', 'sentLen'], vocabulary: ['unique', 'rare'], languages: ['unique', 'fillers'],
};

export function metricCard(key) {
  const m = METRICS[key];
  const tr = trend(key);
  const v = tr.now;
  const cls = tr.verdict === 'better' ? 'up' : tr.verdict === 'worse' ? 'down' : 'flat';
  const txt = tr.verdict === 'new' ? 'Play more to see a trend' : tr.verdict === 'flat' ? 'Steady' : `${tr.verdict === 'better' ? '▲ Better' : '▼ Worse'} (was ${fmt1(tr.before)})`;
  return `<div class="metric"><div class="label"><span>${m.label}</span><span class="faint">${m.unit}</span></div>
    <div class="value">${v == null ? '–' : fmt1(v)}</div><div class="delta ${cls}">${txt}</div></div>`;
}

export function renderSkill(page, id) {
  const s = skillById(id);
  if (!s) { page.innerHTML = '<div class="card">Unknown skill.</div>'; return; }
  const g = skillGrades()[id];
  const games = gamesForSkill(id), also = alsoForSkill(id);
  const idx = SKILLS.indexOf(s) + 1;
  page.innerHTML = `
  <section class="skill-hero" style="--c:${skillColor(id)}">
    <div class="row" style="gap:8px"><span class="chip mono">0${idx}</span><span class="faint" style="font-size:13px">Skill</span></div>
    <h1 style="margin-top:12px">${s.name}</h1>
    <p>${esc(s.goal)}. ${esc(s.desc)}</p>
    <div class="row wrap"><span class="chip">${games.length} games</span><span class="chip">${g.grade ? 'Your grade: ' + g.grade : 'Not tried yet'}</span><span class="chip">${g.rounds} rounds played</span></div>
    <div class="watermark">${s.emoji}</div>
  </section>
  <div class="section-h"><h2>Games</h2></div>
  <div class="grid auto">${games.map(gameCard).join('')}</div>
  ${also.length ? `<div class="section-h"><h2>Also trains ${s.name.toLowerCase()}</h2></div><div class="grid auto">${also.map(gameCard).join('')}</div>` : ''}
  <div class="section-h"><h2>Your ${s.name.toLowerCase()} numbers</h2><a class="btn sm ghost" href="#/progress">All progress →</a></div>
  <div class="grid g2">${SKILL_METRICS[id].map(metricCard).join('')}</div>`;
}
