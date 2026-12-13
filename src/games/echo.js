// Echo: the browser reads a line aloud. Say it back, word for word.
import { words, norm, alignWords, escapeHtml } from '../engine/text.js';
import { NUMBER_WORDS } from '../engine/wordlists.js';
import { canSpeak } from '../engine/speech.js';
import { starsFrom } from './kit.js';

export const LINES = [
  ['The tea is too hot.', 'Please close the blue door.', 'My bus was late again.', 'Rain makes the roads shine.'],
  ['I left my keys on the table.', 'Our neighbour plays the drums every night.', 'The mangoes this year are extra sweet.', 'She runs five kilometres before breakfast.'],
  ['Could you send me the report by Friday evening?', 'The train to Pune leaves from platform number four.', 'My grandmother still writes letters with a fountain pen.', 'We ordered too much food and packed the rest.'],
  ['If the meeting runs late, start the presentation without me.', 'The little shop near the station sells the best samosas in town.', 'Turn left at the temple, then take the second road on your right.', 'He forgot his umbrella, so he waited under the bridge for an hour.'],
  ['Call Meera at 4 and ask if the 12 chairs reached the hall.', 'The flight from Delhi lands at 7, so leave home by 5.', 'Order 3 notebooks, 2 blue pens and 1 red file before Monday.', 'Rahul paid 50 rupees for the cab and 20 for the tea.'],
  ['Vikram’s very old van wobbled while we waited at the wet crossing.', 'Three thin thieves thought the theatre tickets were thrown away.', 'She sells fresh fish at the shore on Sunday and Thursday mornings.', 'The chef chopped cheap cherries and shared them with the shy children.'],
  ['Before you submit the form, check that your name, address and phone number are spelled correctly.', 'The library will stay closed on Tuesday because the electricians are replacing all the old wiring.', 'When the cricket match finally ended, the whole street burst into loud cheers and crackers.', 'My cousin learned to cook biryani during the lockdown and now he invites everyone on weekends.'],
  ['Although the instructions looked simple, it took us almost three hours to build the bookshelf, and two screws were still left over.', 'Every morning at six, the milkman rings our bell twice, waits ten seconds, and then leaves the packets by the gate.', 'The new manager asked each team to share one problem, one idea and one small win from the last two weeks.', 'If you mix the colours too early, the painting turns brown, so wait until each layer dries completely.'],
];
// Compare with numbers as digits, so “four” = “4”.
const toks = (t) => words(t).map((w) => { const n = norm(w).replace(/’/g, "'"); return n in NUMBER_WORDS && !['a', 'an', 'do', 'pair', 'couple', 'single', 'char', 'teen'].includes(n) ? String(NUMBER_WORDS[n]) : n; });
export function scoreEcho(line, text) {
  const target = toks(line);
  const al = alignWords(target, toks(text), 0.2);
  return { ...al, target, shown: words(line) };
}

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx } = ctx;
    data.best ||= {}; data.unlocked ||= 1;
    let level = Math.min(data.unlocked, LINES.length), line = '', plays = 0;
    el.innerHTML = `
      <div data-top></div>
      <div class="prompt-card" style="margin-top:14px;text-align:center">
        <div class="k" data-k></div>
        <div style="font-size:70px;line-height:1.1;margin:8px 0" data-bird>🦜</div>
        <div class="row" style="justify-content:center;gap:10px"><button class="btn primary" data-play type="button">▶ Play the line</button><span class="faint" data-left></span></div>
        <div data-line class="mono faint" style="margin-top:12px;font-size:20px;letter-spacing:3px"></div>
      </div>`;
    const lineEl = el.querySelector('[data-line]'), playBtn = el.querySelector('[data-play]');
    function render() {
      const top = el.querySelector('[data-top]');
      top.innerHTML = '';
      top.append(ctx.levelBar({ count: LINES.length, unlocked: data.unlocked, current: level, starsOf: (i) => starsFrom(data.best[i] || 0, [65, 85, 100]), onPick: (i) => { level = i; newRound(); } }));
    }
    async function play() {
      if (plays >= 2) return;
      plays++;
      el.querySelector('[data-left]').textContent = plays === 1 ? '1 replay left (−5)' : 'No replays left';
      playBtn.disabled = plays >= 2;
      el.querySelector('[data-bird]').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.15)' }, { transform: 'scale(1)' }], { duration: 600, iterations: 2 });
      if (canSpeak) await ctx.speak(line, { lang: 'en-IN', rate: 0.88 + level * 0.03 });
      else { lineEl.textContent = line; await ctx.sleep(Math.max(2500, line.length * 70)); dots(); }
    }
    const dots = () => { lineEl.textContent = words(line).map(() => '•').join(' '); };
    function newRound(autoplay = false) {
      const pool = LINES[level - 1];
      line = pool[Math.floor((ctx.daily ? ctx.rand : Math.random)() * pool.length)];
      plays = 0; playBtn.disabled = false;
      el.querySelector('[data-k]').textContent = `Level ${level} · ${words(line).length} words${canSpeak ? '' : ' · no voice in this browser: read it, it hides, then say it'}`;
      el.querySelector('[data-left]').textContent = '';
      dots(); render();
      if (autoplay) play();
    }
    playBtn.addEventListener('click', play);
    tray.onTurn(({ text, analysis: a }) => {
      ctx.stopSpeaking();
      const r = scoreEcho(line, text);
      const pct = Math.max(0, Math.round(r.accuracy * 100) - (plays > 1 ? 5 : 0));
      const stars = starsFrom(pct, [65, 85, 100]);
      lineEl.textContent = line;
      data.best[level] = Math.max(data.best[level] || 0, pct);
      if (stars >= 1 && level === data.unlocked && level < LINES.length) data.unlocked++;
      ctx.save();
      pct >= 85 ? sfx.good() : sfx.bad();
      const missed = r.shown.filter((_, i) => !r.hit[i]);
      ctx.finish({
        score100: pct, stars, big: `${pct}%`,
        title: pct === 100 ? 'Perfect parrot!' : pct >= 85 ? 'Nearly word for word' : pct >= 65 ? 'Got the gist' : 'Lost in the echo',
        sub: `Level ${level} · ${r.matched} of ${r.target.length} words${r.extra ? ` · ${r.extra} extra` : ''}${plays > 1 ? ' · used the replay (−5)' : ''}`,
        stats: [],
        transcriptHTML: `<div><b>The line:</b> ${r.shown.map((w, i) => (r.hit[i] ? `<span class="ok">${escapeHtml(w)}</span>` : `<span class="fl">${escapeHtml(w)}</span>`)).join(' ')}</div><div class="faint" style="margin-top:6px"><b>You said:</b> ${escapeHtml(text)}</div>`,
        showTranscript: true,
        tip: missed.length ? { e: '👂', title: `You dropped: ${missed.slice(0, 4).join(', ')}`, body: 'Repeat the line in your head once while it plays. Then say it at the same speed, in chunks of 3–4 words.' } : undefined,
        analysis: a,
        badges: pct === 100 && level >= 4 ? ['parrot'] : [],
        records: pct === 100 ? { perfect: { v: r.target.length, label: 'Longest perfect echo', unit: 'words' } } : {},
        next: stars >= 1 && level < LINES.length ? () => { level++; newRound(true); } : null,
        again: () => newRound(true), againLabel: 'New line',
        shareLines: [`${pct}% on a ${r.target.length}-word line`, `Level ${level}`],
      });
    });
    newRound();
    return () => ctx.stopSpeaking();
  },
};
