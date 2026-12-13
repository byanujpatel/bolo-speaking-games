// Word Bridge: every word Kivi pastes becomes a plank. Fillers are rotten planks that snap.
import { words as tokenize, norm, findPhrases, isRare } from '../engine/text.js';
import { FILLERS, HEDGES, STOP } from '../engine/wordlists.js';

export const PROMPTS = [
  ['Explain why your phone battery dies by 3 PM', ['charger', 'brightness', 'apps']], ['Defend your favourite street food', ['spicy', 'crispy', 'chutney']],
  ['Describe your worst train journey', ['platform', 'delay', 'crowd']], ['Why Monday should be a holiday', ['sleep', 'weekend', 'productive']],
  ['Convince your friend to wake up at 5 AM', ['sunrise', 'exercise', 'energy']], ['Explain how to make the perfect chai', ['ginger', 'boil', 'sugar']],
  ['Describe your dream house', ['balcony', 'garden', 'kitchen']], ['Why cricket is better than football (or not)', ['stadium', 'wicket', 'strategy']],
  ['Tell the story of your first day at college', ['nervous', 'canteen', 'friends']], ['Explain why you are always late', ['traffic', 'alarm', 'shortcut']],
  ['Describe the best wedding you attended', ['dance', 'food', 'baraat']], ['Sell a broken umbrella', ['unique', 'vintage', 'discount']],
  ['What would you do with ₹1 crore?', ['invest', 'travel', 'family']], ['Explain the rules of your favourite game', ['points', 'turn', 'winner']],
  ['Describe your city to a tourist', ['famous', 'market', 'monument']], ['Why mangoes are the king of fruits', ['sweet', 'summer', 'alphonso']],
  ['Plan a surprise birthday party', ['cake', 'secret', 'decorations']], ['Describe a teacher you will never forget', ['strict', 'kind', 'lesson']],
  ['Explain how the internet works to a kid', ['signal', 'server', 'message']], ['Your opinion on online classes', ['flexible', 'distraction', 'screen']],
  ['Describe a festival you love', ['lights', 'sweets', 'family']], ['Why everyone should learn to cook', ['healthy', 'money', 'skill']],
  ['The funniest thing that happened to you this year', ['laugh', 'embarrassing', 'friends']], ['Convince your parents to get a dog', ['loyal', 'walk', 'responsibility']],
  ['Describe your morning routine', ['alarm', 'breakfast', 'shower']], ['What makes a good friend?', ['trust', 'honest', 'support']],
  ['Describe the view from your window', ['sky', 'trees', 'noise']], ['Explain why you deserve a holiday', ['tired', 'deadline', 'beach']],
  ['Plan a 3-day trip to the mountains', ['trek', 'cold', 'campfire']], ['Should homework be banned?', ['practice', 'stress', 'time']],
  ['Describe your favourite movie without naming it', ['hero', 'villain', 'ending']], ['Why you love (or hate) the rain', ['puddles', 'umbrella', 'monsoon']],
  ['Explain how to cross a busy Indian road', ['traffic', 'signal', 'careful']], ['Describe the perfect Sunday', ['lazy', 'brunch', 'nap']],
  ['What superpower would you pick, and why?', ['invisible', 'fly', 'power']], ['Talk about a skill you want to learn', ['practice', 'guitar', 'patience']],
  ['Describe the smell of your favourite place', ['fresh', 'spices', 'memories']], ['Explain why your room is messy', ['clothes', 'busy', 'organised']],
  ['Convince the class to plant more trees', ['oxygen', 'shade', 'future']], ['Describe your phone to someone from 1990', ['camera', 'screen', 'internet']],
];
const GOALS = [['chai stall', '☕'], ['cricket ground', '🏏'], ['home', '🏠'], ['school', '🏫'], ['beach', '🏖️'], ['cinema', '🎬'], ['market', '🛒'], ['temple', '🛕']];
const BANNED = ['very', 'really', 'just', 'thing', 'good', 'nice', 'so', 'also'];
const GAPS = [20, 28, 36, 44, 52, 60, 68, 76, 84, 92, 106, 120];
const SKINS = [
  { id: 'wood', name: 'Wood', at: 0, wood: ['#b07a46', '#9a6636'], rope: '#7a5530' },
  { id: 'bamboo', name: 'Bamboo', at: 1000, wood: ['#c6b25a', '#a8953f'], rope: '#6f7a33' },
  { id: 'steel', name: 'Steel', at: 5000, wood: ['#8e9aa6', '#76828f'], rope: '#4a5561' },
  { id: 'truss', name: 'Howrah truss', at: 20000, wood: ['#9aa7b4', '#6e7c8a'], rope: '#c7b26a' },
];
const TYPE = {
  wood: { v: 1, label: 'Wood', c: null }, stone: { v: 2, label: 'Stone', c: '#9a9a95' }, gold: { v: 3, label: 'Gold', c: '#e3c45a' },
  cracked: { v: 0.5, label: 'Cracked', c: '#8a6a4a' }, rotten: { v: 0, label: 'Rotten', c: '#7c9a3c' },
};

