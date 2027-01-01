import { describe, expect, it } from 'vitest';
import * as C from '../../src/cards';

/** A device: its copy of the cards, and what it changed since the last sync. */
const device = (p = C.defaultPractice()) => {
  const d = {
    p, u: C.inSync(),
    do(next: (p: C.Practice) => C.Practice, c: C.NewChange, now: number) {
      const was = d.p;
      d.p = C.touch(next(was), now);
      d.u = C.noteChange(d.u, was.updated, d.p.updated, c);
      return was;
    },
    swap: (now: number) => d.do(C.swap, { t: 'front', id: d.p.active[1] }, now),
    play: (id: string, m: C.Mark, bpm: number, at: number, from = at - 1000) => d.do((q) => C.record(q, id, m, bpm, { from, at }), { t: 'record', id, m, bpm, from, at }, at),
    undo: (was: C.Practice, id: string, now: number) => d.do(() => was, { t: 'undo', id, had: C.progressOf(d.p, id).marks, to: C.progressOf(was, id) }, now),
    meet(there: C.Practice, now = 1e6) { const m = C.reconcile(d.p, d.u, there, now); d.p = m.practice; d.u = m.unsynced; return m; },
  };
  return d;
};
const at = (updated: number, o: Partial<C.Practice> = {}): C.Practice => C.cleanPractice({ ...C.defaultPractice(), ...o, updated });
const account = at(5000, { active: ['landing', 'c-form'], retired: ['e7-f', 'triad'], progress: { landing: { marks: 'gg', bpm: 96 } } });
/** The cards without the version number. */
const cards = ({ updated: _v, ...p }: C.Practice) => p;
const marks = (p: C.Practice, id: string) => C.progressOf(p, id).marks;

