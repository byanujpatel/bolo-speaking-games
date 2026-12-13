// Talk City "keep coming back" rules: combo, events, ghost, daily streak, quests, top 10. All pure.
import { rng, daysBetween, hash } from '../engine/rng.js';

export const COMBO_STEP = 10; // seconds of non-stop talk per combo level
export const COMBO_MAX = 5;
export const comboOf = (streakSec) => Math.min(COMBO_MAX, 1 + Math.floor(Math.max(0, streakSec) / COMBO_STEP));

export const VIP_WORDS = ['adventure', 'remember', 'beautiful', 'suddenly', 'festival', 'delicious', 'neighbour', 'brave', 'secret', 'tiny', 'midnight', 'grandmother', 'rain', 'surprise', 'journey', 'laugh', 'dream', 'market', 'train', 'mistake'];
export const EVENTS = {
  golden: { e: '⭐', name: 'Golden crane', len: 15, how: 'Talk non-stop: double floors!' },
  monsoon: { e: '🌧️', name: 'Monsoon', len: 20, how: 'Any pause now drops 2 floors' },
  vip: { e: '🎤', name: 'VIP word', len: 25, how: 'Say this word for a bonus tower' },
};
export const MONSOON_BONUS = 80;
export const VIP_BONUS = 100;

// Event plan for a run: talk-second marks, seeded so the Daily City is the same for everyone.
export function planEvents(seed, goalSec) {
  const r = rng(`ev:${seed}`);
  const out = [];
  const kinds = ['golden', 'monsoon', 'vip'];
  let t = 18 + Math.floor(r() * 8);
  let k = Math.floor(r() * 3);
  while (t < Math.max(goalSec, 60) + 120) {
    const kind = kinds[k++ % 3];
    out.push({ at: t, kind, word: kind === 'vip' ? VIP_WORDS[Math.floor(r() * VIP_WORDS.length)] : null });
    t += 38 + Math.floor(r() * 18);
  }
  return out;
}
export const vipHit = (words, word) => !!word && (words || []).some((w) => w.toLowerCase().replace(/[^a-z]/g, '') === word || w.toLowerCase().startsWith(word));

// Ghost: floors at each whole second of the best run. Positive = ahead.
export function ghostDelta(timeline, sec, floors) {
  if (!timeline?.length) return null;
  const g = timeline[Math.min(timeline.length - 1, Math.max(0, Math.floor(sec)))];
  return floors - g;
}

// Daily streak with one freeze a week (a single missed day is forgiven once per week).
const weekOf = (day) => Math.floor(daysBetween('2026-01-05', day) / 7);
export function nextStreak(prev = {}, day) {
  const p = { n: 0, last: null, freezeWeek: null, ...prev };
  if (p.last === day) return { ...p, froze: false };
  const gap = p.last ? daysBetween(p.last, day) : 99;
  if (gap === 1) return { ...p, n: p.n + 1, last: day, froze: false };
  if (gap === 2 && p.freezeWeek !== weekOf(day)) return { ...p, n: p.n + 1, last: day, freezeWeek: weekOf(day), froze: true };
  return { ...p, n: 1, last: day, froze: false };
}
export function streakNow(p = {}, today) {
  if (!p.last) return 0;
  const gap = daysBetween(p.last, today);
  if (gap <= 1) return p.n;
  if (gap === 2 && p.freezeWeek !== weekOf(today)) return p.n; // still savable today
  return 0;
}

// Daily goal for the Daily City rotates 1 → 3 → 5 min.
export const dailyGoalIndex = (day) => hash(`goal:${day}`) % 3;

// Quests: 3 a day, the same for everyone that day.
export const QUEST_POOL = [
  { id: 'talk', e: '🗣️', make: (r) => { const n = [60, 120, 180][Math.floor(r() * 3)]; return { n, text: `Talk ${n / 60} min today (all runs)` }; }, prog: (q, run, today) => [Math.min(today.sec, q.n), q.n] },
  { id: 'combo', e: '🔥', make: (r) => { const n = 3 + Math.floor(r() * 2); return { n, text: `Reach combo ×${n}` }; }, prog: (q, run) => [Math.min(run.maxCombo, q.n), q.n] },
  { id: 'clean', e: '✨', make: () => ({ n: 1, text: 'A run of 40+ words with at most 1 filler' }), prog: (q, run) => [run.words >= 40 && run.fillers <= 1 ? 1 : 0, 1] },
  { id: 'goal', e: '🏁', make: () => ({ n: 1, text: 'Reach your goal time' }), prog: (q, run) => [run.reached ? 1 : 0, 1] },
  { id: 'nodrop', e: '🧱', make: () => ({ n: 1, text: 'Talk 1 min without losing a floor' }), prog: (q, run) => [run.talkSec >= 60 && run.drops === 0 ? 1 : 0, 1] },
  { id: 'monsoon', e: '🌧️', make: () => ({ n: 1, text: 'Survive a monsoon' }), prog: (q, run) => [run.monsoon ? 1 : 0, 1] },
  { id: 'vip', e: '🎤', make: () => ({ n: 1, text: 'Say a VIP word' }), prog: (q, run) => [run.vip ? 1 : 0, 1] },
  { id: 'floors', e: '🏗️', make: (r) => { const n = [40, 60, 90][Math.floor(r() * 3)]; return { n, text: `Build ${n} floors in one run` }; }, prog: (q, run) => [Math.min(run.floors, q.n), q.n] },
  { id: 'beat', e: '👻', make: () => ({ n: 1, text: 'Beat your best score' }), prog: (q, run) => [run.beatBest ? 1 : 0, 1] },
];
export function questsFor(day) {
  const r = rng(`quests:${day}`);
  const pool = [...QUEST_POOL];
  const out = [];
  while (out.length < 3) { const q = pool.splice(Math.floor(r() * pool.length), 1)[0]; out.push({ id: q.id, e: q.e, ...q.make(r) }); }
  return out;
}
// Update saved quest state after a run. Returns the quests that just finished.
export function updateQuests(state, day, run, today) {
  const s = state?.day === day ? state : { day, list: questsFor(day).map((q) => ({ ...q, have: 0, done: false })) };
  const fresh = [];
  for (const q of s.list) {
    if (q.done) continue;
    const def = QUEST_POOL.find((d) => d.id === q.id);
    const [have, need] = def.prog(q, run, today);
    q.have = Math.max(q.have || 0, have);
    if (q.have >= need) { q.done = true; fresh.push(q); }
  }
  return { state: s, fresh, allDone: s.list.every((q) => q.done) };
}
export const questView = (state, day) => (state?.day === day ? state.list : questsFor(day).map((q) => ({ ...q, have: 0, done: false })));

// Personal top 10. Returns the new list and this run's rank (1-based, 0 if it missed the board).
export function addTop(list = [], entry, max = 10) {
  const all = [...list, entry].sort((a, b) => b.pts - a.pts || a.at - b.at);
  const top = all.slice(0, max);
  return { list: top, rank: top.indexOf(entry) + 1 };
}

// Result line that makes you press "Build again".
export function nearMiss(points, prevBest) {
  if (!prevBest) return { kind: 'first', text: 'Your first city! Now beat it.' };
  if (points > prevBest) return { kind: 'best', text: `NEW BEST! +${points - prevBest} over your old record` };
  const gap = prevBest - points;
  if (gap <= prevBest * 0.2) return { kind: 'close', text: `So close! Only ${gap} points short of your best` };
  return { kind: 'far', text: `Your best is ${prevBest}. Talk longer without pauses to catch it.` };
}
