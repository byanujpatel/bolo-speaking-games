// The Kivi tray: talk button, live aurora ribbon, the always-focused text box, karaoke replay and new word cards.
// Hands-free: once the mic is on it keeps listening; a turn starts when you speak and ends when Kivi pastes.
import { mic } from './mic.js';
import { attachKiviInput } from './kivi-input.js';
import { recordTurn } from './stats.js';
import { getState, persist } from './store.js';
import { recognize, canRecognize } from './speech.js';
import { sfx, unlockAudio, fxClock } from './fx.js';
import { h, toast, fmt, esc } from './ui.js';
import { dayKey } from './rng.js';
import { pitchNorm, speechSegments, alignWords, isFillerWord, newWords } from './voiceviz.js';

const WAIT_MS = 10000;
const ARM_S = 0.45;        // this much speech starts a hands-free turn
const QUIET_END_S = 14;    // this much silence ends (or cancels) a hands-free turn
const SLEEP_S = 120;       // mic sleeps after this long with no speech
const CHAPTER_END_S = 6;   // after a chapter paste, this much quiet finishes a long talk
const HIST = 200;          // ribbon samples on screen
const reduceMotion = () => matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function createTray({ game, lang = 'en-IN' } = {}) {
  const el = h(`
  <div class="tray" data-state="idle">
    <button class="talk-btn" type="button" aria-label="Tap to talk"><span class="ico">🎙️</span><small>Tap to talk</small></button>
    <div class="tray-mid">
      <div class="tray-top">
        <div class="ribbon"><canvas class="wave" aria-hidden="true"></canvas></div>
        <div class="live-stats">
          <span title="Seconds spoken this turn"><b data-k="sec">0.0</b>s</span>
          <span title="Words, estimated while you talk">~<b data-k="words">0</b> words</span>
          <span title="Pauses over 1.5 s"><b data-k="pauses">0</b> pauses</span>
          <span class="limit hidden">⏳ <b data-k="left">0</b>s</span>
          <span class="book" title="Different words you have said in Bolo">📚 <b data-k="book">0</b></span>
        </div>
      </div>
      <textarea rows="1" spellcheck="false" aria-label="Kivi text box" placeholder="Kivi types here · press fn, talk, press fn (or type and press Enter)"></textarea>
      <div class="tray-foot"><div class="tray-status" role="status"></div><button class="btn sm ghost listen-btn hidden" type="button" data-listen>⏸ Pause listening</button></div>
    </div>
    <div class="word-cards" aria-live="polite"></div>
  </div>`);
  const btn = el.querySelector('.talk-btn'), label = btn.querySelector('small'), ico = btn.querySelector('.ico');
  const ta = el.querySelector('textarea'), status = el.querySelector('.tray-status'), wave = el.querySelector('.wave');
  const limitEl = el.querySelector('.limit'), listenBtn = el.querySelector('[data-listen]'), cardsEl = el.querySelector('.word-cards');
  const k = (n) => el.querySelector(`[data-k="${n}"]`);
  const g = wave.getContext('2d');
  const handlers = { turn: null, start: new Set(), live: new Set(), done: new Set(), collect: new Set() };
  const hist = Array.from({ length: HIST }, () => ({ l: 0, p: null, s: 0 }));

  const T = {
    el, state: 'idle', record: true, limit: 0, hold: false, lang, collect: false, collected: [], voice: () => getState().settings.voice,
    onTurn(fn) { handlers.turn = fn; },
    on(type, fn) { handlers[type].add(fn); return () => handlers[type].delete(fn); },
    setStatus(html) { status.innerHTML = html || ''; T.touched = true; },
    setLimit(sec) { T.limit = sec || 0; limitEl.classList.toggle('hidden', !T.limit); if (T.limit) k('left').textContent = T.limit; },
    focus() { input.focus(); },
    ready() { set('idle'); },
    busy() { set('busy'); },
  };
  const browserVoice = () => T.voice() === 'browser' && canRecognize;
  const handsFree = () => getState().settings.handsFree !== false && !browserVoice();
  const listening = () => mic.state === 'on' && !paused;

  let waitTimer = null, micStats = null, rec = null, limitTimer = null, startedAt = 0, alive = true;
  let paused = false, asleep = false, armAcc = 0, quietIdle = 0, autoStarted = false, guardUntil = 0;
  let series = [], lastSample = -1, frozen = null, replay = null, smoothY = 0.5, raf = 0;

  // ---------- states and words on screen ----------
  function set(s, keepStatus = false) {
    T.state = s;
    el.dataset.state = s;
    el.classList.toggle('live', s === 'live');
    el.classList.toggle('wait', s === 'wait');
    el.classList.toggle('busy', s === 'busy');
    armAcc = 0; quietIdle = 0;
    paint();
    if (s === 'idle' && !keepStatus) idleStatus();
  }
  function paint() {
    const s = T.state;
    const hf = handsFree();
    const armed = s === 'idle' && hf && listening();
    const off = s === 'idle' && hf && !listening();
    el.classList.toggle('armed', armed);
    el.classList.toggle('off', off);
    const lab = s === 'live' ? 'Tap when done' : s === 'wait' ? 'Waiting…' : s === 'busy' ? '…'
      : off ? (paused ? 'Paused' : asleep ? 'Tap to wake' : 'Tap to start') : armed ? 'Listening' : 'Tap to talk';
    label.textContent = lab;
    ico.textContent = s === 'live' ? '■' : s === 'wait' ? '⏳' : s === 'busy' ? '⏸' : off && asleep ? '😴' : '🎙️';
    btn.setAttribute('aria-label', lab);
    listenBtn.classList.toggle('hidden', !(hf && listening() && (s === 'idle' || s === 'busy')));
  }
  function idleStatus() {
    if (browserVoice()) return T.setStatus('Tap the mic and talk. Your words appear when you tap again.');
    if (!handsFree()) return T.setStatus('Tap the mic for the live meter, then press <b>fn</b> and talk. Kivi types when you press fn again.');
    if (mic.state === 'denied' || mic.state === 'error') return T.setStatus(`<span style="color:var(--bad)">${esc(mic.error)}</span> You can still play: press fn and talk.`);
    if (paused) return T.setStatus('⏸ Listening paused. Tap the mic to listen again.');
    if (asleep) return T.setStatus('😴 The mic went to sleep after 2 quiet minutes. Tap the mic to wake it.');
    if (!listening()) return T.setStatus('Tap the mic once so Bolo can hear you. After that, just press <b>fn</b> and talk.');
    T.setStatus('<span class="live-dot"></span> Listening. Press <b>fn</b> and talk: the turn starts when you speak.');
  }
  k('book').textContent = fmt(Object.keys(getState().lexicon || {}).length);

  // ---------- mic on / off ----------
  async function arm() {
    if (!handsFree() || mic.state === 'on' || mic.state === 'starting') return;
    paused = false; asleep = false;
    unlockAudio();
    await mic.start();
    if (alive) { paint(); if (T.state === 'idle') idleStatus(); }
  }
  function pauseListening() {
    paused = true;
    if (T.state === 'live') cancel();
    mic.stop();
    paint(); if (T.state === 'idle') idleStatus();
  }
  function sleepMic() {
    asleep = true;
    mic.stop();
    paint(); idleStatus();
  }
  const offState = mic.on('state', () => { if (!alive) return; paint(); if (T.state === 'idle' && !T.touched) idleStatus(); });
  // After any click in this visit the browser lets us switch the mic on by ourselves.
  (async () => {
    if (!handsFree() || mic.state === 'on') return;
    let granted = false;
    try { granted = (await navigator.permissions?.query({ name: 'microphone' }))?.state === 'granted'; } catch { /* not supported */ }
    if (granted && navigator.userActivation?.hasBeenActive) arm();
  })();
  const onGesture = (e) => {
    if (!alive || !handsFree() || paused || mic.state === 'on' || mic.state === 'starting') return;
    if (e.target.closest?.('.talk-btn, [data-listen], .scrim')) return; // the buttons handle themselves
    arm();
  };
  document.addEventListener('pointerdown', onGesture, true);

  // ---------- every mic frame ----------
  const offLevel = mic.on('level', (e) => {
    if (!alive) return;
    const pn = pitchNorm(e.pitch);
    hist.push({ l: e.level, p: pn, s: e.speaking ? 1 : 0 }); hist.shift();
    const now = performance.now();
    if (T.state === 'live') {
      const t = (now - startedAt) / 1000;
      if (t - lastSample >= 0.05) { series.push({ t, l: e.level, p: pn, s: e.speaking ? 1 : 0 }); lastSample = t; }
      const ts = e.turn;
      if (ts) { k('sec').textContent = ts.seconds.toFixed(1); k('words').textContent = fmt(ts.seconds * 2.3); k('pauses').textContent = ts.pauses; }
      if (T.collected.length && handsFree() && e.silence > CHAPTER_END_S) { done('chapters'); return; }
      if (autoStarted && handsFree() && !T.limit && e.silence > QUIET_END_S) {
        if ((ts?.seconds || 0) < 2.5 && !T.collected.length) cancel(); else done('quiet');
      }
      handlers.live.forEach((fn) => fn(e));
      return;
    }
    if (T.state !== 'idle' || !handsFree() || T.hold || paused) return;
    // hands-free start: real speech, not our own sounds or the bots talking
    if (window.speechSynthesis?.speaking) guardUntil = now + 800;
    const guarded = now < fxClock.until || now < guardUntil;
    if (e.speaking && !guarded) armAcc += e.dt; else armAcc = Math.max(0, armAcc - e.dt * 0.5);
    if (armAcc >= ARM_S) { const pre = armAcc; armAcc = 0; start({ auto: true, preroll: pre }); return; }
    quietIdle = e.speaking ? 0 : quietIdle + e.dt;
    if (quietIdle > SLEEP_S) sleepMic();
  });

  // ---------- the ribbon ----------
  function fitCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(100, Math.round(wave.clientWidth * dpr)), hh = Math.max(30, Math.round(wave.clientHeight * dpr));
    if (wave.width !== w || wave.height !== hh) { wave.width = w; wave.height = hh; }
  }
  const ro = new ResizeObserver(fitCanvas);
  ro.observe(wave);
  function colors() {
    const css = getComputedStyle(el);
    return { c: css.getPropertyValue('--c').trim() || '#7aa2f7', good: css.getPropertyValue('--good').trim() || '#6fcf8e', text: css.getPropertyValue('--text').trim() || '#eee', dark: document.documentElement.dataset.theme !== 'light' };
  }
  // one ribbon band through points [{x, y, th}]
  function band(pts, fill, wob, t) {
    if (pts.length < 2) return;
    g.beginPath();
    pts.forEach((p, i) => { const y = p.y - p.th * (1 + wob * Math.sin(t * 2.2 + i * 0.13)); i ? g.lineTo(p.x, y) : g.moveTo(p.x, y); });
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; g.lineTo(p.x, p.y + p.th * (1 + wob * Math.cos(t * 1.9 + i * 0.11))); }
    g.closePath(); g.fillStyle = fill; g.fill();
  }
  function grad(w, c, a) {
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, hexA(c, a)); gr.addColorStop(0.5, `rgba(255,143,163,${a})`); gr.addColorStop(1, `rgba(179,136,255,${a})`);
    return gr;
  }
  // samples → points across the width
  function ribbonPts(samples, w, hh, x0 = 0, x1 = w) {
    const n = samples.length, mid = hh / 2;
    let y = 0.5;
    return samples.map((p, i) => {
      if (p.p != null) y = y * 0.7 + p.p * 0.3;
      const cy = mid - (y - 0.5) * hh * 0.55;
      const th = p.s ? Math.max(hh * 0.05, p.l * hh * 0.36) : Math.max(1, p.l * hh * 0.08);
      return { x: x0 + (n === 1 ? 0 : (i / (n - 1)) * (x1 - x0)), y: cy, th };
    });
  }
  function drawRibbon(now) {
    raf = requestAnimationFrame(drawRibbon);
    if (!wave.isConnected || !wave.width) return;
    const w = wave.width, hh = wave.height, t = reduceMotion() ? 0 : now / 1000;
    const C = colors();
    g.clearRect(0, 0, w, hh);
    g.globalCompositeOperation = C.dark ? 'lighter' : 'source-over';
    if (replay) drawReplay(now, w, hh, C);
    else if (T.state === 'wait' && frozen) drawPrint(frozen, w, hh, C, 0.55 + 0.25 * Math.sin(t * 6));
    else if (T.state === 'live') {
      const pts = ribbonPts(hist, w, hh);
      band(pts, grad(w, C.c, 0.22), 0.25, t);
      band(pts.map((p) => ({ ...p, th: p.th * 0.62 })), grad(w, C.c, 0.4), 0.18, t + 1);
      band(pts.map((p) => ({ ...p, th: p.th * 0.28 })), grad(w, C.c, 0.85), 0.1, t + 2);
    } else if (el.classList.contains('armed') || (T.state === 'idle' && !handsFree())) {
      // breathing line that still twitches when the mic hears something
      const last = hist.slice(-60), lv = Math.max(...last.map((p) => p.l));
      g.beginPath();
      for (let x = 0; x <= w; x += 4) { const y = hh / 2 + Math.sin(x / (w / 6) + t * 2) * (hh * 0.06 + lv * hh * 0.18) * (0.6 + 0.4 * Math.sin(t)); x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.strokeStyle = hexA(C.good, mic.state === 'on' ? 0.85 : 0.35); g.lineWidth = 2 * (window.devicePixelRatio || 1); g.stroke();
    } else {
      if (frozen && T.state === 'busy') { drawPrint(frozen, w, hh, C, 0.35); return; }
      g.fillStyle = hexA(C.text, 0.18); g.fillRect(0, hh / 2 - 1, w, 2);
    }
  }
  function drawPrint(ser, w, hh, C, a = 1) {
    const step = Math.max(1, Math.floor(ser.length / 400));
    const pts = ribbonPts(ser.filter((_, i) => i % step === 0), w, hh);
    band(pts, grad(w, C.c, 0.3 * a), 0, 0);
    band(pts.map((p) => ({ ...p, th: p.th * 0.4 })), grad(w, C.c, 0.8 * a), 0, 0);
  }

  // ---------- karaoke replay of what you just said ----------
  function startReplay(text, ser, dur) {
    const words = text.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'’-]+$/gu, '')).filter(Boolean);
    if (!words.length || ser.length < 6 || reduceMotion()) return;
    const segs = speechSegments(ser);
    const timed = alignWords(words, segs, dur);
    const gaps = [];
    for (let i = 1; i < segs.length; i++) { const gp = segs[i].start - segs[i - 1].end; if (gp >= 1.5) gaps.push({ t: (segs[i].start + segs[i - 1].end) / 2, len: gp }); }
    replay = { at: performance.now(), dur: Math.min(7, Math.max(2.8, dur * 0.45)) * 1000, total: Math.max(dur, 0.1), ser, timed, gaps };
  }
  function drawReplay(now, w, hh, C) {
    const R = replay, k2 = (now - R.at) / R.dur;
    if (k2 > 1.35) { replay = null; return; }
    const p = Math.min(1, k2), dpr = window.devicePixelRatio || 1;
    const px = p * w;
    drawPrint(R.ser, w, hh, C, 0.45);
    g.save(); g.beginPath(); g.rect(0, 0, px, hh); g.clip(); drawPrint(R.ser, w, hh, C, 1); g.restore();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = hexA(C.text, 0.8); g.fillRect(px - dpr, 0, 2 * dpr, hh);
    // pauses
    g.font = `700 ${10 * dpr}px ui-monospace, monospace`; g.fillStyle = hexA(C.text, 0.6);
    for (const gp of R.gaps) { const x = (gp.t / R.total) * w; if (x < px) g.fillText(`⏸${gp.len.toFixed(1)}s`, x - 18 * dpr, hh - 4 * dpr); }
    // the words around the playhead: current one big, the last few fading behind it
    const cur = p * R.total;
    const said = R.timed.filter((x) => x.t <= cur);
    const show = said.slice(-5);
    let x = Math.min(px + 8 * dpr, w - 10 * dpr);
    g.textAlign = 'right';
    for (let i = show.length - 1; i >= 0; i--) {
      const wd = show[i], last = i === show.length - 1, fill = isFillerWord(wd.w);
      const size = (last ? 17 : 13) * dpr;
      g.font = `${last ? 800 : 600} ${size}px -apple-system, system-ui, sans-serif`;
      g.fillStyle = fill ? '#ff6b6b' : last ? C.text : hexA(C.text, 0.25 + 0.12 * i);
      g.fillText(wd.w, x, hh / 2 + size * 0.35);
      x -= g.measureText(wd.w).width + 8 * dpr;
      if (x < 0) break;
    }
    g.textAlign = 'left';
  }

  // ---------- new word cards ----------
  function wordCards(analysis) {
    const st = getState();
    st.lexicon ||= {};
    const firstTurn = !Object.keys(st.lexicon).length;
    const { all, cards } = newWords(analysis.words || [], st.lexicon);
    if (!all.length) return;
    const day = dayKey();
    if (Object.keys(st.lexicon).length < 30000) all.forEach((w) => { st.lexicon[w] = day; });
    persist();
    const total = Object.keys(st.lexicon).length;
    const bk = k('book'); bk.textContent = fmt(total); bk.parentElement.classList.remove('bump'); void bk.offsetWidth; bk.parentElement.classList.add('bump');
    const show = firstTurn ? [{ w: `${all.length} words`, stars: 0, head: '📚 Word book started' }, ...cards.slice(0, 2)] : cards;
    if (!show.length) return;
    show.forEach((c, i) => {
      const card = h(`<div class="word-card s${c.stars}" style="animation-delay:${i * 0.35}s"><small>${c.head || 'NEW WORD'}</small><b>${esc(c.w)}</b>${c.stars ? `<span>${'★'.repeat(c.stars)}</span>` : ''}</div>`);
      cardsEl.append(card);
      setTimeout(() => { if (alive) sfx.coin(); }, 250 + i * 350);
      setTimeout(() => card.remove(), 4200 + i * 350);
    });
  }

  // ---------- a turn ----------
  async function start({ auto = false, preroll = 0 } = {}) {
    if (T.state !== 'idle') return;
    unlockAudio();
    if (!auto) sfx.start();
    autoStarted = auto;
    set('live');
    startedAt = performance.now() - preroll * 1000;
    series = []; lastSample = -1; frozen = null; replay = null;
    micStats = null;
    T.collected = [];
    cardsEl.innerHTML = '';
    if (browserVoice()) rec = recognize({ lang: T.lang, onInterim: (t) => { ta.value = t; } });
    paused = false; asleep = false;
    const ok = await mic.start();
    if (T.state !== 'live') return;
    if (ok) {
      mic.beginTurn(preroll);
      T.setStatus(rec ? 'Listening… tap the button when you finish.' : auto ? '<span class="live-dot rec"></span> Talking… press <b>fn</b> again when you finish.' : 'Meter is live. Press <b>fn</b> now and talk. Press fn again when done.');
    } else {
      T.setStatus(`<span style="color:var(--bad)">${esc(mic.error)}</span> You can still play: press fn and talk.`);
    }
    if (T.limit) {
      limitTimer = setInterval(() => {
        const left = Math.max(0, T.limit - (performance.now() - startedAt) / 1000);
        k('left').textContent = Math.ceil(left);
        if (left <= 0) { clearInterval(limitTimer); done('limit'); }
      }, 200);
    }
    handlers.start.forEach((fn) => fn());
  }

  // A hands-free start that was only noise: drop it quietly.
  function cancel() {
    if (T.state !== 'live') return;
    clearInterval(limitTimer);
    if (mic.turn) mic.endTurn();
    rec?.cancel(); rec = null;
    series = [];
    handlers.done.forEach((fn) => fn('cancel'));
    set('idle');
  }

  async function done(why = 'button') {
    if (T.state !== 'live') return;
    clearInterval(limitTimer);
    micStats = mic.turn ? mic.endTurn() : null;
    frozen = series.slice();
    set('wait');
    handlers.done.forEach((fn) => fn(why));
    if (rec) {
      T.setStatus('<span class="spinner"></span> Reading what you said…');
      const text = await rec.stop();
      rec = null;
      if (text) return submit({ text, source: 'browser' });
      T.setStatus('No words heard. Tap and try again.');
      return set('idle', true);
    }
    if (why === 'chapters' && T.collected.length) return submit({ text: '', source: 'kivi' });
    T.setStatus(`<span class="spinner"></span> ${why === 'limit' ? '<b>Time!</b> ' : ''}Waiting for Kivi… press <b>fn</b> to finish if you have not.`);
    clearTimeout(waitTimer);
    waitTimer = setTimeout(() => {
      if (T.state !== 'wait') return;
      if (T.collected.length) return submit({ text: '', source: 'kivi' }); // chapters already saved: score them
      set('idle', true);
      T.setStatus('No text arrived. Press fn so Kivi can type, or type here and press Enter.');
    }, WAIT_MS);
  }

  async function submit({ text, source }) {
    if (T.state === 'busy') return;
    // Chapter mode: text that arrives while still talking is saved, and the meter keeps running.
    if (T.collect && T.state === 'live') {
      if (text.trim()) T.collected.push(text.trim());
      input.clear();
      handlers.collect.forEach((fn) => fn(T.collected.length, text));
      if (handsFree()) T.setStatus(`<span class="live-dot rec"></span> Chapter ${T.collected.length} saved. Keep talking, or stay quiet ${CHAPTER_END_S} s to finish.`);
      return;
    }
    if (T.collected.length) { text = [...T.collected, text].filter((t) => t && t.trim()).join('\n'); T.collected = []; }
    if (!text.trim()) return set('idle');
    clearTimeout(waitTimer); clearInterval(limitTimer);
    if (T.state === 'live') { micStats = mic.turn ? mic.endTurn() : null; frozen = series.slice(); rec?.cancel(); rec = null; }
    const stats = micStats;
    const ser = frozen || [];
    micStats = null;
    set('busy');
    T.setStatus('');
    let res = null;
    if (T.record) {
      res = recordTurn({ game, text, mic: stats, source });
      if (res.counted) toast(`+${fmt(res.analysis.wordCount)} words · ${res.analysis.fillers.count} filler${res.analysis.fillers.count === 1 ? '' : 's'}`, '', 1800);
      else if (source === 'typed') toast('Typed turn: scored, but not added to words spoken', '', 2200);
      else if (res.plausible === false) toast('Too fast to be speech: not counted', '', 2400);
      if (res.levelUp) toast(`${res.levelUp.e} Level up: ${res.levelUp.name}!`, 'acc', 3500);
      res.newBadges?.forEach((b) => toast(`${b.e} Badge: ${b.name}`, 'acc', 3500));
    }
    if (stats?.heard && ser.length) startReplay(text, ser, ser[ser.length - 1].t);
    if (res?.counted) wordCards(res.analysis);
    T.touched = false;
    try { await handlers.turn?.({ text, source, mic: stats, res, analysis: res?.analysis }); }
    catch (e) { console.error(e); }
    if (T.state === 'busy' && !T.hold) set('idle', T.touched); // keep a message the game just showed
  }

  const input = attachKiviInput(ta, {
    onSubmit: submit,
    isBlocked: () => T.state === 'busy',
    onBurst: () => { if (T.state === 'wait' || T.state === 'live') T.setStatus('<span class="spinner"></span> Kivi is typing…'); },
  });

  btn.addEventListener('mousedown', (e) => e.preventDefault());
  btn.addEventListener('click', () => {
    if (T.state === 'live') return done();
    if (T.state !== 'idle') return;
    if (handsFree() && !listening()) return arm();
    start();
  });
  listenBtn.addEventListener('mousedown', (e) => e.preventDefault());
  listenBtn.addEventListener('click', pauseListening);
  wave.addEventListener('click', () => { replay = null; });

  T.start = start;
  T.done = done;
  T.submit = (text, source = 'typed') => submit({ text, source });
  T.destroy = () => {
    alive = false;
    clearTimeout(waitTimer); clearInterval(limitTimer); cancelAnimationFrame(raf);
    offLevel(); offState(); ro.disconnect(); rec?.cancel(); input.destroy();
    document.removeEventListener('pointerdown', onGesture, true);
    if (mic.turn) mic.endTurn();
  };
  set('idle');
  raf = requestAnimationFrame(drawRibbon);
  return T;
}

function hexA(c, a) {
  c = (c || '').trim();
  if (c.startsWith('#') && (c.length === 7 || c.length === 4)) {
    const f = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1);
    return `rgba(${parseInt(f.slice(0, 2), 16)},${parseInt(f.slice(2, 4), 16)},${parseInt(f.slice(4, 6), 16)},${a})`;
  }
  return c || `rgba(200,200,200,${a})`;
}
