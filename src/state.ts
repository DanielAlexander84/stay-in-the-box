import { cleanPractice, cleanSession, cleanUnsynced, defaultPractice, inSync, type Practice, type Session, type Unsynced } from './cards';
import type { Level } from './music/chords';
import type { ScaleToggles } from './music/scales';
import { cleanShapes, shapePairs, type ShapeDefault, type ShapePicks } from './music/shapes';
import { isMode, type Mode } from './music/theory';

export type LabelMode = 'deg' | 'note' | 'none';

export interface Song {
  id: string;
  name: string;
  chords: string;
  tonic: number;
  mode: Mode;
  start: number;
  span: number;
  bpb: number;
  bpm: number | null;
  notes: string;
  shapes: ShapePicks;
}

export interface State {
  chordsText: string;
  tonic: number;
  mode: Mode;
  /** First fret of the practice box and its width. */
  start: number;
  span: number;
  level: Level;
  labels: LabelMode;
  showNext: boolean;
  /** Show the whole neck on wide screens. */
  neck: boolean;
  bpm: number;
  /** Beats per chord. */
  bpb: number;
  click: boolean;
  pad: boolean;
  songs: Song[];
  /** Current chord index. */
  idx: number;
  sc: ScaleToggles;
  scRoot: 'key' | 'chord';
  scLab: LabelMode;
  scOpen: boolean;
  /** Pentatonic position 1 to 5, 0 = off. */
  pos: number;
  focus: boolean;
  shapeDef: ShapeDefault;
  /** Chosen chord shape per chord name. */
  shapes: ShapePicks;
  kmode: 'hands' | 'tones';
  sheetOpen: boolean;
  /** Practice cards: which are active, queued and retired, and their boxes. */
  practice: Practice;
  /** Card changes the synced copy doesn't have yet. Kept in this browser only. */
  unsynced: Unsynced;
  /** The card being played right now. Kept in this browser only. */
  session: Session | null;
}

/** The part of the state a practice card borrows while it runs. */
export const BOARD_KEYS = ['chordsText', 'tonic', 'mode', 'start', 'span', 'level', 'bpm', 'bpb', 'focus', 'idx', 'click', 'pad'] as const;
export type Board = Pick<State, (typeof BOARD_KEYS)[number]>;
export const boardOf = (S: State): Board => Object.fromEntries(BOARD_KEYS.map((k) => [k, S[k]])) as unknown as Board;

export const STORAGE_KEY = 'stay-in-the-box-v1';
export const MIGRATED_KEY = 'stay-in-the-box-migrated-v1';

export const defaultState = (): State => ({
  chordsText: 'G C', tonic: 7, mode: 'major', start: 2, span: 5, level: 1, labels: 'deg', showNext: true, neck: true,
  bpm: 70, bpb: 4, click: true, pad: true, songs: [], idx: 0, sc: { maj: true, min: true, full: false }, scRoot: 'key',
  scLab: 'deg', scOpen: false, pos: 0, focus: false, shapeDef: 'easy', shapes: {}, kmode: 'hands', sheetOpen: false,
  practice: defaultPractice(), unsynced: inSync(), session: null,
});

/** Settings that sync between devices. Songs sync separately, one document each. */
export const PREF_KEYS = ['chordsText', 'tonic', 'mode', 'start', 'span', 'level', 'labels', 'showNext', 'neck', 'bpm', 'bpb', 'click', 'pad', 'sc', 'scRoot', 'scLab', 'scOpen', 'pos', 'focus', 'shapeDef', 'shapes', 'kmode', 'sheetOpen'] as const;
export type PrefKey = (typeof PREF_KEYS)[number];

export const clampInt = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};
const oneOf = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
const LABELS = ['deg', 'note', 'none'] as const;

