import { describe, it, expect, vi, afterEach } from 'vitest';
import { analyze } from '../src/engine/text.js';
import { judgeAnswer, sparkOf, heatOf, localType, compact, OPENERS, PACKS } from '../src/games/hot-seat.js';
import handler, { readBody, buildPrompt, shape, PACKS as API_PACKS } from '../api/host.js';

const run = (body, env = {}) => {
  const out = { code: 0, json: null };
  const res = { setHeader() {}, status(c) { out.code = c; return this; }, json(j) { out.json = j; return this; } };
  Object.assign(process.env, env);
  return handler({ method: 'POST', body }, res).then(() => out);
};

describe('hot seat scoring', () => {
  it('rewards long answers with reasons and examples, and punishes fillers', () => {
    const good = 'I love the monsoon because the whole city slows down. For example, last year we sat on the terrace for hours, watching the rain and eating hot pakoras with my cousins.';
    const bad = 'um so like um I mean um basically yeah';
    const g = judgeAnswer(good, analyze(good)), b = judgeAnswer(bad, analyze(bad));
    expect(g.reasons).toBe(1);
    expect(g.examples).toBeGreaterThanOrEqual(1);
    expect(g.points).toBeGreaterThan(b.points);
    expect(g.heatGain).toBeGreaterThan(0);
    expect(b.heatGain).toBeLessThan(0);
  });
  it('picks a specific detail for offline follow-ups', () => {
    expect(sparkOf('I moved to Bengaluru for my first internship')).toBe('internship');
    expect(sparkOf('')).toBe('');
  });
  it('maps heat points to four levels', () => {
    expect([0, 99, 100, 250, 399, 999].map(heatOf)).toEqual([0, 0, 1, 2, 3, 3]);
  });
  it('gives an offline talk type', () => {
    expect(localType({ answers: 4, words: 60, fillers: 0, reasons: 0, examples: 0 }).type).toBe('The Minimalist');
    expect(localType({ answers: 3, words: 150, fillers: 1, reasons: 4, examples: 0 }).type).toBe('Philosopher at 2 AM');
  });
  it('formats viewer counts', () => {
    expect([950, 1234, 15400, 2500000].map(compact)).toEqual(['950', '1.2k', '15k', '2.5M']);
  });
  it('has openers for every topic pack, and the server knows every pack', () => {
    for (const p of PACKS) { expect(OPENERS[p.id].length).toBeGreaterThan(2); expect(API_PACKS[p.id]).toBeTruthy(); }
  });
});

describe('/api/host', () => {
  afterEach(() => { vi.restoreAllMocks(); delete process.env.OPENAI_API_KEY; });

  it('cleans the request: clips answers, keeps the last 6 turns, bounds heat', () => {
    const r = readBody({ history: Array.from({ length: 9 }, (_, i) => ({ q: `q${i}`, a: 'x'.repeat(2000) })), heat: 9, pack: 'nope', host: 'evil' });
    expect(r.history).toHaveLength(6);
    expect(r.history[0].q).toBe('q3');
    expect(r.history[0].a).toHaveLength(700);
    expect(r.heat).toBe(3);
    expect(r.pack).toBe('random');
    expect(r.host).toBe('chill');
  });
  it('asks for a follow-up built on the last answer', () => {
    const p = buildPrompt(readBody({ history: [{ q: 'Hot take?', a: 'Pineapple belongs on pizza' }], heat: 1 }));
    expect(p).toContain('Pineapple belongs on pizza');
    expect(p).toContain('Spicy');
    expect(p).toContain('"question"');
  });
  it('shapes and clips the model output', () => {
    const o = shape('next', { react: 'Wow', question: 'Why?'.repeat(100), chat: ['a', 'b', 'c', 'd', 'e'] });
    expect(o.question.length).toBe(200);
    expect(o.chat).toHaveLength(4);
    expect(shape('final', {}).type).toBe('The Talker');
  });
  it('refuses without a key, a device id or an answer', async () => {
    expect((await run({ device: 'abcdefgh1', history: [{ q: 'a', a: 'b' }] })).code).toBe(503);
    process.env.OPENAI_API_KEY = 'test';
    expect((await run({ history: [{ q: 'a', a: 'b' }] })).code).toBe(400);
    expect((await run({ device: 'abcdefgh2', history: [] })).code).toBe(400);
  });
  it('returns the next question from the model', async () => {
    process.env.OPENAI_API_KEY = 'test';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify({ react: 'No way!', question: 'Why pineapple though?', chat: ['W take'], spark: 'pineapple' }) } }] }) });
    const out = await run({ device: 'abcdefgh3', history: [{ q: 'Hot take?', a: 'Pineapple belongs on pizza' }] });
    expect(out.code).toBe(200);
    expect(out.json.question).toBe('Why pineapple though?');
    const sent = JSON.parse(globalThis.fetch.mock.calls[0][1].body);
    expect(sent.model).toBe('gpt-5-nano');
  });
});
