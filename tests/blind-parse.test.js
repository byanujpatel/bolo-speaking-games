import { describe, it, expect } from 'vitest';
import { parseDescription, withDefaults, scoreDrawing, makePicture, findPos } from '../src/games/blind-parse.js';

const one = (t) => parseDescription(t)[0];
// [description, expected first object]
const CASES = [
  ['A big red circle at the top left', { shape: 'circle', color: 'red', size: 'big', pos: 0, count: 1 }],
  ['a small blue square in the middle', { shape: 'square', color: 'blue', size: 'small', pos: 4 }],
  ['Two yellow stars at the bottom right', { shape: 'star', color: 'yellow', pos: 8, count: 2 }],
  ['three tiny green triangles on the left', { shape: 'triangle', color: 'green', size: 'small', pos: 3, count: 3 }],
  ['A pink heart, top right', { shape: 'heart', color: 'pink', pos: 2 }],
  ['one huge orange sun in the centre', { shape: 'sun', color: 'orange', size: 'big', pos: 4 }],
  ['a white cloud at the top', { shape: 'cloud', color: 'white', pos: 1 }],
  ['a brown tree at the bottom left', { shape: 'tree', color: 'brown', pos: 6 }],
  ['a purple house on the right side', { shape: 'house', color: 'purple', pos: 5 }],
  ['a black car at the bottom', { shape: 'car', color: 'black', pos: 7 }],
  ['A **big** red ball, upper left corner', { shape: 'circle', color: 'red', size: 'big', pos: 0 }],
  ['2 small blue boxes in the lower right', { shape: 'square', color: 'blue', count: 2, pos: 8 }],
  ['four violet dots in the middle', { shape: 'circle', color: 'purple', count: 4, pos: 4 }],
  ['a large rectangle that is green, at the bottom', { shape: 'square', color: 'green', size: 'big', pos: 7 }],
  // Hinglish / Hindi
  ['ek laal gol upar baayein', { shape: 'circle', color: 'red', pos: 0, count: 1 }],
  ['do neela tara neeche daayein', { shape: 'star', color: 'blue', pos: 8 }],
  ['ek bada peela suraj beech mein', { shape: 'sun', color: 'yellow', size: 'big', pos: 4 }],
  ['ek chhota hara ped neeche', { shape: 'tree', color: 'green', size: 'small', pos: 7 }],
  ['teen gulabi dil upar', { shape: 'heart', color: 'pink', count: 3, pos: 1 }],
  ['ek safed badal upar daayein', { shape: 'cloud', color: 'white', pos: 2 }],
  ['ek kaala ghar baayein', { shape: 'house', color: 'black', pos: 3 }],
  ['ek bhura gaadi neeche baayein', { shape: 'car', color: 'brown', pos: 6 }],
  ['एक लाल गोला ऊपर', { shape: 'circle', color: 'red', pos: 1 }],
  ['एक नीला तारा नीचे', { shape: 'star', color: 'blue', pos: 7 }],
  ['एक बड़ा पीला सूरज बीच में', { shape: 'sun', color: 'yellow', size: 'big', pos: 4 }],
  ['दो हरे पेड़ बाएं', { shape: 'tree', color: 'green', count: 2, pos: 3 }],
  ['ek narangi trikon upar baayein', { shape: 'triangle', color: 'orange', pos: 0 }],
  ['ek baingani dil beech mein', { shape: 'heart', color: 'purple', pos: 4 }],
  ['ek chhoti laal car neeche', { shape: 'car', color: 'red', size: 'small', pos: 7 }],
  ['a red circle', { shape: 'circle', color: 'red', pos: null }],
];

describe('Blind Artist parser: 30 descriptions', () => {
  for (const [text, want] of CASES) it(text, () => expect(one(text)).toMatchObject(want));
});

describe('multi-object descriptions', () => {
  it('splits on and / commas / full stops', () => {
    const r = parseDescription('A red circle at the top left, and two blue stars at the bottom right. Then a yellow sun in the middle.');
    expect(r.map((o) => o.shape)).toEqual(['circle', 'star', 'sun']);
  });
  it('attaches trailing details to the last object', () => {
    const r = parseDescription('There is a square. It is blue. It is on the right.');
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ shape: 'square', color: 'blue', pos: 5 });
  });
  it('handles places relative to an earlier object', () => {
    const r = parseDescription('A star in the middle. A sun to the left of the star.');
    expect(r[1]).toMatchObject({ shape: 'sun', pos: 3 });
  });
  it('findPos reads corners and the middle', () => {
    expect(findPos('bottom left')).toBe(6);
    expect(findPos('in the centre')).toBe(4);
    expect(findPos('nothing here')).toBeNull();
  });
});

describe('scoring', () => {
  const pic = [{ shape: 'circle', color: 'red', size: 'big', pos: 0, count: 1 }];
  it('a perfect description scores 100', () => {
    const s = scoreDrawing(pic, withDefaults(parseDescription('one big red circle at the top left')));
    expect(s.pct).toBe(100);
    expect(s.stars).toBe(3);
  });
  it('missing colour and place lose points, guessed values never count', () => {
    const s = scoreDrawing(pic, withDefaults(parseDescription('a big circle')));
    expect(s.pct).toBe(50);
  });
  it('extra objects cost 10% each', () => {
    const s = scoreDrawing(pic, withDefaults(parseDescription('one big red circle at the top left and a blue star at the bottom')));
    expect(s.pct).toBe(90);
    expect(s.extra).toBe(1);
  });
  it('pictures are seeded', () => {
    expect(makePicture('x', 5)).toEqual(makePicture('x', 5));
    expect(makePicture('x', 1).length).toBeLessThanOrEqual(2);
    expect(makePicture('y', 12).length).toBeGreaterThanOrEqual(5);
  });
});
