import type { Chord } from './chords';
import { LET, MODES, type KeyCtx } from './theory';

/** A "Key: G#m" line in the chart wins; otherwise score every major and minor key against the chords. */
export function guessKey(text: string, chords: Chord[]): KeyCtx | null {
  const km = text.match(/key\s*:\s*([A-G])([#b]?)\s*(m(?!aj)|min(?:or)?)?/i);
  if (km) {
    return {
      tonic: (LET[km[1].toUpperCase()] + (km[2] === '#' ? 1 : km[2] === 'b' ? -1 : 0) + 12) % 12,
      mode: km[3] ? 'minor' : 'major',
    };
  }
  if (!chords.length) return null;
  let best: KeyCtx | null = null;
  let bs = -1;
  for (let t = 0; t < 12; t++) {
    for (const m of ['major', 'minor'] as const) {
      const sc = MODES[m].map((i) => (t + i) % 12);
      let s = 0;
      for (const c of chords) {
        for (const iv of c.ivs) if (sc.includes((c.root + iv) % 12)) s++;
        if (c.root === t && c.ivs.includes(m === 'major' ? 4 : 3)) s += 2;
      }
      if (chords[0].root === t) s += 1.5;
      if (chords[chords.length - 1].root === t) s += 1;
      if (s > bs) { bs = s; best = { tonic: t, mode: m }; }
    }
  }
  return best;
}
