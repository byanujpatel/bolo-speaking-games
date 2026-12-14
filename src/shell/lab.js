// Kivi Lab (answers the 6 "test with real Kivi" questions) and settings.
import { mic } from '../engine/mic.js';
import { getState, persist, setting } from '../engine/store.js';
import { scriptMix } from '../engine/text.js';
import { canRecognize } from '../engine/speech.js';
import { attachKiviInput } from '../engine/kivi-input.js';
import { esc, toast } from '../engine/ui.js';

export function renderLab(page) {
  const st = getState().settings;
  const lab = (st.kiviLab ||= {});
  page.innerHTML = `
  <h1 style="font-size:40px;font-weight:850;letter-spacing:-.04em">Kivi Lab and settings</h1>
  <p class="muted" style="margin-top:6px">Check how Kivi behaves in this browser. Answers save automatically.</p>

  <div class="section-h"><h2>1. Talk into this box</h2><span class="muted" style="font-size:13px">Answers: paste or keystrokes, delay, markdown, mic sharing</span></div>
  <div class="card stack">
    <div class="row wrap"><button class="btn primary" data-mic type="button">🎙️ Start mic meter</button><span class="chip" data-level>Mic off</span><span class="muted" style="font-size:13px">Start the meter, then press fn, say a sentence or two, and press fn.</span></div>
    <textarea data-box rows="3" style="width:100%;border-radius:12px;border:1px solid var(--line-2);background:var(--card-2);padding:12px" placeholder="Kivi types here"></textarea>
    <div class="mono faint" data-log style="font-size:12px;max-height:120px;overflow:auto"></div>
  </div>

  <div class="section-h"><h2>2. Native script</h2><span class="muted" style="font-size:13px">For the No-English Challenge</span></div>
  <div class="card stack"><p>Switch Kivi to Hindi (or your language), click the box, press fn and say: <b>“मेरा नाम ... है और मुझे office जाना है”</b> (include one English word).</p>
    <textarea data-script rows="2" style="width:100%;border-radius:12px;border:1px solid var(--line-2);background:var(--card-2);padding:12px" placeholder="Kivi types here"></textarea></div>

  <div class="section-h"><h2>3. Edit mode (Hey Kivi)</h2><span class="muted" style="font-size:13px">For Edit Speedrun</span></div>
  <div class="card stack"><p>In each box: click it, press ⌘A, hold <b>fn + ⌃</b> and say “make this formal”.</p>
    <div class="grid g2">
      <div><div class="faint" style="font-size:12px;margin-bottom:4px">Plain textarea</div><textarea data-edit-ta rows="3" style="width:100%;border-radius:12px;border:1px solid var(--line-2);background:var(--card-2);padding:12px">bro the demo is gonna be lit, see u there</textarea></div>
      <div><div class="faint" style="font-size:12px;margin-bottom:4px">contenteditable div</div><div data-edit-ce contenteditable="true" style="min-height:76px;border-radius:12px;border:1px solid var(--line-2);background:var(--card-2);padding:12px">bro the demo is gonna be lit, see u there</div></div>
    </div></div>

  <div class="section-h"><h2>Results</h2></div>
  <div class="stack" data-results></div>

  <div class="section-h"><h2>Settings</h2></div>
  <div class="card stack">
    <label class="row spread"><span><b>Voice input</b><br><span class="faint" style="font-size:13px">Kivi is the default. Browser voice works in Chrome without Kivi, but Chrome sends the audio to Google.</span></span>
      <select data-voice style="padding:8px;border-radius:8px;background:var(--card-2);border:1px solid var(--line-2)"><option value="kivi">Kivi (fn key)</option><option value="browser" ${canRecognize ? '' : 'disabled'}>Browser voice${canRecognize ? '' : ' (not in this browser)'}</option></select></label>
    <label class="row spread"><span><b>Hands-free</b><br><span class="faint" style="font-size:13px">Keep the mic listening on game pages so a turn starts when you speak. Just press fn. Sound is measured on this Mac only.</span></span><input type="checkbox" data-hands ${st.handsFree !== false ? 'checked' : ''}></label>
    <label class="row spread"><span><b>Sound effects</b></span><input type="checkbox" data-sound ${st.sound ? 'checked' : ''}></label>
    <div class="row spread"><span><b>Mic sensitivity</b><br><span class="faint" style="font-size:13px">Noisy room? Stay quiet for 2 seconds while it listens.</span></span><button class="btn sm" data-cal type="button">Recalibrate</button></div>
    <label class="stack" style="gap:4px"><b>My names</b><span class="faint" style="font-size:13px">Names in Latin letters that should not count as English words (comma separated).</span><input data-names value="${esc((st.names || []).join(', '))}" style="padding:10px;border-radius:8px;background:var(--card-2);border:1px solid var(--line-2)"></label>
  </div>`;

  const res = page.querySelector('[data-results]');
  const drawRes = () => {
    const row = (ok, q, a) => `<div class="check ${ok === true ? 'ok' : ok === false ? 'no' : ''}"><span class="box">${ok === true ? '✓' : ok === false ? '✗' : '?'}</span><span><b>${q}</b><br><span class="faint" style="font-size:13px">${a}</span></span></div>`;
    res.innerHTML = [
      row(lab.paste != null ? true : null, 'Does Kivi paste or type?', lab.paste == null ? 'Not tested yet.' : lab.paste ? 'Kivi pastes (insertFromPaste). Games catch it instantly.' : `Kivi types fast keystrokes (${lab.burstInfo || 'burst'}). The burst rule catches it.`),
      row(lab.delay != null ? true : null, 'Delay from end of speech to text', lab.delay == null ? 'Start the mic meter first, then talk.' : `About ${lab.delay.toFixed(1)} s after you stop talking.`),
      row(lab.markdown == null ? null : !lab.markdown, 'Does Kivi add markdown?', lab.markdown == null ? 'Not tested yet.' : lab.markdown ? 'Yes: games strip ** and # before scoring.' : 'No, plain text.'),
      row(lab.micShare, 'Can Kivi and the meter share the mic?', lab.micShare == null ? 'Start the meter, then talk with fn.' : lab.micShare ? 'Yes: the meter heard you while Kivi listened.' : 'The meter heard nothing while Kivi listened. Mic-only games may not work.'),
      row(lab.native == null ? null : lab.native > 0.5, 'Native script output', lab.native == null ? 'Not tested yet.' : `${Math.round(lab.native * 100)}% non-Latin letters. ${lab.englishIn ? `English words came out in ${lab.englishIn}.` : ''}`),
      row(lab.editTa == null && lab.editCe == null ? null : !!(lab.editTa || lab.editCe), 'Edit mode works in', `Textarea: ${lab.editTa == null ? '?' : lab.editTa ? 'yes' : 'no'} · contenteditable: ${lab.editCe == null ? '?' : lab.editCe ? 'yes' : 'no'}`),
    ].join('');
  };
  drawRes();
  const save = () => { persist(); drawRes(); };

  // 1. Paste / burst / delay / markdown / mic sharing
  const box = page.querySelector('[data-box]'), log = page.querySelector('[data-log]'), lvl = page.querySelector('[data-level]');
  let lastSpeechEnd = 0, heardDuring = false, events = [];
  const offs = [];
  box.addEventListener('input', (e) => {
    const now = performance.now();
    events.push({ t: now, type: e.inputType, n: (e.data || '').length });
    log.innerHTML = events.slice(-8).map((x, i, a) => `${x.type} · ${x.n} chars · +${i ? Math.round(x.t - a[i - 1].t) : 0} ms`).join('<br>');
    if (events.length === 1 || now - events[events.length - 2].t > 1500) {
      if (lastSpeechEnd && now - lastSpeechEnd < 15000) { lab.delay = (now - lastSpeechEnd) / 1000; }
    }
  });
  const ki = attachKiviInput(box, {
    keepFocus: false,
    onSubmit: ({ text }) => {
      const recent = events.filter((x) => performance.now() - x.t < 8000);
      lab.paste = recent.some((x) => x.type === 'insertFromPaste');
      if (!lab.paste) lab.burstInfo = `${recent.length} events`;
      lab.markdown = /\*\*|^#{1,6}\s|^\s*[-*]\s/m.test(text);
      if (mic.state === 'on') lab.micShare = heardDuring;
      events = []; heardDuring = false;
      box.value = text;
      save();
      toast('Kivi Lab updated');
    },
  });
  page.querySelector('[data-mic]').addEventListener('click', async () => {
    if (!(await mic.start())) { toast(mic.error); return; }
    offs.push(mic.on('level', (e) => { lvl.textContent = e.speaking ? '🟢 Hearing you' : `Level ${Math.round(e.level * 100)}`; }));
    offs.push(mic.on('speechstart', () => { heardDuring = true; }));
    offs.push(mic.on('speechend', () => { lastSpeechEnd = performance.now(); }));
    toast('Mic meter on');
  });

  // 2. Native script
  const sc = page.querySelector('[data-script]');
  const ks = attachKiviInput(sc, {
    keepFocus: false,
    onSubmit: ({ text }) => {
      sc.value = text;
      const m = scriptMix(text);
      lab.native = 1 - (m.share.latin || 0);
      lab.englishIn = /[a-z]{3,}/i.test(text) ? 'Latin letters' : /ऑफिस|ऑफ़िस|ऑफ़िस/.test(text) ? 'Devanagari' : null;
      save();
    },
  });

  // 3. Edit mode
  const ta = page.querySelector('[data-edit-ta]'), ce = page.querySelector('[data-edit-ce]');
  const orig = ta.value;
  const watch = (el, key, get) => el.addEventListener('input', () => {
    clearTimeout(el._t);
    el._t = setTimeout(() => { const v = get(); if (v.trim() && v.trim() !== orig) { lab[key] = true; save(); } }, 700);
  });
  watch(ta, 'editTa', () => ta.value);
  watch(ce, 'editCe', () => ce.innerText);

  // Settings
  const voice = page.querySelector('[data-voice]');
  voice.value = st.voice || 'kivi';
  voice.addEventListener('change', () => { setting('voice', voice.value); toast(voice.value === 'browser' ? 'Browser voice on (Chrome speech service)' : 'Kivi input on'); });
  page.querySelector('[data-sound]').addEventListener('change', (e) => setting('sound', e.target.checked));
  page.querySelector('[data-hands]').addEventListener('change', (e) => { setting('handsFree', e.target.checked); toast(e.target.checked ? 'Hands-free on: just press fn and talk' : 'Hands-free off: tap the mic each turn'); });
  page.querySelector('[data-cal]').addEventListener('click', async (e) => {
    e.target.textContent = 'Stay quiet…';
    const ok = await mic.calibrate();
    e.target.textContent = 'Recalibrate';
    toast(ok ? 'Mic calibrated' : mic.error);
  });
  page.querySelector('[data-names]').addEventListener('change', (e) => setting('names', e.target.value.split(',').map((x) => x.trim()).filter(Boolean)));

  return () => { offs.forEach((f) => f()); ki.destroy(); ks.destroy(); mic.stop(); };
}
