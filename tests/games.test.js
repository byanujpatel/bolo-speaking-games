// Scoring rules of the backlog games: pure functions, no browser.
import { describe, it, expect } from 'vitest';
import { analyze } from '../src/engine/text.js';
import { scoreTwister, TWISTERS, mergeToTarget } from '../src/games/twister-tower.js';
import { makeRound, judgeShots } from '../src/games/sound-shootout.js';
import { scoreEcho } from '../src/games/echo.js';
import { judgeCalls, makeOver } from '../src/games/commentary-box.js';
import { slots, CASES } from '../src/games/customer-care.js';
import { judge as judgePermission } from '../src/games/permission.js';
import { judgeExcuse } from '../src/games/excuse-court.js';
import { judgePitch } from '../src/games/sell-junk.js';
import { bargain } from '../src/games/auto-fare.js';
import { findParts } from '../src/games/answer-thali.js';
import { judgeExplain, TOPICS as DADI } from '../src/games/dadi-explainer.js';
import { judgeGD, TOPICS as GD } from '../src/games/gd-room.js';
import { judgeUpgrade, LINES as UPG } from '../src/games/word-upgrade.js';
import { rhymes, lineEnds } from '../src/games/rhyme-rush.js';
import { judgeChapter } from '../src/games/kahani-chain.js';
import { langShare, LANGS } from '../src/games/bhasha-roulette.js';

describe('Twister Tower', () => {
  it('scores a clean read 100% and merges split words', () => {
    const tw = TWISTERS[3]; // She sells seashells…
    expect(scoreTwister(tw, 'She sells sea shells by the sea shore. '.repeat(3), false).accuracy).toBe(1);
    expect(mergeToTarget(['sea', 'shells'], ['seashells'])).toEqual(['seashells']);
  });
  it('drops accuracy for wrong words, and reads the Devanagari version', () => {
    expect(scoreTwister(TWISTERS[0], 'red lolly yellow lolly', false).accuracy).toBeLessThan(0.5);
    expect(scoreTwister(TWISTERS[2], 'कच्चा पापड़ पक्का पापड़ '.repeat(3), true).accuracy).toBe(1);
  });
});

describe('Sound Shootout', () => {
  it('makes 10 targets with no shared words', () => {
    const r = makeRound(() => 0.42);
    expect(r).toHaveLength(10);
    const all = r.flatMap((s) => [s.target, s.other]);
    expect(new Set(all).size).toBe(all.length);
  });
  it('hits, mix-ups and misses', () => {
    const round = [{ target: 'vest', other: 'west', group: 'vw' }, { target: 'ship', other: 'sip', group: 'ssh' }, { target: 'three', other: 'tree', group: 'th' }];
    const r = judgeShots(round, 'Vest. Sip.');
    expect(r.map((s) => [s.hit, !!s.mixed])).toEqual([[true, false], [false, true], [false, false]]);
  });
});

describe('Echo', () => {
  it('number words equal digits', () => {
    expect(scoreEcho('Order 3 notebooks', 'order three notebooks').accuracy).toBe(1);
  });
  it('missing words lower the score', () => {
    expect(scoreEcho('The tea is too hot.', 'the tea hot').accuracy).toBeCloseTo(0.6);
  });
});

describe('Commentary Box', () => {
  it('overs always have a boundary and at most 2 wickets', () => {
    for (let i = 0; i < 30; i++) { const o = makeOver(`s${i}`); expect(o.some((b) => b === 'four' || b === 'six')).toBe(true); expect(o.filter((b) => b === 'out').length).toBeLessThanOrEqual(2); }
  });
  it('matches calls to balls in order', () => {
    const r = judgeCalls(['dot', 'four', 'out', 'one', 'six', 'dot'], 'Dot ball to start. FOUR through the covers! He is OUT, bowled him. A quick single. SIX, into the stands! And another dot.');
    expect(r.count).toBe(6);
    expect(judgeCalls(['four', 'six'], 'what a six').called).toEqual([false, true]);
  });
});

describe('Customer Care', () => {
  it('finds all 5 facts in a complete complaint', () => {
    const s = slots(CASES[0], 'Hi, my order number is 48213. The phone I got last Tuesday has a cracked screen. Please send a replacement.');
    expect(Object.values(s).every(Boolean)).toBe(true);
  });
  it('accepts spaced-out order numbers and spots what is missing', () => {
    const s = slots(CASES[0], 'Order 4 8 2 1 3, the screen is broken.');
    expect(s.order).toBe(true);
    expect(s.ask).toBe(false);
  });
});

describe('Permission Granted?', () => {
  it('trigger words get DENIED even with good reasons', () => {
    const r = judgePermission('Mummy it is a safe party, I will call you and be home by 9 pm');
    expect(r[0].verdict).toBe('angry');
  });
  it('two wants per person earn a yes', () => {
    const r = judgePermission('Papa, it costs ₹500 from my pocket money and my exams are over.');
    expect(r[1].ok).toBe(true);
  });
});

describe('Excuse Court', () => {
  it('details raise believability; hedges and reuse lower it', () => {
    const good = 'Sorry, the 8:40 train from Andheri station was 30 minutes late. I can show you the screenshot. Next time I will leave earlier.';
    const r1 = judgeExcuse(good, [], analyze(good));
    expect(r1.score).toBeGreaterThanOrEqual(90);
    const r2 = judgeExcuse(good, [{ c: 'train' }, { c: 'train' }], analyze(good));
    expect(r2.score).toBeLessThan(r1.score);
    const vague = 'I think maybe there was traffic probably';
    expect(judgeExcuse(vague, [], analyze(vague)).score).toBeLessThan(50);
  });
});

