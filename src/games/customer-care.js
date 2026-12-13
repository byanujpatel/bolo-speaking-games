// Customer Care Escape: the helpline lets you go only when your complaint has every fact.
import { findPhrases } from '../engine/text.js';
import { found, checkRow, clamp100, starsFrom, pickSeeded } from './kit.js';

const DATE_WORDS = ['today', 'yesterday', 'last week', 'this week', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'last night', 'this morning', 'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'days ago', 'kal', 'parso'];
const ASKS = {
  refund: ['refund', 'money back', 'paise wapas', 'return my money'],
  replacement: ['replace', 'replacement', 'new one', 'exchange'],
  repair: ['repair', 'fix it', 'technician', 'service'],
  cancel: ['cancel', 'cancellation', 'stop the'],
  callback: ['call me back', 'callback', 'call back'],
};
export const CASES = [
  { title: 'Cracked phone screen', note: ['Order #48213', 'Phone, came with a cracked screen', 'Delivered last Tuesday', 'You want: a replacement'], order: '48213', product: ['phone', 'mobile', 'handset'], problem: ['crack', 'cracked', 'broken', 'screen'], ask: 'replacement', date: ['tuesday', 'last week'] },
  { title: 'Silent headphones', note: ['Order #77105', 'Headphones, left side has no sound', 'Arrived on Saturday', 'You want: a refund'], order: '77105', product: ['headphone', 'headphones', 'earphones', 'headset'], problem: ['left', 'no sound', 'silent', 'not working', 'dead'], ask: 'refund', date: ['saturday'] },
  { title: 'Wrong size shoes', note: ['Order #30962', 'Running shoes, size 9 instead of size 7', 'Delivered yesterday', 'You want: an exchange'], order: '30962', product: ['shoe', 'shoes', 'sneakers'], problem: ['size', 'wrong', 'big', 'small', '9', 'nine'], ask: 'replacement', date: ['yesterday'] },
  { title: 'Internet down', note: ['Account #5521840', 'Home Wi-Fi, no internet', 'Since Monday morning', 'You want: a technician visit'], order: '5521840', product: ['internet', 'wifi', 'wi-fi', 'broadband', 'router'], problem: ['down', 'not working', 'no internet', 'no connection', 'stopped'], ask: 'repair', date: ['monday', 'morning'] },
  { title: 'Double charged', note: ['Order #66019', 'Pizza order, card charged twice', 'Last night', 'You want: refund of one charge'], order: '66019', product: ['pizza', 'order', 'food'], problem: ['twice', 'two times', 'double', 'charged', 'deducted'], ask: 'refund', date: ['last night', 'yesterday'] },
  { title: 'Gym membership', note: ['Member ID 8841', 'Gym membership renewed by mistake', 'On the 1st of this month', 'You want: to cancel it'], order: '8841', product: ['gym', 'membership', 'subscription'], problem: ['mistake', 'renewed', 'auto', 'did not want', "didn't want", 'without asking'], ask: 'cancel', date: ['1st', 'first', 'this month'] },
];
const BOT = {
  order: 'Please tell me your order or account number.',
  product: 'Which product or service is this about?',
  date: 'When did this happen?',
  problem: 'What exactly is the problem?',
  ask: 'What would you like us to do: refund, replacement, repair or cancel?',
};
export function slots(c, text) {
  const digits = text.replace(/[^\p{N}]/gu, ' ').replace(/\s+/g, ' ');
  const joined = text.replace(/[^\p{N}]/gu, '');
  return {
    order: joined.includes(c.order) || digits.split(' ').includes(c.order),
    product: found(text, c.product).length > 0,
    date: found(text, [...c.date, ...DATE_WORDS]).length > 0 || /\b\d{1,2}(st|nd|rd|th)\b/i.test(text),
    problem: found(text, c.problem).length > 0,
    ask: findPhrases(text, ASKS[c.ask]).length > 0,
  };
}

export default {
  mount(ctx) {
    const { el, tray, esc, sfx } = ctx;
    let cs, turn = 0, have = {}, words = 0;
    el.innerHTML = `
      <div class="grid" style="grid-template-columns:220px minmax(0,1fr);gap:16px">
        <div class="card" style="background:#fff3a8;color:#3a3000;transform:rotate(-1.5deg)"><div class="hand" style="font-size:15px" data-note></div></div>
        <div class="stack">
          <div class="row spread"><b>☎️ Helpline · Turn <span data-turn>1</span> of 4</b><span class="chip" data-hold>🎵 On hold</span></div>
          <div class="meterbar"><i data-prog style="width:0%"></i></div>
          <div class="speech" data-bot style="max-width:none">Welcome to Helpline. Please explain your problem in one go.</div>
          <div class="stack" data-slots style="gap:6px"></div>
        </div>
      </div>`;
    function render() {
      const n = Object.values(have).filter(Boolean).length;
      el.querySelector('[data-prog]').style.width = `${(n / 5) * 100}%`;
      el.querySelector('[data-turn]').textContent = Math.min(4, turn + 1);
      el.querySelector('[data-slots]').innerHTML = Object.keys(BOT).map((k) => checkRow(have[k] ? true : turn ? false : null, { order: 'Order / account number', product: 'Product', date: 'When', problem: 'The problem', ask: 'What you want' }[k])).join('');
    }
    function newRound() {
      cs = pickSeeded(ctx, CASES); turn = 0; have = {}; words = 0;
      el.querySelector('[data-note]').innerHTML = `<b>${esc(cs.title)}</b><br>${cs.note.map((n) => `• ${esc(n)}`).join('<br>')}`;
      el.querySelector('[data-bot]').textContent = 'Welcome to Helpline. Please explain your problem in one go.';
      el.querySelector('[data-hold]').textContent = '🎵 On hold';
      render();
    }
    tray.onTurn(({ text, analysis: a }) => {
      turn++; words += a.wordCount;
      const s = slots(cs, text);
      for (const k in s) have[k] ||= s[k];
      render();
      const missing = Object.keys(BOT).filter((k) => !have[k]);
      if (missing.length && turn < 4) {
        sfx.bad();
        el.querySelector('[data-bot]').textContent = `🤖 ${BOT[missing[0]]}${missing.length > 1 ? ` (And ${missing.length - 1} more thing${missing.length > 2 ? 's' : ''}.)` : ''}`;
        el.querySelector('[data-hold]').textContent = `🎵 On hold · ${turn * 4} min`;
        return;
      }
      const got = 5 - missing.length;
      const score = clamp100(got * 20 - (turn - 1) * 15 - (words > 140 ? 10 : 0));
      ctx.finish({
        score100: score, stars: missing.length ? 0 : starsFrom(score, [40, 70, 100]), big: score,
        title: missing.length ? 'Still on hold…' : turn === 1 ? 'Solved on the first try!' : 'You escaped',
        sub: missing.length ? `Missing: ${missing.map((k) => ({ order: 'order number', product: 'product', date: 'date', problem: 'problem', ask: 'what you want' }[k])).join(', ')}` : `${turn} turn${turn > 1 ? 's' : ''} · ${words} words`,
        stats: [{ k: 'Facts given', v: `${got}/5` }, { k: 'Turns', v: turn }, { k: 'Hold time', v: `${(turn - 1) * 4} min` }],
        tip: { e: '🧾', title: 'Use the 5-fact template', body: '“My order number is ___. The ___ I got on ___ has ___. Please ___.” Say all five in the first turn and you never hear hold music.' },
        analysis: a, badges: !missing.length && turn === 1 ? ['first-call'] : [],
        records: !missing.length ? { fewest: { v: turn, label: 'Fewest turns to escape', unit: 'turns', lower: true } } : {},
        again: newRound, againLabel: 'New complaint',
        shareLines: [cs.title, missing.length ? 'Still on hold' : `Escaped in ${turn} turn${turn > 1 ? 's' : ''}`],
      });
    });
    newRound();
  },
};
