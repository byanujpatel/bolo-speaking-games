// No-English Challenge: talk in pure Hindi, Gujarati and more. Every English word is a strike. 3 strikes = OUT.
import { words, scriptOfWord, scriptMix, norm, escapeHtml } from '../engine/text.js';
import { HINDI_ROMAN } from '../engine/wordlists.js';
import { LOAN, ALT, ALLOWED, stripNukta } from './loanwords.js';
import { getState } from '../engine/store.js';

export const LANGS = [
  { id: 'hi', name: 'Hindi', script: 'devanagari', bcp: 'hi-IN' }, { id: 'gu', name: 'Gujarati', script: 'gujarati', bcp: 'gu-IN' },
  { id: 'mr', name: 'Marathi', script: 'devanagari', bcp: 'mr-IN' }, { id: 'bn', name: 'Bengali', script: 'bengali', bcp: 'bn-IN' },
  { id: 'pa', name: 'Punjabi', script: 'gurmukhi', bcp: 'pa-IN' }, { id: 'ta', name: 'Tamil', script: 'tamil', bcp: 'ta-IN' },
  { id: 'te', name: 'Telugu', script: 'telugu', bcp: 'te-IN' }, { id: 'kn', name: 'Kannada', script: 'kannada', bcp: 'kn-IN' },
  { id: 'ml', name: 'Malayalam', script: 'malayalam', bcp: 'ml-IN' },
];
const TOPICS = {
  hi: [['अपने गाँव या शहर के बारे में बताओ', 'आज सुबह तुमने क्या किया?', 'अपने पसंदीदा खाने के बारे में बताओ', 'अपने परिवार के बारे में बताओ'],
    ['अपने काम या पढ़ाई के बारे में बताओ', 'अपनी पिछली बैठक के बारे में बताओ', 'अपने दफ़्तर या कॉलेज का एक दिन बताओ'],
    ['अपने फ़ोन के बारे में शुद्ध हिंदी में बताओ', 'इंटरनेट कैसे काम करता है, समझाओ', 'अपने पसंदीदा ऐप के बारे में बताओ']],
  gu: [['તમારા ગામ કે શહેર વિશે કહો', 'આજે સવારે તમે શું કર્યું?', 'તમારા મનપસંદ ખાવા વિશે કહો', 'તમારા પરિવાર વિશે કહો'],
    ['તમારા કામ કે અભ્યાસ વિશે કહો', 'તમારી છેલ્લી બેઠક વિશે કહો'],
    ['તમારા ફોન વિશે શુદ્ધ ગુજરાતીમાં કહો', 'ઇન્ટરનેટ કેવી રીતે કામ કરે છે, સમજાવો']],
  mr: [['तुमच्या गावाबद्दल सांगा', 'आज सकाळी काय केलं?'], ['तुमच्या कामाबद्दल सांगा'], ['तुमच्या फोनबद्दल शुद्ध मराठीत सांगा']],
};
const EN_TOPICS = [['Talk about your home town', 'What did you eat today?', 'Talk about your family'], ['Talk about your work or studies'], ['Explain your phone without English words']];
const LEVELS = [{ s: 30, name: 'Daily topics' }, { s: 45, name: 'Work topics' }, { s: 60, name: 'Tech topics (boss)' }];
const DADI = ['Kya bola, beta?', 'Angrezi mat bolo!', 'Phir se angrezi?!', 'Beta, apni bhasha mein bolo na!', 'Ye kaunsi bhasha hai?', 'Mujhe samajh nahi aaya!',
  'Angrez kab ke chale gaye, beta!', 'Shuddh bolo, shuddh!', 'Haaye Ram, phir se!', 'Hamare zamane mein aisa nahi bolte the!', 'Doodh mein paani, bhasha mein angrezi!', 'Arre, chashma lao, ye kya likha hai?'];
const HINGLISH = new Set(['yaar', 'matlab', 'accha', 'achha', 'acha', 'bas', 'haan', 'nahi', 'nahin', 'arre', 'arey', 'chalo', 'theek', 'thik', 'bhai', 'ji', 'kya', 'hai', 'na']);

