import { describe, it, expect } from 'vitest';
import { analyze } from '../src/engine/text.js';
import { cityScore, FLOOR_SEC } from '../src/games/talk-city.js';

const talk = (n) => Array.from({ length: n }, (_, i) => `Sentence ${i} is about my city because the city keeps growing and people love it.`).join(' ');

describe('Talk City scoring', () => {
  it('one floor per 1.2 s of speech', () => {
    const a = analyze(talk(10));
    expect(cityScore({ talkSec: 60, goal: 60, a }).floors).toBe(Math.floor(60 / FLOOR_SEC));
  });
  it('reaching the goal gives at least 1 star; missing it gives 0', () => {
    const a = analyze(talk(20));
    expect(cityScore({ talkSec: 61, goal: 60, a }).stars).toBeGreaterThanOrEqual(1);
    expect(cityScore({ talkSec: 40, goal: 60, a }).stars).toBe(0);
  });
  it('pauses and dropped floors lower the flow multiplier', () => {
    const a = analyze(talk(20));
    const smooth = cityScore({ talkSec: 120, goal: 60, pauses: 0, a });
    const bumpy = cityScore({ talkSec: 120, goal: 60, pauses: 12, drops: 4, a });
    expect(smooth.flow).toBe(1.5);
    expect(bumpy.flow).toBeLessThan(1.1);
    expect(bumpy.points).toBeLessThan(smooth.points);
  });
  it('fillers lower quality', () => {
    const clean = analyze(talk(10));
    const messy = analyze(talk(10).replace(/because/g, 'um basically because'));
    expect(cityScore({ talkSec: 60, goal: 60, a: messy }).quality).toBeLessThan(cityScore({ talkSec: 60, goal: 60, a: clean }).quality);
  });
  it('humming (sound but few words) collapses the city', () => {
    const r = cityScore({ talkSec: 120, goal: 60, a: analyze('hello there') });
    expect(r.noise).toBe(true);
    expect(r.stars).toBe(0);
  });
});

import { comboOf, planEvents, vipHit, ghostDelta, nextStreak, streakNow, questsFor, updateQuests, addTop, nearMiss } from '../src/games/talk-city-meta.js';

describe('Talk City keep-playing rules', () => {
  it('combo rises every 10 s and caps at ×5', () => {
    expect([0, 9.9, 10, 25, 60].map(comboOf)).toEqual([1, 1, 2, 3, 5]);
  });
  it('combo and event bonuses raise the score', () => {
    const a = analyze(talk(20));
    expect(cityScore({ talkSec: 60, goal: 60, a, bonus: 200 }).points).toBeGreaterThan(cityScore({ talkSec: 60, goal: 60, a }).points);
  });
  it('events are the same for the same seed (Daily City is fair)', () => {
    expect(planEvents('daily:2026-12-13', 180)).toEqual(planEvents('daily:2026-12-13', 180));
    expect(planEvents('x', 60)[0].at).toBeGreaterThanOrEqual(18);
  });
  it('VIP word is found in the transcript', () => {
    expect(vipHit(['A', 'beautiful', 'day'], 'beautiful')).toBe(true);
    expect(vipHit(['dreams'], 'dream')).toBe(true);
    expect(vipHit(['nope'], 'rain')).toBe(false);
  });
  it('ghost delta compares floors at the same second', () => {
    expect(ghostDelta([0, 1, 2, 3], 2, 5)).toBe(3);
    expect(ghostDelta([0, 1, 2, 3], 10, 1)).toBe(-2);
    expect(ghostDelta(null, 3, 1)).toBe(null);
  });
  it('daily streak grows, forgives one missed day a week, then resets', () => {
    let s = nextStreak({}, '2026-12-07');
    s = nextStreak(s, '2026-12-08'); expect(s.n).toBe(2);
    s = nextStreak(s, '2026-12-10'); expect(s.n).toBe(3); expect(s.froze).toBe(true);
    s = nextStreak(s, '2026-12-12'); expect(s.n).toBe(1); // freeze already used this week
    expect(streakNow({ n: 4, last: '2026-12-10' }, '2026-12-20')).toBe(0);
  });
  it('3 different quests a day, same for everyone; progress saves', () => {
    const q = questsFor('2026-12-13');
    expect(q).toHaveLength(3);
    expect(new Set(q.map((x) => x.id)).size).toBe(3);
    expect(questsFor('2026-12-13')).toEqual(q);
    const run = { talkSec: 200, maxCombo: 5, words: 300, fillers: 0, reached: true, drops: 0, monsoon: true, vip: true, floors: 120, beatBest: true };
    const r = updateQuests(null, '2026-12-13', run, { sec: 200 });
    expect(r.allDone).toBe(true);
    expect(r.fresh).toHaveLength(3);
    expect(updateQuests(r.state, '2026-12-13', run, { sec: 400 }).fresh).toHaveLength(0);
  });
  it('top 10 keeps the best runs and ranks the new one', () => {
    let list = [];
    for (let i = 1; i <= 12; i++) list = addTop(list, { pts: i * 10, at: i }).list;
    expect(list).toHaveLength(10);
    expect(list[0].pts).toBe(120);
    const e = { pts: 115, at: 99 };
    expect(addTop(list, e).rank).toBe(2);
    expect(addTop(list, { pts: 1, at: 100 }).rank).toBe(0);
  });
  it('near-miss message', () => {
    expect(nearMiss(500, 0).kind).toBe('first');
    expect(nearMiss(600, 500).kind).toBe('best');
    expect(nearMiss(450, 500).kind).toBe('close');
    expect(nearMiss(100, 500).kind).toBe('far');
  });
});
