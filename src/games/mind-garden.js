// Mind Garden: talk about a topic and a tree grows. While you talk, buds pop up with cues
// (your point, why, an example, a number, the other side, a feeling). When Kivi's text lands,
// every cue you used blooms into a flower and the ones you skipped wilt.
import { findPhrases, escapeHtml } from '../engine/text.js';
import { starsFrom, clamp100 } from './kit.js';

export const CUES = {
  point: { e: '🎯', name: 'Your point', ask: 'Say your main point', color: '#ffd84d', words: ['i think', 'i believe', 'in my opinion', 'my point', 'the main thing', 'the best', 'the most important', 'i feel that', 'for me', 'i would say', 'i prefer'] },
  why: { e: '💡', name: 'Why?', ask: 'Say why', color: '#7aa2f7', words: ['because', 'so that', "that's why", 'that is why', 'which is why', 'the reason', 'since', 'due to', 'kyunki'] },
  example: { e: '📖', name: 'Example', ask: 'Give an example', color: '#6fcf8e', words: ['for example', 'for instance', 'like when', 'one time', 'once i', 'such as', 'like the time', 'last week', 'last year', 'yesterday', 'the other day'] },
  number: { e: '🔢', name: 'A number', ask: 'Add a number', color: '#4fc4bb', words: [] },
  but: { e: '↔️', name: 'The other side', ask: 'Say "but…" and the other side', color: '#f09a54', words: ['but', 'however', 'on the other hand', 'although', 'though', 'even though', 'unless', 'lekin'] },
  feel: { e: '❤️', name: 'A feeling', ask: 'Say how it feels', color: '#e57cb0', words: ['feel', 'feels', 'felt', 'happy', 'sad', 'scared', 'excited', 'angry', 'proud', 'nervous', 'love', 'hate', 'annoyed', 'calm', 'bored', 'worried', 'lonely', 'grateful', 'relaxed', 'stressed'] },
  story: { e: '🌟', name: 'A memory', ask: 'Tell a memory', color: '#ffb84d', gold: true, words: ['when i was a kid', 'when i was little', 'when i was young', 'as a child', 'growing up', 'in school', 'my childhood', 'years ago', 'i remember'] },
  future: { e: '🔮', name: 'What next?', ask: 'Say what will happen next', color: '#c86bff', gold: true, words: ['will', "i'll", 'in the future', 'next year', 'someday', 'one day', 'going to', 'from now on', 'tomorrow'] },
  sum: { e: '🏁', name: 'Wrap it up', ask: 'Sum it all up', color: '#e3cf87', gold: true, words: ['overall', 'in short', 'to sum up', 'in the end', 'in conclusion', 'all in all', 'finally', 'so basically my point'] },
};
const NUM_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'fifteen', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'hundred', 'thousand', 'lakh', 'million', 'half', 'double', 'twice', 'first', 'second', 'third'];
export const NORMAL = ['why', 'example', 'number', 'but', 'feel'];
export const GOLD = ['story', 'future', 'sum'];
export const CUE_S = 8; // a new bud every 8 s of talking
export const SPROUT_S = 2.2; // a plain branch every 2.2 s
export const TRUNK_S = 14; // the trunk grows taller every 14 s
export const GOLD_AFTER = 60; // golden buds start after a minute
export const GOALS = [{ s: 60, e: '🌱', name: 'Sapling' }, { s: 120, e: '🌳', name: 'Tree' }, { s: 180, e: '🌲', name: 'Giant tree' }];
export const TOPICS = [
  'Should school start at 10 AM?', 'The best festival of the year', 'Is social media good for teens?', 'Your dream holiday',
  'Cats or dogs?', 'What makes a good friend?', 'Should homework be banned?', 'The best way to spend ₹1,000',
  'Phones at the dinner table: yes or no?', 'A skill everyone should learn', 'Your favourite food, and why', 'Would you live on Mars?',
  'The best movie you have ever seen', 'Should everyone learn to cook?', 'What would you change about your city?', 'Is it better to be early or on time?',
];
const TIPS = {
  point: ['🎯', 'Start with your point', 'Open with "I think…" so people know where you are going. Then explain it.'],
  why: ['💡', 'Add "because" after every opinion', 'One reason makes any point stronger. "I like it because…"'],
  example: ['📖', 'When you see 📖, tell one real moment', 'Say "For example, last week…" and describe what happened.'],
  number: ['🔢', 'Put a number in it', 'Numbers make ideas real: "three reasons", "20 minutes", "₹500".'],
  but: ['↔️', 'Show the other side once', 'Say "But some people think…" and answer it. It makes you sound fair and smart.'],
  feel: ['❤️', 'Say how it feels', '"It makes me feel…" Feelings make people listen.'],
  story: ['🌟', 'Bring in a memory', '"When I was a kid…" A small story beats a big claim.'],
  future: ['🔮', 'Say what happens next', '"In the future, I will…" ends a thought with a plan.'],
  sum: ['🏁', 'Wrap it up at the end', '"So overall…" and one line that sums up your idea.'],
};

