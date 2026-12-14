// Talk City: keep talking and a city rises live. The mic builds it; Kivi's text decides how it shines.
import { rng } from '../engine/rng.js';
import { repeatedPhrases } from '../engine/text.js';
import { dayKey } from '../engine/rng.js';
import { comboOf, EVENTS, planEvents, vipHit, ghostDelta, nextStreak, streakNow, dailyGoalIndex, updateQuests, questView, addTop, nearMiss, MONSOON_BONUS, VIP_BONUS } from './talk-city-meta.js';

export const GOALS = [
  { sec: 60, name: '1 min', label: 'Village', slots: 5 },
  { sec: 180, name: '3 min', label: 'City', slots: 9 },
  { sec: 300, name: '5 min', label: 'Skyline', slots: 12 },
];
export const MILESTONES = [{ sec: 60, e: '🏘️', name: 'Village' }, { sec: 120, e: '🏡', name: 'Town' }, { sec: 180, e: '🏙️', name: 'City' }, { sec: 300, e: '🌃', name: 'Skyline' }];
export const FLOOR_SEC = 1.2;   // seconds of speech per floor
export const STALL_S = 2;       // crane stops
export const DROP_S = 5;        // top floor falls
const TOPICS = ['Your city 10 years from now', 'The best meal of your life', 'A teacher you will never forget', 'What you would do with one free year', 'Your morning, minute by minute', 'A place that feels like home', 'The funniest thing that happened this month', 'A skill you want to learn and why', 'Your favourite festival, from start to end', 'A movie you could watch again and again', 'If you ran your city for a day', 'The best advice you ever got', 'A trip that went wrong', 'Your dream house, room by room', 'What makes a good friend', 'A day without your phone'];

// Pure scoring. talkSec = seconds of actual speech.
export function cityScore({ talkSec, goal, pauses = 0, drops = 0, a, bonus = 0, extra = 0 }) {
  const floors = Math.floor(talkSec / FLOOR_SEC) + extra;
  const mins = Math.max(talkSec / 60, 0.25);
  const flow = 1 + 0.5 * Math.max(0, Math.min(1, 1 - pauses / mins / 6)) - Math.min(0.3, drops * 0.05);
  let quality = 1;
  const notes = [];
  const per100 = a.wordCount ? (a.fillers.count / a.wordCount) * 100 : 0;
  if (per100 < 1) { quality += 0.1; notes.push(['+', 'Almost no fillers: windows glow gold']); } else if (per100 > 4) { quality -= 0.1; notes.push(['−', `${a.fillers.count} fillers cracked the walls`]); }
  if (a.coherence != null) { if (a.coherence >= 70) { quality += 0.1; notes.push(['+', 'Linked ideas built roads between buildings']); } else if (a.coherence < 40) { quality -= 0.1; notes.push(['−', 'Ideas jumped around: no roads between buildings']); } }
  if (a.uniqueRate >= 60) { quality += 0.1; notes.push(['+', 'Rich variety: every building looks different']); } else if (a.uniqueRate && a.uniqueRate < 45) { quality -= 0.1; notes.push(['−', 'Repeated words made copy-paste buildings']); }
  const wps = talkSec > 5 ? a.wordCount / talkSec : 2;
  const noise = talkSec > 10 && wps < 1.1;
  if (noise) notes.push(['−', 'The meter heard sound but Kivi got few words. Talk, do not hum!']);
  const base = floors * 10 + bonus;
  const points = Math.round(base * flow * quality * (noise ? 0.2 : 1));
  const reached = talkSec >= goal;
  const stars = noise ? 0 : reached ? 1 + (flow >= 1.3 ? 1 : 0) + (quality >= 1.1 ? 1 : 0) : 0;
  const score100 = noise ? 5 : Math.round(Math.min(1, talkSec / goal) * 70 + Math.max(0, Math.min(30, (flow - 1) * 40 + (quality - 1) * 50 + 10)));
  return { floors, base, flow: Math.round(flow * 100) / 100, quality: Math.round(quality * 100) / 100, points, reached, stars, score100: Math.min(100, score100), notes, noise, wps };
}

