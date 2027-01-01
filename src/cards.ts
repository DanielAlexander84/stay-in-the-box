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
  /** Chord shapes to show, as [chord name, shape key]. A third entry keeps only the first notes to hold, as string numbers from low E = 0. */
  show: [string, string, number[]?][];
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
  { id: 'e7-f', title: 'E7 to F, make it creepy', todo: 'Strum E7, then the full F barre. Play it slow and dark.', win: '8 clean changes in a row. Then add 5 bpm.', tempo: true, show: [['E7', 'open'], ['F', 'E@1']], chords: 'E7 F', tonic: 9, mode: 'minor', bpb: 4, start: 0, span: 5, level: 2, bpm: 60 },
  { ...G, id: 'e-a-speed', title: 'G to C at fret 3', todo: 'E form to A form. Your hand stays at fret 3.', win: '8 clean changes in a row. Then add 5 bpm.', tempo: true, show: [['G', 'E@3'], ['C', 'A@3']], chords: 'G C', start: 2, span: 5, level: 2, bpm: 60 },
  { ...G, id: 'triad', title: 'The little triad', todo: 'Play G three ways: fret 3, then 7 8 7 on the top three strings, then fret 10.', win: 'All three without stopping to think.', tempo: false, show: [['G', 'E@3'], ['G', 'D@5'], ['G', 'A@10']], chords: 'G', start: 3, span: 4, level: 2, bpm: 60 },
  { ...G, id: 'landing', title: 'Land the change', todo: 'Noodle in your box. Land on B when G arrives and on E when C arrives.', win: '4 changes in a row.', tempo: true, show: [], chords: 'G C', start: 2, span: 5, level: 1, bpm: 70 },
  { ...G, id: 'c-form', title: 'Grow it into the C form', todo: 'Hold 7 8 7 on the top three strings. Add fret 9 on the D string, then fret 10 on the A string.', win: 'Every string rings once. No tempo.', tempo: false, show: [['G', 'C@7', [3, 4, 5]], ['G', 'C@7']], chords: 'G', start: 7, span: 4, level: 2, bpm: 60 },
  { ...G, id: 'g-form', title: 'Pinky G', todo: 'Hold 12 12 12 on the D, G and B strings. Add fret 15 on the high e with your pinky.', win: '5 clean ones in a row.', tempo: false, show: [['G', 'G@12', [2, 3, 4]], ['G', 'G@12']], chords: 'G', start: 12, span: 4, level: 2, bpm: 60 },
  { ...G, id: 'tour', title: 'The full tour', todo: 'Play G in all five forms, going up the neck. Then try it with C.', win: 'Up the neck once without losing your place.', tempo: false, show: [['G', 'E@3'], ['G', 'D@5'], ['G', 'C@7'], ['G', 'A@10'], ['G', 'G@12']], chords: 'G C', start: 3, span: 4, level: 2, bpm: 60 },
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
  /** When the newest box was filled, so one session answered in two places counts once. */
  at?: number;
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

const cleanMarks = (v: unknown) => (typeof v === 'string' ? v.replace(/[^gn]/g, '').slice(0, ROUND) : '');
const cleanBpm = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(30, Math.min(240, Math.round(v))) : null);
const isTime = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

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
    const { marks, bpm, at } = r as { marks?: unknown; bpm?: unknown; at?: unknown };
    progress[id as string] = { marks: cleanMarks(marks), bpm: cleanBpm(bpm), ...(isTime(at) ? { at } : {}) };
  }
  const u = Number(d.updated);
  return { active, queue, retired, progress, updated: Number.isFinite(u) && u > 0 ? u : 0 };
}

/** The synced form: progress as a list, so card ids are never database field names. */
export const practiceDoc = (p: Practice): Record<string, unknown> => ({ ...p, progress: Object.entries(p.progress).map(([id, { at, ...r }]) => ({ id, ...r, ...(at === undefined ? {} : { at }) })) });

export const progressOf = (p: Practice, id: string): Progress => p.progress[id] ?? { marks: '', bpm: null };
export const roundDone = (p: Practice, id: string) => progressOf(p, id).marks.length >= ROUND;

