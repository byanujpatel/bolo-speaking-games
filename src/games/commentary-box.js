// Commentary Box: a cartoon over plays live. Call every ball with energy.
import { findPhrases, words } from '../engine/text.js';
import { rng } from '../engine/rng.js';
import { starsFrom, clamp100 } from './kit.js';

export const CALLS = {
  dot: ['dot', 'no run', 'no runs', 'defended', 'defends', 'blocked', 'blocks', 'beaten', 'leaves it', 'left alone', 'misses', 'missed', 'to the keeper', 'nothing'],
  one: ['single', 'one run', '1 run', 'quick run', 'takes one', 'just one', 'a run', 'ek run'],
  two: ['two runs', '2 runs', 'couple', 'back for two', 'double', 'two', 'do run'],
  four: ['four', '4', 'boundary', 'chauka', 'fence', 'rope', 'four runs'],
  six: ['six', '6', 'sixer', 'maximum', 'out of the ground', 'into the stands', 'chhakka', 'massive hit'],
  out: ['out', 'wicket', 'bowled', 'gone', 'caught', 'lbw', 'stumped', 'timber', 'clean bowled', 'stumps'],
  wide: ['wide', 'extra', 'down the leg'],
};
const LABEL = { dot: 'Dot ball', one: 'Single', two: 'Two runs', four: 'FOUR!', six: 'SIX!', out: 'OUT!', wide: 'Wide' };
const RUNS = { dot: 0, one: 1, two: 2, four: 4, six: 6, out: 0, wide: 1 };
const BALL_MS = 5600;

