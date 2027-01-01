import { DEG, LET } from './theory';

export interface Chord {
  /** The symbol as written, e.g. "C#m7" or "D/F#". */
  name: string;
  root: number;
  /** Intervals above the root, in semitones. */
  ivs: number[];
  /** No 3rd: the 2 or 4 takes the 3rd's job. */
  sus: boolean;
  /** Bass note of a slash chord, or null. */
  bass: number | null;
}

export type Role = 'root' | 'third' | 'fifth' | 'seventh' | 'ext';
export const ORDER: Role[] = ['root', 'third', 'fifth', 'seventh', 'ext'];
export type Level = 1 | 2 | 3 | 4 | 5;
/** Which chord tones each practice level shows. */
export const ROLES: Record<Level, Role[]> = {
  1: ['third'],
  2: ['root', 'third', 'fifth'],
  3: ['third', 'seventh'],
  4: ORDER,
  5: ORDER,
};

export interface Tone {
  iv: number;
  role: Role;
  label: string;
  /** A 7th the chord symbol doesn't name, added from the key at level 3. */
  implied?: boolean;
}
export type Tones = Record<number, Tone>;

const QUALS: [RegExp, number[]][] = [
  [/^(maj7|M7|Δ7?|maj9|M9)$/, [0, 4, 7, 11]], [/^(m7b5|ø7?|min7b5|-7b5)$/, [0, 3, 6, 10]], [/^(dim7|°7)$/, [0, 3, 6, 9]], [/^(dim|°)$/, [0, 3, 6]],
  [/^(m9|min9)$/, [0, 3, 7, 10, 2]], [/^(m7|min7|-7|m11)$/, [0, 3, 7, 10]], [/^(mmaj7|mM7|m\(maj7\))$/, [0, 3, 7, 11]], [/^(m6|min6)$/, [0, 3, 7, 9]],
  [/^(madd9|m\(add9\))$/, [0, 3, 7, 2]], [/^(m|min|-)$/, [0, 3, 7]], [/^(7sus4|7sus)$/, [0, 5, 7, 10]], [/^(sus4|sus)$/, [0, 5, 7]], [/^(sus2)$/, [0, 2, 7]],
  [/^9$/, [0, 4, 7, 10, 2]], [/^(7|13|11|7b9|7#9)$/, [0, 4, 7, 10]], [/^(6|69)$/, [0, 4, 7, 9]], [/^(add9|add2|\(add9\)|2)$/, [0, 4, 7, 2]],
  [/^(aug|\+|\+5|#5)$/, [0, 4, 8]], [/^5$/, [0, 7]], [/^(maj|M|)$/, [0, 4, 7]],
];
const QOK = /^(maj|min|m|M|dim|aug|sus|add|ø|°|Δ|\+|-|\d|b|#|\(|\))*$/;

/** Intervals for a chord quality like "m7" or "sus4"; unknown spellings fall back to the nearest triad or 7th. */
export function quality(q: string): number[] {
  for (const [re, iv] of QUALS) if (re.test(q)) return iv.slice();
  let b = /^(m|min|-)(?!aj)/.test(q) ? [0, 3, 7] : [0, 4, 7];
  if (/sus4/.test(q)) b = [0, 5, 7];
  else if (/sus2/.test(q)) b = [0, 2, 7];
  if (/maj7|M7|Δ/.test(q)) b.push(11);
  else if (/7|9|11|13/.test(q)) b.push(10);
  return b;
}

const pcOf = (letter: string, acc: string | undefined) => (LET[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) + 12) % 12;

export function parseChord(t: string): Chord | null {
  const m = t.match(/^([A-G])([#b]?)([^/]*)(?:\/([A-G][#b]?))?$/);
  if (!m || !QOK.test(m[3])) return null;
  const root = pcOf(m[1], m[2]);
  const ivs = quality(m[3]);
  const bass = m[4] ? pcOf(m[4][0], m[4][1]) : null;
  return { name: t, root, ivs, sus: !ivs.includes(3) && !ivs.includes(4), bass };
}

/** Chart header lines that are full of note names but aren't chords. Section labels ("Verse: G C") still count. */
const INFO_LINE = /^\s*(tuning|capo|key|tempo|bpm|time|time signature|difficulty|author|artist|album|strumming|chords used|chords)\s*:/i;

/**
 * Reads the chords out of a pasted chart. Info lines that start with a known label ("Tuning: E A D G B E", "Capo: 2")
 * are skipped, and so is any line where fewer than 3 in 4 words are chords (lyrics). "%" repeats the previous chord.
 */
export function parseChart(text: string): Chord[] {
  const out: Chord[] = [];
  for (const line of text.split(/\n/)) {
    if (INFO_LINE.test(line)) continue;
    const cs: (Chord | '%')[] = [];
    let other = 0;
    for (const t of line.split(/[\s|,]+/)) {
      if (!t || /^\[.*\]$/.test(t) || /^\(?x\d+\)?$/i.test(t) || t === '-') continue;
      if (t === '%') { cs.push('%'); continue; }
      const c = parseChord(t);
      if (c) cs.push(c);
      else other++;
    }
    if (!cs.length || (other && cs.length / (cs.length + other) < 0.75)) continue;
    for (const c of cs) {
      if (c === '%') { if (out.length) out.push(out[out.length - 1]); }
      else out.push(c);
    }
  }
  return out;
}

export function roleOf(iv: number, ch: Chord): Role {
  if (iv === 0) return 'root';
  if (iv === 3 || iv === 4) return 'third';
  if (ch.sus && (iv === 2 || iv === 5)) return 'third';
  if (iv >= 6 && iv <= 8) return 'fifth';
  if (iv >= 9) return 'seventh';
  return 'ext';
}

export function labelOf(iv: number, ch: Chord): string {
  if (iv === 2) return ch.sus ? '2' : '9';
  if (iv === 5) return ch.sus ? '4' : '11';
  if (iv === 8 && !ch.ivs.includes(7)) return '#5';
  if (iv === 9 && ch.ivs.includes(6) && ch.ivs.includes(3)) return 'bb7';
  return DEG[iv];
}

/** The chord tones a practice level shows, keyed by pitch class. */
export function chordTones(ch: Chord | null, level: Level, scale: number[]): Tones {
  const res: Tones = {};
  if (!ch) return res;
  const roles = ROLES[level];
  for (const iv of ch.ivs) {
    const r = roleOf(iv, ch);
    if (roles.includes(r)) res[(ch.root + iv) % 12] = { iv, role: r, label: labelOf(iv, ch) };
  }
  if (level === 3 && !ch.ivs.some((i) => i >= 9)) {
    for (const iv of [10, 11]) {
      const pc = (ch.root + iv) % 12;
      if (scale.includes(pc) && !res[pc]) { res[pc] = { iv, role: 'seventh', label: DEG[iv], implied: true }; break; }
    }
  }
  return res;
}

export type SortedTone = Tone & { pc: number };
export const sortedTones = (t: Tones): SortedTone[] =>
  Object.entries(t).map(([pc, v]) => ({ pc: +pc, ...v })).sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role));

/** Index of the next chord that differs from the current one, so held chords count as one change. */
export function nextChange(chords: Chord[], idx: number): { ch: Chord | null; k: number } {
  const L = chords.length;
  if (!L) return { ch: null, k: 1 };
  const c = chords[idx % L];
  for (let k = 1; k < L; k++) {
    const x = chords[(idx + k) % L];
    if (x.name !== c.name) return { ch: x, k };
  }
  return { ch: chords[(idx + 1) % L], k: 1 };
}