// Every place a cue is used in the text, in order: [{ cue, start, end }]
export function cueHits(text) {
  const t = String(text || '');
  const out = [];
  for (const [id, c] of Object.entries(CUES)) {
    if (id === 'number') {
      for (const m of t.matchAll(/(?:₹\s?)?\d+(?:[.,]\d+)*%?/g)) out.push({ cue: id, start: m.index, end: m.index + m[0].length });
      for (const m of findPhrases(t, NUM_WORDS)) out.push({ cue: id, start: m.start, end: m.end });
    } else for (const m of findPhrases(t, c.words)) out.push({ cue: id, start: m.start, end: m.end });
  }
  return out.sort((a, b) => a.start - b.start || b.end - a.end);
}

// A bud blooms when its cue is used in a chapter that was not yet pasted when the bud appeared
// (bud.after = chapters already pasted at that moment). Each use of a cue blooms one bud.
export function judgeBuds(buds, chapters) {
  const left = (Array.isArray(chapters) ? chapters : [chapters]).map((t) => {
    const n = {};
    for (const h of cueHits(t)) n[h.cue] = (n[h.cue] || 0) + 1;
    return n;
  });
  return buds.map((b) => {
    for (let i = b.after || 0; i < left.length; i++) if (left[i][b.cue] > 0) { left[i][b.cue]--; return true; }
    return false;
  });
}

// Which cue the i-th bud asks for: the point first, then a mix. After a minute the next bud is golden,
// then every third one (g = how many buds came after the minute, 0 for the first).
export function pickCue(i, talkSec, order = NORMAL, g = -1) {
  if (i === 0) return 'point';
  if (talkSec >= GOLD_AFTER && g >= 0 && g % 3 === 0) return GOLD[Math.floor(g / 3) % GOLD.length];
  return order[(i - 1) % order.length];
}

export function scoreGarden({ buds, blooms, gold, talkSec, goalSec, words, fillers }) {
  const rate = buds ? blooms / buds : 0;
  const fillPer100 = words ? (fillers / words) * 100 : 0;
  const score100 = clamp100(rate * 55 + Math.min(1, talkSec / goalSec) * 35 + 10 - Math.min(15, fillPer100 * 2));
  const points = blooms * 50 + gold * 100 + Math.round(talkSec) * 2 + words;
  return { rate, score100, points, stars: starsFrom(score100, [45, 65, 85]) };
}

