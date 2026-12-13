// Auto Fare Fight: bargain the fare down from ₹300 in 4 turns. Reasons cut it, rudeness raises it.
import { parseNumbers } from '../engine/text.js';
import { found, starsFrom, clamp100 } from './kit.js';

export const ARGS = {
  meter: { label: 'Meter', list: ['meter', 'by meter', 'meter se'], cut: 25 },
  distance: { label: 'Short ride', list: ['km', 'kilometre', 'kilometer', 'close', 'nearby', 'short', 'just around', 'paas mein', 'minutes away'], cut: 25 },
  regular: { label: 'Regular rider', list: ['daily', 'every day', 'regular', 'always take', 'roz', 'every morning'], cut: 20 },
  compare: { label: 'Other options', list: ['app', 'other auto', 'another auto', 'next auto', 'bus', 'cheaper', 'last time', 'yesterday i paid', 'usually pay'], cut: 30 },
  polite: { label: 'Polite', list: ['bhaiya', 'bhai', 'please', 'ji', 'dada', 'anna', 'thank you', 'boss'], cut: 10 },
  walk: { label: 'Walk away', list: ['leave it', 'forget it', 'no thanks', 'i will walk', 'chhodo', 'take another', 'i will go'], cut: 35 },
};
const RUDE = ['cheat', 'cheater', 'thief', 'chor', 'loot', 'looting', 'stupid', 'idiot', 'shut up', 'fraud', 'pagal'];
const PLACES = ['the railway station', 'the airport road', 'the city mall', 'the bus stand', 'the hospital', 'your office'];

export function bargain(state, text) {
  const used = Object.entries(ARGS).filter(([k, v]) => !state.used.includes(k) && found(text, v.list).length).map(([k]) => k);
  const rude = found(text, RUDE);
  const nums = parseNumbers(text).map((n) => n.value).filter((v) => v >= 20 && v <= 400);
  const offer = nums.length ? nums[nums.length - 1] : null;
  let fare = state.fare, line = '', deal = false;
  if (rude.length) { fare = Math.min(400, fare + 40); line = `“${rude[0]}”?! Ab ₹${fare}. Lena hai toh lo!`; }
  else {
    const cut = used.reduce((s, k) => s + (k === 'walk' && state.turn < 1 ? 10 : ARGS[k].cut), 0);
    fare = Math.max(state.fair - 10, fare - cut);
    if (offer != null) {
      if (offer >= fare - 15) { fare = Math.max(offer, state.fair - 10); deal = true; line = `Chalo, ₹${fare}. Baitho!`; }
      else if (offer < state.fair * 0.75) line = `₹${offer}?! Petrol bhi nahi aayega. ₹${fare} last.`;
      else { fare = Math.max(state.fair - 10, Math.round((fare + offer) / 2 / 10) * 10); line = `Theek hai, ₹${fare}. Isse kam nahi.`; }
    } else line = used.length ? `Hmm… ₹${fare}. Bolo, kitna doge?` : `₹${fare}. Fixed rate, sir.`;
  }
  return { fare, used, rude, offer, deal, line };
}

export default {
  mount(ctx) {
    const { el, tray, esc, sfx } = ctx;
    let st;
    el.innerHTML = `
      <div class="grid" style="grid-template-columns:200px minmax(0,1fr);gap:16px;align-items:start">
        <div class="card stack" style="align-items:center;text-align:center"><div style="font-size:80px;line-height:1" data-auto>🛺</div><div class="mono" style="font-size:40px;font-weight:900" data-fare>₹300</div><span class="faint" style="font-size:12px" data-turn></span></div>
        <div class="stack"><div class="prompt-card" data-card></div><div class="speech hand" data-driver style="max-width:none">₹300. Fixed rate, sir.</div><div class="row wrap" data-args></div></div>
      </div>`;
    const fareEl = el.querySelector('[data-fare]');
    function paint() {
      fareEl.textContent = `₹${st.fare}`;
      el.querySelector('[data-turn]').textContent = `Turn ${Math.min(4, st.turn + 1)} of 4`;
      el.querySelector('[data-args]').innerHTML = Object.entries(ARGS).map(([k, v]) => `<span class="chip ${st.used.includes(k) ? 'good' : ''}">${st.used.includes(k) ? '✓ ' : ''}${v.label}</span>`).join('');
    }
    function newRound() {
      const r = ctx.daily ? ctx.rand : Math.random;
      st = { fare: 300, fair: 130 + Math.floor(r() * 6) * 10, turn: 0, used: [], log: [] };
      const place = PLACES[Math.floor(r() * PLACES.length)];
      el.querySelector('[data-card]').innerHTML = `<div class="k">You need a ride to ${esc(place)} (about ${Math.round(st.fair / 35)} km)</div><div class="t">The driver says ₹300. Get it down.</div><div class="faint" style="font-size:13px;margin-top:6px">Use reasons (meter, short ride, other options), stay polite, and say a number like “₹150”.</div>`;
      el.querySelector('[data-driver]').textContent = '₹300. Fixed rate, sir.';
      paint();
    }
    tray.onTurn(({ text, analysis: a }) => {
      const before = st.fare;
      const r = bargain(st, text);
      st.used.push(...r.used); st.fare = r.fare; st.turn++; st.log.push(r);
      el.querySelector('[data-driver]').textContent = r.line;
      paint();
      if (r.rude.length) { sfx.roar(); ctx.shake(fareEl); } else if (r.fare < before) sfx.coin(); else sfx.tick();
      if (!r.deal && st.turn < 4) return;
      const final = st.fare;
      const score = clamp100(((300 - final) / (300 - st.fair)) * 100);
      ctx.finish({
        score100: score, stars: starsFrom(score, [35, 65, 90]), big: `₹${final}`,
        title: final <= st.fair ? 'Bargain Boss!' : final <= st.fair + 40 ? 'Decent deal' : 'Looted!',
        sub: `Fair price was about ₹${st.fair}. ${r.deal ? `Deal in ${st.turn} turn${st.turn > 1 ? 's' : ''}.` : 'No deal after 4 turns: you paid his price.'}`,
        stats: [{ k: 'Saved', v: `₹${300 - final}` }, { k: 'Reasons used', v: `${st.used.length}/6` }, { k: 'Rude moments', v: st.log.filter((x) => x.rude.length).length }],
        tip: st.log.some((x) => x.rude.length) ? { e: '😤', title: 'Rudeness cost you ₹40 each time', body: 'Firm beats angry: “Bhaiya, meter se ₹140 aata hai. ₹150 final.”' } : st.used.length < 3 ? { e: '🧠', title: 'Stack your reasons', body: 'Meter + short distance + another auto is waiting. Then name your price.' } : !st.log.some((x) => x.offer) ? { e: '💬', title: 'Always say a number', body: 'The driver moves fastest when you name a price: “₹150, final.”' } : undefined,
        analysis: a, badges: final <= st.fair ? ['bargain-boss'] : [],
        records: { lowest: { v: final, label: 'Lowest auto fare', unit: '₹', lower: true } },
        again: newRound, againLabel: 'New ride',
        shareLines: [`₹300 → ₹${final}`, `Saved ₹${300 - final}`],
      });
    });
    newRound();
  },
};