const PALETTE = ['#ff8fa3', '#ffd166', '#06d6a0', '#4cc9f0', '#b388ff', '#f4a261', '#90be6d', '#f72585', '#7bdff2', '#ffadad', '#caffbf', '#a0c4ff'];
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => { const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); const [a, b] = [p(c1), p(c2)]; return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`; };

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx } = ctx;
    data.goal ??= 0; data.topics ??= true; data.best ??= {}; data.ghost ??= {}; data.top ??= []; data.dailyScores ??= {};
    data.mode = ctx.daily ? 'daily' : data.mode || 'free';
    tray.collect = true;
    const today = dayKey();
    const dailySeed = `daily:${today}:talk-city`;
    let goal, W = 600, H = 300, raf = 0;
    let S; // round state
    el.innerHTML = `
      <div class="row spread wrap" style="gap:10px">
        <div class="tc-modes" data-modes></div>
        <label class="chip" style="cursor:pointer"><input type="checkbox" data-topics ${data.topics ? 'checked' : ''}> Topic cards</label>
      </div>
      <div class="row wrap" style="gap:6px;margin-top:10px" data-goals></div>
      <div class="tc-quests" data-quests></div>
      <div class="tc-hud">
        <div><div class="tc-k">Talking</div><div class="tc-v mono" data-time>0:00</div></div>
        <div><div class="tc-k">Floors</div><div class="tc-v" data-floors>0</div></div>
        <div><div class="tc-k">Combo</div><div class="tc-v tc-combo" data-combo>×1</div></div>
        <div><div class="tc-k">vs best</div><div class="tc-v" data-ghost>–</div></div>
        <div class="tc-track" data-track></div>
      </div>
      <div style="position:relative">
        <canvas data-c width="1200" height="600" style="width:100%;display:block;border-radius:18px"></canvas>
        <div class="tc-topic hidden" data-topic></div>
        <div class="tc-event hidden" data-event></div>
        <div class="tc-banner hidden" data-banner></div>
        <div class="tc-start" data-start></div>
      </div>
      <details class="tc-board" data-board></details>
      <p class="faint tc-note" style="font-size:12px;margin-top:8px">Long talk? Press <b>fn</b> every minute or so: Kivi saves each chapter and the city keeps growing. When you are done, stay quiet for a few seconds (or tap the mic button).</p>`;
    const cv = el.querySelector('[data-c]'), g = cv.getContext('2d');
    g.scale(2, 2);
    const $ = (s) => el.querySelector(s);
    const isDaily = () => data.mode === 'daily';
    const gi = () => GOALS.indexOf(goal);
    const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const pickGoal = () => { goal = isDaily() ? GOALS[dailyGoalIndex(today)] : GOALS[data.goal]; };

    function fresh() {
      pickGoal();
      const seed = isDaily() ? dailySeed : `tc:${Date.now()}`;
      const r = rng(seed);
      const n = goal.slots, slotW = (W - 40) / n;
      const perB = Math.max(6, Math.round(goal.sec / n / FLOOR_SEC));
      const order = Array.from({ length: n }, (_, i) => i).sort(() => r() - 0.5);
      S = {
        live: false, done: false, talk: 0, elapsed: 0, prog: 0, floors: 0, drops: 0, pauses: 0, inPause: false, dropped: false,
        b: order.map((slot, k) => ({ slot, x: 20 + slot * slotW + slotW * 0.1, w: slotW * (0.62 + r() * 0.22), max: Math.round(perB * (0.75 + r() * 0.5)), f: 0, color: PALETTE[(k * 5 + Math.floor(r() * 12)) % 12], roof: Math.floor(r() * 3), lit: 0, crack: 0, gold: 0, copy: false })),
        slotW, cur: 0, falling: [], cars: [0.1, 0.55].map((p) => ({ p, v: 0.04 + r() * 0.03 })), stars: Array.from({ length: 50 }, () => [r() * W, r() * H * 0.55, r()]),
        hit: new Set(), topicAt: 0, topicI: Math.floor(r() * TOPICS.length), roads: 0, fireworks: [], shake: 0,
        // keep-playing layer
        streak: 0, combo: 1, maxCombo: 1, bonus: 0, extra: 0, events: planEvents(seed, goal.sec), ev: null, evBonus: 0, monsoonOK: false, vips: [],
        tl: [], passedGhost: false, rain: [],
      };
      $('[data-start]').innerHTML = startCard();
      $('[data-start]').classList.remove('hidden');
      $('[data-topic]').classList.add('hidden');
      $('[data-event]').classList.add('hidden');
      modes(); goals(); quests(); board(); hud();
    }
    function startCard() {
      const best = data.best[gi()];
      if (isDaily()) {
        const done = data.dailyScores[today];
        return `<div style="font-size:44px">📅</div><b>Daily City · ${goal.name} goal</b><span>Same city, topics and events for everyone today. ${done != null ? `Your score is locked in: <b>${done}</b>. This run is practice.` : 'Your first run today is the one that counts.'}</span>`;
      }
      return `<div style="font-size:44px">🏗️</div><b>Tap the mic and keep talking</b><span>Talk non-stop to build a 🔥 combo. Pause too long and floors fall.${best ? `<br>Beat your best: <b>${best}</b> 👻` : ''}</span>`;
    }
    function flowNow() { const m = Math.max(S.talk / 60, 0.25); return 1 + 0.5 * Math.max(0, Math.min(1, 1 - S.pauses / m / 6)) - Math.min(0.3, S.drops * 0.05); }
    function hud() {
      $('[data-time]').textContent = `${fmtT(S.talk)} / ${goal.name.replace(' min', ':00')}`;
      $('[data-floors]').textContent = S.floors;
      const c = $('[data-combo]');
      c.textContent = `${S.combo >= 4 ? '🔥' : S.combo >= 2 ? '✨' : ''}×${S.combo}`;
      c.dataset.lvl = S.combo;
      const gh = data.ghost[gi()];
      const d = gh ? ghostDelta(gh.tl, S.elapsed, S.floors) : null;
      const gEl = $('[data-ghost]');
      gEl.textContent = d == null ? '–' : d >= 0 ? `+${d} 👻` : `${d} 👻`;
      gEl.style.color = d == null ? '' : d >= 0 ? 'var(--good)' : 'var(--bad)';
      $('[data-track]').innerHTML = `<i style="width:${Math.min(100, (S.talk / goal.sec) * 100)}%"></i>` + MILESTONES.filter((m) => m.sec <= goal.sec).map((m) => `<span style="left:${(m.sec / goal.sec) * 100}%" class="${S.talk >= m.sec ? 'on' : ''}" title="${m.name}">${m.e}</span>`).join('');
    }
    function modes() {
      const st = streakNow(data.dstreak, today);
      const done = data.dailyScores[today] != null;
      $('[data-modes]').innerHTML = `<button class="lvl ${!isDaily() ? 'on' : ''}" data-m="free" type="button">🏗️ Free build</button><button class="lvl ${isDaily() ? 'on' : ''}" data-m="daily" type="button">📅 Daily City ${done ? '✓' : '<span class="tc-dot"></span>'}${st ? ` · 🔥${st}` : ''}</button>`;
      el.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { if (S?.live) return; data.mode = b.dataset.m; ctx.save(); fresh(); }));
    }
    function goals() {
      if (isDaily()) { $('[data-goals]').innerHTML = `<span class="chip">Today’s goal: <b>${goal.name} · ${goal.label}</b></span>`; return; }
      $('[data-goals]').innerHTML = GOALS.map((G, i) => `<button class="lvl ${G === goal ? 'on' : ''}" data-g="${i}" type="button">${G.name}<span class="tc-gl"> · ${G.label}</span>${data.best[i] ? `<span class="tc-gl"> · 🏆 ${data.best[i]}</span>` : ''}</button>`).join('');
      el.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => { if (S.live) return; data.goal = +b.dataset.g; ctx.save(); fresh(); }));
    }
    function quests() {
      const list = questView(data.quests, today);
      $('[data-quests]').innerHTML = `<span class="tc-k" style="align-self:center">Today’s quests</span>` + list.map((q) => `<div class="tc-quest ${q.done ? 'done' : ''}"><span>${q.done ? '✅' : q.e}</span><div><div>${esc(q.text)}</div>${q.n > 1 && !q.done ? `<i><b style="width:${Math.round(((q.have || 0) / q.n) * 100)}%"></b></i>` : ''}</div></div>`).join('');
    }
    function board(hi) {
      const t = data.top;
      $('[data-board]').innerHTML = `<summary>🏆 My top 10 ${t[0] ? `<span class="faint">· best ${t[0].pts}</span>` : ''}</summary>` + (t.length ? `<ol class="tc-top">${t.map((x, i) => `<li class="${x === hi ? 'me' : ''}"><b>${['🥇', '🥈', '🥉'][i] || i + 1}</b><span>${x.pts.toLocaleString('en-IN')}</span><span class="faint">${GOALS[x.goal]?.label || ''} · ${fmtT(x.sec)}${x.daily ? ' · 📅' : ''}</span><span class="faint">${x.day.slice(5)}</span></li>`).join('')}</ol>` : '<p class="faint" style="margin:8px 0 0">No runs yet. Your first city goes here.</p>');
    }
    $('[data-topics]').addEventListener('change', (e) => { data.topics = e.target.checked; ctx.save(); if (!data.topics) $('[data-topic]').classList.add('hidden'); });

    function banner(html, ms = 2200) { const b = $('[data-banner]'); b.innerHTML = html; b.classList.remove('hidden'); b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; clearTimeout(b._t); b._t = setTimeout(() => b.classList.add('hidden'), ms); }
    function topic(force) {
      if (!data.topics) return;
      if (!force && S.elapsed - S.topicAt < 45) return;
      S.topicAt = S.elapsed; S.topicI = (S.topicI + 1) % TOPICS.length;
      const t = $('[data-topic]'); t.innerHTML = `<small>Talk about</small>${esc(TOPICS[S.topicI])}`; t.classList.remove('hidden');
      t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    }
    function addFloor(extra) {
      let b = S.b[S.cur];
      if (!b) { b = [...S.b].sort((x, y) => x.f - y.f)[0]; b.max = b.f + 1; } // past the goal: keep stacking
      b.f++; S.floors++;
      if (extra) S.extra++;
      if (b.f >= b.max && S.cur < S.b.length) { S.cur++; sfx.coin(); }
      else sfx.plank(S.floors + S.combo * 3); // pitch climbs with the combo
    }
    function dropFloor(n = 1) {
      for (let k = 0; k < n; k++) {
        const b = S.b[Math.min(S.cur, S.b.length - 1)];
        const t = b && b.f ? b : [...S.b].reverse().find((x) => x.f > 0) || null;
        if (!t || !t.f) return;
        t.f--; S.floors--; S.drops++; S.shake = 10;
        if (t.f < t.max && S.b.indexOf(t) < S.cur) S.cur = S.b.indexOf(t);
        S.falling.push({ x: t.x, w: t.w, y: k * -8, vy: 0, color: t.color });
      }
      sfx.bad();
    }
    function evPill() {
      const e = S.ev, box = $('[data-event]');
      if (!e) { box.classList.add('hidden'); return; }
      const def = EVENTS[e.kind];
      box.className = `tc-event ${e.kind}`;
      box.innerHTML = `<b>${def.e} ${def.name}</b><span>${e.kind === 'vip' ? `Say <em>“${esc(e.word)}”</em>` : def.how}</span><i style="width:${Math.max(0, ((e.until - S.elapsed) / def.len) * 100)}%"></i>`;
    }
    function startEvent(ev) {
      const def = EVENTS[ev.kind];
      S.ev = { ...ev, until: S.elapsed + def.len, failed: false };
      if (ev.kind === 'vip') S.vips.push(ev.word);
      sfx.start();
      banner(`${def.e} <b>${def.name}!</b> ${ev.kind === 'vip' ? `Say “${esc(ev.word)}”` : def.how}`, 2400);
    }
    function endEvent() {
      const e = S.ev; S.ev = null;
      if (e.kind === 'monsoon' && !e.failed) { S.bonus += MONSOON_BONUS; S.evBonus += MONSOON_BONUS; S.monsoonOK = true; sfx.win(); banner(`🌈 Monsoon survived! +${MONSOON_BONUS}`, 2000); }
      evPill();
    }
    function stall() {
      if (S.combo >= 2) { banner(`💥 Combo ×${S.combo} broken`, 1400); sfx.snap(); }
      S.streak = 0; S.combo = 1;
      if (S.ev?.kind === 'golden') { banner('⭐ Golden crane lost. Do not pause!', 1600); S.ev = null; evPill(); }
      if (S.ev?.kind === 'monsoon' && !S.ev.failed) { S.ev.failed = true; dropFloor(2); banner('🌧️ The rain washed 2 floors away!', 1600); }
    }

    tray.on('start', () => {
      fresh(); S.live = true;
      $('[data-start]').classList.add('hidden');
      topic(true);
      sfx.start();
    });
    tray.on('live', (e) => {
      if (!S.live) return;
      const before = Math.floor(S.elapsed);
      S.elapsed += e.dt;
      if (e.speaking) {
        S.talk += e.dt; S.prog += e.dt; S.inPause = false; S.dropped = false;
        S.streak += e.dt;
        const c = comboOf(S.streak);
        if (c > S.combo) { S.combo = c; S.maxCombo = Math.max(S.maxCombo, c); sfx.good(); banner(`${c >= 4 ? '🔥' : '✨'} Combo ×${c}!`, 1100); }
        while (S.prog >= FLOOR_SEC) {
          S.prog -= FLOOR_SEC; addFloor();
          S.bonus += (S.combo - 1) * 5;
          if (S.ev?.kind === 'golden') addFloor(true);
        }
      } else if (e.turn?.heard) {
        if (e.silence > STALL_S && !S.inPause) { S.inPause = true; S.pauses++; stall(); }
        if (e.silence > DROP_S && !S.dropped) { S.dropped = true; dropFloor(); banner('😬 Keep talking! A floor fell', 1600); }
      }
      // events
      if (!S.ev && S.events[0] && S.talk >= S.events[0].at) startEvent(S.events.shift());
      if (S.ev && S.elapsed >= S.ev.until) endEvent();
      evPill();
      // ghost timeline + passing your best
      for (let s = before + 1; s <= Math.floor(S.elapsed); s++) S.tl[s] = S.floors;
      const gh = data.ghost[gi()];
      if (gh && !S.passedGhost && S.floors > gh.floors) { S.passedGhost = true; sfx.win(); banner('👻 You passed your best city!', 2200); }
      for (const m of MILESTONES) if (S.talk >= m.sec && !S.hit.has(m.sec) && m.sec <= Math.max(goal.sec, 300)) {
        S.hit.add(m.sec); sfx.win(); banner(`${m.e} <b>${m.name}!</b> ${fmtT(m.sec)} of talking`, 2600);
        if (m.sec >= goal.sec) { ctx.confetti(); S.fireworks.push(...Array.from({ length: 4 }, () => ({ x: 80 + Math.random() * (W - 160), y: 60 + Math.random() * 80, t: Math.random() * -1 }))); }
      }
      topic(false);
      hud();
    });
    tray.on('collect', (n) => { sfx.coin(); banner(`📝 Chapter ${n} saved. Keep talking!`, 1800); });
    tray.on('done', () => { S.live = false; S.ev = null; evPill(); $('[data-topic]').classList.add('hidden'); });

    // ---------- drawing ----------
    function draw(now) {
      const T = now / 1000;
      const night = Math.min(1, S.talk / goal.sec);
      const ground = H - 46;
      g.save();
      if (S.shake > 0) { g.translate((Math.random() - 0.5) * S.shake, 0); S.shake *= 0.85; if (S.shake < 0.5) S.shake = 0; }
      // sky: morning → sunset → night as you approach the goal
      const top = night < 0.6 ? mix('#7fd3ff', '#ff9a8b', night / 0.6) : mix('#ff9a8b', '#141a3a', (night - 0.6) / 0.4);
      const bot = night < 0.6 ? mix('#d9f2ff', '#ffd6a5', night / 0.6) : mix('#ffd6a5', '#3a2d6b', (night - 0.6) / 0.4);
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, top); sky.addColorStop(1, bot);
      g.fillStyle = sky; g.fillRect(-20, 0, W + 40, H);
      if (night > 0.65) { g.fillStyle = '#fff'; for (const [x, y, s] of S.stars) { g.globalAlpha = (night - 0.65) * 2.8 * (0.4 + 0.6 * Math.abs(Math.sin(T * 1.5 + s * 9))); g.fillRect(x, y, 1.6, 1.6); } g.globalAlpha = 1; }
      const sy = lerp(60, H * 0.75, Math.min(1, night / 0.75));
      g.fillStyle = night < 0.75 ? '#ffe066' : '#f1f1ff'; g.beginPath(); g.arc(W - 70, night < 0.75 ? sy : 50, night < 0.75 ? 20 : 14, 0, 7); g.fill();
      if (S.ev?.kind === 'monsoon') { g.fillStyle = 'rgba(40,50,80,.35)'; g.fillRect(-20, 0, W + 40, H); }
      g.fillStyle = mix('#9ad1a0', '#2b2f55', night); g.beginPath(); g.moveTo(0, H - 60);
      for (let x = 0; x <= W; x += 20) g.lineTo(x, H - 72 - Math.sin(x / 60) * 12); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      // ghost of your best city
      const gh = data.ghost[gi()];
      if (gh?.hp && !S.done) {
        g.setLineDash([3, 4]); g.lineWidth = 1.2; g.strokeStyle = night > 0.5 ? 'rgba(255,255,255,.45)' : 'rgba(60,70,110,.4)';
        gh.hp.forEach((hp, slot) => { if (hp > 0) g.strokeRect(20 + slot * S.slotW + S.slotW * 0.12, ground - hp, S.slotW * 0.7, hp); });
        g.setLineDash([]);
      }
      for (const b of S.b) {
        if (!b.f && b !== S.b[S.cur]) continue;
        const fh = Math.min(15, (ground - 50) / Math.max(b.max, 12));
        const h = b.f * fh;
        g.fillStyle = b.copy ? '#8d8d99' : mix(b.color, '#1d1d35', night * 0.45);
        g.fillRect(b.x, ground - h, b.w, h);
        g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(b.x + b.w * 0.78, ground - h, b.w * 0.22, h);
        const cols = Math.max(2, Math.floor(b.w / 11));
        for (let f = 0; f < b.f; f++) for (let c = 0; c < cols; c++) {
          const wx = b.x + 4 + c * ((b.w - 8) / cols), wy = ground - (f + 1) * fh + fh * 0.25;
          const idx = f * cols + c, on = night > 0.55 && ((idx * 7919) % 10) / 10 < 0.35 + b.lit;
          g.fillStyle = b.gold && idx % 4 === 0 ? '#ffd23f' : on ? '#ffe9a3' : night > 0.55 ? 'rgba(20,20,40,.55)' : 'rgba(255,255,255,.55)';
          g.fillRect(wx, wy, Math.max(3, (b.w - 8) / cols - 3), fh * 0.45);
        }
        if (b.crack) { g.strokeStyle = 'rgba(40,20,20,.7)'; g.lineWidth = 1.5; for (let k = 0; k < b.crack; k++) { const cx = b.x + ((k * 37) % Math.max(1, b.w - 6)) + 3, cy = ground - h * (0.3 + ((k * 13) % 50) / 100); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + 4, cy + 6); g.lineTo(cx - 2, cy + 11); g.lineTo(cx + 3, cy + 17); g.stroke(); } }
        if (b.f >= b.max && b.f) {
          g.fillStyle = mix(b.color, '#000', 0.35);
          if (b.roof === 0) { g.beginPath(); g.moveTo(b.x - 2, ground - h); g.lineTo(b.x + b.w / 2, ground - h - 14); g.lineTo(b.x + b.w + 2, ground - h); g.fill(); }
          else if (b.roof === 1) { g.fillRect(b.x + b.w * 0.45, ground - h - 16, 2, 16); g.fillStyle = night > 0.6 && Math.sin(T * 4) > 0 ? '#ff4d4d' : '#aa3333'; g.beginPath(); g.arc(b.x + b.w * 0.45 + 1, ground - h - 17, 2.5, 0, 7); g.fill(); }
          else { g.fillRect(b.x + 3, ground - h - 6, b.w - 6, 6); }
        }
      }
      // crane (gold during the golden crane event)
      const cb = S.b[S.cur];
      if (cb && (S.live || cb.f)) {
        const fh = Math.min(15, (ground - 50) / Math.max(cb.max, 12));
        const topY = ground - cb.f * fh - 6, cx = cb.x + cb.w / 2;
        const stalled = S.live && S.inPause;
        const gold = S.ev?.kind === 'golden';
        if (gold) { g.shadowColor = '#ffd23f'; g.shadowBlur = 16; }
        g.strokeStyle = gold ? '#ffd23f' : '#f7b801'; g.lineWidth = gold ? 4 : 3; g.beginPath(); g.moveTo(cx, topY); g.lineTo(cx, topY - 46); g.stroke();
        const sw = stalled ? 0 : Math.sin(T * (2 + S.combo)) * 0.15;
        g.save(); g.translate(cx, topY - 46); g.rotate(sw); g.fillStyle = gold ? '#ffd23f' : '#f7b801'; g.fillRect(-34, -3, 70, 5); g.strokeStyle = '#555'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(28, 2); g.lineTo(28, 22 + (S.live && !stalled ? Math.sin(T * 6) * 4 : 0)); g.stroke(); g.fillStyle = cb.color; g.fillRect(22, 22, 12, 6); g.restore();
        g.shadowBlur = 0;
        if (stalled) { g.font = '700 13px -apple-system, sans-serif'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; g.strokeText('⏸ keep talking!', cx - 44, topY - 58); g.fillText('⏸ keep talking!', cx - 44, topY - 58); }
        else if (S.live && S.combo >= 2) { g.font = `800 ${12 + S.combo * 2}px -apple-system, sans-serif`; g.fillStyle = S.combo >= 4 ? '#ff6b3d' : '#ffb703'; g.fillText(`×${S.combo}`, cx + 10, topY - 54 + Math.sin(T * 8) * 2); }
      }
      S.falling = S.falling.filter((p) => { p.vy += 0.5; p.y += p.vy; g.fillStyle = p.color; g.globalAlpha = Math.max(0, Math.min(1, 1 - p.y / 120)); g.fillRect(p.x + p.y * 0.3, ground - 20 + p.y, p.w, 10); g.globalAlpha = 1; return p.y < 120; });
      g.fillStyle = mix('#5b5f6e', '#1c1d2b', night); g.fillRect(-20, ground, W + 40, H - ground);
      g.fillStyle = '#f5f5f5'; for (let x = 0; x < W; x += 34) g.fillRect(x + ((T * 40) % 34), ground + 20, 16, 3);
      if (S.roads) { g.strokeStyle = '#ffd166'; g.lineWidth = 2; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(10, ground + 10); g.lineTo(W - 10, ground + 10); g.stroke(); g.setLineDash([]); }
      g.font = '18px serif';
      for (const c of S.cars) { if (S.live && !S.inPause) c.p = (c.p + (c.v * (1 + (S.combo - 1) * 0.4)) / 60) % 1.1; g.fillText('🚗', c.p * (W + 40) - 30, ground + 38); }
      // monsoon rain
      if (S.ev?.kind === 'monsoon') {
        while (S.rain.length < 90) S.rain.push({ x: Math.random() * W, y: Math.random() * H });
        g.strokeStyle = 'rgba(200,220,255,.6)'; g.lineWidth = 1; g.beginPath();
        for (const d of S.rain) { d.y += 7; d.x -= 1.5; if (d.y > H) { d.y = -10; d.x = Math.random() * (W + 40); } g.moveTo(d.x, d.y); g.lineTo(d.x - 2, d.y + 8); }
        g.stroke();
      } else S.rain.length = 0;
      S.fireworks = S.fireworks.filter((f) => { f.t += 0.016; if (f.t < 0) return true; const r = f.t * 60; g.globalAlpha = Math.max(0, 1 - f.t); for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.fillStyle = PALETTE[k % 12]; g.beginPath(); g.arc(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 2.5, 0, 7); g.fill(); } g.globalAlpha = 1; if (f.t > 1.2) { f.t = -Math.random() * 1.5; f.x = 80 + Math.random() * (W - 160); f.y = 50 + Math.random() * 90; } return S.talk >= goal.sec || f.t < 1.2; });
      g.restore();
      raf = requestAnimationFrame(draw);
    }

    // ---------- the text arrives: quality pass + all the keep-playing bookkeeping ----------
    tray.onTurn(async ({ mic, analysis: a }) => {
      S.live = false; S.done = true; S.ev = null; evPill();
      const noMic = !mic?.heard;
      if (noMic) { // no live meter: build from the text so the player still sees a city
        fresh(); S.done = true; $('[data-start]').classList.add('hidden');
        const est = a.wordCount / 2.3;
        for (let t = 0; t < est; t += FLOOR_SEC) { addFloor(); if (S.floors % 4 === 0) await ctx.sleep(30); }
        S.talk = est;
      }
      const talkSec = noMic ? S.talk : Math.max(S.talk, mic.seconds || 0);
      const vipSaid = [...new Set(S.vips)].filter((w) => vipHit(a.words, w));
      const vipBonus = vipSaid.length * VIP_BONUS;
      const r = cityScore({ talkSec, goal: goal.sec, pauses: noMic ? 0 : S.pauses, drops: S.drops, a, bonus: S.bonus + vipBonus, extra: S.extra });
      const counts = !noMic && !r.noise;
      // visual verdict
      const built = S.b.filter((b) => b.f);
      if (r.quality > 1) built.forEach((b, i) => { if (i % 2 === 0) b.gold = 1; });
      const cracks = Math.min(a.fillers.count, 30);
      for (let k = 0; k < cracks && built.length; k++) built[k % built.length].crack++;
      const reps = repeatedPhrases(a.words, 3).length;
      for (let k = 0; k < Math.min(reps, built.length - 1); k++) built[built.length - 1 - k].copy = true;
      if ((a.coherence ?? 0) >= 70) S.roads = 1;
      built.forEach((b) => (b.lit = r.quality > 1 ? 0.4 : 0.15));
      if (vipSaid.length && built.length) { const t = built[built.length - 1]; t.gold = 1; t.max = t.f = t.f + 6; }
      if (r.noise) { S.shake = 20; built.forEach((b) => { b.f = Math.ceil(b.f * 0.3); }); }
      sfx[r.stars ? 'win' : 'good']();
      await ctx.sleep(1200);

      const G = gi();
      const prevBest = data.best[G] || 0;
      const miss = nearMiss(r.points, prevBest);
      const beatBest = counts && prevBest > 0 && r.points > prevBest;
      let rank = 0, entry = null;
      if (counts) {
        if (r.points > prevBest) {
          data.best[G] = r.points;
          const ground = H - 46, hp = [];
          for (const b of S.b) hp[b.slot] = Math.round(b.f * Math.min(15, (ground - 50) / Math.max(b.max, 12)));
          data.ghost[G] = { pts: r.points, floors: S.floors, tl: S.tl.map((v) => v || 0), hp };
        }
        entry = { pts: r.points, goal: G, sec: Math.round(talkSec), day: today, daily: isDaily(), at: Date.now() };
        ({ list: data.top, rank } = addTop(data.top, entry));
      }
      data.longest = Math.max(data.longest || 0, counts ? Math.round(talkSec) : 0);
      // daily city: first counted run of the day is locked in
      let dailyLine = '', streak = streakNow(data.dstreak, today), froze = false;
      if (isDaily()) {
        if (counts && data.dailyScores[today] == null) {
          data.dailyScores[today] = r.points;
          const ns = nextStreak(data.dstreak, today); froze = ns.froze; data.dstreak = ns; streak = ns.n;
          const keys = Object.keys(data.dailyScores).sort(); while (keys.length > 60) delete data.dailyScores[keys.shift()];
          dailyLine = `📅 Daily City locked in: <b>${r.points}</b> · streak 🔥${streak}${froze ? ' (a streak freeze saved you)' : ''}. New city tomorrow.`;
        } else if (data.dailyScores[today] != null) dailyLine = `📅 Practice run. Today’s locked score: <b>${data.dailyScores[today]}</b>.`;
      }
      // quests
      data.today = data.today?.day === today ? data.today : { day: today, sec: 0 };
      if (counts) data.today.sec += Math.round(talkSec);
      const hadAll = data.quests?.day === today && data.quests.list.every((q) => q.done);
      const run = { talkSec, maxCombo: S.maxCombo, words: a.wordCount, fillers: a.fillers.count, reached: r.reached, drops: S.drops, monsoon: S.monsoonOK, vip: vipSaid.length > 0, floors: S.floors, beatBest };
      const qs = counts ? updateQuests(data.quests, today, run, data.today) : { state: data.quests, fresh: [], allDone: false };
      data.quests = qs.state;
      ctx.save(); modes(); goals(); quests(); board(entry);

      const tier = [...MILESTONES].reverse().find((m) => talkSec >= m.sec);
      const badges = [];
      if (counts && talkSec >= 300) badges.push('skyline');
      if (counts && talkSec >= 180 && (mic.longestPause || 0) < 3) badges.push('nonstop');
      if (counts && S.maxCombo >= 5) badges.push('combo5');
      if (counts && qs.allDone && !hadAll) badges.push('quests3');
      if (streak >= 7) badges.push('daily7');
      const art = document.createElement('canvas'); art.width = 1200; art.height = 600; art.getContext('2d').drawImage(cv, 0, 0);
      const step = (i, k, v) => `<div class="tc-step" style="animation-delay:${0.25 + i * 0.28}s"><span>${k}</span><b>${v}</b></div>`;
      const steps = [
        ['🏗️ Floors', `${r.floors} × 10 = ${r.floors * 10}`],
        S.bonus - S.evBonus > 0 ? ['🔥 Combo bonus', `+${S.bonus - S.evBonus}`] : null,
        S.evBonus + vipBonus > 0 ? ['🎉 Event bonus', `+${S.evBonus + vipBonus}`] : null,
        ['🌊 Flow', `× ${r.flow}`],
        ['✨ Quality', `× ${r.quality}`],
      ].filter(Boolean);
      const missHTML = counts ? `<div class="tc-miss ${miss.kind}">${miss.kind === 'best' ? '🏆 ' : miss.kind === 'close' ? '😤 ' : ''}${esc(miss.text)}${rank ? ` · <b>#${rank}</b> on your top 10` : ''}</div>` : '';
      const questHTML = qs.fresh.length ? `<div class="row wrap" style="gap:6px;margin:10px 0">${qs.fresh.map((q) => `<span class="newrec">✅ Quest done · ${esc(q.text)}</span>`).join('')}${qs.allDone && !hadAll ? '<span class="newrec">🎁 All 3 quests done today!</span>' : ''}</div>` : '';
      ctx.finish({
        score100: r.score100, stars: r.stars, big: r.points.toLocaleString('en-IN'), countTo: r.points,
        title: r.noise ? 'The city collapsed' : r.reached ? `${tier?.e || '🏙️'} You built a ${tier?.name?.toLowerCase() || 'city'}!` : `${fmtT(talkSec)} of talking`,
        sub: r.noise ? 'Hum or noise does not build cities. Real words do.' : r.reached ? `Goal: ${goal.name}. ${r.floors} floors, ${built.length} buildings.` : `Keep going next time: ${fmtT(Math.max(0, goal.sec - talkSec))} more to reach your ${goal.label.toLowerCase()}.`,
        stats: [{ k: 'Talking time', v: fmtT(talkSec) }, { k: 'Best combo', v: `×${S.maxCombo}` }, { k: 'Floors dropped', v: S.drops }],
        body: missHTML + questHTML + (dailyLine ? `<p style="margin:8px 0">${dailyLine}</p>` : '')
          + `<img src="${art.toDataURL('image/jpeg', 0.85)}" alt="Your city" style="width:100%;border-radius:14px;margin:4px 0 10px">`
          + `<div class="tc-steps">${steps.map(([k, v], i) => step(i, k, v)).join('')}${step(steps.length, '= Score', r.points.toLocaleString('en-IN'))}</div>`
          + (vipSaid.length ? `<p class="faint" style="margin:6px 0">🎤 You said ${vipSaid.map((w) => `“${esc(w)}”`).join(', ')}: bonus tower built!</p>` : '')
          + (r.notes.length ? `<div class="stack" style="gap:6px;margin-top:8px">${r.notes.map(([s, t]) => `<div class="check ${s === '+' ? 'ok' : 'no'}"><span class="box">${s === '+' ? '✓' : '✗'}</span><span>${esc(t)}</span></div>`).join('')}</div>` : ''),
        tip: S.drops ? { e: '🧱', title: 'When you run dry, describe what you see', body: 'Never stop to think in silence. Say “Let me think about that…” or describe the room around you until the next idea comes.' } : !r.reached ? { e: '⏱️', title: 'Use the topic cards as a map', body: 'Talk about each card for 45 seconds: one story, one opinion, one detail. Six cards = 4.5 minutes.' } : S.maxCombo < 4 ? { e: '🔥', title: 'Chase the ×5 combo', body: 'Each 10 seconds without a 2-second pause raises your combo. Link ideas with “and then”, “because”, “which reminds me” instead of stopping.' } : undefined,
        analysis: a, badges, manual: noMic, win: r.reached,
        records: counts ? { longestTalk: { v: Math.round(talkSec), label: 'Longest non-stop talk', unit: 's' }, [`city${G}`]: { v: r.points, label: `Biggest ${goal.label.toLowerCase()} (${goal.name})`, unit: 'points' } } : {},
        again: () => fresh(), againLabel: miss.kind === 'close' ? 'Beat it! Build again' : 'Build again',
        shareTitle: `I talked for ${fmtT(talkSec)} and built a ${tier?.name?.toLowerCase() || 'city'}`, shareArt: art, shareCaption: '',
        shareLines: [`${r.floors} floors · combo ×${S.maxCombo} · ${r.points} points${isDaily() ? ` · Daily City ${today}` : ''}`],
      });
    });

    fresh();
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); tray.collect = false; };
  },
};
