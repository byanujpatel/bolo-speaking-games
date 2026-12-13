// Excuse Court: tell the boss why you were late. Details make it believable; reused excuses get caught.
import { getState, persist } from '../engine/store.js';
import { found, starsFrom, clamp100, pickSeeded } from './kit.js';
import { dayKey } from '../engine/rng.js';

export const CAUSES = {
  grandmother: ['grandmother', 'grandma', 'dadi', 'nani', 'granny'],
  traffic: ['traffic', 'jam', 'signal', 'roadblock', 'road block', 'diversion'],
  train: ['train', 'metro', 'local', 'platform'],
  bus: ['bus', 'auto', 'rickshaw', 'cab', 'taxi', 'driver'],
  tyre: ['flat tyre', 'flat tire', 'puncture', 'tyre', 'tire'],
  rain: ['rain', 'flood', 'waterlogging', 'storm', 'water logging'],
  alarm: ['alarm', 'overslept', 'slept', 'woke up late'],
  sick: ['sick', 'fever', 'doctor', 'hospital', 'stomach', 'headache', 'clinic'],
  pet: ['dog', 'cat', 'pet', 'vet'],
  power: ['power cut', 'electricity', 'no light', 'lift', 'elevator'],
  family: ['brother', 'sister', 'mother', 'father', 'school', 'drop my', 'kid', 'son', 'daughter'],
};
const DETAIL = {
  time: { label: 'Exact times', re: /\b\d{1,2}(:\d\d)?\s?(am|pm)?\b|\b(minutes?|hours?|o'clock)\b/i },
  place: { label: 'A real place', list: ['road', 'station', 'flyover', 'bridge', 'junction', 'chowk', 'nagar', 'highway', 'market', 'circle', 'gate', 'sector', 'stop', 'signal'] },
  proof: { label: 'Proof', list: ['photo', 'screenshot', 'receipt', 'ticket', 'message', 'show you', 'news', 'app', 'map', 'sent you', 'call log', 'tweet'] },
  fix: { label: 'A fix for next time', list: ['next time', 'leave earlier', 'leave early', 'stay late', 'make up', 'make it up', 'won’t happen', "won't happen", 'will not happen', 'from tomorrow', 'set two alarms', 'backup'] },
  sorry: { label: 'A clean apology', list: ['sorry', 'apologise', 'apologize', 'my fault', 'my mistake'] },
};
const SCENES = ['You walked into the 10 am client meeting 40 minutes late.', 'You missed the first hour of your shift.', 'You joined the team call 25 minutes late with your camera off.', 'You came back from lunch 1 hour late.'];
const BOSS = { 90: 'Fine. Case closed. Sit down.', 70: 'Hmm. Warning this time.', 50: 'Half-day salary cut. Next!', 0: 'GUILTY. You are working this Sunday.' };

export function judgeExcuse(text, history = [], a = null) {
  const causes = Object.entries(CAUSES).filter(([, l]) => found(text, l).length).map(([k]) => k);
  const details = Object.entries(DETAIL).filter(([, d]) => (d.re ? d.re.test(text) : found(text, d.list).length)).map(([k]) => k);
  const reused = causes.map((c) => ({ c, n: history.filter((h) => h.c === c).length })).filter((x) => x.n > 0);
  const hedges = a?.hedges.count || 0, fillers = a?.fillers.count || 0;
  let score = 25 + (causes.length ? 15 : 0) + details.length * 13 - hedges * 8 - fillers * 3 - reused.reduce((s, r) => s + 15 + r.n * 5, 0);
  if (causes.length > 2) score -= 10; // too many stories = suspicious
  return { causes, details, reused, score: clamp100(score) };
}

export default {
  mount(ctx) {
    const { el, tray, esc, sfx } = ctx;
    const st = getState();
    if (!Array.isArray(st.excuses)) st.excuses = [];
    let scene = '';
    el.innerHTML = `
      <div class="grid" style="grid-template-columns:150px minmax(0,1fr);gap:16px;align-items:start">
        <div class="stack" style="align-items:center"><div style="font-size:76px;line-height:1">🧑‍⚖️</div><div class="speech hand" data-boss>Well? Why were you late?</div></div>
        <div class="stack"><div class="prompt-card" data-card></div>
          <div class="card"><b>Believable excuses have</b><div class="row wrap" style="margin-top:8px" data-need></div></div>
          <div class="faint" style="font-size:12px" data-past></div></div>
      </div>`;
    function need(d = []) { el.querySelector('[data-need]').innerHTML = Object.entries(DETAIL).map(([k, v]) => `<span class="chip ${d.includes(k) ? 'good' : ''}">${d.includes(k) ? '✓ ' : ''}${v.label}</span>`).join(''); }
    function newRound() {
      scene = pickSeeded(ctx, SCENES);
      el.querySelector('[data-card]').innerHTML = `<div class="k">The charge</div><div class="t">${esc(scene)}</div>`;
      el.querySelector('[data-boss]').textContent = 'Well? Why were you late?';
      const recent = st.excuses.slice(-5).map((x) => x.c);
      el.querySelector('[data-past]').textContent = recent.length ? `The boss remembers your last excuses: ${[...new Set(recent)].join(', ')}.` : '';
      need();
    }
    tray.onTurn(({ text, analysis: a }) => {
      const r = judgeExcuse(text, st.excuses, a);
      need(r.details);
      const caught = r.reused[0];
      const ord = (n) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
      const line = caught ? `That is your ${ord(caught.n + 1)} ${caught.c === 'grandmother' ? 'grandmother' : `${caught.c} story`} this year.` : BOSS[[90, 70, 50, 0].find((t) => r.score >= t)];
      el.querySelector('[data-boss]').textContent = line;
      r.causes.forEach((c) => st.excuses.push({ c, day: dayKey() }));
      if (st.excuses.length > 60) st.excuses.splice(0, st.excuses.length - 60);
      persist();
      r.score >= 70 ? sfx.stamp() : sfx.bad();
      const miss = Object.keys(DETAIL).filter((k) => !r.details.includes(k));
      ctx.finish({
        score100: r.score, stars: starsFrom(r.score, [50, 70, 90]), big: `${r.score}%`,
        title: r.score >= 90 ? 'Case closed' : r.score >= 70 ? 'Let off with a warning' : r.score >= 50 ? 'Half-day salary cut' : 'GUILTY',
        sub: `Boss: “${esc(line)}”`,
        stats: [{ k: 'Believability', v: `${r.score}%` }, { k: 'Details', v: `${r.details.length}/5` }, { k: 'Hedges', v: a.hedges.count }, { k: 'Reused story', v: caught ? 'Yes (−)' : 'No' }],
        tip: a.hedges.count ? { e: '🫡', title: `Drop the hedges: “${a.hedges.top?.[0]}”`, body: '“I think maybe the train was late” sounds made up. “The 8:40 train was 25 minutes late” sounds true.' } : miss.length ? { e: '🧾', title: `Add ${DETAIL[miss[0]].label.toLowerCase()}`, body: 'Exact time + real place + proof + a fix for next time. Four details beat any dramatic story.' } : undefined,
        analysis: a, badges: r.score >= 90 ? ['case-closed'] : [],
        records: { best: { v: r.score, label: 'Most believable excuse', unit: '%' } },
        again: newRound, againLabel: 'Next case',
        shareLines: [scene, `Believability ${r.score}%`],
      });
    });
    newRound();
  },
};
