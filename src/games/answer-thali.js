// Answer Thali: Point → Reason → Example → Point. Each part fills a katori.
import { findPhrases, sentences, escapeHtml } from '../engine/text.js';
import { starsFrom, clamp100, pickSeeded } from './kit.js';

export const MODES = {
  prep: {
    name: 'PREP', parts: [
      { id: 'point', label: 'Point', food: '🍛', list: ['i think', 'i believe', 'in my opinion', 'my answer is', 'i feel', 'i prefer', 'definitely', 'my view', 'i would say', 'i agree', 'i disagree', 'yes', 'no', 'the best'] },
      { id: 'reason', label: 'Reason', food: '🥗', list: ['because', 'since', 'the reason', 'due to', 'so that', 'kyunki', 'as it', 'this helps', 'this means'] },
      { id: 'example', label: 'Example', food: '🫓', list: ['for example', 'for instance', 'like when', 'once', 'last year', 'last week', 'last month', 'i remember', 'such as', 'example', 'take my', 'in my school', 'in my office'] },
      { id: 'close', label: 'Point again', food: '🍮', list: ['so', 'that is why', "that's why", 'in short', 'to sum up', 'overall', 'in the end', 'therefore', 'this is why', 'finally', 'isliye', 'which is why'] },
    ],
    qs: ['Should school students wear uniforms?', 'Is working from home better than the office?', 'Should every student learn to cook?', 'Is it better to live in a big city or a small town?', 'Should phones be banned at the dinner table?', 'Are exams the best way to test students?', 'Should you take a gap year?', 'Is cricket more fun to play or to watch?'],
  },
  star: {
    name: 'STAR (interviews)', parts: [
      { id: 'situation', label: 'Situation', food: '🍛', list: ['when i', 'once', 'last year', 'at my', 'in my', 'there was', 'we had', 'during'] },
      { id: 'task', label: 'Task', food: '🥗', list: ['i had to', 'my job', 'my task', 'i needed to', 'responsible', 'the goal', 'my role', 'i was asked'] },
      { id: 'action', label: 'Action', food: '🫓', list: ['i decided', 'i did', 'so i', 'i started', 'i talked', 'i made', 'i built', 'i called', 'i organised', 'i organized', 'i fixed', 'i created', 'i planned', 'first i'] },
      { id: 'result', label: 'Result', food: '🍮', list: ['result', 'as a result', 'finally', 'in the end', 'we got', 'it worked', 'increased', 'reduced', 'saved', 'learned', 'learnt', 'percent', 'won'] },
    ],
    qs: ['Tell me about a time you solved a problem.', 'Tell me about a time you worked in a team.', 'Tell me about a time you missed a deadline.', 'Tell me about a time you had to convince someone.', 'Tell me about a mistake you learned from.'],
  },
};
// Find each part in order: the earliest mention after the previous part (the closing point lives in the last third).
export function findParts(text, mode) {
  const parts = MODES[mode].parts;
  const L = text.length;
  let from = 0;
  return parts.map((p, i) => {
    const hits = findPhrases(text, p.list).filter((m) => m.start >= from && (i < 3 || m.start >= L * 0.6 || mode === 'star'));
    if (mode === 'prep' && p.id === 'point' && !hits.length) {
      const first = sentences(text)[0] || '';
      if (first && first.split(/\s+/).length <= 20) return (from = first.length, { ...p, found: true, at: 0, why: 'first sentence' });
    }
    if (!hits.length) return { ...p, found: false };
    from = hits[0].end;
    return { ...p, found: true, at: hits[0].start, why: hits[0].text };
  });
}

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx } = ctx;
    let mode = data.mode || 'prep', q = '';
    el.innerHTML = `
      <div class="row wrap" data-modes></div>
      <div class="prompt-card" style="margin-top:12px" data-card></div>
      <div class="card thali" style="margin-top:14px;border-radius:50%;aspect-ratio:2.6;display:grid;place-items:center;background:radial-gradient(ellipse, var(--card-3), var(--card-2) 70%)"><div class="row" style="gap:16px" data-thali></div></div>`;
    function bowls(res) {
      el.querySelector('[data-thali]').innerHTML = MODES[mode].parts.map((p, i) => {
        const r = res?.[i];
        return `<div class="stack" style="align-items:center;gap:4px"><div style="width:76px;height:76px;border-radius:50%;background:var(--card);border:3px solid ${r?.found ? 'var(--good)' : 'var(--line-2)'};display:grid;place-items:center;font-size:38px;${r?.found ? 'animation:pop .4s var(--ease) both;animation-delay:' + i * 0.25 + 's' : ''}">${r?.found ? p.food : ''}</div><b style="font-size:12px">${i + 1}. ${p.label}</b></div>`;
      }).join('');
    }
    function newRound() {
      q = pickSeeded(ctx, MODES[mode].qs);
      el.querySelector('[data-modes]').innerHTML = Object.entries(MODES).map(([k, m]) => `<button class="lvl ${k === mode ? 'on' : ''}" data-m="${k}" type="button">${m.name}</button>`).join('');
      el.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.m; data.mode = mode; ctx.save(); newRound(); }));
      el.querySelector('[data-card]').innerHTML = `<div class="k">${mode === 'prep' ? 'Answer with Point → Reason → Example → Point' : 'Answer with Situation → Task → Action → Result'}</div><div class="t">${esc(q)}</div>`;
      bowls(null);
    }
    tray.onTurn(({ text, analysis: a }) => {
      const res = findParts(text, mode);
      bowls(res);
      const n = res.filter((r) => r.found).length;
      n === 4 ? sfx.win() : sfx.good();
      const len = a.wordCount;
      const lenPts = len >= 40 && len <= 140 ? 10 : len >= 25 ? 5 : 0;
      const score = clamp100(n * 20 + (n === 4 ? 10 : 0) + lenPts);
      const miss = res.find((r) => !r.found);
      const TIPS = { point: 'Start with your answer in one line: “I think uniforms help.”', reason: 'Give one reason with “because…”.', example: 'Add one real example: “For example, in my school…”.', close: 'End by repeating your point: “That is why I think…”.', situation: 'Set the scene in one line: “Last year at my college fest…”.', task: 'Say what you had to do: “I had to get 50 volunteers.”', action: 'Say what YOU did, with “I”: “I called every club head.”', result: 'End with a number: “We got 60 volunteers, 20% more than planned.”' };
      ctx.finish({
        score100: score, stars: starsFrom(score, [50, 70, 95]), big: `${n}/4`,
        title: n === 4 ? 'Full thali!' : n >= 2 ? 'Half thali' : 'Empty plate',
        sub: esc(q),
        stats: res.map((r) => ({ k: r.label, v: r.found ? '✓' : '✗' })),
        transcriptHTML: escapeHtml(text),
        tip: miss ? { e: miss.food, title: `Add the ${miss.label.toLowerCase()}`, body: TIPS[miss.id] } : { e: '🍽️', title: 'Now keep it under 60 seconds', body: 'One line per part. Shorter answers sound more confident.' },
        analysis: a, badges: n === 4 ? ['full-thali'] : [],
        records: { [`best-${mode}`]: { v: score, label: `Best ${MODES[mode].name} answer`, unit: 'pts' } },
        again: newRound, againLabel: 'New question',
        shareLines: [q, `${n}/4 katoris filled`],
      });
    });
    newRound();
  },
};
