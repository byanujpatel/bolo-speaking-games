// My progress: words spoken, "am I improving?", the coach's actions, patterns, records and badges.
import { SKILLS, skillColor, allBadges, gameById } from '../games/registry.js';
import { totals, trend, series, METRICS, dailyWords, skillGrades, spokenTurns, langTotals, changeText } from '../engine/stats.js';
import { coachTips, summaryLine } from '../engine/coach.js';
import { currentStreak } from '../engine/rewards.js';
import { getState, resetAll, exportData } from '../engine/store.js';
import { fillers, lowerWords, repeatedPhrases, topWords } from '../engine/text.js';
import { lastNDays } from '../engine/rng.js';
import { esc, fmt, fmt1, sparkline, toast } from '../engine/ui.js';
import { tipCard } from './home.js';

const GOOD = { fillers: 'Good: under 1', hedges: 'Good: under 1', unique: 'Good: 60+', coherence: 'Good: 70%+', pauses: 'Good: under 2', wpm: 'Good: 110–160', sentLen: 'Good: 8–20', rare: 'Good: 3+' };

function trendCard(key) {
  const m = METRICS[key];
  const tr = trend(key);
  const cls = tr.verdict === 'better' ? 'up' : tr.verdict === 'worse' ? 'down' : 'flat';
  const color = tr.verdict === 'better' ? 'var(--good)' : tr.verdict === 'worse' ? 'var(--bad)' : 'var(--accent)';
  const pct = tr.change != null && m.better !== 'band' ? ` ${changeText(tr)}` : '';
  const txt = tr.verdict === 'new' ? 'Need a few more turns' : tr.verdict === 'flat' ? '→ Steady' : `${tr.verdict === 'better' ? '▲ Improving' : '▼ Slipping'}${pct}`;
  return `<div class="metric">
    <div class="label"><span>${m.label}</span><span class="faint">${m.unit}</span></div>
    <div class="value">${tr.now == null ? '–' : fmt1(tr.now)}</div>
    ${sparkline(series(key), { color })}
    <div class="row spread"><span class="delta ${cls}">${txt}</span><span class="faint" style="font-size:11px">${GOOD[key]}</span></div>
  </div>`;
}

function dayBars(days) {
  const max = Math.max(50, ...days.map((d) => d.words));
  const w = 100 / days.length;
  return `<svg viewBox="0 0 100 40" preserveAspectRatio="none" style="width:100%;height:120px;display:block">
    ${days.map((d, i) => { const hh = (d.words / max) * 36; return `<rect x="${i * w + w * 0.15}" y="${38 - hh}" width="${w * 0.7}" height="${Math.max(hh, 0.6)}" rx="0.8" fill="${d.words ? 'var(--accent)' : 'var(--card-3)'}"><title>${d.day}: ${d.words} words</title></rect>`; }).join('')}
  </svg>
  <div class="row spread faint mono" style="font-size:11px"><span>${days[0].day.slice(5)}</span><span>today</span></div>`;
}

