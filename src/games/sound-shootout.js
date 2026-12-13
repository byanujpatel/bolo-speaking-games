// Sound Shootout: say 10 mix-up words in one burst. Kivi writes the right word = hit.
import { words, norm } from '../engine/text.js';
import { starsFrom } from './kit.js';

export const GROUPS = {
  vw: { name: 'V vs W', tip: 'V: top teeth touch your lower lip and buzz. W: round your lips like a kiss, no teeth.' },
  ssh: { name: 'S vs SH', tip: 'S: smile, tongue tip behind your top teeth. SH: push your lips forward and hush.' },
  th: { name: 'TH vs T', tip: 'TH: tongue tip between your teeth, blow gently. T: tongue taps behind the teeth.' },
  pf: { name: 'P vs F', tip: 'P: close both lips, then pop. F: top teeth on your lower lip, then blow.' },
  iee: { name: 'short i vs long ee', tip: 'Short i (ship): quick and relaxed. Long ee (sheep): smile wide and hold it longer.' },
  bv: { name: 'B vs V', tip: 'B: both lips together, then release. V: top teeth on your lower lip, with a buzz.' },
  chsh: { name: 'CH vs SH', tip: 'CH: a short stop, like “t-sh”. SH: one steady hiss with no stop.' },
  dth: { name: 'D vs TH', tip: 'TH (then): tongue between the teeth, with voice. D: tongue taps behind the teeth.' },
  zs: { name: 'Z vs S', tip: 'Z: buzz like a bee, your throat shakes. S: a quiet hiss, no buzz.' },
  uoo: { name: 'short u vs long oo', tip: 'Short u (full): short and loose. Long oo (fool): round your lips and hold it.' },
};
export const PAIRS = [
  ['vest', 'west', 'vw'], ['vine', 'wine', 'vw'], ['vet', 'wet', 'vw'], ['verse', 'worse', 'vw'], ['vow', 'wow', 'vw'],
  ['sip', 'ship', 'ssh'], ['save', 'shave', 'ssh'], ['sort', 'short', 'ssh'], ['sock', 'shock', 'ssh'], ['seat', 'sheet', 'ssh'],
  ['three', 'tree', 'th'], ['thin', 'tin', 'th'], ['thank', 'tank', 'th'], ['thick', 'tick', 'th'], ['path', 'pat', 'th'],
  ['pan', 'fan', 'pf'], ['pool', 'fool', 'pf'], ['pine', 'fine', 'pf'], ['pile', 'file', 'pf'], ['pork', 'fork', 'pf'],
  ['live', 'leave', 'iee'], ['fit', 'feet', 'iee'], ['bit', 'beat', 'iee'], ['chip', 'cheap', 'iee'], ['fill', 'feel', 'iee'],
  ['bet', 'vet', 'bv'], ['ban', 'van', 'bv'], ['best', 'vest', 'bv'], ['boat', 'vote', 'bv'], ['bowl', 'vowel', 'bv'],
  ['chair', 'share', 'chsh'], ['chop', 'shop', 'chsh'], ['watch', 'wash', 'chsh'], ['catch', 'cash', 'chsh'], ['chin', 'shin', 'chsh'],
  ['den', 'then', 'dth'], ['day', 'they', 'dth'], ['dose', 'those', 'dth'], ['ladder', 'lather', 'dth'],
  ['zip', 'sip', 'zs'], ['buzz', 'bus', 'zs'], ['prize', 'price', 'zs'], ['eyes', 'ice', 'zs'], ['zoom', 'soon', 'zs'],
  ['full', 'fool', 'uoo'], ['pull', 'pool', 'uoo'], ['look', 'luke', 'uoo'], ['could', 'cooed', 'uoo'],
];
// Same sound, different spelling: these still count as a hit.
const ALIAS = { feet: ['feat'], beat: ['beet'], cheap: ['cheep'], wine: ['whine'], wet: ['whet'], cash: ['cache'], eyes: ['ayes'], prize: ['pries'], tick: ['tic'] };
const forms = (w) => [w, `${w}s`, `${w}es`, ...(ALIAS[w] || [])];

export function makeRound(r = Math.random, weak = null, n = 10) {
  const pool = [...PAIRS].sort(() => r() - 0.5);
  if (weak?.length) pool.sort((a, b) => (weak.includes(b[2]) ? 1 : 0) - (weak.includes(a[2]) ? 1 : 0));
  const used = new Set(), perGroup = {}, out = [];
  for (const p of pool) {
    if (out.length >= n) break;
    if (used.has(p[0]) || used.has(p[1]) || (perGroup[p[2]] || 0) >= (weak?.length ? 4 : 2)) continue;
    used.add(p[0]); used.add(p[1]); perGroup[p[2]] = (perGroup[p[2]] || 0) + 1;
    const flip = r() < 0.5;
    out.push({ target: flip ? p[1] : p[0], other: flip ? p[0] : p[1], group: p[2] });
  }
  return out;
}
export function judgeShots(round, text) {
  const said = new Set(words(text).map(norm));
  return round.map((s) => {
    if (forms(s.target).some((f) => said.has(f))) return { ...s, hit: true };
    const mixed = forms(s.other).some((f) => said.has(f));
    return { ...s, hit: false, mixed };
  });
}

