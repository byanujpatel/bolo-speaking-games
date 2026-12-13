// Coach: turns your numbers into 3 crisp actions, each linked to the game that trains it.
import { getState } from './store.js';
import { fillers, hedges, lowerWords, repeatedPhrases, topWords } from './text.js';
import { spokenTurns, avgMetric, trend, skillGrades, METRICS, changeText } from './stats.js';
import { SKILLS, gameById, gamesForSkill } from '../games/registry.js';

const r1 = (v) => Math.round(v * 10) / 10;

export function coachTips(limit = 3) {
  const s = getState();
  const turns = spokenTurns().slice(-15);
  const tips = [];
  const add = (sev, tip) => tips.push({ sev, ...tip, game: gameById(tip.game) });

  if (turns.length < 2) {
    return [
      { e: '🎙️', title: 'Take the 30-second check', body: 'Talk about anything for 30 seconds. You will get your first numbers and a skill to start with.', link: '#/check', cta: 'Start check' },
      { e: '🌉', title: 'Build your first bridge', body: 'Word Bridge turns every word into a plank. It is the fastest way to see your filler habit.', game: gameById('word-bridge') },
      { e: '🐯', title: 'Outrun the tiger', body: 'Keep Talking trains you to keep going without long pauses.', game: gameById('tiger') },
    ].slice(0, limit);
  }

  const recentText = s.corpus.split(/\s+/).slice(-2500).join(' ');
  const f = fillers(recentText), hg = hedges(recentText);
  const lw = lowerWords(recentText);

  const fr = avgMetric(turns, 'fillers');
  if (fr != null && fr > 1 && f.top) {
    add(fr * 15, { e: '🧹', title: `Cut “${f.top[0]}”`, game: 'word-bridge',
      body: `You said it <b>${f.top[1]} times</b> lately (${r1(fr)} fillers per 100 words). When you feel it coming, close your mouth for one beat instead.` });
  }
  const pm = avgMetric(turns, 'pauses');
  if (pm != null && pm > 2) {
    add(pm * 12, { e: '⏸️', title: 'Talk through the gaps', game: 'tiger',
      body: `You pause <b>${r1(pm)} times a minute</b>. Before you start, plan your next two points so you always know what comes next.` });
  }
  const un = avgMetric(turns, 'unique');
  if (un != null && un < 58) {
    const tw = topWords(lw, 1)[0];
    add((62 - un) * 4, { e: '🔁', title: 'Use more different words', game: 'word-upgrade',
      body: `Only <b>${Math.round(un)} of every 100</b> words are different.${tw ? ` “${tw[0]}” came up <b>${tw[1]} times</b>.` : ''} Swap your most-used word for a sharper one.` });
  }
  const coh = avgMetric(turns, 'coherence');
  if (coh != null && coh < 65) {
    add((72 - coh) * 2, { e: '🔗', title: 'Link your sentences', game: 'answer-thali',
      body: `Only <b>${Math.round(coh)}%</b> of your sentences connect to the one before. Start the next one with “because”, “so” or “for example”.` });
  }
  const hr = avgMetric(turns, 'hedges');
  if (hr != null && hr > 1.2 && hg.top) {
    add(hr * 14, { e: '💪', title: 'Sound sure', game: 'permission',
      body: `You hedge <b>${r1(hr)} times per 100 words</b> (top: “${hg.top[0]}”). Say your point first, then give one reason.` });
  }
  const sl = avgMetric(turns, 'sentLen');
  if (sl != null && sl > 24) {
    add((sl - 20) * 4, { e: '✂️', title: 'Shorter sentences', game: 'dadi-explainer',
      body: `Your sentences run <b>${Math.round(sl)} words</b> on average. Aim for 8–20: one idea per sentence.` });
  }
  const wpm = avgMetric(turns, 'wpm');
  if (wpm != null && wpm > 178) add((wpm - 160) * 1.5, { e: '🐢', title: 'Slow down a little', game: 'echo', body: `You talk at <b>${Math.round(wpm)} words a minute</b>. 130–160 is easier to follow. Breathe at every full stop.` });
  if (wpm != null && wpm < 95) add((110 - wpm) * 1.5, { e: '🐇', title: 'Pick up the pace', game: 'perfect-30', body: `You talk at <b>${Math.round(wpm)} words a minute</b>. Aim for 110–160 so you sound sure.` });
  const avgWords = turns.reduce((a, t) => a + t.words, 0) / turns.length;
  if (avgWords < 40) add((45 - avgWords) * 1.5, { e: '📏', title: 'Talk longer', game: 'jam', body: `Your turns average <b>${Math.round(avgWords)} words</b>. Aim for 60+: say your point, a reason and an example.` });
  const rp = repeatedPhrases(lw, 4)[0];
  if (rp) add(rp[1] * 7, { e: '🔂', title: `Retire “${rp[0]}”`, game: 'kahani-chain', body: `You used this phrase <b>${rp[1]} times</b>. Find two new ways to say it.` });

  const grades = skillGrades();
  const weak = Object.entries(grades).filter(([, g]) => g.avg != null && g.rounds >= 2).sort((a, b) => a[1].avg - b[1].avg)[0];
  if (weak && weak[1].avg < 65) {
    const sk = SKILLS.find((k) => k.id === weak[0]);
    const best = gamesForSkill(sk.id)[0];
    add((70 - weak[1].avg) * 1.6, { e: sk.emoji, title: `Your weakest skill: ${sk.name}`, game: best.id, body: `Your recent ${sk.name} games average <b>${Math.round(weak[1].avg)}/100</b>. Two rounds of ${best.short || best.name} a day will move it.` });
  }
  const untried = SKILLS.filter((k) => !grades[k.id].rounds);
  if (untried.length) {
    const k = untried[0];
    add(12, { e: k.emoji, title: `Try ${k.name}`, game: gamesForSkill(k.id)[0].id, body: `You have not trained ${k.name.toLowerCase()} yet: ${k.goal.toLowerCase()}.` });
  }
  tips.sort((a, b) => b.sev - a.sev);
  const seen = new Set();
  return tips.filter((t) => (seen.has(t.game?.id) ? false : seen.add(t.game?.id))).slice(0, limit);
}

