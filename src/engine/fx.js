// FX: synthesized sounds (Web Audio, after first click), confetti and shake. Motion off under reduced-motion.
import { getState } from './store.js';
import { reducedMotion } from './ui.js';

let ctx = null;
function ac() {
  if (!getState().settings.sound) return null;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch { return null; }
}

// When our own sounds play, the hands-free mic must not mistake them for you talking.
export const fxClock = { until: 0 };
const busyFor = (sec) => { fxClock.until = Math.max(fxClock.until, performance.now() + sec * 1000 + 250); };

function tone({ f = 440, f2 = null, t = 0.12, type = 'sine', vol = 0.12, delay = 0 }) {
  const a = ac();
  if (!a) return;
  busyFor(delay + t);
  const o = a.createOscillator(), g = a.createGain();
  const s = a.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(f, s);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, s + t);
  g.gain.setValueAtTime(0.0001, s);
  g.gain.exponentialRampToValueAtTime(vol, s + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, s + t);
  o.connect(g).connect(a.destination);
  o.start(s);
  o.stop(s + t + 0.02);
}
function noise(t = 0.15, vol = 0.18, delay = 0) {
  const a = ac();
  if (!a) return;
  busyFor(delay + t);
  const buf = a.createBuffer(1, a.sampleRate * t, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = 900;
  g.gain.value = vol;
  src.buffer = buf;
  src.connect(f).connect(g).connect(a.destination);
  src.start(a.currentTime + delay);
}

export const sfx = {
  tick: (p = 0) => tone({ f: 520 + p * 40, t: 0.05, type: 'triangle', vol: 0.06 }),
  plank: (p = 0) => tone({ f: 300 + (p % 12) * 30, t: 0.07, type: 'square', vol: 0.035 }),
  snap: () => { noise(0.18, 0.25); tone({ f: 180, f2: 60, t: 0.2, type: 'sawtooth', vol: 0.06 }); },
  splash: () => { noise(0.5, 0.3); tone({ f: 400, f2: 80, t: 0.5, type: 'sine', vol: 0.08 }); },
  good: () => { tone({ f: 660, t: 0.09, type: 'triangle' }); tone({ f: 990, t: 0.12, type: 'triangle', delay: 0.08 }); },
  bad: () => tone({ f: 220, f2: 140, t: 0.22, type: 'sawtooth', vol: 0.07 }),
  stamp: () => { noise(0.12, 0.35); tone({ f: 90, f2: 50, t: 0.18, type: 'sine', vol: 0.25 }); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone({ f, t: 0.16, type: 'triangle', vol: 0.1, delay: i * 0.09 })),
  lose: () => [392, 330, 262].forEach((f, i) => tone({ f, t: 0.2, type: 'sine', vol: 0.1, delay: i * 0.13 })),
  coin: () => { tone({ f: 988, t: 0.06, type: 'square', vol: 0.05 }); tone({ f: 1319, t: 0.12, type: 'square', vol: 0.05, delay: 0.06 }); },
  start: () => { tone({ f: 440, t: 0.08, type: 'triangle' }); tone({ f: 880, t: 0.1, type: 'triangle', delay: 0.07 }); },
  roar: () => { noise(0.6, 0.3); tone({ f: 110, f2: 70, t: 0.6, type: 'sawtooth', vol: 0.12 }); },
};
export const unlockAudio = () => ac();

export function confetti(n = 120) {
  if (reducedMotion()) return;
  const c = document.createElement('canvas');
  c.className = 'confetti';
  c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio;
  document.body.append(c);
  const g = c.getContext('2d');
  g.scale(devicePixelRatio, devicePixelRatio);
  const colors = ['#e3cf87', '#7aa2f7', '#4fc4bb', '#f09a54', '#e57cb0', '#a48cf2', '#7fc96f'];
  const parts = Array.from({ length: n }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 200, y: innerHeight / 3, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 12 - 4,
    r: Math.random() * 6 + 4, c: colors[(Math.random() * colors.length) | 0], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3,
  }));
  const t0 = performance.now();
  (function frame(t) {
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.a += p.va;
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); g.restore();
    }
    if (t - t0 < 2600) requestAnimationFrame(frame); else c.remove();
  })(t0);
}

export function shake(el) {
  if (!el || reducedMotion()) return;
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}