export function makeOver(seed) {
  const r = rng(seed);
  const W = [['dot', 24], ['one', 22], ['two', 12], ['four', 16], ['six', 10], ['out', 10], ['wide', 6]];
  const tot = W.reduce((a, w) => a + w[1], 0);
  const pickOne = () => { let x = r() * tot; for (const [k, w] of W) { if ((x -= w) < 0) return k; } return 'dot'; };
  let over;
  do over = Array.from({ length: 6 }, pickOne);
  while (!over.some((b) => b === 'four' || b === 'six') || over.filter((b) => b === 'out').length > 2);
  return over;
}
// Which balls did the commentary call, in order? (LCS of expected vs mentioned events)
export function judgeCalls(over, text) {
  const all = Object.entries(CALLS).flatMap(([type, list]) => findPhrases(text, list).map((m) => ({ ...m, type })));
  all.sort((a, b) => a.start - b.start || b.end - a.end);
  const ment = []; let last = -1;
  for (const m of all) if (m.start >= last) { ment.push(m.type); last = m.end; }
  const n = over.length, k = ment.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(k + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) dp[i][j] = over[i] === ment[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const called = new Array(n).fill(false);
  let i = 0, j = 0;
  while (i < n && j < k) { if (over[i] === ment[j]) { called[i] = true; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++; }
  return { called, count: called.filter(Boolean).length, mentions: ment };
}

export default {
  mount(ctx) {
    const { el, tray, esc, sfx } = ctx;
    let over = [], t0 = 0, raf = 0, played = false, ballIdx = -1, rang = -1;
    el.innerHTML = `
      <div class="row spread wrap"><div class="row" data-balls style="gap:6px"></div><b class="mono" data-score style="font-size:20px">0/0</b></div>
      <canvas data-c width="1200" height="560" style="width:100%;border-radius:16px;margin-top:10px;display:block"></canvas>
      <p class="faint" style="font-size:13px;margin-top:8px">Tap the mic: the over starts at once. Say what happens on every ball (“dot ball”, “single”, “FOUR!”, “he’s OUT!”). Press fn when the over ends.</p>`;
    const c = el.querySelector('[data-c]'), g = c.getContext('2d');
    g.scale(2, 2);
    const W = 600, H = 280;
    function balls() {
      el.querySelector('[data-balls]').innerHTML = over.map((b, i) => `<span class="chip ${i < ballIdx || (i === ballIdx && played) ? (b === 'out' ? 'bad' : b === 'four' || b === 'six' ? 'good' : '') : ''}" style="min-width:34px;justify-content:center">${i < ballIdx || (!t0 && played) ? (b === 'out' ? 'W' : b === 'wide' ? 'wd' : RUNS[b]) : i + 1}</span>`).join('');
      const done = over.slice(0, Math.max(0, played && !t0 ? 6 : ballIdx));
      el.querySelector('[data-score]').textContent = `${done.reduce((a, b) => a + RUNS[b], 0)}/${done.filter((b) => b === 'out').length}`;
    }
    function scene(now) {
      g.clearRect(0, 0, W, H);
      g.fillStyle = '#3f8f4a'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#4c9d56'; for (let i = 0; i < W; i += 60) g.fillRect(i, 0, 30, H);
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.beginPath(); g.ellipse(W / 2, H / 2, W / 2 - 14, H / 2 - 12, 0, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#c9a66b'; g.fillRect(W / 2 - 150, H / 2 - 22, 300, 44);
      const stumps = (x, fall) => { g.fillStyle = '#f3e6c4'; for (let k = -1; k <= 1; k++) { g.save(); g.translate(x, H / 2 + k * 8); if (fall) g.rotate(fall * k * 0.9 + fall * 0.4); g.fillRect(-2, -3, 4, 10); g.restore(); } };
      g.font = '34px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (!t0) { stumps(W / 2 - 140); stumps(W / 2 + 140); g.fillText('🏏', W / 2 - 120, H / 2 - 4); g.fillText('🧍', W / 2 + 150, H / 2 - 4);
        g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, H - 44, W, 44); g.fillStyle = '#fff'; g.font = '700 18px -apple-system, sans-serif'; g.fillText(played ? 'Over done · press fn to finish' : 'Tap the mic to start the over', W / 2, H - 22); return; }
      const t = now - t0, i = Math.floor(t / BALL_MS), p = (t % BALL_MS) / 1000;
      if (i !== ballIdx) { ballIdx = i; balls(); }
      if (i >= over.length) { t0 = 0; played = true; balls(); tray.done('over'); return scene(now); }
      const b = over[i];
      const bowlX = W / 2 + 150 + Math.max(0, 1.2 - p) * 60;
      stumps(W / 2 + 140);
      stumps(W / 2 - 140, b === 'out' && p > 1.8 ? Math.min(1, (p - 1.8) * 2) : 0);
      g.font = '34px serif'; g.fillText('🏏', W / 2 - 120, H / 2 - 4); g.fillText('🧍', bowlX, H / 2 - 4);
      // ball path
      let bx = null, by = H / 2, br = 6;
      if (p > 1.2 && p <= 1.8) { const q = (p - 1.2) / 0.6; bx = W / 2 + 130 - q * 250; by = H / 2 + (b === 'wide' ? q * 70 : Math.sin(q * Math.PI) * -12); }
      else if (p > 1.8 && p < 3.6) {
        const q = (p - 1.8) / 1.8;
        const dest = { dot: [W / 2 - 200, H / 2], one: [W / 2 - 40, 60], two: [W / 2 + 60, H - 50], four: [20, 40], six: [W - 30, 20], out: [W / 2 - 140, H / 2], wide: [W / 2 - 220, H / 2 + 80] }[b];
        const sx = W / 2 - 120, sy = H / 2;
        bx = sx + (dest[0] - sx) * Math.min(1, q * (b === 'out' ? 3 : 1.4)); by = sy + (dest[1] - sy) * Math.min(1, q * 1.4);
        if (b === 'six') { br = 6 + Math.sin(Math.min(1, q) * Math.PI) * 14; }
        if (b === 'one' || b === 'two') { const run = b === 'two' ? (q < 0.5 ? q * 2 : 2 - q * 2) : Math.min(1, q); g.font = '20px serif'; g.fillText('🏃', W / 2 - 140 + run * 280, H / 2 - 30); }
      }
      if (bx != null) { g.fillStyle = '#fff'; g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#c33'; g.lineWidth = 1.5; g.stroke(); }
      if (p > 2.2 && p < 5) {
        g.fillStyle = b === 'out' ? 'rgba(229,72,77,.92)' : b === 'four' || b === 'six' ? 'rgba(227,207,135,.95)' : 'rgba(0,0,0,.55)';
        g.fillRect(W / 2 - 110, 18, 220, 46);
        g.fillStyle = b === 'four' || b === 'six' ? '#1a1a1a' : '#fff'; g.font = '900 28px -apple-system, sans-serif'; g.fillText(LABEL[b], W / 2, 42);
        if (rang !== i) { rang = i; (b === 'out' ? sfx.stamp : b === 'four' || b === 'six' ? sfx.coin : sfx.tick)(); }
      }
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, H - 34, W, 34); g.fillStyle = '#fff'; g.font = '700 15px -apple-system, sans-serif'; g.fillText(`Ball ${i + 1} of 6 · keep talking!`, W / 2, H - 17);
    }
    const loop = (now) => { scene(now); raf = requestAnimationFrame(loop); };
    function newRound() {
      cancelAnimationFrame(raf);
      over = makeOver(ctx.daily ? ctx.seed : `cb:${Date.now()}`);
      t0 = 0; played = false; ballIdx = -1;
      tray.setLimit(Math.ceil((BALL_MS * 6) / 1000) + 4);
      balls(); raf = requestAnimationFrame(loop);
    }
    tray.on('start', () => { t0 = performance.now(); played = false; ballIdx = -1; rang = -1; balls(); });
    tray.on('done', () => { if (t0) { t0 = 0; played = true; balls(); } });
    tray.onTurn(({ text, mic, analysis: a }) => {
      if (!played && !t0) {
        ctx.finish({ score100: 0, stars: 0, title: 'The over never started', sub: 'Tap the mic button first. The over plays while you talk.', analysis: a, again: newRound, manual: true });
        return;
      }
      t0 = 0; played = true; balls();
      const r = judgeCalls(over, text);
      const wps = mic?.span > 3 ? words(text).length / mic.span : a.wordCount / 34;
      const energy = Math.round(Math.max(0, Math.min(1, (wps - 1.2) / 1.6)) * 16 + Math.min(4, a.exclaims));
      const clean = Math.max(0, 10 - Math.max(0, a.fillers.count - 1) * 3);
      const score = clamp100((r.count / 6) * 70 + energy + clean);
      ctx.finish({
        score100: score, stars: starsFrom(score), big: score,
        title: r.count === 6 ? 'Voice of cricket!' : r.count >= 4 ? 'Good commentary' : 'The crowd missed some balls',
        sub: `${r.count} of 6 balls called · ${wps.toFixed(1)} words/s`,
        stats: [{ k: 'Balls called', v: `${r.count}/6` }, { k: 'Energy', v: `${energy}/20` }, { k: 'Clean talk', v: `${clean}/10` }],
        body: `<div class="row wrap" style="gap:6px">${over.map((b, i) => `<span class="chip ${r.called[i] ? 'good' : 'bad'}">${i + 1}. ${LABEL[b]} ${r.called[i] ? '✓' : '✗'}</span>`).join('')}</div>`,
        tip: r.count < 6 ? { e: '🏏', title: 'Call the result first, then colour it', body: 'Say the outcome the moment you see it (“FOUR!”), then add one detail (“through the covers”). Never let a ball pass in silence.' } : { e: '🔥', title: 'Now add colour', body: 'Add one detail per ball: where it went, how the batter looked, what the crowd did.' },
        analysis: a, badges: r.count === 6 ? ['voice-of-cricket'] : [],
        records: { best: { v: score, label: 'Best commentary score', unit: 'pts' } },
        again: newRound, againLabel: 'New over',
        shareLines: [`Called ${r.count}/6 balls`, `${a.wordCount} words in one over`],
      });
    });
    newRound();
    return () => cancelAnimationFrame(raf);
  },
};
