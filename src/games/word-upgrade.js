// Word Upgrade: say the boring line better. Weak words lose points, sharp words win.
import { words, norm, isRare, escapeHtml } from '../engine/text.js';
import { WEAK_WORDS } from '../engine/wordlists.js';
import { starsFrom, clamp100, found } from './kit.js';

export const LINES = [
  { t: 'The food was very good.', keep: ['food', 'meal', 'dinner', 'lunch', 'dish', 'biryani', 'thali', 'curry', 'dal'] },
  { t: 'The movie was nice.', keep: ['movie', 'film', 'picture', 'cinema'] },
  { t: 'It was a big problem.', keep: ['problem', 'issue', 'trouble', 'crisis', 'challenge', 'mess'] },
  { t: 'She is a good person.', keep: ['she', 'her', 'person', 'woman', 'friend', 'soul'] },
  { t: 'The weather is bad today.', keep: ['weather', 'sky', 'rain', 'storm', 'heat', 'day', 'today'] },
  { t: 'I am very happy.', keep: ['i', 'me', 'my'] },
  { t: 'The trip was fun.', keep: ['trip', 'journey', 'holiday', 'vacation', 'travel', 'tour'] },
  { t: 'The party was great.', keep: ['party', 'celebration', 'function', 'night', 'event'] },
  { t: 'He is very smart.', keep: ['he', 'him', 'his'] },
  { t: 'The room was very small.', keep: ['room', 'flat', 'space', 'cabin'] },
  { t: 'The traffic was really bad.', keep: ['traffic', 'road', 'roads', 'jam', 'commute'] },
  { t: 'The song is nice.', keep: ['song', 'track', 'tune', 'melody', 'music'] },
];
export const BETTER = {
  very: 'drop it, or pick a stronger word', really: 'drop it', good: 'delicious, excellent, outstanding', nice: 'charming, pleasant, delightful', bad: 'gloomy, awful, dreadful',
  big: 'huge, serious, massive', small: 'cramped, tiny, compact', happy: 'thrilled, delighted, overjoyed', sad: 'heartbroken, gloomy', great: 'spectacular, unforgettable',
  awesome: 'brilliant, stunning', fun: 'thrilling, hilarious, memorable', thing: 'name the actual thing', stuff: 'name the actual stuff', okay: 'decent, acceptable', ok: 'decent', fine: 'solid, decent', pretty: 'fairly, or drop it', lot: 'plenty, countless',
};
export function judgeUpgrade(line, text) {
  const ws = words(text).map(norm);
  const weak = ws.filter((w) => WEAK_WORDS.has(w));
  const rich = [...new Set(words(text).filter(isRare).map(norm))];
  const kept = found(text, line.keep).length > 0;
  const same = norm(text.replace(/[^\p{L}\s]/gu, '')).trim() === norm(line.t.replace(/[^\p{L}\s]/gu, '')).trim();
  let score = 45 - weak.length * 10 + Math.min(3, rich.length) * 15 + (kept ? 10 : -10) + (ws.length >= 5 ? 5 : 0) - (ws.length > 28 ? 15 : 0);
  if (same || !ws.length) score = 0;
  return { weak, rich, kept, same, n: ws.length, score: clamp100(score) };
}

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx } = ctx;
    let order = [], i = 0, results = [];
    el.innerHTML = `
      <div class="row spread"><b data-step></b><div class="row" data-dots style="gap:5px"></div></div>
      <div class="prompt-card" style="margin-top:10px"><div class="k">Say this better, in one sentence</div><div class="t" data-line style="text-decoration:line-through;text-decoration-color:color-mix(in srgb,var(--bad) 60%,transparent)"></div><div class="faint" style="font-size:13px;margin-top:6px">Keep the meaning. Swap weak words (very, good, nice, big) for sharp ones.</div></div>
      <div class="stack" data-log style="margin-top:12px;gap:8px"></div>`;
    function dots() {
      el.querySelector('[data-step]').textContent = `Line ${Math.min(i + 1, 5)} of 5`;
      el.querySelector('[data-dots]').innerHTML = order.map((_, k) => `<span class="chip ${results[k] ? (results[k].score >= 70 ? 'good' : 'bad') : ''}">${results[k] ? results[k].score : k + 1}</span>`).join('');
    }
    function show() { el.querySelector('[data-line]').textContent = order[i].t; dots(); }
    function newRound() {
      order = ctx.shuffle(LINES, ctx.daily ? ctx.rand : Math.random).slice(0, 5);
      i = 0; results = [];
      el.querySelector('[data-log]').innerHTML = '';
      show();
    }
    tray.onTurn(({ text, analysis: a }) => {
      const line = order[i];
      const r = judgeUpgrade(line, text);
      results[i] = r;
      r.score >= 70 ? sfx.good() : sfx.bad();
      const marked = words(text).map((w) => (WEAK_WORDS.has(norm(w)) ? `<span class="fl">${escapeHtml(w)}</span>` : isRare(w) ? `<span class="gold">${escapeHtml(w)}</span>` : escapeHtml(w))).join(' ');
      el.querySelector('[data-log]').insertAdjacentHTML('afterbegin', `<div class="card" style="padding:12px"><div class="row spread"><span class="faint" style="font-size:12px">${esc(line.t)}</span><b>${r.score}</b></div><div class="tx" style="margin-top:6px">${marked}</div>${r.weak.length ? `<div class="faint" style="font-size:12px;margin-top:6px">${[...new Set(r.weak)].map((w) => `<b>${esc(w)}</b> → ${esc(BETTER[w] || 'a sharper word')}`).join(' · ')}</div>` : ''}${r.same ? '<div style="color:var(--bad);font-size:12px">That is the same line. Change the words!</div>' : ''}</div>`);
      i++;
      dots();
      if (i < order.length) { show(); return; }
      const avg = Math.round(results.reduce((s, x) => s + x.score, 0) / results.length);
      const best = Math.max(...results.map((x) => x.score));
      const allWeak = results.flatMap((x) => x.weak);
      const topWeak = Object.entries(allWeak.reduce((m, w) => ((m[w] = (m[w] || 0) + 1), m), {})).sort((x, y) => y[1] - x[1])[0];
      data.rich = [...new Set([...(data.rich || []), ...results.flatMap((x) => x.rich)])].slice(-200);
      ctx.save();
      ctx.finish({
        score100: avg, stars: starsFrom(avg, [50, 70, 85]), big: avg,
        title: avg >= 85 ? 'Wordsmith!' : avg >= 70 ? 'Sharp upgrades' : 'Still a bit plain',
        sub: `5 lines · best ${best}`,
        stats: [{ k: 'Weak words used', v: allWeak.length }, { k: 'Sharp words', v: results.reduce((s, x) => s + x.rich.length, 0) }, { k: 'Your word bank', v: data.rich.length }],
        body: `<div class="faint" style="font-size:13px">Sharp words you used: ${results.flatMap((x) => x.rich).slice(0, 12).map((w) => `<span class="chip good">${esc(w)}</span>`).join(' ') || 'none yet'}</div>`,
        tip: topWeak ? { e: '✨', title: `Ban “${topWeak[0]}” for a day`, body: `Try instead: ${esc(BETTER[topWeak[0]] || 'a sharper word')}. Use each new word in a real sentence today.` } : undefined,
        analysis: a, hideTranscript: true, badges: best >= 90 ? ['wordsmith'] : [],
        records: { best: { v: best, label: 'Best word upgrade', unit: 'pts' } },
        again: newRound, againLabel: '5 new lines',
        shareLines: [`Upgrade score ${avg}`, `${results.reduce((s, x) => s + x.rich.length, 0)} sharp words`],
      });
    });
    newRound();
  },
};
