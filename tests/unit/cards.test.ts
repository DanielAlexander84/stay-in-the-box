import { describe, expect, it } from 'vitest';
import * as C from '../../src/cards';
import { parseChart } from '../../src/music/chords';
import { shapeOptions } from '../../src/music/shapes';
import { OPEN } from '../../src/music/theory';
import { boxesHtml, boxMoves, boxOf, cardShapes, cardShapesHtml, homeHtml, runBarHtml } from '../../src/render/practice';
import { chord } from './helpers';

const fresh = C.defaultPractice;
const ids = (p: C.Practice) => [...p.active, ...p.queue, ...p.retired].sort();
const ALL = C.DECK.map((c) => c.id).sort();
const play = (p: C.Practice, id: string, marks: string, bpm = 60) => [...marks].reduce((q, m) => C.record(q, id, m as C.Mark, bpm), p);

describe('the deck', () => {
  it('has unique ids', () => expect(new Set(ALL).size).toBe(C.DECK.length));
  it('starts with E7 to F and the E and A forms in play', () => expect(fresh().active).toEqual(['e7-f', 'e-a-speed']));

  it.each(C.DECK.map((c) => [c.id, c] as const))('%s: every chord parses and the box fits the neck', (_, c) => {
    expect(parseChart(c.chords).map((x) => x.name)).toEqual(c.chords.split(' '));
    expect(c.start).toBeGreaterThanOrEqual(0);
    expect(c.start + c.span - 1).toBeLessThanOrEqual(15);
    expect(c.span).toBeGreaterThanOrEqual(4);
    expect(c.span).toBeLessThanOrEqual(6);
  });
  it.each(C.DECK.flatMap((c) => c.show.map(([n, k]) => [c.id, n, k] as const)))('%s: %s has the shape %s', (id, n, k) => {
    expect(shapeOptions(chord(n)).map((o) => o.key)).toContain(k);
    expect(C.cardById(id)!.chords.split(' ')).toContain(n);
  });
  it.each(C.DECK.map((c) => [c.id, c] as const))('%s: text has no em-dashes and says what wins', (_, c) => {
    expect(c.title + c.todo + c.win).not.toMatch(/[—–]/);
    expect(c.win.length).toBeGreaterThan(5);
  });

  // The frets written in the card texts have to match the shapes.
  const frets = (n: string, k: string) => shapeOptions(chord(n)).find((o) => o.key === k)!.frets;
  it('matches the frets named in the texts', () => {
    expect(frets('G', 'D@5').slice(3)).toEqual([7, 8, 7]);
    expect(frets('G', 'C@7')).toEqual([-1, 10, 9, 7, 8, 7]);
    expect(frets('G', 'G@12')).toEqual([-1, -1, 12, 12, 12, 15]);
    expect(frets('G', 'A@10')).toEqual([-1, 10, 12, 12, 12, 10]);
    expect(frets('G', 'E@3')).toEqual([3, 5, 5, 4, 3, 3]);
    expect(frets('C', 'A@3')).toEqual([-1, 3, 5, 5, 5, 3]);
    expect(frets('F', 'E@1')).toEqual([1, 3, 3, 2, 1, 1]);
  });
  // What a player sees, written out by hand: fingers low E to high e, 0 = not pressed.
  it.each([
    ['e7-f', ['0 2 0 1 0 0 | 0 2 0 1 0 0', '1 3 3 2 1 1 | 1 3 4 2 1 1']],
    ['e-a-speed', ['3 5 5 4 3 3 | 1 3 4 2 1 1', 'x 3 5 5 5 3 | 0 1 2 3 4 1']],
    ['triad', ['3 5 5 4 3 3 | 1 3 4 2 1 1', 'x x 5 7 8 7 | 0 0 1 2 4 3', 'x 10 12 12 12 10 | 0 1 2 3 4 1']],
    ['landing', []],
    ['c-form', ['x x x 7 8 7 | 0 0 0 1 2 1', 'x 10 9 7 8 7 | 0 4 3 1 2 1']],
    ['g-form', ['x x 12 12 12 x | 0 0 1 1 1 0', 'x x 12 12 12 15 | 0 0 1 1 1 4']],
    ['tour', ['3 5 5 4 3 3 | 1 3 4 2 1 1', 'x x 5 7 8 7 | 0 0 1 2 4 3', 'x 10 9 7 8 7 | 0 4 3 1 2 1', 'x 10 12 12 12 10 | 0 1 2 3 4 1', 'x x 12 12 12 15 | 0 0 1 1 1 4']],
  ])('%s: shows these frets and fingers', (id, want) => {
    expect(cardShapes(C.cardById(id)!).map(({ o }) => `${o.frets.map((f) => (f < 0 ? 'x' : f)).join(' ')} | ${o.fingers.join(' ')}`)).toEqual(want);
  });
  it('cards that say hold and add keep the fingers already down', () => {
    for (const id of ['c-form', 'g-form']) {
      const [a, b] = cardShapes(C.cardById(id)!).map((x) => x.o);
      a.frets.forEach((f, s) => { if (f >= 0) expect([b.frets[s], b.fingers[s]]).toEqual([f, a.fingers[s]]); });
    }
  });
  it('the box holds every shape, or starts on the first one and can follow the rest', () => {
    for (const c of C.DECK) {
      const inside = (o: { frets: number[] }, b: { start: number; span: number }) => o.frets.every((f) => f < 0 || (f >= b.start && f < b.start + b.span));
      const os = cardShapes(c).map((x) => x.o);
      if (boxMoves(c)) for (const o of os) { expect(inside(o, boxOf(o))).toBe(true); expect(boxOf(o).start + boxOf(o).span - 1).toBeLessThanOrEqual(15); }
      if (os[0]) expect(inside(os[0], c)).toBe(true);
      expect(boxMoves(c)).toBe(!os.every((o) => inside(o, c)));
      expect(cardShapesHtml(c, c).includes('data-box')).toBe(boxMoves(c));
      expect(cardShapesHtml(c)).not.toContain('data-box');
    }
    expect(C.DECK.filter(boxMoves).map((c) => c.id)).toEqual(['triad', 'tour']);
  });
  it('the landing card shows only the 3rds', () => expect(C.cardById('landing')).toMatchObject({ level: 1, chords: 'G C' }));
  it('tempo steps in the texts match the + button', () => { for (const c of C.DECK) expect(c.win).not.toMatch(/add (?!5 )\d+ bpm/); });
  it('has B and E inside the box of the landing card', () => {
    const c = C.cardById('landing')!;
    const inBox = new Set(OPEN.flatMap((o) => Array.from({ length: c.span }, (_, i) => (o + c.start + i) % 12)));
    expect(inBox.has(11) && inBox.has(4)).toBe(true);
  });
});

