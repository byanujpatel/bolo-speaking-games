// Dadi Explainer: explain tech to Dadi until she smiles. Jargon frowns, comparisons smile.
import { findPhrases, escapeHtml } from '../engine/text.js';
import { found, starsFrom, clamp100, pickSeeded } from './kit.js';

export const TOPICS = [
  { t: 'UPI', jargon: ['upi', 'unified payments interface', 'vpa', 'qr code', 'npci', 'transaction', 'interface', 'mpin', 'linked account'] },
  { t: 'AI chatbots', jargon: ['ai', 'artificial intelligence', 'model', 'neural', 'algorithm', 'machine learning', 'training data', 'llm', 'prompt', 'chatbot'] },
  { t: 'Cloud storage', jargon: ['cloud', 'server', 'servers', 'storage', 'sync', 'backup', 'data center', 'upload', 'gb', 'gigabyte'] },
  { t: 'OTP', jargon: ['otp', 'one time password', 'authentication', 'verification', 'two factor', '2fa', 'sms'] },
  { t: 'Wi-Fi', jargon: ['wifi', 'wi-fi', 'router', 'bandwidth', 'signal', 'network', 'ssid', 'mbps', 'broadband'] },
  { t: 'Instagram reels', jargon: ['algorithm', 'reels', 'content', 'creator', 'feed', 'engagement', 'viral', 'followers', 'influencer'] },
  { t: 'EMI', jargon: ['emi', 'equated monthly instalment', 'interest rate', 'principal', 'tenure', 'loan', 'credit'] },
];
const GENERIC = ['app', 'application', 'platform', 'digital', 'online', 'software', 'technology', 'system', 'database', 'protocol', 'device', 'browser', 'link', 'account', 'password', 'login', 'data', 'virtual', 'encryption'];
const EXPLAIN = ['which means', 'matlab', 'that means', 'in simple words', 'simply put', 'basically a', 'is just a'];
const ANALOGY = ['like a', 'just like', 'same as', 'similar to', 'imagine', 'think of', 'jaise', 'जैसे', 'as if', 'it is like', "it's like", 'just as'];
const EVERYDAY = ['kitchen', 'tiffin', 'post office', 'letter', 'money order', 'bank', 'temple', 'market', 'sabzi', 'milk', 'doodh', 'neighbour', 'tv', 'radio', 'phone call', 'diary', 'almirah', 'locker', 'bag', 'purse', 'shop', 'dukaan', 'grandfather', 'recipe', 'cooking', 'pickle'];

export function judgeExplain(text, topic, a) {
  const jl = [...new Set([...topic.jargon, ...GENERIC])];
  const jargonHits = findPhrases(text, jl);
  const explained = found(text, EXPLAIN).length;
  const analogies = found(text, ANALOGY).length;
  const everyday = found(text, EVERYDAY);
  const jargonN = Math.max(0, jargonHits.length - 1 - explained * 2); // the topic name once is fine
  const avg = a.avgSentenceLen || a.wordCount;
  const short = avg <= 12 ? 20 : avg <= 16 ? 10 : avg > 22 ? -10 : 0;
  const smile = clamp100(35 + Math.min(2, analogies) * 15 + short + Math.min(3, everyday.length) * 6 - jargonN * 7 - a.hedges.count * 3 + (a.wordCount >= 40 ? 5 : -10));
  return { jargonHits, jargonN, analogies, everyday, avg, smile };
}
const face = (s) => (s >= 85 ? '😄' : s >= 65 ? '🙂' : s >= 40 ? '😐' : '😠');
const LINES = { '😄': 'Arre wah! Ab samajh aaya!', '🙂': 'Achha… thoda thoda samjhi.', '😐': 'Beta, phir se bolo, dheere.', '😠': 'Ye angrezi-pangrezi mujhe nahi aati!' };

export default {
  mount(ctx) {
    const { el, tray, esc, sfx } = ctx;
    let topic;
    el.innerHTML = `
      <div class="grid" style="grid-template-columns:200px minmax(0,1fr);gap:16px;align-items:start">
        <div class="card stack" style="align-items:center;text-align:center"><div style="font-size:84px;line-height:1" data-face>😐</div><div class="meterbar" style="width:100%"><i data-smile style="width:35%"></i></div><span class="faint" style="font-size:12px">Smile meter</span></div>
        <div class="stack"><div class="prompt-card" data-card></div><div class="speech hand" data-say style="max-width:none">Haan beta, bolo. Kya hai ye?</div></div>
      </div>`;
    function newRound() {
      topic = pickSeeded(ctx, TOPICS);
      el.querySelector('[data-card]').innerHTML = `<div class="k">Explain this to Dadi</div><div class="t">${esc(topic.t)}</div><div class="faint" style="font-size:13px;margin-top:6px">Short sentences. Compare it to something from her kitchen, bank or market. Avoid words like ${topic.jargon.slice(0, 3).map(esc).join(', ')}.</div>`;
      el.querySelector('[data-face]').textContent = '😐';
      el.querySelector('[data-smile]').style.width = '35%';
      el.querySelector('[data-say]').textContent = 'Haan beta, bolo. Kya hai ye?';
    }
    tray.onTurn(({ text, analysis: a }) => {
      const r = judgeExplain(text, topic, a);
      const f = face(r.smile);
      el.querySelector('[data-face]').textContent = f;
      el.querySelector('[data-smile]').style.width = `${r.smile}%`;
      el.querySelector('[data-say]').textContent = LINES[f];
      r.smile >= 65 ? sfx.good() : sfx.bad();
      let html = '', last = 0;
      for (const m of r.jargonHits) { html += escapeHtml(text.slice(last, m.start)) + `<span class="en">${escapeHtml(m.text)}</span>`; last = m.end; }
      html += escapeHtml(text.slice(last));
      ctx.finish({
        score100: r.smile, stars: starsFrom(r.smile, [40, 65, 85]), big: f,
        title: r.smile >= 85 ? 'Dadi is smiling!' : r.smile >= 65 ? 'Dadi mostly got it' : 'Dadi is confused',
        sub: `Explaining ${esc(topic.t)} · smile ${r.smile}%`,
        stats: [{ k: 'Jargon words', v: r.jargonN }, { k: 'Comparisons', v: r.analogies }, { k: 'Words per sentence', v: Math.round(r.avg) }, { k: 'Everyday words', v: r.everyday.length }],
        transcriptHTML: html, showTranscript: true,
        tip: !r.analogies ? { e: '🍲', title: 'Add one comparison', body: `“${esc(topic.t)} is like…” and pick something Dadi uses every day: a post office, a bank locker, a tiffin.` } : r.avg > 16 ? { e: '✂️', title: `Cut your sentences to 12 words (now ${Math.round(r.avg)})`, body: 'One idea per sentence. Stop, breathe, next idea.' } : r.jargonN ? { e: '🙊', title: `Drop the jargon: ${[...new Set(r.jargonHits.map((m) => m.key))].slice(0, 3).join(', ')}`, body: 'Or explain it right away with “matlab…”.' } : undefined,
        analysis: a, badges: r.smile >= 85 ? ['dadi-smiles'] : [],
        records: { smile: { v: r.smile, label: 'Biggest Dadi smile', unit: '%' } },
        again: newRound, againLabel: 'New topic',
        shareLines: [`Explained ${topic.t} to Dadi`, `Smile meter ${r.smile}% ${f}`],
      });
    });
    newRound();
  },
};