describe('reconcile', () => {
  it('takes a newer copy when nothing changed here', () => {
    const d = device();
    expect(d.meet(account)).toMatchObject({ practice: account, save: false });
  });
  it('an early swap never wipes the account', () => {
    const d = device();
    d.swap(900_000); // much newer than the account, but made on an empty copy
    const m = d.meet(account);
    expect(cards(m.practice)).toEqual(cards(account)); // that card isn't in play there, so there is nothing to swap
    expect(m.practice.updated).toBeGreaterThan(900_000); // or the copy in this browser's storage would look newer
    expect(m.save).toBe(true);
  });
  it('an early swap of a card that is in play is kept', () => {
    const d = device(at(100)), there = at(5000, { progress: { 'e7-f': { marks: 'g', bpm: 70 } } });
    d.swap(900_000);
    const m = d.meet(there);
    expect(m.practice.active).toEqual(['e-a-speed', 'e7-f']);
    expect(marks(m.practice, 'e7-f')).toBe('g');
    expect(m.save).toBe(true);
    expect(m.practice.updated).toBeGreaterThan(there.updated);
  });
  it('a session played before sync connected is added to the account', () => {
    const d = device();
    d.play('e7-f', 'n', 64, 900_000);
    const m = d.meet(at(5000, { progress: { 'e7-f': { marks: 'g', bpm: 80 }, 'e-a-speed': { marks: 'gg', bpm: 90 } } }));
    expect(marks(m.practice, 'e7-f')).toBe('gn');
    expect(m.practice.progress['e7-f'].bpm).toBe(64);
    expect(marks(m.practice, 'e-a-speed')).toBe('gg');
  });
  it('an undone session is not added', () => {
    const d = device(), was = d.play('e7-f', 'g', 64, 900_000);
    d.undo(was, 'e7-f', 900_100);
    expect(cards(d.meet(account).practice)).toEqual(cards(account));
  });
  it('undo of a synced session still works when another device changed something else', () => {
    const d = device(at(100)), was = d.play('e7-f', 'g', 64, 200);
    d.u = C.acknowledge(d.u, d.p.updated);
    const there = C.touch(C.swap(d.p), 300);
    d.undo(was, 'e7-f', 400);
    expect(marks(d.meet(there).practice, 'e7-f')).toBe('');
  });
  it('its own save coming back changes nothing, and never counts twice', () => {
    const d = device(at(100));
    d.play('e7-f', 'g', 64, 200);
    const first = d.p;
    d.play('e7-f', 'n', 64, 100_200);
    expect(marks(d.meet(first).practice, 'e7-f')).toBe('gn');
    expect(d.u.ops).toHaveLength(1);
    expect(d.meet(d.p).save).toBe(false);
    expect(d.u).toEqual(C.inSync());
  });
  it('an older copy never replaces a newer one', () => {
    const d = device(at(100));
    d.play('e7-f', 'g', 64, 200);
    expect(d.meet(at(50)).practice).toBe(d.p);
  });
  it('two devices that were both offline keep both results', () => {
    const a = device(at(100)), b = device(at(100));
    a.play('e7-f', 'g', 64, 1_000_000);
    b.play('e-a-speed', 'n', 72, 2_000_000);
    a.meet(b.p, 3_000_000);
    b.meet(a.p, 3_000_001);
    for (const d of [a, b]) expect([marks(d.p, 'e7-f'), marks(d.p, 'e-a-speed')]).toEqual(['g', 'n']);
  });
  it('retire, repeat and restart are made again only where they make sense', () => {
    const full = at(100, { progress: { 'e7-f': { marks: 'ggg', bpm: 60 } } });
    const r = device(full);
    r.do((p) => C.retire(p, 'e7-f'), { t: 'retire', id: 'e7-f' }, 200);
    expect(r.meet(at(5000, { progress: { 'e-a-speed': { marks: 'g', bpm: 60 } } })).practice).toMatchObject({ retired: ['e7-f'], active: ['triad', 'e-a-speed'] });
    const again = device(full);
    again.do((p) => C.repeat(p, 'e7-f'), { t: 'repeat', id: 'e7-f' }, 200);
    expect(marks(again.meet(at(5000, { progress: { 'e7-f': { marks: 'g', bpm: 60 } } })).practice, 'e7-f')).toBe('g'); // a new round has begun there
    const all = device(at(100, { active: [], queue: [], retired: C.DECK.map((c) => c.id) }));
    all.do(C.restart, { t: 'restart' }, 200);
    expect(all.meet(account).practice).toEqual(account);
  });
});

describe('one session, answered in two places', () => {
  const five = { from: 1_000_000, at: 1_300_000 };
  const p = C.record(C.defaultPractice(), 'e7-f', 'g', 64, five);
  it('fills one box', () => expect(marks(C.record(p, 'e7-f', 'g', 70, { from: 1_005_000, at: 1_310_000 }), 'e7-f')).toBe('g'));
  it('the next session fills the next one', () => expect(marks(C.record(p, 'e7-f', 'n', 70, { from: 1_301_000, at: 1_302_000 }), 'e7-f')).toBe('gn'));
  it('still counts after the clock was set back', () => expect(marks(C.record(p, 'e7-f', 'n', 70, { from: 400_000, at: 700_000 }), 'e7-f')).toBe('gn'));
  it('pauses are not playing time', () => {
    const s = C.resume(C.pause(C.newSession('e7-f', 1000), 2000), 9_000_000);
    expect(C.playedFrom(s, 9_001_000)).toEqual({ from: 8_999_000 + 0, at: 9_001_000 });
  });
  it('a retired card keeps its tempo but gets no box', () => {
    const q = C.record(C.retire(C.defaultPractice(), 'e7-f'), 'e7-f', 'g', 77);
    expect(C.progressOf(q, 'e7-f')).toEqual({ marks: '', bpm: 77 });
  });
});

