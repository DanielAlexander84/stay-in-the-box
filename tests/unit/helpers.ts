import { parseChord, type Chord } from '../../src/music/chords';

/** Parse a chord symbol, failing the test if it doesn't parse. */
export function chord(name: string): Chord {
  const c = parseChord(name);
  if (!c) throw new Error(`"${name}" did not parse`);
  return c;
}

export const pcs = (c: Chord) => new Set(c.ivs.map((i) => (c.root + i) % 12));
export const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
