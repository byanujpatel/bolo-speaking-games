// Weekly report card: graded in the browser; optional GPT remarks through /api/remarks.
import { getState, persist } from '../engine/store.js';
import { avgMetric, langTotals } from '../engine/stats.js';
import { fillers, lowerWords, repeatedPhrases, topWords } from '../engine/text.js';
import { dayKey, lastNDays } from '../engine/rng.js';
import { esc, fmt, fmt1, toast } from '../engine/ui.js';

const band = (v, cuts, lowerIsBetter) => {
  if (v == null) return '–';
  const [a, b, c] = cuts;
  if (lowerIsBetter) return v < a ? 'A+' : v <= b ? 'A' : v <= c ? 'B' : 'C';
  return v > a ? 'A+' : v >= b ? 'A' : v >= c ? 'B' : 'C';
};

export function weekReport() {
  const s = getState();
  const days = new Set(lastNDays(7));
  const turns = s.turns.filter((t) => days.has(t.day) && t.words >= 5);
  const words = turns.reduce((a, t) => a + t.words, 0);
  const langs = langTotals(7);
  const langNames = Object.keys(langs).filter((l) => l !== 'Hinglish');
  const hasHinglish = !!langs.Hinglish;
  const v = {
    pauses: avgMetric(turns, 'pauses'), fillers: avgMetric(turns, 'fillers'), hedges: avgMetric(turns, 'hedges'),
    unique: avgMetric(turns, 'unique'), coherence: avgMetric(turns, 'coherence'), words, langs: langNames.length,
  };
  const subjects = [
    { name: 'Fluency', what: 'pauses per minute', v: v.pauses, g: band(v.pauses, [1, 2, 4], true) },
    { name: 'Filler control', what: 'fillers per 100 words', v: v.fillers, g: band(v.fillers, [1, 3, 6], true) },
    { name: 'Confidence', what: 'hedges per 100 words', v: v.hedges, g: band(v.hedges, [1, 2, 4], true) },
    { name: 'Vocabulary', what: 'unique words per 100', v: v.unique, g: band(v.unique, [70, 60, 50], false) },
    { name: 'Coherence', what: '% of sentences that link', v: v.coherence, g: band(v.coherence, [85, 70, 55], false) },
    { name: 'Volume', what: 'words this week', v: words, g: words > 5000 ? 'A+' : words >= 2000 ? 'A' : words >= 500 ? 'B' : 'C' },
    { name: 'Languages', what: 'languages used', v: langNames.length, g: langNames.length >= 3 ? 'A+' : langNames.length === 2 ? 'A' : hasHinglish ? 'B' : langNames.length ? 'C' : '–' },
  ];
  const recent = s.corpus.split(/\s+/).slice(-3000).join(' ');
  const f = fillers(recent);
  const lw = lowerWords(recent);
  const graded = subjects.filter((x) => x.g !== '–');
  const rank = { 'A+': 4, A: 3, B: 2, C: 1 };
  const best = [...graded].sort((a, b) => rank[b.g] - rank[a.g])[0];
  const worst = [...graded].sort((a, b) => rank[a.g] - rank[b.g])[0];
  const remark = !turns.length ? 'No turns this week. Speak up, beta! One game a day is enough.'
    : [f.top ? `Your top filler was “${f.top[0]}”, ${f.top[1]} times.` : 'Not a single filler. Shabaash!',
      best ? `Best subject: ${best.name} (${best.g}).` : '',
      worst && worst !== best ? `Needs work: ${worst.name}. Practise it this week.` : ''].filter(Boolean).join(' ');
  return { subjects, turns, words, remark, top: topWords(lw, 8), phrases: repeatedPhrases(lw, 3).slice(0, 5), filler: f.top, from: lastNDays(7)[0], to: dayKey() };
}

function deviceId() {
  const st = getState().settings;
  st.deviceId ||= Math.random().toString(36).slice(2) + Date.now().toString(36);
  persist();
  return st.deviceId;
}

