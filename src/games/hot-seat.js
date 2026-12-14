// Hot Seat: you are the guest on a live video podcast. The AI host asks, you answer out loud,
// the host builds the next question from your own words. Talking makes the viewers, hearts and
// chat go wild; real answers raise the heat. End the episode for your Talk Type card.
import { escapeHtml, words as wordsOf, isCommon } from '../engine/text.js';
import { STOP } from '../engine/wordlists.js';
import { getState, persist } from '../engine/store.js';
import { clamp100, found } from './kit.js';

export const HEATS = [
  { e: '🧊', name: 'Chill' }, { e: '🌶️', name: 'Spicy' }, { e: '🔥', name: 'Deep' }, { e: '💀', name: 'No-filter' },
];
export const PACKS = [
  { id: 'random', e: '🎲', name: 'Random' }, { id: 'hottakes', e: '🌶️', name: 'Hot takes' }, { id: 'life', e: '🌱', name: 'Life' },
  { id: 'career', e: '💼', name: 'Career chaos' }, { id: 'love', e: '💘', name: 'Situationships' }, { id: 'desi', e: '🪔', name: 'Desi family' },
];
export const HOSTS = [
  { id: 'chill', e: '🎧', name: 'Kabir', tag: 'chill host' },
  { id: 'roast', e: '😈', name: 'Roxy', tag: 'roast host' },
  { id: 'auntie', e: '👵🏽', name: 'Pinky Aunty', tag: 'nosy auntie' },
];
export const OPENERS = {
  random: ['What is a tiny thing that instantly makes your day better?', 'What is the most chaotic thing you did this year?', 'What is a skill you secretly think you are amazing at?', 'Describe your ideal Sunday, hour by hour.'],
  hottakes: ['Give me a hot take you would defend in front of everyone.', 'What popular thing do you think is totally overrated?', 'What is a rule everyone follows that makes no sense to you?', 'Which food opinion of yours would start a fight?'],
  life: ['What is a moment from the last year you keep thinking about?', 'What did you believe as a kid that turned out to be totally wrong?', 'What habit changed your life the most?', 'Tell me about a place that feels like home.'],
  career: ['What job would you do even if it paid nothing?', 'Tell me about the worst boss or teacher you ever had.', 'What would you do with your first big salary?', 'What is a career myth you used to believe?'],
  love: ['What is the biggest green flag in a friend?', 'What is the most dramatic group chat moment you have seen?', 'What is your love language, and how do you know?', 'What is a red flag people ignore too easily?'],
  desi: ['What is the one question every relative asks you?', 'Which festival is the most chaotic in your family?', 'What is a rule your parents had that you will never follow?', 'Which family WhatsApp forward lives rent-free in your head?'],
};
const FOLLOW = [
  (s) => `You said "${s}". Tell me more: why does that matter to you?`,
  (s) => `Wait, "${s}"? Give me one real example from your life.`,
  (s) => `What would your best friend say about "${s}"?`,
  (s) => `If you had to defend "${s}" to your parents, what would you say?`,
  (s) => `How did "${s}" change the way you think today?`,
  (s) => `Okay, "${s}". What is the part nobody knows about that?`,
];
const REACTS = ['Okay okay, I see you.', 'No way. Keep going.', 'Chat is loving this.', 'That is actually so real.', 'Hold on, I need more.', 'You did not just say that.'];
const USERS = ['chai_addict', 'nightowl.exe', 'momo_mafia', 'desi_drama', 'sleepy_panda', 'bugfixer', 'main_char_99', 'auto_wala', 'paneer_tikka', 'lofi_girl_fan', 'backbencher', 'meme_lord', 'rainy_day', 'spill_tea'];
const CHAT_TALK = ['W take 🔥', 'real', 'this is so me 😭', 'facts', 'say it louder 📢', 'the lore 📜', 'main character energy', 'ate that 💅', 'cooking rn 🍳', '👀👀👀', 'valid', 'no way 💀', 'okayyy', 'louder for the back', 'plot twist incoming'];
const CHAT_QUIET = ['hello??', 'buffering… ⏳', '😴', 'did the mic die', 'awkward silence lol'];
const REASONS = ['because', 'so that', "that's why", 'that is why', 'which is why', 'the reason', 'since'];
const EXAMPLES = ['for example', 'for instance', 'like when', 'one time', 'once i', 'last week', 'last year', 'yesterday', 'the other day'];