/** Marks a copy as the newest version. */
export const touch = (p: Practice, now: number): Practice => ({ ...p, updated: Math.max(now, p.updated + 1) });
const withProgress = (p: Practice, id: string, r: Partial<Progress>): Practice => ({ ...p, progress: { ...p.progress, [id]: { ...progressOf(p, id), ...r } } });

/** When a session was played: from its first to its last second, pauses left out. */
export interface Played { from: number; at: number }
/** Two devices' clocks can differ a little. */
const CLOCK_SLACK = 30_000;
const overlaps = (at: number | undefined, w: Played) => at !== undefined && (at === w.at || (at > w.from + CLOCK_SLACK && at <= w.at + CLOCK_SLACK));
/** Fills the next box and remembers the tempo. A session that overlaps the last filled box was already counted elsewhere, and a retired card has no boxes to fill. */
export function record(p: Practice, id: string, m: Mark, bpm: number, when?: Played): Practice {
  const c = cardById(id);
  if (!c) return p;
  const r = progressOf(p, id), tempo = c.tempo ? bpm : r.bpm;
  if (p.retired.includes(id) || (when && overlaps(r.at, when))) return withProgress(p, id, { bpm: tempo });
  return withProgress(p, id, { marks: (r.marks + m).slice(0, ROUND), bpm: tempo, ...(when ? { at: when.at } : {}) });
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
/** The fretboard set up for a card. Click and pad stay the way the player has them. */
export const boardFor = (c: Card, p: Practice): Omit<Board, 'click' | 'pad'> => ({ chordsText: c.chords, tonic: c.tonic, mode: c.mode, start: c.start, span: c.span, level: c.level, bpm: cardBpm(c, p), bpb: c.bpb, focus: false, idx: 0 });

/* ---------- changes not synced yet ---------- */

/** One change, described so it can be made again on a copy another device has moved on. v is the version it led to. */
export type Change =
  | { t: 'front' | 'retire' | 'repeat'; id: string; v: number }
  | { t: 'record'; id: string; m: Mark; bpm: number; from: number; at: number; v: number }
  /** Takes back the change before it. */
  | { t: 'undo'; id: string; had: string; to: Progress; v: number }
  | { t: 'restart'; v: number };
type DropV<T> = T extends unknown ? Omit<T, 'v'> : never;
export type NewChange = DropV<Change>;

/** What this browser changed since it last agreed with the synced copy. base = the version they agreed on, null = nothing to send. */
export interface Unsynced { base: number | null; ops: Change[] }
export const inSync = (): Unsynced => ({ base: null, ops: [] });
const OPS_MAX = 200;

/** Notes a change that turned version `from` into version `v`. */
export const noteChange = (u: Unsynced, from: number, v: number, c: NewChange): Unsynced =>
  ({ base: u.base ?? from, ops: [...u.ops, { ...c, v } as Change].slice(-OPS_MAX) });

/** The synced copy reached version v: forget the changes it holds. */
export function acknowledge(u: Unsynced, v: number): Unsynced {
  const i = u.ops.findIndex((o) => o.v === v);
  if (i < 0) return u;
  const ops = u.ops.slice(i + 1);
  return ops.length ? { base: v, ops } : inSync();
}

const front = (p: Practice, id: string): Practice => (p.active.includes(id) ? { ...p, active: [id, ...p.active.filter((x) => x !== id)] } : p);
/** Makes one change on another copy, or leaves it alone where the change no longer makes sense. */
function redo(p: Practice, c: Change): Practice {
  if (c.t === 'front') return front(p, c.id);
  if (c.t === 'record') return record(p, c.id, c.m, c.bpm, c);
  if (c.t === 'retire') return retire(p, c.id);
  if (c.t === 'repeat') return roundDone(p, c.id) ? repeat(p, c.id) : p;
  if (c.t === 'undo') return p.active.includes(c.id) && progressOf(p, c.id).marks === c.had ? withProgress(p, c.id, { at: undefined, ...c.to }) : p;
  return p.active.length ? p : restart(p);
}

export interface Merged { practice: Practice; unsynced: Unsynced; /** The merged copy still has to be uploaded. */ save: boolean }
/** Brings this browser's copy and the synced copy together. The newest copy wins, and changes the synced copy hasn't seen are made again on top of it. */
export function reconcile(p: Practice, u: Unsynced, there: Practice, now: number): Merged {
  if (there.updated === p.updated) return { practice: p, unsynced: inSync(), save: false };
  const known = acknowledge(u, there.updated);
  if (known !== u) return { practice: p, unsynced: known, save: true };
  if (there.updated <= (u.base ?? p.updated)) return { practice: p, unsynced: u, save: true };
  // An undone change cancels out before anything is made again.
  const ops: Change[] = [];
  for (const o of u.ops) if (o.t === 'undo' && ops.length) ops.pop(); else ops.push(o);
  const merged = ops.reduce(redo, there), same = JSON.stringify(merged) === JSON.stringify(there);
  if (same && there.updated > p.updated) return { practice: there, unsynced: inSync(), save: false };
  // Newer than both copies, so this browser's other tabs and its storage follow it too.
  const practice = touch({ ...merged, updated: Math.max(there.updated, p.updated) }, now);
  if (same) ops.length = 0;
  return { practice, unsynced: { base: there.updated, ops: ops.map((o, i) => ({ ...o, v: i === ops.length - 1 ? practice.updated : 0 })) }, save: true };
}

/** Rebuilds the list of unsynced changes from untrusted input. */
export function cleanUnsynced(v: unknown): Unsynced {
  const d = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  if (typeof d.base !== 'number' || !(d.base >= 0) || !Array.isArray(d.ops)) return inSync();
  const ops: Change[] = [];
  for (const o of d.ops.slice(-OPS_MAX) as (Record<string, unknown> | null)[]) {
    if (!o || typeof o !== 'object' || typeof o.v !== 'number') continue;
    const n = o.v, t = o.t;
    if (t === 'restart') { ops.push({ t, v: n }); continue; }
    if (typeof o.id !== 'string' || !cardById(o.id)) continue;
    const id = o.id, bpm = cleanBpm(o.bpm);
    if (t === 'front' || t === 'retire' || t === 'repeat') ops.push({ t, id, v: n });
    else if (t === 'record' && (o.m === 'g' || o.m === 'n') && bpm !== null && isTime(o.from) && isTime(o.at)) ops.push({ t, id, m: o.m, bpm, from: o.from, at: o.at, v: n });
    else if (t === 'undo' && o.to && typeof o.to === 'object') {
      const to = o.to as Record<string, unknown>;
      ops.push({ t, id, had: cleanMarks(o.had), to: { marks: cleanMarks(to.marks), bpm: cleanBpm(to.bpm), ...(isTime(to.at) ? { at: to.at } : {}) }, v: n });
    }
  }
  return ops.length ? { base: d.base, ops } : inSync();
}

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
  /** When it was started. Tells sessions apart when two tabs are open. */
  id?: number;
  /** What the player changed while the card runs, so it survives a reload. */
  bpm?: number;
  click?: boolean;
  pad?: boolean;
}
export const newSession = (card: string, now: number): Session => ({ card, base: 0, since: now, id: now });
export const sameSession = (a: Session | null, b: Session | null) => !!a && !!b && a.card === b.card && a.id === b.id;
export const playedFrom = (s: Session, now: number): Played => ({ from: now - elapsed(s, now), at: now });
/** Moves a running session along when the device's clock was set back by ms. */
export const clockMoved = (s: Session, ms: number): Session => (s.since === null ? s : { ...s, since: s.since - ms });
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
  const { card, base, since, id, bpm, click, pad } = v as Record<string, unknown>;
  if (typeof card !== 'string' || !cardById(card) || typeof base !== 'number' || !(base >= 0)) return null;
  if (since !== null && (typeof since !== 'number' || !Number.isFinite(since) || since > now || now - since > STALE_MS)) return null;
  const tempo = cleanBpm(bpm);
  return {
    card, base: Math.min(base, CARD_MS), since: since as number | null,
    ...(isTime(id) ? { id } : {}), ...(tempo !== null ? { bpm: tempo } : {}),
    ...(typeof click === 'boolean' ? { click } : {}), ...(typeof pad === 'boolean' ? { pad } : {}),
  };
}
