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

function skillCard(s, grade) {
  const n = gamesForSkill(s.id).length;
  return `<a class="skill-card" href="#/skill/${s.id}" style="--c:${skillColor(s.id)}">
    <div class="ico">${s.emoji}</div>
    <h3>${s.name}</h3>
    <p class="goal">${esc(s.goal)}</p>
    <div class="meta"><span>${n} games</span>${grade.grade ? `<span class="grade">${grade.grade}</span>` : '<span class="grade none">Not tried</span>'}</div>
    <div class="watermark">${s.emoji}</div>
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

export function renderHome(page) {
  const t = totals();
  const grades = skillGrades();
  const daily = dailyChallenge();
  const tips = coachTips(3);
  const recent = lastPlayed(4);
  const streak = currentStreak();
  page.innerHTML = `
  <section class="hero">
    <div>
      <div class="hero-badges"><span class="chip"><span class="dot"></span> Runs in your browser</span><span class="chip">${GAMES.length} voice games</span><span class="chip">Built for Kivi</span></div>
      <h1>What do you want to <span class="pill-hl">get better</span> at?</h1>
      <p class="lead">Pick a skill, tap the mic and talk. Kivi types what you say, the game scores it, and every word adds to your progress.</p>
      <div class="row wrap">
        <a class="btn primary lg" href="#/check">🎯 Not sure? Find my weak spot (30 s)</a>
        <a class="btn lg" href="#/progress">📈 My progress</a>
      </div>
    </div>
    <div class="today-card">
      <div class="row spread"><span class="chip acc">📅 Today's challenge</span><span class="faint mono" style="font-size:12px">${daily.day}</span></div>
      <div class="row" style="gap:14px"><div style="font-size:46px">${daily.game.emoji}</div><div><h3>${esc(daily.game.name)}</h3><p class="muted" style="font-size:14px">${esc(daily.game.hook)}</p></div></div>
      <a class="btn primary" href="#/play/${daily.game.id}?daily">Play today's challenge →</a>
      <div class="row spread" style="margin-top:6px;border-top:1px solid var(--line);padding-top:12px">
        <div><div class="faint" style="font-size:12px">Words spoken</div><div class="big-num">${fmt(t.words)}</div></div>
        <div style="text-align:right"><div class="faint" style="font-size:12px">Today · Streak</div><div style="font-size:22px;font-weight:800">${fmt(t.today)} · ${streak ? '🔥 ' + streak : '–'}</div></div>
      </div>
    </div>
  </section>

  <div class="section-h"><h2>Pick a skill</h2><span class="muted" style="font-size:13px">Grades come from your last 10 rounds in each skill</span></div>
  <div class="grid g4">${SKILLS.map((s) => skillCard(s, grades[s.id])).join('')}
    <a class="skill-card" href="#/check" style="--c:var(--accent)"><div class="ico">🎯</div><h3>Not sure?</h3><p class="goal">Talk for 30 seconds and we pick your weakest skill.</p><div class="meta"><span>30 seconds</span><span class="grade">Start</span></div></a>
  </div>

  <div class="section-h"><h2>Your coach says</h2><a class="btn sm ghost" href="#/progress">See all progress →</a></div>
  <div class="stack">${tips.map(tipCard).join('')}</div>

  ${recent.length ? `<div class="section-h"><h2>Jump back in</h2></div><div class="grid auto">${recent.map((r) => gameCard(r.game)).join('')}</div>` : ''}

  <div class="section-h"><h2>Start with these</h2><span class="muted" style="font-size:13px">The ${GAMES.filter((g) => g.prd).length} flagship games</span></div>
  <div class="grid auto">${GAMES.filter((g) => g.prd).map(gameCard).join('')}</div>`;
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