export default {
  mount(ctx) {
    const { el, tray, data, esc, sfx } = ctx;
    data.miss ||= {}; data.tries ||= {};
    let round = [], weakMode = false;
    el.innerHTML = `
      <div class="row spread wrap"><div class="row wrap" data-modes></div><span class="faint" style="font-size:13px" data-weak></span></div>
      <div class="prompt-card" style="margin-top:12px"><div class="k">Say all 10 in one go, clearly, with a small gap between words</div><div class="targets" data-targets style="margin-top:12px"></div></div>`;
    const weakest = () => Object.keys(GROUPS).filter((g) => (data.tries[g] || 0) >= 2).sort((a, b) => data.miss[b] / data.tries[b] - data.miss[a] / data.tries[a]).filter((g) => data.miss[g] > 0);
    function render() {
      const weak = weakest();
      el.querySelector('[data-modes]').innerHTML = `<button class="lvl ${!weakMode ? 'on' : ''}" data-m="0" type="button">Mixed sounds</button><button class="lvl ${weakMode ? 'on' : ''}" data-m="1" type="button" ${weak.length ? '' : 'disabled title="Play a round first"'}>🎯 My weak sounds</button>`;
      el.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => { weakMode = b.dataset.m === '1'; newRound(); }));
      el.querySelector('[data-weak]').innerHTML = weak.length ? `Your weakest: <b>${esc(GROUPS[weak[0]].name)}</b> (${Math.round((data.miss[weak[0]] / data.tries[weak[0]]) * 100)}% missed)` : '';
    }
    function newRound() {
      round = makeRound(ctx.daily ? ctx.rand : Math.random, weakMode ? weakest().slice(0, 2) : null);
      el.querySelector('[data-targets]').innerHTML = round.map((s) => `<div class="target">${esc(s.target)}</div>`).join('');
      render();
    }
    tray.onTurn(async ({ text, analysis: a }) => {
      const shots = judgeShots(round, text);
      const cells = el.querySelectorAll('.target');
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i];
        data.tries[s.group] = (data.tries[s.group] || 0) + 1;
        if (!s.hit) data.miss[s.group] = (data.miss[s.group] || 0) + 1;
        cells[i].classList.add(s.hit ? 'hit' : 'miss');
        if (!s.hit) cells[i].innerHTML = `${esc(s.target)}<small>${s.mixed ? `→ ${esc(s.other)}?!` : 'not heard'}</small>`;
        s.hit ? sfx.coin() : sfx.bad();
        await ctx.sleep(160);
      }
      ctx.save();
      const hits = shots.filter((s) => s.hit).length;
      const missedGroups = {};
      shots.filter((s) => !s.hit).forEach((s) => (missedGroups[s.group] = (missedGroups[s.group] || 0) + 1));
      const worst = Object.entries(missedGroups).sort((x, y) => y[1] - x[1])[0]?.[0];
      ctx.finish({
        score100: hits * 10, stars: starsFrom(hits, [6, 8, 10]), big: `${hits}/10`,
        title: hits === 10 ? 'Sharpshooter!' : hits >= 8 ? 'Great aim' : hits >= 6 ? 'Decent shooting' : 'Kivi heard other words',
        sub: `${shots.filter((s) => s.mixed).length} mix-ups · ${shots.filter((s) => !s.hit && !s.mixed).length} not heard`,
        stats: [],
        body: `<div class="stack" style="gap:6px">${shots.filter((s) => !s.hit).map((s) => `<div class="check no"><span class="box">✗</span><span><b>${esc(s.target)}</b> ${s.mixed ? `came out as <b>${esc(s.other)}</b>` : 'was not in the text'} · <span class="faint">${esc(GROUPS[s.group].name)}</span></span></div>`).join('')}</div>`,
        tip: worst ? { e: '👄', title: `Fix next: ${GROUPS[worst].name}`, body: GROUPS[worst].tip } : { e: '🏹', title: 'Perfect round', body: 'Try “My weak sounds” or say the 10 words faster.' },
        analysis: a, hideTranscript: false,
        badges: hits === 10 ? ['sharpshooter'] : [],
        records: { hits: { v: hits, label: 'Most hits in a round', unit: '/10' } },
        again: newRound, againLabel: 'New targets',
        shareLines: [`${hits}/10 hits`, worst ? `Working on ${GROUPS[worst].name}` : 'Clean round'],
      });
    });
    newRound();
  },
};
