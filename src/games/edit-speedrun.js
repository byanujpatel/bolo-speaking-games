// Edit Speedrun: select the text, hold fn + ⌃, say one command; Kivi rewrites it. 10 puzzles against the clock.
import { SETS, runChecks } from './edit-checks.js';
import { getState } from '../engine/store.js';

const time = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

export default {
  mount(ctx) {
    const { el, data, esc, sfx } = ctx;
    data.best ||= {}; data.splits ||= {};
    const lab = getState().settings.kiviLab || {};
    let useCE = data.editor ? data.editor === 'ce' : lab.editTa === false && lab.editCe === true;
    let setIdx = 0, puzzles = [], i = 0, t0 = 0, running = false, splits = [], retries = 0, manualKeys = 0, tick = 0, lastCheckAt = 0;

    el.innerHTML = `
      <div class="row spread wrap" data-top></div>
      <div class="grid" style="grid-template-columns:minmax(0,1fr) 230px;gap:16px;margin-top:14px" data-body>
        <div class="stack">
          <div class="prompt-card"><div class="row spread"><span class="k" data-num></span><span class="mono" style="font-size:22px;font-weight:800" data-clock>0:00.0</span></div><div class="t" data-goal></div></div>
          <div data-editor-wrap></div>
          <div class="row wrap"><button class="btn sm" data-undo type="button">↺ Undo to original</button><button class="btn sm" data-check type="button">Check now</button><button class="btn sm ghost" data-skip type="button">Skip (+30 s)</button>
            <label class="faint row" style="font-size:12px;margin-left:auto">Editor <select data-ed style="padding:5px;border-radius:8px;background:var(--card-2);border:1px solid var(--line-2)"><option value="ta">Text area</option><option value="ce">Rich box</option></select></label></div>
          <div data-msg class="tray-status" style="min-height:24px"></div>
        </div>
        <div class="card stack" style="padding:14px"><b>Splits</b><div data-splits class="stack" style="gap:4px;font-size:13px"></div></div>
      </div>
      <p class="faint" style="font-size:12px;margin-top:10px">How: click the box, press ⌘A, hold <b>fn + ⌃</b> and say the fix, like “make this a bullet list”. Typed edits pass too, but the run is tagged manual and sets no record.</p>`;
    const msg = el.querySelector('[data-msg]'), wrap = el.querySelector('[data-editor-wrap]');
    let ed = null;
    const getText = () => (useCE ? ed.innerText : ed.value);
    const setText = (t) => { if (useCE) ed.innerText = t; else ed.value = t; };

    function buildEditor() {
      wrap.innerHTML = useCE
        ? `<div data-ed-box contenteditable="true" spellcheck="false" style="min-height:170px;padding:16px;border-radius:14px;border:1px solid var(--line-2);background:var(--card-2);font-size:16px;line-height:1.6;white-space:pre-wrap;outline:none"></div>`
        : `<textarea data-ed-box spellcheck="false" style="width:100%;min-height:170px;padding:16px;border-radius:14px;border:1px solid var(--line-2);background:var(--card-2);font-size:16px;line-height:1.6;resize:vertical;outline:none"></textarea>`;
      ed = wrap.querySelector('[data-ed-box]');
      el.querySelector('[data-ed]').value = useCE ? 'ce' : 'ta';
      let prev = '';
      ed.addEventListener('focus', () => { prev = getText(); });
      ed.addEventListener('keydown', () => startClock());
      ed.addEventListener('select', () => startClock());
      ed.addEventListener('mouseup', () => { if ((window.getSelection()?.toString() || '').length) startClock(); });
      ed.addEventListener('input', (e) => {
        startClock();
        const now = getText();
        const big = ['insertFromPaste', 'insertReplacementText', 'insertFromDrop'].includes(e.inputType) || Math.abs(now.length - prev.length) >= 12 || (e.data && e.data.length >= 12);
        if (!big && (e.inputType === 'insertText' || e.inputType?.startsWith('delete'))) manualKeys++;
        const orig = puzzles[i].text;
        if (big && now.startsWith(orig) && now.length > orig.length + 3) msg.innerHTML = '💡 Select the text first (⌘A), then hold <b>fn + ⌃</b>, so Kivi replaces it.';
        prev = now;
        clearTimeout(ed._t);
        if (big) ed._t = setTimeout(check, 650);
      });
      setTimeout(() => ed.focus(), 50);
    }

    function startClock() {
      if (running || i >= puzzles.length) return;
      running = true; t0 = performance.now() - (splits.reduce((a, s) => a + s.t, 0) * 1000);
      tick = setInterval(() => { el.querySelector('[data-clock]').textContent = time((performance.now() - t0) / 1000); }, 100);
    }
    const elapsed = () => (running ? (performance.now() - t0) / 1000 : splits.reduce((a, s) => a + s.t, 0));

    function renderTop() {
      const top = el.querySelector('[data-top]');
      top.innerHTML = SETS.map((s, k) => `<button class="lvl ${k === setIdx ? 'on' : ''}" data-set="${k}" type="button">${s.name} · par ${Math.floor(s.par / 60)}:${String(s.par % 60).padStart(2, '0')}${data.best[k] ? ` · best ${time(data.best[k])}` : ''}</button>`).join('') + (ctx.daily ? '<span class="chip acc">Daily set: same puzzles for everyone</span>' : '');
      top.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => { setIdx = +b.dataset.set; start(); }));
    }
    function renderPuzzle() {
      const p = puzzles[i];
      el.querySelector('[data-num]').textContent = `Puzzle ${i + 1} of ${puzzles.length}`;
      el.querySelector('[data-goal]').textContent = `Goal: ${p.goal}`;
      setText(p.text);
      msg.textContent = '';
      ed.focus();
    }
    function renderSplits() {
      el.querySelector('[data-splits]').innerHTML = puzzles.map((p, k) => {
        const s = splits[k];
        const best = data.splits[`${setIdx}:${k}`];
        return `<div class="row spread" style="${k === i ? 'font-weight:800' : ''}"><span>${k + 1}. ${esc(p.goal.slice(0, 18))}${p.goal.length > 18 ? '…' : ''}</span><span class="mono ${s ? (s.skip ? 'faint' : '') : 'faint'}">${s ? (s.skip ? 'skip' : s.t.toFixed(1) + 's') : best ? best.toFixed(1) + 's' : '–'}</span></div>`;
      }).join('');
    }

    function check() {
      if (i >= puzzles.length || performance.now() - lastCheckAt < 200) return;
      lastCheckAt = performance.now();
      const r = runChecks(getText(), puzzles[i].checks);
      if (r.pass) pass(false);
      else { retries++; sfx.bad(); msg.innerHTML = `<span style="color:var(--bad)">✗ ${esc(r.msg)}</span> · edit again or press Undo.`; ctx.shake(wrap); }
    }
    function pass(skip) {
      const before = splits.reduce((a, s) => a + s.t, 0);
      const t = Math.max(0.1, elapsed() - before) + (skip ? 30 : 0);
      if (skip) t0 -= 30000;
      splits[i] = { t, skip };
      if (!skip) { sfx.good(); msg.innerHTML = `<span style="color:var(--good)">✓ ${t.toFixed(1)} s</span>`; wrap.animate?.([{ boxShadow: '0 0 0 4px var(--good)' }, { boxShadow: '0 0 0 0 transparent' }], 500); }
      i++;
      renderSplits();
      if (i >= puzzles.length) return done();
      setTimeout(renderPuzzle, skip ? 0 : 450);
    }

    function done() {
      clearInterval(tick); running = false;
      const total = splits.reduce((a, s) => a + s.t, 0);
      const par = SETS[setIdx].par;
      const manual = manualKeys > 25;
      const medal = total <= par ? 'gold' : total <= par * 1.5 ? 'silver' : 'bronze';
      const badges = [];
      if (!manual) {
        if (!retries && !splits.some((s) => s.skip)) badges.push('one-shot');
        if (medal === 'gold') badges.push('gold-run');
        if (!data.best[setIdx] || total < data.best[setIdx]) data.best[setIdx] = total;
        splits.forEach((s, k) => { const key = `${setIdx}:${k}`; if (!s.skip && (!data.splits[key] || s.t < data.splits[key])) data.splits[key] = s.t; });
        ctx.save();
      }
      ctx.finish({
        score100: medal === 'gold' ? 100 : medal === 'silver' ? 75 : 50,
        stars: medal === 'gold' ? 3 : medal === 'silver' ? 2 : 1,
        title: `${medal === 'gold' ? '🥇 Gold' : medal === 'silver' ? '🥈 Silver' : '🥉 Bronze'}${manual ? ' (manual run)' : ''}`,
        sub: manual ? 'Most edits were typed key by key, so this run sets no record. Try Kivi edit mode: ⌘A, hold fn + ⌃, speak.' : `Par is ${time(par)}.`,
        big: time(total),
        stats: [{ k: 'Retries', v: retries }, { k: 'Skipped', v: splits.filter((s) => s.skip).length }, { k: 'Best split', v: `${Math.min(...splits.filter((s) => !s.skip).map((s) => s.t), 999).toFixed(1)} s` }, { k: 'Personal best', v: data.best[setIdx] ? time(data.best[setIdx]) : '–' }],
        badges, manual,
        records: manual ? {} : { [`set${setIdx}`]: { v: Math.round(total * 10) / 10, label: `${SETS[setIdx].name} best time`, unit: 's', lower: true } },
        again: () => start(),
        tip: { e: '⚡', title: 'Shorter commands land faster', body: 'Say the goal in 3–6 words: “bullet list, five items”, “make it formal”, “under twenty words”.' },
        shareLines: [`${SETS[setIdx].name} in ${time(total)}`, `${retries} retries`],
      });
    }

    function start() {
      clearInterval(tick);
      const base = SETS[setIdx].puzzles;
      puzzles = ctx.daily ? ctx.shuffle(base, ctx.rand) : base;
      i = 0; splits = []; retries = 0; manualKeys = 0; running = false;
      el.querySelector('[data-clock]').textContent = '0:00.0';
      renderTop(); renderSplits(); renderPuzzle();
    }

    el.querySelector('[data-undo]').addEventListener('click', () => { setText(puzzles[i].text); msg.textContent = 'Back to the original text.'; ed.focus(); });
    el.querySelector('[data-check]').addEventListener('click', () => { startClock(); check(); });
    el.querySelector('[data-skip]').addEventListener('click', () => { startClock(); pass(true); });
    el.querySelector('[data-ed]').addEventListener('change', (e) => { useCE = e.target.value === 'ce'; data.editor = e.target.value; ctx.save(); const keep = getText(); buildEditor(); setText(keep); });
    buildEditor();
    start();
    return () => clearInterval(tick);
  },
};
