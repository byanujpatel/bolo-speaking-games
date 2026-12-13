// Sell This Junk: pitch one useless thing to 3 investors. Each wants something different. Win 2 of 3.
import { parseNumbers } from '../engine/text.js';
import { found, starsFrom, clamp100, pickSeeded } from './kit.js';

const JUNK = [['🩴', 'one left slipper'], ['☂️', 'an umbrella with 3 holes'], ['📅', 'a calendar from 2015'], ['🥢', 'a single chopstick'], ['🖊️', 'a pen with no ink'], ['📼', 'an old video tape'], ['🧦', 'one sock with a hole'], ['🔌', 'a charger for no phone'], ['🪫', 'a dead battery'], ['🎧', 'half a pair of earphones']];
export const INVESTORS = [
  { id: 'sharma', name: 'Sharma ji', e: '🧓', wants: 'Money: price, profit, numbers',
    list: ['price', 'profit', 'profits', 'margin', 'cost', 'costs', 'sell for', 'sells for', 'sell it for', 'selling', 'rupees', 'revenue', 'per piece', 'investment', 'return', 'percent', 'lakh', 'crore', 'sales', 'cheap', 'earn', 'money', 'per month'],
    yes: 'Numbers make sense. I am in!', no: 'Profit kahan hai? I am out.' },
  { id: 'priya', name: 'Priya', e: '👩‍💼', wants: 'Customers: who needs it and why',
    list: ['customer', 'customers', 'people', 'student', 'students', 'users', 'buyers', 'problem', 'problems', 'need', 'needs', 'solve', 'solves', 'every day', 'everyday', 'every week', 'useful', 'mothers', 'families', 'kids', 'office', 'helps', 'market', 'lose', 'hostel'],
    yes: 'There is a real customer. Deal!', no: 'Who would buy this? I am out.' },
  { id: 'rocky', name: 'Rocky', e: '😎', wants: 'Story and energy',
    list: ['imagine', 'picture this', 'story', 'once', 'one day', 'dream', 'legend', 'legendary', 'epic', 'hero', 'journey', 'magic', 'world', 'never', 'revolution', 'feel', 'amazing', 'incredible', 'best', 'believe', 'wow', 'listen'],
    yes: 'I got goosebumps! Take my money!', no: 'Boring, bro. I am out.' },
];
export function judgePitch(text, a) {
  const money = parseNumbers(text).length;
  return INVESTORS.map((inv) => {
    const hits = found(text, inv.list);
    let s = Math.min(4, hits.length) * 22;
    if (inv.id === 'sharma') s += Math.min(2, money) * 15;
    if (inv.id === 'priya') s += (a.questions ? 10 : 0) + (found(text, ['because', 'so that', 'which means']).length ? 10 : 0);
    if (inv.id === 'rocky') s += Math.min(3, a.exclaims) * 8 + (a.wpm && a.wpm > 140 ? 15 : 0);
    s -= a.hedges.count * 6;
    const score = clamp100(s);
    return { inv, hits, score, deal: score >= 55 };
  });
}

export default {
  mount(ctx) {
    const { el, tray, esc, sfx } = ctx;
    let junk;
    el.innerHTML = `
      <div class="prompt-card" style="text-align:center" data-card></div>
      <div class="grid g3" style="margin-top:14px" data-inv></div>`;
    function panel(res) {
      el.querySelector('[data-inv]').innerHTML = INVESTORS.map((inv, i) => {
        const r = res?.[i];
        return `<div class="card stack" style="align-items:center;text-align:center"><div style="font-size:52px;line-height:1">${inv.e}</div><b>${inv.name}</b><span class="faint" style="font-size:12px">${inv.wants}</span>
          ${r ? `<div class="meterbar" style="width:100%"><i style="width:${r.score}%;background:${r.deal ? 'var(--good)' : 'var(--bad)'}"></i></div><div class="speech hand" style="font-size:15px">${esc(r.deal ? inv.yes : inv.no)}</div><span class="stamp ${r.deal ? 'yes' : 'no'}" style="font-size:16px">${r.deal ? 'DEAL' : 'OUT'}</span>` : ''}</div>`;
      }).join('');
    }
    function newRound() {
      junk = pickSeeded(ctx, JUNK);
      el.querySelector('[data-card]').innerHTML = `<div style="font-size:72px;line-height:1.1">${junk[0]}</div><div class="k">Today you are selling</div><div class="t">${esc(junk[1])}</div><div class="faint" style="font-size:13px;margin-top:6px">Give each investor what they want. You need 2 deals.</div>`;
      panel(null);
    }
    tray.onTurn(async ({ text, analysis: a }) => {
      const res = judgePitch(text, a);
      panel(res);
      for (const r of res) { (r.deal ? sfx.coin : sfx.bad)(); await ctx.sleep(280); }
      const deals = res.filter((r) => r.deal).length;
      const avg = Math.round(res.reduce((s, r) => s + r.score, 0) / 3);
      const weakest = [...res].sort((x, y) => x.score - y.score)[0];
      ctx.finish({
        score100: clamp100(deals * 28 + avg * 0.16), stars: deals === 3 ? 3 : deals === 2 ? 2 : deals === 1 ? 1 : 0, big: `${deals}/3`,
        title: deals >= 2 ? `Sold! ${deals} deals` : 'No deal', win: deals >= 2, lose: deals < 2,
        sub: esc(junk[1]),
        stats: res.map((r) => ({ k: r.inv.name, v: `${r.score}%` })),
        tip: deals < 3 ? { e: weakest.inv.e, title: `Win ${weakest.inv.name}: ${weakest.inv.wants.toLowerCase()}`, body: weakest.inv.id === 'sharma' ? 'Say a price and a profit: “It costs ₹5 to make, sells for ₹99.”' : weakest.inv.id === 'priya' ? 'Name who buys it and the problem it solves: “Hostel students lose one slipper every week.”' : 'Open with a mini story: “Picture this: a monsoon night, one slipper, one hero…” and say it with energy.' } : undefined,
        analysis: a, badges: deals === 3 ? ['shark'] : [],
        records: { deals: { v: deals, label: 'Most deals in one pitch', unit: '/3' } },
        again: newRound, againLabel: 'New junk',
        shareLines: [`Sold ${junk[1]}`, `${deals}/3 investors said yes`],
      });
    });
    newRound();
  },
};
