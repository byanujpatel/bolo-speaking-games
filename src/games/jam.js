// JAM: 60 seconds on a topic. No pauses over 2 s, no repeats, no drifting.
import { STOP } from '../engine/wordlists.js';
import { card, found, starsFrom, clamp100, pickSeeded } from './kit.js';

const TOPICS = [
  ['Mobile phones in classrooms', ['phone', 'class', 'students', 'teacher', 'distraction', 'learn']],
  ['Street food', ['food', 'stall', 'spicy', 'chaat', 'hygiene', 'taste']],
  ['Monsoon in my city', ['rain', 'roads', 'traffic', 'umbrella', 'flood', 'weather']],
  ['Cricket', ['bat', 'ball', 'match', 'team', 'wicket', 'stadium']],
  ['Social media', ['instagram', 'friends', 'posts', 'time', 'likes', 'phone']],
  ['Online shopping', ['order', 'delivery', 'discount', 'return', 'app', 'price']],
  ['My favourite festival', ['festival', 'family', 'sweets', 'lights', 'celebrate', 'food']],
  ['Working from home', ['office', 'home', 'meetings', 'time', 'family', 'laptop']],
  ['Bollywood movies', ['movie', 'songs', 'hero', 'story', 'dance', 'actor']],
  ['Learning a new language', ['words', 'practice', 'speak', 'grammar', 'mistakes', 'learn']],
  ['Traffic jams', ['traffic', 'cars', 'roads', 'honking', 'late', 'signal']],
  ['Chai vs coffee', ['chai', 'coffee', 'morning', 'taste', 'milk', 'sugar']],
];

export default {
  mount(ctx) {
    const { el, tray, esc, sfx } = ctx;
    let topic, bigPauses = 0, startAt = 0, flagged = false;
    el.innerHTML = `
      <div class="grid" style="grid-template-columns:minmax(0,1fr) 170px;gap:16px">
        <div class="stack"><div class="prompt-card" data-card></div>
          <div class="card stack"><b>Rules</b><div class="faint" style="font-size:14px">Talk the full minute. A pause over 2 s costs 10 points. Each repeat of an idea word (3rd use) costs 5. Fillers cost 5. Use at least 2 topic words or you drifted (−20).</div><div data-live class="row wrap"></div></div></div>
        <div class="stack" style="align-items:center"><div class="meter-ring" data-ring style="--c:var(--c-fluency)"><div data-left>60</div></div><span class="faint" style="font-size:12px">seconds left</span></div>
      </div>`;
    const ring = el.querySelector('[data-ring]');
    function newRound() {
      topic = pickSeeded(ctx, TOPICS);
      el.querySelector('[data-card]').innerHTML = card('Just a minute on', esc(topic[0]), `<div class="row wrap" style="margin-top:8px">${topic[1].map((k) => `<span class="chip">${esc(k)}</span>`).join('')}</div>`);
      el.querySelector('[data-live]').innerHTML = '';
      ring.style.setProperty('--p', 0); el.querySelector('[data-left]').textContent = 60;
      tray.setLimit(60);
    }
    tray.on('start', () => { bigPauses = 0; startAt = performance.now(); flagged = false; el.querySelector('[data-live]').innerHTML = ''; });
    tray.on('live', (e) => {
      const el2 = (performance.now() - startAt) / 1000;
      ring.style.setProperty('--p', Math.min(100, (el2 / 60) * 100));
      el.querySelector('[data-left]').textContent = Math.max(0, Math.ceil(60 - el2));
      if (e.turn?.heard && !e.speaking && e.silence > 2 && !flagged) {
        flagged = true; bigPauses++; sfx.bad(); ctx.shake(ring);
        el.querySelector('[data-live]').insertAdjacentHTML('beforeend', '<span class="chip bad">⏸ Pause! −10</span>');
      }
      if (e.speaking) flagged = false;
    });
    tray.onTurn(({ text, mic, analysis: a }) => {
      const counts = {};
      a.words.forEach((w) => { if (w.length >= 4 && !STOP.has(w)) counts[w] = (counts[w] || 0) + 1; });
      const repeats = Object.entries(counts).filter(([, c]) => c >= 3);
      const repeatCost = repeats.reduce((n, [, c]) => n + (c - 2), 0);
      const kw = found(text, topic[1]);
      const drift = kw.length < 2;
      const span = mic?.span || a.wordCount / 2.3;
      const durFactor = Math.min(1, span / 55);
      const pauses = mic ? bigPauses : 0;
      const raw = 100 - pauses * 10 - repeatCost * 5 - a.fillers.count * 5 - (drift ? 20 : 0);
      const score = clamp100(raw * durFactor);
      ctx.finish({
        score100: score, stars: starsFrom(score), big: score,
        title: score >= 90 ? 'Just a perfect minute' : score >= 60 ? 'Solid minute' : 'The buzzer got you',
        sub: `${esc(topic[0])} · you talked ${Math.round(span)} s${durFactor < 1 ? ' (full credit needs 55 s+)' : ''}`,
        stats: [
          { k: 'Pauses over 2 s', v: mic ? pauses : 'no mic' }, { k: 'Repeats', v: repeatCost }, { k: 'Topic words', v: kw.length },
          { k: 'Drifted?', v: drift ? 'Yes (−20)' : 'No' },
        ],
        body: repeats.length ? `<p class="muted" style="font-size:13px">Repeated: ${repeats.map(([w, c]) => `<b>${esc(w)}</b> ×${c}`).join(', ')}</p>` : '',
        analysis: a, badges: score >= 90 ? ['jam-master'] : [],
        records: { best: { v: score, label: 'Best JAM score', unit: 'pts' } },
        again: newRound, againLabel: 'New topic',
        shareLines: [topic[0], `${a.wordCount} words · ${pauses} pauses · ${repeatCost} repeats`],
      });
    });
    newRound();
  },
};