// Turn text into planks. Pure: same text + level = same bridge.
export function buildPlanks(text, { gold = [], banned = null } = {}) {
  const src = String(text);
  const bad = findPhrases(src, [...FILLERS, ...HEDGES, ...(banned ? [banned] : [])]);
  const toks = [];
  const re = /[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu;
  let m;
  while ((m = re.exec(src))) toks.push({ w: m[0], start: m.index, end: m.index + m[0].length });
  const goldSet = new Set(gold.map((g) => g.toLowerCase()));
  const counts = {};
  const planks = [];
  let bi = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    while (bi < bad.length && bad[bi].end <= t.start) bi++;
    const b = bad[bi];
    if (b && t.start >= b.start && t.start < b.end) {
      let j = i;
      while (j + 1 < toks.length && toks[j + 1].start < b.end) j++;
      planks.push({ word: src.slice(b.start, b.end), type: 'rotten', v: 0, banned: banned && b.key === banned.toLowerCase() });
      i = j; bi++;
      continue;
    }
    const w = norm(t.w);
    counts[w] = (counts[w] || 0) + 1;
    let type = 'wood';
    if (goldSet.has(w) || goldSet.has(w.replace(/s$/, '')) || goldSet.has(w.replace(/es$/, ''))) type = 'gold';
    else if (!STOP.has(w) && counts[w] >= 3) type = 'cracked';
    else if (isRare(w) || [...w].length >= 8) type = 'stone';
    planks.push({ word: t.w, type, v: TYPE[type].v });
  }
  return planks;
}

export function judge(planks, gap) {
  const length = planks.reduce((a, p) => a + p.v, 0);
  let holesInRow = 0, fallAt = -1, run = 0;
  for (let i = 0; i < planks.length; i++) {
    if (planks[i].type === 'rotten') { run++; if (run >= 2 && fallAt < 0) fallAt = i; } else run = 0;
    holesInRow = Math.max(holesInRow, run);
  }
  // only holes that sit inside the gap matter
  let acc = 0, endIdx = planks.length - 1;
  for (let i = 0; i < planks.length; i++) { acc += planks[i].v; if (acc >= gap) { endIdx = i; break; } }
  if (fallAt > endIdx) fallAt = -1;
  const rotten = planks.filter((p) => p.type === 'rotten').length;
  const rich = planks.filter((p) => p.type === 'stone' || p.type === 'gold').length;
  const crossed = length >= gap && fallAt < 0;
  const richPct = planks.length ? rich / planks.length : 0;
  const stars = crossed ? 1 + (rotten <= 1 ? 1 : 0) + (rotten <= 1 && richPct >= 0.2 ? 1 : 0) : 0;
  return { length, crossed, fallAt, rotten, rich, richPct, stars, stone: planks.filter((p) => p.type === 'stone').length };
}

