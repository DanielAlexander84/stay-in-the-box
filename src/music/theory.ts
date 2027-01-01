/** Pitch-class basics. A pitch class (pc) is 0 to 11 with C = 0. */

export const LET: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const NS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NF = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const DEG = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];
export const LTR = 'CDEFGAB';

/** Open-string MIDI notes, high e first (the order the neck is drawn in). */
export const OPEN = [64, 59, 55, 50, 45, 40];
export const SN = ['e', 'B', 'G', 'D', 'A', 'E'];

export type Mode = 'major' | 'minor' | 'mixolydian' | 'dorian';
export const MODES: Record<Mode, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};
/** How far each mode's tonic sits above its parent major key. */
export const MOFF: Record<Mode, number> = { major: 0, dorian: 2, mixolydian: 7, minor: 9 };
/** Parent major keys that are spelled with flats. */
export const FLATP = new Set([5, 10, 3, 8, 1, 6]);

export interface KeyCtx {
  tonic: number;
  mode: Mode;
}

export const isMode = (m: unknown): m is Mode => typeof m === 'string' && m in MODES;
export const mod12 = (n: number) => ((n % 12) + 12) % 12;

export const scalePcs = (k: KeyCtx) => MODES[k.mode].map((i) => (k.tonic + i) % 12);

/** Note name for a pitch class, with sharps or flats chosen by the key. */
export const noteName = (pc: number, k: KeyCtx) => (FLATP.has((k.tonic - MOFF[k.mode] + 12) % 12) ? NF : NS)[pc];

/** Letter-correct spelling of root + interval, so a b3 over E is G and a 3 over Ab is C. */
export function spell(root: number, iv: number, lbl: string, k: KeyCtx): string {
  const rn = noteName(root, k);
  const d = +lbl.replace(/[b#]/g, '');
  const l = LTR[(LTR.indexOf(rn[0]) + d - 1) % 7];
  const diff = ((((root + iv) % 12) - LET[l]) + 18) % 12 - 6;
  return l + (diff > 0 ? '#'.repeat(diff) : 'b'.repeat(-diff));
}