async function fetchRemarks(rep) {
  const s = getState();
  const today = dayKey();
  if (s.remarks[today]) return s.remarks[today];
  const words = s.corpus.split(/\s+/);
  const excerpts = [0.2, 0.55, 0.9].map((p) => words.slice(Math.floor(words.length * p), Math.floor(words.length * p) + 60).join(' ')).filter(Boolean);
  const res = await fetch('/api/remarks', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ device: deviceId(), subjects: rep.subjects.map(({ name, v, g }) => ({ name, value: v == null ? null : Math.round(v * 10) / 10, grade: g })), topWords: rep.top, phrases: rep.phrases, excerpts }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Remarks are not available (${res.status})`);
  const json = await res.json();
  s.remarks[today] = json;
  for (const k of Object.keys(s.remarks)) if (!lastNDays(14).includes(k)) delete s.remarks[k];
  persist();
  return json;
}

function drawReport(rep, remarks) {
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1350;
  const g = c.getContext('2d');
  g.fillStyle = '#fbf7ea'; g.fillRect(0, 0, 1080, 1350);
  g.strokeStyle = '#c9b98a'; g.lineWidth = 6; g.strokeRect(36, 36, 1008, 1278);
  g.fillStyle = '#2b2410'; g.textAlign = 'center';
  g.font = '800 54px Georgia, serif'; g.fillText('Bolo Public School', 540, 130);
  g.font = '500 32px Georgia, serif'; g.fillText(`Weekly Report Card · ${rep.from} to ${rep.to}`, 540, 180);
  g.textAlign = 'left'; g.font = '700 34px Georgia, serif';
  rep.subjects.forEach((s, i) => {
    const y = 290 + i * 92;
    g.fillStyle = '#2b2410'; g.fillText(s.name, 100, y);
    g.font = '400 24px Georgia, serif'; g.fillStyle = '#6b5f3e';
    g.fillText(`${s.v == null ? '–' : Math.round(s.v * 10) / 10} ${s.what}`, 100, y + 32);
    g.font = '800 54px Georgia, serif'; g.fillStyle = s.g === 'C' ? '#b3261e' : '#1f6b3a'; g.fillText(s.g, 880, y + 10);
    g.font = '700 34px Georgia, serif';
    g.strokeStyle = '#e4d9b8'; g.lineWidth = 2; g.beginPath(); g.moveTo(100, y + 52); g.lineTo(980, y + 52); g.stroke();
  });
  g.fillStyle = '#2b2410'; g.font = '700 30px Georgia, serif'; g.fillText("Class teacher's remarks", 100, 980);
  g.font = 'italic 27px Georgia, serif'; g.fillStyle = '#3d3420';
  const text = remarks ? `${remarks.strength} ${remarks.fix} ${remarks.funnyLine || ''}` : rep.remark;
  wrapText(g, text, 100, 1025, 880, 38, 5);
  g.font = '600 26px Georgia, serif'; g.fillStyle = '#2b2410'; g.fillText("Mummy's signature: ____________________", 100, 1260);
  return c;
}
function wrapText(g, text, x, y, maxW, lh, max) {
  let line = '', n = 0;
  for (const w of String(text).split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y + n * lh); line = w; if (++n >= max) return; } else line = t;
  }
  if (line) g.fillText(line, x, y + n * lh);
}

export function renderReport(page) {
  const rep = weekReport();
  const cached = getState().remarks[dayKey()];
  const draw = (remarks) => {
    page.innerHTML = `
    <div class="row spread wrap"><h1 style="font-size:40px;font-weight:850;letter-spacing:-.04em">Report card</h1><span class="muted">${rep.from} to ${rep.to} · ${fmt(rep.words)} words · ${rep.turns.length} turns</span></div>
    <div class="card pad-lg" style="margin-top:16px;background:color-mix(in srgb, var(--accent) 7%, var(--card));font-family:Georgia,serif">
      <div style="text-align:center"><div style="font-size:30px;font-weight:800">Bolo Public School</div><div class="muted">Weekly Report Card</div></div>
      <table style="width:100%;border-collapse:collapse;margin-top:18px;font-size:17px">
        <thead><tr style="text-align:left;color:var(--text-3);font-size:13px;font-family:var(--font)"><th style="padding:8px 0">Subject</th><th>This week</th><th>A+ / A / B / C</th><th style="text-align:right">Grade</th></tr></thead>
        <tbody>${rep.subjects.map((s) => `<tr style="border-top:1px solid var(--line-2)"><td style="padding:12px 0;font-weight:700">${s.name}</td><td>${s.v == null ? '–' : fmt1(s.v)} <span class="faint" style="font-size:13px">${s.what}</span></td><td class="faint" style="font-size:13px;font-family:var(--font)">${legend(s.name)}</td><td style="text-align:right;font-size:28px;font-weight:800;color:${s.g === 'C' ? 'var(--bad)' : s.g === '–' ? 'var(--text-3)' : 'var(--good)'}">${s.g}</td></tr>`).join('')}</tbody>
      </table>
      <div style="margin-top:22px"><b>Class teacher's remarks</b>
        ${remarks ? `<p style="margin-top:6px;font-style:italic"><b>${esc(remarks.title || '')}</b></p><ul style="margin:6px 0">${(remarks.patterns || []).map((p) => `<li>${esc(p)}</li>`).join('')}</ul><p>💪 ${esc(remarks.strength || '')}</p><p>🔧 ${esc(remarks.fix || '')}</p><p>🎯 ${esc(remarks.challenge || '')}</p><p style="font-style:italic">${esc(remarks.funnyLine || '')}</p>` : `<p style="margin-top:6px;font-style:italic">${esc(rep.remark)}</p>`}
      </div>
      <p style="margin-top:22px">Mummy's signature: ________________________</p>
    </div>
    <div class="row wrap" style="margin-top:14px">
      <button class="btn primary" data-img type="button">Download as image</button>
      ${remarks ? '' : '<button class="btn" data-gpt type="button">✨ Get remarks (sends 3 short excerpts to OpenAI)</button>'}
      <a class="btn ghost" href="#/progress">My progress →</a>
    </div>
    <p class="faint" style="font-size:12px;margin-top:10px">Grades are worked out in your browser. Remarks are optional, once a day, and only send your numbers, top words and three short excerpts.</p>`;
    page.querySelector('[data-img]').addEventListener('click', () => {
      const a = document.createElement('a');
      a.download = `bolo-report-${rep.to}.png`;
      a.href = drawReport(rep, remarks).toDataURL('image/png');
      a.click();
    });
    page.querySelector('[data-gpt]')?.addEventListener('click', async (e) => {
      e.target.disabled = true; e.target.textContent = 'Asking the class teacher…';
      try { draw(await fetchRemarks(rep)); }
      catch (err) { toast(err.message || 'Remarks are not available right now'); e.target.disabled = false; e.target.textContent = '✨ Get remarks'; }
    });
  };
  draw(cached || null);
}

function legend(name) {
  return { Fluency: '<1 · 1–2 · 2–4 · >4', 'Filler control': '<1 · 1–3 · 3–6 · >6', Confidence: '<1 · 1–2 · 2–4 · >4', Vocabulary: '>70 · 60–70 · 50–60 · <50', Coherence: '>85 · 70–85 · 55–70 · <55', Volume: '>5k · 2k–5k · 500–2k · <500', Languages: '3+ · 2 · 1+Hinglish · 1' }[name] || '';
}
