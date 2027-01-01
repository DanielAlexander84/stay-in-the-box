import { DEG, MOFF, OPEN, noteName, scalePcs, type KeyCtx } from './theory';

export const MAJP = [0, 2, 4, 7, 9];
export const MINP = [0, 3, 5, 7, 10];
export const SCOL = { maj: '#5ec2ff', min: '#ff7a59', both: '#efe7da', key: '#9b7cf6' };

export interface ScaleToggles { maj: boolean; min: boolean; full: boolean }

/** What the scale reference shows: the song key, the root it counts from, and which scales are on. */
export interface ScaleView {
  key: KeyCtx;
  root: number;
  sc: ScaleToggles;
}

export interface Membership { fill: string; key?: boolean }

export function member(v: ScaleView, iv: number, pc: number): Membership | null {
  const a = v.sc.maj && MAJP.includes(iv);
  const b = v.sc.min && MINP.includes(iv);
  const k = v.sc.full && scalePcs(v.key).includes(pc);
  if (a && b) return { fill: SCOL.both };
  if (a) return { fill: SCOL.maj };
  if (b) return { fill: SCOL.min };
  if (k) return { fill: SCOL.key, key: true };
  return null;
}

/** Interval label in the scale reference; a raised 4th in lydian-like keys reads #4, not b5. */
export function scaleLabel(v: ScaleView, iv: number): string {
  if (iv === 6) {
    const rel = scalePcs(v.key).map((pc) => (pc - v.root + 12) % 12);
    if (rel.includes(6) && !rel.includes(5)) return '#4';
  }
  return DEG[iv];
}

export type FretRange = [number, number];
export interface PositionInfo {
  /** One or two copies of the shape (the second an octave up when it fits): per string, first and last fret. Index 0 is high e. */
  out: FretRange[][];
  useMaj: boolean;
  kind: 'scale' | 'maj' | 'min';
  pcs: number[];
  startPc: number;
  lo: number;
  hi: number;
}

/** Pentatonic position k (1 to 5): two notes per string, starting from the k-th note on the low E string. */
export function positionShape(v: ScaleView, k: number): PositionInfo {
  const kind = !v.sc.maj && !v.sc.min && v.sc.full ? 'scale' : v.sc.maj && !v.sc.min ? 'maj' : 'min';
  const parent = (v.key.tonic - MOFF[v.key.mode] + 12) % 12;
  const mr = kind === 'scale' ? (parent + 9) % 12 : kind === 'maj' ? (v.root + 9) % 12 : v.root;
  const pcs = [0, 3, 5, 7, 10].map((i) => (mr + i) % 12);
  const startPc = pcs[k - 1];
  const tones: number[] = [];
  for (let x = 40 + ((startPc - 4 + 12) % 12); tones.length < 12; x++) if (pcs.includes(x % 12)) tones.push(x);
  const shape: FretRange[] = [];
  [5, 4, 3, 2, 1, 0].forEach((st, j) => { shape[st] = [tones[2 * j] - OPEN[st], tones[2 * j + 1] - OPEN[st]]; });
  const out = [shape];
  const hi = Math.max(...shape.map((a) => a[1]));
  if (hi + 12 <= 15) out.push(shape.map((a): FretRange => [a[0] + 12, a[1] + 12]));
  return { out, useMaj: kind === 'maj', kind, pcs, startPc, lo: Math.min(...shape.map((a) => a[0])), hi };
}

/** The position that overlaps the practice box the most. */
export function homePosition(v: ScaleView, start: number, span: number): number {
  let best = 0;
  let bo = -1;
  for (let k = 1; k <= 5; k++) {
    for (const s of positionShape(v, k).out) {
      const lo = Math.min(...s.map((a) => a[0]));
      const hi = Math.max(...s.map((a) => a[1]));
      const o = Math.min(hi, start + span - 1) - Math.max(lo, start) + 1;
      if (o > bo) { bo = o; best = k; }
    }
  }
  return best;
}

/** Warning when the scale root isn't in the key scale (usually a wrong key setting). */
export function keyWarning(v: ScaleView): string {
  if (!v.sc.full || scalePcs(v.key).includes(v.root)) return '';
  return `${noteName(v.root, v.key)} isn't in the ${noteName(v.key.tonic, v.key)} ${v.key.mode} scale, so there's no 1 here. Check the key setting for this song.`;
}