// Judge each word. Pure; tested.
export function judgeWords(text, { script = 'devanagari', names = [], roman = false, reverse = false, langId = 'hi' } = {}) {
  const nm = new Set(names.map((n) => n.toLowerCase()));
  return words(text).map((w) => {
    const lw = norm(w);
    if (/^\p{N}+$/u.test(w) || [...w].length === 1) return { w, kind: 'ignored' };
    if (nm.has(lw)) return { w, kind: 'ignored', why: 'name' };
    const s = scriptOfWord(w);
    if (reverse) {
      if (s !== 'latin') return { w, kind: 'strike', why: 'not English' };
      if (HINGLISH.has(lw) || HINDI_ROMAN.has(lw)) return { w, kind: 'strike', why: 'Hinglish' };
      return { w, kind: 'clean' };
    }
    if (s === script) {
      const key = stripNukta(w);
      if (ALLOWED.has(key)) return { w, kind: 'clean', why: 'allowed' };
      const loan = LOAN[script]?.get(key);
      if (loan) return { w, kind: 'strike', why: 'loanword', en: loan.en, alt: loan.alt };
      return { w, kind: 'clean' };
    }
    if (s === 'latin') {
      if (roman && HINDI_ROMAN.has(lw)) return { w, kind: 'clean', why: 'roman' };
      const alt = ALT[lw] || ALT[lw.replace(/s$/, '')];
      return { w, kind: 'strike', why: 'English', en: lw, alt: alt ? (langId === 'gu' ? alt.gu : alt.hi) : null };
    }
    return { w, kind: 'strike', why: 'other language' };
  });
}

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx } = ctx;
    data.lang ||= 'hi'; data.level ||= 1; data.wordbook ||= {}; data.survived ||= [];
    let lang = LANGS.find((l) => l.id === data.lang) || LANGS[0];
    let level = data.level, reverse = !!data.reverse, roman = !!data.roman, topic = '', topicIdx = 0, spoken = 0;

    el.innerHTML = `
      <div class="row wrap" style="gap:6px" data-langs></div>
      <div class="row wrap" style="gap:6px;margin-top:8px" data-opts></div>
      <div class="grid" style="grid-template-columns:minmax(0,1fr) 170px;gap:16px;margin-top:14px">
        <div class="stack">
          <div class="prompt-card" data-card></div>
          <div class="card" style="min-height:150px"><div class="row spread"><b>What Kivi heard</b><span data-strikes style="font-size:22px;letter-spacing:4px"></span></div><div class="tx" data-board style="margin-top:8px;font-size:19px"></div></div>
        </div>
        <div class="stack" style="align-items:center">
          <div class="meter-ring" data-ring style="--c:var(--c-languages)"><div data-sec>0s</div></div>
          <div style="font-size:64px;line-height:1">👵</div>
          <div class="speech hand hidden" data-dadi></div>
        </div>
      </div>`;
    const board = el.querySelector('[data-board]'), dadi = el.querySelector('[data-dadi]');

    function renderTop() {
      el.querySelector('[data-langs]').innerHTML = (reverse ? [] : LANGS).map((l) => `<button class="lvl ${l.id === lang.id ? 'on' : ''}" data-l="${l.id}" type="button">${l.name}</button>`).join('') +
        `<button class="lvl ${reverse ? 'on' : ''}" data-rev type="button">🔄 Reverse: No-Hindi</button>`;
      el.querySelector('[data-opts]').innerHTML = LEVELS.map((L, i) => `<button class="lvl ${level === i + 1 ? 'on' : ''}" data-lv="${i + 1}" type="button">${L.s}s · ${L.name}</button>`).join('') +
        (lang.id === 'hi' && !reverse ? `<label class="chip" style="cursor:pointer"><input type="checkbox" data-roman ${roman ? 'checked' : ''}> Roman Hindi counts</label>` : '');
      el.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => { lang = LANGS.find((l) => l.id === b.dataset.l); data.lang = lang.id; ctx.save(); newRound(); }));
      el.querySelector('[data-rev]').addEventListener('click', () => { reverse = !reverse; data.reverse = reverse; ctx.save(); newRound(); });
      el.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => { level = +b.dataset.lv; data.level = level; ctx.save(); newRound(); }));
      el.querySelector('[data-roman]')?.addEventListener('change', (e) => { roman = e.target.checked; data.roman = roman; ctx.save(); });
    }
    function newRound() {
      const r = ctx.daily ? ctx.rand : Math.random;
      const list = reverse ? EN_TOPICS : TOPICS[lang.id] || EN_TOPICS;
      const pool = list[level - 1] || list[0];
      topicIdx = Math.floor(r() * pool.length);
      topic = pool[topicIdx];
      tray.lang = reverse ? 'en-IN' : lang.bcp;
      el.querySelector('[data-card]').innerHTML = `<div class="k">${reverse ? 'Pure English · Hinglish words are strikes' : `Pure ${lang.name} · ${LEVELS[level - 1].s} seconds`}</div><div class="t">${esc(topic)}${!TOPICS[lang.id] && !reverse ? ` <span class="faint" style="font-size:15px">(in ${lang.name})</span>` : ''}</div>`;
      board.innerHTML = '<span class="faint">Tap the mic, press fn and talk. English words will turn red.</span>';
      el.querySelector('[data-strikes]').textContent = '⚪⚪⚪';
      dadi.classList.add('hidden');
      setRing(0);
      renderTop();
    }
    function setRing(sec) {
      const tgt = LEVELS[level - 1].s;
      el.querySelector('[data-ring]').style.setProperty('--p', Math.min(100, (sec / tgt) * 100));
      el.querySelector('[data-sec]').textContent = `${Math.floor(sec)}s`;
    }
    tray.on('start', () => setRing(0));
    tray.on('live', (e) => { spoken = e.turn?.seconds || 0; setRing(spoken); });

    tray.onTurn(async ({ text, mic, analysis }) => {
      const names = getState().settings.names || [];
      const judged = judgeWords(text, { script: lang.script, names, roman, reverse, langId: lang.id });
      const m = scriptMix(text);
      if (!reverse && !roman && (m.share.latin || 0) > 0.5) {
        board.innerHTML = `<div class="stack"><b>Kivi wrote in Roman letters.</b><span class="muted">Open Kivi's settings, set the language to ${lang.name} and the script to native (${lang.script === 'devanagari' ? 'देवनागरी' : lang.name + ' script'}). Then try again.</span>${lang.id === 'hi' ? '<button class="btn sm" data-fix type="button">Or count Roman Hindi and score this turn</button>' : ''}</div>`;
        board.querySelector('[data-fix]')?.addEventListener('click', () => { roman = true; data.roman = true; ctx.save(); renderTop(); score(text, mic, analysis); });
        return;
      }
      await score(text, mic, analysis, judged);
    });

    async function score(text, mic, analysis, judged) {
      judged ||= judgeWords(text, { script: lang.script, names: getState().settings.names || [], roman, reverse, langId: lang.id });
      const tgt = LEVELS[level - 1].s;
      const secs = mic?.seconds ?? analysis.wordCount / 2.3;
      board.innerHTML = '';
      let strikes = 0, cleanRun = 0, bestRun = 0;
      for (const j of judged) {
        const span = document.createElement('span');
        span.textContent = j.w + ' ';
        if (j.kind === 'strike') {
          strikes++; cleanRun = 0;
          span.className = 'en';
          span.title = j.alt ? `${j.en} → ${j.alt}` : j.why;
          sfx.stamp(); ctx.shake(board);
          dadi.textContent = DADI[(strikes * 7 + j.w.length) % DADI.length];
          dadi.classList.remove('hidden');
          el.querySelector('[data-strikes]').textContent = '❌'.repeat(Math.min(3, strikes)) + '⚪'.repeat(Math.max(0, 3 - strikes));
        } else if (j.kind === 'clean') { cleanRun++; bestRun = Math.max(bestRun, cleanRun); }
        board.append(span);
        await ctx.sleep(j.kind === 'strike' ? 380 : 70);
      }
      const clean = judged.filter((j) => j.kind === 'clean').length;
      const tooShort = secs < tgt - 2;
      const out = strikes >= 3;
      const pts = clean * 2 - strikes * 10;
      const cards = [...new Map(judged.filter((j) => j.kind === 'strike' && j.alt).map((j) => [j.en, j])).values()];
      cards.forEach((c) => (data.wordbook[c.en] = c.alt));
      const badges = [];
      if (!tooShort && !out) {
        if (!data.survived.includes(lang.id) && !reverse) data.survived.push(lang.id);
        if (level === 3 && strikes === 0) badges.push('dadi-approved');
        if (level === 3 && topicIdx === 0) badges.push('pure-tech');
        if (data.survived.length >= 3) badges.push('polyglot');
      }
      ctx.save();
      ctx.finish({
        score100: tooShort ? 0 : out ? 20 : Math.max(30, 100 - strikes * 20),
        stars: tooShort || out ? 0 : strikes === 0 ? 3 : strikes === 1 ? 2 : 1,
        title: tooShort ? 'Too short, Dadi wants more' : out ? 'OUT!' : 'SURVIVED!',
        sub: tooShort ? `You talked ${Math.round(secs)} s. This level needs ${tgt} s.` : out ? 'Three English words and Dadi took the mic.' : 'Dadi is proud of you.',
        big: tooShort ? '–' : `<span class="stamp ${out ? 'no' : 'yes'}" style="font-size:30px">${out ? 'OUT' : 'SAFE'}</span>`,
        stats: [{ k: 'Clean words', v: clean }, { k: 'Strikes', v: strikes }, { k: 'Points', v: tooShort ? '–' : pts }, { k: 'Longest clean streak', v: bestRun }],
        analysis,
        body: cards.length ? `<b>Pure words to learn</b><div class="row wrap" style="margin-top:8px">${cards.map((c) => `<span class="chip" style="font-size:14px">${esc(c.en)} → <b style="color:var(--good)">${esc(c.alt)}</b></span>`).join('')}</div>` : '',
        transcriptHTML: judged.map((j) => (j.kind === 'strike' ? `<span class="en">${escapeHtml(j.w)}</span>` : escapeHtml(j.w))).join(' '),
        showTranscript: true,
        tip: strikes ? { e: '📖', title: `Your English slips: ${cards.slice(0, 3).map((c) => c.en).join(', ') || judged.filter((j) => j.kind === 'strike').slice(0, 3).map((j) => j.w).join(', ')}`, body: 'Say the pure word out loud 3 times now. Next round, pause for a second and reach for it instead of the English one.' } : undefined,
        badges, manual: tooShort,
        records: tooShort ? {} : { [`clean-${lang.id}`]: { v: bestRun, label: `Longest clean streak (${reverse ? 'English' : lang.name})`, unit: 'words' }, ...(level === 3 ? { [`fewest-${lang.id}`]: { v: strikes, label: `Fewest strikes in 60 s (${lang.name})`, unit: 'strikes', lower: true } } : {}) },
        again: newRound, againLabel: 'Next topic',
        shareLines: [`${clean} clean words, ${strikes} strikes`, topic],
      });
    }

    newRound();
  },
};
