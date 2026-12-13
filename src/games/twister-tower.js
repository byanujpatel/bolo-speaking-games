// Twister Tower: read the twister out loud. Every word Kivi gets right stacks a block.
import { words, norm, alignWords, scriptMix, escapeHtml } from '../engine/text.js';
import { starsFrom } from './kit.js';

export const TWISTERS = [
  { t: 'Red lorry, yellow lorry', reps: 3 },
  { t: 'Unique New York, you know you need unique New York', reps: 2 },
  { t: 'Kachcha papad, pakka papad', hi: 'कच्चा पापड़, पक्का पापड़', reps: 3 },
  { t: 'She sells seashells by the seashore', reps: 3 },
  { t: 'Six slippery snails slid slowly seaward', reps: 3 },
  { t: 'Peter Piper picked a peck of pickled peppers', reps: 2 },
  { t: 'Chandu ke chacha ne Chandu ki chachi ko chandi ke chammach se chatni chatai', hi: 'चंदू के चाचा ने चंदू की चाची को चांदी के चम्मच से चटनी चटाई', reps: 2 },
  { t: 'How much wood would a woodchuck chuck if a woodchuck could chuck wood', reps: 2 },
  { t: "The sixth sick sheikh's sixth sheep's sick", reps: 3 },
  { t: 'Thirty three thirsty thieves thought they thrilled the throne throughout Thursday', reps: 2 },
  { t: "Vivek's violet van went very well with Varun's white wagon", reps: 2 },
  { t: 'Seven shy shepherds sheared seventy sheep in the shady shed', reps: 2 },
];

