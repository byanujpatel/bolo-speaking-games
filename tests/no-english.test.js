import { describe, it, expect } from 'vitest';
import { judgeWords, LANGS } from '../src/games/no-english.js';

const kinds = (text, opts) => judgeWords(text, opts).map((j) => j.kind);
const SAMPLES = {
  devanagari: 'मेरा नाम राम है',
  gujarati: 'મારું નામ રામ છે',
  bengali: 'আমার নাম রাম',
  gurmukhi: 'ਮੇਰਾ ਨਾਮ ਰਾਮ ਹੈ',
  tamil: 'என் பெயர் ராம்',
  telugu: 'నా పేరు రామ్',
  kannada: 'ನನ್ನ ಹೆಸರು ರಾಮ್',
  malayalam: 'എന്റെ പേര് രാം',
};

describe('No-English classifier: every script range', () => {
  for (const [script, text] of Object.entries(SAMPLES)) {
    it(`${script} words are clean in ${script} mode`, () => expect(kinds(text, { script }).every((k) => k === 'clean')).toBe(true));
    it(`${script} words strike in another language's mode`, () => {
      const other = script === 'devanagari' ? 'gujarati' : 'devanagari';
      expect(kinds(text, { script: other }).every((k) => k === 'strike')).toBe(true);
    });
  }
  it('every playable language has a script sample', () => {
    for (const l of LANGS) expect(SAMPLES[l.script], l.name).toBeTruthy();
  });
});

describe('strikes and exceptions', () => {
  it('Latin words strike and offer a native word when known', () => {
    const j = judgeWords('मेरा office बहुत दूर है', { script: 'devanagari' });
    const s = j.find((x) => x.kind === 'strike');
    expect(s.w).toBe('office');
    expect(s.alt).toBe('दफ़्तर');
  });
  it('English loanwords spelt in Devanagari or Gujarati strike', () => {
    expect(judgeWords('मेरी मीटिंग है', { script: 'devanagari' })[1]).toMatchObject({ kind: 'strike', en: 'meeting' });
    expect(judgeWords('મારી મીટિંગ છે', { script: 'gujarati', langId: 'gu' })[1]).toMatchObject({ kind: 'strike', alt: 'બેઠક' });
  });
  it('nukta spelling variants are caught the same way', () => {
    expect(judgeWords('ऑफिस', { script: 'devanagari' })[0].kind).toBe('strike');
    expect(judgeWords('ऑफ़िस', { script: 'devanagari' })[0].kind).toBe('strike');
  });
  it('ignores digits, single letters and your own names', () => {
    expect(kinds('मैं 25 साल का हूँ', { script: 'devanagari' })).toContain('ignored');
    expect(judgeWords('मेरा नाम Anaya है', { script: 'devanagari', names: ['Anaya'] })[2].kind).toBe('ignored');
  });
  it('allows words with no common native word (train, bus)', () => {
    expect(judgeWords('ट्रेन', { script: 'devanagari' })[0].kind).toBe('clean');
  });
  it('Roman Hindi counts when the player turns it on', () => {
    expect(kinds('mera naam Ram hai', { script: 'devanagari', roman: true, names: ['Ram'] })).not.toContain('strike');
    expect(kinds('mera naam', { script: 'devanagari' })).toEqual(['strike', 'strike']);
  });
  it('reverse mode: Hinglish and Indian scripts strike, English is clean', () => {
    expect(kinds('this is very nice', { reverse: true })).toEqual(['clean', 'clean', 'clean', 'clean']);
    expect(kinds('yaar बहुत nice', { reverse: true })).toEqual(['strike', 'strike', 'clean']);
  });
});
