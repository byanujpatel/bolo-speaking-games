// Vercel serverless function: the AI podcast host for Hot Seat.
// The API key lives only here (env OPENAI_API_KEY). The browser sends the last few
// questions and answers of the current episode (each clipped), never anything else.

const MODEL = 'gpt-5-nano'; // the only model this account can use
const BASE = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
const DAY_S = 60 * 60 * 24;
export const DAILY_LIMIT = 400; // host calls per device per day
const memory = new Map(); // fallback counter when no KV store is configured (per server instance only)

export const HEATS = ['Chill', 'Spicy', 'Deep', 'No-filter'];
export const PACKS = {
  random: 'anything fun about their life, opinions and habits',
  hottakes: 'hot takes and unpopular opinions they will defend',
  life: 'their life story, habits, dreams and small everyday moments',
  career: 'work, college, ambitions, bosses, money and career chaos',
  love: 'friendships, crushes, situationships and dating (keep it clean and kind)',
  desi: 'desi family life, relatives, festivals, food and parents',
};
export const HOSTS = {
  chill: 'a warm, chill podcast host who is genuinely curious',
  roast: 'a playful roast-comedy host who teases lightly but is never mean',
  auntie: 'a nosy, funny Indian auntie host who asks very personal questions with love',
};

export const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const today = () => new Date().toISOString().slice(0, 10);

// Returns true while this device is under today's limit. Uses Vercel KV / Upstash REST when configured.
async function allow(device) {
  const key = `host:${device}:${today()}`;
  const url = process.env.KV_REST_API_URL, token = process.env.KV_REST_API_TOKEN;
  if (url && token) {
    const r = await fetch(`${url}/incr/${encodeURIComponent(key)}`, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => ({}));
    if (j.result === 1) await fetch(`${url}/expire/${encodeURIComponent(key)}/${DAY_S}`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    return Number(j.result || 0) <= DAILY_LIMIT;
  }
  if (memory.size > 5000) memory.clear();
  const n = (memory.get(key) || 0) + 1;
  memory.set(key, n);
  return n <= DAILY_LIMIT;
}

// Cleans the request into the few fields the prompt needs.
export function readBody(b) {
  const history = (Array.isArray(b.history) ? b.history : []).slice(-6).map((t) => ({ q: clip(t?.q, 220), a: clip(t?.a, 700) })).filter((t) => t.q);
  return {
    mode: b.mode === 'final' ? 'final' : 'next',
    pack: PACKS[b.pack] ? b.pack : 'random',
    host: HOSTS[b.host] ? b.host : 'chill',
    heat: Math.max(0, Math.min(3, Math.round(Number(b.heat) || 0))),
    count: Math.max(0, Math.min(999, Math.round(Number(b.count) || 0))),
    stats: clip(b.stats, 300),
    history,
  };
}

export function buildPrompt(r) {
  const convo = r.history.map((t, i) => `Q${i + 1}: ${t.q}\nA${i + 1}: ${t.a || '(no answer)'}`).join('\n\n');
  const who = `You are the host of "Hot Seat", a fun video podcast for Gen Z speaking practice. You are ${HOSTS[r.host]}. The guest answers out loud and you read a transcript, so ignore small typos and transcription mistakes.`;
  if (r.mode === 'final') {
    return `${who}
The episode is over after ${r.count} answers. Topic area: ${PACKS[r.pack]}.
Speaking stats: ${r.stats || 'n/a'}

Last part of the conversation:
${convo || 'n/a'}

Write the guest's personality card. Reply with JSON only:
{"type": "a funny 2-4 word talk-type name like The Storyteller, Overthinker Supreme, Main Character", "emoji": "one emoji", "vibe": "one sentence on how they talk and think, under 22 words", "traits": ["3 short traits, each 1-3 words"], "bestQuote": "their single best line, copied from their answers, max 14 words", "fix": "one speaking tip for next episode, under 20 words", "roast": "one light, kind roast line, under 16 words"}
Base everything on their actual answers. No markdown.`;
  }
  return `${who}
Topic area: ${PACKS[r.pack]}. Current heat: ${HEATS[r.heat]} (0 Chill = light and fun, 3 No-filter = deep, personal, thought-provoking). Answers so far: ${r.count}.
Speaking stats for the last answer: ${r.stats || 'n/a'}

Conversation so far:
${convo}

Now react to the guest's LAST answer and ask ONE follow-up question.
Rules for the question: build on a specific detail they just said (quote 1-4 of their words), make them think, explain, choose, or give an example. Under 22 words. Never yes/no. If the last answer was very short or empty, ask an easier, fun question instead. Match the heat. Keep it safe and kind, no medical, legal or explicit topics.
Reply with JSON only:
{"react": "a short, natural host reaction to what they said, under 16 words", "question": "the follow-up question", "chat": ["4 short live-chat comments from viewers reacting to the answer, Gen Z style, each under 6 words, emojis allowed"], "spark": "the 1-4 word detail you picked from their answer"}
No markdown.`;
}

// Shapes the model output into what the game expects, with safe lengths.
export function shape(mode, out) {
  if (mode === 'final') {
    return {
      type: clip(out.type, 40) || 'The Talker', emoji: clip(out.emoji, 8) || '🎙️', vibe: clip(out.vibe, 180),
      traits: (Array.isArray(out.traits) ? out.traits : []).slice(0, 3).map((t) => clip(t, 30)).filter(Boolean),
      bestQuote: clip(out.bestQuote, 120), fix: clip(out.fix, 160), roast: clip(out.roast, 140),
    };
  }
  return {
    react: clip(out.react, 140), question: clip(out.question, 200), spark: clip(out.spark, 40),
    chat: (Array.isArray(out.chat) ? out.chat : []).slice(0, 4).map((c) => clip(c, 40)).filter(Boolean),
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: 'The AI host is not set up on this server yet.' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  if (!body || typeof body !== 'object') return res.status(400).json({ error: 'Bad request.' });
  if (JSON.stringify(body).length > 12000) return res.status(413).json({ error: 'Too much data.' });
  const device = String(body.device || '');
  if (!/^[a-z0-9-]{8,64}$/i.test(device)) return res.status(400).json({ error: 'Missing device id.' });
  const r = readBody(body);
  if (r.mode === 'next' && !r.history.length) return res.status(400).json({ error: 'Nothing to reply to yet.' });
  if (!(await allow(device))) return res.status(429).json({ error: 'The host needs a break. Come back tomorrow.' });

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const resp = await fetch(`${BASE}/chat/completions`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      // gpt-5 models: no temperature, and max_completion_tokens includes reasoning tokens.
      body: JSON.stringify({ model: MODEL, messages: [{ role: 'user', content: buildPrompt(r) }], response_format: { type: 'json_object' }, max_completion_tokens: 1200, reasoning_effort: 'minimal' }),
    });
    if (!resp.ok) return res.status(502).json({ error: 'The host is busy. Try again.' });
    const j = await resp.json();
    const out = shape(r.mode, JSON.parse(j.choices?.[0]?.message?.content || '{}'));
    if (r.mode === 'next' && !out.question) return res.status(502).json({ error: 'The host lost the thread. Try again.' });
    return res.status(200).json(out);
  } catch {
    return res.status(502).json({ error: 'The host could not answer right now.' });
  } finally {
    clearTimeout(timer);
  }
}
