// TextTools: pure functions, no DOM. Same text in = same numbers out.
import { FILLERS, HEDGES, CONNECTORS, STOP, COMMON, HINDI_ROMAN, NUMBER_WORDS } from './wordlists.js';

const WORD_RE = /[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const stripMarkdown = (t = '') =>
  String(t).replace(/\*\*|__|`|~~/g, '').replace(/^#{1,6}\s+/gm, '').replace(/^\s*>\s?/gm, '');

export const words = (t = '') => stripMarkdown(t).match(WORD_RE) || [];
export const norm = (w = '') => w.toLowerCase().replace(/’/g, "'").replace(/^'+|'+$/g, '');
export const lowerWords = (t) => words(t).map(norm);

export function sentences(t = '') {
  return stripMarkdown(t)
    .split(/(?<=[.!?।॥])\s+|\n+/u)
    .map((s) => s.replace(/^\s*([-*•]|\d+[.)])\s+/, '').trim())
    .filter((s) => words(s).length > 0);
}

// Phrase finder with Unicode word edges. Returns [{start, end, text, key}]
export function findPhrases(t, list) {
  const out = [];
  const src = String(t);
  for (const p of list) {
    const re = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${esc(p)}(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
    let m;
    while ((m = re.exec(src))) out.push({ start: m.index, end: m.index + m[0].length, text: m[0], key: p.toLowerCase() });
  }
  // "like," as a filler (comma right after)
  if (list === FILLERS) {
    const re = /(?<![\p{L}])like(?=,)/giu;
    let m;
    while ((m = re.exec(src))) out.push({ start: m.index, end: m.index + 4, text: m[0], key: 'like,' });
  }
  out.sort((a, b) => a.start - b.start || b.end - a.end);
  // drop overlaps (keep the longer, earlier phrase)
  const res = [];
  let lastEnd = -1;
  for (const o of out) if (o.start >= lastEnd) { res.push(o); lastEnd = o.end; }
  return res;
}

const countBy = (items) => items.reduce((m, i) => ((m[i.key] = (m[i.key] || 0) + 1), m), {});
const topKey = (m) => Object.entries(m).sort((a, b) => b[1] - a[1])[0] || null;

export function fillers(t, extra = []) {
  const items = findPhrases(t, extra.length ? [...FILLERS, ...extra] : FILLERS);
  const by = countBy(items);
  return { count: items.length, items, by, top: topKey(by) };
}
export function hedges(t) {
  const items = findPhrases(t, HEDGES);
  const by = countBy(items);
  return { count: items.length, items, by, top: topKey(by) };
}

// Unique words per 100, averaged over 50-word windows.
export function uniqueRate(lw) {
  if (!lw.length) return 0;
  if (lw.length <= 50) return Math.round((new Set(lw).size / lw.length) * 100);
  let sum = 0, n = 0;
  for (let i = 0; i + 50 <= lw.length; i += 25) { sum += new Set(lw.slice(i, i + 50)).size / 50; n++; }
  return Math.round((sum / n) * 100);
}

export function stem(w) {
  w = norm(w);
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ied')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('ly')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}
export function isCommon(w) {
  w = norm(w);
  if (COMMON.has(w)) return true;
  const s = stem(w);
  return COMMON.has(s) || COMMON.has(s + 'e') || COMMON.has(w.replace(/s$/, ''));
}
const isLatin = (w) => /^[a-z'’-]+$/i.test(w);
export const isRare = (w) => isLatin(w) && norm(w).length >= 6 && !isCommon(w) && !HINDI_ROMAN.has(norm(w));

export function levenshtein(a = '', b = '') {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
export const similarity = (a, b) => {
  const m = Math.max(a.length, b.length);
  return m ? 1 - levenshtein(a, b) / m : 1;
};

// Word-level alignment (LCS). Returns per-target flags + spoken extras.
export function alignWords(targetWords, spokenWords, fuzzy = 0) {
  const T = targetWords.map(norm), S = spokenWords.map(norm);
  const eq = (a, b) => a === b || (fuzzy > 0 && a.length > 3 && similarity(a, b) >= 1 - fuzzy);
  const dp = Array.from({ length: T.length + 1 }, () => new Array(S.length + 1).fill(0));
  for (let i = T.length - 1; i >= 0; i--)
    for (let j = S.length - 1; j >= 0; j--)
      dp[i][j] = eq(T[i], S[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const hit = new Array(T.length).fill(false);
  let i = 0, j = 0;
  while (i < T.length && j < S.length) {
    if (eq(T[i], S[j])) { hit[i] = true; i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  const matched = hit.filter(Boolean).length;
  return { hit, matched, accuracy: T.length ? matched / T.length : 0, extra: Math.max(0, S.length - matched) };
}

// Script detection
export const SCRIPTS = {
  latin: [[0x41, 0x5a], [0x61, 0x7a], [0xc0, 0x24f]],
  devanagari: [[0x900, 0x97f]], bengali: [[0x980, 0x9ff]], gurmukhi: [[0xa00, 0xa7f]], gujarati: [[0xa80, 0xaff]],
  tamil: [[0xb80, 0xbff]], telugu: [[0xc00, 0xc7f]], kannada: [[0xc80, 0xcff]], malayalam: [[0xd00, 0xd7f]],
};
export function scriptOfChar(ch) {
  const c = ch.codePointAt(0);
  for (const [name, ranges] of Object.entries(SCRIPTS)) for (const [a, b] of ranges) if (c >= a && c <= b) return name;
  return null;
}
export function scriptOfWord(w) {
  const counts = {};
  for (const ch of w) { const s = scriptOfChar(ch); if (s) counts[s] = (counts[s] || 0) + 1; }
  return topKey(counts)?.[0] || null;
}
export function scriptMix(t) {
  const counts = {};
  let total = 0;
  for (const ch of stripMarkdown(t)) { const s = scriptOfChar(ch); if (s) { counts[s] = (counts[s] || 0) + 1; total++; } }
  const share = {};
  for (const k in counts) share[k] = counts[k] / total;
  return { counts, share, total, dominant: topKey(counts)?.[0] || null };
}
export const LANG_OF_SCRIPT = { latin: 'English', devanagari: 'Hindi', gujarati: 'Gujarati', bengali: 'Bengali', gurmukhi: 'Punjabi', tamil: 'Tamil', telugu: 'Telugu', kannada: 'Kannada', malayalam: 'Malayalam' };

// Language mix by word: English, Hinglish (Roman Hindi), or a script language.
export function languageMix(ws) {
  const mix = {};
  for (const w of ws) {
    const s = scriptOfWord(w);
    if (!s) continue;
    const lang = s === 'latin' ? (HINDI_ROMAN.has(norm(w)) ? 'Hinglish' : 'English') : LANG_OF_SCRIPT[s];
    mix[lang] = (mix[lang] || 0) + 1;
  }
  return mix;
}

export function parseNumbers(t) {
  const out = [];
  const src = stripMarkdown(t).replace(/(\d),(\d{3})/g, '$1$2');
  for (const m of src.matchAll(/(?:₹|rs\.?\s?|inr\s?)?(\d+(?:\.\d+)?)\s*(k|lakh|hundred|thousand)?/giu)) {
    let n = parseFloat(m[1]);
    const mult = (m[2] || '').toLowerCase();
    if (mult === 'k' || mult === 'thousand') n *= 1000; else if (mult === 'lakh') n *= 100000; else if (mult === 'hundred') n *= 100;
    out.push({ value: n, index: m.index, money: /₹|rs|inr/i.test(m[0]) });
  }
  const ws = lowerWords(src);
  let acc = null;
  ws.forEach((w) => {
    if (w in NUMBER_WORDS && !['a', 'an', 'do'].includes(w)) {
      const v = NUMBER_WORDS[w];
      if (v === 100 || v === 1000) acc = (acc || 1) * v;
      else acc = (acc || 0) + v;
    } else if (acc !== null) { out.push({ value: acc, index: -1, money: false, word: true }); acc = null; }
  });
  if (acc !== null) out.push({ value: acc, index: -1, money: false, word: true });
  return out;
}

const STRONG_LINKS = ['because', 'so', 'therefore', 'for example', 'for instance', "that's why", 'that is why', 'which means', 'as a result', 'kyunki', 'isliye', 'क्योंकि', 'इसलिए'];
const contentSet = (s) => new Set(lowerWords(s).filter((w) => w.length >= 3 && !STOP.has(w)).map(stem));
// Coherence: % of sentences that connect to the one before (shared idea word or a linking word).
export function coherence(sents) {
  if (sents.length < 2) return null;
  let linked = 0;
  for (let i = 1; i < sents.length; i++) {
    const prev = contentSet(sents[i - 1]), cur = contentSet(sents[i]);
    const shares = [...cur].some((w) => prev.has(w));
    const start = lowerWords(sents[i]).slice(0, 3).join(' ');
    const starts = CONNECTORS.some((c) => start === c || start.startsWith(c + ' '));
    const strong = findPhrases(sents[i], STRONG_LINKS).length > 0;
    if (shares || starts || strong) linked++;
  }
  return Math.round((linked / (sents.length - 1)) * 100);
}

export function repeatedPhrases(lw, min = 3) {
  const counts = {};
  for (const n of [3, 2]) {
    for (let i = 0; i + n <= lw.length; i++) {
      const g = lw.slice(i, i + n);
      if (g.every((w) => STOP.has(w))) continue;
      const k = g.join(' ');
      counts[k] = (counts[k] || 0) + 1;
    }
  }
  const res = Object.entries(counts).filter(([, c]) => c >= min).sort((a, b) => b[1] - a[1]);
  // drop 2-grams that are inside a reported 3-gram
  return res.filter(([k], i) => !res.some(([k2], j) => j !== i && k2.length > k.length && k2.includes(k))).slice(0, 8);
}
export function topWords(lw, n = 10) {
  const c = {};
  for (const w of lw) if (w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)) c[w] = (c[w] || 0) + 1;
  return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, n);
}
export function longestCleanRun(t, fillerItems) {
  const src = String(t);
  let best = 0, last = 0;
  for (const f of fillerItems) { best = Math.max(best, words(src.slice(last, f.start)).length); last = f.end; }
  return Math.max(best, words(src.slice(last)).length);
}

// One call that gives every game and the stats page the same numbers.
export function analyze(text = '', mic = null) {
  const clean = stripMarkdown(text);
  const ws = words(clean);
  const lw = ws.map(norm);
  const sents = sentences(clean);
  const f = fillers(clean), h = hedges(clean);
  const n = lw.length;
  const per100 = (c) => (n ? Math.round((c / n) * 1000) / 10 : 0);
  const rare = [...new Set(lw.filter(isRare))];
  const seconds = mic?.seconds || 0;
  const mins = seconds / 60;
  return {
    text: clean, words: lw, wordCount: n, sentences: sents, sentenceCount: sents.length,
    avgSentenceLen: sents.length ? Math.round((n / sents.length) * 10) / 10 : 0,
    fillers: { ...f, per100: per100(f.count) }, hedges: { ...h, per100: per100(h.count) },
    uniqueRate: uniqueRate(lw), rareWords: rare, rareCount: rare.length,
    coherence: coherence(sents), questions: (clean.match(/\?/g) || []).length, exclaims: (clean.match(/!/g) || []).length,
    numbers: parseNumbers(clean).length, langMix: languageMix(ws), script: scriptMix(clean),
    cleanRun: longestCleanRun(clean, f.items),
    seconds: Math.round(seconds * 10) / 10,
    wpm: mins > 0.08 ? Math.round(n / mins) : null,
    pauses: mic ? mic.pauses : null,
    pausesPerMin: mic && mins > 0.08 ? Math.round((mic.pauses / mins) * 10) / 10 : null,
    longestPause: mic ? mic.longestPause : null,
  };
}

// HTML of the transcript with fillers/hedges marked (and optional extra marks).
export function markTranscript(text, { extra = [] } = {}) {
  const clean = stripMarkdown(text);
  const marks = [
    ...fillers(clean).items.map((i) => ({ ...i, cls: 'fl' })),
    ...hedges(clean).items.map((i) => ({ ...i, cls: 'hg' })),
    ...extra,
  ].sort((a, b) => a.start - b.start);
  let out = '', last = 0;
  for (const m of marks) {
    if (m.start < last) continue;
    out += escapeHtml(clean.slice(last, m.start)) + `<span class="${m.cls}">${escapeHtml(clean.slice(m.start, m.end))}</span>`;
    last = m.end;
  }
  return out + escapeHtml(clean.slice(last));
}
export const escapeHtml = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
