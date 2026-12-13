// Blind Artist: picture generator, description parser and scorer. Pure and seeded.
import { rng } from '../engine/rng.js';

export const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'sun', 'cloud', 'tree', 'house', 'car'];
export const COLORS = ['red', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink', 'black', 'white', 'brown'];
export const POS = ['top left', 'top', 'top right', 'left', 'middle', 'right', 'bottom left', 'bottom', 'bottom right'];
export const HEX = { red: '#e5484d', blue: '#3b82f6', green: '#30a46c', yellow: '#f5d90a', orange: '#f76b15', purple: '#8e4ec6', pink: '#e93d82', black: '#222222', white: '#f4f4f4', brown: '#8d5a3b' };

const SHAPE_WORDS = {
  circle: ['circle', 'circles', 'ball', 'balls', 'dot', 'dots', 'ring', 'gol', 'गोल', 'गोला'],
  square: ['square', 'squares', 'box', 'boxes', 'rectangle', 'chaukor', 'चौकोर', 'डिब्बा'],
  triangle: ['triangle', 'triangles', 'tikon', 'trikon', 'त्रिकोण', 'तिकोन'],
  star: ['star', 'stars', 'tara', 'taara', 'tare', 'तारा', 'तारे'],
  heart: ['heart', 'hearts', 'dil', 'दिल'],
  sun: ['sun', 'suns', 'suraj', 'sooraj', 'सूरज'],
  cloud: ['cloud', 'clouds', 'badal', 'बादल'],
  tree: ['tree', 'trees', 'ped', 'per', 'pedh', 'पेड़', 'पेड'],
  house: ['house', 'houses', 'home', 'hut', 'ghar', 'घर'],
  car: ['car', 'cars', 'gaadi', 'gaari', 'gadi', 'गाड़ी', 'गाडी', 'कार'],
};
const COLOR_WORDS = {
  red: ['red', 'laal', 'lal', 'लाल'], blue: ['blue', 'neela', 'nila', 'नीला', 'नीले', 'नीली'], green: ['green', 'hara', 'hari', 'हरा', 'हरी', 'हरे'],
  yellow: ['yellow', 'peela', 'pila', 'पीला', 'पीली', 'पीले'], orange: ['orange', 'narangi', 'नारंगी'], purple: ['purple', 'violet', 'baingani', 'बैंगनी'],
  pink: ['pink', 'gulabi', 'गुलाबी'], black: ['black', 'kaala', 'kala', 'काला', 'काली', 'काले'], white: ['white', 'safed', 'सफ़ेद', 'सफेद'], brown: ['brown', 'bhura', 'भूरा', 'भूरी'],
};
const SIZE_WORDS = { small: ['small', 'little', 'tiny', 'chhota', 'chota', 'chhoti', 'छोटा', 'छोटी', 'छोटे'], big: ['big', 'large', 'huge', 'giant', 'bada', 'bara', 'badi', 'बड़ा', 'बड़ी', 'बड़े', 'बडा'] };
const COUNT_WORDS = { one: 1, a: 1, an: 1, single: 1, two: 2, pair: 2, three: 3, four: 4, five: 5, ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, 'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5 };
const V = (s) => s.toLowerCase();
const toks = (s) => (V(s).match(/[\p{L}\p{M}\p{N}]+/gu) || []);
// First match in token order (so "a sun left of the star" → sun).
const find = (tk, map) => { for (const t of tk) for (const [k, list] of Object.entries(map)) if (list.includes(t)) return k; return null; };

export function findPos(clause) {
  const c = ' ' + V(clause).replace(/[^\p{L}\p{M}\s]/gu, ' ').replace(/\s+/g, ' ') + ' ';
  const has = (...ws) => ws.some((w) => c.includes(` ${w} `));
  const top = has('top', 'upper', 'upar', 'ऊपर', 'upper'), bottom = has('bottom', 'lower', 'neeche', 'niche', 'नीचे');
  const left = has('left', 'baayein', 'baaye', 'bayen', 'बाएं', 'बाएँ', 'बायें'), right = has('right', 'daayein', 'daaye', 'dayen', 'दाएं', 'दाएँ', 'दायें');
  const mid = has('middle', 'center', 'centre', 'beech', 'बीच', 'between');
  if (!top && !bottom && !left && !right && !mid) return null;
  const row = top ? 0 : bottom ? 2 : 1, col = left ? 0 : right ? 2 : 1;
  return row * 3 + col;
}
const REL = [[/(?:to the )?left of (?:the )?(\p{L}+)/u, 0, -1], [/(?:to the )?right of (?:the )?(\p{L}+)/u, 0, 1], [/(?:above|over|on top of) (?:the )?(\p{L}+)/u, -1, 0], [/(?:below|under|beneath|underneath) (?:the )?(\p{L}+)/u, 1, 0]];

// Text → drawing instructions [{shape, color, size, pos, count, guessed:{...}}]
export function parseDescription(text) {
  const clauses = String(text).replace(/\*\*/g, '').split(/[.!?।\n;]+|,|\band\b|\bthen\b|\baur\b|\bphir\b|और|फिर/iu).map((s) => s.trim()).filter(Boolean);
  const out = [];
  for (const cl of clauses) {
    let main = V(cl), pos = null;
    for (const [re, dr, dc] of REL) {
      const m = main.match(re);
      if (!m) continue;
      const refShape = find([m[1]], SHAPE_WORDS);
      const ref = refShape && [...out].reverse().find((o) => o.shape === refShape && o.pos != null);
      if (ref) { const r = Math.floor(ref.pos / 3) + dr, c = (ref.pos % 3) + dc; if (r >= 0 && r < 3 && c >= 0 && c < 3) pos = r * 3 + c; }
      main = main.replace(m[0], ' '); // the reference object is not a new shape
      break;
    }
    const tk = toks(main);
    const shape = find(tk, SHAPE_WORDS);
    const color = find(tk, COLOR_WORDS);
    const size = find(tk, SIZE_WORDS);
    let count = null;
    for (const t of tk) { if (/^\d$/.test(t)) { count = +t; break; } if (t in COUNT_WORDS && !['a', 'an', 'do'].includes(t)) { count = COUNT_WORDS[t]; break; } }
    pos ??= findPos(main);
    if (shape) out.push({ shape, color, size, pos, count: count || 1 });
    else if (out.length && (color || size || pos != null || count)) {
      const last = out[out.length - 1];
      if (color && !last.color) last.color = color;
      if (size && !last.size) last.size = size;
      if (pos != null && last.pos == null) last.pos = pos;
      if (count && last.count === 1) last.count = count;
    } else if ((color || size) && /\b(a|an|one|ek)\b/i.test(cl)) out.push({ shape: 'scribble', color, size, pos, count: 1 });
  }
  return out;
}

// Fill gaps the funny way: random crayon colour, piled in the middle.
export function withDefaults(instr, seed = 'x') {
  const r = rng('chhotu:' + seed);
  return instr.map((o) => ({ ...o, color: o.color || COLORS[Math.floor(r() * COLORS.length)], size: o.size || 'big', pos: o.pos ?? 4, guessed: { color: !o.color, size: !o.size, pos: o.pos == null } }));
}

export function makePicture(seed, level = 1) {
  const r = rng(seed);
  const n = level <= 3 ? 1 + Math.floor(r() * 2) : level <= 6 ? 3 + Math.floor(r() * 2) : level <= 9 ? 4 + Math.floor(r() * 2) : 5 + Math.floor(r() * 2);
  const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort(() => r() - 0.5).slice(0, n);
  const usedShapes = new Set();
  return cells.map((pos) => {
    let shape;
    do shape = SHAPES[Math.floor(r() * SHAPES.length)]; while (usedShapes.has(shape) && usedShapes.size < SHAPES.length);
    usedShapes.add(shape);
    let color = COLORS[Math.floor(r() * COLORS.length)];
    if (shape === 'sun' && r() < 0.7) color = 'yellow';
    const count = level >= 4 && r() < 0.45 ? 2 + Math.floor(r() * 2) : 1;
    return { shape, color, size: count > 1 ? 'small' : r() < 0.5 ? 'small' : 'big', pos, count };
  });
}

const posName = (p) => POS[p];
export function scoreDrawing(picture, drawn) {
  const used = new Set();
  const rows = picture.map((p) => {
    let best = null, bi = -1;
    drawn.forEach((d, i) => {
      if (used.has(i) || d.shape !== p.shape) return;
      const cnt = Math.min(p.count, d.count) / Math.max(p.count, d.count);
      const pts = 40 * cnt + (d.color === p.color && !d.guessed?.color ? 25 : 0) + (d.pos === p.pos && !d.guessed?.pos ? 25 : 0) + (d.size === p.size && !d.guessed?.size ? 10 : 0);
      if (!best || pts > best.pts) { best = { pts, d, cnt }; bi = i; }
    });
    if (!best) return { item: p, pts: 0, why: `You never described the ${p.color} ${p.shape}` };
    used.add(bi);
    const d = best.d, why = [];
    if (best.cnt < 1) why.push(`count: you said ${d.count}, there ${p.count === 1 ? 'was' : 'were'} ${p.count}`);
    if (d.guessed?.color) why.push('you never said the colour'); else if (d.color !== p.color) why.push(`colour: you said ${d.color}, it was ${p.color}`);
    if (d.guessed?.pos) why.push('you never said where'); else if (d.pos !== p.pos) why.push(`place: you said ${posName(d.pos)}, it was ${posName(p.pos)}`);
    if (d.guessed?.size) why.push('size missing'); else if (d.size !== p.size) why.push(`size: it was ${p.size}`);
    return { item: p, pts: Math.round(best.pts), why: why.length ? why.join('; ') : 'perfect', drawn: d };
  });
  const extra = drawn.filter((_, i) => !used.has(i)).length;
  const raw = rows.reduce((a, r) => a + r.pts, 0) / (100 * picture.length);
  const pct = Math.max(0, Math.round((raw - extra * 0.1) * 100));
  return { pct, rows, extra, stars: pct >= 95 ? 3 : pct >= 75 ? 2 : pct >= 50 ? 1 : 0 };
}
