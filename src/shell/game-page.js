// Game page: header with 3 rules, the stage, the Kivi tray, and the shared results screen.
import { gameById, skillById, skillColor } from '../games/registry.js';
import { createTray } from '../engine/tray.js';
import { mic } from '../engine/mic.js';
import { gameData, persist } from '../engine/store.js';
import { recordRound } from '../engine/stats.js';
import { turnTip, vsUsual } from '../engine/coach.js';
import { sfx, confetti, shake } from '../engine/fx.js';
import { speak, stopSpeaking } from '../engine/speech.js';
import { rng, dayKey, pick, shuffle, int } from '../engine/rng.js';
import { h, esc, stars, fmt, fmt1, sleep, clamp } from '../engine/ui.js';
import { markTranscript } from '../engine/text.js';
import { openShare } from './share.js';

export async function renderGame(root, id, query) {
  const game = gameById(id);
  if (!game) { root.innerHTML = `<div class="card">That game does not exist. <a class="btn sm" href="#/">Go home</a></div>`; return; }
  const skill = skillById(game.skill);
  const data = gameData(id);
  root.innerHTML = `
  <div class="gp" style="--c:${skillColor(game.skill)}">
    <div class="gp-head">
      <div class="ico">${game.emoji}</div>
      <div>
        <h1>${esc(game.name)}</h1>
        <div class="sub">${esc(game.hook)}</div>
      </div>
      <div class="rules">${game.rules.map((r, i) => `<div class="rule"><b>${i + 1}</b>${esc(r)}</div>`).join('')}</div>
    </div>
    <div class="stage"><div class="stage-inner"></div></div>
  </div>`;
  const gp = root.querySelector('.gp');
  const stage = root.querySelector('.stage');
  const inner = root.querySelector('.stage-inner');
  const tray = game.mic === 'none' ? null : createTray({ game: id });
  if (tray) gp.append(tray.el);

  const daily = query?.has?.('daily');
  const seed = daily ? `daily:${dayKey()}:${id}` : `${id}:${Date.now()}`;
  let overlay = null;

  const ctx = {
    game, skill, stage, el: inner, tray, mic, data, daily, seed,
    rand: rng(seed),
    rng, pick, shuffle, int, sleep, clamp, esc, fmt, fmt1, h,
    sfx, confetti, shake, speak, stopSpeaking,
    save: () => persist(),
    color: skillColor(game.skill),
    // Level strip: count, unlocked (1-based), current, stars per level, onPick(level)
    levelBar({ count, unlocked = 1, current = 1, starsOf = () => 0, labelOf = (i) => i, onPick }) {
      const bar = h(`<div class="levels"></div>`);
      for (let i = 1; i <= count; i++) {
        const st = starsOf(i);
        const b = h(`<button class="lvl ${i === current ? 'on' : ''} ${i > unlocked ? 'locked' : ''}" type="button" title="Level ${i}">${labelOf(i)}${st ? `<span class="s">${'★'.repeat(st)}</span>` : ''}</button>`);
        b.addEventListener('mousedown', (e) => e.preventDefault());
        b.addEventListener('click', () => { if (i <= unlocked) onPick(i); });
        bar.append(b);
      }
      return bar;
    },
    finish,
    closeResult,
  };

  function closeResult() {
    overlay?.remove();
    overlay = null;
    if (tray) { tray.hold = false; tray.ready(); }
  }

  // result: { score100, stars, title, big, sub, stats:[{k,v}], analysis, transcriptHTML, records, badges, next, again, share, tip, manual, showTranscript }
  function finish(result) {
    const r = { stars: 0, stats: [], records: {}, badges: [], ...result };
    const round = recordRound({ game: id, score100: r.score100 ?? 0, stars: r.stars, records: r.records, badges: r.badges, manual: r.manual });
    const a = r.analysis;
    const usual = a ? vsUsual(a) : {};
    const d = (key, fmtv = (v) => fmt1(v)) => {
      const u = usual[key];
      if (!u || u.good == null) return '';
      return `<div class="d" style="color:${u.good ? 'var(--good)' : 'var(--bad)'}">${u.good ? '▲ better' : '▼ worse'} than usual (${fmtv(u.usual)})</div>`;
    };
    const speechStats = a?.wordCount ? [
      { k: 'Words', v: fmt(a.wordCount) },
      a.wpm ? { k: 'Pace', v: `${a.wpm} wpm`, d: d('wpm', fmt) } : null,
      { k: 'Fillers', v: a.fillers.count, d: d('fillers') },
      a.coherence != null ? { k: 'Coherence', v: `${a.coherence}%`, d: d('coherence', fmt) } : null,
      { k: 'Word variety', v: `${a.uniqueRate}%`, d: d('unique', fmt) },
      a.pauses != null ? { k: 'Pauses', v: a.pauses } : null,
    ].filter(Boolean) : [];
    const tip = r.tip || (a ? turnTip(a) : null);
    const recs = [...(round.newRecords || []), ...(r.turnRecords || [])];
    const badges = round.newBadges || [];
    if (r.stars >= 2 || r.win) { sfx.win(); confetti(); } else if (r.stars === 0 && r.lose !== false) sfx.lose();
    if (tray) { tray.hold = true; tray.busy(); }
    overlay?.remove();
    overlay = h(`
    <div class="result-wrap">
      <div class="result">
        <div class="row spread wrap" style="align-items:flex-start">
          <div>
            ${r.stars != null && r.showStars !== false ? stars(r.stars) : ''}
            <h2>${esc(r.title || 'Round done')}</h2>
            ${r.sub ? `<p class="muted" style="margin-top:4px">${r.sub}</p>` : ''}
          </div>
          ${r.big != null ? `<div class="score">${r.big}</div>` : ''}
        </div>
        ${recs.length || badges.length ? `<div class="row wrap" style="margin-top:12px">${recs.map((x) => `<span class="newrec">NEW RECORD · ${esc(x.label)}: ${fmt(x.v)}</span>`).join('')}${badges.map((b) => `<span class="newrec">${b.e} ${esc(b.name)}</span>`).join('')}</div>` : ''}
        <div class="stats">${[...r.stats, ...speechStats].map((s) => `<div class="stat"><div class="k">${esc(s.k)}</div><div class="v">${s.v}</div>${s.d || ''}</div>`).join('')}</div>
        ${r.body || ''}
        ${tip ? `<div class="fixnext"><div class="e">${tip.e}</div><div><b>${esc(tip.title)}</b><span>${tip.body}</span></div></div>` : ''}
        ${!r.hideTranscript && (a?.wordCount || r.transcriptHTML) ? `<details ${r.showTranscript ? 'open' : ''}><summary>What you said</summary><div class="tx" style="margin-top:8px">${r.transcriptHTML || markTranscript(a.text)}</div><p class="faint" style="font-size:12px;margin-top:6px"><span class="tx"><span class="fl">filler</span></span> &nbsp;<span class="tx"><span class="hg">hedge</span></span></p></details>` : ''}
        <div class="actions"></div>
      </div>
    </div>`);
    const act = overlay.querySelector('.actions');
    const btn = (label, cls, fn) => {
      const b = h(`<button class="btn ${cls}" type="button">${label}</button>`);
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', fn);
      act.append(b);
    };
    if (r.next) btn(r.nextLabel || 'Next level →', 'primary', () => { closeResult(); r.next(); });
    btn(r.againLabel || 'Play again', r.next ? '' : 'primary', () => { closeResult(); (r.again || (() => {}))(); });
    btn('Share card', 'ghost', () => openShare({
      emoji: game.emoji, game: game.name, color: getComputedStyle(gp).getPropertyValue('--c'),
      title: r.shareTitle || r.title, score: r.big != null ? String(r.big).replace(/<[^>]+>/g, '') : '', stars: r.stars, art: r.shareArt, caption: r.shareCaption,
      lines: r.shareLines || [...r.stats.slice(0, 3).map((s) => `${s.k}: ${String(s.v).replace(/<[^>]+>/g, '')}`), a?.wordCount ? `${a.wordCount} words · ${a.fillers.count} fillers` : ''].filter(Boolean),
    }));
    btn(`More ${skill.name}`, 'ghost', () => { location.hash = `#/skill/${skill.id}`; });
    stage.append(overlay);
    if (typeof r.countTo === 'number' && r.countTo > 0) { // score counts up, then lands
      const el = overlay.querySelector('.score'), t0 = performance.now(), dur = Math.min(1800, 500 + r.countTo / 2);
      let last = 0;
      const step = (now) => {
        if (!el.isConnected) return;
        const k = Math.min(1, (now - t0) / dur), v = Math.round(r.countTo * (1 - Math.pow(1 - k, 3)));
        el.textContent = v.toLocaleString('en-IN');
        if (now - last > 70 && k < 1) { sfx.tick(k * 12); last = now; }
        if (k < 1) requestAnimationFrame(step); else { el.textContent = r.big; sfx.stamp(); el.animate([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' }); }
      };
      el.textContent = '0'; requestAnimationFrame(step);
    }
    stage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return round;
  }

  const mod = (await game.load()).default;
  let cleanup = null;
  try { cleanup = await mod.mount(ctx); }
  catch (e) { console.error(e); inner.innerHTML = `<div class="card">This game hit an error: ${esc(e.message)}</div>`; }
  data.lastPlayed = Date.now();
  persist();
  return () => { try { cleanup?.(); } catch (e) { console.error(e); } tray?.destroy(); stopSpeaking(); mic.stop(); };
}
