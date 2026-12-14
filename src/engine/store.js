// Store: everything saved in localStorage under one versioned key. Every read/write is guarded.
const KEY = 'bolo.v1';

const fresh = () => ({
  version: 1,
  profile: { words: 0, seconds: 0, turns: 0, xp: 0, streak: 0, bestStreak: 0, lastDay: null, badges: {}, created: Date.now() },
  turns: [],        // last 1,000 turns
  daily: {},        // last 90 days
  records: {},      // best value per record + date
  corpus: '',       // last 5,000 words
  remarks: {},      // GPT remarks by date (14 days)
  games: {},        // per-game progress
  rounds: [],       // last 500 game results (score100 per skill)
  excuses: [],      // Excuse Court memory: [{ c: cause, day }]
  lexicon: {},      // every word you have said in Bolo: { word: first day }
  settings: { theme: null, sound: true, voice: 'kivi', handsFree: true, noise: null, names: [], spokenLangs: ['English', 'Hindi'] },
});

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw);
    const base = fresh();
    return { ...base, ...s, profile: { ...base.profile, ...s.profile }, settings: { ...base.settings, ...s.settings } };
  } catch {
    return fresh();
  }
}

let state = typeof localStorage !== 'undefined' ? read() : fresh();
let timer = null;

export const getState = () => state;

export function persist(now = false) {
  clearTimeout(timer);
  const write = () => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Bolo: could not save progress', e); }
  };
  if (now) write(); else timer = setTimeout(write, 250);
}

export function gameData(id) {
  state.games[id] ||= {};
  return state.games[id];
}

export function setting(key, value) {
  if (value === undefined) return state.settings[key];
  state.settings[key] = value;
  persist();
  return value;
}

export function resetAll() {
  state = fresh();
  persist(true);
}

export function exportData() {
  return JSON.stringify(state, null, 2);
}

if (typeof window !== 'undefined') window.addEventListener('beforeunload', () => persist(true));