describe('boxes', () => {
  it('got it and not yet both fill a box', () => {
    const p = play(fresh(), 'e7-f', 'gn');
    expect(C.progressOf(p, 'e7-f').marks).toBe('gn');
    expect(C.roundDone(p, 'e7-f')).toBe(false);
    expect(C.roundDone(play(p, 'e7-f', 'g'), 'e7-f')).toBe(true);
  });
  it('never fills more than three', () => expect(C.progressOf(play(fresh(), 'e7-f', 'ggggg'), 'e7-f').marks).toBe('ggg'));
  it('leaves the original untouched', () => { const p = fresh(); play(p, 'e7-f', 'g'); expect(p).toEqual(fresh()); });
  it('ignores unknown cards', () => { const p = fresh(); expect(C.record(p, 'nope', 'g', 60)).toBe(p); });
  it('remembers the tempo for tempo cards only', () => {
    expect(C.cardBpm(C.cardById('e7-f')!, play(fresh(), 'e7-f', 'g', 68))).toBe(68);
    expect(C.cardBpm(C.cardById('triad')!, play(fresh(), 'triad', 'g', 120))).toBe(60);
  });
  it('repeat empties the boxes but keeps the tempo', () => {
    const p = C.repeat(play(fresh(), 'e7-f', 'ggg', 72), 'e7-f');
    expect(C.progressOf(p, 'e7-f')).toEqual({ marks: '', bpm: 72 });
    expect(p.active).toContain('e7-f');
  });
});

