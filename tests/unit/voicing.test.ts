import { describe, expect, it } from 'vitest';
import { parseChart } from '../../src/music/chords';
import { handChain, rhFingers, voiceLeadCost, voiceRightHand } from '../../src/music/voicing';
import { chord } from './helpers';

describe('voiceRightHand', () => {
  it('starts in root position near middle C', () => expect(voiceRightHand(chord('C'), null)).toMatchObject({ notes: [60, 64, 67], inv: 0, fingers: [1, 3, 5] }));
  it('puts the left-hand root below the right hand', () => {
    const v = voiceRightHand(chord('G'), null);
    expect(v.lh % 12).toBe(7);
    expect(v.lh).toBeLessThanOrEqual(v.notes[0] - 3);
  });
  it('moves C to F by the smallest step: C stays, E and G move up', () => {
    const c = voiceRightHand(chord('C'), null);
    const f = voiceRightHand(chord('F'), c);
    expect(f.notes).toEqual([60, 65, 69]);
    expect(f.inv).toBe(2);
    expect(voiceLeadCost(c.notes, f.notes)).toBe(3);
  });
  it('drops the 5th from 5-note chords', () => expect(voiceRightHand(chord('C9'), null).notes.map((n) => n % 12).sort((a, b) => a - b)).toEqual([0, 2, 4, 10]));
  it('stays in a sensible range over a long song', () => {
    const chain = handChain(parseChart('C F G C Am Dm G7 C E7 Am D7 G Bb Eb Ab Db Gb B E A D G C'.repeat(3)));
    for (const v of chain) {
      expect(v.notes[0]).toBeGreaterThanOrEqual(53);
      expect(v.notes[0]).toBeLessThanOrEqual(67);
    }
  });
});

describe('handChain', () => {
  it('reuses the shape for a held chord', () => {
    const [a, b] = handChain(parseChart('C C'));
    expect(b).toBe(a);
  });
});

describe('rhFingers', () => {
  it.each([
    [[60, 64, 67], [1, 3, 5]], [[64, 67, 72], [1, 2, 5]], [[67, 72, 76], [1, 3, 5]],
    [[60, 64, 67, 71], [1, 2, 3, 5]], [[64, 67, 71, 72], [1, 2, 4, 5]], [[60, 67], [1, 5]],
  ])('%j gets %j', (n, f) => expect(rhFingers(n)).toEqual(f));
});

describe('voiceLeadCost', () => {
  it('is zero for the same notes', () => expect(voiceLeadCost([60, 64, 67], [67, 64, 60])).toBe(0));
  it('handles different sizes', () => expect(voiceLeadCost([60, 64, 67], [60, 64, 67, 70])).toBe(1.5));
});
