// Kahani Chain: an endless story. Every turn adds a twist card you must use. 3 misses ends it.
import { lowerWords, stem, isRare, words, escapeHtml } from '../engine/text.js';
import { STOP, CONNECTORS } from '../engine/wordlists.js';
import { found, starsFrom } from './kit.js';

export const OPENINGS = [
  'Once upon a time, in a small village near the river, lived a boy who could talk to crows.',
  'It was 2 am when my phone rang. The caller said only one word: run.',
  'Dadi’s old trunk had a lock that nobody had opened in fifty years.',
  'The new auto-rickshaw in our colony could fly, but only on Tuesdays.',
  'On the first day of college, Riya found a note in her bag that was not hers.',
];
export const TWISTS = [
  { t: 'A talking goat', k: ['goat'] }, { t: 'Sudden rain', k: ['rain', 'raining', 'storm', 'monsoon'] }, { t: 'A lost wallet', k: ['wallet', 'purse'] },
  { t: 'The power goes out', k: ['power', 'dark', 'darkness', 'electricity', 'lights'] }, { t: 'A secret letter', k: ['letter', 'note', 'message'] },
  { t: 'A runaway train', k: ['train'] }, { t: 'An old friend appears', k: ['friend'] }, { t: 'A monkey steals something', k: ['monkey'] },
  { t: 'A wedding baraat', k: ['wedding', 'baraat', 'marriage'] }, { t: 'A magic samosa', k: ['samosa'] }, { t: 'A police whistle', k: ['police', 'whistle', 'constable'] },
  { t: 'A broken phone', k: ['phone', 'mobile'] }, { t: 'A treasure map', k: ['map', 'treasure'] }, { t: 'A cricket match', k: ['cricket', 'match', 'wicket'] },
  { t: 'A strange smell', k: ['smell', 'smelled', 'smelt', 'smells'] }, { t: 'A twin', k: ['twin', 'twins'] }, { t: 'A time machine', k: ['time machine', 'future', 'past'] },
  { t: 'A street dog', k: ['dog', 'puppy'] }, { t: 'A missed bus', k: ['bus'] }, { t: 'A mysterious old man', k: ['old man', 'stranger', 'uncle'] },
];
const stems = (t) => new Set(lowerWords(t).filter((w) => w.length >= 4 && !STOP.has(w)).map(stem));
export function judgeChapter(text, twist, story) {
  const usedTwist = found(text, twist.k).length > 0;
  const n = words(text).length;
  const prev = stems(story.slice(-3).join(' '));
  const mine = stems(text);
  const start = lowerWords(text).slice(0, 3).join(' ');
  const linked = [...mine].some((s) => prev.has(s)) || CONNECTORS.some((c) => start === c || start.startsWith(c + ' '));
  const rich = [...new Set(words(text).filter(isRare).map((w) => w.toLowerCase()))];
  const ok = usedTwist && n >= 25 && linked;
  return { usedTwist, n, linked, rich, ok, pts: (ok ? 10 : 0) + (usedTwist ? 10 : 0) + (linked ? 5 : 0) + Math.min(10, rich.length * 2) };
}

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx } = ctx;
    let story = [], twist, misses = 0, ok = 0, pts = 0, deck = [], allRich = [];
    el.innerHTML = `
      <div class="grid" style="grid-template-columns:minmax(0,1fr) 230px;gap:16px;align-items:start">
        <div class="card" style="max-height:340px;overflow:auto;background:#fbf3df;color:#3b2f1a;font-family:Georgia,serif;font-size:16px;line-height:1.6" data-story></div>
        <div class="stack">
          <div class="card" style="text-align:center;border:2px dashed var(--accent)"><div class="faint" style="font-size:12px">Twist card · must use</div><div style="font-size:22px;font-weight:800;margin-top:4px" data-twist></div></div>
          <div class="card stack" style="gap:4px"><div class="row spread"><span>Chapters</span><b data-ok>0</b></div><div class="row spread"><span>Points</span><b data-pts>0</b></div><div class="row spread"><span>Misses</span><b data-miss>⚪⚪⚪</b></div></div>
          <button class="btn sm" data-end type="button">Finish the story</button>
        </div>
      </div>
      <p class="faint" style="font-size:12px;margin-top:8px">Each turn: 25+ words, use the twist, and connect to what happened before.</p>`;
    const storyEl = el.querySelector('[data-story]');
    function paint(flash) {
      storyEl.innerHTML = story.map((s, i) => `<p style="margin:0 0 10px;${i === story.length - 1 && flash ? 'animation:rise .5s var(--ease)' : ''}">${i ? '' : '<b>'}${escapeHtml(s)}${i ? '' : '</b>'}</p>`).join('');
      storyEl.scrollTop = storyEl.scrollHeight;
      el.querySelector('[data-twist]').textContent = twist.t;
      el.querySelector('[data-ok]').textContent = ok;
      el.querySelector('[data-pts]').textContent = pts;
      el.querySelector('[data-miss]').textContent = '❌'.repeat(misses) + '⚪'.repeat(3 - misses);
    }
    const draw = () => { if (!deck.length) deck = ctx.shuffle(TWISTS, ctx.daily ? ctx.rand : Math.random); return deck.pop(); };
    function newRound() {
      deck = []; misses = 0; ok = 0; pts = 0; allRich = [];
      story = [OPENINGS[Math.floor((ctx.daily ? ctx.rand : Math.random)() * OPENINGS.length)]];
      twist = draw();
      paint();
    }
    function end(a) {
      data.best = Math.max(data.best || 0, ok); ctx.save();
      ctx.finish({
        score100: Math.min(100, ok * 10), stars: starsFrom(ok, [3, 6, 10]), big: ok,
        title: ok >= 10 ? 'A legend is born' : ok >= 5 ? 'What a kahani!' : 'The end (too soon)',
        sub: `${ok} chapter${ok === 1 ? '' : 's'} · ${pts} points · ${story.slice(1).join(' ').split(/\s+/).filter(Boolean).length} words of story`,
        stats: [{ k: 'Chapters', v: ok }, { k: 'Points', v: pts }, { k: 'Rich words', v: allRich.length }],
        transcriptHTML: story.map((s) => `<p style="margin:0 0 8px">${escapeHtml(s)}</p>`).join(''), showTranscript: true,
        body: allRich.length ? `<div class="row wrap" style="gap:6px">${allRich.slice(0, 14).map((w) => `<span class="chip good">${esc(w)}</span>`).join('')}</div>` : '',
        tip: { e: '🔗', title: 'Start each chapter with a link', body: 'Open with “Just then…”, “Because of that…” or a name from the last chapter, then bring in the twist in your second sentence.' },
        analysis: a, badges: ok >= 10 ? ['storyteller'] : [],
        records: { chapters: { v: ok, label: 'Longest story', unit: 'chapters' } },
        again: newRound, againLabel: 'New story',
        shareLines: [`${ok} chapters`, story[0]],
      });
    }
    el.querySelector('[data-end]').addEventListener('click', () => end(null));
    tray.onTurn(({ text, analysis: a }) => {
      const r = judgeChapter(text, twist, story);
      if (r.n >= 10) story.push(text.trim());
      pts += r.pts;
      allRich = [...new Set([...allRich, ...r.rich])];
      if (r.ok) { ok++; sfx.good(); tray.setStatus(`✓ Chapter ${ok}. +${r.pts} points.`); }
      else {
        misses++; sfx.bad();
        tray.setStatus(`✗ ${!r.usedTwist ? `You did not use the twist (“${esc(twist.t)}”).` : r.n < 25 ? `Only ${r.n} words, 25 needed.` : 'That did not connect to the story.'}`);
      }
      if (misses >= 3) { paint(); return end(a); }
      twist = draw();
      paint(true);
    });
    newRound();
  },
};