// One-line "am I improving?" summary.
export function summaryLine() {
  const turns = spokenTurns();
  if (turns.length < 4) return `Play ${4 - turns.length} more turn${turns.length === 3 ? '' : 's'} to see if you are improving.`;
  const parts = [];
  for (const k of ['fillers', 'coherence', 'unique', 'pauses', 'hedges']) {
    const t = trend(k, turns);
    if (t.verdict === 'better' || t.verdict === 'worse') parts.push(t);
  }
  if (!parts.length) return `Steady over your last ${Math.min(10, Math.floor(turns.length / 2))} turns. Push one habit this week: pick a tip below.`;
  parts.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const say = (t) => {
    const m = METRICS[t.key];
    const dir = t.diff < 0 ? 'down' : 'up';
    return `${m.label} ${dir} ${changeText(t)}`;
  };
  const best = parts.filter((p) => p.verdict === 'better').slice(0, 2).map(say);
  const worse = parts.filter((p) => p.verdict === 'worse').slice(0, 1).map(say);
  const n = parts[0].n;
  let line = best.length ? `${best.join(' and ')} over your last ${n} turns.` : '';
  if (worse.length) line += `${line ? ' ' : ''}Watch out: ${worse[0].toLowerCase()}.`;
  return line;
}

// One crisp tip for the turn that just happened.
export function turnTip(a) {
  if (!a || !a.wordCount) return { e: '🎙️', title: 'Nothing came through', body: 'Press fn, talk, then press fn again so Kivi can type it here.' };
  const fTop = a.fillers.top;
  if (a.fillers.count >= 2 && fTop) {
    const list = Object.keys(a.fillers.by).slice(0, 3).map((w) => `“${w}”`).join(', ');
    return { e: '🧹', title: fTop[1] > 1 ? `Fix next: “${fTop[0]}” × ${fTop[1]}` : `Fix next: ${list}`, body: 'Pause silently instead. A one-second silence sounds more confident than a filler.' };
  }
  if (a.longestPause != null && a.longestPause >= 3) return { e: '⏸️', title: `Longest pause: ${a.longestPause}s`, body: 'Plan your next point while you finish the current one, and keep a linking word ready: “because”, “so”, “for example”.' };
  if (a.coherence != null && a.coherence < 50 && a.sentenceCount >= 3) return { e: '🔗', title: `Only ${a.coherence}% of sentences connect`, body: 'Start your next sentence with “because”, “so” or “for example” to tie ideas together.' };
  if (a.hedges.count >= 2) return { e: '💪', title: `Drop “${a.hedges.top[0]}”`, body: `You hedged ${a.hedges.count} times. Say your point straight, then back it with one reason.` };
  if (a.avgSentenceLen > 25) return { e: '✂️', title: `${Math.round(a.avgSentenceLen)}-word sentences`, body: 'Break long sentences in two. One idea per sentence.' };
  if (a.wordCount >= 40 && a.uniqueRate < 55) { const tw = topWords(a.words, 1)[0]; return { e: '🔁', title: 'Repeat less', body: tw ? `“${tw[0]}” came up ${tw[1]} times. Swap in a different word next time.` : 'Try a different word each time you repeat an idea.' }; }
  if (a.wordCount < 25) return { e: '📏', title: 'Say more', body: 'Aim for 40+ words: your point, one reason and one example.' };
  if (a.wpm && a.wpm > 180) return { e: '🐢', title: `${a.wpm} words a minute is fast`, body: 'Slow down to 130–160 and breathe at every full stop.' };
  return { e: '🌟', title: 'Clean turn', body: a.coherence != null && a.coherence < 80 ? 'Next level: add one example with “for example…”.' : 'Next level: use one word you rarely use.' };
}

// This turn vs your usual, for the result screen.
export function vsUsual(a) {
  const prev = spokenTurns().slice(-21, -1);
  if (prev.length < 3 || !a?.wordCount) return {};
  const usual = {
    fillers: avgMetric(prev, 'fillers'), unique: avgMetric(prev, 'unique'), coherence: avgMetric(prev, 'coherence'),
    wpm: avgMetric(prev, 'wpm'), hedges: avgMetric(prev, 'hedges'),
  };
  const now = { fillers: a.fillers.per100, unique: a.uniqueRate, coherence: a.coherence, wpm: a.wpm, hedges: a.hedges.per100 };
  const out = {};
  for (const k in usual) {
    if (usual[k] == null || now[k] == null) continue;
    const m = METRICS[k];
    const diff = now[k] - usual[k];
    let good = null;
    if (m.better === 'up') good = diff > 0.5 ? true : diff < -0.5 ? false : null;
    else if (m.better === 'down') good = diff < -0.3 ? true : diff > 0.3 ? false : null;
    out[k] = { usual: usual[k], now: now[k], diff, good };
  }
  return out;
}