describe('cleanUnsynced', () => {
  it.each([null, 'x', {}, { base: 1 }, { base: 'x', ops: [] }, { base: 1, ops: [null, 7, { t: 'front', id: 'nope', v: 1 }, { t: 'record', id: 'e7-f', m: 'z', bpm: 60, from: 1, at: 2, v: 3 }, { t: 'boom', id: 'e7-f', v: 1 }] }])('drops broken data: %j', (v) => expect(C.cleanUnsynced(v)).toEqual(C.inSync()));
  it('keeps every kind of change through a reload', () => {
    const d = device(at(100)), was = d.play('e7-f', 'g', 64, 2000);
    d.undo(was, 'e7-f', 3000);
    d.swap(4000);
    d.do((p) => C.retire(p, 'e7-f'), { t: 'retire', id: 'e7-f' }, 500);
    d.do((p) => C.repeat(p, 'triad'), { t: 'repeat', id: 'triad' }, 600);
    d.do(C.restart, { t: 'restart' }, 700);
    expect(C.cleanUnsynced(JSON.parse(JSON.stringify(d.u)))).toEqual(JSON.parse(JSON.stringify(d.u)));
    expect(d.u.ops).toHaveLength(6);
  });
});

describe('session extras', () => {
  it('keeps tempo and sound through a reload, and drops bad values', () => {
    const s = { ...C.newSession('e7-f', 1000), bpm: 72, click: false, pad: true };
    expect(C.cleanSession(JSON.parse(JSON.stringify(s)), 2000)).toEqual(s);
    expect(C.cleanSession({ ...s, bpm: 'x', click: 1, pad: null, id: 'q' }, 2000)).toEqual({ card: 'e7-f', base: 0, since: 1000 });
  });
  it('carries on when the clock is set back', () => {
    const s = C.clockMoved(C.newSession('e7-f', 10_000_000), 3_600_000);
    expect(C.elapsed(s, 10_060_000 - 3_600_000)).toBe(60_000);
  });
});

it('three devices, often offline, always end up with the same cards and lose no box', () => {
  let seed = 7, merges = 0, sessions = 0;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
  const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
  const look = (p: C.Practice) => JSON.stringify([p.active, p.queue, p.retired, Object.entries(p.progress).sort()]);
  for (let run = 0; run < 1000; run++) {
    let server: C.Practice | null = null, t = 1e9, retiredOrRepeated = false;
    const ds = [0, 1, 2].map(() => Object.assign(device(), { skew: rnd(20_000) - 10_000 }));
    const sync = (d: (typeof ds)[0]) => {
      if (server) {
        const was = d.p, m = d.meet(server, t + d.skew);
        if (!m.save) return;
        if (m.practice !== was) merges++;
      } else if (!d.p.updated) return;
      server = C.cleanPractice(json(C.practiceDoc(d.p)));
      d.u = C.inSync();
    };
    const count: Record<string, number> = {};
    for (let i = 0; i < 12; i++) {
      t += 400_000;
      const d = ds[rnd(3)], now = t + d.skew, id = d.p.active[0], k = rnd(12);
      if (k < 4) sync(d);
      else if (k < 9 && !C.roundDone(d.p, id)) { d.play(id, 'g', 60, now, now - 300_000); count[id] = (count[id] ?? 0) + 1; sessions++; }
      else if (k < 11) d.swap(now);
      else if (C.roundDone(d.p, id)) { d.do((p) => C.retire(p, id), { t: 'retire', id }, now); retiredOrRepeated = true; }
      if (rnd(4) === 0) { d.p = C.cleanPractice(json(d.p)); d.u = C.cleanUnsynced(json(d.u)); } // a reload
    }
    for (let r = 0; r < 3; r++) ds.forEach(sync);
    expect(new Set(ds.map((d) => look(d.p))).size, `run ${run}`).toBe(1);
    expect([...ds[0].p.active, ...ds[0].p.queue, ...ds[0].p.retired].sort()).toEqual(C.DECK.map((c) => c.id).sort());
    if (!retiredOrRepeated) for (const id in count) expect(marks(ds[0].p, id).length, `${id}, run ${run}`).toBe(Math.min(3, count[id]));
  }
  expect(merges).toBeGreaterThan(500);
  expect(sessions).toBeGreaterThan(2000);
});
