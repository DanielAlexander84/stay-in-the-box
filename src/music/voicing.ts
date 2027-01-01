import type { Chord } from './chords';

/** Piano right hand: close-position chord, the inversion that moves least from the previous chord. */
export interface HandShape {
  /** MIDI notes, low to high. */
  notes: number[];
  /** 0 = root position, 1 = 1st inversion... */
  inv: number;
  /** Left-hand root, MIDI. */
  lh: number;
  /** Right-hand fingers, thumb = 1. */
  fingers: number[];
  ch: Chord;
}

export const INV = ['root position', '1st inversion', '2nd inversion', '3rd inversion'];

/** Total movement between two hand shapes, in half steps. */
export function voiceLeadCost(a: number[], b: number[]): number {
  if (a.length === b.length) {
    const A = [...a].sort((x, y) => x - y);
    const B = [...b].sort((x, y) => x - y);
    return A.reduce((s, x, i) => s + Math.abs(x - B[i]), 0);
  }
  const m = (x: number, Y: number[]) => Math.min(...Y.map((y) => Math.abs(x - y)));
  return (b.reduce((s, x) => s + m(x, a), 0) + a.reduce((s, x) => s + m(x, b), 0)) / 2;
}

/** Standard right-hand fingering for close-position triads and 7th chords. */
export function rhFingers(n: number[]): number[] {
  if (n.length === 1) return [1];
  if (n.length === 2) return [1, 5];
  if (n.length === 3) return n[2] - n[1] >= 5 ? [1, 2, 5] : [1, 3, 5];
  const g1 = n[1] - n[0];
  const g2 = n[2] - n[1];
  const g3 = n[3] - n[2];
  return g2 > g1 && g2 > g3 ? [1, 2, 4, 5] : g1 > g2 && g1 > g3 ? [1, 3, 4, 5] : [1, 2, 3, 5];
}

export function voiceRightHand(ch: Chord, prev: HandShape | null): HandShape {
  let ivs = [...new Set(ch.ivs)].sort((a, b) => a - b);
  if (ivs.length > 4) ivs = ivs.filter((i) => i !== 7);
  ivs = ivs.slice(0, 4);
  let best = { notes: [] as number[], inv: 0 };
  let bc = Infinity;
  for (let r = 0; r < ivs.length; r++) {
    const rot = ivs.slice(r).concat(ivs.slice(0, r));
    for (let lo = 53; lo <= 67; lo++) {
      if ((((lo - ch.root - rot[0]) % 12) + 12) % 12) continue;
      const notes = [lo];
      for (let k = 1; k < rot.length; k++) {
        const last = notes[k - 1];
        let d = (((ch.root + rot[k] - last) % 12) + 12) % 12;
        if (!d) d = 12;
        notes.push(last + d);
      }
      // First chord: root position near middle C. After that: smallest move, gently pulled back to the middle.
      const cost = prev
        ? voiceLeadCost(prev.notes, notes) + Math.abs(notes[0] + notes[notes.length - 1] - 124) / 24
        : Math.abs(notes[0] - 60) + (r ? 6 : 0);
      if (cost < bc - 1e-9) { bc = cost; best = { notes, inv: r }; }
    }
  }
  let lh = best.notes[0] - 3;
  while ((((lh - ch.root) % 12) + 12) % 12) lh--;
  return { ...best, lh, fingers: rhFingers(best.notes), ch };
}

/** Hand shapes for a whole song, each voiced from the one before. Repeated chords keep their shape. */
export function handChain(chords: Chord[]): HandShape[] {
  const out: HandShape[] = [];
  let prev: HandShape | null = null;
  for (const ch of chords) {
    const v: HandShape = prev && prev.ch.name === ch.name ? prev : voiceRightHand(ch, prev);
    out.push(v);
    prev = v;
  }
  return out;
}
