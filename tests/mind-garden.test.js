import { describe, it, expect } from 'vitest';
import { cueHits, judgeBuds, pickCue, scoreGarden, CUES, NORMAL, GOLD, GOLD_AFTER, TOPICS } from '../src/games/mind-garden.js';
import { gameById } from '../src/games/registry.js';

const cuesIn = (t) => [...new Set(cueHits(t).map((h) => h.cue))].sort();
const buds = (...ids) => ids.map((cue) => ({ cue }));

describe('Mind Garden cue detection', () => {
  it('finds each kind of cue', () => {
    expect(cuesIn('I think school should start later')).toEqual(['point']);
    expect(cuesIn('We need sleep because our brains grow at night')).toEqual(['why']);
    expect(cuesIn('For example, my cousin sleeps at one')).toContain('example');
    expect(cuesIn('It takes 20 minutes')).toEqual(['number']);
    expect(cuesIn('Three friends came along')).toEqual(['number']);
    expect(cuesIn('However, teachers might not agree')).toEqual(['but']);
    expect(cuesIn('It makes me so happy')).toEqual(['feel']);
    expect(cuesIn('When I was a kid we played outside')).toContain('story');
    expect(cuesIn('Next year I will try it')).toContain('future');
    expect(cuesIn('Overall it is worth it')).toEqual(['sum']);
  });

  it('matches whole words only', () => {
    expect(cuesIn('the butter melted')).toEqual([]); // "but" inside "butter"
    expect(cuesIn('sincerely yours')).toEqual([]); // "since" inside "sincerely"
    expect(cuesIn('willow trees')).toEqual([]); // "will" inside "willow"
  });

  it('returns hits in text order with positions', () => {
    const t = 'I think it is good because it saves 30 minutes';
    const hits = cueHits(t);
    expect(hits.map((h) => h.cue)).toEqual(['point', 'why', 'number']);
    expect(t.slice(hits[2].start, hits[2].end)).toBe('30');
  });

  it('handles empty input', () => {
    expect(cueHits('')).toEqual([]);
    expect(cueHits(null)).toEqual([]);
  });
});

describe('Mind Garden buds', () => {
  it('blooms a bud when its cue is used', () => {
    expect(judgeBuds(buds('point', 'why', 'example'), 'I think so, because it is fun')).toEqual([true, true, false]);
  });

  it('needs the cue once per bud', () => {
    expect(judgeBuds(buds('why', 'why'), 'because it is fun')).toEqual([true, false]);
    expect(judgeBuds(buds('why', 'why'), 'because it is fun, and since I like it')).toEqual([true, true]);
  });

  it('only counts words said after the bud appeared', () => {
    const late = [{ cue: 'why', after: 1 }];
    expect(judgeBuds(late, ['because I said so', 'and that is all'])).toEqual([false]);
    expect(judgeBuds(late, ['because I said so', 'since it is fun'])).toEqual([true]);
  });

  it('lets one use of a cue bloom only one bud', () => {
    const two = [{ cue: 'why', after: 0 }, { cue: 'why', after: 1 }];
    expect(judgeBuds(two, ['because it is fun', 'and more'])).toEqual([true, false]);
    expect(judgeBuds(two, ['because it is fun', 'because I can'])).toEqual([true, true]);
  });

  it('starts with your point, then mixes normal cues', () => {
    expect(pickCue(0, 0)).toBe('point');
    const early = Array.from({ length: 5 }, (_, i) => pickCue(i + 1, 10));
    expect(new Set(early)).toEqual(new Set(NORMAL));
  });

  it('adds golden buds only after a minute: the first one at once, then every third', () => {
    expect(GOLD).toContain(pickCue(7, GOLD_AFTER, NORMAL, 0));
    expect(NORMAL).toContain(pickCue(8, GOLD_AFTER + 8, NORMAL, 1));
    expect(NORMAL).toContain(pickCue(9, GOLD_AFTER + 16, NORMAL, 2));
    expect(GOLD).toContain(pickCue(10, GOLD_AFTER + 24, NORMAL, 3));
    expect(NORMAL).toContain(pickCue(7, GOLD_AFTER - 1));
    for (const id of GOLD) expect(CUES[id].gold).toBe(true);
  });
});

describe('Mind Garden score', () => {
  const base = { buds: 6, blooms: 6, gold: 0, talkSec: 60, goalSec: 60, words: 150, fillers: 0 };

  it('gives 3 stars for a full garden at the goal', () => {
    const s = scoreGarden(base);
    expect(s.score100).toBe(100);
    expect(s.stars).toBe(3);
  });

  it('scores lower when buds wilt or talk is short', () => {
    expect(scoreGarden({ ...base, blooms: 2 }).score100).toBeLessThan(scoreGarden(base).score100);
    expect(scoreGarden({ ...base, talkSec: 20 }).score100).toBeLessThan(scoreGarden(base).score100);
  });

  it('takes points off for fillers', () => {
    expect(scoreGarden({ ...base, fillers: 12 }).score100).toBeLessThan(scoreGarden(base).score100);
  });

  it('pays extra points for golden flowers', () => {
    expect(scoreGarden({ ...base, gold: 1 }).points - scoreGarden(base).points).toBe(100);
  });

  it('never breaks with zero buds', () => {
    const s = scoreGarden({ ...base, buds: 0, blooms: 0, talkSec: 2, words: 0 }); // no bud yet = under 4 s of talk
    expect(Number.isFinite(s.score100)).toBe(true);
    expect(s.stars).toBe(0);
  });
});

describe('Mind Garden setup', () => {
  it('is registered with 3 short rules and its badges', () => {
    const g = gameById('mind-garden');
    expect(g.rules).toHaveLength(3);
    expect(g.badges.map((b) => b.id)).toEqual(['full-bloom', 'golden-gardener', 'ancient-tree']);
  });

  it('has a deck of topics', () => {
    expect(TOPICS.length).toBeGreaterThanOrEqual(12);
  });
});
