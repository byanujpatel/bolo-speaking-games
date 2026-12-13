import { describe, it, expect } from 'vitest';
import { CHECKS, runChecks, SETS } from '../src/games/edit-checks.js';

const pass = (c, t) => expect(c(t).pass, t).toBe(true);
const fail = (c, t) => expect(c(t).pass, t).toBe(false);

describe('every Edit Speedrun check has a pass and a fail', () => {
  it('bullets (n)', () => {
    pass(CHECKS.bullets(3), '- milk\n- eggs\n- bread');
    pass(CHECKS.bullets(2), '1. one\n2) two');
    fail(CHECKS.bullets(3), 'milk eggs bread');
    fail(CHECKS.bullets(3), '- milk\n- eggs');
  });
  it('maxWords / minWords', () => {
    pass(CHECKS.maxWords(3), 'one two three');
    fail(CHECKS.maxWords(3), 'one two three four');
    pass(CHECKS.minWords(2), 'one two');
    fail(CHECKS.minWords(2), 'one');
  });
  it('formal', () => {
    pass(CHECKS.formal(), 'The demo will be excellent. I will see you there.');
    fail(CHECKS.formal(), "The demo's going to be great");
    fail(CHECKS.formal(), 'bro the demo is ready');
    fail(CHECKS.formal(), 'The demo is ready!');
  });
  it('casual', () => {
    pass(CHECKS.casual(), "Hey, we're ready");
    fail(CHECKS.casual(), 'We are prepared to begin the session.');
  });
  it('titleCase', () => {
    pass(CHECKS.titleCase(), 'The Art of War');
    fail(CHECKS.titleCase(), 'The art of War');
  });
  it('upperCase / calm', () => {
    pass(CHECKS.upperCase(), 'STOP NOW');
    fail(CHECKS.upperCase(), 'Stop now');
    pass(CHECKS.calm(), 'Please call me when you can.');
    fail(CHECKS.calm(), 'CALL ME NOW');
  });
  it('hasAll / hasNone', () => {
    pass(CHECKS.hasAll(['please', 'thank']), 'Please send it. Thank you.');
    fail(CHECKS.hasAll(['please', 'thank']), 'Send it.');
    pass(CHECKS.hasNone(['very']), 'It was excellent.');
    fail(CHECKS.hasNone(['very']), 'It was very good.');
  });
  it('script', () => {
    pass(CHECKS.script('gujarati'), 'કેમ છો મિત્ર');
    fail(CHECKS.script('gujarati'), 'kem cho mitra');
  });
  it('hasLine', () => {
    pass(CHECKS.hasLine('^subject:'), 'Subject: Leave\nHi');
    fail(CHECKS.hasLine('^subject:'), 'Hi, I need leave');
  });
  it('maxSentences / endsWith', () => {
    pass(CHECKS.maxSentences(1), 'One sentence only.');
    fail(CHECKS.maxSentences(1), 'One. Two.');
    pass(CHECKS.endsWith('?'), 'Can you come?');
    fail(CHECKS.endsWith('?'), 'Come.');
  });
});

describe('runChecks and the puzzle sets', () => {
  it('reports the first failing check', () => {
    const r = runChecks('very very good!', [['hasNone', ['very']], ['formal']]);
    expect(r.pass).toBe(false);
    expect(r.failed).toBe('hasNone');
  });
  it('no puzzle passes with its own starting text', () => {
    for (const set of SETS) for (const p of set.puzzles) expect(runChecks(p.text, p.checks).pass, `${set.name}: ${p.goal}`).toBe(false);
  });
  it('every set has 10 puzzles and a par', () => {
    for (const set of SETS) { expect(set.puzzles).toHaveLength(10); expect(set.par).toBeGreaterThan(0); }
  });
});
