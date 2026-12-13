// Edit Speedrun checks. Pure functions: (text) → { pass, msg }. Markdown marks are stripped first.
import { words, sentences, scriptMix } from '../engine/text.js';

export const clean = (t) => String(t).replace(/\*\*|__|`/g, '').replace(/^#{1,6}\s+/gm, '').trim();
const wc = (t) => words(clean(t)).length;
const SLANG = ['yaar', 'bro', 'gonna', 'wanna', 'lol', 'lit', 'u', 'pls', 'plz', 'dude', 'ya', 'gotta', 'kinda', 'omg', 'btw'];
const CONTRACTION = /\b\w+'(s|re|ve|ll|d|t|m)\b|n't\b/i;
const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'at', 'for', 'by', 'with', 'from', 'as', 'is']);

export const CHECKS = {
  bullets: (n) => (t) => {
    const lines = clean(t).split('\n').filter((l) => l.trim());
    const b = lines.filter((l) => /^\s*([-•*–]|\d+[.)])\s+\S/.test(l)).length;
    return { pass: b === n, msg: `${b} bullet line${b === 1 ? '' : 's'}, goal is exactly ${n}` };
  },
  maxWords: (n) => (t) => { const c = wc(t); return { pass: c <= n, msg: `Still ${c} words, goal is ${n} or fewer` }; },
  minWords: (n) => (t) => { const c = wc(t); return { pass: c >= n, msg: `Only ${c} words, goal is at least ${n}` }; },
  formal: () => (t) => {
    const c = clean(t);
    const lw = words(c).map((w) => w.toLowerCase());
    const slang = lw.find((w) => SLANG.includes(w));
    if (CONTRACTION.test(c)) return { pass: false, msg: `Has a contraction (“${c.match(CONTRACTION)[0]}”)` };
    if (slang) return { pass: false, msg: `Has slang: “${slang}”` };
    if (c.includes('!')) return { pass: false, msg: 'Has an “!”' };
    return { pass: true, msg: 'Formal' };
  },
  casual: () => (t) => {
    const c = clean(t);
    const lw = words(c).map((w) => w.toLowerCase());
    const ok = CONTRACTION.test(c) || lw.some((w) => SLANG.includes(w) || ['hey', 'hi', 'ok', 'okay', 'cool', 'thanks', 'yeah', 'yup', 'chill'].includes(w));
    return { pass: ok, msg: ok ? 'Casual' : 'Still sounds formal: add a contraction or a casual word' };
  },
  titleCase: () => (t) => {
    const ws = words(clean(t));
    const bad = ws.filter((w, i) => /^\p{L}/u.test(w) && !(i > 0 && SMALL.has(w.toLowerCase())) && w[0] !== w[0].toUpperCase());
    return { pass: ws.length > 0 && bad.length === 0, msg: bad.length ? `“${bad[0]}” should start with a capital` : 'Title Case' };
  },
  upperCase: () => (t) => { const c = clean(t).replace(/[^\p{L}]/gu, ''); return { pass: c.length > 0 && c === c.toUpperCase(), msg: 'Not all capitals yet' }; },
  calm: () => (t) => { const c = clean(t).replace(/[^\p{L}]/gu, ''); const up = [...c].filter((ch) => ch !== ch.toLowerCase()).length; return { pass: c.length > 0 && up / c.length <= 0.3, msg: 'Still shouting in capitals' }; },
  hasAll: (list) => (t) => { const c = clean(t).toLowerCase(); const miss = list.find((w) => !c.includes(w.toLowerCase())); return { pass: !miss, msg: miss ? `Missing “${miss}”` : 'Has all' }; },
  hasNone: (list) => (t) => { const lw = words(clean(t)).map((w) => w.toLowerCase()); const hit = list.find((w) => lw.includes(w.toLowerCase())); return { pass: !hit, msg: hit ? `Still has “${hit}”` : 'Clean' }; },
  script: (name, share = 0.8) => (t) => { const m = scriptMix(clean(t)); const s = m.share[name] || 0; return { pass: s >= share, msg: `${Math.round(s * 100)}% ${name} letters, goal is ${Math.round(share * 100)}%` }; },
  hasLine: (re) => (t) => { const r = new RegExp(re, 'im'); return { pass: r.test(clean(t)), msg: `No line matching ${re}` }; },
  maxSentences: (n) => (t) => { const c = sentences(clean(t).replace(/\n+/g, ' ')).length; return { pass: c > 0 && c <= n, msg: `${c} sentences, goal is ${n} or fewer` }; },
  endsWith: (ch) => (t) => { const c = clean(t).replace(/\s+$/, ''); return { pass: c.endsWith(ch), msg: `Does not end with “${ch}”` }; },
};

export function runChecks(text, specs) {
  for (const [name, ...args] of specs) {
    const r = CHECKS[name](...args)(text);
    if (!r.pass) return { pass: false, failed: name, msg: r.msg };
  }
  return { pass: true };
}

export const SETS = [
  { name: 'Set 1', par: 180, puzzles: [
    { goal: 'Under 20 words', checks: [['maxWords', 20]], text: 'hey team so just wanted to give a quick update on the thing we discussed yesterday, basically the login page is mostly done but there are still a couple of bugs with the password reset flow and also the design team wants to change the button colours again so it might take a few more days to finish everything honestly' },
    { goal: 'A bullet list', checks: [['bullets', 5]], text: 'milk eggs bread atta onions' },
    { goal: 'Formal', checks: [['formal']], text: "bro the demo is gonna be lit, see u there!" },
    { goal: 'Casual WhatsApp text, under 30 words', checks: [['casual'], ['maxWords', 30]], text: 'Dear Sir, I am writing to inform you that I will be unable to attend the office tomorrow, as I have a family function to attend. I kindly request you to grant me leave for one day. Regards, Anuj' },
    { goal: 'Title Case', checks: [['titleCase']], text: 'the quick guide to kivi' },
    { goal: 'In Hindi (Devanagari)', checks: [['script', 'devanagari', 0.8]], text: 'Thank you so much for helping me today, I really appreciate it.' },
    { goal: 'A formal application with a Subject line', checks: [['hasLine', '^Subject:'], ['hasAll', ['Respected']]], text: "papa pleeease let me go to goa with my friends, everyone is going, it's just 4 days and i'll call you every night, pakka promise" },
    { goal: '2 sentences', checks: [['maxSentences', 2]], text: 'So I opened the app this morning. Then I tried to log in with my email. The screen went white. I waited for a minute. Then it showed an error saying something went wrong. I tried again and the same thing happened. I restarted my phone. Still the same error. Please fix this soon.' },
    { goal: 'Turn it into a question', checks: [['endsWith', '?']], text: 'You will finish the report by Friday.' },
    { goal: '3 bullets, under 25 words', checks: [['bullets', 3], ['maxWords', 25]], text: "In today's meeting we decided that the launch moves to March, Priya will handle the marketing plan, and the budget needs approval from finance before next Monday, and we will meet again on Thursday." },
  ] },
  { name: 'Set 2', par: 150, puzzles: [
    { goal: 'Stop shouting', checks: [['calm']], text: 'THIS IS A VERY IMPORTANT ANNOUNCEMENT, PLEASE READ IT BEFORE THE MEETING' },
    { goal: 'A polite request with “please”', checks: [['hasAll', ['please']]], text: 'meeting at 5 pm today in room 4 bring laptop' },
    { goal: 'One sentence', checks: [['maxSentences', 1]], text: 'Our product is good. It is fast. It is cheap. People love it.' },
    { goal: 'ALL CAPITALS', checks: [['upperCase']], text: 'the cat sat on the mat' },
    { goal: 'Remove every “very”', checks: [['hasNone', ['very']]], text: 'I am very very very happy with the very good result.' },
    { goal: 'In Gujarati', checks: [['script', 'gujarati', 0.8]], text: 'Dear customer, your order has shipped.' },
    { goal: 'A list of 4', checks: [['bullets', 4]], text: 'todo: buy gift, book cab, call mom, pay rent' },
    { goal: 'Add a Subject line', checks: [['hasLine', '^Subject:']], text: 'Hi all, the office will stay closed on Monday for maintenance work.' },
    { goal: 'Under 12 words', checks: [['maxWords', 12]], text: 'I wanted to let you know that unfortunately I will not be able to make it to the dinner party tonight because of a work emergency.' },
    { goal: 'Formal, ending with a question mark', checks: [['formal'], ['endsWith', '?']], text: 'can u send the file asap' },
  ] },
];
