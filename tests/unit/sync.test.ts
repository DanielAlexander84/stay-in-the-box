import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState, MIGRATED_KEY, type State } from '../../src/state';
import { defaultPractice, record, touch } from '../../src/cards';
import { Sync, type SyncMode } from '../../src/sync';
import { fakeDb } from './fakeDb';

const flush = () => new Promise((r) => setTimeout(r, 0));
const memStore = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };

function setup(db: ReturnType<typeof fakeDb> | null, S: State = defaultState()) {
  (globalThis as { window?: unknown }).window = db ? { claude: { use: async () => db.db } } : {};
  const modes: SyncMode[] = [];
  const store = memStore();
  const hooks = { state: () => S, store, status: (m: SyncMode) => modes.push(m), songs: vi.fn(), prefs: vi.fn(), practice: vi.fn() };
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

describe('card progress', () => {
  const at = (n: number, marks = 'g') => ({ active: ['e7-f', 'e-a-speed'], queue: [], retired: [], progress: [{ id: 'e7-f', marks, bpm: 64 }], updated: n });
  const played = (n: number) => touch(record(defaultPractice(), 'e7-f', 'n', 60), n);
  const run = async (seed: Parameters<typeof fakeDb>[0], local = defaultPractice()) => {
    const f = fakeDb(seed), S = { ...defaultState(), practice: local }, t = setup(f, S);
    await t.sync.start();
    await flush(); await flush();
    return { ...t, f, S, writes: () => f.writes.filter((w) => w.path === 'prefs/practice') };
  };

  it('takes newer progress from the db', async () => {
    const { S, hooks, writes } = await run({ practice: at(500) }, played(100));
    expect(S.practice.progress['e7-f']).toEqual({ marks: 'g', bpm: 64 });
    expect(hooks.practice).toHaveBeenCalledOnce();
    expect(writes()).toEqual([]);
  });
  it('keeps newer local progress and uploads it once', async () => {
    const { S, hooks, writes } = await run({ practice: at(100) }, played(500));
    expect(S.practice.progress['e7-f'].marks).toBe('n');
    expect(hooks.practice).not.toHaveBeenCalled();
    expect(writes()).toHaveLength(1);
  });
  it('writes nothing for an untouched deck', async () => {
    expect((await run({})).writes()).toEqual([]);
  });
  it('follows another device while the page is open, and ignores older copies', async () => {
    const { f, S } = await run({ practice: at(100) });
    f.pushPractice(at(200, 'gg'));
    expect(S.practice.progress['e7-f'].marks).toBe('gg');
    f.pushPractice(at(150, 'nnn'));
    expect(S.practice.progress['e7-f'].marks).toBe('gg');
  });
  it('saves progress as a list, not as field names', async () => {
    const { f, S, sync } = await run({});
    S.practice = played(300);
    sync.savePractice();
    expect(f.getPractice()).toMatchObject({ progress: [{ id: 'e7-f', marks: 'n', bpm: 60 }], updated: 300 });
  });
  it('does not retry in a loop when saving is refused', async () => {
    const f = fakeDb({ practice: at(100) }), S = { ...defaultState(), practice: played(500) }, doc = f.db.doc;
    const set = vi.fn(async () => { f.pushPractice(at(100)); throw new Error('denied'); });
    f.db.doc = (p) => (p === 'prefs/practice' ? { ...doc(p), set } : doc(p));
    const { sync, modes } = setup(f, S);
    await sync.start();
    await flush(); await flush();
    expect(set).toHaveBeenCalledOnce();
    expect(modes.at(-1)).toBe('err');
  });
});

describe('settings while a card runs', () => {
  it('saves the put-aside fretboard, not the borrowed one', async () => {
    const f = fakeDb({ prefs: { bpm: 99 } }), S = defaultState(), { hooks } = setup(f, S);
    const sync = new Sync({ ...hooks, saved: () => ({ ...S, chordsText: 'Am F', bpm: 101 }) }, 5, 50);
    await sync.start();
    await flush();
    S.chordsText = 'E7 F';
    sync.schedulePrefs();
    await new Promise((r) => setTimeout(r, 20));
    expect(f.getPrefs()).toMatchObject({ chordsText: 'Am F', bpm: 101 });
  });
});
