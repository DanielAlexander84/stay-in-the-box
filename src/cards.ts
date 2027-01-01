import type { Level } from './music/chords';
import type { Mode } from './music/theory';
import type { Board } from './state';

/** Practice cards: the built-in deck, which cards are in play, and the 5-minute timer. Pure logic, no DOM. */

export interface Card {
  id: string;
  title: string;
  /** What to play, in one or two short sentences. */
  todo: string;
  /** What counts as a win. */
  win: string;
  /** False for cards played freely, without the click. */
  tempo: boolean;
  /** Chord shapes to show, as [chord name, shape key]. */
  show: [string, string][];
  chords: string;
  tonic: number;
  mode: Mode;
  start: number;
  span: number;
  level: Level;
  bpm: number;
  bpb: number;
}

const G = { tonic: 7, mode: 'major' as Mode, bpb: 4 };

/** The starter deck, in playing order: the first ACTIVE_MAX cards start active. */
export const DECK: Card[] = [
  { id: 'e7-f', title: 'E7 to F, make it creepy', todo: 'Strum E7, then the full F barre. Play it slow and dark.', win: '8 clean changes in a row. Then add 4 bpm.', tempo: true, show: [['E7', 'open'], ['F', 'E@1']], chords: 'E7 F', tonic: 9, mode: 'minor', bpb: 4, start: 0, span: 5, level: 2, bpm: 60 },
  { ...G, id: 'e-a-speed', title: 'G to C at fret 3', todo: 'E form to A form. Your hand stays at fret 3.', win: '8 clean changes in a row. Then add 4 bpm.', tempo: true, show: [['G', 'E@3'], ['C', 'A@3']], chords: 'G C', start: 2, span: 5, level: 2, bpm: 60 },
  { ...G, id: 'triad', title: 'The little triad', todo: 'Play G three ways: fret 3, then 7 8 7 on the top three strings, then fret 10.', win: 'All three without stopping to think.', tempo: false, show: [['G', 'E@3'], ['G', 'D@5'], ['G', 'A@10']], chords: 'G', start: 5, span: 6, level: 2, bpm: 60 },
  { ...G, id: 'landing', title: 'Land the change', todo: 'Noodle in your box. Land on B when G arrives and on E when C arrives.', win: '4 changes in a row.', tempo: true, show: [], chords: 'G C', start: 2, span: 5, level: 1, bpm: 70 },
  { ...G, id: 'c-form', title: 'Grow it into the C form', todo: 'Hold 7 8 7 on the top three strings. Add fret 9 on the D string, then fret 10 on the A string.', win: 'Every string rings once. No tempo.', tempo: false, show: [['G', 'D@5'], ['G', 'C@7']], chords: 'G', start: 7, span: 4, level: 2, bpm: 60 },
  { ...G, id: 'g-form', title: 'Pinky G', todo: 'Hold 12 12 12 on the D, G and B strings. Add fret 15 on the high e with your pinky.', win: '5 clean ones in a row.', tempo: false, show: [['G', 'A@10'], ['G', 'G@12']], chords: 'G', start: 12, span: 4, level: 2, bpm: 60 },
  { ...G, id: 'tour', title: 'The full tour', todo: 'Play G in all five forms, going up the neck. Then try it with C.', win: 'Up the neck once without losing your place.', tempo: false, show: [['G', 'E@3'], ['G', 'D@5'], ['G', 'C@7'], ['G', 'A@10'], ['G', 'G@12']], chords: 'G C', start: 2, span: 5, level: 2, bpm: 60 },
];
const IDS = DECK.map((c) => c.id);
export const cardById = (id: string): Card | undefined => DECK.find((c) => c.id === id);

export const ACTIVE_MAX = 2;
/** Sessions per round. Each one fills a box. */
export const ROUND = 3;

/** g = got it, n = not yet. Both fill a box. */
export type Mark = 'g' | 'n';
export interface Progress {
  /** One letter per filled box, oldest first. */
  marks: string;
  /** Tempo at the end of the last session, so the card picks up where it stopped. */
  bpm: number | null;
}
export interface Practice {
  /** The cards in play. The first one is the card the app opens on. */
  active: string[];
  queue: string[];
  retired: string[];
  progress: Record<string, Progress>;
  /** When this last changed. The newest copy wins when two devices sync. 0 = never touched. */
  updated: number;
}

export const defaultPractice = (): Practice => ({ active: IDS.slice(0, ACTIVE_MAX), queue: IDS.slice(ACTIVE_MAX), retired: [], progress: {}, updated: 0 });

