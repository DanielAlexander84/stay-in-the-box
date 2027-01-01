import { describe, expect, it } from 'vitest';
import { homePosition, keyWarning, member, positionShape, scaleLabel, SCOL, type ScaleView } from '../../src/music/scales';

const view = (over: Partial<ScaleView> = {}): ScaleView => ({ key: { tonic: 9, mode: 'minor' }, root: 9, sc: { maj: false, min: true, full: false }, ...over });

describe('positionShape', () => {
  it('A minor pentatonic position 1 is the box at the 5th fret', () => {
    const p = positionShape(view(), 1);
    expect(p.lo).toBe(5);
    expect(p.hi).toBe(8);
    expect(p.out[0][5]).toEqual([5, 8]); // low E string: A and C
    expect(p.out[0][0]).toEqual([5, 8]); // high e string
  });
  it('adds the octave copy when it fits below fret 15', () => {
    expect(positionShape(view({ root: 4, key: { tonic: 4, mode: 'minor' } }), 1).out).toHaveLength(2);
    expect(positionShape(view(), 1).out).toHaveLength(1);
  });
  it('positions 1 to 5 walk up the neck and cover all five notes as starting points', () => {
    const starts = [1, 2, 3, 4, 5].map((k) => positionShape(view(), k).startPc);
    expect(new Set(starts).size).toBe(5);
  });
  it('major pentatonic uses its relative minor shapes', () => {
    const p = positionShape(view({ root: 0, sc: { maj: true, min: false, full: false } }), 1);
    expect(p.useMaj).toBe(true);
    expect(p.pcs).toEqual([9, 0, 2, 4, 7]);
  });
});

describe('homePosition', () => {
  it('picks position 1 for an A minor box at fret 5', () => expect(homePosition(view(), 5, 4)).toBe(1));
});

describe('member', () => {
  it('colours notes in both pentatonics as shared', () => {
    expect(member(view({ sc: { maj: true, min: true, full: false } }), 0, 9)?.fill).toBe(SCOL.both);
    expect(member(view({ sc: { maj: true, min: true, full: false } }), 4, 1)?.fill).toBe(SCOL.maj);
  });
  it('marks key-scale-only notes', () => expect(member(view({ sc: { maj: false, min: false, full: true } }), 2, 11)).toEqual({ fill: SCOL.key, key: true }));
});

describe('labels and warnings', () => {
  it('reads a lydian raised 4th as #4', () => expect(scaleLabel(view({ key: { tonic: 7, mode: 'major' }, root: 0 }), 6)).toBe('#4'));
  it('warns when the root is outside the key', () => {
    expect(keyWarning(view({ root: 1, sc: { maj: false, min: true, full: true } }))).toMatch(/isn't in the A minor scale/);
    expect(keyWarning(view({ sc: { maj: false, min: true, full: true } }))).toBe('');
  });
});