describe('moving cards', () => {
  it('retire brings in the next queued card at the same spot', () => {
    const p = C.retire(play(fresh(), 'e7-f', 'ggg'), 'e7-f');
    expect(p.active).toEqual(['triad', 'e-a-speed']);
    expect(p.retired).toEqual(['e7-f']);
    expect(ids(p)).toEqual(ALL);
  });
  it('retire ignores cards that are not in play', () => { const p = fresh(); expect(C.retire(p, 'tour')).toBe(p); });
  it('the whole deck can be retired, then restarted with its tempos', () => {
    let p = play(fresh(), 'e7-f', 'ggg', 80);
    for (let i = 0; i < C.DECK.length; i++) p = C.retire(p, p.active[0]);
    expect(p).toMatchObject({ active: [], queue: [] });
    expect(ids(p)).toEqual(ALL);
    const r = C.restart(p);
    expect(r.active).toEqual(fresh().active);
    expect(C.progressOf(r, 'e7-f')).toEqual({ marks: '', bpm: 80 });
  });
  it('swap switches the two active cards', () => {
    expect(C.swap(fresh()).active).toEqual(['e-a-speed', 'e7-f']);
    expect(C.swap({ ...fresh(), active: ['tour'] }).active).toEqual(['tour']);
  });
  it('touch always moves the version forward, even with a slow clock', () => {
    expect(C.touch({ ...fresh(), updated: 10 }, 500).updated).toBe(500);
    expect(C.touch({ ...fresh(), updated: 900 }, 500).updated).toBe(901);
  });
});

describe('cleanPractice', () => {
  it.each([null, undefined, 'x', 7, [], {}])('turns %j into a usable deck', (v) => {
    const p = C.cleanPractice(v);
    expect(ids(p)).toEqual(ALL);
    expect(p.active).toHaveLength(2);
  });
  it('drops unknown and repeated ids, and puts missing cards back in the queue', () => {
    const p = C.cleanPractice({ active: ['tour', 'tour', 'hacked', 'triad', 'landing'], queue: ['tour'], retired: ['e7-f', 3], updated: 5 });
    expect(p.active).toEqual(['tour', 'triad']);
    expect(p.retired).toEqual(['e7-f']);
    expect(ids(p)).toEqual(ALL);
  });
  it('cleans marks and tempo', () => {
    const p = C.cleanPractice({ progress: { 'e7-f': { marks: 'gxng<b>n', bpm: 9999 }, triad: { marks: 4, bpm: 'fast' }, nope: { marks: 'g' }, tour: null } });
    expect(p.progress).toEqual({ 'e7-f': { marks: 'gng', bpm: 240 }, triad: { marks: '', bpm: null } });
  });
  it('treats a bad version as never touched', () => { for (const updated of ['x', -4, NaN, undefined]) expect(C.cleanPractice({ updated }).updated).toBe(0); });
  it('round-trips through the db form', () => {
    const p = C.touch(C.retire(play(fresh(), 'e7-f', 'gng', 64), 'e7-f'), 1000);
    expect(C.cleanPractice(JSON.parse(JSON.stringify(C.practiceDoc(p))))).toEqual(p);
  });
});

