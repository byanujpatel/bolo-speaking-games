// GD Room: 3 bot speakers make points. Build on one by name and add a new point with a reason.
import { lowerWords, stem, findPhrases, escapeHtml } from '../engine/text.js';
import { STOP } from '../engine/wordlists.js';
import { canSpeak } from '../engine/speech.js';
import { found, starsFrom, clamp100, pickSeeded } from './kit.js';

export const BOTS = [{ name: 'Aarav', e: '🧑🏽', pitch: 0.9, rate: 1.02 }, { name: 'Meera', e: '👩🏽', pitch: 1.25, rate: 1 }, { name: 'Kabir', e: '🧔🏽', pitch: 0.75, rate: 0.96 }];
export const TOPICS = [
  { t: 'Should college attendance be compulsory?', lines: ['I think attendance should be compulsory, because students who skip classes fall behind quickly.', 'I disagree. Many students learn better online, and forcing them to sit in class wastes their time.', 'Maybe the answer is in between. Labs and group work need attendance, but lectures could be recorded.'] },
  { t: 'Is social media good for teenagers?', lines: ['Social media helps teenagers find communities and learn new skills from creators.', 'But it also hurts sleep and confidence. Teenagers compare themselves with fake perfect lives.', 'Schools should teach how to use it, instead of just banning it.'] },
  { t: 'Should India have a four-day work week?', lines: ['A four-day week would make people happier and more productive.', 'Small businesses cannot afford it. Shops and factories need people six days a week.', 'We could test it first in IT companies and see what happens to output.'] },
  { t: 'Is cash still needed in the age of UPI?', lines: ['Cash is outdated. UPI is faster, safer and works even for small vendors.', 'Many elderly people and villages still depend on cash, and networks fail often.', 'Both should stay. Cash is a backup when phones or servers are down.'] },
  { t: 'Should homework be banned in primary school?', lines: ['Yes. Young kids need time to play, and homework adds stress for the whole family.', 'Homework builds discipline. Without practice at home, children forget what they learned.', 'Maybe short reading at home is enough, instead of long worksheets.'] },
];
const BUILD = ['agree with', 'disagree with', 'building on', 'build on', 'adding to', 'as', 'said', 'point', 'like', 'unlike', 'mentioned', 'right that', 'true that'];
const REASON = ['because', 'since', 'for example', 'for instance', 'the reason', 'data', 'study', 'survey', 'percent', 'in my experience'];
const CLOSE = ['so', 'to conclude', 'in conclusion', 'overall', 'in short', 'that is why', "that's why", 'to sum up', 'therefore'];

export function judgeGD(text, topic, a) {
  const named = BOTS.filter((b) => found(text, [b.name]).length).map((b) => b.name);
  const builds = named.length > 0 && found(text, BUILD).length > 0;
  const botStems = new Set(topic.lines.flatMap((l) => lowerWords(l)).filter((w) => w.length >= 4 && !STOP.has(w)).map(stem));
  const mine = [...new Set(lowerWords(text).filter((w) => w.length >= 4 && !STOP.has(w)).map(stem))];
  const fresh = mine.filter((s) => !botStems.has(s));
  const parts = {
    build: builds ? 25 : named.length ? 12 : 0,
    newPoint: fresh.length >= 6 ? 25 : fresh.length >= 3 ? 15 : 0,
    reason: found(text, REASON).length ? 20 : 0,
    close: findPhrases(text.slice(Math.floor(text.length * 0.55)), CLOSE).length ? 15 : 0,
    clean: a.fillers.count <= 1 ? 15 : a.fillers.count <= 3 ? 8 : 0,
  };
  return { named, fresh, parts, score: clamp100(Object.values(parts).reduce((s, v) => s + v, 0)) };
}

