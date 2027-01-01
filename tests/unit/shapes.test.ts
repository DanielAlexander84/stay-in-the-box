import { describe, expect, it } from 'vitest';
import {
  barresOf, boxScore, cleanShapes, defaultIndex, easyScore, familyOf, LH, MOV, OPENS, pickIndex, shapeOptions, shapePairs, type Family,
} from '../../src/music/shapes';
import { LET } from '../../src/music/theory';
import { chord, pcs, ROOTS } from './helpers';

const FAMILY_IVS: Record<Family, number[]> = {
  maj: [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7], sus2: [0, 2, 7],
  dim: [0, 3, 6], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], aug: [0, 4, 8], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9], '9': [0, 4, 7, 10, 2],
  '5': [0, 7], add9: [0, 4, 7, 2],
};
const notesOf = (frets: number[]) => new Set(frets.flatMap((f, s) => (f >= 0 ? [(LH[s] + f) % 12] : [])));

describe('shape data', () => {
  // Every movable shape, in every key, must play exactly the chord's notes (the 5th may be left out).
  for (const [fam, shapes] of Object.entries(MOV) as [Family, NonNullable<(typeof MOV)[Family]>][]) {
    for (const [form, off, fingers, rs, ro] of shapes) {
      it(`${fam} ${form} shape is right in all 12 keys`, () => {
        expect(off).toHaveLength(6);
        expect(fingers).toHaveLength(6);
        off.forEach((o, s) => expect(o < 0, `string ${s}: muted strings have no finger`).toBe(fingers[s] === 0));
        for (let root = 0; root < 12; root++) {
          const base = ((root - LH[rs] - ro) % 12 + 12) % 12 || 12;
          const got = notesOf(off.map((o) => (o < 0 ? -1 : base + o)));
          const want = new Set(FAMILY_IVS[fam].map((i) => (root + i) % 12));
          for (const p of got) expect(want.has(p), `${fam} ${form} root ${root}: extra note ${p}`).toBe(true);
          for (const iv of FAMILY_IVS[fam]) if (iv !== 7 || fam === '5') expect(got.has((root + iv) % 12), `${fam} ${form} root ${root}: missing ${iv}`).toBe(true);
        }
      });
    }
  }
  it.each(OPENS.map((o) => [o[0] + o[1], o] as const))('open %s plays the right notes', (_n, [letter, fam, frets, fingers]) => {
    const root = LET[letter];
    const want = new Set(FAMILY_IVS[fam].map((i) => (root + i) % 12));
    const got = notesOf(frets);
    for (const p of got) expect(want.has(p)).toBe(true);
    for (const iv of FAMILY_IVS[fam]) if (iv !== 7 || fam === '5') expect(got.has((root + iv) % 12)).toBe(true);
    frets.forEach((f, s) => expect(f > 0, `string ${s}: fretted notes need a finger`).toBe(fingers[s] > 0));
  });
});

describe('familyOf', () => {
  it.each([
    ['C', 'maj'], ['Cm', 'm'], ['C7', '7'], ['Cm7', 'm7'], ['Cmaj7', 'maj7'], ['Csus4', 'sus4'], ['Csus2', 'sus2'], ['Cdim', 'dim'],
    ['Cm7b5', 'm7b5'], ['Cdim7', 'dim7'], ['Caug', 'aug'], ['C6', '6'], ['Cm6', 'm6'], ['C9', '9'], ['C5', '5'], ['Cadd9', 'add9'],
    ['C7sus4', 'sus4'], ['C13', '7'], ['CmM7', 'm'],
  ])('%s is %s', (n, f) => expect(familyOf(chord(n))).toBe(f));
});

