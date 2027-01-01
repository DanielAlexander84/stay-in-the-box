import type { Db, DocSnap, QuerySnap } from '../../src/sync';

type Data = Record<string, unknown>;

/** In-memory stand-in for the claude.ai artifact db, used by unit and e2e tests. Never touches real data. */
export function fakeDb(seed: { songs?: Record<string, Data>; prefs?: Data; practice?: Data } = {}) {
  const songs = new Map(Object.entries(seed.songs ?? {}));
  let prefs: Data | undefined = seed.prefs;
  let practice: Data | undefined = seed.practice;
  const practiceListeners: ((s: DocSnap) => void)[] = [];
  const emitPractice = () => practiceListeners.forEach((cb) => cb({ exists: !!practice, data: () => practice, metadata: { fromCache: false } }));
  const songListeners: ((s: QuerySnap) => void)[] = [];
  const writes: { path: string; data: Data | null }[] = [];
  const emitSongs = () => {
    const snap: QuerySnap = { docs: [...songs].map(([id, d]) => ({ id, data: () => d })), metadata: { fromCache: false } };
    songListeners.forEach((f) => f(snap));
  };
  const db: Db = {
    collection: () => ({
      doc: (id: string) => ({
        set: async (d: Data) => { songs.set(id, d); writes.push({ path: 'songs/' + id, data: d }); emitSongs(); },
        delete: async () => { songs.delete(id); writes.push({ path: 'songs/' + id, data: null }); emitSongs(); },
        onSnapshot: () => undefined,
      }),
      onSnapshot: (cb: (s: QuerySnap) => void) => { songListeners.push(cb); queueMicrotask(emitSongs); },
    }),
    doc: (path: string) => (path === 'prefs/practice' ? {
      set: async (d: Data) => { practice = d; writes.push({ path, data: d }); emitPractice(); },
      delete: async () => { practice = undefined; },
      onSnapshot: (cb: (s: DocSnap) => void) => { practiceListeners.push(cb); queueMicrotask(emitPractice); },
    } : {
      set: async (d: Data) => { prefs = d; writes.push({ path: 'prefs/main', data: d }); },
      delete: async () => { prefs = undefined; },
      onSnapshot: (cb: (s: DocSnap) => void) => {
        queueMicrotask(() => cb({ exists: !!prefs, data: () => prefs, metadata: { fromCache: false } }));
      },
    }),
  };
  return { db, songs, writes, getPrefs: () => prefs, getPractice: () => practice, pushPractice: (d: Data) => { practice = d; emitPractice(); } };
}
