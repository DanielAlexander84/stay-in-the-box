import type { Chord } from './chords';
import { LET } from './theory';

/**
 * Guitar chord shapes: common open chords plus the movable CAGED forms.
 * Strings run low E to high e. Fret -1 = muted, finger 0 = open string or not played.
 */
export const LH = [40, 45, 50, 55, 59, 64];
export const LSN = ['E', 'A', 'D', 'G', 'B', 'e'];

export type Family = 'maj' | 'm' | '7' | 'm7' | 'maj7' | 'sus4' | 'sus2' | 'dim' | 'm7b5' | 'dim7' | 'aug' | '6' | 'm6' | '9' | '5' | 'add9';
export type Form = 'open' | 'E' | 'A' | 'C' | 'G' | 'D';

export const FAM_SUF: Record<Family, string> = { maj: '', m: 'm', '7': '7', m7: 'm7', maj7: 'maj7', sus4: 'sus4', sus2: 'sus2', dim: 'dim', m7b5: 'm7b5', dim7: 'dim7', aug: 'aug', '6': '6', m6: 'm6', '9': '9', '5': '5', add9: 'add9' };
/** Plainer chord type to borrow shapes from when a type has fewer than three of its own. */
export const FAM_FB: Partial<Record<Family, Family>> = { '9': '7', add9: 'maj', '6': 'maj', m6: 'm', dim7: 'dim' };

/** [form, fret offsets from the base fret, fingers, root string, root offset] */
type Movable = [Exclude<Form, 'open'>, number[], number[], number, number];
export const MOV: Partial<Record<Family, Movable[]>> = {
  maj: [['E', [0, 2, 2, 1, 0, 0], [1, 3, 4, 2, 1, 1], 0, 0], ['A', [-1, 0, 2, 2, 2, 0], [0, 1, 2, 3, 4, 1], 1, 0], ['C', [-1, 3, 2, 0, 1, 0], [0, 4, 3, 1, 2, 1], 1, 3], ['G', [-1, -1, 0, 0, 0, 3], [0, 0, 1, 1, 1, 4], 3, 0], ['D', [-1, -1, 0, 2, 3, 2], [0, 0, 1, 2, 4, 3], 2, 0]],
  m: [['E', [0, 2, 2, 0, 0, 0], [1, 3, 4, 1, 1, 1], 0, 0], ['A', [-1, 0, 2, 2, 1, 0], [0, 1, 3, 4, 2, 1], 1, 0], ['C', [-1, 3, 1, 0, 1, -1], [0, 4, 2, 1, 3, 0], 1, 3], ['G', [3, 1, 0, 0, -1, -1], [4, 2, 1, 1, 0, 0], 0, 3], ['D', [-1, -1, 0, 2, 3, 1], [0, 0, 1, 3, 4, 2], 2, 0]],
  '7': [['E', [0, 2, 0, 1, 0, 0], [1, 3, 1, 2, 1, 1], 0, 0], ['A', [-1, 0, 2, 0, 2, 0], [0, 1, 3, 1, 4, 1], 1, 0], ['C', [-1, 3, 2, 3, 1, -1], [0, 3, 2, 4, 1, 0], 1, 3], ['G', [-1, -1, 0, 0, 0, 1], [0, 0, 1, 1, 1, 2], 3, 0], ['D', [-1, -1, 0, 2, 1, 2], [0, 0, 1, 3, 2, 4], 2, 0]],
  m7: [['E', [0, 2, 0, 0, 0, 0], [1, 3, 1, 1, 1, 1], 0, 0], ['A', [-1, 0, 2, 0, 1, 0], [0, 1, 3, 1, 2, 1], 1, 0], ['C', [-1, 3, 1, 3, 1, -1], [0, 3, 1, 4, 1, 0], 1, 3], ['D', [-1, -1, 0, 2, 1, 1], [0, 0, 1, 3, 2, 2], 2, 0]],
  maj7: [['E', [0, -1, 1, 1, 0, -1], [1, 0, 3, 4, 2, 0], 0, 0], ['A', [-1, 0, 2, 1, 2, 0], [0, 1, 3, 2, 4, 1], 1, 0], ['C', [-1, 3, 2, 0, 0, 0], [0, 3, 2, 1, 1, 1], 1, 3], ['G', [-1, -1, 0, 0, 0, 2], [0, 0, 1, 1, 1, 3], 3, 0], ['D', [-1, -1, 0, 2, 2, 2], [0, 0, 1, 3, 3, 3], 2, 0]],
  sus4: [['E', [0, 2, 2, 2, 0, 0], [1, 2, 3, 4, 1, 1], 0, 0], ['A', [-1, 0, 2, 2, 3, 0], [0, 1, 2, 3, 4, 1], 1, 0], ['D', [-1, -1, 0, 2, 3, 3], [0, 0, 1, 2, 3, 4], 2, 0]],
  sus2: [['A', [-1, 0, 2, 2, 0, 0], [0, 1, 3, 4, 1, 1], 1, 0], ['D', [-1, -1, 0, 2, 3, 0], [0, 0, 1, 3, 4, 1], 2, 0]],
  dim: [['A', [-1, 0, 1, 2, 1, -1], [0, 1, 2, 4, 3, 0], 1, 0], ['D', [-1, -1, 0, 1, 3, 1], [0, 0, 1, 2, 4, 3], 2, 0]],
  m7b5: [['E', [1, -1, 1, 1, 0, -1], [2, 0, 3, 4, 1, 0], 0, 1], ['A', [-1, 0, 1, 0, 1, -1], [0, 1, 2, 1, 3, 0], 1, 0]],
  dim7: [['E', [1, -1, 0, 1, 0, -1], [2, 0, 1, 3, 1, 0], 0, 1], ['D', [-1, -1, 0, 1, 0, 1], [0, 0, 1, 3, 2, 4], 2, 0]],
  aug: [['C', [-1, 3, 2, 1, 1, -1], [0, 4, 3, 1, 2, 0], 1, 3], ['D', [-1, -1, 0, 3, 3, 2], [0, 0, 1, 3, 4, 2], 2, 0]],
  '6': [['A', [-1, 0, 2, 2, 2, 2], [0, 1, 3, 3, 3, 3], 1, 0], ['D', [-1, -1, 0, 2, 0, 2], [0, 0, 1, 3, 1, 4], 2, 0]],
  m6: [['A', [-1, 0, 2, 2, 1, 2], [0, 1, 3, 3, 2, 4], 1, 0], ['D', [-1, -1, 0, 2, 0, 1], [0, 0, 1, 3, 1, 2], 2, 0]],
  '9': [['E', [0, 2, 0, 1, 0, 2], [1, 3, 1, 2, 1, 4], 0, 0], ['C', [-1, 3, 2, 3, 3, 3], [0, 2, 1, 3, 3, 3], 1, 3]],
  '5': [['E', [0, 2, 2, -1, -1, -1], [1, 3, 4, 0, 0, 0], 0, 0], ['A', [-1, 0, 2, 2, -1, -1], [0, 1, 3, 4, 0, 0], 1, 0]],
  add9: [['C', [-1, 3, 2, 0, 3, 0], [0, 3, 2, 1, 4, 1], 1, 3]],
};

