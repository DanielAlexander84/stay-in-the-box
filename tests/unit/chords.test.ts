import { describe, expect, it } from 'vitest';
import { chordTones, labelOf, nextChange, parseChart, parseChord, quality, roleOf } from '../../src/music/chords';
import { chord } from './helpers';

describe('parseChord', () => {
  it.each([
    ['C', 0, [0, 4, 7]], ['Am', 9, [0, 3, 7]], ['F#m7', 6, [0, 3, 7, 10]], ['Bbmaj7', 10, [0, 4, 7, 11]],
    ['G7', 7, [0, 4, 7, 10]], ['Dsus4', 2, [0, 5, 7]], ['Esus2', 4, [0, 2, 7]], ['Bm7b5', 11, [0, 3, 6, 10]],
    ['C#dim7', 1, [0, 3, 6, 9]], ['Gaug', 7, [0, 4, 8]], ['E5', 4, [0, 7]], ['Cadd9', 0, [0, 4, 7, 2]],
    ['A13', 9, [0, 4, 7, 10]], ['Ebm9', 3, [0, 3, 7, 10, 2]], ['D7sus4', 2, [0, 5, 7, 10]], ['Cø', 0, [0, 3, 6, 10]],
  ])('%s', (name, root, ivs) => {
    const c = parseChord(name)!;
    expect(c.root).toBe(root);
    expect(c.ivs).toEqual(ivs);
  });
  it('reads slash chord bass notes', () => {
    expect(chord('D/F#').bass).toBe(6);
    expect(chord('C/Bb').bass).toBe(10);
    expect(chord('C').bass).toBeNull();
  });
  it('marks sus chords', () => {
    expect(chord('Dsus4').sus).toBe(true);
    expect(chord('D').sus).toBe(false);
  });
  it.each(['H', 'Cxyz', 'Verse', 'the', 'a', 'I'])('rejects "%s"', (t) => expect(parseChord(t)).toBeNull());
});

describe('quality fallback', () => {
  it('keeps minor plus 7 for unknown minor spellings', () => expect(quality('m7add11')).toEqual([0, 3, 7, 10]));
});

describe('parseChart', () => {
  it('skips lyrics, section labels, info lines and repeat marks', () => {
    const chart = `[Verse]\nTuning: E A D G B E\nKey: G\nG   C\nGround control to Major Tom\nAm D7 x2\nEm % | C - D`;
    expect(parseChart(chart).map((c) => c.name)).toEqual(['G', 'C', 'Am', 'D7', 'Em', 'Em', 'C', 'D']);
  });
  it('ignores a leading % with nothing to repeat', () => expect(parseChart('% G').map((c) => c.name)).toEqual(['G']));
  it('keeps a line of chords with one stray word', () => expect(parseChart('G C D Em then').length).toBe(4));
  it('drops a line that is mostly words', () => expect(parseChart('A day in the life').length).toBe(0));
  it('returns nothing for empty input', () => expect(parseChart('')).toEqual([]));
  it('skips labelled info lines even when they are full of note names', () => {
    expect(parseChart('Tuning: E A D G B E\nCapo: 2\nChords used: G C D\nG C')).toHaveLength(2);
  });
  it('keeps chords after a section label', () => expect(parseChart('Verse: G C D').map((c) => c.name)).toEqual(['G', 'C', 'D']));
});

describe('roles and labels', () => {
  const C7 = chord('C7'), Csus4 = chord('Csus4'), Cdim7 = chord('Cdim7');
  it('names jobs', () => {
    expect([0, 4, 7, 10].map((i) => roleOf(i, C7))).toEqual(['root', 'third', 'fifth', 'seventh']);
  });
  it('lets the 4 of a sus chord take the 3rd job', () => expect(roleOf(5, Csus4)).toBe('third'));
  it('labels 9 and 11 outside sus chords', () => {
    expect(labelOf(2, chord('C9'))).toBe('9');
    expect(labelOf(5, Csus4)).toBe('4');
  });
  it('labels the dim7 seventh as bb7', () => expect(labelOf(9, Cdim7)).toBe('bb7'));
  it('labels a raised fifth as #5', () => expect(labelOf(8, chord('Caug'))).toBe('#5'));
});

describe('chordTones by level', () => {
  const G = [7, 9, 11, 0, 2, 4, 6];
  it('level 1 shows only the 3rd', () => expect(Object.keys(chordTones(chord('C'), 1, G))).toEqual(['4']));
  it('level 2 shows the triad', () => expect(Object.keys(chordTones(chord('C7'), 2, G)).sort()).toEqual(['0', '4', '7']));
  it('level 3 adds the 7th the key implies', () => {
    const t = chordTones(chord('C'), 3, G);
    expect(t[11]).toMatchObject({ role: 'seventh', implied: true, label: '7' });
  });
  it('level 3 uses the written 7th when there is one', () => {
    const t = chordTones(chord('D7'), 3, G);
    expect(t[0]).toMatchObject({ role: 'seventh', label: 'b7' });
    expect(t[0].implied).toBeUndefined();
  });
  it('returns nothing without a chord', () => expect(chordTones(null, 4, G)).toEqual({}));
});

describe('nextChange', () => {
  const cs = parseChart('G G G C');
  it('skips held chords', () => expect(nextChange(cs, 0)).toMatchObject({ k: 3, ch: { name: 'C' } }));
  it('wraps around', () => expect(nextChange(cs, 3)).toMatchObject({ k: 1, ch: { name: 'G' } }));
  it('handles a single chord', () => expect(nextChange(parseChart('G'), 0).k).toBe(1));
  it('handles no chords', () => expect(nextChange([], 0).ch).toBeNull());
});
