import { describe, it, expect } from 'vitest';
import { words, fillers, hedges, sentences, coherence, parseNumbers, scriptMix, languageMix, alignWords, analyze, stripMarkdown, similarity } from '../src/engine/text.js';

describe('words and sentences', () => {
  it('counts Unicode words in any script', () => {
    expect(words('Hello दुनिया, કેમ છો?')).toHaveLength(4);
    expect(words("don't stop, it's fine")).toHaveLength(4);
  });
  it('strips markdown before counting', () => {
    expect(stripMarkdown('**bold** and _it_')).not.toContain('*');
    expect(words('- milk\n- eggs\n- bread')).toEqual(['milk', 'eggs', 'bread']);
  });
  it('splits sentences on . ! ? and Hindi danda', () => {
    expect(sentences('One. Two! Three? चार। पाँच')).toHaveLength(5);
  });
});

describe('fillers and hedges', () => {
  it('finds fillers with word edges, and "like," only before a comma', () => {
    const f = fillers('Um, I was like, basically there. I like tea. Umbrella.');
    expect(f.count).toBe(3);
    expect(f.by.basically).toBe(1);
  });
  it('finds multi-word and Devanagari fillers', () => {
    expect(fillers('You know, matlab, मतलब ठीक है').count).toBe(3);
  });
  it('finds hedges', () => {
    const h = hedges('I think it might be fine, maybe.');
    expect(h.count).toBe(3);
  });
});

describe('coherence', () => {
  it('is null for one sentence', () => expect(coherence(['Just one.'])).toBeNull());
  it('links sentences that share an idea word or start with a connector', () => {
    expect(coherence(sentences('I love trains. Trains are fast. Because they run on time, I take them.'))).toBe(100);
  });
  it('scores unrelated sentences low', () => {
    expect(coherence(sentences('Mangoes are sweet. My laptop crashed. Elephants swim well.'))).toBe(0);
  });
});

describe('numbers', () => {
  it('reads digits, rupees, k and lakh', () => {
    const v = parseNumbers('I paid ₹150, then 2k, then 1 lakh and rs 40').map((n) => n.value);
    expect(v).toEqual(expect.arrayContaining([150, 2000, 100000, 40]));
  });
  it('reads number words', () => {
    expect(parseNumbers('three hundred rupees').map((n) => n.value)).toContain(300);
  });
});

describe('scripts and languages', () => {
  it('measures script share', () => {
    const m = scriptMix('नमस्ते friend');
    expect(m.dominant).toBe('devanagari');
    expect(m.share.latin).toBeGreaterThan(0);
  });
  it('splits English, Hinglish and script languages', () => {
    const mix = languageMix(words('yaar the movie was बहुत अच्छा'));
    expect(mix).toEqual({ Hinglish: 1, English: 3, Hindi: 2 });
  });
});

describe('alignment and analysis', () => {
  it('aligns words with LCS and fuzzy matching', () => {
    const r = alignWords(['she', 'sells', 'seashells'], ['she', 'sells', 'seashell'], 0.2);
    expect(r.matched).toBe(3);
    expect(alignWords(['a', 'b', 'c'], ['c', 'a']).matched).toBe(1);
  });
  it('similarity is 1 for equal strings', () => expect(similarity('abc', 'abc')).toBe(1));
  it('analyze returns the core metrics', () => {
    const a = analyze('Um, I think trains are great. Trains are fast because they run on time.', { seconds: 6, pauses: 1, longestPause: 1.6, span: 6, heard: true });
    expect(a.wordCount).toBe(14);
    expect(a.fillers.count).toBe(1);
    expect(a.hedges.count).toBe(1);
    expect(a.wpm).toBe(140);
    expect(a.coherence).toBe(100);
  });
});