export default {
  mount(ctx) {
    const { el, tray, esc, sfx } = ctx;
    let topic, talking = false, stop = false;
    el.innerHTML = `
      <div class="prompt-card" data-card></div>
      <div class="grid g3" style="margin-top:14px" data-bots></div>
      <div class="row" style="margin-top:12px;gap:10px"><button class="btn primary" data-play type="button">▶ Start the discussion</button><span class="faint" style="font-size:13px" data-hint>Listen first. Then name one speaker, add a new point with a reason, and close.</span></div>`;
    const cards = () => el.querySelectorAll('[data-bot]');
    function render() {
      el.querySelector('[data-bots]').innerHTML = BOTS.map((b, i) => `<div class="card stack" data-bot="${i}" style="gap:8px;transition:box-shadow .2s"><div class="row"><span style="font-size:34px">${b.e}</span><b>${b.name}</b></div><div class="faint" data-line style="font-size:14px;min-height:60px">…</div></div>`).join('');
    }
    async function play() {
      if (talking) return;
      talking = true; stop = false;
      el.querySelector('[data-play]').disabled = true;
      for (let i = 0; i < 3 && !stop; i++) {
        const c = cards()[i];
        c.style.boxShadow = '0 0 0 3px var(--c)';
        c.querySelector('[data-line]').textContent = topic.lines[i];
        c.querySelector('[data-line]').classList.remove('faint');
        if (canSpeak) await ctx.speak(`${topic.lines[i]}`, { lang: 'en-IN', pitch: BOTS[i].pitch, rate: BOTS[i].rate });
        else await ctx.sleep(2600);
        c.style.boxShadow = '';
      }
      talking = false;
      el.querySelector('[data-play]').disabled = false;
      el.querySelector('[data-play]').textContent = '↺ Hear them again';
      if (!stop) { sfx.tick(); el.querySelector('[data-hint]').innerHTML = '<b>Your turn.</b> Tap the mic, then press fn and speak for 30–60 s.'; }
    }
    function newRound() {
      stop = true; ctx.stopSpeaking();
      topic = pickSeeded(ctx, TOPICS);
      el.querySelector('[data-card]').innerHTML = `<div class="k">Group discussion topic</div><div class="t">${esc(topic.t)}</div>`;
      el.querySelector('[data-play]').textContent = '▶ Start the discussion';
      render();
    }
    el.querySelector('[data-play]').addEventListener('click', play);
    tray.on('start', () => { stop = true; ctx.stopSpeaking(); });
    tray.onTurn(({ text, analysis: a }) => {
      const r = judgeGD(text, topic, a);
      const P = r.parts;
      const fix = !P.build ? { e: '🤝', title: 'Name a speaker first', body: '“I agree with Meera that… but…” shows you listened. It is the fastest way to sound like a leader in a GD.' }
        : !P.newPoint ? { e: '💡', title: 'Add a point nobody made', body: 'Repeating them is not enough. Bring one new angle: cost, safety, fairness, the future.' }
          : !P.reason ? { e: '🔗', title: 'Back it with a reason', body: 'Add “because…” or “for example…” right after your point.' }
            : !P.close ? { e: '🎯', title: 'Close with a summary', body: 'End with “So, overall…” in one sentence. The last line is what the panel remembers.' } : undefined;
      ctx.finish({
        score100: r.score, stars: starsFrom(r.score, [50, 70, 90]), big: r.score,
        title: r.score >= 90 ? 'You moderated the room' : r.score >= 70 ? 'Strong contribution' : 'The panel wants more',
        sub: esc(topic.t),
        stats: [{ k: 'Built on a speaker', v: `${P.build}/25` }, { k: 'New point', v: `${P.newPoint}/25` }, { k: 'Reason / example', v: `${P.reason}/20` }, { k: 'Conclusion', v: `${P.close}/15` }, { k: 'No fillers', v: `${P.clean}/15` }],
        transcriptHTML: escapeHtml(text),
        tip: fix, analysis: a, badges: r.score >= 90 ? ['moderator'] : [],
        records: { best: { v: r.score, label: 'Best GD score', unit: 'pts' } },
        again: newRound, againLabel: 'New topic',
        shareLines: [topic.t, `GD score ${r.score}`],
      });
    });
    newRound();
    return () => { stop = true; ctx.stopSpeaking(); };
  },
};
