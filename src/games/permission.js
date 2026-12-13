// Permission Granted? Convince Mummy, Papa and Dadi. Each wants different things; some words get you DENIED.
import { found, starsFrom, pickSeeded } from './kit.js';

export const JUDGES = [
  { id: 'mummy', name: 'Mummy', e: '👩', wants: {
    safety: ['safe', 'safely', 'careful', 'location', 'track', 'with friends', 'parents will be there', 'adults', 'group'],
    time: ['back by', 'home by', "o'clock", 'pm', 'before', 'early', 'on time', 'curfew', 'by 9', 'by 10', 'by 8'],
    contact: ['call you', 'message you', 'text you', 'phone', 'update you', 'check in', 'whatsapp'],
    food: ['eat', 'dinner', 'lunch', 'food', 'tiffin'] },
    deny: ['party', 'late night', 'alcohol', 'beer', 'drinks', 'all night', 'whole night'],
    yes: 'Theek hai. Call me when you reach.', no: 'Nahi. Not until you tell me how you will stay safe.', angry: 'PARTY?! Bilkul nahi!' },
  { id: 'papa', name: 'Papa', e: '👨', wants: {
    money: ['rupees', 'cost', 'budget', 'cheap', 'save', 'saved', 'my own money', 'pocket money', 'discount', 'free'],
    study: ['study', 'studies', 'exam', 'exams', 'homework', 'marks', 'assignment', 'project', 'revision'],
    plan: ['plan', 'schedule', 'first', 'then', 'after that', 'responsible', 'responsibility', 'promise'],
    value: ['learn', 'skill', 'experience', 'career', 'useful', 'future'] },
    deny: ['expensive', 'credit card', 'loan', 'borrow', 'everyone has one', 'all my friends have'],
    yes: 'Hmm. Sensible plan. Approved.', no: 'And who pays? And your studies?', angry: 'Expensive?! Paise ped pe nahi ugte!' },
  { id: 'dadi', name: 'Dadi', e: '👵', wants: {
    respect: ['please', 'ji', 'dadi', 'blessings', 'aashirwad', 'respect', 'thank you', 'pranam', 'namaste'],
    family: ['family', 'cousin', 'bua', 'chacha', 'mausi', 'mama', 'didi', 'bhaiya', 'with you', 'together'],
    promise: ['promise', 'i will help', 'help you', 'temple', 'mandir', 'pooja', 'bring you', 'massage', 'sweets', 'mithai'],
    sweet: ['love you', 'miss you', 'your favourite', 'only for you', 'best dadi'] },
    deny: ['boyfriend', 'girlfriend', 'date', 'pub', 'club', 'bar'],
    yes: 'Jeete raho, beta. Jao.', no: 'Pehle pranam toh karo, beta.', angry: 'Hai Ram! Ye kya bol diya!' },
];
const REQUESTS = ['Go to a friend’s birthday sleepover on Saturday', 'Go on a 3-day college trip to Goa', 'Get a new phone this month', 'Join guitar classes on weekends', 'Come home at 11 pm after a concert', 'Go to a cousin’s wedding in another city alone', 'Get a pet dog', 'Take a part-time job at a café'];

export function judge(text) {
  return JUDGES.map((j) => {
    const hit = Object.entries(j.wants).filter(([, list]) => found(text, list).length).map(([k]) => k);
    // Money and clock times written as digits ("₹500", "9pm") do not have word edges.
    if (j.id === 'papa' && !hit.includes('money') && /₹\s?\d|\d\s?(rupees|rs\b|k\b)/iu.test(text)) hit.push('money');
    if (j.id === 'mummy' && !hit.includes('time') && /\d\s?(am|pm)\b|\d:\d\d/iu.test(text)) hit.push('time');
    const trig = found(text, j.deny);
    const ok = !trig.length && hit.length >= 2;
    return { j, hit, trig, ok, verdict: trig.length ? 'angry' : ok ? 'yes' : 'no' };
  });
}

export default {
  mount(ctx) {
    const { el, tray, esc, sfx } = ctx;
    let req = '';
    el.innerHTML = `
      <div class="prompt-card" data-card></div>
      <div class="grid g3" style="margin-top:14px" data-judges></div>`;
    function board(res) {
      el.querySelector('[data-judges]').innerHTML = JUDGES.map((j, i) => {
        const r = res?.[i];
        return `<div class="card stack" style="align-items:center;text-align:center;position:relative"><div style="font-size:58px;line-height:1">${j.e}</div><b>${j.name}</b>
          <div class="faint" style="font-size:12px">Wants: ${Object.keys(j.wants).map((k) => (r?.hit.includes(k) ? `<b style="color:var(--good)">${k} ✓</b>` : k)).join(' · ')}</div>
          ${r ? `<div class="speech hand" style="font-size:15px">${esc(j[r.verdict])}</div><span class="stamp ${r.ok ? 'yes' : 'no'}" style="position:absolute;top:10px;right:10px;font-size:15px">${r.ok ? 'GRANTED' : 'DENIED'}</span>` : ''}</div>`;
      }).join('');
    }
    function newRound() {
      req = pickSeeded(ctx, REQUESTS);
      el.querySelector('[data-card]').innerHTML = `<div class="k">Ask for permission to…</div><div class="t">${esc(req)}</div><div class="faint" style="margin-top:6px;font-size:13px">You need 2 of 3 yeses. Give each person what they care about.</div>`;
      board(null);
    }
    tray.onTurn(async ({ analysis: a, text }) => {
      const res = judge(text);
      board(res);
      for (const r of res) { (r.ok ? sfx.stamp : sfx.bad)(); await ctx.sleep(300); }
      const yes = res.filter((r) => r.ok).length;
      const trig = res.flatMap((r) => r.trig);
      const missing = res.filter((r) => !r.ok && !r.trig.length).map((r) => `${r.j.name} wants ${Object.keys(r.j.wants).filter((k) => !r.hit.includes(k)).slice(0, 2).join(' and ')}`);
      const score = yes * 30 + (yes === 3 ? 10 : 0) - a.hedges.count * 3;
      ctx.finish({
        score100: Math.max(0, score), stars: yes === 3 ? 3 : yes === 2 ? 2 : yes === 1 ? 1 : 0, big: `${yes}/3`,
        title: yes >= 2 ? 'PERMISSION GRANTED' : 'PERMISSION DENIED', win: yes >= 2, lose: yes < 2,
        sub: esc(req),
        stats: res.map((r) => ({ k: r.j.name, v: r.ok ? '✅ Yes' : r.trig.length ? `❌ “${esc(r.trig[0])}”` : '❌ No' })),
        tip: trig.length ? { e: '🚫', title: `Never say “${trig[0]}”`, body: 'Name the safe version instead: “a small birthday dinner, home by 10”.' } : missing.length ? { e: '🎯', title: 'Speak to each listener', body: `${esc(missing[0])}. One sentence for each person beats one long speech for nobody.` } : { e: '🏆', title: 'Full house', body: 'Try a harder request and keep it under 60 words.' },
        analysis: a, badges: yes === 3 ? ['granted'] : [],
        records: { yes: { v: yes, label: 'Most yeses in one ask', unit: '/3' } },
        again: newRound, againLabel: 'New request',
        shareLines: [req, `${yes}/3 said yes`],
      });
    });
    newRound();
  },
};
