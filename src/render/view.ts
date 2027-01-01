import { chordTones, type Chord, type Tone, type Tones } from '../music/chords';
import type { ScaleView } from '../music/scales';
import { spell, type KeyCtx } from '../music/theory';
import type { State } from '../state';

/** Everything a render function needs, computed once per redraw. */
export interface View {
  S: State;
  chords: Chord[];
  cur: Chord | null;
  next: Chord | null;
  key: KeyCtx;
  scale: number[];
  playing: boolean;
  beat: number;
}

/** Root colours by job (also used for piano keys and chord diagrams). */
export const RC = { root: '#efe7da', third: '#ff2e7e', fifth: '#23b9cf', seventh: '#f2a93b', ext: '#9b7cf6' } as const;
/** Text colour that reads on each role colour. */
export const RT = { root: '#1a1214', third: '#ffffff', fifth: '#04262b', seventh: '#2a1800', ext: '#ffffff' } as const;

export const tonesOf = (v: View, ch: Chord | null): Tones => chordTones(ch, v.S.level, v.scale);

/** Label for a chord tone: interval, or note name. */
export const toneLabel = (v: View, pc: number, t: Tone) =>
  v.S.labels === 'note' ? spell((pc - t.iv + 12) % 12, t.iv, t.label, v.key) : t.label;
export const dotLabel = (v: View, pc: number, t: Tone) => (v.S.labels === 'none' ? '' : toneLabel(v, pc, t));

export const scaleView = (v: View): ScaleView => ({
  key: v.key,
  root: v.S.scRoot === 'chord' && v.cur ? v.cur.root : v.S.tonic,
  sc: v.S.sc,
});
