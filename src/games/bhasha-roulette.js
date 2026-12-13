// Bhasha Roulette: a wheel picks your language each turn. Switch and keep talking for 20 s.
import { words, scriptOfWord, norm } from '../engine/text.js';
import { HINDI_ROMAN } from '../engine/wordlists.js';
import { getState } from '../engine/store.js';
import { starsFrom, clamp100 } from './kit.js';

export const LANGS = [
  { name: 'English', script: 'latin', bcp: 'en-IN', color: '#3b82f6', prompt: 'Describe your favourite place to eat.' },
  { name: 'Hindi', script: 'devanagari', bcp: 'hi-IN', color: '#f76b15', prompt: 'अपने पसंदीदा त्योहार के बारे में बताओ।' },
  { name: 'Gujarati', script: 'gujarati', bcp: 'gu-IN', color: '#30a46c', prompt: 'તમારા મનપસંદ નાસ્તા વિશે કહો.' },
  { name: 'Marathi', script: 'devanagari', bcp: 'mr-IN', color: '#e93d82', prompt: 'तुमच्या आवडत्या सणाबद्दल सांगा.' },
  { name: 'Bengali', script: 'bengali', bcp: 'bn-IN', color: '#8e4ec6', prompt: 'তোমার প্রিয় খাবারের কথা বলো।' },
  { name: 'Punjabi', script: 'gurmukhi', bcp: 'pa-IN', color: '#f5d90a', prompt: 'ਆਪਣੇ ਪਿੰਡ ਜਾਂ ਸ਼ਹਿਰ ਬਾਰੇ ਦੱਸੋ।' },
  { name: 'Tamil', script: 'tamil', bcp: 'ta-IN', color: '#12a594', prompt: 'உங்களுக்கு பிடித்த உணவு பற்றி சொல்லுங்கள்.' },
  { name: 'Telugu', script: 'telugu', bcp: 'te-IN', color: '#e5484d', prompt: 'మీకు ఇష్టమైన పండుగ గురించి చెప్పండి.' },
  { name: 'Kannada', script: 'kannada', bcp: 'kn-IN', color: '#0090ff', prompt: 'ನಿಮ್ಮ ಊರಿನ ಬಗ್ಗೆ ಹೇಳಿ.' },
  { name: 'Malayalam', script: 'malayalam', bcp: 'ml-IN', color: '#8d5a3b', prompt: 'നിങ്ങളുടെ ഇഷ്ട ഭക്ഷണത്തെക്കുറിച്ച് പറയൂ.' },
];
// Share of words in the target language (Roman Hindi counts for Hindi, not for English).
export function langShare(text, lang) {
  const ws = words(text);
  let hit = 0, total = 0;
  for (const w of ws) {
    const s = scriptOfWord(w);
    if (!s || /^\p{N}+$/u.test(w)) continue;
    total++;
    const roman = s === 'latin' && HINDI_ROMAN.has(norm(w));
    if (lang.name === 'English' ? s === 'latin' && !roman : s === lang.script || (lang.name === 'Hindi' && roman)) hit++;
  }
  return { share: total ? hit / total : 0, words: total };
}

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx } = ctx;
    data.won ||= [];
    const known = getState().settings.spokenLangs || ['English', 'Hindi'];
    data.pool ||= LANGS.filter((l) => known.includes(l.name)).map((l) => l.name);
    if (data.pool.length < 2) data.pool = ['English', 'Hindi'];
    let spin = 0, results = [], lang = null, angle = 0, spinning = false;
    el.innerHTML = `
      <div class="row wrap" style="gap:6px" data-pool></div>
      <div class="grid" style="grid-template-columns:240px minmax(0,1fr);gap:18px;margin-top:14px;align-items:center">
        <div style="position:relative;width:220px;height:220px;margin:auto"><div data-wheel style="width:100%;height:100%;border-radius:50%;transition:transform 2.4s cubic-bezier(.2,.8,.2,1);border:6px solid var(--card-3)"></div><div style="position:absolute;top:-14px;left:50%;transform:translateX(-50%);font-size:26px">🔻</div></div>
        <div class="stack"><div class="row spread"><b data-step></b><div class="row" data-dots style="gap:5px"></div></div><div class="prompt-card" data-card></div><button class="btn primary" data-spin type="button">🎡 Spin</button></div>
      </div>
      <p class="faint" style="font-size:12px;margin-top:8px">Pick the languages you speak. If your Kivi needs it, switch its language (or turn on auto-detect) after each spin.</p>`;
    const pool = () => LANGS.filter((l) => data.pool.includes(l.name));
    function paint() {
      el.querySelector('[data-pool]').innerHTML = LANGS.map((l) => `<button class="lvl ${data.pool.includes(l.name) ? 'on' : ''}" data-l="${l.name}" type="button">${l.name}</button>`).join('');
      el.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => {
        const nm = b.dataset.l;
        data.pool = data.pool.includes(nm) ? data.pool.filter((x) => x !== nm) : [...data.pool, nm];
        if (data.pool.length < 2) data.pool = [...new Set([...data.pool, 'English', 'Hindi'])].slice(0, 2);
        ctx.save(); newRound();
      }));
      const P = pool(), step = 360 / P.length;
      el.querySelector('[data-wheel]').style.background = `conic-gradient(${P.map((l, i) => `${l.color} ${i * step}deg ${(i + 1) * step}deg`).join(',')})`;
      el.querySelector('[data-step]').textContent = `Spin ${Math.min(spin + 1, 5)} of 5`;
      el.querySelector('[data-dots]').innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="chip ${results[i] ? (results[i].win ? 'good' : 'bad') : ''}">${results[i] ? results[i].lang.name.slice(0, 2) : i + 1}</span>`).join('');
    }
    function doSpin() {
      if (spinning || tray.state !== 'idle') return;
      spinning = true;
      const P = pool();
      let pickI;
      do pickI = Math.floor(Math.random() * P.length); while (P.length > 1 && P[pickI] === lang);
      lang = P[pickI];
      const step = 360 / P.length;
      angle += 720 + (360 - (pickI * step + step / 2) - (angle % 360));
      el.querySelector('[data-wheel]').style.transform = `rotate(${angle}deg)`;
      sfx.tick();
      setTimeout(() => {
        spinning = false; sfx.coin();
        tray.lang = lang.bcp;
        tray.setLimit(20);
        el.querySelector('[data-card]').innerHTML = `<div class="k" style="color:${lang.color}">Talk 20 s in</div><div class="t" style="font-size:34px">${lang.name}</div><div class="faint" style="margin-top:6px">${esc(lang.prompt)}</div>`;
      }, 2400);
    }
    function newRound() {
      spin = 0; results = []; lang = null;
      el.querySelector('[data-card]').innerHTML = '<div class="k">Press spin</div><div class="t">Which language will it be?</div>';
      tray.setLimit(0);
      paint();
    }
    el.querySelector('[data-spin]').addEventListener('click', doSpin);
    tray.onTurn(({ text, analysis: a }) => {
      if (!lang) { tray.setStatus('Spin the wheel first.'); return; }
      const r = langShare(text, lang);
      const win = r.share >= 0.7 && r.words >= 12;
      results[spin] = { lang, share: r.share, words: r.words, win, pts: win ? Math.round(r.share * 100 * Math.min(1, r.words / 30)) : 0 };
      if (win && !data.won.includes(lang.name)) data.won.push(lang.name);
      ctx.save();
      win ? sfx.good() : sfx.bad();
      spin++;
      const last = lang;
      lang = null;
      paint();
      if (spin < 5) {
        el.querySelector('[data-card]').innerHTML = `<div class="k">${win ? '✓' : '✗'} ${last.name}: ${Math.round(r.share * 100)}% in ${last.name}, ${r.words} words</div><div class="t">Spin again!</div>`;
        return;
      }
      const total = clamp100(results.reduce((s, x) => s + x.pts, 0) / 5);
      const wins = results.filter((x) => x.win).length;
      const worst = results.filter((x) => !x.win).sort((x, y) => x.share - y.share)[0];
      ctx.finish({
        score100: total, stars: starsFrom(wins, [2, 4, 5]), big: `${wins}/5`,
        title: wins === 5 ? 'Bhasha master!' : wins >= 3 ? 'Smooth switching' : 'The wheel won',
        sub: results.map((x) => `${x.lang.name} ${Math.round(x.share * 100)}%`).join(' · '),
        stats: [{ k: 'Spins won', v: `${wins}/5` }, { k: 'Languages won ever', v: data.won.length }],
        tip: worst ? { e: '🔁', title: `${worst.lang.name} slipped (${Math.round(worst.share * 100)}%)`, body: `Before you talk, say one warm-up line in ${worst.lang.name} in your head. Short sentences keep you from sliding back into your main language.` } : undefined,
        analysis: a, hideTranscript: false, badges: data.won.length >= 4 ? ['roulette-royal'] : [],
        records: { wins: { v: wins, label: 'Most roulette spins won', unit: '/5' } },
        again: newRound, againLabel: 'New round',
        shareLines: [`${wins}/5 spins in the right language`, results.map((x) => x.lang.name).join(', ')],
      });
    });
    newRound();
  },
};
