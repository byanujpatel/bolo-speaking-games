// Rhyme Rush: each line must rhyme with the last. Pass the mic; miss and you are out.
import { norm, scriptOfWord, escapeHtml } from '../engine/text.js';
import { starsFrom } from './kit.js';

// Spelling → sound marks: Ā (day), Ī (sky), Ē (see), Ō (go), Ū (blue), Ǒ (cow)
const EXC = { one: 'un', done: 'un', none: 'un', son: 'un', won: 'un', gone: 'on', are: 'ar', key: 'Ē', eye: 'Ī', shoe: 'Ū', through: 'Ū', two: 'Ū', do: 'Ū', to: 'Ū', who: 'Ū', into: 'Ū', you: 'Ū', true: 'Ū', give: 'iv', live: 'iv', have: 'av', said: 'ed', says: 'ez', been: 'in', heart: 'art', bear: 'Ār', wear: 'Ār', pear: 'Ār', swear: 'Ār', there: 'Ār', where: 'Ār', their: 'Ār' };
const OW = new Set(['how', 'now', 'cow', 'wow', 'vow', 'bow', 'brow', 'allow', 'somehow', 'eyebrow', 'chow']);
const VOW = 'aeiouyĀĪĒŌŪǑ';
const syll = (w) => (w.match(/[aeiouy]+/g) || []).length;
export function rhymeKey(word) {
  let w = norm(word).replace(/[^a-z]/g, '');
  if (!w) return '';
  if (EXC[w]) return EXC[w];
  if (OW.has(w)) return 'Ǒ';
  w = w.replace(/ck$/, 'k').replace(/ph/g, 'f').replace(/([b-df-hj-np-tv-z])\1$/, '$1');
  if (w.length > 3 && /[^s]s$/.test(w) && !/(us|is|ss)$/.test(w)) w = w.slice(0, -1); // plural
  const one = syll(w) <= 1;
  const R = [
    [/eigh(t?)$/, 'Ā$1'], [/igh(t?)$/, 'Ī$1'], [/ough$/, 'Ō'], [/(ay|ae)$/, 'Ā'], [/ey$/, one ? 'Ā' : 'Ē'], [/(uy|ye)$/, 'Ī'],
    [/ie$/, one ? 'Ī' : 'Ē'], [/(ee|ea)$/, 'Ē'], [/(oo|ew|ue|ou)$/, 'Ū'], [/(ow|oe|oa)$/, 'Ō'],
    [/^([^aeiouy]*)y$/, '$1Ī'], [/([^aeiou])y$/, '$1Ē'], [/^([^aeiouy]+)e$/, '$1Ē'], [/^([^aeiouy]+)o$/, '$1Ō'],
    [/ai([^aeiou]+)$/, 'Ā$1'], [/(ee|ea)([^aeiou]+)$/, 'Ē$2'], [/oa([^aeiou]+)$/, 'Ō$1'], [/oo([^aeiou]+)$/, 'Ū$1'],
    [/a([^aeiou]{1,2})e$/, 'Ā$1'], [/[iy]([^aeiou]{1,2})e$/, 'Ī$1'], [/o([^aeiou]{1,2})e$/, 'Ō$1'], [/u([^aeiou]{1,2})e$/, 'Ū$1'], [/e([^aeiou]{1,2})e$/, 'Ē$1'],
  ];
  for (const [re, to] of R) if (re.test(w)) { w = w.replace(re, to); break; }
  const m = w.match(new RegExp(`[${VOW}]+[^${VOW}]*$`));
  return m ? m[0] : w.slice(-2);
}
export function rhymes(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y || x === y) return false;
  if (scriptOfWord(x) !== 'latin' || scriptOfWord(y) !== 'latin') return [...x].slice(-2).join('') === [...y].slice(-2).join('');
  return rhymeKey(x) === rhymeKey(y) || (x.length >= 4 && y.length >= 4 && x.slice(-3) === y.slice(-3));
}
export const lineEnds = (text) => String(text).split(/[.!?।,;\n]+/u).map((l) => (l.match(/[\p{L}\p{M}']+/gu) || []).pop()).filter(Boolean);
const STARTS = ['cat', 'day', 'light', 'rain', 'fun', 'go', 'sky', 'star', 'me', 'blue', 'time', 'heart', 'mind', 'night', 'play', 'cool', 'cake', 'dil'];

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx } = ctx;
    let n = data.players || 1, players = [], cur = 0, word = '', used = new Set(), chain = [], best = 0;
    el.innerHTML = `
      <div class="row spread wrap"><div class="row wrap" data-n></div><span class="faint" style="font-size:12px" data-note></span></div>
      <div class="grid" style="grid-template-columns:minmax(0,1fr) 220px;gap:16px;margin-top:12px">
        <div class="stack"><div class="prompt-card" style="text-align:center"><div class="k" data-who></div><div class="t" style="font-size:40px" data-word></div><div class="faint" style="font-size:13px">End your line with a word that rhymes. Say several lines in one turn to chain them.</div></div>
          <div class="row wrap" data-chain style="gap:6px"></div></div>
        <div class="card stack" data-board></div>
      </div>`;
    function paint() {
      el.querySelector('[data-n]').innerHTML = [1, 2, 3, 4].map((k) => `<button class="lvl ${k === n ? 'on' : ''}" data-k="${k}" type="button">${k === 1 ? 'Solo' : `${k} players`}</button>`).join('');
      el.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { n = +b.dataset.k; data.players = n; ctx.save(); newRound(); }));
      el.querySelector('[data-note]').textContent = n > 1 ? 'Pass the device. Only Player 1’s words count toward your stats.' : '';
      el.querySelector('[data-who]').textContent = n > 1 ? `${players[cur].name}, rhyme with` : 'Rhyme with';
      el.querySelector('[data-word]').textContent = word;
      el.querySelector('[data-chain]').innerHTML = chain.map((w) => `<span class="chip good">${esc(w)}</span>`).join('');
      el.querySelector('[data-board]').innerHTML = `<b>Scores</b>${players.map((p, i) => `<div class="row spread" style="${i === cur ? 'font-weight:800' : ''};${p.out ? 'opacity:.4;text-decoration:line-through' : ''}"><span>${i === cur && !p.out ? '🎤 ' : ''}${esc(p.name)}</span><span class="mono">${p.pts}</span></div>`).join('')}<span class="faint" style="font-size:12px">Chain: ${chain.length} · best ${Math.max(best, data.best || 0)}</span>`;
      tray.record = cur === 0;
    }
    function newRound() {
      players = Array.from({ length: n }, (_, i) => ({ name: `Player ${i + 1}`, pts: 0, out: false }));
      cur = 0; chain = []; used = new Set();
      word = STARTS[Math.floor((ctx.daily ? ctx.rand : Math.random)() * STARTS.length)];
      used.add(norm(word));
      paint();
    }
    const end = (a) => {
      best = chain.length;
      data.best = Math.max(data.best || 0, best); ctx.save();
      const alive = players.filter((p) => !p.out);
      const winner = n > 1 ? (alive.length === 1 ? alive[0] : [...players].sort((x, y) => y.pts - x.pts)[0]) : null;
      ctx.finish({
        score100: Math.min(100, chain.length * 12), stars: starsFrom(chain.length, [3, 5, 8]), big: chain.length,
        title: n > 1 ? `${winner.name} wins!` : chain.length >= 8 ? 'Rhyme machine!' : chain.length >= 3 ? 'Nice flow' : 'Out of rhymes',
        sub: `Chain of ${chain.length}: ${chain.slice(0, 12).map(esc).join(' → ') || '–'}`,
        stats: players.map((p) => ({ k: p.name, v: p.pts })),
        tip: { e: '🎵', title: 'Collect rhyme families before you talk', body: `Think of 3 words with the same ending first (${esc(word)}: ${['day', 'way', 'play'].includes(norm(word)) ? 'say, stay, away' : 'run through the alphabet: b-, c-, d-…'}), then build lines that land on them.` },
        analysis: a, win: chain.length >= 5, badges: chain.length >= 8 ? ['rhyme-machine'] : [],
        records: { chain: { v: chain.length, label: 'Longest rhyme chain', unit: 'rhymes' } },
        again: newRound, againLabel: 'New word',
        shareLines: [`${chain.length} rhymes in a row`, chain.slice(0, 6).join(' → ')],
      });
    };
    tray.onTurn(({ text, analysis: a }) => {
      const ends = lineEnds(text);
      let got = 0;
      for (const e of ends) {
        const w = norm(e);
        if (used.has(w) || !rhymes(word, w)) break;
        used.add(w); chain.push(e); word = e; got++;
      }
      const p = players[cur];
      p.pts += got;
      if (!got) {
        sfx.bad();
        p.out = true;
        tray.setStatus(`<b>${esc(p.name)}</b>: “${esc(ends[0] || '…')}” does not rhyme with “${esc(word)}”.${n > 1 ? ' Out!' : ''}`);
      } else sfx.good();
      const alive = players.filter((x) => !x.out);
      if (n === 1 ? p.out : alive.length <= 1) return end(a);
      do cur = (cur + 1) % n; while (players[cur].out);
      paint();
    });
    newRound();
  },
};
