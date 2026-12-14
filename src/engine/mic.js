// MicMeter: live loudness, speech start/end, pauses and seconds spoken. Text never comes from here (Kivi supplies it).
import { getState, persist } from './store.js';
import { pitchOf } from './voiceviz.js';

const NOISE_MAX = 0.04;   // a room is never louder than this: talking at the very start is not learned as noise
const PAUSE_S = 1.5;      // a gap longer than this counts as a pause
const HANGOVER_S = 0.3;   // speech must be quiet this long to end

class MicMeter {
  constructor() {
    this.state = 'off'; // off | starting | on | denied | error
    this.handlers = {};
    this.level = 0; this.rms = 0; this.speaking = false; this.pitch = null; this._pf = 0;
    this.noise = getState().settings.noise || null;
    this.turn = null;
    this.silence = 0;      // seconds since speech last ended (continuous)
    this.error = '';
  }
  on(type, fn) { (this.handlers[type] ||= new Set()).add(fn); return () => this.handlers[type]?.delete(fn); }
  emit(type, data) { this.handlers[type]?.forEach((fn) => { try { fn(data); } catch (e) { console.error(e); } }); }

  get threshold() { return Math.max((this.noise || 0.004) * 3, 0.012); }

  async start() {
    if (this.state === 'on') return true;
    if (this.state === 'starting') return this._starting;
    if (!navigator.mediaDevices?.getUserMedia) { this.state = 'error'; this.error = 'This browser has no microphone access. Open the site over https or localhost.'; this.emit('state', this.state); return false; }
    this.state = 'starting';
    this.emit('state', this.state);
    this._starting = (async () => {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx.state === 'suspended') {
          // Without a click in this visit the browser may keep audio paused: wake it on the next click.
          await Promise.race([this.ctx.resume(), new Promise((r) => setTimeout(r, 700))]);
          if (this.ctx.state === 'suspended') document.addEventListener('pointerdown', () => this.ctx?.resume(), { once: true, capture: true });
        }
        const src = this.ctx.createMediaStreamSource(this.stream);
        this.an = this.ctx.createAnalyser();
        this.an.fftSize = 1024;
        src.connect(this.an);
        this.buf = new Float32Array(this.an.fftSize);
        this.state = 'on';
        this.calib = this.noise ? null : [];
        this.last = performance.now();
        this.above = 0; this.below = 0;
        this._loop();
        this.emit('state', this.state);
        return true;
      } catch (e) {
        this.state = e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'denied' : 'error';
        this.error = this.state === 'denied'
          ? 'Microphone is blocked. Click the lock icon in the address bar, allow the microphone, then reload.'
          : 'No microphone found. Plug one in or check your sound settings.';
        this.emit('state', this.state);
        return false;
      }
    })();
    return this._starting;
  }

  stop() {
    cancelAnimationFrame(this.raf);
    clearInterval(this.iv);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close().catch(() => {});
    this.stream = this.ctx = this.an = null;
    this.state = 'off'; this.level = 0; this.speaking = false;
    this.emit('state', this.state);
  }

  _loop() {
    // rAF for smooth meters; an interval keeps timing exact when frames are throttled (long talks, background tabs).
    const tick = () => this._frame();
    const raf = () => { tick(); this.raf = requestAnimationFrame(raf); };
    this.raf = requestAnimationFrame(raf);
    this.iv = setInterval(() => { if (performance.now() - this.last > 150) tick(); }, 100); // frames throttled or tab hidden
  }

  _frame() {
    if (!this.an) return;
    const now = performance.now();
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    this.an.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(sum / this.buf.length);
    this.rms = rms;

    if (this.calib) { // first ~0.3 s: learn the room
      this.calib.push(rms);
      if (this.calib.length >= 18) { const s = [...this.calib].sort((a, b) => a - b); this.noise = Math.min(NOISE_MAX, Math.max(0.002, s[Math.floor(s.length / 2)])); this.calib = null; }
    }
    const th = this.threshold;
    if (!this.speaking && rms < th) this.noise = Math.min(NOISE_MAX, Math.max(0.002, (this.noise || rms) * 0.985 + rms * 0.015));

    const db = 20 * Math.log10(rms + 1e-8);
    this.level = Math.max(0, Math.min(1, (db + 62) / 48));

    if (rms > th) { this.above += dt; this.below = 0; } else { this.below += dt; this.above = 0; }
    // pitch only while voiced, every other frame (keeps the loop light)
    if (rms > th) { if ((this._pf ^= 1)) { const p = pitchOf(this.buf, this.ctx.sampleRate); this.pitch = p ? (this.pitch ? this.pitch * 0.6 + p * 0.4 : p) : this.pitch; } }
    else if (this.below > 0.25) this.pitch = null;
    let ended = false;
    if (!this.speaking && this.above >= 0.06) {
      this.speaking = true;
      this.heardOnce = true;
      const gap = this.silence;
      this.silence = 0;
      if (this.turn) {
        if (this.turn.firstSpeech == null) this.turn.firstSpeech = now;
        else if (gap >= PAUSE_S) { this.turn.pauses++; this.turn.longestPause = Math.max(this.turn.longestPause, gap); this.emit('pause', gap); }
      }
      this.emit('speechstart', { gap });
    } else if (this.speaking && this.below >= HANGOVER_S) {
      this.speaking = false;
      this.silence = this.below;
      ended = true;
      if (this.turn) this.turn.lastSpeech = now - this.below * 1000;
      this.emit('speechend', {});
    }
    if (!this.speaking && !ended && this.heardOnce) this.silence += dt;
    if (this.turn && this.speaking) this.turn.seconds += dt;
    this.emit('level', { level: this.level, pitch: this.pitch, speaking: this.speaking, silence: this.speaking ? 0 : this.silence, dt, turn: this.turnStats() });
  }

  // preroll: seconds already spoken before the turn began (hands-free start hears you first).
  beginTurn(preroll = 0) {
    const now = performance.now();
    this.turn = { started: now - preroll * 1000, firstSpeech: preroll ? now - preroll * 1000 : null, lastSpeech: null, seconds: preroll, pauses: 0, longestPause: 0 };
    this.silence = 0;
  }
  turnStats() {
    const t = this.turn;
    if (!t) return null;
    const end = this.speaking ? performance.now() : t.lastSpeech || performance.now();
    return {
      seconds: Math.round(t.seconds * 10) / 10,
      pauses: t.pauses,
      longestPause: Math.round(t.longestPause * 10) / 10,
      span: t.firstSpeech ? Math.round(((end - t.firstSpeech) / 1000) * 10) / 10 : 0,
      elapsed: Math.round(((performance.now() - t.started) / 1000) * 10) / 10,
      heard: t.firstSpeech != null,
    };
  }
  endTurn() { const s = this.turnStats(); this.turn = null; return s; }

  // Explicit 2-second calibration (Settings / Recalibrate button).
  async calibrate(ms = 2000) {
    if (!(await this.start())) return false;
    const vals = [];
    const off = this.on('level', () => vals.push(this.rms));
    await new Promise((r) => setTimeout(r, ms));
    off();
    vals.sort((a, b) => a - b);
    this.noise = Math.max(0.002, vals[Math.floor(vals.length * 0.6)] || 0.004);
    getState().settings.noise = this.noise;
    persist();
    return true;
  }
}

export const mic = new MicMeter();
