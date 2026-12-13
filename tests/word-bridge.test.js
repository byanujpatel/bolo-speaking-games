import { describe, it, expect } from 'vitest';
import { buildPlanks, judge } from '../src/games/word-bridge.js';

const types = (t, o) => buildPlanks(t, o).map((p) => p.type);

describe('Word Bridge planks', () => {
  it('ordinary words are wood worth 1', () => {
    const p = buildPlanks('the cat sat');
    expect(p.map((x) => x.type)).toEqual(['wood', 'wood', 'wood']);
    expect(p.reduce((a, x) => a + x.v, 0)).toBe(3);
  });
  it('fillers and hedges are rotten (worth 0), multi-word ones count once', () => {
    expect(types('um I mean the cat')).toEqual(['rotten', 'rotten', 'wood', 'wood']);
    expect(types('maybe yes')).toEqual(['rotten', 'wood']);
  });
  it('the banned word is rotten', () => {
    expect(types('I really like it', { banned: 'really' })).toEqual(['wood', 'rotten', 'wood', 'wood']);
  });
  it('gold words are worth 3, plurals too', () => {
    const p = buildPlanks('two mangoes', { gold: ['mango'] });
    expect(p[1]).toMatchObject({ type: 'gold', v: 3 });
  });
  it('rare or long words are stone (worth 2)', () => {
    expect(buildPlanks('a magnificent view')[1]).toMatchObject({ type: 'stone', v: 2 });
  });
  it('the 3rd use of a content word is cracked (worth 0.5)', () => {
    expect(types('train train train')).toEqual(['wood', 'wood', 'cracked']);
    expect(types('the the the')).toEqual(['wood', 'wood', 'wood']);
  });
});

describe('Word Bridge judge', () => {
  it('crosses when the length reaches the gap', () => {
    const r = judge(buildPlanks('one two three four five'), 5);
    expect(r.crossed).toBe(true);
    expect(r.stars).toBeGreaterThanOrEqual(2);
  });
  it('two rotten planks in a row inside the gap make you fall', () => {
    const r = judge(buildPlanks('cat um uh dog bird fish cow'), 4);
    expect(r.crossed).toBe(false);
    expect(r.fallAt).toBe(2);
  });
  it('holes after the gap do not matter', () => {
    expect(judge(buildPlanks('cat dog bird um uh'), 3).crossed).toBe(true);
  });
  it('3 stars need ≤1 rotten and 20% stone or gold', () => {
    expect(judge(buildPlanks('magnificent extraordinary bridges cross rivers'), 5).stars).toBe(3);
    expect(judge(buildPlanks('um the cat uh the dog the cow'), 4).stars).toBe(1);
  });
});
