// The Kivi tray: talk button + live mic meter + the always-focused text box. Every game uses it the same way.
import { mic } from './mic.js';
import { attachKiviInput } from './kivi-input.js';
import { recordTurn } from './stats.js';
import { getState } from './store.js';
import { recognize, canRecognize } from './speech.js';
import { sfx, unlockAudio } from './fx.js';
import { h, toast, fmt } from './ui.js';

const WAIT_MS = 10000;

export function createTray({ game, lang = 'en-IN' } = {}) {
  const el = h(`
  <div class="tray" data-state="idle">
    <button class="talk-btn" type="button" aria-label="Tap to talk"><span class="ico">🎙️</span><small>Tap to talk</small></button>
    <div class="tray-mid">
      <div class="tray-top">
        <canvas class="wave" width="600" height="68" aria-hidden="true"></canvas>
        <div class="live-stats">
          <span><b data-k="sec">0.0</b>s spoken</span>
          <span>~<b data-k="words">0</b> words</span>
          <span><b data-k="pauses">0</b> pauses</span>
          <span class="limit hidden">⏳ <b data-k="left">0</b>s</span>
        </div>
      </div>
      <textarea rows="1" spellcheck="false" aria-label="Kivi text box" placeholder="Kivi types here · press fn, talk, press fn (or type and press Enter)"></textarea>
      <div class="tray-status" role="status"></div>
    </div>
  </div>`);
  const btn = el.querySelector('.talk-btn'), label = btn.querySelector('small'), ico = btn.querySelector('.ico');
  const ta = el.querySelector('textarea'), status = el.querySelector('.tray-status'), wave = el.querySelector('.wave');
  const limitEl = el.querySelector('.limit');
  const k = (n) => el.querySelector(`[data-k="${n}"]`);
  const g = wave.getContext('2d');
  const levels = new Array(60).fill(0);
  const handlers = { turn: null, start: new Set(), live: new Set(), done: new Set(), collect: new Set() };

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

  let waitTimer = null, micStats = null, rec = null, offLevel = null, limitTimer = null, startedAt = 0;

  function set(s, keepStatus = false) {
    T.state = s;
    el.dataset.state = s;
    el.classList.toggle('live', s === 'live');
    el.classList.toggle('wait', s === 'wait');
    el.classList.toggle('busy', s === 'busy');
    label.textContent = { idle: 'Tap to talk', live: 'Tap when done', wait: 'Waiting…', busy: '…' }[s];
    ico.textContent = { idle: '🎙️', live: '■', wait: '⏳', busy: '⏸' }[s];
    btn.setAttribute('aria-label', label.textContent);
    if (s === 'idle' && !keepStatus) {
      T.setStatus(T.voice() === 'browser' && canRecognize ? 'Tap the mic and talk. Your words appear when you tap again.' : 'Tap the mic for the live meter, then press <b>fn</b> and talk. Kivi types when you press fn again.');
    }
  }

  function drawWave() {
    const w = wave.width, hh = wave.height, n = levels.length, bw = w / n;
    g.clearRect(0, 0, w, hh);
    const css = getComputedStyle(el);
    g.fillStyle = T.state === 'live' ? (mic.speaking ? css.getPropertyValue('--good') || '#6fcf8e' : '#8a857b') : '#55524c';
    levels.forEach((v, i) => { const bh = Math.max(3, v * (hh - 8)); g.fillRect(i * bw + 1, (hh - bh) / 2, bw - 2, bh); });
  }
  drawWave();

  async function start() {
    if (T.state !== 'idle') return;
    unlockAudio();
    sfx.start();
    set('live');
    startedAt = performance.now();
    micStats = null;
    T.collected = [];
    if (T.voice() === 'browser' && canRecognize) {
      rec = recognize({ lang: T.lang, onInterim: (t) => { ta.value = t; } });
    }
    const ok = await mic.start();
    if (T.state !== 'live') return;
    if (ok) {
      mic.beginTurn();
      offLevel = mic.on('level', (e) => {
        levels.push(e.level); levels.shift(); drawWave();
        const ts = e.turn;
        if (ts) { k('sec').textContent = ts.seconds.toFixed(1); k('words').textContent = fmt(ts.seconds * 2.3); k('pauses').textContent = ts.pauses; }
        handlers.live.forEach((fn) => fn(e));
      });
      T.setStatus(rec ? 'Listening… tap the button when you finish.' : 'Meter is live. Press <b>fn</b> now and talk. Press fn again when done.');
    } else {
      T.setStatus(`<span style="color:var(--bad)">${mic.error}</span> You can still play: press fn and talk.`);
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

  async function done(why = 'button') {
    if (T.state !== 'live') return;
    clearInterval(limitTimer);
    micStats = mic.state === 'on' ? mic.endTurn() : null;
    offLevel?.(); offLevel = null;
    set('wait');
    handlers.done.forEach((fn) => fn(why));
    if (rec) {
      T.setStatus('<span class="spinner"></span> Reading what you said…');
      const text = await rec.stop();
      rec = null;
      if (text) return submit({ text, source: 'browser' });
      T.setStatus('No words heard. Tap and try again.');
      return set('idle');
    }
    T.setStatus(`<span class="spinner"></span> ${why === 'limit' ? '<b>Time!</b> ' : ''}Waiting for Kivi… press <b>fn</b> to finish if you have not.`);
    clearTimeout(waitTimer);
    waitTimer = setTimeout(() => {
      if (T.state !== 'wait') return;
      if (T.collected.length) return submit({ text: '', source: 'kivi' }); // chapters already saved: score them
      set('idle');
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
      return;
    }
    if (T.collected.length) { text = [...T.collected, text].filter((t) => t && t.trim()).join('\n'); T.collected = []; }
    if (!text.trim()) return set('idle');
    clearTimeout(waitTimer); clearInterval(limitTimer);
    if (T.state === 'live') { micStats = mic.state === 'on' ? mic.endTurn() : null; offLevel?.(); offLevel = null; rec?.cancel(); rec = null; }
    const stats = micStats;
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
  btn.addEventListener('click', () => (T.state === 'idle' ? start() : T.state === 'live' ? done() : null));

  T.start = start;
  T.done = done;
  T.submit = (text, source = 'typed') => submit({ text, source });
  T.destroy = () => { clearTimeout(waitTimer); clearInterval(limitTimer); offLevel?.(); rec?.cancel(); input.destroy(); if (mic.turn) mic.endTurn(); };
  set('idle');
  return T;
}