describe('timer', () => {
  const s = C.newSession('e7-f', 1000);
  it('counts down from 5:00 and stops at 0:00', () => {
    expect(C.clockText(s, 1000)).toBe('5:00');
    expect(C.clockText(s, 1000 + 61_000)).toBe('3:59');
    expect(C.clockText(s, 1000 + C.CARD_MS - 1)).toBe('0:01');
    expect(C.timeUp(s, 1000 + C.CARD_MS - 1)).toBe(false);
    expect(C.timeUp(s, 1000 + C.CARD_MS)).toBe(true);
    expect(C.clockText(s, 1000 + C.CARD_MS * 2)).toBe('0:00');
  });
  it('stands still while paused', () => {
    const p = C.pause(s, 31_000);
    expect(C.clockText(p, 999_999)).toBe('4:30');
    expect(C.clockText(C.resume(p, 50_000), 60_000)).toBe('4:20');
    expect(C.resume(s, 99_999)).toBe(s);
  });
  it('never runs backwards when the clock changes', () => expect(C.elapsed(s, 0)).toBe(0));
  it('keeps a recent session and drops broken or stale ones', () => {
    const now = 1e12;
    expect(C.cleanSession({ card: 'triad', base: 500, since: now - 1000 }, now)).toEqual({ card: 'triad', base: 500, since: now - 1000 });
    expect(C.cleanSession({ card: 'triad', base: 500, since: null }, now)).toEqual({ card: 'triad', base: 500, since: null });
    for (const bad of [null, 'x', { card: 'nope', base: 0, since: null }, { card: 'triad', base: -1, since: null }, { card: 'triad', base: NaN, since: null }, { card: 'triad', base: 0 }, { card: 'triad', base: 0, since: now + 9 }, { card: 'triad', base: 0, since: now - C.STALE_MS - 1 }]) {
      expect(C.cleanSession(bad, now)).toBeNull();
    }
  });
});

describe('card screens', () => {
  it('describes the boxes in words, not only colour', () => {
    expect(boxesHtml('gn')).toContain('aria-label="Sessions: got it, not yet, open"');
    expect(boxesHtml('gn').match(/<i /g)).toHaveLength(3);
  });
  it('draws one diagram per shape', () => {
    for (const c of C.DECK) expect((cardShapesHtml(c).match(/<figure>/g) ?? []).length).toBe(c.show.length);
  });
  it('offers Start until the boxes are full, then retire or repeat', () => {
    expect(homeHtml(fresh())).toContain('data-a="start"');
    const full = homeHtml(play(fresh(), 'e7-f', 'ggg'));
    expect(full).not.toContain('data-a="start"');
    expect(full).toContain('data-a="retire"');
    expect(full).toContain('data-a="repeat"');
    expect(full).toContain('&quot;The little triad&quot; comes in'.replace(/&quot;/g, '"'));
  });
  it('shows the remembered tempo', () => expect(homeHtml(play(fresh(), 'e7-f', 'g', 64))).toContain('at 64 bpm'));
  it('shows undo only with a message', () => {
    expect(homeHtml(fresh(), 'That counts.', true)).toContain('data-a="undo"');
    expect(homeHtml(fresh(), '', true)).not.toContain('data-a="undo"');
    expect(homeHtml(fresh(), '<b>')).toContain('&lt;b&gt;');
  });
  it('handles one card left and an empty deck', () => {
    expect(homeHtml({ ...fresh(), active: ['tour'], queue: [] })).not.toContain('data-a="swap"');
    expect(homeHtml({ ...fresh(), active: [], queue: [], retired: ALL })).toContain('data-a="restart"');
  });
  it('the run bar offers the right buttons for each moment', () => {
    const c = C.DECK[0], acts = (m: Parameters<typeof runBarHtml>[1]) => [...runBarHtml(c, m, '1:00').matchAll(/data-a="(\w+)"/g)].map((x) => x[1]);
    expect(acts('playing')).toEqual(['pause', 'finish']);
    expect(acts('paused')).toEqual(['pause', 'finish']);
    expect(acts('ask')).toEqual(['got', 'notyet', 'keep', 'drop']);
    expect(acts('up')).toEqual(['got', 'notyet', 'drop']);
  });
});