const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3);
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], k))).join(',')})`; };
const SKY = [[0, '#7ec8f2', '#d9f1ff'], [0.65, '#f4a46b', '#ffe0b0'], [1, '#1c2350', '#46417a']];
function skyAt(p) {
  const q = Math.min(1, p);
  let i = 0;
  while (i < SKY.length - 2 && q > SKY[i + 1][0]) i++;
  const [a, b] = [SKY[i], SKY[i + 1]];
  const k = (q - a[0]) / (b[0] - a[0]);
  return [mix(a[1], b[1], k), mix(a[2], b[2], k)];
}

export default {
  mount(ctx) {
    const { el, tray, esc, sfx, data } = ctx;
    data.goal ??= 0; data.best ||= {};
    let topic = '', S = null, raf = 0, alive = true;
    const rand = ctx.daily ? ctx.rand : Math.random;
    const goal = () => GOALS[data.goal] || GOALS[0];

    el.innerHTML = `
      <div class="mg" data-nofit>
        <canvas data-cv></canvas>
        <div class="mg-hud">
          <div class="mg-topic"><small>Talk about</small> <b data-topic></b></div>
          <div class="mg-stats"><span>⏱ <b data-time>0:00</b> / <span data-goalt></span></span><span>🌸 <b data-blooms>0</b> flowers</span><span>🌿 <b data-budn>0</b> buds</span></div>
          <div class="mg-goal"><i data-goalbar></i></div>
        </div>
        <div class="mg-cue" data-cue hidden><span class="e" data-cue-e></span><div><b data-cue-t></b><small data-cue-s>Use it in your next sentence</small></div></div>
        <div class="mg-rail" data-rail></div>
        <div class="mg-msg" data-msg></div>
        <div class="mg-start" data-start>
          <div class="mg-start-card">
            <div class="mg-start-e">🌱</div>
            <small>Talk about</small>
            <h2 data-topic2></h2>
            <button class="btn sm ghost" type="button" data-shuffle>🔀 Another topic</button>
            <div class="mg-how"><span>🎙️ Talk</span><i>→</i><span>🌿 Get a cue</span><i>→</i><span>🌸 Use it: it blooms</span></div>
            <div class="mg-goals" data-goals></div>
            <p>Press <kbd class="fn">fn</kbd> and start talking. Press fn again any time to make your flowers bloom.</p>
          </div>
        </div>
      </div>`;
    const $ = (s) => el.querySelector(s);
    const cv = $('[data-cv]');
    let g = cv.getContext('2d');
    let W = 0, H = 0, dpr = 1, topLimit = 170;
    const resize = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight;
      placeCue();
      cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr));
    };
    function placeCue() {
      const hud = $('.mg-hud'), hb = hud.offsetTop + hud.offsetHeight;
      $('[data-cue]').style.top = `${hb + 8}px`;
      topLimit = hb + 8 + 62; // the tree stays under the HUD and the cue banner
    }
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    resize();
    const stars = Array.from({ length: 40 }, () => [Math.random(), Math.random() * 0.55, Math.random() * 6]);
    const clouds = Array.from({ length: 4 }, (_, i) => [Math.random(), 0.12 + Math.random() * 0.25, 0.6 + Math.random() * 0.8, i]);

    function fresh() {
      S = {
        live: false, talk: 0, level: 0, silence: 0, thirsty: false, goalHit: false, texts: [],
        branches: [{ x: 0, y: 0, ang: 0, len: 40, w: 12, born: 0, grow: 3.5, depth: 0, kids: 0, trunk: true, seed: 0.3 }],
        buds: [], nextSprout: SPROUT_S, nextCue: 4, nextTrunk: TRUNK_S, order: ctx.shuffle([...NORMAL], rand), goldN: 0, goldOn: false,
        scale: 0, cx: 0, parts: [], judged: false,
      };
      renderRail(); hud(); showCue(null);
      $('[data-msg]').textContent = '';
    }

    function newTopic() {
      topic = TOPICS[Math.floor(rand() * TOPICS.length)];
      $('[data-topic]').textContent = topic; $('[data-topic2]').textContent = topic;
      placeCue();
    }
    function goals() {
      $('[data-goals]').innerHTML = GOALS.map((x, i) => `<button class="lvl ${i === data.goal ? 'on' : ''}" type="button" data-g="${i}" title="Talk ${x.s / 60} min to grow a ${x.name.toLowerCase()}">${x.e} ${x.s / 60} min</button>`).join('');
      $('[data-goals]').querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => { data.goal = +b.dataset.g; ctx.save(); goals(); hud(); }));
    }
    $('[data-shuffle]').addEventListener('click', newTopic);

    // ---------- the tree ----------
    const grownAt = (b, T) => Math.min(1, Math.max(0, (T - b.born) / b.grow));
    function sprout(bud = null) {
      const T = S.talk, br = S.branches;
      const pickable = (min, extra) => br.map((b, i) => ({ b, i })).filter(({ b }) => grownAt(b, T) >= min && b.depth < 5 && b.kids < (b.trunk ? 4 : 3) + extra && b.bud == null);
      let cand = pickable(0.9, 0);
      if (!cand.length && bud != null) cand = pickable(0.2, 1); // a bud always finds a branch
      if (!cand.length) return null;
      const wt = cand.map(({ b }) => ((bud != null ? b.depth + 1 : 1) * (b.trunk && b.kids < 2 ? 3 : 1)) / (1 + b.kids));
      let r = rand() * wt.reduce((a, x) => a + x, 0), k = 0;
      while (k < cand.length - 1 && (r -= wt[k]) > 0) k++;
      const p = cand[k].b;
      const at = p.trunk ? 0.55 + rand() * 0.45 : 0.65 + rand() * 0.35;
      const sx = p.x + Math.sin(p.ang) * p.len * at, sy = p.y - Math.cos(p.ang) * p.len * at;
      // keep the crown balanced: most new branches lean to the side with fewer branches
      const lean = br.reduce((a, x) => a + (x.trunk ? 0 : Math.sin(x.ang)), 0);
      const side = rand() < 0.75 ? (lean > 0 ? -1 : 1) : (rand() < 0.5 ? -1 : 1);
      const ang = Math.max(-1.45, Math.min(1.45, p.ang + side * (p.trunk ? 0.65 + rand() * 0.45 : 0.3 + rand() * 0.4)));
      p.kids++;
      const len = p.trunk ? 34 + rand() * 14 : p.len * (0.72 + rand() * 0.2);
      const b = { x: sx, y: sy, ang, len, w: Math.max(1.2, p.w * (p.trunk ? 0.55 : 0.68)), born: T, grow: 2.2, depth: p.depth + 1, kids: 0, seed: rand(), bud };
      br.push(b);
      return b;
    }
    function growTrunk() {
      const top = [...S.branches].reverse().find((b) => b.trunk);
      const ex = top.x + Math.sin(top.ang) * top.len, ey = top.y - Math.cos(top.ang) * top.len;
      S.branches.push({ x: ex, y: ey, ang: top.ang + (rand() - 0.5) * 0.2, len: 26 + rand() * 6, w: top.w * 0.86, born: S.talk, grow: 3, depth: 0, kids: 0, trunk: true, seed: rand() });
    }
    function addBud() {
      const cue = pickCue(S.buds.length, S.talk, S.order, S.talk >= GOLD_AFTER ? S.goldN++ : -1);
      const b = { cue, state: 'wait', at: performance.now(), changed: 0, branch: null, after: S.texts.length };
      const br = sprout(S.buds.length);
      if (!br) return;
      b.branch = br;
      S.buds.push(b);
      if (!S.catchUp) { sfx.tick(S.buds.length % 6); showCue(b); }
      renderRail();
    }
    // catch the tree up to S.talk (live, or all at once for a typed turn)
    function grow() {
      while (S.talk >= S.nextTrunk) { if (S.branches.filter((b) => b.trunk).length < 3) growTrunk(); S.nextTrunk += TRUNK_S; }
      while (S.talk >= S.nextSprout) { sprout(); S.nextSprout += SPROUT_S; }
      while (S.talk >= S.nextCue) { addBud(); S.nextCue += CUE_S; }
    }

    // ---------- DOM bits ----------
    function showCue(b) {
      const box = $('[data-cue]');
      if (!b) { box.hidden = true; return; }
      const c = CUES[b.cue];
      box.hidden = false;
      box.style.setProperty('--cc', c.color);
      box.classList.toggle('gold', !!c.gold);
      $('[data-cue-e]').textContent = c.e;
      $('[data-cue-t]').textContent = `${c.ask}!`;
      $('[data-cue-s]').textContent = c.gold ? 'Golden bud: worth double' : 'Use it in your next sentence';
      box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
    }
    function renderRail() {
      const list = S ? S.buds.slice(-14) : [];
      $('[data-rail]').innerHTML = list.map((b, i) => `<span class="mg-bud ${b.state} ${i === list.length - 1 && b.state === 'wait' ? 'new' : ''} ${CUES[b.cue].gold ? 'gold' : ''}" style="--cc:${CUES[b.cue].color}" title="${esc(CUES[b.cue].name)}">${CUES[b.cue].e}</span>`).join('');
    }
    function hud() {
      const t = S ? S.talk : 0;
      $('[data-time]').textContent = fmtT(t);
      $('[data-goalt]').textContent = fmtT(goal().s);
      $('[data-goalbar]').style.width = `${Math.min(100, (t / goal().s) * 100)}%`;
      $('[data-blooms]').textContent = S ? S.buds.filter((b) => b.state === 'bloom').length : 0;
      $('[data-budn]').textContent = S ? S.buds.length : 0;
    }
    let msgTimer = 0;
    function msg(text, ms = 2200) {
      const m = $('[data-msg]');
      m.textContent = text; m.classList.remove('show'); void m.offsetWidth; m.classList.add('show');
      clearTimeout(msgTimer); msgTimer = setTimeout(() => m.classList.remove('show'), ms);
    }

    // bloom or wilt buds against the chapters so far; final=true wilts the rest
    function judge(chapters, final) {
      const res = judgeBuds(S.buds, chapters);
      let n = 0, delay = 0;
      S.buds.forEach((b, i) => {
        if (b.state !== 'wait') return;
        if (res[i]) {
          n++;
          setTimeout(() => { if (!alive || !S) return; b.state = 'bloom'; b.changed = performance.now(); burst(b); sfx.good(); renderRail(); hud(); }, delay);
          delay += 220;
        } else if (final) {
          setTimeout(() => { if (!alive || !S) return; b.state = 'wilt'; b.changed = performance.now(); renderRail(); hud(); }, delay);
          delay += 120;
        }
      });
      return { n, ms: delay };
    }

    // ---------- drawing ----------
    let view = { s: 1, ox: 0, oy: 0 };
    const toScreen = (x, y) => [view.ox + x * view.s, view.oy + y * view.s];
    const tipOf = (b, T) => { const L = b.len * ease(grownAt(b, T)); return [b.x + Math.sin(b.ang) * L, b.y - Math.cos(b.ang) * L]; };
    function burst(b) {
      const [x, y] = toScreen(...tipOf(b.branch, Infinity));
      const col = CUES[b.cue].color;
      for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 120; S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 1.2, col, petal: true }); }
    }

    function drawSky(now) {
      const p = S ? S.talk / goal().s : 0;
      const [top, bot] = skyAt(p);
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, top); sky.addColorStop(1, bot);
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      const night = Math.max(0, Math.min(1, (p - 0.8) / 0.2));
      if (night > 0) {
        for (const [sx, sy, ph] of stars) { g.globalAlpha = night * (0.4 + 0.6 * Math.abs(Math.sin(now / 900 + ph))); g.fillStyle = '#fff'; g.fillRect(sx * W, sy * H, 2, 2); }
        g.globalAlpha = 1;
      }
      // sun climbs and sets with your goal, then a moon
      const q = Math.min(1, p);
      const sx = W * (0.12 + q * 0.76), sy = H * (0.62 - Math.sin(q * Math.PI) * 0.45);
      g.fillStyle = night > 0.5 ? '#f4f1de' : mix('#fff3b0', '#ff9e5e', Math.min(1, q / 0.9));
      g.shadowColor = g.fillStyle; g.shadowBlur = 40;
      g.beginPath(); g.arc(night > 0.5 ? W * 0.8 : sx, night > 0.5 ? H * 0.18 : sy, Math.max(14, H * 0.045), 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
      g.globalAlpha = 0.75 * (1 - night * 0.7);
      for (const [cx0, cy, sp, i] of clouds) {
        const x = ((cx0 * (W + 240) + now * 0.008 * sp) % (W + 240)) - 120, y = cy * H;
        g.fillStyle = '#ffffff';
        g.beginPath(); g.ellipse(x, y, 46, 14, 0, 0, Math.PI * 2); g.ellipse(x + 26, y - 8, 30, 14, 0, 0, Math.PI * 2); g.ellipse(x - 24, y - 4, 26, 11, 0, 0, Math.PI * 2); g.fill();
        void i;
      }
      g.globalAlpha = 1;
      const gy = H * 0.86;
      g.fillStyle = mix('#9fd98a', '#2d4a3a', night);
      g.beginPath(); g.moveTo(0, gy - H * 0.05); g.quadraticCurveTo(W * 0.3, gy - H * 0.16, W * 0.62, gy - H * 0.06); g.quadraticCurveTo(W * 0.85, gy - H * 0.01, W, gy - H * 0.09); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      g.fillStyle = mix('#63b356', '#1f3a2c', night);
      g.beginPath(); g.moveTo(0, gy); g.quadraticCurveTo(W * 0.5, gy - H * 0.04, W, gy + H * 0.01); g.lineTo(W, H); g.lineTo(0, H); g.fill();
      return night;
    }

    function drawTree(now, night) {
      const T = S.talk;
      // fit: keep the whole tree on screen, zooming out as it grows
      let minX = -30, maxX = 30, minY = -60;
      for (const b of S.branches) { const [x, y] = tipOf(b, T); minX = Math.min(minX, x - 14); maxX = Math.max(maxX, x + 14); minY = Math.min(minY, y - (b.bud != null ? 30 : 16)); }
      const avail = Math.max(80, H * 0.86 - topLimit);
      const target = Math.min((H * 0.55) / 120, avail / -minY, (W * 0.88) / (maxX - minX));
      S.scale = S.scale ? lerp(S.scale, target, 0.05) : target;
      S.cx = lerp(S.cx, (minX + maxX) / 2, 0.05);
      view = { s: S.scale, ox: W / 2 - S.cx * S.scale * 0.7, oy: H * 0.86 };
      const sway = (b) => Math.sin(now / 700 + b.seed * 9) * (0.012 + S.level * 0.05) * (b.depth + 1) * (S.thirsty ? 0.3 : 1);
      g.lineCap = 'round';
      for (const b of S.branches) {
        const k = ease(grownAt(b, T));
        if (k <= 0) continue;
        const L = b.len * k, a = b.ang + sway(b);
        const [x0, y0] = toScreen(b.x, b.y);
        const [x1, y1] = toScreen(b.x + Math.sin(a) * L, b.y - Math.cos(a) * L);
        g.strokeStyle = mix('#6b4226', '#3a2a22', night * 0.6);
        g.lineWidth = Math.max(1, b.w * view.s * (b.trunk ? 1 + Math.min(1, T / 150) * 0.6 : 1));
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        b.sx = x1; b.sy = y1; b.mx = (x0 + x1) / 2; b.my = (y0 + y1) / 2;
      }
      // leaves on every grown branch tip that has no bud
      const topTrunk = [...S.branches].reverse().find((b) => b.trunk);
      for (const b of S.branches) {
        if ((b.trunk && b !== topTrunk) || b.bud != null) continue;
        const k = grownAt(b, T);
        if (k < 0.6) continue;
        const n = 4 + Math.floor(b.seed * 4), r = Math.max(5, 12 * view.s) * ease((k - 0.6) / 0.4);
        const leaf = (cx, cy, i, rr) => {
          const a = (i / n) * Math.PI * 2 + b.seed * 6 + Math.sin(now / 800 + i) * (0.1 + S.level * 0.4);
          g.fillStyle = mix(['#57b947', '#7ccf5a', '#3f9c3a', '#9adf6b'][(i + Math.floor(b.seed * 9)) % 4], '#24452f', night * 0.5);
          g.beginPath(); g.ellipse(cx + Math.cos(a) * rr * 0.8, cy + Math.sin(a) * rr * 0.6 + (S.thirsty ? rr * 0.3 : 0), rr * 0.55, rr * 0.34, a, 0, Math.PI * 2); g.fill();
        };
        if (!b.trunk && b.depth >= 1 && b.mx != null) for (let i = 0; i < 2; i++) leaf(b.mx, b.my, i * 3, r * 0.8);
        for (let i = 0; i < n; i++) leaf(b.sx, b.sy, i, r);
      }
      // buds, flowers, wilted buds
      for (const bud of S.buds) {
        const b = bud.branch;
        if (!b || b.sx == null || grownAt(b, T) < 0.3) continue;
        const c = CUES[bud.cue], x = b.sx, y = b.sy, R = Math.max(7, 9 * view.s);
        if (bud.state === 'bloom') {
          const k = Math.min(1, (now - bud.changed) / 600), s = k < 1 ? ease(k) * 1.15 - (k > 0.8 ? (k - 0.8) * 0.75 : 0) : 1;
          const r = R * 1.5 * s;
          g.fillStyle = c.color;
          for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + now / 3000; g.beginPath(); g.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.5, r * 0.3, a, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = '#fff3a8'; g.beginPath(); g.arc(x, y, r * 0.3, 0, Math.PI * 2); g.fill();
          if (c.gold) { g.strokeStyle = 'rgba(255,220,120,.8)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * (1.1 + 0.08 * Math.sin(now / 200)), 0, Math.PI * 2); g.stroke(); }
        } else if (bud.state === 'wilt') {
          g.fillStyle = '#7d6a55'; g.beginPath(); g.ellipse(x, y + R * 0.6, R * 0.55, R * 0.75, 0.4, 0, Math.PI * 2); g.fill();
        } else {
          const fresh = Math.max(0, 1 - (now - bud.at) / 1500);
          const pulse = 1 + 0.12 * Math.sin(now / 180) * (0.4 + fresh);
          g.shadowColor = c.color; g.shadowBlur = 18 + fresh * 30;
          g.fillStyle = c.color; g.beginPath(); g.arc(x, y, R * 0.75 * pulse, 0, Math.PI * 2); g.fill();
          g.shadowBlur = 0;
          g.font = `${Math.round(R * 1.5 * (1 + fresh * 0.6))}px system-ui, "Apple Color Emoji", sans-serif`;
          g.textAlign = 'center'; g.textBaseline = 'bottom';
          g.fillText(c.e, x, y - R * 0.8);
        }
      }
    }

    function drawParticles(dt, night, now) {
      if (S.live && S.level > 0.02 && Math.random() < S.level * 3) {
        const tips = S.branches.filter((b) => b.sx != null && !b.trunk);
        const b = tips[Math.floor(Math.random() * tips.length)];
        if (b) S.parts.push({ x: b.sx, y: b.sy, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 40, life: 1.6, col: night > 0.5 ? '#fff6a0' : '#fffbe0' });
      }
      if (night > 0.6 && Math.random() < 0.08) S.parts.push({ x: Math.random() * W, y: H * (0.4 + Math.random() * 0.4), vx: (Math.random() - 0.5) * 20, vy: -6, life: 3, col: '#d8ff7a', fly: true });
      S.parts = S.parts.filter((q) => (q.life -= dt) > 0);
      for (const q of S.parts) {
        q.x += q.vx * dt; q.y += q.vy * dt; if (q.petal) q.vy += 160 * dt;
        g.globalAlpha = Math.min(1, q.life);
        g.fillStyle = q.col;
        if (q.petal) { g.beginPath(); g.ellipse(q.x, q.y, 4, 2.4, q.life * 6, 0, Math.PI * 2); g.fill(); }
        else { g.shadowColor = q.col; g.shadowBlur = q.fly ? 10 : 6; g.beginPath(); g.arc(q.x, q.y, q.fly ? 2.2 + Math.sin(now / 150) : 1.8, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0; }
      }
      g.globalAlpha = 1;
    }

    // Draw the garden again, framed tight on the tree, for the result and the share card.
    function snapshot(w = 1200, h = 520) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const keep = { g, W, H, dpr, topLimit, scale: S.scale, parts: S.parts };
      g = c.getContext('2d'); W = w; H = h; dpr = 1; topLimit = h * 0.06; S.scale = 0; S.parts = [];
      try { const now = performance.now() + 5000; drawTree(now, drawSky(now)); }
      finally { ({ g, W, H, dpr, topLimit } = keep); S.scale = keep.scale; S.parts = keep.parts; }
      return c;
    }

    let last = performance.now();
    function frame(now) {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const night = drawSky(now);
      if (S) { drawTree(now, night); drawParticles(dt, night, now); }
      raf = requestAnimationFrame(frame);
    }

    // ---------- the turn ----------
    tray.collect = true;
    tray.on('start', () => {
      fresh(); S.live = true;
      $('[data-start]').hidden = true;
      sfx.start();
      msg('🎙️ Keep talking and watch your tree grow', 2400);
    });
    tray.on('live', (e) => {
      if (!S?.live) return;
      S.level = lerp(S.level, Math.min(1, (e.level || 0) * 4), 0.3);
      if (e.speaking) {
        S.talk += e.dt; S.silence = 0;
        if (S.thirsty) { S.thirsty = false; }
        if (!S.goldOn && S.talk >= GOLD_AFTER) { S.goldOn = true; S.nextCue = Math.min(S.nextCue, S.talk + 1); } // a golden bud right away
        grow();
        if (!S.goalHit && S.talk >= goal().s) { S.goalHit = true; sfx.win(); ctx.confetti?.(80); msg(`${goal().e} Goal reached! ${goal().s === GOLD_AFTER ? 'Golden buds are coming 🌟' : 'Keep going!'}`, 3200); }
        else if (S.goldOn && S.goldN === 1 && !S.goldSaid) { S.goldSaid = true; if (goal().s !== GOLD_AFTER) msg('🌟 One minute! Golden buds are worth double', 3000); }
      } else if (e.turn?.heard) {
        S.silence += e.dt;
        if (S.silence > 2.5 && !S.thirsty) { S.thirsty = true; msg('💧 Your garden is thirsty. Keep talking!', 2000); }
      }
      hud();
    });
    tray.on('collect', (n, text) => {
      if (!S || !text.trim()) return;
      S.texts.push(text.trim());
      const r = judge(S.texts, false);
      msg(r.n ? `🌸 ${r.n} flower${r.n === 1 ? '' : 's'} bloomed! Keep talking` : '🌿 No cues used yet. Look at the bud and use it!', 2600);
    });
    tray.on('done', (why) => {
      if (!S) return;
      S.live = false; S.level = 0; S.thirsty = false;
      showCue(null);
      if (why === 'cancel') { $('[data-start]').hidden = false; S = null; }
    });

    tray.onTurn(async ({ text, mic, analysis: a }) => {
      if (!a) return;
      if (!S) { fresh(); $('[data-start]').hidden = true; }
      S.live = false;
      // typed or no-mic turn: grow the tree from the words instead of the meter, in a quick animation
      const typedTalk = a.wordCount / 2.3;
      if (S.talk < 5 && typedTalk > S.talk) {
        S.catchUp = true;
        for (let t = S.talk; t < typedTalk; t = Math.min(typedTalk, t + 0.5)) { S.talk = t; grow(); hud(); await ctx.sleep(14); }
        S.talk = typedTalk; grow(); hud();
        S.catchUp = false;
      }
      showCue(null);
      await ctx.sleep(400);
      // The tray joins saved chapters with the last paste: split it back so each bud is judged on what came after it.
      const joined = S.texts.join('\n');
      let chapters = [text];
      if (joined && text.startsWith(joined)) { chapters = [...S.texts]; const tail = text.slice(joined.length).trim(); if (tail) chapters.push(tail); }
      else S.buds.forEach((b) => { b.after = 0; });
      // A bud that popped up after your last text arrived could never be answered: it turns into leaves.
      const late = S.buds.filter((b) => b.after >= chapters.length);
      late.forEach((b) => { if (b.branch) b.branch.bud = null; });
      S.buds = S.buds.filter((b) => !late.includes(b));
      renderRail(); hud();
      const r = judge(chapters, true);
      await ctx.sleep(r.ms + 1300);
      if (!alive || !S) return;
      const talkSec = mic?.seconds || S.talk;
      const blooms = S.buds.filter((b) => b.state === 'bloom');
      const gold = blooms.filter((b) => CUES[b.cue].gold).length;
      const sc = scoreGarden({ buds: S.buds.length, blooms: blooms.length, gold, talkSec, goalSec: goal().s, words: a.wordCount, fillers: a.fillers.count });
      const missed = {};
      S.buds.filter((b) => b.state === 'wilt').forEach((b) => { missed[b.cue] = (missed[b.cue] || 0) + 1; });
      const worst = Object.entries(missed).sort((x, y) => y[1] - x[1])[0];
      const tip = worst ? TIPS[worst[0]] : S.talk < goal().s ? ['⏱️', `Talk for ${fmtT(goal().s)} to grow a ${goal().name.toLowerCase()}`, 'More talking means more buds. When you run out of ideas, use the bud on screen as your next sentence.'] : ['🌲', 'Try a bigger goal', 'You used every cue. Pick a longer goal for golden buds and a night garden.'];
      // highlight every cue phrase in its colour
      const hits = cueHits(text);
      let html = '', at = 0;
      for (const h of hits) { if (h.start < at) continue; html += escapeHtml(text.slice(at, h.start)) + `<mark class="mg-mark" style="--cc:${CUES[h.cue].color}" title="${esc(CUES[h.cue].name)}">${escapeHtml(text.slice(h.start, h.end))}</mark>`; at = h.end; }
      html += escapeHtml(text.slice(at));
      const art = snapshot();
      const key = `g${data.goal}`;
      data.best[key] = Math.max(data.best[key] || 0, sc.points); ctx.save();
      const badges = [];
      if (S.buds.length >= 6 && blooms.length === S.buds.length) badges.push('full-bloom');
      if (gold) badges.push('golden-gardener');
      if (talkSec >= 180) badges.push('ancient-tree');
      const used = [...new Set(blooms.map((b) => b.cue))];
      ctx.finish({
        score100: sc.score100, stars: sc.stars, big: sc.points.toLocaleString('en-IN'), countTo: sc.points,
        title: sc.rate >= 0.8 ? '🌸 Full bloom!' : sc.rate >= 0.5 ? '🌷 Your garden is growing' : '🥀 Your garden needs water',
        sub: `${blooms.length} of ${S.buds.length} buds bloomed · ${fmtT(talkSec)} of talking · ${esc(topic)}`,
        stats: [{ k: 'Flowers', v: `${blooms.length}/${S.buds.length}` }, gold ? { k: 'Golden', v: gold } : null, { k: 'Talk time', v: fmtT(talkSec) }].filter(Boolean),
        hero: `<img class="mg-art" src="${art.toDataURL('image/jpeg', 0.85)}" alt="Your garden">`
          + (used.length ? `<div class="mg-used">${used.map((c) => `<span class="chip" style="background:color-mix(in srgb, ${CUES[c].color} 22%, transparent);border-color:transparent">${CUES[c].e} ${esc(CUES[c].name)}</span>`).join('')}</div>` : ''),
        tip: { e: tip[0], title: tip[1], body: tip[2] },
        transcriptHTML: html, showTranscript: true,
        analysis: a, badges,
        records: { blooms: { v: blooms.length, label: 'Most flowers in one garden' }, [`garden${data.goal}`]: { v: sc.points, label: `Best ${goal().name.toLowerCase()} garden`, unit: 'points' } },
        again: () => { fresh(); S = null; newTopic(); $('[data-start]').hidden = false; },
        againLabel: 'Grow a new garden',
        shareTitle: `I grew a ${blooms.length}-flower garden by talking`, shareArt: art,
        shareLines: [`${blooms.length}/${S.buds.length} cues used · ${fmtT(talkSec)} talking`, topic],
      });
    });

    newTopic(); goals(); fresh(); S = null; hud();
    raf = requestAnimationFrame(frame);
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); tray.collect = false; clearTimeout(msgTimer); };
  },
};
