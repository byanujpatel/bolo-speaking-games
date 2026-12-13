// Perfect 30: talk exactly 30 seconds with 60+ words. No clock to look at.
import { card, starsFrom, clamp100, pickSeeded } from './kit.js';

const PROMPTS = ['Your favourite snack', 'The best gift you ever got', 'Your dream job', 'A place you want to visit', 'Your morning routine', 'A movie everyone should watch', 'Your favourite teacher', 'What makes you laugh', 'Your ideal weekend', 'The best advice you got'];

export default {
  mount(ctx) {
    const { el, tray, data, esc } = ctx;
    let prompt = '', showClock = !!data.clock, t0 = 0, tick = 0;
    el.innerHTML = `
      <div class="prompt-card" data-card></div>
      <div class="center" style="position:relative;min-height:240px;display:grid;place-items:center">
        <div style="text-align:center"><div data-clock style="font:900 88px var(--font);letter-spacing:-.04em">??.?</div><div class="faint" data-hint>The clock is hidden. Count in your head.</div></div>
      </div>
      <label class="chip" style="cursor:pointer"><input type="checkbox" data-show ${showClock ? 'checked' : ''}> Practice: show the clock (no record)</label>`;
    const clock = el.querySelector('[data-clock]');
    const paint = () => { clock.textContent = showClock && t0 ? ((performance.now() - t0) / 1000).toFixed(1) : '??.?'; };
    el.querySelector('[data-show]').addEventListener('change', (e) => { showClock = e.target.checked; data.clock = showClock; ctx.save(); paint(); });
    function newRound() { prompt = pickSeeded(ctx, PROMPTS); el.querySelector('[data-card]').innerHTML = card('Talk for exactly 30 seconds about', esc(prompt)); t0 = 0; paint(); }
    tray.on('live', (e) => { if (e.speaking && !t0) { t0 = performance.now(); clearInterval(tick); tick = setInterval(paint, 100); } });
    tray.on('done', () => clearInterval(tick));
    tray.onTurn(({ mic, analysis: a }) => {
      clearInterval(tick);
      if (!mic?.heard) {
        ctx.finish({ score100: 0, stars: 0, title: 'No timing', sub: 'This game measures time with the mic meter. Tap the mic before you talk.', analysis: a, again: newRound, manual: true });
        return;
      }
      const span = mic.span;
      const off = Math.abs(span - 30);
      const timeScore = clamp100(100 - off * 12);
      const wordScore = clamp100((a.wordCount / 60) * 100);
      const score = clamp100(timeScore * 0.65 + wordScore * 0.35);
      const stars = a.wordCount >= 60 ? (off <= 0.5 ? 3 : off <= 1.5 ? 2 : off <= 3 ? 1 : 0) : starsFrom(score, [60, 80, 101]);
      clock.textContent = span.toFixed(1);
      ctx.finish({
        score100: score, stars, big: `${span.toFixed(1)}s`,
        title: off <= 0.5 ? 'Human clock!' : span < 30 ? `${off.toFixed(1)} s too short` : `${off.toFixed(1)} s too long`,
        sub: `${esc(prompt)} · ${a.wordCount} words${a.wordCount < 60 ? ' (aim for 60+)' : ''}`,
        stats: [{ k: 'Time score', v: timeScore }, { k: 'Word score', v: wordScore }, { k: 'Total', v: score }],
        analysis: a, manual: showClock,
        badges: off <= 0.5 && a.wordCount >= 60 && !showClock ? ['human-clock'] : [],
        records: showClock ? {} : { closest: { v: Math.round(off * 10) / 10, label: 'Closest to 30 s', unit: 's off', lower: true } },
        tip: { e: '⏱️', title: 'Use a 3-part plan', body: 'Point (10 s), reason (10 s), example (10 s). Your inner clock gets better when each part has a job.' },
        again: newRound,
      });
    });
    newRound();
    return () => clearInterval(tick);
  },
};
