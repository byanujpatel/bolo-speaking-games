// Stats: records every turn and round, then answers "am I improving?" for the progress page and coach.
import { getState, persist } from './store.js';
import { analyze, lowerWords } from './text.js';
import { dayKey, lastNDays } from './rng.js';
import { gameById, SKILLS, GAMES } from '../games/registry.js';
import { xpFor, levelFor, updateStreak, checkGlobalBadges, award } from './rewards.js';

const listeners = new Set();
export const onStats = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const notify = (e) => listeners.forEach((fn) => fn(e));

// Metric definitions: how to read a turn, and which direction is better.
export const METRICS = {
  fillers: { label: 'Fillers', unit: 'per 100 words', better: 'down', of: (t) => (t.words ? (t.fillers / t.words) * 100 : null), weight: 'words' },
  hedges: { label: 'Hedges', unit: 'per 100 words', better: 'down', of: (t) => (t.words ? (t.hedges / t.words) * 100 : null), weight: 'words' },
  unique: { label: 'Word variety', unit: 'unique per 100', better: 'up', of: (t) => (t.scripted ? null : t.unique) },
  coherence: { label: 'Coherence', unit: '% linked sentences', better: 'up', of: (t) => (t.scripted ? null : t.coherence) },
  pauses: { label: 'Pauses', unit: 'per minute', better: 'down', of: (t) => (t.seconds >= 5 && t.pauses != null ? t.pauses / (t.seconds / 60) : null) },
  wpm: { label: 'Pace', unit: 'words / min', better: 'band', band: [110, 160], of: (t) => (t.scripted ? null : t.wpm) },
  sentLen: { label: 'Sentence length', unit: 'words', better: 'band', band: [8, 20], of: (t) => (t.sentences && !t.scripted ? t.words / t.sentences : null) },
  rare: { label: 'Rich words', unit: 'per 100 words', better: 'up', of: (t) => (t.words && !t.scripted ? (t.rare / t.words) * 100 : null) },
};

export function recordTurn({ game, text, mic = null, source = 'kivi' }) {
  const s = getState();
  const a = analyze(text, mic);
  const res = { analysis: a, xp: 0, newRecords: [], newBadges: [], counted: false, levelUp: null, source };
  if (!a.wordCount) return res;
  const plausible = !(mic && mic.seconds > 2 && a.wordCount / mic.seconds > 5);
  res.plausible = plausible;
  if (source === 'typed' || !plausible) { notify({ type: 'turn', res }); return res; }

  const day = dayKey();
  const g = gameById(game);
  const turn = {
    t: Date.now(), day, game, skill: g?.skill || null, words: a.wordCount, unique: a.uniqueRate, fillers: a.fillers.count,
    hedges: a.hedges.count, pauses: mic ? mic.pauses : null, seconds: mic?.seconds || 0, wpm: a.wpm, coherence: a.coherence,
    sentences: a.sentenceCount, rare: a.rareCount, questions: a.questions, lang: a.langMix, topFiller: a.fillers.top?.[0] || null,
    ...(g?.scripted ? { scripted: true } : {}), // read-aloud games: words count, style metrics do not
  };
  s.turns.push(turn);
  if (s.turns.length > 1000) s.turns.splice(0, s.turns.length - 1000);

  const d = (s.daily[day] ||= { words: 0, turns: 0, seconds: 0, fillers: 0, hedges: 0, pauses: 0, langs: {} });
  d.words += a.wordCount; d.turns++; d.seconds += turn.seconds; d.fillers += turn.fillers; d.hedges += turn.hedges; d.pauses += turn.pauses || 0;
  for (const [k, v] of Object.entries(a.langMix)) d.langs[k] = (d.langs[k] || 0) + v;
  const keep = new Set(lastNDays(90));
  for (const k of Object.keys(s.daily)) if (!keep.has(k)) delete s.daily[k];

  const before = levelFor();
  const p = s.profile;
  p.words += a.wordCount; p.seconds += turn.seconds; p.turns++;
  res.xp = xpFor(a);
  p.xp += res.xp;
  const after = levelFor();
  if (after.i > before.i) res.levelUp = after;
  updateStreak(day);

  const cw = (s.corpus + ' ' + a.text).trim().split(/\s+/);
  s.corpus = cw.slice(-5000).join(' ');
  // First day each word was used (for "new words this week"), capped at 6,000 words.
  s.vocab ||= {};
  for (const w of new Set(a.words)) if (w.length >= 3 && !(w in s.vocab) && !/^\d/.test(w)) s.vocab[w] = day;
  const vk = Object.keys(s.vocab);
  if (vk.length > 6000) for (const w of vk.slice(0, vk.length - 6000)) delete s.vocab[w];

  res.newRecords = bumpRecords({
    longestTurn: { v: a.wordCount, label: 'Longest turn', unit: 'words' },
    mostUnique: { v: new Set(a.words).size, label: 'Most different words in a turn', unit: 'words' },
    cleanRun: { v: a.cleanRun, label: 'Longest run without a filler', unit: 'words' },
    streak: { v: p.streak, label: 'Longest streak', unit: 'days' },
  });
  res.newBadges = checkGlobalBadges(a, day);
  res.counted = true;
  persist();
  notify({ type: 'turn', res });
  return res;
}

function bumpRecords(map, game = null) {
  const s = getState(), out = [];
  for (const [k, { v, label, unit, lower }] of Object.entries(map)) {
    if (v == null || Number.isNaN(v)) continue;
    const key = game ? `${game}:${k}` : k;
    const cur = s.records[key];
    const better = !cur || (lower ? v < cur.v : v > cur.v);
    if (better) {
      s.records[key] = { v, label, unit, day: dayKey(), game, lower: !!lower };
      if (cur && v !== 0) out.push({ key, label, v, unit, prev: cur.v });
    }
  }
  return out;
}