/** [root letter, chord type, frets, fingers] */
export const OPENS: [string, Family, number[], number[]][] = [
  ['C', 'maj', [-1, 3, 2, 0, 1, 0], [0, 3, 2, 0, 1, 0]], ['A', 'maj', [-1, 0, 2, 2, 2, 0], [0, 0, 1, 2, 3, 0]], ['G', 'maj', [3, 2, 0, 0, 0, 3], [2, 1, 0, 0, 0, 3]],
  ['E', 'maj', [0, 2, 2, 1, 0, 0], [0, 2, 3, 1, 0, 0]], ['D', 'maj', [-1, -1, 0, 2, 3, 2], [0, 0, 0, 1, 3, 2]], ['F', 'maj', [-1, -1, 3, 2, 1, 1], [0, 0, 3, 2, 1, 1]],
  ['A', 'm', [-1, 0, 2, 2, 1, 0], [0, 0, 2, 3, 1, 0]], ['E', 'm', [0, 2, 2, 0, 0, 0], [0, 2, 3, 0, 0, 0]], ['D', 'm', [-1, -1, 0, 2, 3, 1], [0, 0, 0, 2, 3, 1]],
  ['A', '7', [-1, 0, 2, 0, 2, 0], [0, 0, 2, 0, 3, 0]], ['B', '7', [-1, 2, 1, 2, 0, 2], [0, 2, 1, 3, 0, 4]], ['C', '7', [-1, 3, 2, 3, 1, 0], [0, 3, 2, 4, 1, 0]],
  ['D', '7', [-1, -1, 0, 2, 1, 2], [0, 0, 0, 2, 1, 3]], ['E', '7', [0, 2, 0, 1, 0, 0], [0, 2, 0, 1, 0, 0]], ['G', '7', [3, 2, 0, 0, 0, 1], [3, 2, 0, 0, 0, 1]],
  ['A', 'm7', [-1, 0, 2, 0, 1, 0], [0, 0, 2, 0, 1, 0]], ['E', 'm7', [0, 2, 0, 0, 0, 0], [0, 2, 0, 0, 0, 0]], ['D', 'm7', [-1, -1, 0, 2, 1, 1], [0, 0, 0, 2, 1, 1]],
  ['C', 'maj7', [-1, 3, 2, 0, 0, 0], [0, 3, 2, 0, 0, 0]], ['F', 'maj7', [-1, -1, 3, 2, 1, 0], [0, 0, 3, 2, 1, 0]], ['A', 'maj7', [-1, 0, 2, 1, 2, 0], [0, 0, 2, 1, 3, 0]],
  ['D', 'maj7', [-1, -1, 0, 2, 2, 2], [0, 0, 0, 1, 1, 1]], ['E', 'maj7', [0, 2, 1, 1, 0, 0], [0, 3, 1, 2, 0, 0]], ['G', 'maj7', [3, 2, 0, 0, 0, 2], [3, 2, 0, 0, 0, 1]],
  ['A', 'sus4', [-1, 0, 2, 2, 3, 0], [0, 0, 1, 2, 3, 0]], ['D', 'sus4', [-1, -1, 0, 2, 3, 3], [0, 0, 0, 1, 3, 4]], ['E', 'sus4', [0, 2, 2, 2, 0, 0], [0, 2, 3, 4, 0, 0]],
  ['A', 'sus2', [-1, 0, 2, 2, 0, 0], [0, 0, 1, 2, 0, 0]], ['D', 'sus2', [-1, -1, 0, 2, 3, 0], [0, 0, 0, 1, 3, 0]],
  ['E', '5', [0, 2, 2, -1, -1, -1], [0, 1, 2, 0, 0, 0]], ['A', '5', [-1, 0, 2, 2, -1, -1], [0, 0, 1, 2, 0, 0]], ['D', '5', [-1, -1, 0, 2, 3, -1], [0, 0, 0, 1, 3, 0]],
  ['C', 'add9', [-1, 3, 2, 0, 3, 0], [0, 2, 1, 0, 3, 0]],
];