describe('shapeOptions', () => {
  it('offers several shapes for every major and minor chord in every key', () => {
    for (const r of ROOTS) for (const q of ['', 'm', '7', 'm7', 'maj7']) expect(shapeOptions(chord(r + q)).length, r + q).toBeGreaterThanOrEqual(4);
  });
  it('never offers a shape with a note outside the chord', () => {
    for (const r of ROOTS) for (const q of ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', 'dim', 'm7b5', 'dim7', 'aug', '6', 'm6', '9', '5', 'add9']) {
      const c = chord(r + q), want = pcs(c);
      for (const o of shapeOptions(c)) for (const p of notesOf(o.frets)) expect(want.has(p), `${r + q} ${o.key}`).toBe(true);
    }
  });
  it('lists the open chord first, then up the neck', () => {
    const os = shapeOptions(chord('C'));
    expect(os[0].key).toBe('open');
    const los = os.slice(1).map((o) => o.lo);
    expect(los).toEqual([...los].sort((a, b) => a - b));
  });
  it('moves barre shapes at the nut up an octave', () => {
    const keys = shapeOptions(chord('E')).map((o) => o.key);
    expect(keys).toContain('E@12');
    expect(keys).not.toContain('E@0');
  });
  it('keeps nut shapes without open strings, like C aug x3211x', () => {
    const o = shapeOptions(chord('Caug')).find((x) => x.key === 'C@0');
    expect(o?.frets).toEqual([-1, 3, 2, 1, 1, -1]);
  });
  it('borrows plainer shapes when a type has few, and says what is missing', () => {
    const os = shapeOptions(chord('B9'));
    const approx = os.filter((o) => o.approx);
    expect(approx.length).toBeGreaterThan(0);
    for (const o of approx) expect(o.missing).toContain(2);
  });
  it('reports the b7 missing from sus4 shapes used for 7sus4', () => {
    for (const o of shapeOptions(chord('D7sus4'))) expect(o.missing).toEqual([10]);
  });
  it('gives the easy F, not the full barre, as an open chord', () => {
    expect(shapeOptions(chord('F'))[0]).toMatchObject({ key: 'open', frets: [-1, -1, 3, 2, 1, 1] });
  });
});

describe('barresOf', () => {
  it('finds the index barre of an E-shape F', () => expect(barresOf([1, 3, 3, 2, 1, 1], [1, 3, 4, 2, 1, 1])).toEqual([{ finger: 1, fret: 1, from: 0, to: 5 }]));
  it('finds no barre in open C', () => expect(barresOf([-1, 3, 2, 0, 1, 0], [0, 3, 2, 0, 1, 0])).toEqual([]));
});

describe('choosing a shape', () => {
  const C = chord('C'), os = shapeOptions(C);
  it('easiest prefers the open chord', () => expect(os[defaultIndex(os, 'easy', { start: 7, span: 5 })].key).toBe('open'));
  it('nearest-my-box picks the shape inside the box', () => {
    const o = os[defaultIndex(os, 'box', { start: 7, span: 5 })];
    expect(o.lo).toBeGreaterThanOrEqual(7);
    expect(o.hi).toBeLessThanOrEqual(11);
  });
  it('a saved pick wins over the default', () => expect(os[pickIndex(C, os, { C: 'E@8' }, 'easy', { start: 2, span: 5 })].key).toBe('E@8'));
  it('a stale pick falls back to the default', () => expect(os[pickIndex(C, os, { C: 'G@9' }, 'easy', { start: 2, span: 5 })].key).toBe('open'));
  it('scores open chords easiest and borrowed shapes hardest', () => {
    expect(easyScore(os[0])).toBe(0);
    const b9 = shapeOptions(chord('B9')).find((o) => o.approx)!;
    expect(easyScore(b9)).toBeGreaterThanOrEqual(100);
    expect(boxScore(os[0], { start: 0, span: 4 })).toBeLessThan(1);
  });
});

describe('cleanShapes', () => {
  it('accepts objects and db pairs alike', () => {
    expect(cleanShapes({ C: 'open', 'D/F#': 'A@5' })).toEqual({ C: 'open', 'D/F#': 'A@5' });
    expect(cleanShapes([['C', 'open'], ['D/F#', 'A@5']])).toEqual({ C: 'open', 'D/F#': 'A@5' });
  });
  it('drops malformed entries', () => {
    expect(cleanShapes({ C: 'X@5', D: 5, E: 'E@123', ['x'.repeat(30)]: 'open', F: 'C@0' })).toEqual({ F: 'C@0' });
    expect(cleanShapes('nope')).toEqual({});
    expect(cleanShapes(null)).toEqual({});
  });
  it('round-trips through pairs', () => {
    const picks = { G: 'E@3', 'C/G': 'open' };
    expect(cleanShapes(shapePairs(picks))).toEqual(picks);
  });
});
