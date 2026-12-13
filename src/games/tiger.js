// Keep Talking or the Tiger Gets You: run while you talk; go quiet and the tiger closes in.
import { findPhrases, lowerWords, repeatedPhrases, markTranscript } from '../engine/text.js';

const TOPICS = [
  ['Convince the tiger not to eat you', ['vegetarian', 'friend', 'bones', 'promise', 'please']],
  ['Explain cricket to an alien', ['bat', 'ball', 'over', 'wicket', 'run']],
  ['Explain how to make Maggi', ['water', 'boil', 'masala', 'minutes', 'noodles']],
  ['Why you should be the next Prime Minister', ['vote', 'promise', 'country', 'change', 'people']],
  ['Describe your best friend', ['funny', 'loyal', 'school', 'trust', 'secret']],
  ['Explain the internet to your Dadi', ['phone', 'message', 'video', 'signal', 'google']],
  ['Plan your dream vacation', ['beach', 'hotel', 'flight', 'mountains', 'budget']],
  ['Why exams should be banned', ['stress', 'marks', 'learning', 'pressure', 'creative']],
  ['Tell the plot of your favourite movie', ['hero', 'villain', 'fight', 'love', 'ending']],
  ['How to survive a Monday', ['coffee', 'alarm', 'meeting', 'sleep', 'weekend']],
  ['Why the tiger should go vegan', ['vegetables', 'healthy', 'animals', 'grass', 'salad']],
  ['Describe a traffic jam in Mumbai', ['honking', 'auto', 'rain', 'signal', 'late']],
  ['Sell your old phone to the tiger', ['camera', 'battery', 'price', 'screen', 'deal']],
  ['What would you do with a time machine?', ['past', 'future', 'dinosaurs', 'history', 'change']],
];
const HI_TOPICS = [
  ['बाघ को समझाओ कि तुम्हें क्यों न खाए', ['दोस्त', 'वादा', 'शाकाहारी', 'dost', 'please']],
  ['अपने स्कूल के दिनों के बारे में बताओ', ['स्कूल', 'दोस्त', 'टीचर', 'school', 'teacher']],
  ['मम्मी के हाथ का खाना कैसा होता है?', ['खाना', 'स्वाद', 'मम्मी', 'khana', 'roti']],
];
const MODES = [
  { id: 'village', name: 'Village', e: '🏡', at: 0, pause: 1.2, desc: 'Tiger starts after 1.2 s of silence' },
  { id: 'jungle', name: 'Jungle', e: '🌴', at: 500, pause: 1.0, rocks: true, desc: '1.0 s, and rocks trip you if you go quiet near them' },
  { id: 'city', name: 'City traffic', e: '🏙️', at: 3000, pause: 0.8, city: true, desc: '0.8 s, autos and cows everywhere' },
  { id: 'topic', name: 'Topic run', e: '🎯', at: 0, pause: 1.2, topicX2: true, desc: 'Topic words give double bonus' },
  { id: 'hinglish', name: 'Hinglish run', e: '🗣️', at: 0, pause: 1.2, hindi: true, desc: 'Any language, topic shown in Hindi' },
];

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx, fmt } = ctx;
    data.lifetime ||= 0;
    let mode = MODES.find((m) => m.id === data.mode && data.lifetime >= m.at) || MODES[0];
    let topic = null;
    el.innerHTML = `
      <div class="row wrap" data-modes style="gap:6px"></div>
      <div class="prompt-card" style="margin-top:12px" data-card></div>
      <div style="position:relative;margin-top:12px">
        <canvas data-cv style="width:100%;height:330px;display:block;border-radius:16px"></canvas>
        <div data-banner class="center hidden" style="position:absolute;inset:0"></div>
      </div>`;
    const cv = el.querySelector('[data-cv]'), g = cv.getContext('2d'), banner = el.querySelector('[data-banner]');
    let W = 0; const H = 330;
    const resize = () => { W = cv.clientWidth; const d = devicePixelRatio || 1; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(cv);

    // run state
    let S = null;
    const reset = () => { S = { phase: 'ready', meters: 0, gap: 100, speed: 0, scroll: 0, silent: 0, run: 0, bestClean: 0, cleanRun: 0, rocks: [], props: [], caughtAtSec: null, startedAt: 0, demo: false }; };
    reset();

    function renderModes() {
      const box = el.querySelector('[data-modes]');
      box.innerHTML = MODES.map((m) => `<button class="lvl ${m.id === mode.id ? 'on' : ''} ${data.lifetime < m.at ? 'locked' : ''}" data-m="${m.id}" type="button" title="${esc(m.desc)}${data.lifetime < m.at ? ` · unlocks at ${m.at} m lifetime` : ''}">${m.e} ${m.name}${data.lifetime < m.at ? ' 🔒' : ''}</button>`).join('') +
        `<span class="faint" style="font-size:12px;margin-left:auto">Lifetime distance: ${fmt(data.lifetime)} m</span>`;
      box.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
        const m = MODES.find((x) => x.id === b.dataset.m);
        if (data.lifetime < m.at || S.phase === 'running') return;
        mode = m; data.mode = m.id; ctx.save(); newRun();
      }));
    }
    function newRun() {
      reset();
      const list = mode.hindi ? HI_TOPICS : TOPICS;
      const r = ctx.daily ? ctx.rand : Math.random;
      topic = list[Math.floor(r() * list.length)];
      el.querySelector('[data-card]').innerHTML = `
        <div class="row spread wrap"><span class="k">${ctx.daily ? "Daily run · same topic for everyone" : `${mode.e} ${mode.name} · ${esc(mode.desc)}`}</span><span class="chip acc">Topic words: +${mode.topicX2 ? 10 : 5} m each</span></div>
        <div class="t">${esc(topic[0])}</div>
        <div class="row wrap" style="margin-top:8px">${topic[1].map((k) => `<span class="chip">${esc(k)}</span>`).join('')}</div>`;
      banner.classList.add('hidden');
      renderModes();
      tray.setLimit(0);
      if (ctx.mic.state === 'denied' || ctx.mic.state === 'error') showMicHelp();
    }
    function showMicHelp() {
      banner.classList.remove('hidden');
      banner.innerHTML = `<div class="card" style="max-width:420px"><b>This game needs the mic meter.</b><p class="muted" style="margin:6px 0 10px">${esc(ctx.mic.error || 'Allow the microphone, then reload.')}</p><button class="btn" data-demo type="button">Watch a 10 s demo</button></div>`;
      banner.querySelector('[data-demo]').addEventListener('click', () => { banner.classList.add('hidden'); S.phase = 'running'; S.demo = true; S.startedAt = performance.now(); });
    }

    // ---------- live input ----------
    let speaking = false, level = 0;
    tray.on('start', () => { if (S.phase !== 'ready') newRun(); S.phase = 'armed'; tray.setStatus('Meter on. Press <b>fn</b> and start talking. The run starts when you speak.'); });
    tray.on('live', (e) => {
      speaking = e.speaking; level = e.level;
      if (S.phase === 'armed' && e.speaking) { S.phase = 'running'; S.startedAt = performance.now(); sfx.start(); }
    });
    tray.on('done', (why) => {
      if (S.phase === 'running' || S.phase === 'armed') endRun(why === 'caught' ? 'caught' : 'stopped');
      // If Kivi text never comes, show distance only.
      clearTimeout(S.noText);
      S.noText = setTimeout(() => { if (S.phase === 'waiting') showResults(null); }, 10500);
    });
    const offState = ctx.mic.on('state', (st) => { if (st === 'denied' || st === 'error') showMicHelp(); });

    function endRun(how) {
      if (S.phase === 'waiting' || S.phase === 'done') return;
      S.how = how;
      S.endSec = (performance.now() - S.startedAt) / 1000;
      S.phase = 'waiting';
      if (how === 'caught') {
        sfx.roar(); ctx.shake(ctx.stage);
        banner.classList.remove('hidden');
        banner.innerHTML = `<div style="text-align:center"><div style="font-size:64px">🐅</div><div class="stamp no" style="font-size:40px">PRESS FN NOW!</div><p style="margin-top:10px;font-weight:700">The tiger got you. Stop Kivi so it can type your panic.</p></div>`;
        if (tray.state === 'live') tray.done('caught');
      } else {
        banner.classList.remove('hidden');
        banner.innerHTML = `<div style="text-align:center"><div class="spinner" style="width:28px;height:28px"></div><p style="margin-top:10px;font-weight:700">Reading back your panic…</p></div>`;
      }
    }

    // ---------- physics + drawing ----------
    let raf = 0, last = performance.now();
    function frame(now) {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (S.phase === 'running') {
        let talk = speaking, lv = level;
        if (S.demo) { const t = (now - S.startedAt) / 1000; talk = (t % 4) < 2.8; lv = 0.55; if (t > 10) { S.phase = 'ready'; S.demo = false; newRun(); } }
        if (talk) {
          const band = Math.max(0, Math.min(1, (Math.min(lv, 0.85) - 0.25) / 0.5));
          S.speed += (4 + band * 2 - S.speed) * Math.min(1, dt * 5);
          S.silent = 0;
          S.gap = Math.min(100, S.gap + 4 * dt);
          S.cleanRun += dt;
        } else {
          S.silent += dt;
          if (S.silent > 0.5) S.speed = Math.max(0, S.speed - 6 * dt);
          if (S.silent > mode.pause) S.gap -= 26 * dt;
          if (S.silent > 1) { S.bestClean = Math.max(S.bestClean, S.cleanRun); S.cleanRun = 0; }
        }
        S.meters += S.speed * dt;
        S.scroll += S.speed * dt * 40;
        if (mode.rocks && Math.floor(S.meters / 60) > S.rocks.length) S.rocks.push(S.scroll + W * 0.5);
        if (mode.city && Math.random() < dt * 0.5) S.props.push({ x: W + 30, e: Math.random() < 0.5 ? '🛺' : '🐄', v: 60 + Math.random() * 80 });
        const rx = W * 0.62;
        for (const rock of S.rocks) { const sx = rock - S.scroll; if (sx > rx - 8 && sx < rx + 8 && !talk && !S.demo) { S.gap = 0; S.tripped = true; } }
        if (S.gap <= 0 && !S.demo) { S.gap = 0; S.bestClean = Math.max(S.bestClean, S.cleanRun); S.caughtWords = Math.round(((now - S.startedAt) / 1000) * 2.3); endRun('caught'); }
      }
      S.props.forEach((p) => (p.x -= (p.v + S.speed * 40) * dt));
      S.props = S.props.filter((p) => p.x > -40);
      draw(now);
      raf = requestAnimationFrame(frame);
    }
    function draw(now) {
      const t = now / 1000, dark = document.documentElement.dataset.theme === 'dark';
      const sky = g.createLinearGradient(0, 0, 0, H);
      const pal = mode.id === 'jungle' ? (dark ? ['#13261b', '#1f3a24'] : ['#bfe3b4', '#e4f3d9']) : mode.city ? (dark ? ['#1c1f2b', '#2a2e3a'] : ['#d9dfea', '#f1f1ee']) : dark ? ['#2a2117', '#33291c'] : ['#ffe6bf', '#fff4e0'];
      sky.addColorStop(0, pal[0]); sky.addColorStop(1, pal[1]);
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      // parallax hills / buildings
      g.fillStyle = dark ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.06)';
      for (let i = -1; i < 6; i++) {
        const x = ((i * 220 - (S.scroll * 0.3) % 220) + 220) % (W + 220) - 110;
        if (mode.city) g.fillRect(x, 120, 90, 140); else { g.beginPath(); g.ellipse(x, 250, 140, 90, 0, Math.PI, 0); g.fill(); }
      }
      // ground
      const gy = 250;
      g.fillStyle = mode.city ? (dark ? '#2f3036' : '#9a9ca3') : dark ? '#3a3326' : '#d1b27a';
      g.fillRect(0, gy, W, H - gy);
      g.fillStyle = 'rgba(255,255,255,.35)';
      for (let x = -((S.scroll) % 60); x < W; x += 60) g.fillRect(x, gy + 30, 30, 4);
      g.textAlign = 'center'; g.textBaseline = 'bottom';
      // rocks + props
      g.font = '30px serif';
      for (const rock of S.rocks) { const sx = rock - S.scroll; if (sx > -30 && sx < W + 30) g.fillText('🪨', sx, gy + 6); }
      for (const p of S.props) g.fillText(p.e, p.x, gy + 26);
      // runner
      const rx = W * 0.62, bob = S.speed > 0.5 ? Math.abs(Math.sin(t * 14)) * 6 : 0;
      g.save(); g.translate(rx, gy - bob);
      g.fillStyle = '#7aa2f7'; g.beginPath(); g.ellipse(0, -18, 13, 17, 0, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(3, -23, 4, 0, 7); g.arc(10, -23, 4, 0, 7); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(5, -23, 1.8, 0, 7); g.arc(12, -23, 1.8, 0, 7); g.fill();
      g.strokeStyle = '#4f74c9'; g.lineWidth = 3; g.lineCap = 'round';
      const l = S.speed > 0.5 ? Math.sin(t * 14) * 7 : 0;
      g.beginPath(); g.moveTo(-5, -3); g.lineTo(-5 - l, 6); g.moveTo(5, -3); g.lineTo(5 + l, 6); g.stroke();
      if (S.phase === 'running' && S.silent > mode.pause * 0.6) { g.font = '18px serif'; g.fillText('💦', -16, -34); }
      g.restore();
      // tiger (flip to face right)
      const tx = rx - 40 - (Math.max(0, S.gap) / 100) * (W * 0.5);
      g.save(); g.translate(tx, gy + 4); g.scale(-1, 1); g.font = '56px serif'; g.fillText('🐅', 0, 0); g.restore();
      // HUD
      g.textAlign = 'left'; g.textBaseline = 'top';
      g.fillStyle = dark ? '#f3f0e8' : '#1c1a15'; g.font = '800 28px -apple-system, sans-serif';
      g.fillText(`${Math.round(S.meters)} m`, 16, 14);
      g.font = '600 12px -apple-system, sans-serif'; g.fillStyle = dark ? '#aaa59b' : '#5f5b52';
      g.fillText(S.phase === 'ready' ? 'Tap the mic to begin' : S.phase === 'armed' ? 'Start talking…' : S.phase === 'running' ? (speaking ? 'Running!' : 'Keep talking!') : '', 16, 48);
      const bw = Math.min(260, W * 0.4), bx = W - bw - 16;
      g.fillStyle = dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.1)'; g.fillRect(bx, 18, bw, 10);
      g.fillStyle = S.gap > 50 ? '#6fcf8e' : S.gap > 25 ? '#f2c14e' : '#f07a6a'; g.fillRect(bx, 18, (bw * Math.max(0, S.gap)) / 100, 10);
      g.fillStyle = dark ? '#aaa59b' : '#5f5b52'; g.fillText('Tiger distance', bx, 34);
    }
    raf = requestAnimationFrame(frame);

    // ---------- reveal ----------
    tray.onTurn(async ({ text, mic, analysis }) => {
      clearTimeout(S.noText);
      if (S.phase === 'running' || S.phase === 'armed') endRun('stopped');
      await ctx.sleep(1000);
      showResults({ text, mic, analysis });
    });

    function showResults(turn) {
      S.phase = 'done';
      banner.classList.add('hidden');
      const a = turn?.analysis;
      const n = a?.wordCount || 0;
      const secs = turn?.mic?.seconds || S.endSec || 0;
      const plausible = !(n && secs > 2 && n / secs > 5);
      const kw = a ? findPhrases(a.text, topic[1]).length : 0;
      const fills = a ? a.fillers.count + a.hedges.count : 0;
      const wordsForBonus = S.how === 'caught' && S.caughtWords ? Math.min(n, S.caughtWords) : n;
      const dist = Math.max(0, Math.round(S.meters + wordsForBonus * 2 + kw * (mode.topicX2 ? 10 : 5) - fills * 3));
      const clean = Math.round(Math.max(S.bestClean, S.cleanRun));
      const badges = [];
      if (plausible) {
        data.lifetime += dist; ctx.save();
        if (dist >= 500) badges.push('escaped');
        if (n >= 300) badges.push('motor-mouth');
        if (clean >= 60) badges.push('zen');
      }
      const reps = a ? repeatedPhrases(lowerWords(a.text), 2).map(([p]) => p) : [];
      let html = a ? markTranscript(a.text) : '';
      for (const p of reps.slice(0, 4)) html = html.replace(new RegExp(`(${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<span class="rp">$1</span>');
      ctx.finish({
        score100: Math.min(100, Math.round(dist / 4)),
        stars: dist >= 400 ? 3 : dist >= 200 ? 2 : dist >= 80 ? 1 : 0,
        title: !plausible ? 'Run not counted' : S.how === 'caught' ? (S.tripped ? 'You tripped on a rock!' : 'The tiger got you!') : 'You escaped!',
        sub: !plausible ? 'That was more than 5 words a second. Typed text does not count.' : `${esc(topic[0])}`,
        big: `${fmt(dist)} m`,
        stats: [
          { k: 'Ran', v: `${Math.round(S.meters)} m` }, { k: 'Word bonus', v: `+${wordsForBonus * 2} m` },
          { k: 'Topic words', v: `${kw} (+${kw * (mode.topicX2 ? 10 : 5)} m)` }, { k: 'Filler cost', v: `−${fills * 3} m` },
          { k: 'Longest clean run', v: `${clean} s` }, turn?.mic ? { k: 'Longest pause', v: `${turn.mic.longestPause} s` } : null,
        ].filter(Boolean),
        analysis: a,
        body: a ? `<div class="card" style="margin-top:8px;background:#f6f0de;color:#2b2410;font-family:Georgia,serif"><div style="text-align:center;font-weight:800;font-size:22px;border-bottom:2px solid #2b2410;padding-bottom:6px">THE DAILY PANIC</div><div style="text-align:center;font-style:italic;margin:6px 0 10px">“What you said while running from a tiger”</div><div class="tx" style="color:#2b2410">${html}</div></div>` : '<p class="muted">Kivi did not send the transcript in time, so this run shows distance only.</p>',
        hideTranscript: true,
        badges, manual: !plausible,
        records: plausible ? { longestRun: { v: dist, label: 'Longest run', unit: 'm' }, cleanRun: { v: clean, label: 'Longest run without a 1 s pause', unit: 's' }, mostWords: { v: n, label: 'Most words in one run', unit: 'words' } } : {},
        again: () => newRun(),
        againLabel: 'Run again',
        shareTitle: S.how === 'caught' ? 'The tiger got me' : 'I escaped the tiger',
        shareLines: [topic[0], `${n} words · ${fills} fillers`],
      });
    }

    newRun();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); clearTimeout(S.noText); offState(); };
  },
};
