// Pure helpers for the live tray: pitch from a mic buffer, speech segments, word timing for the replay,
// and "new word" cards. No DOM here so it can be tested.
import { STOP, COMMON, FILLERS } from './wordlists.js';

// Normalized autocorrelation pitch in Hz, or null when the sound is not voiced.
export function pitchOf(buf, sr, minHz = 75, maxHz = 450) {
  const n = buf.length;
  const minLag = Math.floor(sr / maxHz), maxLag = Math.min(Math.ceil(sr / minHz), n - 64);
  const W = n - maxLag;
  if (W < 64) return null;
  let e0 = 0;
  for (let i = 0; i < W; i++) e0 += buf[i] * buf[i];
  if (e0 < 1e-6) return null;
  const r = new Float32Array(maxLag + 1);
  let best = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0, e1 = 0;
    for (let i = 0; i < W; i++) { const b = buf[i + lag]; s += buf[i] * b; e1 += b * b; }
    r[lag] = e1 > 0 ? s / Math.sqrt(e0 * e1) : 0;
    if (r[lag] > best) best = r[lag];
  }
  if (best < 0.5) return null;
  // the first strong peak avoids octave mistakes
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (r[lag] >= best * 0.9 && r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1]) return sr / lag;
  }
  return null;
}

// Pitch (Hz) → 0..1 on a log scale, 80 Hz low voice to 400 Hz high voice.
export const pitchNorm = (hz) => (hz ? Math.max(0, Math.min(1, Math.log2(hz / 80) / Math.log2(5))) : null);

// series: [{ t (s since turn start), s (1 talking / 0 quiet) }] → [{ start, end }]
export function speechSegments(series) {
  const out = [];
  let cur = null;
  for (const p of series) {
    if (p.s && !cur) cur = { start: p.t, end: p.t };
    else if (p.s && cur) cur.end = p.t;
    else if (!p.s && cur) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out.filter((g) => g.end - g.start > 0.05);
}

// Spread the words across the moments you were talking, longer words take longer.
// Returns [{ w, t }] with t in seconds since the turn started.
export function alignWords(words, segs, total = 0) {
  if (!words.length) return [];
  const use = segs.length ? segs : [{ start: 0, end: Math.max(total, words.length * 0.4) }];
  const durs = use.map((g) => Math.max(0.05, g.end - g.start));
  const talk = durs.reduce((a, b) => a + b, 0);
  const wts = words.map((w) => w.length + 2);
  const sum = wts.reduce((a, b) => a + b, 0);
  let acc = 0;
  return words.map((w, i) => {
    const at = ((acc + wts[i] / 2) / sum) * talk; // middle of the word, in talking-seconds
    acc += wts[i];
    let left = at;
    for (let k = 0; k < use.length; k++) {
      if (left <= durs[k] || k === use.length - 1) return { w, t: use[k].start + Math.min(left, durs[k]) };
      left -= durs[k];
    }
    return { w, t: 0 };
  });
}

const FILLER_SET = new Set(FILLERS.filter((f) => !f.includes(' ')));
export const isFillerWord = (w) => FILLER_SET.has(w.toLowerCase().replace(/[^a-z']/g, ''));

// How special a word is: 1–4 stars.
export function wordStars(w) {
  const common = COMMON.has(w);
  if (!common && w.length >= 10) return 4;
  if (!common && w.length >= 7) return 3;
  if (!common || w.length >= 8) return 2;
  return 1;
}

// Words never said before in Bolo. Returns the best few as cards, best first.
export function newWords(words, lexicon = {}, max = 3) {
  const seen = new Set();
  const fresh = [];
  for (const raw of words) {
    const w = raw.toLowerCase().replace(/[^a-z'-]/g, '').replace(/^'+|'+$/g, '');
    if (w.length < 4 || seen.has(w) || lexicon[w] || STOP.has(w) || isFillerWord(w)) continue;
    seen.add(w);
    fresh.push({ w, stars: wordStars(w) });
  }
  fresh.sort((a, b) => b.stars - a.stars || b.w.length - a.w.length);
  return { all: fresh.map((x) => x.w), cards: fresh.filter((x) => x.stars >= 2).slice(0, max) };
}
