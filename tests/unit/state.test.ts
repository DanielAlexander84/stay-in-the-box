import { describe, expect, it } from 'vitest';
import { defaultPractice, newSession, record } from '../../src/cards';
import { applyPrefs, boardOf, cleanSong, defaultState, loadState, prefsBody, saveState, songDoc, songId, STORAGE_KEY } from '../../src/state';

const memStore = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('loadState', () => {
  it('returns defaults with nothing stored', () => expect(loadState(memStore())).toEqual(defaultState()));
  it('returns defaults when storage is broken', () => expect(loadState(memStore({ [STORAGE_KEY]: '{oops' }))).toEqual(defaultState()));
  it('works without storage at all', () => expect(loadState(null).chordsText).toBe('G C'));
  it('clamps and sanitises stored values', () => {
    const S = loadState(memStore({ [STORAGE_KEY]: JSON.stringify({ tonic: 40, mode: 'phrygian', span: 9, level: 0, labels: 'x', bpm: 5, shapes: { C: 'bad', G: 'E@3' }, kmode: 'z', sc: 'no' }) }));
    expect(S).toMatchObject({ tonic: 11, mode: 'major', span: 6, level: 1, labels: 'deg', bpm: 30, shapes: { G: 'E@3' }, kmode: 'hands', sc: { maj: true, min: true, full: false } });
  });
  it('falls back to a fresh deck and no session when card data is broken', () => {
    const S = loadState(memStore({ [STORAGE_KEY]: JSON.stringify({ practice: 'x', session: { card: 'nope', base: 0, since: null } }) }));
    expect(S.practice).toEqual(defaultPractice());
    expect(S.session).toBeNull();
  });
  it('loads data saved before cards existed', () => {
    const S = loadState(memStore({ [STORAGE_KEY]: JSON.stringify({ chordsText: 'Em Am', songs: [{ id: 'a', name: 'A', chords: 'G' }] }) }));
    expect(S.chordsText).toBe('Em Am');
    expect(S.songs).toHaveLength(1);
    expect(S.practice).toEqual(defaultPractice());
  });
  it('round-trips through saveState', () => {
    const st = memStore(), S = defaultState();
    S.chordsText = 'Am F C G';
    S.shapes = { F: 'open' };
    S.songs = [cleanSong('x', { name: 'X', chords: 'G' })];
    S.practice = record(S.practice, 'e7-f', 'g', 64);
    S.session = newSession('e7-f', Date.now() - 1000);
    saveState(st, S);
    expect(loadState(st)).toEqual({ ...S });
  });
});

describe('applyPrefs', () => {
  it('keeps scale toggles when the update has none', () => {
    const S = defaultState();
    S.sc = { maj: false, min: false, full: true };
    applyPrefs(S, { bpm: 90 });
    expect(S.sc).toEqual({ maj: false, min: false, full: true });
    expect(S.bpm).toBe(90);
  });
  it('accepts shape picks as db pairs', () => {
    const S = defaultState();
    applyPrefs(S, { shapes: [['D/F#', 'open']] });
    expect(S.shapes).toEqual({ 'D/F#': 'open' });
  });
});

describe('prefsBody', () => {
  it('stores shape picks as pairs and leaves songs out', () => {
    const S = defaultState();
    S.shapes = { 'D/F#': 'A@5' };
    const b = prefsBody(S);
    expect(b.shapes).toEqual([['D/F#', 'A@5']]);
    expect(b).not.toHaveProperty('songs');
    expect(b).not.toHaveProperty('idx');
    expect(b).not.toHaveProperty('practice');
    expect(b).not.toHaveProperty('session');
  });
});

describe('songs', () => {
  it('cleanSong fills gaps and clamps', () => {
    expect(cleanSong('id1', { tonic: 99, mode: 'nope', bpm: null, notes: 'n'.repeat(300) })).toMatchObject({ name: 'id1', tonic: 11, mode: 'major', bpm: null, notes: 'n'.repeat(200), shapes: {} });
  });
  it('songDoc stores pairs and a timestamp, without the id', () => {
    const d = songDoc(cleanSong('a', { name: 'A', shapes: { C: 'open' } }));
    expect(d.shapes).toEqual([['C', 'open']]);
    expect(d).not.toHaveProperty('id');
    expect(typeof d.updated).toBe('number');
  });
  it('songId makes a url-safe slug', () => {
    expect(songId('I Sat by the Ocean!')).toBe('i-sat-by-the-ocean');
    expect(songId('???')).toMatch(/^song-\d+$/);
  });
});

it('boardOf copies only what a card borrows', () => {
  const S = defaultState(), b = boardOf(S);
  expect(b).toMatchObject({ chordsText: 'G C', bpm: 70, start: 2 });
  expect(b).not.toHaveProperty('songs');
  expect(b).not.toHaveProperty('practice');
});