// Per-answer score from the transcript: length, reasons and examples up, fillers down.
export function judgeAnswer(text, a) {
  const reasons = found(text, REASONS).length;
  const examples = found(text, EXAMPLES).length;
  const n = a.wordCount, fill = a.fillers.count;
  const points = Math.max(0, Math.round(Math.min(n, 250) + reasons * 15 + examples * 20 - fill * 5));
  const heatGain = n < 12 ? -15 : Math.max(-20, Math.min(60, n / 2 + reasons * 8 + examples * 10 - fill * 4));
  return { words: n, fillers: fill, reasons, examples, points, heatGain };
}

// The most interesting short detail of an answer, for offline follow-ups.
export function sparkOf(text) {
  const ws = wordsOf(text).filter((w) => w.length >= 4 && !STOP.has(w.toLowerCase()));
  const rare = ws.filter((w) => !isCommon(w));
  const pool = rare.length ? rare : ws;
  if (!pool.length) return '';
  return pool.sort((x, y) => y.length - x.length)[0].toLowerCase();
}

export const heatOf = (xp) => Math.max(0, Math.min(3, Math.floor(xp / 100)));

// Offline Talk Type, used when the AI host cannot be reached.
export function localType(sum) {
  const per = sum.answers ? sum.words / sum.answers : 0;
  if (sum.examples >= sum.answers && per >= 35) return { type: 'The Storyteller', emoji: '📖', vibe: 'You answer with real moments, so people can see what you mean.' };
  if (sum.reasons >= sum.answers) return { type: 'Philosopher at 2 AM', emoji: '🌙', vibe: 'You explain the why behind everything. Deep thinker energy.' };
  if (per >= 60) return { type: 'Motor Mouth', emoji: '🚀', vibe: 'Give you a question and you will talk till the lights go off.' };
  if (sum.fillers > sum.answers * 3) return { type: 'The Overthinker', emoji: '🌀', vibe: 'Lots going on in your head, and the ums show it.' };
  if (per < 20) return { type: 'The Minimalist', emoji: '🧊', vibe: 'Short, sharp answers. The chat wants more of you.' };
  return { type: 'Main Character', emoji: '🌟', vibe: 'Easy to listen to, easy to like. The chat stayed for you.' };
}

export const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n)));

function deviceId() {
  const st = getState().settings;
  st.deviceId ||= Math.random().toString(36).slice(2) + Date.now().toString(36);
  persist();
  return st.deviceId;
}

