import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState, MIGRATED_KEY, type State } from '../../src/state';
import { Sync, type SyncMode } from '../../src/sync';
import { fakeDb } from './fakeDb';

const flush = () => new Promise((r) => setTimeout(r, 0));
const memStore = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };

function setup(db: ReturnType<typeof fakeDb> | null, S: State = defaultState()) {
  (globalThis as { window?: unknown }).window = db ? { claude: { use: async () => db.db } } : {};
  const modes: SyncMode[] = [];
  const store = memStore();
  const hooks = { state: () => S, store, status: (m: SyncMode) => modes.push(m), songs: vi.fn(), prefs: vi.fn() };
  const sync = new Sync(hooks, 5, 50);
  return { S, sync, modes, store, hooks };
}

afterEach(() => { delete (globalThis as { window?: unknown }).window; });

describe('Sync without a db', () => {
  it('stays local and reports it', async () => {
    const { sync, modes } = setup(null);
    await sync.start();
    expect(modes).toEqual(['local']);
    expect(sync.saveSong(defaultState().songs[0]!)).toBe(false);
  });
});

describe('Sync with the db', () => {
  let f: ReturnType<typeof fakeDb>;
  beforeEach(() => { f = fakeDb({ songs: { b: { name: 'Beta', chords: 'G' }, a: { name: 'Alpha', chords: 'C', shapes: [['C', 'A@3']] } }, prefs: { bpm: 99, shapes: [['F', 'open']] } }); });

  it('loads songs sorted by name and settings from the db', async () => {
    const { S, sync, modes, hooks } = setup(f);
    await sync.start();
    await flush();
    expect(modes).toEqual(['loading', 'ok']);
    expect(S.songs.map((s) => s.name)).toEqual(['Alpha', 'Beta']);
    expect(S.songs[0].shapes).toEqual({ C: 'A@3' });
    expect(S.bpm).toBe(99);
    expect(S.shapes).toEqual({ F: 'open' });
    expect(hooks.prefs).toHaveBeenCalledOnce();
  });

  it('writes settings after changes settle, with shapes as pairs', async () => {
    const { S, sync } = setup(f);
    await sync.start();
    await flush();
    S.shapes = { 'D/F#': 'open' };
    sync.schedulePrefs();
    await new Promise((r) => setTimeout(r, 20));
    expect(f.getPrefs()?.shapes).toEqual([['D/F#', 'open']]);
  });

  it('migrates songs saved before sync, once, without overwriting', async () => {
    const S = defaultState();
    S.songs = [{ ...S.songs[0], id: 'x', name: 'Alpha', chords: 'LOCAL', tonic: 0, mode: 'major', start: 2, span: 5, bpb: 4, bpm: 70, notes: '', shapes: {} },
      { id: 'y', name: 'Gamma', chords: 'Em', tonic: 4, mode: 'minor', start: 2, span: 5, bpb: 4, bpm: 70, notes: '', shapes: {} }];
    const { sync, store } = setup(f, S);
    await sync.start();
    await flush(); await flush();
    expect(f.songs.get('gamma')).toMatchObject({ name: 'Gamma' });
    expect(f.songs.get('alpha')).toBeUndefined();
    expect(f.songs.get('a')).toMatchObject({ chords: 'C' });
    expect(store.getItem(MIGRATED_KEY)).toBe('1');
  });

  it('creates the settings doc when there is none', async () => {
    const g = fakeDb();
    const { sync } = setup(g);
    await sync.start();
    await flush(); await flush();
    expect(g.getPrefs()).toMatchObject({ chordsText: 'G C' });
  });
});