export default {
  mount(ctx) {
    const { el, tray, data, rand, sfx, esc } = ctx;
    data.stars ||= {}; data.unlocked ||= 1; data.planks ||= 0; data.noRot ||= 0;
    let level = ctx.daily ? 0 : Math.min(data.unlocked, 12);
    let endless = 0;
    let card = null;
    const skin = () => SKINS.filter((s) => data.planks >= s.at).find((s) => s.id === data.skin) || SKINS[0];

    el.innerHTML = `
      <div class="row spread wrap" style="gap:12px" data-top></div>
      <div class="prompt-card" style="margin-top:14px" data-card></div>
      <canvas data-cv style="width:100%;height:360px;display:block;margin-top:14px;border-radius:16px"></canvas>
      <div class="row wrap faint" style="font-size:12px;margin-top:8px;gap:14px">
        <span>🟫 wood = 1</span><span>⬜ stone (rare or 8+ letters) = 2</span><span>🟨 gold word = 3</span><span>🪵 cracked (3rd repeat) = ½</span><span>🟩 rotten (filler, hedge, banned) = hole</span>
      </div>`;
    const cv = el.querySelector('[data-cv]'), g = cv.getContext('2d');
    let W = 0, H = 360;
    const resize = () => { W = cv.clientWidth; const d = devicePixelRatio || 1; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); };
    resize();
    const ro = new ResizeObserver(() => { resize(); draw(); });
    ro.observe(cv);

    // scene state
    let planks = [], placed = 0, pile = 0, walker = null, snapped = new Set(), falling = [], tide = 0, splash = 0, t0 = performance.now();

    function pickCard() {
      const r = ctx.daily ? ctx.rand : rand;
      const [p, gold] = PROMPTS[Math.floor(r() * PROMPTS.length)];
      const goal = GOALS[Math.floor(r() * GOALS.length)];
      const lv = level || 99;
      const gap = level ? GAPS[level - 1] : ctx.daily ? 60 : 120 + endless * 10;
      const twistGold = lv >= 4 || (level === 0 && r() < 0.6);
      const twistBan = (lv >= 7 && lv <= 9) || (level === 0 && r() < 0.4) || lv >= 10 && r() < 0.3;
      const tideOn = (lv >= 10 && lv <= 12) || (level === 0 && !ctx.daily && r() < 0.25);
      card = { prompt: p, gold: twistGold ? gold : [], banned: twistBan ? BANNED[Math.floor(r() * BANNED.length)] : null, goal, gap, tide: tideOn };
    }

    function renderTop() {
      const top = el.querySelector('[data-top]');
      top.innerHTML = '';
      const bar = ctx.levelBar({ count: 13, unlocked: Math.min(13, data.unlocked + (data.unlocked >= 12 ? 1 : 0)), current: level || 13, starsOf: (i) => data.stars[i] || 0, labelOf: (i) => (i === 13 ? '∞' : i), onPick: (i) => { level = i === 13 ? 0 : i; endless = 0; newRound(); } });
      top.append(bar);
      const skins = SKINS.map((s) => `<option value="${s.id}" ${data.planks < s.at ? 'disabled' : ''} ${skin().id === s.id ? 'selected' : ''}>${s.name}${data.planks < s.at ? ` (${s.at.toLocaleString()} planks)` : ''}</option>`).join('');
      top.insertAdjacentHTML('beforeend', `<label class="row faint" style="font-size:12px">Skin <select data-skin style="padding:6px;border-radius:8px;background:var(--card-2);border:1px solid var(--line-2)">${skins}</select> · ${data.planks.toLocaleString()} planks laid</label>`);
      top.querySelector('[data-skin]').addEventListener('change', (e) => { data.skin = e.target.value; ctx.save(); draw(); });
    }

    function renderCard() {
      const c = card;
      el.querySelector('[data-card]').innerHTML = `
        <div class="row spread wrap"><span class="k">${ctx.daily ? "Today's challenge" : level ? `Level ${level}` : `Endless · crossing ${endless + 1}`} · talk about</span><span class="chip acc">Need ${c.gap} planks to reach the ${c.goal[0]} ${c.goal[1]}</span></div>
        <div class="t">${esc(c.prompt)}</div>
        <div class="row wrap" style="margin-top:10px">
          ${c.gold.length ? `<span class="faint" style="font-size:13px">Gold words (3 each):</span>${c.gold.map((w) => `<span class="chip" style="background:#e3c45a33;color:#e3c45a">${esc(w)}</span>`).join('')}` : ''}
          ${c.banned ? `<span class="chip bad">🐜 Termites: “${esc(c.banned)}” rots a plank</span>` : ''}
          ${c.tide ? '<span class="chip" style="color:#7aa2f7">🌊 Rising tide: start within 5 s, talk 45 s</span>' : ''}
        </div>`;
    }

    function newRound() {
      pickCard();
      planks = []; placed = 0; pile = 0; walker = null; snapped = new Set(); falling = []; tide = 0; splash = 0;
      renderTop(); renderCard(); draw();
      tray.setStatus('Tap the mic, press <b>fn</b> and talk about the card. Every word is a plank.');
    }

    // ---------- drawing ----------
    const cliffW = () => Math.max(70, Math.min(120, W * 0.12));
    function draw(now = performance.now()) {
      const t = (now - t0) / 1000;
      const css = getComputedStyle(document.documentElement);
      const dark = document.documentElement.dataset.theme === 'dark';
      g.clearRect(0, 0, W, H);
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, dark ? '#1d2433' : '#cfe4f7'); sky.addColorStop(1, dark ? '#202a24' : '#eef3e6');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      // river
      const riverY = H - 70 - tide;
      g.fillStyle = dark ? '#1f4e6e' : '#6fb2df';
      g.beginPath(); g.moveTo(0, riverY);
      for (let x = 0; x <= W; x += 10) g.lineTo(x, riverY + Math.sin(x / 30 + t * 2) * 4);
      g.lineTo(W, H); g.lineTo(0, H); g.fill();
      // cliffs
      const cw = cliffW(), deckY = 150;
      g.fillStyle = dark ? '#3b3a33' : '#8d7a5a';
      g.fillRect(0, deckY, cw, H); g.fillRect(W - cw, deckY, cw, H);
      g.fillStyle = dark ? '#4f6b3b' : '#7cab4f';
      g.fillRect(0, deckY - 8, cw, 12); g.fillRect(W - cw, deckY - 8, cw, 12);
      g.font = '40px serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.fillText(card?.goal[1] || '☕', W - cw / 2, deckY - 8);
      const sk = skin();
      // ropes
      const x0 = cw, x1 = W - cw, span = x1 - x0;
      const sag = (x) => Math.sin(((x - x0) / span) * Math.PI) * 14;
      g.strokeStyle = sk.rope; g.lineWidth = 3;
      g.beginPath(); for (let x = x0; x <= x1; x += 8) g.lineTo(x, deckY - 44 + sag(x)); g.stroke();
      g.beginPath(); g.moveTo(x0, deckY - 44); g.lineTo(x0, deckY); g.moveTo(x1, deckY - 44); g.lineTo(x1, deckY); g.stroke();
      // planks
      const total = Math.max(card?.gap || 1, planks.reduce((a, p) => a + Math.max(p.v, 0.5), 0));
      let x = x0;
      planks.forEach((p, i) => {
        const w = (span * Math.max(p.v, 0.5)) / total;
        p.x = x; p.w = w;
        x += w;
        if (i >= placed || snapped.has(i)) return;
        const y = deckY + sag(x - w / 2) + (p.type === 'rotten' ? 6 : 0);
        const col = p.type === 'wood' ? sk.wood[i % 2] : TYPE[p.type].c;
        g.fillStyle = col;
        g.fillRect(p.x + 0.5, y - 2, Math.max(1, w - 1), 46);
        if (p.type === 'gold') { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(p.x + 1, y, Math.max(1, w - 2) / 3, 42); }
        if (p.type === 'cracked' || p.type === 'rotten') { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x + w / 2, y); g.lineTo(p.x + w * 0.3, y + 20); g.lineTo(p.x + w * 0.7, y + 40); g.stroke(); }
        if (w >= 9) {
          g.save(); g.translate(p.x + w / 2, y + 22); g.rotate(-Math.PI / 2);
          g.fillStyle = p.type === 'gold' ? '#3b2a00' : 'rgba(255,255,255,.92)';
          g.font = `600 ${Math.min(11, w * 0.8)}px -apple-system, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText(p.word.slice(0, 10), 0, 0); g.restore();
        }
      });
      // falling planks
      falling.forEach((f) => { g.fillStyle = TYPE.rotten.c; g.save(); g.translate(f.x, f.y); g.rotate(f.r); g.fillRect(-f.w / 2, -20, f.w, 40); g.restore(); });
      // live pile on the near cliff
      const shown = Math.min(60, pile - placed);
      for (let i = 0; i < shown; i++) { g.fillStyle = sk.wood[i % 2]; g.fillRect(8 + (i % 6) * 10, deckY - 14 - Math.floor(i / 6) * 7, 9, 6); }
      if (pile > 60 && placed === 0) { g.fillStyle = css.getPropertyValue('--text'); g.font = '600 12px sans-serif'; g.textAlign = 'left'; g.fillText(`~${pile}`, 8, deckY - 90); }
      // walker
      const wx = walker ? walker.x : 30, wy = walker ? walker.y : deckY - 8;
      drawBuddy(wx, wy, t, walker?.state);
      if (splash > 0) { g.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(splash.x + Math.cos(i) * splash.r, riverY - Math.abs(Math.sin(i * 1.7)) * splash.r, 4, 0, 7); g.fill(); } }
    }
    function drawBuddy(x, y, t, state) {
      const bob = state === 'walk' ? Math.abs(Math.sin(t * 12)) * 3 : 0;
      g.save(); g.translate(x, y - bob);
      g.fillStyle = '#f09a54'; g.beginPath(); g.ellipse(0, -16, 12, 15, 0, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(-4, -20, 3.5, 0, 7); g.arc(5, -20, 3.5, 0, 7); g.fill();
      g.fillStyle = '#222'; g.beginPath(); g.arc(-3, -20, 1.6, 0, 7); g.arc(6, -20, 1.6, 0, 7); g.fill();
      g.strokeStyle = '#c56a2c'; g.lineWidth = 3; g.lineCap = 'round';
      const l = state === 'walk' ? Math.sin(t * 12) * 5 : 0;
      g.beginPath(); g.moveTo(-5, -3); g.lineTo(-5 - l, 6); g.moveTo(5, -3); g.lineTo(5 + l, 6); g.stroke();
      if (state === 'fall') { g.font = '16px serif'; g.fillText('😱', -8, -36); }
      g.restore();
    }

    let raf = 0;
    const loop = (now) => {
      falling.forEach((f) => { f.vy += 0.5; f.y += f.vy; f.r += 0.05; });
      falling = falling.filter((f) => f.y < H + 40);
      if (splash) { splash.r += 2; if (splash.r > 50) splash = 0; }
      draw(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    // ---------- live preview + tide ----------
    let startAt = 0, firstSpeech = null;
    tray.on('start', () => { startAt = performance.now(); firstSpeech = null; pile = 0; });
    tray.on('live', (e) => {
      if (e.speaking && firstSpeech == null) firstSpeech = performance.now();
      pile = Math.round((e.turn?.seconds || 0) * 2.3);
      if (card?.tide && firstSpeech == null && performance.now() - startAt > 5000) tide = Math.min(90, tide + 0.6);
    });

    const sleep = ctx.sleep;
    tray.onTurn(async ({ text, mic, analysis }) => {
      planks = buildPlanks(text, { gold: card.gold, banned: card.banned });
      if (!planks.length) { tray.setStatus('🤷 No words arrived. Press fn and talk, no penalty.'); return; }
      const j = judge(planks, card.gap);
      let tideFail = null;
      if (card.tide) {
        const late = firstSpeech == null || firstSpeech - startAt > 5000;
        if (!mic) tideFail = 'The tide level needs the mic meter. Tap the mic before you talk.';
        else if (late) tideFail = 'You started after 5 seconds. The tide flooded the cliff.';
        else if (mic.seconds < 45) tideFail = `You talked ${Math.round(mic.seconds)} s. The tide needs 45 s.`;
      }
      const crossed = j.crossed && !tideFail;
      // build animation: one plank per word, 40 ms apart
      pile = Math.max(pile, planks.length);
      for (placed = 0; placed < planks.length; placed++) { if (placed % 2 === 0) sfx.plank(placed); await sleep(planks.length > 120 ? 15 : 40); }
      placed = planks.length;
      // walk
      const cw = cliffW(), deckY = 150;
      walker = { x: 30, y: deckY - 8, state: 'walk' };
      let fell = false;
      let holeRun = 0;
      for (let i = 0; i < planks.length; i++) {
        const p = planks[i];
        if (p.x > W - cw) break;
        const target = p.x + p.w / 2;
        while (walker.x < target) { walker.x += Math.max(2, p.w / 4); await sleep(16); }
        if (p.type === 'rotten') {
          snapped.add(i); falling.push({ x: target, y: deckY + 20, w: p.w, vy: 0, r: 0 }); sfx.snap(); ctx.shake(ctx.stage);
          holeRun++;
          if (holeRun >= 2) { fell = true; break; }
          walker.y = deckY - 26; await sleep(120); walker.y = deckY - 8;
        } else holeRun = 0;
      }
      if (!fell && crossed) { while (walker.x < W - cw / 2 - 30) { walker.x += 4; await sleep(16); } walker.state = 'idle'; }
      else {
        if (!fell) { while (walker.x < W - cw - 4 && walker.x < (planks[planks.length - 1]?.x || 0) + (planks[planks.length - 1]?.w || 0)) { walker.x += 4; await sleep(16); } }
        walker.state = 'fall';
        for (let k = 0; k < 30; k++) { walker.y += 6; await sleep(16); }
        splash = { x: walker.x, r: 4 }; sfx.splash(); walker = null;
      }
      // save progress
      data.planks += planks.length;
      data.noRot = j.rotten === 0 ? data.noRot + 1 : 0;
      const badges = [];
      if (planks.length >= 20 && j.stone / planks.length >= 0.5) badges.push('stonemason');
      if (data.noRot >= 10) badges.push('no-rot');
      if (level && crossed) {
        data.stars[level] = Math.max(data.stars[level] || 0, j.stars);
        if (level === data.unlocked && level < 12) data.unlocked++;
        if (level === 12) data.unlocked = 12;
        if (Array.from({ length: 12 }, (_, i) => data.stars[i + 1] || 0).every((s) => s === 3)) badges.push('architect');
      }
      if (!level && crossed && !ctx.daily) { data.endlessBest = Math.max(data.endlessBest || 0, endless + 1); }
      ctx.save();
      const extra = Math.max(0, j.length - card.gap);
      const funny = j.fallAt >= 0 ? `Two rotten planks in a row: “${planks[j.fallAt - 1].word}”, “${planks[j.fallAt].word}”. Splash!` : tideFail || (j.length < card.gap ? `Your bridge was ${Math.round(j.length)} of ${card.gap} planks. Say more!` : '');
      const firstFiller = planks.find((p) => p.type === 'rotten');
      ctx.finish({
        score100: crossed ? 60 + (j.stars - 1) * 20 : Math.round(Math.min(1, j.length / card.gap) * 50),
        stars: crossed ? j.stars : 0,
        title: crossed ? `You reached the ${card.goal[0]}!` : firstFiller ? `${firstFiller.word[0].toUpperCase() + firstFiller.word.slice(1)}, you sank` : 'Splash!',
        sub: crossed ? (extra ? `Distance bonus: +${Math.round(extra)} planks past the cliff.` : 'Bridge complete.') : funny,
        big: `${Math.round(j.length)}<small style="font-size:20px;color:var(--text-3)">/${card.gap}</small>`,
        stats: [
          { k: 'Planks', v: planks.length }, { k: 'Stone + gold', v: `${Math.round(j.richPct * 100)}%` }, { k: 'Rotten', v: j.rotten },
        ],
        analysis, badges, win: crossed,
        records: { longestBridge: { v: Math.round(j.length), label: 'Longest bridge', unit: 'planks' }, mostStone: { v: j.stone, label: 'Most stone planks in a turn', unit: 'planks' }, ...(level === 0 && !ctx.daily && crossed ? { endless: { v: endless + 1, label: 'Endless crossings', unit: 'crossings' } } : {}) },
        next: crossed ? () => { if (level && level < 12) level++; else if (!level) endless++; newRound(); } : null,
        nextLabel: level ? (level < 12 ? `Level ${level + 1} →` : 'Try endless →') : 'Next crossing →',
        again: () => { planks = []; placed = 0; walker = null; snapped = new Set(); tide = 0; draw(); renderCard(); },
        againLabel: crossed ? 'Replay level' : 'Retry same prompt',
        shareLines: [card.prompt, `${planks.length} planks · ${j.rotten} rotten`],
      });
      if (!crossed && !level) endless = 0;
    });

    newRound();
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  },
};