export interface Barre { finger: number; fret: number; from: number; to: number }
export interface Shape {
  form: Form;
  /** Fret the movable form is built on (0 for open chords). */
  base: number;
  /** Stable id saved per song: "open" or form@base, e.g. "A@5". */
  key: string;
  frets: number[];
  fingers: number[];
  fam: Family;
  /** Borrowed from a plainer chord type. */
  approx: boolean;
  /** Lowest and highest fretted note (0 when nothing is fretted). */
  lo: number;
  hi: number;
  barres: Barre[];
  /** Chord intervals the shape leaves out (a missing 5th doesn't count). */
  missing: number[];
}

export function familyOf(ch: Chord): Family {
  const s = new Set(ch.ivs);
  const h = (i: number) => s.has(i);
  if (s.size === 2 && h(7)) return '5';
  if (h(3) && h(6) && !h(7)) return h(10) ? 'm7b5' : h(9) ? 'dim7' : 'dim';
  if (h(4) && h(8) && !h(7)) return 'aug';
  if (!h(3) && !h(4)) return h(5) ? 'sus4' : h(2) ? 'sus2' : '5';
  if (h(3)) return h(10) ? 'm7' : h(9) ? 'm6' : 'm';
  if (h(11)) return 'maj7';
  if (h(10)) return h(2) ? '9' : '7';
  if (h(9)) return '6';
  if (h(2)) return 'add9';
  return 'maj';
}

/** One finger pressing several strings at the same fret. */
export function barresOf(frets: number[], fingers: number[]): Barre[] {
  const by: Record<string, number[]> = {};
  const r: Barre[] = [];
  frets.forEach((f, s) => {
    const g = fingers[s];
    if (f > 0 && g > 0) (by[g + ':' + f] ??= []).push(s);
  });
  for (const k in by) {
    const ss = by[k];
    if (ss.length > 1) {
      const [g, f] = k.split(':').map(Number);
      r.push({ finger: g, fret: f, from: Math.min(...ss), to: Math.max(...ss) });
    }
  }
  return r;
}

const cache = new Map<string, Shape[]>();

