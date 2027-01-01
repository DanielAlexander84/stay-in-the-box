import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultState, MIGRATED_KEY, type State } from '../../src/state';
import { defaultPractice, inSync, noteChange, record, touch } from '../../src/cards';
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

describe('card saves that fail', () => {
  const flaky = (fails: number) => {
    const f = fakeDb({ practice: { updated: 100 } }), doc = f.db.doc;
    const set = vi.fn(async (d: Record<string, unknown>) => { if (set.mock.calls.length <= fails) throw new Error('offline'); await doc('prefs/practice').set(d); });
    f.db.doc = (p) => (p === 'prefs/practice' ? { ...doc(p), set } : doc(p));
    return { f, set };
  };
  const start = async (fails: number) => {
    const { f, set } = flaky(fails), S = defaultState(), { hooks, modes } = setup(f, S);
    const sync = new Sync(hooks, 5, 50, [10, 10]);
    await sync.start();
    await flush(); await flush();
    const was = S.practice;
    S.practice = played(500);
    S.unsynced = noteChange(S.unsynced, was.updated, 500, { t: 'record', id: 'e7-f', m: 'n', bpm: 60, from: 400, at: 500 });
    sync.savePractice();
    return { f, set, S, sync, modes };
  };
  const played = (n: number) => touch(record(defaultPractice(), 'e7-f', 'n', 60), n);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it('tries again, then says all is well', async () => {
    const { f, set, S, modes } = await start(1);
    await flush();
    expect(modes.at(-1)).toBe('err');
    expect(S.unsynced.ops).toHaveLength(1);
    await wait(40);
    expect(set).toHaveBeenCalledTimes(2);
    expect(f.getPractice()).toMatchObject({ updated: 500 });
    expect(modes.at(-1)).toBe('ok');
    expect(S.unsynced).toEqual(inSync());
  });
  it('gives up after a few tries, and starts over when asked', async () => {
    const { f, set, sync } = await start(3);
    await wait(80);
    expect(set).toHaveBeenCalledTimes(3);
    sync.retryPractice();
    await wait(20);
    expect(f.getPractice()).toMatchObject({ updated: 500 });
  });
  it('a newer copy from another device during a failed save keeps both results', async () => {
    const { f, S } = await start(1);
    f.pushPractice({ ...defaultPractice(), progress: [{ id: 'e-a-speed', marks: 'gg', bpm: 90 }], updated: 800 });
    await wait(40);
    expect(f.getPractice()).toMatchObject({ progress: expect.arrayContaining([expect.objectContaining({ id: 'e-a-speed', marks: 'gg' }), expect.objectContaining({ id: 'e7-f', marks: 'n' })]) });
    expect(S.unsynced).toEqual(inSync());
  });
  it('says so when only cards cannot sync', async () => {
    const f = fakeDb(), doc = f.db.doc;
    f.db.doc = (p) => (p === 'prefs/practice' ? { ...doc(p), onSnapshot: (_cb, err) => queueMicrotask(() => err?.(new Error('denied'))) } : doc(p));
    const { sync, modes } = setup(f);
    await sync.start();
    await flush(); await flush();
    expect(modes.at(-1)).toBe('cards');
  });
  it('a cached copy is not trusted', async () => {
    const f = fakeDb(), doc = f.db.doc, S = defaultState();
    f.db.doc = (p) => (p === 'prefs/practice' ? { ...doc(p), onSnapshot: (cb) => cb({ exists: true, data: () => ({ active: ['tour'], updated: 900 }), metadata: { fromCache: true } }) } : doc(p));
    const { sync } = setup(f, S);
    await sync.start();
    sync.savePractice();
    await flush();
    expect(S.practice).toEqual(defaultPractice());
    expect(f.writes.filter((w) => w.path === 'prefs/practice')).toEqual([]);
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
