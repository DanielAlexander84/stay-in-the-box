import { describe, expect, it } from 'vitest';
import { noteName, scalePcs, spell, type KeyCtx } from '../../src/music/theory';

const G: KeyCtx = { tonic: 7, mode: 'major' };
const F: KeyCtx = { tonic: 5, mode: 'major' };

describe('scalePcs', () => {
  it('builds G major', () => expect(scalePcs(G)).toEqual([7, 9, 11, 0, 2, 4, 6]));
  it('builds A minor', () => expect(scalePcs({ tonic: 9, mode: 'minor' })).toEqual([9, 11, 0, 2, 4, 5, 7]));
  it('builds D dorian', () => expect(scalePcs({ tonic: 2, mode: 'dorian' })).toEqual([2, 4, 5, 7, 9, 11, 0]));
});

describe('noteName', () => {
  it('uses sharps in sharp keys', () => expect(noteName(6, G)).toBe('F#'));
  it('uses flats in flat keys', () => expect(noteName(10, F)).toBe('Bb'));
  it('spells modes from their parent key: D dorian is C major, so no flats needed', () => expect(noteName(1, { tonic: 2, mode: 'dorian' })).toBe('C#'));
  it('C minor borrows Eb major spelling', () => expect(noteName(3, { tonic: 0, mode: 'minor' })).toBe('Eb'));
});

describe('spell', () => {
  it('names the b3 of E as G', () => expect(spell(4, 3, 'b3', G)).toBe('G'));
  it('names the 3 of Ab as C', () => expect(spell(8, 4, '3', { tonic: 8, mode: 'major' })).toBe('C'));
  it('names the 3 of F# as A#, not Bb', () => expect(spell(6, 4, '3', { tonic: 11, mode: 'major' })).toBe('A#'));
  it('names the b7 of C as Bb', () => expect(spell(0, 10, 'b7', F)).toBe('Bb'));
  it('uses letter-correct sharps like E# when the key needs them', () => expect(spell(6, 11, '7', { tonic: 11, mode: 'major' })).toBe('E#'));
  it('spells C# major as Db major (flat keys win the tie)', () => expect(spell(1, 11, '7', { tonic: 1, mode: 'major' })).toBe('C'));
});
