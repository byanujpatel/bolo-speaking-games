// "Find my weak spot": one 30-second free-talk turn, then the skill that needs the most work.
import { SKILLS, gamesForSkill, skillColor } from '../games/registry.js';
import { createTray } from '../engine/tray.js';
import { mic } from '../engine/mic.js';
import { turnTip } from '../engine/coach.js';
import { markTranscript } from '../engine/text.js';
import { getState, persist } from '../engine/store.js';
import { pick } from '../engine/rng.js';
import { esc, fmt, fmt1 } from '../engine/ui.js';
import { sfx, confetti } from '../engine/fx.js';

const TOPICS = ['Tell us about your day so far', 'Describe your favourite street food', 'What is a movie you liked, and why?', 'Explain your job or studies to a stranger', 'Plan your perfect Sunday', 'What would you change about your city?'];

export function needs(a) {
  const n = {};
  const ppm = a.pausesPerMin;
  n.fluency = a.fillers.per100 * 14 + (ppm != null ? ppm * 9 : 10) + (a.wordCount < 50 ? 18 : 0);
  n.vocabulary = Math.max(0, 66 - a.uniqueRate) * 2.6 + (a.rareCount < 2 ? 12 : 0);
  n.structure = (a.coherence != null ? Math.max(0, 75 - a.coherence) * 1.2 : 22) + (a.avgSentenceLen > 22 ? 18 : 0);
  n.persuasion = a.hedges.per100 * 22 + (a.questions ? 0 : 4);
  n.clarity = a.wpm ? (a.wpm > 170 ? (a.wpm - 160) * 0.9 : a.wpm < 100 ? (110 - a.wpm) * 0.9 : 6) : 10;
  n.precision = a.numbers ? 8 : 16;
  const langs = Object.keys(a.langMix);
  n.languages = langs.length <= 1 ? 12 : 6;
  for (const k in n) n[k] = Math.max(0, Math.min(100, Math.round(n[k])));
  return n;
}

export function renderCheck(page) {
  const topic = pick(TOPICS);
  page.innerHTML = `
  <div class="gp" style="--c:var(--accent)">
    <div class="gp-head"><div class="ico">🎯</div><div><h1>Find my weak spot</h1><div class="sub">Talk for 30 seconds. We measure fillers, pauses, hedges, word variety and how well your sentences link, then pick your skill.</div></div></div>
    <div class="stage"><div class="stage-inner stack" style="max-width:760px;margin:0 auto;padding:40px 22px">
      <div class="prompt-card"><div class="k">Talk about</div><div class="t">${esc(topic)}</div></div>
      <p class="muted">Tap the mic, press <b>fn</b> and talk for about 30 seconds. Press fn again when you finish. Any language is fine.</p>
    </div></div>
  </div>`;
  const tray = createTray({ game: 'check' });
  tray.setLimit(30);
  page.querySelector('.gp').append(tray.el);
  const inner = page.querySelector('.stage-inner');

  tray.onTurn(({ analysis: a }) => {
    if (!a?.wordCount) return;
    const n = needs(a);
    const order = Object.entries(n).sort((x, y) => y[1] - x[1]);
    const [top] = order[0];
    const sk = SKILLS.find((k) => k.id === top);
    const games = gamesForSkill(top);
    const tip = turnTip(a);
    getState().settings.lastCheck = { day: new Date().toISOString().slice(0, 10), skill: top };
    persist();
    sfx.win(); confetti(60);
    inner.innerHTML = `
      <div class="row wrap spread"><div><div class="faint mono" style="font-size:12px">YOUR WEAK SPOT</div><h2 style="font-size:38px;font-weight:850;letter-spacing:-.04em">${sk.emoji} ${sk.name}</h2><p class="muted">${esc(sk.goal)}.</p></div>
      <a class="btn primary lg" href="#/play/${games[0].id}">Play ${esc(games[0].short || games[0].name)} →</a></div>
      <div class="grid g4" style="margin-top:6px">
        <div class="metric"><div class="label">Words</div><div class="value">${fmt(a.wordCount)}</div></div>
        <div class="metric"><div class="label">Fillers</div><div class="value">${a.fillers.count}</div></div>
        <div class="metric"><div class="label">Coherence</div><div class="value">${a.coherence ?? '–'}${a.coherence != null ? '%' : ''}</div></div>
        <div class="metric"><div class="label">Word variety</div><div class="value">${a.uniqueRate}%</div></div>
        <div class="metric"><div class="label">Hedges</div><div class="value">${a.hedges.count}</div></div>
        <div class="metric"><div class="label">Pace</div><div class="value">${a.wpm ?? '–'}<small>wpm</small></div></div>
        <div class="metric"><div class="label">Pauses</div><div class="value">${a.pauses ?? '–'}</div></div>
        <div class="metric"><div class="label">Avg sentence</div><div class="value">${fmt1(a.avgSentenceLen)}<small>words</small></div></div>
      </div>
      <div class="fixnext"><div class="e">${tip.e}</div><div><b>${esc(tip.title)}</b><span>${tip.body}</span></div></div>
      <b>How much each skill needs work</b>
      <div class="bars">${order.map(([k, v]) => { const s = SKILLS.find((x) => x.id === k); return `<a class="bar-row" href="#/skill/${k}" style="--c:${skillColor(k)}"><span>${s.emoji} ${s.name}</span><div class="bar"><i style="width:${v}%"></i></div><span class="mono faint">${v}</span></a>`; }).join('')}</div>
      <details><summary>What you said</summary><div class="tx" style="margin-top:8px">${markTranscript(a.text)}</div></details>
      <div class="row wrap">${games.map((g) => `<a class="btn" href="#/play/${g.id}">${g.emoji} ${esc(g.short || g.name)}</a>`).join('')}<a class="btn ghost" href="#/check" onclick="setTimeout(()=>location.reload())">Try again</a></div>`;
  });
  return () => { tray.destroy(); mic.stop(); };
}