/** Every shape for a chord, open chord first, then up the neck. Shapes with a note outside the chord are dropped. */
export function shapeOptions(ch: Chord): Shape[] {
  const hit = cache.get(ch.name);
  if (hit) return hit;
  const fam = familyOf(ch);
  const want = new Set(ch.ivs.map((i) => (ch.root + i) % 12));
  const out: Shape[] = [];
  const seen = new Set<string>();
  const push = (form: Form, base: number, frets: number[], fingers: number[], fm: Family, approx: boolean) => {
    const pcs = new Set<number>();
    frets.forEach((f, s) => { if (f >= 0) pcs.add((LH[s] + f) % 12); });
    for (const p of pcs) if (!want.has(p)) return;
    const key = form === 'open' ? 'open' : form + '@' + base;
    if (seen.has(key)) return;
    seen.add(key);
    const fr = frets.filter((f) => f > 0);
    const missing = [...want].filter((p) => !pcs.has(p)).map((p) => (p - ch.root + 12) % 12).filter((iv) => iv !== 7 || fm === '5');
    out.push({ form, base, key, frets, fingers, fam: fm, approx, lo: fr.length ? Math.min(...fr) : 0, hi: fr.length ? Math.max(...fr) : 0, barres: barresOf(frets, fingers), missing });
  };
  const add = (fm: Family, approx: boolean) => {
    for (const o of OPENS) if (LET[o[0]] === ch.root && o[1] === fm) push('open', 0, o[2], o[3], fm, approx);
    for (const [f, off, fg, rs, ro] of MOV[fm] ?? []) {
      let b = (((ch.root - LH[rs] - ro) % 12) + 12) % 12;
      // At the nut a shape with a barre would turn into an open chord with different fingers, so those go up an octave.
      if (!b) {
        if (!off.includes(0)) push(f, 0, off.map((o) => (o < 0 ? -1 : o)), fg, fm, approx);
        b = 12;
      }
      push(f, b, off.map((o) => (o < 0 ? -1 : b + o)), fg, fm, approx);
    }
  };
  add(fam, false);
  const fb = FAM_FB[fam];
  if (out.length < 3 && fb) add(fb, true);
  out.sort((a, b) => (a.form === 'open' ? -1 : a.lo) - (b.form === 'open' ? -1 : b.lo));
  cache.set(ch.name, out);
  return out;
}

export interface Box { start: number; span: number }
export type ShapeDefault = 'easy' | 'box';
export type ShapePicks = Record<string, string>;

/** Lower is easier: open chords, then E and A barre shapes low on the neck. */
export const easyScore = (o: Shape) => (o.approx ? 100 : 0) + (o.form === 'open' ? 0 : (o.form === 'E' || o.form === 'A' ? 10 : 20) + o.lo);

/** Lower is closer to the practice box: frets outside the box, open strings count as fret 0. */
export function boxScore(o: Shape, box: Box): number {
  const a = box.start;
  const b = box.start + box.span - 1;
  let d = 0;
  for (const f of o.frets) if (f >= 0) d += f < a ? a - f : f > b ? f - b : 0;
  return (o.approx ? 100 : 0) + d + easyScore(o) / 1000;
}

export function argmin<T>(xs: T[], fn: (x: T) => number): number {
  let bi = 0;
  let bv = Infinity;
  xs.forEach((x, i) => { const v = fn(x); if (v < bv) { bv = v; bi = i; } });
  return bi;
}

export const defaultIndex = (os: Shape[], pref: ShapeDefault, box: Box) =>
  argmin(os, pref === 'box' ? (o) => boxScore(o, box) : easyScore);

/** The user's saved pick for this chord name, else the default. */
export function pickIndex(ch: Chord, os: Shape[], picks: ShapePicks, pref: ShapeDefault, box: Box): number {
  const k = picks[ch.name];
  if (k) {
    const i = os.findIndex((o) => o.key === k);
    if (i >= 0) return i;
  }
  return defaultIndex(os, pref, box);
}

export const shapeName = (o: Shape) => (o.form === 'open' ? 'open chord' : `${o.form} shape, fret ${o.lo}`);

/** Accepts an object or [name, key] pairs (the db format) and drops anything malformed. */
export function cleanShapes(o: unknown): ShapePicks {
  const r: ShapePicks = {};
  const ents: unknown[] = Array.isArray(o) ? o : o && typeof o === 'object' ? Object.entries(o) : [];
  for (const e of ents.slice(0, 120)) {
    if (!Array.isArray(e) || e.length < 2) continue;
    const [k, v] = e;
    if (typeof k === 'string' && k && k.length <= 24 && typeof v === 'string' && /^(open|[CAGED]@\d{1,2})$/.test(v)) r[k] = v;
  }
  return r;
}

/** Chord names like "D/F#" make poor database field names, so picks are stored as pairs. */
export const shapePairs = (o: unknown) => Object.entries(cleanShapes(o));