// A finished round of a game: its 0–100 score feeds skill grades; records and badges per game.
export function recordRound({ game, score100 = 0, stars = 0, records = {}, badges = [], manual = false }) {
  const s = getState();
  const g = gameById(game);
  const res = { newRecords: [], newBadges: [] };
  if (manual) return res;
  s.rounds.push({ t: Date.now(), day: dayKey(), game, skill: g?.skill, score: Math.round(score100), stars });
  if (s.rounds.length > 500) s.rounds.splice(0, s.rounds.length - 500);
  const gd = (s.games[game] ||= {});
  gd.plays = (gd.plays || 0) + 1;
  gd.best = Math.max(gd.best || 0, Math.round(score100));
  res.newRecords = bumpRecords(records, game);
  for (const id of badges) { const b = award(id); if (b) res.newBadges.push(b); }
  res.newBadges.push(...checkGlobalBadges(null));
  persist();
  notify({ type: 'round', res });
  return res;
}

// ---------- Reading the data ----------
// How a change reads: points for % metrics (coherence, variety), percent for the rest.
export function changeText(t) {
  if (t.change == null || t.diff == null) return '';
  if (t.key === 'coherence' || t.key === 'unique') { const pts = Math.round(Math.abs(t.diff)); return `${pts} point${pts === 1 ? '' : 's'}`; }
  return `${Math.min(999, Math.round(Math.abs(t.change) * 100))}%`;
}

export const spokenTurns = (min = 5) => getState().turns.filter((t) => t.words >= min);

export function totals() {
  const s = getState(), p = s.profile, today = dayKey();
  const week = lastNDays(7).reduce((n, k) => n + (s.daily[k]?.words || 0), 0);
  return { words: p.words, today: s.daily[today]?.words || 0, week, seconds: p.seconds, turns: p.turns, xp: p.xp, level: levelFor(p.xp) };
}

// Average of a metric over a set of turns (word-weighted where it makes sense).
export function avgMetric(turns, key) {
  const m = METRICS[key];
  if (m.weight === 'words') {
    const n = turns.reduce((a, t) => a + t.words, 0);
    if (!n) return null;
    const c = turns.reduce((a, t) => a + (key === 'fillers' ? t.fillers : t.hedges), 0);
    return (c / n) * 100;
  }
  const vals = turns.map(m.of).filter((v) => v != null && !Number.isNaN(v));
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

// Compare your latest turns with the ones before them.
export function trend(key, turns = spokenTurns()) {
  const n = Math.min(10, Math.floor(turns.length / 2));
  const recent = turns.slice(-Math.max(n, 1));
  const now = avgMetric(recent, key);
  if (n < 2) return { key, now, before: null, change: null, verdict: 'new', n: recent.length };
  const before = avgMetric(turns.slice(-2 * n, -n), key);
  if (now == null || before == null) return { key, now, before, change: null, verdict: 'new', n };
  const m = METRICS[key];
  let verdict = 'flat';
  const change = before ? (now - before) / Math.abs(before) : 0;
  const diff = now - before;
  if (m.better === 'band') {
    const dist = (v) => (v < m.band[0] ? m.band[0] - v : v > m.band[1] ? v - m.band[1] : 0);
    const d0 = dist(before), d1 = dist(now);
    verdict = d1 < d0 - 0.5 ? 'better' : d1 > d0 + 0.5 ? 'worse' : 'flat';
  } else if (Math.abs(change) >= 0.08 && Math.abs(diff) >= 0.3) {
    verdict = (m.better === 'up') === diff > 0 ? 'better' : 'worse';
  }
  return { key, now, before, change, diff, verdict, n };
}

export function series(key, count = 20) {
  return spokenTurns().slice(-count).map(METRICS[key].of);
}

export function dailyWords(days = 14) {
  const s = getState();
  return lastNDays(days).map((k) => ({ day: k, words: s.daily[k]?.words || 0 }));
}

const GRADE = (v) => (v == null ? null : v >= 90 ? 'A+' : v >= 80 ? 'A' : v >= 65 ? 'B' : v >= 50 ? 'C' : 'D');
export function skillGrades() {
  const s = getState(), out = {};
  for (const k of SKILLS) {
    const r = s.rounds.filter((x) => x.skill === k.id).slice(-10);
    const avg = r.length ? r.reduce((a, b) => a + b.score, 0) / r.length : null;
    out[k.id] = { avg, grade: GRADE(avg), rounds: s.rounds.filter((x) => x.skill === k.id).length };
  }
  return out;
}

export function wordPatterns() {
  const s = getState();
  const lw = lowerWords(s.corpus);
  const weekTurns = s.turns.filter((t) => lastNDays(7).includes(t.day));
  const fillerCounts = {};
  // re-count fillers by word from corpus for "#1 filler"
  return { lw, weekTurns, fillerCounts };
}

export function langTotals(days = 7) {
  const s = getState(), out = {};
  for (const k of lastNDays(days)) for (const [l, v] of Object.entries(s.daily[k]?.langs || {})) out[l] = (out[l] || 0) + v;
  return out;
}

export function lastPlayed(n = 4) {
  const seen = new Set(), out = [];
  for (const r of [...getState().rounds].reverse()) {
    if (seen.has(r.game)) continue;
    seen.add(r.game);
    const g = gameById(r.game);
    if (g) out.push({ game: g, score: r.score, t: r.t });
    if (out.length >= n) break;
  }
  return out;
}

export const builtGames = () => GAMES;