const dev = (w) => w.normalize('NFC').replace(/़/g, '').replace(/ँ/g, 'ं');
// Kivi may split or join words ("sea shells" / "seashells"): merge spoken pairs that make a target word.
export function mergeToTarget(spoken, target) {
  const set = new Set(target.map((w) => dev(norm(w))));
  const out = [];
  for (let i = 0; i < spoken.length; i++) {
    const a = dev(norm(spoken[i])), b = spoken[i + 1] ? dev(norm(spoken[i + 1])) : null;
    if (b && !set.has(a) && set.has(a + b)) { out.push(a + b); i++; } else out.push(a);
  }
  return out;
}
export function scoreTwister(tw, text, useHindi) {
  const one = words(useHindi && tw.hi ? tw.hi : tw.t).map((w) => dev(norm(w)));
  const target = Array.from({ length: tw.reps }, () => one).flat();
  const spoken = mergeToTarget(words(text), target);
  const al = alignWords(target, spoken, 0.2);
  return { ...al, target };
}

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx } = ctx;
    data.best ||= {}; data.unlocked ||= 1;
    let level = Math.min(data.unlocked, TWISTERS.length);
    el.innerHTML = `
      <div data-top></div>
      <div class="grid" style="grid-template-columns:minmax(0,1fr) 320px;gap:16px;margin-top:14px">
        <div class="stack"><div class="prompt-card" data-card></div><div class="faint" style="font-size:13px">Accuracy first: a block counts only if Kivi wrote that exact word. Speed adds up to 15 bonus points once you are 80% right.</div></div>
        <div class="card"><div class="tower" data-tower></div><div class="center faint" style="font-size:12px;margin-top:6px" data-count>0 blocks</div></div>
      </div>`;
    const tower = el.querySelector('[data-tower]');
    function render() {
      const tw = TWISTERS[level - 1];
      const top = el.querySelector('[data-top]');
      top.innerHTML = '';
      top.append(ctx.levelBar({ count: TWISTERS.length, unlocked: data.unlocked, current: level, starsOf: (i) => starsFrom(data.best[i] || 0, [70, 85, 95]), onPick: (i) => { level = i; render(); } }));
      el.querySelector('[data-card]').innerHTML = `<div class="k">Level ${level} · say it ${tw.reps} times, fast</div><div class="t" style="font-size:26px">${esc(tw.t)}</div>${tw.hi ? `<div class="faint" style="margin-top:6px;font-size:18px">${esc(tw.hi)}</div>` : ''}`;
      tower.innerHTML = ''; tower.classList.remove('fall');
      el.querySelector('[data-count]').textContent = '0 blocks';
    }
    tray.onTurn(async ({ text, mic, analysis: a }) => {
      const tw = TWISTERS[level - 1];
      const useHindi = !!tw.hi && (scriptMix(text).share.devanagari || 0) > 0.4;
      const r = scoreTwister(tw, text, useHindi);
      tower.innerHTML = ''; tower.classList.remove('fall');
      let n = 0;
      for (let i = 0; i < r.target.length; i++) {
        const b = document.createElement('div');
        b.className = `brick ${r.hit[i] ? '' : 'bad'}`;
        b.textContent = r.target[i];
        tower.append(b);
        if (r.hit[i]) { n++; sfx.plank(); } else { sfx.snap(); ctx.shake(b); }
        el.querySelector('[data-count]').textContent = `${n} blocks`;
        await ctx.sleep(90);
      }
      const acc = r.accuracy;
      if (acc < 0.6) { await ctx.sleep(250); tower.classList.add('fall'); sfx.splash(); }
      const wps = mic?.span > 1 ? words(text).length / mic.span : null;
      const bonus = wps && acc >= 0.8 ? Math.max(0, Math.min(1, (wps - 1.5) / 1.5)) * 15 : 0;
      const score = Math.round(Math.min(100, acc * 85 + bonus));
      const pct = Math.round(acc * 100);
      const stars = starsFrom(pct, [70, 85, 95]);
      data.best[level] = Math.max(data.best[level] || 0, pct);
      if (stars >= 1 && level === data.unlocked && level < TWISTERS.length) data.unlocked++;
      ctx.save();
      const missed = [...new Set(r.target.filter((_, i) => !r.hit[i]))].slice(0, 4);
      ctx.finish({
        score100: score, stars, big: `${pct}%`,
        title: pct === 100 ? 'Steel tongue!' : acc >= 0.85 ? 'Tower stands tall' : acc >= 0.6 ? 'Wobbly tower' : 'The tower fell',
        sub: `Level ${level} · ${n} of ${r.target.length} blocks${wps ? ` · ${wps.toFixed(1)} words/s` : ''}`,
        stats: [{ k: 'Accuracy', v: `${pct}%` }, { k: 'Speed bonus', v: `+${Math.round(bonus)}` }, { k: 'Score', v: score }],
        transcriptHTML: r.target.map((w, i) => (r.hit[i] ? `<span class="ok">${escapeHtml(w)}</span>` : `<span class="fl">${escapeHtml(w)}</span>`)).join(' ') + `<div class="faint" style="margin-top:8px">Kivi heard: ${escapeHtml(text)}</div>`,
        analysis: a,
        tip: missed.length ? { e: '👄', title: `Slow down on: ${missed.join(', ')}`, body: 'Say the twister at half speed twice, then speed up. Hit the first sound of each missed word harder.' } : { e: '⚡', title: 'Now go faster', body: 'You got every word. Try the same twister with no breath between repeats.' },
        badges: pct === 100 && level >= 5 ? ['steel-tongue'] : [],
        records: { tallest: { v: n, label: 'Tallest tower', unit: 'blocks' }, ...(wps && acc >= 0.9 ? { fastest: { v: Math.round(wps * 10) / 10, label: 'Fastest clean twister', unit: 'words/s' } } : {}) },
        next: stars >= 1 && level < TWISTERS.length ? () => { level++; render(); } : null,
        again: render, againLabel: 'Try again',
        shareLines: [`“${tw.t}” ×${tw.reps}`, `${pct}% right${wps ? ` at ${wps.toFixed(1)} words/s` : ''}`],
      });
    });
    render();
  },
};