/** Rebuilds practice data from untrusted input. Every deck card ends up in exactly one list. */
export function cleanPractice(v: unknown): Practice {
  if (!v || typeof v !== 'object') return defaultPractice();
  const d = v as Record<string, unknown>;
  const left = new Set(IDS);
  const take = (x: unknown, max = Infinity) => {
    const out: string[] = [];
    if (Array.isArray(x)) for (const id of x) if (out.length < max && left.delete(id as string)) out.push(id as string);
    return out;
  };
  const active = take(d.active, ACTIVE_MAX), retired = take(d.retired), queue = [...take(d.queue)];
  queue.push(...left);
  while (active.length < ACTIVE_MAX && queue.length) active.push(queue.shift()!);

  const progress: Record<string, Progress> = {};
  const raw = d.progress;
  const ents: [unknown, unknown][] = Array.isArray(raw) ? raw.map((r) => [(r as { id?: unknown } | null)?.id, r]) : raw && typeof raw === 'object' ? Object.entries(raw) : [];
  for (const [id, r] of ents) {
    if (!IDS.includes(id as string) || !r || typeof r !== 'object') continue;
    const { marks, bpm } = r as { marks?: unknown; bpm?: unknown };
    progress[id as string] = {
      marks: typeof marks === 'string' ? marks.replace(/[^gn]/g, '').slice(0, ROUND) : '',
      bpm: typeof bpm === 'number' && Number.isFinite(bpm) ? Math.max(30, Math.min(240, Math.round(bpm))) : null,
    };
  }
  const u = Number(d.updated);
  return { active, queue, retired, progress, updated: Number.isFinite(u) && u > 0 ? u : 0 };
}

/** The synced form: progress as a list, so card ids are never database field names. */
export const practiceDoc = (p: Practice): Record<string, unknown> => ({ ...p, progress: Object.entries(p.progress).map(([id, r]) => ({ id, ...r })) });

export const progressOf = (p: Practice, id: string): Progress => p.progress[id] ?? { marks: '', bpm: null };
export const roundDone = (p: Practice, id: string) => progressOf(p, id).marks.length >= ROUND;

/** Marks a copy as the newest version. */
export const touch = (p: Practice, now: number): Practice => ({ ...p, updated: Math.max(now, p.updated + 1) });
const withProgress = (p: Practice, id: string, r: Partial<Progress>): Practice => ({ ...p, progress: { ...p.progress, [id]: { ...progressOf(p, id), ...r } } });

/** Fills the next box and remembers the tempo. */
export function record(p: Practice, id: string, m: Mark, bpm: number): Practice {
  const c = cardById(id);
  if (!c) return p;
  const r = progressOf(p, id);
  return withProgress(p, id, { marks: (r.marks + m).slice(0, ROUND), bpm: c.tempo ? bpm : r.bpm });
}
/** Empties the boxes for another round. */
export const repeat = (p: Practice, id: string): Practice => withProgress(p, id, { marks: '' });
/** Takes a card out of play. The next queued card takes its place. */
export function retire(p: Practice, id: string): Practice {
  if (!p.active.includes(id)) return p;
  const [next, ...queue] = p.queue;
  const active = p.active.flatMap((x) => (x !== id ? [x] : next ? [next] : []));
  return { ...repeat(p, id), active, queue, retired: [...p.retired, id] };
}
export const swap = (p: Practice): Practice => ({ ...p, active: [...p.active].reverse() });
/** Puts the whole deck back in play. Remembered tempos stay. */
export const restart = (p: Practice): Practice => ({
  ...defaultPractice(),
  progress: Object.fromEntries(Object.entries(p.progress).map(([id, r]) => [id, { ...r, marks: '' }])),
  updated: p.updated,
});

/** The tempo a card starts at: where the last session ended, or the card's own. */
export const cardBpm = (c: Card, p: Practice) => (c.tempo && progressOf(p, c.id).bpm) || c.bpm;
/** The fretboard set up for a card. */
export const boardFor = (c: Card, p: Practice): Board => ({ chordsText: c.chords, tonic: c.tonic, mode: c.mode, start: c.start, span: c.span, level: c.level, bpm: cardBpm(c, p), bpb: c.bpb, focus: false, idx: 0 });

/* ---------- timer ---------- */

export const CARD_MS = 5 * 60_000;
/** A session left open longer than this is dropped when the app opens again. */
export const STALE_MS = 3 * 3_600_000;

/** A card being played. It runs on clock time, so it survives a reload or a sleeping tab. */
export interface Session {
  card: string;
  /** Milliseconds played before the last pause. */
  base: number;
  /** When it last started running, or null while paused. */
  since: number | null;
}
export const newSession = (card: string, now: number): Session => ({ card, base: 0, since: now });
export const elapsed = (s: Session, now: number) => s.base + (s.since === null ? 0 : Math.max(0, now - s.since));
export const pause = (s: Session, now: number): Session => ({ ...s, base: elapsed(s, now), since: null });
export const resume = (s: Session, now: number): Session => (s.since === null ? { ...s, since: now } : s);
export const timeUp = (s: Session, now: number) => elapsed(s, now) >= CARD_MS;
/** Time left as m:ss. */
export function clockText(s: Session, now: number): string {
  const t = Math.ceil(Math.max(0, CARD_MS - elapsed(s, now)) / 1000);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
export function cleanSession(v: unknown, now: number): Session | null {
  if (!v || typeof v !== 'object') return null;
  const { card, base, since } = v as Record<string, unknown>;
  if (typeof card !== 'string' || !cardById(card) || typeof base !== 'number' || !(base >= 0)) return null;
  if (since !== null && (typeof since !== 'number' || !Number.isFinite(since) || since > now || now - since > STALE_MS)) return null;
  return { card, base: Math.min(base, CARD_MS), since: since as number | null };
}