export function renderProgress(page) {
  const s = getState();
  const t = totals();
  const turns = spokenTurns();
  const grades = skillGrades();
  const corpus = s.corpus;
  const lw = lowerWords(corpus);
  const f = fillers(corpus);
  const top = topWords(lw, 12);
  const reps = repeatedPhrases(lw, 3).slice(0, 6);
  const langs = langTotals(7);
  const langSum = Object.values(langs).reduce((a, b) => a + b, 0) || 1;
  const week = new Set(lastNDays(7));
  const newWords = Object.entries(s.vocab || {}).filter(([, d]) => week.has(d)).map(([w]) => w).filter((w) => w.length >= 5).slice(-30);
  const qPerTurn = turns.length ? turns.slice(-20).reduce((a, x) => a + (x.questions || 0), 0) / Math.min(20, turns.length) : 0;
  const badges = allBadges();
  const recs = Object.entries(s.records).sort((a, b) => (a[1].game ? 1 : 0) - (b[1].game ? 1 : 0));

  page.innerHTML = `
  <div class="row spread wrap"><h1 style="font-size:40px;font-weight:850;letter-spacing:-.04em">My progress</h1>
    <div class="row"><a class="btn" href="#/report">📒 Weekly report card</a><a class="btn primary" href="#/check">🎯 30-second check</a></div></div>
  <div class="summary-line" style="margin-top:16px">📣 ${esc(summaryLine())}</div>

  <div class="grid g4" style="margin-top:16px">
    <div class="metric"><div class="label">Words spoken (all time)</div><div class="value" style="font-size:40px">${fmt(t.words)}</div><div class="faint" style="font-size:12px">${t.level.e} ${t.level.name}${t.level.next ? ` · ${fmt(t.level.next.min - t.xp)} XP to ${t.level.next.name}` : ''}</div></div>
    <div class="metric"><div class="label">Today</div><div class="value">${fmt(t.today)}<small>words</small></div><div class="faint" style="font-size:12px">This week: ${fmt(t.week)}</div></div>
    <div class="metric"><div class="label">Time talking</div><div class="value">${fmt1(t.seconds / 60)}<small>min</small></div><div class="faint" style="font-size:12px">${fmt(t.turns)} turns</div></div>
    <div class="metric"><div class="label">Streak</div><div class="value">${currentStreak() ? '🔥 ' + currentStreak() : '–'}<small>days</small></div><div class="faint" style="font-size:12px">Best: ${s.profile.bestStreak || 0} days</div></div>
  </div>

  <div class="section-h"><h2>Words per day</h2><span class="muted" style="font-size:13px">Last 14 days</span></div>
  <div class="card">${dayBars(dailyWords(14))}</div>

  <div class="section-h"><h2>Are you improving?</h2><span class="muted" style="font-size:13px">Your latest turns vs the ones before · line = last 20 turns</span></div>
  <div class="grid g4">${['fillers', 'pauses', 'coherence', 'unique', 'hedges', 'wpm', 'sentLen', 'rare'].map(trendCard).join('')}</div>

  <div class="section-h"><h2>Do these next</h2><span class="muted" style="font-size:13px">Ranked by what will help most</span></div>
  <div class="stack">${coachTips(5).map(tipCard).join('')}</div>

  <div class="section-h"><h2>Skill grades</h2><span class="muted" style="font-size:13px">Average game score, last 10 rounds</span></div>
  <div class="card bars">${SKILLS.map((k) => { const g = grades[k.id]; return `<a class="bar-row" href="#/skill/${k.id}" style="--c:${skillColor(k.id)}"><span>${k.emoji} ${k.name}</span><div class="bar"><i style="width:${g.avg ?? 0}%"></i></div><span class="grade ${g.grade ? '' : 'none'}">${g.grade || '–'}</span></a>`; }).join('')}</div>

  <div class="section-h"><h2>Your word patterns</h2><span class="muted" style="font-size:13px">From your last ${fmt(lw.length)} words</span></div>
  <div class="grid g2">
    <div class="card stack"><b>Top words</b><div class="word-cloud">${top.length ? top.map(([w, c]) => `<span class="chip">${esc(w)} <span class="faint">${c}</span></span>`).join('') : '<span class="faint">Play a few turns first.</span>'}</div>
      <b style="margin-top:8px">Phrases you repeat</b><div class="word-cloud">${reps.length ? reps.map(([w, c]) => `<span class="chip">“${esc(w)}” <span class="faint">${c}×</span></span>`).join('') : '<span class="faint">No repeated phrases yet. Nice.</span>'}</div></div>
    <div class="card stack">
      <div class="row spread"><b>Your #1 filler</b><span class="chip ${f.top ? 'bad' : 'good'}">${f.top ? `“${esc(f.top[0])}” × ${f.top[1]}` : 'None so far'}</span></div>
      <div class="row spread"><b>Questions per turn</b><span class="chip">${fmt1(qPerTurn)}</span></div>
      <b>Language mix (7 days)</b>
      <div class="bars">${Object.keys(langs).length ? Object.entries(langs).sort((a, b) => b[1] - a[1]).map(([l, v]) => `<div class="bar-row"><span>${esc(l)}</span><div class="bar"><i style="width:${Math.round((v / langSum) * 100)}%"></i></div><span class="mono faint">${Math.round((v / langSum) * 100)}%</span></div>`).join('') : '<span class="faint">No turns this week.</span>'}</div>
      <b>New words this week</b><div class="word-cloud">${newWords.length ? newWords.map((w) => `<span class="chip good">${esc(w)}</span>`).join('') : '<span class="faint">New words you use will show up here.</span>'}</div>
    </div>
  </div>

  <div class="section-h"><h2>Records</h2></div>
  <div class="records">${recs.length ? recs.map(([, r]) => `<div class="record"><div class="v">${fmt(r.v)} <span class="faint" style="font-size:13px">${esc(r.unit || '')}</span></div><div class="k">${r.game ? esc(gameById(r.game)?.short || gameById(r.game)?.name || '') + ' · ' : ''}${esc(r.label)}</div><div class="faint mono" style="font-size:11px">${r.day}</div></div>`).join('') : '<div class="faint">Records appear after your first turn.</div>'}</div>

  <div class="section-h"><h2>Badges</h2><span class="muted" style="font-size:13px">${Object.keys(s.profile.badges).length} of ${badges.length}</span></div>
  <div class="badge-grid">${badges.map((b) => `<div class="badge ${s.profile.badges[b.id] ? '' : 'locked'}"><div class="e">${b.e}</div><b>${esc(b.name)}</b><span>${esc(b.desc)}</span></div>`).join('')}</div>

  <div class="section-h"><h2>Your data</h2></div>
  <div class="card row wrap spread"><span class="muted">Everything is saved in this browser only. Nothing is uploaded.</span>
    <div class="row"><button class="btn sm" data-export type="button">Download my data</button><button class="btn sm ghost" data-reset type="button" style="color:var(--bad)">Reset everything</button></div></div>`;

  page.querySelector('[data-export]').addEventListener('click', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' }));
    a.download = 'bolo-progress.json';
    a.click();
  });
  page.querySelector('[data-reset]').addEventListener('click', () => {
    if (confirm('Delete all words, stats, records and badges saved in this browser? This cannot be undone.')) { resetAll(); toast('Progress reset'); location.hash = '#/'; location.reload(); }
  });
}
