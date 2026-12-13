// Share card: one image (1200×630) plus a copyable text line.
import { h, esc, toast } from '../engine/ui.js';

export function drawCard({ emoji = '🎙️', game = 'Bolo', title = '', score = '', stars = 0, lines = [], color = '#e3cf87', art = null, caption, footer = 'Bolo · speaking games · #KiviArena' }) {
  if (art) return drawArtCard({ game, title, score, stars, lines, art, caption, footer });
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 630;
  const g = c.getContext('2d');
  const col = (color || '#e3cf87').trim() || '#e3cf87';
  g.fillStyle = '#141414'; g.fillRect(0, 0, 1200, 630);
  g.fillStyle = col; g.globalAlpha = 0.16; g.fillRect(0, 0, 1200, 630); g.globalAlpha = 1;
  g.fillStyle = col; g.fillRect(0, 0, 14, 630);
  g.font = '150px serif'; g.textBaseline = 'top'; g.fillText(emoji, 900, 70);
  g.fillStyle = '#f3f0e8';
  g.font = '700 34px -apple-system, Inter, sans-serif'; g.fillText(game.toUpperCase(), 70, 70);
  g.font = '850 72px -apple-system, Inter, sans-serif';
  wrap(g, title, 70, 125, 800, 80, 2);
  if (score) { g.fillStyle = col; g.font = '900 120px -apple-system, Inter, sans-serif'; g.fillText(score, 70, 300); }
  if (stars) { g.font = '56px serif'; g.fillText('⭐'.repeat(stars), score ? 70 + g.measureText(score).width * 1.9 + 40 : 70, 330); }
  g.fillStyle = '#aaa59b'; g.font = '500 32px -apple-system, Inter, sans-serif';
  lines.slice(0, 3).forEach((l, i) => g.fillText(l, 70, 450 + i * 42));
  g.fillStyle = '#77736b'; g.font = '600 24px ui-monospace, Menlo, monospace'; g.fillText(footer, 70, 580);
  return c;
}

// Card with a picture (Blind Artist: real picture vs Chhotu's drawing).
function drawArtCard({ game, title, score, stars, lines, art, caption, footer }) {
  const c = document.createElement('canvas');
  c.width = 1200; c.height = 630;
  const g = c.getContext('2d');
  g.fillStyle = '#141414'; g.fillRect(0, 0, 1200, 630);
  const k = Math.min(1100 / art.width, 420 / art.height), w = art.width * k, h = art.height * k;
  g.drawImage(art, 600 - w / 2, 110, w, h);
  g.fillStyle = '#f3f0e8'; g.textBaseline = 'top';
  g.font = '800 46px -apple-system, Inter, sans-serif'; g.fillText(`${game}: ${title}`, 50, 36);
  g.fillStyle = '#e3cf87'; g.font = '900 46px -apple-system, Inter, sans-serif';
  if (score) g.fillText(`${score} ${'⭐'.repeat(stars || 0)}`, 50, 548);
  g.fillStyle = '#77736b'; g.font = '600 22px ui-monospace, Menlo, monospace'; g.fillText(footer, 640, 566);
  g.fillStyle = '#aaa59b'; g.font = '600 20px -apple-system, sans-serif'; g.fillText(caption ?? 'The picture                                                                     Chhotu’s drawing', 50, 86);
  return c;
}

function wrap(g, text, x, y, maxW, lh, maxLines) {
  const ws = String(text).split(' ');
  let line = '', n = 0;
  for (const w of ws) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) { g.fillText(line, x, y + n * lh); line = w; if (++n >= maxLines) return; }
    else line = t;
  }
  if (line) g.fillText(line, x, y + n * lh);
}

export function openShare(card) {
  const canvas = drawCard(card);
  const text = `${card.emoji} ${card.game}: ${card.title}${card.score ? ' · ' + card.score : ''} ${'⭐'.repeat(card.stars || 0)}\n${(card.lines || []).join(' · ')}\nPlayed with my voice on Kivi #KiviArena @heykiviai`;
  const scrim = h(`<div class="scrim" role="dialog" aria-label="Share card"><div class="modal" style="width:min(760px,94vw);padding:16px">
    <div class="row spread" style="margin-bottom:10px"><b>Share your result</b><button class="btn ghost sm" data-x type="button">Close</button></div>
    <div class="share-img" style="border-radius:12px;overflow:hidden;border:1px solid var(--line)"></div>
    <textarea readonly style="width:100%;margin-top:10px;height:84px;border-radius:10px;border:1px solid var(--line-2);background:var(--card-2);padding:10px;font-size:13px">${esc(text)}</textarea>
    <div class="row" style="margin-top:10px"><button class="btn primary" data-dl type="button">Download image</button><button class="btn" data-copy type="button">Copy text</button></div>
  </div></div>`);
  canvas.style.width = '100%'; canvas.style.display = 'block';
  scrim.querySelector('.share-img').append(canvas);
  const close = () => scrim.remove();
  scrim.addEventListener('click', (e) => { if (e.target === scrim || e.target.closest('[data-x]')) close(); });
  scrim.querySelector('[data-dl]').addEventListener('click', () => {
    const a = document.createElement('a');
    a.download = `bolo-${card.game.toLowerCase().replace(/\W+/g, '-')}.png`;
    a.href = canvas.toDataURL('image/png');
    a.click();
  });
  scrim.querySelector('[data-copy]').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Select the text and copy it'); }
  });
  document.body.append(scrim);
}