/** Copies known settings from untrusted data (localStorage or the db) into the state, clamping every value. */
export function applyPrefs(S: State, d: Record<string, unknown>): void {
  const raw = S as unknown as Record<string, unknown>;
  const prevSc = S.sc;
  for (const k of PREF_KEYS) if (d[k] !== undefined) raw[k] = d[k];
  const sc = d.sc as Partial<ScaleToggles> | undefined;
  S.sc = sc && typeof sc === 'object' ? { maj: !!sc.maj, min: !!sc.min, full: !!sc.full } : prevSc && typeof prevSc === 'object' ? prevSc : defaultState().sc;
  S.tonic = clampInt(S.tonic, 0, 11, 7);
  if (!isMode(S.mode)) S.mode = 'major';
  S.span = clampInt(S.span, 4, 6, 5);
  S.start = clampInt(S.start, 0, 15, 2);
  S.level = clampInt(S.level, 1, 5, 1) as Level;
  S.bpm = clampInt(S.bpm, 30, 240, 70);
  S.bpb = clampInt(S.bpb, 1, 16, 4);
  S.pos = clampInt(S.pos, 0, 5, 0);
  S.labels = oneOf(S.labels, LABELS, 'deg');
  S.scLab = oneOf(S.scLab, LABELS, 'deg');
  S.scRoot = oneOf(S.scRoot, ['key', 'chord'], 'key');
  S.chordsText = String(S.chordsText || '');
  for (const k of ['showNext', 'neck', 'click', 'pad', 'scOpen', 'focus', 'sheetOpen'] as const) S[k] = !!S[k];
  S.shapeDef = oneOf(S.shapeDef, ['easy', 'box'], 'easy');
  S.kmode = oneOf(S.kmode, ['tones', 'hands'], 'hands');
  S.shapes = cleanShapes(S.shapes);
}

/** The synced settings document. */
export function prefsBody(S: State): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const k of PREF_KEYS) o[k] = k === 'shapes' ? shapePairs(S.shapes) : S[k];
  return o;
}

export function cleanSong(id: string, d: Record<string, unknown>): Song {
  return {
    id,
    name: String(d.name || id).slice(0, 80),
    chords: String(d.chords || ''),
    tonic: clampInt(d.tonic, 0, 11, 7),
    mode: isMode(d.mode) ? d.mode : 'major',
    start: clampInt(d.start, 0, 15, 2),
    span: clampInt(d.span, 4, 6, 5),
    bpb: clampInt(d.bpb, 1, 16, 4),
    bpm: d.bpm == null ? null : clampInt(d.bpm, 30, 240, 70),
    notes: d.notes ? String(d.notes).slice(0, 200) : '',
    shapes: cleanShapes(d.shapes),
  };
}

/** The db form of a song: shape picks as pairs. */
export const songDoc = (s: Song) => {
  const { id: _id, ...body } = s;
  return { ...body, shapes: shapePairs(s.shapes), updated: Date.now() };
};

export function songId(name: string): string {
  const b = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return b || 'song-' + Date.now();
}

type KV = Pick<Storage, 'getItem' | 'setItem'>;

export function loadState(store: KV | null): State {
  const S = defaultState();
  let j: unknown = null;
  try { j = JSON.parse(store?.getItem(STORAGE_KEY) || 'null'); } catch { j = null; }
  if (j && typeof j === 'object') {
    const d = j as Record<string, unknown>;
    applyPrefs(S, d);
    if (Array.isArray(d.songs)) S.songs = d.songs.filter((s) => s && typeof s === 'object').map((s) => cleanSong(String(s.id || songId(String(s.name || ''))), s));
    S.idx = clampInt(d.idx, 0, 10000, 0);
    S.practice = cleanPractice(d.practice);
    S.unsynced = cleanUnsynced(d.unsynced);
    S.session = cleanSession(d.session, Date.now());
  }
  return S;
}

/** The card data another tab of this browser may have saved since. */
export function loadCards(store: KV | null): Pick<State, 'practice' | 'unsynced' | 'session'> | null {
  try {
    const d = JSON.parse(store?.getItem(STORAGE_KEY) || 'null') as Record<string, unknown> | null;
    return d && typeof d === 'object' ? { practice: cleanPractice(d.practice), unsynced: cleanUnsynced(d.unsynced), session: cleanSession(d.session, Date.now()) } : null;
  } catch { return null; }
}

export function saveState(store: KV | null, S: State): void {
  try { store?.setItem(STORAGE_KEY, JSON.stringify(S)); } catch { /* storage full or blocked */ }
}
