// Rewards: XP, levels, streak, badges, daily challenge.
import { getState } from './store.js';
import { dayKey, daysBetween, hash, rng } from './rng.js';
import { GAMES, SKILLS, allBadges } from '../games/registry.js';

export const LEVELS = [
  { min: 0, name: 'Chup Chaap', e: '🤐' },
  { min: 1000, name: 'Thoda Thoda', e: '🙂' },
  { min: 5000, name: 'Bak Bak', e: '😄' },
  { min: 20000, name: 'Storyteller', e: '📖' },
  { min: 50000, name: 'Mic Master', e: '🎤' },
];

export function levelFor(xp = getState().profile.xp) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].min) i++;
  const cur = LEVELS[i], next = LEVELS[i + 1] || null;
  const progress = next ? (xp - cur.min) / (next.min - cur.min) : 1;
  return { i, ...cur, next, progress, xp };
}

// XP = words × quality (0.5–1.5) from filler rate and word variety.
export function xpFor(a) {
  if (!a.wordCount) return 0;
  const q = Math.max(0.5, Math.min(1.5, 1 + (a.uniqueRate - 60) / 80 - a.fillers.per100 / 12));
  return Math.round(a.wordCount * q);
}

export function updateStreak(day = dayKey()) {
  const p = getState().profile;
  if (p.lastDay === day) return false;
  const gap = p.lastDay ? daysBetween(p.lastDay, day) : null;
  p.streak = gap === 1 ? p.streak + 1 : 1;
  p.bestStreak = Math.max(p.bestStreak || 0, p.streak);
  p.lastDay = day;
  return true;
}
export function currentStreak() {
  const p = getState().profile;
  if (!p.lastDay) return 0;
  return daysBetween(p.lastDay, dayKey()) <= 1 ? p.streak : 0;
}

const BADGES = () => Object.fromEntries(allBadges().map((b) => [b.id, b]));
// Award a badge once. Returns the badge if it is new.
export function award(id) {
  const p = getState().profile;
  if (p.badges[id]) return null;
  const b = BADGES()[id];
  if (!b) return null;
  p.badges[id] = dayKey();
  return b;
}

export function checkGlobalBadges(a, day = dayKey()) {
  const s = getState(), p = s.profile, out = [];
  const add = (id) => { const b = award(id); if (b) out.push(b); };
  if (p.words >= 1000) add('first-1000');
  if (p.words >= 10000) add('words-10k');
  if (a && a.wordCount >= 30 && a.fillers.count === 0) add('zero-filler');
  if (p.streak >= 7) add('streak-7');
  const langs = Object.keys(s.daily[day]?.langs || {}).filter((l) => l !== 'Hinglish');
  if (langs.length >= 3) add('three-langs');
  const played = new Set(s.rounds.map((r) => r.skill));
  if (SKILLS.every((k) => played.has(k.id))) add('all-skills');
  return out;
}

// Same daily challenge for everyone: hash of the local date.
export function dailyChallenge(day = dayKey()) {
  const r = rng(hash('daily:' + day));
  const game = GAMES[Math.floor(r() * GAMES.length)];
  return { game, seed: 'daily:' + day, day };
}
