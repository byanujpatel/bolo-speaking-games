// Blind Artist: describe the picture; Chhotu draws exactly what you said, in crayon.
import { makePicture, parseDescription, withDefaults, scoreDrawing, HEX, POS } from './blind-parse.js';
import { rng } from '../engine/rng.js';

const CELL = 100;
function shapePath(g, shape, cx, cy, s, j) {
  const J = () => (j ? (j() - 0.5) * s * 0.12 : 0);
  g.beginPath();
  const poly = (pts) => { pts.forEach(([x, y], i) => (i ? g.lineTo(x + J(), y + J()) : g.moveTo(x + J(), y + J()))); g.closePath(); };
  switch (shape) {
    case 'circle': case 'sun': g.ellipse(cx + J(), cy + J(), s * 0.42 + J() * 0.3, s * 0.42 + J() * 0.3, 0, 0, Math.PI * 2); break;
    case 'square': poly([[cx - s * 0.4, cy - s * 0.4], [cx + s * 0.4, cy - s * 0.4], [cx + s * 0.4, cy + s * 0.4], [cx - s * 0.4, cy + s * 0.4]]); break;
    case 'triangle': poly([[cx, cy - s * 0.45], [cx + s * 0.45, cy + s * 0.38], [cx - s * 0.45, cy + s * 0.38]]); break;
    case 'star': { const p = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? s * 0.2 : s * 0.48, a = -Math.PI / 2 + (i * Math.PI) / 5; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } poly(p); break; }
    case 'heart': g.moveTo(cx, cy + s * 0.38); g.bezierCurveTo(cx - s * 0.6 + J(), cy, cx - s * 0.35, cy - s * 0.5 + J(), cx, cy - s * 0.18); g.bezierCurveTo(cx + s * 0.35, cy - s * 0.5 + J(), cx + s * 0.6 + J(), cy, cx, cy + s * 0.38); break;
    case 'cloud': [[-0.22, 0.05, 0.22], [0.02, -0.1, 0.27], [0.25, 0.06, 0.2]].forEach(([dx, dy, r]) => { g.moveTo(cx + dx * s + r * s, cy + dy * s); g.ellipse(cx + dx * s + J(), cy + dy * s + J(), r * s, r * s, 0, 0, Math.PI * 2); }); break;
    case 'tree': g.ellipse(cx + J(), cy - s * 0.12 + J(), s * 0.34, s * 0.3, 0, 0, Math.PI * 2); g.rect(cx - s * 0.07, cy + s * 0.12, s * 0.14, s * 0.32); break;
    case 'house': poly([[cx - s * 0.35, cy - s * 0.02], [cx, cy - s * 0.42], [cx + s * 0.35, cy - s * 0.02], [cx + s * 0.35, cy + s * 0.4], [cx - s * 0.35, cy + s * 0.4]]); break;
    case 'car': g.rect(cx - s * 0.45 + J(), cy - s * 0.05, s * 0.9, s * 0.25); g.rect(cx - s * 0.25, cy - s * 0.25 + J(), s * 0.45, s * 0.22); g.moveTo(cx - s * 0.2 + s * 0.1, cy + s * 0.25); g.ellipse(cx - s * 0.25, cy + s * 0.25, s * 0.1, s * 0.1, 0, 0, Math.PI * 2); g.moveTo(cx + s * 0.35, cy + s * 0.25); g.ellipse(cx + s * 0.25, cy + s * 0.25, s * 0.1, s * 0.1, 0, 0, Math.PI * 2); break;
    default: for (let i = 0; i < 6; i++) g.lineTo(cx + (j ? j() - 0.5 : 0) * s * 0.8, cy + (j ? j() - 0.5 : 0) * s * 0.8);
  }
}
function drawItem(g, o, crayon, j) {
  const cx0 = (o.pos % 3) * CELL + CELL / 2, cy0 = Math.floor(o.pos / 3) * CELL + CELL / 2;
  const n = o.count || 1;
  const size = (o.size === 'small' ? 0.42 : 0.78) * CELL * (n > 1 ? 0.72 : 1);
  for (let k = 0; k < n; k++) {
    const ox = n > 1 ? (k - (n - 1) / 2) * size * 0.62 : 0, oy = n > 1 ? (k % 2 ? 8 : -8) : 0;
    const cx = cx0 + ox, cy = cy0 + oy;
    const fill = HEX[o.color] || '#888';
    if (!crayon) {
      shapePath(g, o.shape, cx, cy, size);
      g.fillStyle = fill; g.fill();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.5; g.stroke();
      if (o.shape === 'sun') for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.beginPath(); g.moveTo(cx + Math.cos(a) * size * 0.5, cy + Math.sin(a) * size * 0.5); g.lineTo(cx + Math.cos(a) * size * 0.62, cy + Math.sin(a) * size * 0.62); g.strokeStyle = fill; g.lineWidth = 3; g.stroke(); }
      continue;
    }
    // crayon: hatch fill clipped to the shape, then 2 wobbly outlines
    g.save(); shapePath(g, o.shape, cx, cy, size, j); g.clip();
    g.strokeStyle = fill; g.globalAlpha = 0.75; g.lineWidth = 2.2;
    for (let x = -size; x < size; x += 4) { g.beginPath(); g.moveTo(cx + x + j() * 3, cy - size); g.lineTo(cx + x + size * 0.6 + j() * 3, cy + size); g.stroke(); }
    g.restore();
    g.globalAlpha = 0.9; g.strokeStyle = fill === '#f4f4f4' ? '#bbb' : fill; g.lineWidth = 2.6; g.lineCap = 'round';
    for (let p = 0; p < 2; p++) { shapePath(g, o.shape, cx, cy, size, j); g.stroke(); }
    if (o.shape === 'sun') for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + j() * 0.2; g.beginPath(); g.moveTo(cx + Math.cos(a) * size * 0.5, cy + Math.sin(a) * size * 0.5); g.lineTo(cx + Math.cos(a) * size * 0.66, cy + Math.sin(a) * size * 0.66); g.stroke(); }
    if (o.shape === 'scribble') { g.fillStyle = '#555'; g.font = '700 28px "Chalkboard SE", cursive'; g.fillText('?', cx - 6, cy + 10); }
    g.globalAlpha = 1;
  }
}

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx } = ctx;
    data.best ||= {}; data.unlocked ||= 1; data.gallery ||= []; data.run3 ||= 0;
    let level = Math.min(data.unlocked, 12), picture = [], seed = '', hideTimer = 0;

    el.innerHTML = `
      <div class="row spread wrap" data-top></div>
      <div class="grid g2" style="margin-top:14px;gap:16px">
        <div class="card stack" style="align-items:center"><div class="row spread" style="width:100%"><b>The picture</b><span class="chip" data-mode></span></div><div style="position:relative;width:100%;max-width:330px"><canvas data-pic width="600" height="600" style="width:100%;aspect-ratio:1;border-radius:12px;background:#fffdf7"></canvas><div data-cover class="center hidden" style="position:absolute;inset:0;background:var(--card-3);border-radius:12px;font-weight:700">🙈 Picture hidden. Describe it from memory.</div></div></div>
        <div class="card stack" style="align-items:center"><div class="row spread" style="width:100%"><b>Chhotu's drawing ✍️</b><span class="chip" data-score>–</span></div><canvas data-draw width="600" height="600" style="width:100%;max-width:330px;aspect-ratio:1;border-radius:12px;background:#fffdf7"></canvas></div>
      </div>
      <div class="faint" style="font-size:12px;margin-top:10px">Say for each object: <b>count</b>, <b>size</b> (small/big), <b>colour</b>, <b>shape</b> and <b>place</b> (top left … bottom right). Hinglish works: “ek laal gol upar baayein”.</div>
      <div data-gallery class="row wrap" style="margin-top:12px;gap:6px"></div>`;
    const pic = el.querySelector('[data-pic]').getContext('2d'), drw = el.querySelector('[data-draw]').getContext('2d');
    pic.scale(2, 2); drw.scale(2, 2);
    const grid = (g) => { g.clearRect(0, 0, 300, 300); g.strokeStyle = 'rgba(0,0,0,.06)'; g.lineWidth = 1; for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(i * CELL, 0); g.lineTo(i * CELL, 300); g.moveTo(0, i * CELL); g.lineTo(300, i * CELL); g.stroke(); } };

    function renderTop() {
      const top = el.querySelector('[data-top]');
      top.innerHTML = '';
      top.append(ctx.levelBar({ count: 12, unlocked: data.unlocked, current: level, starsOf: (i) => (data.best[i] >= 95 ? 3 : data.best[i] >= 75 ? 2 : data.best[i] >= 50 ? 1 : 0), onPick: (i) => { level = i; newRound(); } }));
      top.insertAdjacentHTML('beforeend', `<span class="faint" style="font-size:12px">${level <= 3 ? '1–2 objects' : level <= 6 ? '3–4 objects with counts' : level <= 9 ? 'Memory mode: hides after 5 s' : '5–6 objects · relative places work (“left of the sun”)'}</span>`);
    }
    function gallery() {
      el.querySelector('[data-gallery]').innerHTML = data.gallery.length ? `<span class="faint" style="font-size:12px">Gallery:</span>` + data.gallery.map((g) => `<img src="${g.img}" title="${g.pct}%" style="width:54px;height:54px;border-radius:8px;border:1px solid var(--line)">`).join('') : '';
    }
    function newRound() {
      clearTimeout(hideTimer);
      seed = ctx.daily ? `${ctx.seed}:${level}` : `ba:${Date.now()}`;
      picture = makePicture(seed, level);
      grid(pic); picture.forEach((o) => drawItem(pic, o, false));
      grid(drw);
      el.querySelector('[data-score]').textContent = '–';
      el.querySelector('[data-cover]').classList.add('hidden');
      el.querySelector('[data-mode]').textContent = `${picture.length} object${picture.length > 1 ? 's' : ''}`;
      if (level >= 7 && level <= 9) {
        el.querySelector('[data-mode]').textContent += ' · memory';
        hideTimer = setTimeout(() => el.querySelector('[data-cover]').classList.remove('hidden'), 5000);
      }
      renderTop(); gallery();
    }

    tray.onTurn(async ({ text, analysis }) => {
      clearTimeout(hideTimer);
      el.querySelector('[data-cover]').classList.add('hidden');
      const drawn = withDefaults(parseDescription(text), text);
      grid(drw);
      const j = rng('crayon:' + text);
      const per = Math.min(320, 1800 / Math.max(1, drawn.length));
      for (const o of drawn) { drawItem(drw, o, true, j); sfx.tick(); await ctx.sleep(per); }
      const s = scoreDrawing(picture, drawn);
      el.querySelector('[data-score]').textContent = `${s.pct}%`;
      const memory = level >= 7 && level <= 9;
      const badges = [];
      if (s.pct === 100 && picture.length >= 6) badges.push('pixel-perfect');
      if (memory && s.stars === 3) badges.push('memory-master');
      data.best[level] = Math.max(data.best[level] || 0, s.pct);
      if (s.stars >= 1 && level === data.unlocked && level < 12) data.unlocked++;
      data.run3 = s.stars === 3 ? data.run3 + 1 : 0;
      const img = el.querySelector('[data-draw]').toDataURL('image/jpeg', 0.6);
      data.gallery = [{ img, pct: s.pct }, ...data.gallery].slice(0, 12);
      ctx.save(); gallery();
      // both pictures side by side for sharing
      const art = document.createElement('canvas'); art.width = 620; art.height = 300;
      const a = art.getContext('2d'); a.fillStyle = '#fffdf7'; a.fillRect(0, 0, 620, 300);
      a.drawImage(el.querySelector('[data-pic]'), 0, 0, 300, 300); a.drawImage(el.querySelector('[data-draw]'), 320, 0, 300, 300);
      ctx.finish({
        score100: s.pct, stars: s.stars,
        title: s.pct >= 95 ? 'Chhotu nailed it!' : s.pct >= 50 ? 'Close enough for the fridge' : 'Chhotu is confused',
        sub: `Level ${level} · ${picture.length} object${picture.length > 1 ? 's' : ''}${s.extra ? ` · ${s.extra} extra thing${s.extra > 1 ? 's' : ''} drawn (−${s.extra * 10}%)` : ''}`,
        big: `${s.pct}%`,
        stats: [{ k: 'Objects right', v: `${s.rows.filter((r) => r.why === 'perfect').length}/${picture.length}` }, { k: 'Extra drawn', v: s.extra }],
        body: `<img src="${art.toDataURL('image/png')}" alt="The picture and Chhotu's drawing" style="width:100%;border-radius:12px;margin-bottom:10px"><div class="stack" style="gap:6px">${s.rows.map((r) => `<div class="check ${r.why === 'perfect' ? 'ok' : 'no'}"><span class="box">${r.why === 'perfect' ? '✓' : '✗'}</span><span>${esc(`${r.item.count > 1 ? r.item.count + ' ' : ''}${r.item.size} ${r.item.color} ${r.item.shape}${r.item.count > 1 ? 's' : ''}, ${POS[r.item.pos]}`)}<br><span class="faint" style="font-size:12px">${esc(r.why)} · ${r.pts} pts</span></span></div>`).join('')}</div>`,
        tip: s.pct < 95 ? { e: '🎯', title: 'Use the same 5-part order every time', body: '“One big red circle, top left.” Count, size, colour, shape, place. Then “and” before the next object.' } : undefined,
        analysis, badges, showTranscript: true,
        records: { [`lvl${level}`]: { v: s.pct, label: `Best % on level ${level}`, unit: '%' }, run3: { v: data.run3, label: 'Longest run of 3-star pictures', unit: 'pictures' } },
        next: s.stars >= 1 && level < 12 ? () => { level++; newRound(); } : null,
        again: () => newRound(), againLabel: 'New picture',
        shareTitle: 'Share this masterpiece', shareArt: art, shareLines: [`${s.pct}% match · level ${level}`],
      });
    });

    newRound();
    return () => clearTimeout(hideTimer);
  },
};
