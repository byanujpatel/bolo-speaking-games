import { describe, it, expect } from 'vitest';
import { pitchOf, pitchNorm, speechSegments, alignWords, newWords, wordStars, isFillerWord } from '../src/engine/voiceviz.js';

const sine = (hz, sr = 48000, n = 1024) => Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * hz * i) / sr) * 0.5);

describe('voice helpers for the tray', () => {
  it('finds the pitch of a voice-like tone', () => {
    for (const hz of [110, 180, 260]) expect(Math.abs(pitchOf(sine(hz), 48000) - hz)).toBeLessThan(hz * 0.04);
  });
  it('returns null for silence and noise', () => {
    expect(pitchOf(new Float32Array(1024), 48000)).toBe(null);
    const noise = Float32Array.from({ length: 1024 }, () => Math.random() - 0.5);
    expect(pitchOf(noise, 48000)).toBe(null);
  });
  it('maps pitch to 0..1', () => {
    expect(pitchNorm(80)).toBe(0); expect(pitchNorm(400)).toBeCloseTo(1); expect(pitchNorm(null)).toBe(null);
  });
  it('splits talking into segments', () => {
    const ser = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7].map((t, i) => ({ t, s: [1, 1, 1, 0, 0, 1, 1, 1][i] }));
    expect(speechSegments(ser)).toEqual([{ start: 0, end: 0.2 }, { start: 0.5, end: 0.7 }]);
  });
  it('places words only inside talking moments, in order', () => {
    const segs = [{ start: 0, end: 2 }, { start: 5, end: 7 }];
    const t = alignWords(['one', 'two', 'three', 'four'], segs);
    expect(t.map((x) => x.t)).toEqual([...t.map((x) => x.t)].sort((a, b) => a - b));
    t.forEach((x) => expect(x.t < 2 || x.t >= 5).toBe(true));
    expect(t[0].t).toBeLessThan(2); expect(t[3].t).toBeGreaterThan(5);
  });
  it('new word cards: skips known, stop and filler words; rare words rank first', () => {
    const { all, cards } = newWords(['the', 'basically', 'Serendipity', 'house', 'house', 'mountain', 'like'], { house: '2026-12-01' });
    expect(all).toContain('serendipity');
    expect(all).not.toContain('house');
    expect(all).not.toContain('the');
    expect(all).not.toContain('basically');
    expect(cards[0].w).toBe('serendipity');
    expect(wordStars('serendipity')).toBe(4);
    expect(isFillerWord('Um,')).toBe(true);
  });
});