async function callHost(body) {
  const r = await fetch('/api/host', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ device: deviceId(), ...body }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Host offline (${r.status})`);
  return r.json();
}

export default {
  mount(ctx) {
    const { el, tray, esc, sfx, data } = ctx;
    data.episodes ||= 0; data.types ||= []; data.best ||= 0;
    data.pack ||= 'random'; data.host ||= 'chill';
    let S = null; // current episode
    let alive = true, chatTimer = 0, heartTimer = 0, offline = false;

    el.innerHTML = `
      <div class="hs" data-hs>
        <div class="hs-studio">
          <div class="hs-lights"></div>
          <div class="hs-top">
            <span class="hs-onair" data-onair>● ON AIR</span>
            <span class="hs-viewers">👀 <b data-viewers>0</b> watching</span>
            <span class="hs-heat" data-heat></span>
            <span class="hs-score">⭐ <b data-score>0</b></span>
          </div>
          <div class="hs-hostrow">
            <div class="hs-avatar" data-avatar><span data-hoste></span></div>
            <div class="hs-bubble" data-react></div>
          </div>
          <div class="hs-qcard" data-qcard><div class="hs-qk" data-qk></div><div class="hs-q" data-q></div></div>
          <div class="hs-bar">
            <span class="faint" data-note></span>
            <button class="btn sm" type="button" data-end>🎬 End episode</button>
          </div>
          <div class="hs-hearts" data-hearts></div>
          <div class="hs-start" data-start></div>
        </div>
        <div class="hs-chat"><div class="hs-chat-h">Live chat</div><div class="hs-msgs" data-msgs></div></div>
      </div>`;
    const $ = (s) => el.querySelector(s);

    const host = () => HOSTS.find((h) => h.id === data.host) || HOSTS[0];

    function heatBar() {
      const h = S ? heatOf(S.heatXP) : 0, pct = S ? (S.heatXP % 100) : 0;
      $('[data-heat]').innerHTML = HEATS.map((x, i) => `<i class="${i < h ? 'full' : i === h ? 'now' : ''}" title="${x.name}">${x.e}${i === h ? `<u style="width:${h === 3 ? 100 : pct}%"></u>` : ''}</i>`).join('') + `<b>${HEATS[h].name}</b>`;
      $('[data-hs]').dataset.lvl = h;
    }

    function chat(text, user, cls = '') {
      const box = $('[data-msgs]');
      const m = document.createElement('div');
      m.className = `hs-msg ${cls}`;
      m.innerHTML = `<b>${esc(user || USERS[Math.floor(Math.random() * USERS.length)])}</b> ${esc(text)}`;
      box.append(m);
      while (box.children.length > 30) box.firstChild.remove();
    }
    function hearts(n = 1) {
      const layer = $('[data-hearts]');
      for (let i = 0; i < n && layer.childElementCount < 24; i++) {
        const h = document.createElement('span');
        h.textContent = ['❤️', '🔥', '😂', '💯', '👏', '😮'][Math.floor(Math.random() * 6)];
        h.style.left = `${70 + Math.random() * 26}%`;
        h.style.animationDuration = `${1.6 + Math.random() * 1.2}s`;
        layer.append(h);
        setTimeout(() => h.remove(), 3000);
      }
    }
    function pop(text) {
      const p = document.createElement('div');
      p.className = 'hs-pop'; p.textContent = text;
      $('.hs-studio').append(p);
      setTimeout(() => p.remove(), 1500);
    }
    function hud() {
      if (!S) return;
      $('[data-viewers]').textContent = compact(S.viewers);
      $('[data-score]').textContent = ctx.fmt(S.score);
      heatBar();
    }

    function ask(question, react = '') {
      S.q = question;
      $('[data-react]').innerHTML = react ? esc(react) : `<span class="faint">${esc(host().name)}, ${esc(host().tag)}</span>`;
      $('[data-react]').classList.remove('typing');
      $('[data-qk]').textContent = `Question ${S.history.length + 1}`;
      $('[data-q]').textContent = question;
      const card = $('[data-qcard]');
      card.classList.remove('in'); void card.offsetWidth; card.classList.add('in');
      sfx.tick?.();
      tray.setStatus(`<span class="live-dot"></span> Your turn. Press <b>fn</b> and answer. Talk as long as you like.`);
    }

    function startScreen() {
      S = null;
      $('[data-hs]').classList.remove('on');
      const last = data.types[data.types.length - 1];
      $('[data-start]').innerHTML = `
        <div class="hs-start-card">
          <div class="hs-start-t">🎙️ You're on the Hot Seat</div>
          <div class="faint">The host asks, you answer out loud. Every answer becomes the next question.</div>
          <div class="hs-pick"><span class="k">Topic</span>${PACKS.map((p) => `<button class="lvl ${p.id === data.pack ? 'on' : ''}" type="button" data-pack="${p.id}">${p.e} ${esc(p.name)}</button>`).join('')}</div>
          <div class="hs-pick"><span class="k">Host</span>${HOSTS.map((h) => `<button class="lvl ${h.id === data.host ? 'on' : ''}" type="button" data-host="${h.id}">${h.e} ${esc(h.name)}</button>`).join('')}</div>
          <button class="btn primary" type="button" data-go>🔴 Go live</button>
          ${last ? `<div class="faint" style="font-size:12px">Last episode you were <b>${esc(last.emoji)} ${esc(last.type)}</b>. Can you change it?</div>` : ''}
          <div class="faint hs-privacy">The AI host reads your answers to write the next question. Nothing else leaves your device.</div>
        </div>`;
      $('[data-start]').hidden = false;
      $('[data-start]').querySelectorAll('[data-pack]').forEach((b) => b.addEventListener('click', () => { data.pack = b.dataset.pack; ctx.save(); startScreen(); }));
      $('[data-start]').querySelectorAll('[data-host]').forEach((b) => b.addEventListener('click', () => { data.host = b.dataset.host; ctx.save(); startScreen(); }));
      $('[data-go]').addEventListener('click', goLive);
      $('[data-hoste]').textContent = host().e;
      $('[data-react]').innerHTML = `<span class="faint">${esc(host().name)}, ${esc(host().tag)}</span>`;
      $('[data-qk]').textContent = 'Up next';
      $('[data-q]').textContent = 'Pick a topic and go live';
      $('[data-viewers]').textContent = '0';
      $('[data-score]').textContent = '0';
      heatBar();
      tray.setStatus('Pick a topic, then tap <b>Go live</b>.');
    }

    function goLive() {
      const opener = (ctx.daily ? ctx.rand : Math.random)();
      const list = OPENERS[data.pack] || OPENERS.random;
      S = { history: [], heatXP: 0, viewers: 120 + Math.floor(Math.random() * 80), peak: 0, score: 0, words: 0, fillers: 0, reasons: 0, examples: 0, longest: 0, streak: 0, quiet: 0, q: '' };
      S.peak = S.viewers;
      $('[data-start]').hidden = true;
      $('[data-hs]').classList.add('on');
      $('[data-msgs]').innerHTML = '';
      chat('stream is live 🔴', 'bolo_bot', 'sys');
      sfx.start();
      hud();
      ask(list[Math.floor(opener * list.length)], `Welcome to the Hot Seat! I'm ${host().name}.`);
    }

    // live: talking pumps viewers, hearts and chat; silence drains them
    tray.on('live', (e) => {
      if (!S) return;
      const av = $('[data-avatar]');
      av.style.setProperty('--lv', Math.min(1, (e.level || 0) * 4).toFixed(2));
      $('[data-onair]').classList.toggle('hot', !!e.speaking);
      if (e.speaking) {
        S.streak += e.dt; S.quiet = 0;
        const h = heatOf(S.heatXP);
        S.viewers += e.dt * (6 + h * 10) * (1 + Math.min(S.streak, 30) / 10) * (0.6 + Math.random() * 0.8);
        heartTimer += e.dt; chatTimer += e.dt;
        if (heartTimer > 0.45) { heartTimer = 0; hearts(1 + (S.streak > 10 ? 1 : 0)); }
        if (chatTimer > 2.2 - Math.min(1.2, S.streak / 20)) { chatTimer = 0; chat(CHAT_TALK[Math.floor(Math.random() * CHAT_TALK.length)]); }
      } else if (e.turn?.heard) {
        S.streak = 0; S.quiet += e.dt;
        S.viewers = Math.max(40, S.viewers - e.dt * 12);
        if (S.quiet > 3 && S.quiet - e.dt <= 3) chat(CHAT_QUIET[Math.floor(Math.random() * CHAT_QUIET.length)]);
      }
      S.peak = Math.max(S.peak, S.viewers);
      hud();
    });

    tray.onTurn(async ({ text, analysis: a }) => {
      if (!S || !a) return;
      const r = judgeAnswer(text, a);
      S.history.push({ q: S.q, a: text });
      S.score += r.points; S.words += r.words; S.fillers += r.fillers; S.reasons += r.reasons; S.examples += r.examples;
      S.longest = Math.max(S.longest, r.words);
      const before = heatOf(S.heatXP);
      S.heatXP = Math.max(0, Math.min(399, S.heatXP + r.heatGain));
      const after = heatOf(S.heatXP);
      pop(`+${r.points}`);
      hearts(6);
      if (after > before) { sfx.win(); chat(`HEAT UP ${HEATS[after].e} ${HEATS[after].name.toUpperCase()}`, 'bolo_bot', 'sys'); ctx.confetti?.(60); }
      else if (r.points >= 80) sfx.good(); else sfx.tick?.();
      hud();

      $('[data-react]').innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
      $('[data-react]').classList.add('typing');
      tray.setStatus(`<span class="spinner"></span> ${esc(host().name)} is thinking of a follow-up…`);
      tray.hold = true;
      const stats = `${r.words} words, ${r.fillers} fillers, ${r.reasons} reasons, ${r.examples} examples`;
      let next = null;
      try {
        if (!offline) next = await callHost({ mode: 'next', pack: data.pack, host: data.host, heat: after, count: S.history.length, stats, history: S.history.slice(-6) });
      } catch { offline = true; $('[data-note]').textContent = 'Offline host: questions come from the local deck.'; }
      if (!alive || !S) return;
      if (!next?.question) {
        const sp = sparkOf(text);
        next = { react: REACTS[Math.floor(Math.random() * REACTS.length)], question: sp ? FOLLOW[Math.floor(Math.random() * FOLLOW.length)](sp) : (OPENERS[data.pack] || OPENERS.random)[S.history.length % 4], chat: [] };
      }
      (next.chat || []).forEach((m, i) => setTimeout(() => alive && S && chat(m), 250 * i));
      tray.hold = false;
      ask(next.question, next.react);
    });

    async function endEpisode() {
      if (!S) return;
      if (!S.history.length) return startScreen();
      const ep = S; S = null;
      $('[data-hs]').classList.remove('on');
      tray.hold = true;
      tray.setStatus('<span class="spinner"></span> Making your Talk Type card…');
      const sum = { answers: ep.history.length, words: ep.words, fillers: ep.fillers, reasons: ep.reasons, examples: ep.examples };
      let card = null;
      try {
        if (!offline) card = await callHost({ mode: 'final', pack: data.pack, host: data.host, heat: heatOf(ep.heatXP), count: sum.answers, stats: `${sum.words} words in ${sum.answers} answers, ${sum.fillers} fillers, ${sum.reasons} reasons, ${sum.examples} examples`, history: ep.history.slice(-6) });
      } catch { /* local card below */ }
      tray.hold = false;
      tray.setStatus('');
      if (!alive) return;
      card = card?.type ? card : { ...localType(sum), traits: [], bestQuote: '', fix: '', roast: '' };
      const h = heatOf(ep.heatXP);
      data.episodes++;
      data.best = Math.max(data.best, ep.score);
      const prev = data.types[data.types.length - 1];
      data.types.push({ type: card.type, emoji: card.emoji, at: Date.now() });
      data.types = data.types.slice(-10);
      ctx.save();
      const fillPer100 = sum.words ? (sum.fillers / sum.words) * 100 : 0;
      const score100 = clamp100(Math.min(40, sum.answers * 5) + Math.min(30, (sum.words / Math.max(1, sum.answers)) / 2) + h * 8 - fillPer100 * 2);
      const badges = [];
      if (sum.answers >= 10) badges.push('hot-ten');
      if (h >= 3) badges.push('no-filter');
      if (ep.peak >= 10000) badges.push('viral');
      ctx.finish({
        score100, stars: sum.answers >= 10 ? 3 : sum.answers >= 6 ? 2 : sum.answers >= 3 ? 1 : 0,
        big: card.emoji, title: card.type,
        sub: `${esc(card.vibe || '')}${prev && prev.type !== card.type ? ` <span class="faint">(last time: ${esc(prev.emoji)} ${esc(prev.type)})</span>` : ''}`,
        stats: [{ k: 'Answers', v: sum.answers }, { k: 'Words', v: ctx.fmt(sum.words) }, { k: 'Peak viewers', v: compact(ep.peak) }, { k: 'Heat', v: `${HEATS[h].e} ${HEATS[h].name}` }, { k: 'Fillers', v: sum.fillers }, { k: 'Score', v: ctx.fmt(ep.score) }],
        transcriptHTML: [
          card.traits?.length ? `<p><b>Traits:</b> ${card.traits.map(esc).join(' · ')}</p>` : '',
          card.bestQuote ? `<p><b>Best line:</b> “${esc(card.bestQuote)}”</p>` : '',
          card.roast ? `<p><b>${esc(host().name)} says:</b> ${esc(card.roast)}</p>` : '',
          ep.history.map((t, i) => `<p><b>Q${i + 1}. ${esc(t.q)}</b><br>${escapeHtml(t.a)}</p>`).join(''),
        ].join(''),
        showTranscript: true,
        tip: card.fix ? { e: '🎯', title: 'For your next episode', body: esc(card.fix) } : ep.reasons < sum.answers ? { e: '💡', title: 'Add one "because" to every answer', body: 'Say what you think, then why. The host digs deeper and the heat climbs faster.' } : null,
        badges,
        records: { answers: { v: sum.answers, label: 'Most answers in one episode' }, peak: { v: Math.round(ep.peak), label: 'Peak viewers' }, score: { v: ep.score, label: 'Best episode score' } },
        again: () => { ctx.closeResult(); startScreen(); }, againLabel: 'New episode',
        shareTitle: `${card.emoji} I'm "${card.type}" on the Hot Seat`,
        shareLines: [`${sum.answers} answers · peak ${compact(ep.peak)} viewers`, card.bestQuote ? `“${card.bestQuote}”` : `${HEATS[h].e} ${HEATS[h].name} heat`],
      });
    }
    $('[data-end]').addEventListener('click', endEpisode);

    startScreen();
    return () => { alive = false; };
  },
};
