// Vercel serverless function: weekly report-card remarks from GPT.
// The API key lives only here (env OPENAI_API_KEY). One call per device per day.
// The browser sends only stats, top words, repeated phrases and 3 short excerpts, never the full history.

const MODEL = 'gpt-5-nano'; // the only model this account can use
const BASE = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
const DAY_S = 60 * 60 * 24;
const memory = new Map(); // fallback limiter when no KV store is configured (per server instance only)

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const today = () => new Date().toISOString().slice(0, 10);

// Returns true if this device may call today. Uses Vercel KV / Upstash REST when configured.
async function allow(device) {
  const key = `remarks:${device}:${today()}`;
  const url = process.env.KV_REST_API_URL, token = process.env.KV_REST_API_TOKEN;
  if (url && token) {
    const r = await fetch(`${url}/set/${encodeURIComponent(key)}/1?NX=true&EX=${DAY_S}`, { headers: { Authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => ({}));
    return j.result === 'OK';
  }
  for (const [k, t] of memory) if (Date.now() - t > DAY_S * 1000) memory.delete(k);
  if (memory.has(key)) return false;
  memory.set(key, Date.now());
  return true;
}

function buildPrompt(b) {
  const subjects = (Array.isArray(b.subjects) ? b.subjects : []).slice(0, 8).map((s) => `${clip(s.name, 30)}: ${s.value ?? 'n/a'} (grade ${clip(s.grade, 3)})`).join('\n');
  const top = (Array.isArray(b.topWords) ? b.topWords : []).slice(0, 10).map((w) => (Array.isArray(w) ? `${clip(w[0], 24)} ×${Number(w[1]) || 0}` : clip(w, 24))).join(', ');
  const phrases = (Array.isArray(b.phrases) ? b.phrases : []).slice(0, 5).map((p) => (Array.isArray(p) ? `“${clip(p[0], 40)}” ×${Number(p[1]) || 0}` : clip(p, 40))).join(', ');
  const ex = (Array.isArray(b.excerpts) ? b.excerpts : []).slice(0, 3).map((e, i) => `${i + 1}. ${clip(e, 450)}`).join('\n');
  return `You are a warm, funny Indian class teacher writing a weekly speaking report card for one student who practises speaking with voice games.

This week's grades:
${subjects}

Most used words: ${top || 'n/a'}
Repeated phrases: ${phrases || 'n/a'}
Three short excerpts of what they said:
${ex || 'n/a'}

Reply with JSON only, in this exact shape:
{"title": "a 3-6 word nickname for this week", "patterns": ["3 specific speaking patterns you noticed, each under 14 words"], "strength": "one sentence on what they do well", "fix": "one concrete, actionable fix for next week, under 25 words", "challenge": "one small speaking challenge for tomorrow, under 20 words", "funnyLine": "one gentle funny teacher-style line, under 18 words"}
Be specific to the data. Never quote more than 6 words from the excerpts. No markdown.`;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: 'Remarks are not set up on this server yet.' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  if (!body || typeof body !== 'object') return res.status(400).json({ error: 'Bad request.' });
  if (JSON.stringify(body).length > 12000) return res.status(413).json({ error: 'Too much data.' });
  const device = String(body.device || '');
  if (!/^[a-z0-9-]{8,64}$/i.test(device)) return res.status(400).json({ error: 'Missing device id.' });
  if (!(await allow(device))) return res.status(429).json({ error: 'You already got today’s remarks. Come back tomorrow.' });

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(`${BASE}/chat/completions`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      // gpt-5 models: no temperature, and max_completion_tokens includes reasoning tokens.
      body: JSON.stringify({ model: MODEL, messages: [{ role: 'user', content: buildPrompt(body) }], response_format: { type: 'json_object' }, max_completion_tokens: 2000, reasoning_effort: 'minimal' }),
    });
    if (!r.ok) return res.status(502).json({ error: 'The remarks service is busy. Try again later.' });
    const j = await r.json();
    const out = JSON.parse(j.choices?.[0]?.message?.content || '{}');
    return res.status(200).json({
      title: clip(out.title, 60), patterns: (Array.isArray(out.patterns) ? out.patterns : []).slice(0, 3).map((p) => clip(p, 120)),
      strength: clip(out.strength, 200), fix: clip(out.fix, 200), challenge: clip(out.challenge, 160), funnyLine: clip(out.funnyLine, 160),
    });
  } catch {
    return res.status(502).json({ error: 'Remarks could not be written right now.' });
  } finally {
    clearTimeout(timer);
  }
}