describe('Sell This Junk', () => {
  it('each investor likes different things', () => {
    const t = 'It costs ₹5 to make and sells for ₹99, a huge profit. Hostel students lose one slipper every week, that is a real problem for customers. Imagine a legend!';
    const r = judgePitch(t, analyze(t));
    expect(r.filter((x) => x.deal).length).toBeGreaterThanOrEqual(2);
  });
});

describe('Auto Fare Fight', () => {
  const st = () => ({ fare: 300, fair: 150, turn: 0, used: [] });
  it('reasons cut the fare and an offer near the fare closes the deal', () => {
    const r = bargain(st(), 'Bhaiya please, by meter it is only 4 km. Another auto is waiting.');
    expect(r.fare).toBeLessThan(300);
    const d = bargain({ ...st(), fare: 170 }, 'Ok ₹160 final');
    expect(d.deal).toBe(true);
  });
  it('rudeness raises the fare', () => {
    expect(bargain(st(), 'You are a cheat').fare).toBe(340);
  });
});

describe('Answer Thali', () => {
  it('finds PREP parts in order', () => {
    const t = 'I think uniforms help. Because everyone looks equal. For example, in my school nobody compared clothes. That is why uniforms are good.';
    expect(findParts(t, 'prep').map((p) => p.found)).toEqual([true, true, true, true]);
  });
  it('finds STAR parts', () => {
    const t = 'Last year at my college fest we had no volunteers. I had to find 50 people. So I called every club head. As a result we got 60 volunteers.';
    expect(findParts(t, 'star').every((p) => p.found)).toBe(true);
  });
});

describe('Dadi Explainer', () => {
  it('comparisons and short sentences make Dadi smile; jargon frowns', () => {
    const upi = DADI[0];
    const good = 'UPI is like a post office for money. You send money from your phone. It reaches the shop at once. No cash needed.';
    const bad = 'UPI is a unified payments interface that uses a VPA and an MPIN for every transaction through an NPCI linked account on the app platform.';
    expect(judgeExplain(good, upi, analyze(good)).smile).toBeGreaterThan(judgeExplain(bad, upi, analyze(bad)).smile);
  });
});

describe('GD Room', () => {
  it('rewards building on a speaker, a new point, a reason and a close', () => {
    const t = 'I agree with Meera that online learning works, but attendance also builds discipline and friendships, because peers motivate each other. For example, study groups form in class. So overall, attendance should be flexible.';
    const r = judgeGD(t, GD[0], analyze(t));
    expect(r.parts.build).toBe(25);
    expect(r.parts.reason).toBe(20);
    expect(r.parts.close).toBe(15);
    expect(r.score).toBeGreaterThanOrEqual(80);
  });
});

describe('Word Upgrade', () => {
  it('weak words lose, sharp words win, repeating the line scores 0', () => {
    const line = UPG[0];
    expect(judgeUpgrade(line, 'The food was very good').score).toBe(0);
    expect(judgeUpgrade(line, 'The biryani was absolutely delicious and aromatic').score).toBeGreaterThan(judgeUpgrade(line, 'The food was really very nice').score);
  });
});

describe('Rhyme Rush', () => {
  it('rhymes by sound, not just spelling', () => {
    expect(rhymes('day', 'weigh')).toBe(true);
    expect(rhymes('blue', 'two')).toBe(true);
    expect(rhymes('sky', 'high')).toBe(true);
    expect(rhymes('cat', 'cat')).toBe(false);
    expect(rhymes('cat', 'dog')).toBe(false);
    expect(rhymes('दिल', 'मिल')).toBe(true);
  });
  it('splits lines and takes the last word', () => {
    expect(lineEnds('I saw a cat, it wore a hat. Then it sat')).toEqual(['cat', 'hat', 'sat']);
  });
});

describe('Kahani Chain', () => {
  it('needs the twist, 25+ words and a link', () => {
    const story = ['Once upon a time, in a small village near the river, lived a boy who could talk to crows.'];
    const t = 'Then one morning a goat walked up to the boy and started talking. The crows were shocked, and the whole village came running to the river to hear the goat sing.';
    expect(judgeChapter(t, { t: 'A talking goat', k: ['goat'] }, story).ok).toBe(true);
    expect(judgeChapter(t, { t: 'A monkey', k: ['monkey'] }, story).ok).toBe(false);
    expect(judgeChapter('The goat sang.', { t: 'A talking goat', k: ['goat'] }, story).ok).toBe(false);
  });
});

describe('Bhasha Roulette', () => {
  const L = (n) => LANGS.find((l) => l.name === n);
  it('measures the share of the target language', () => {
    expect(langShare('मुझे दिवाली बहुत पसंद है', L('Hindi')).share).toBe(1);
    expect(langShare('I love Diwali', L('Hindi')).share).toBe(0);
    expect(langShare('yaar mujhe Diwali pasand hai', L('English')).share).toBeLessThan(0.5);
    expect(langShare('મને નાસ્તો ગમે છે', L('Gujarati')).share).toBe(1);
  });
});
