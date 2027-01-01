import { describe, expect, it } from 'vitest';
import { parseChart } from '../../src/music/chords';
import { shapeOptions } from '../../src/music/shapes';
import { scalePcs } from '../../src/music/theory';
import { handChain } from '../../src/music/voicing';
import { handsUi } from '../../src/render/keys';
import { neckSvg } from '../../src/render/neck';
import { scalesSvg } from '../../src/render/scales';
import { panelsHtml, stripHtml } from '../../src/render/panels';
import { diagramSvg, optionsHtml, shapeNotes, sheetHtml } from '../../src/render/shapes';
import type { View } from '../../src/render/view';
import { defaultState } from '../../src/state';
import { chord } from './helpers';

function view(text: string, over: Partial<ReturnType<typeof defaultState>> = {}): View {
  const S = { ...defaultState(), chordsText: text, ...over };
  const chords = parseChart(text);
  const key = { tonic: S.tonic, mode: S.mode };
  return { S, chords, cur: chords[S.idx] ?? null, next: chords[(S.idx + 1) % chords.length] ?? null, key, scale: scalePcs(key), playing: false, beat: 0 };
}

describe('diagramSvg', () => {
  it('draws a nut for open chords and a fret number for movable ones', () => {
    const [open, ...rest] = shapeOptions(chord('C'));
    expect(diagramSvg(open, chord('C'))).toContain('height="5" fill="currentColor"');
    const high = rest.find((o) => o.lo > 1)!;
    expect(diagramSvg(high, chord('C'))).toContain(`>${high.lo}fr</text>`);
  });
  it('marks muted strings and draws barres', () => {
    const F = chord('F'), e = shapeOptions(F).find((o) => o.key === 'E@1')!;
    expect(diagramSvg(shapeOptions(chord('C'))[0], chord('C'))).toContain('×');
    expect(diagramSvg(e, F)).toContain('rx="7.5" fill="currentColor" fill-opacity=".22"');
  });
});

describe('shapeNotes', () => {
  it('explains borrowed shapes and slash basses', () => {
    const b9 = chord('B9'), o = shapeOptions(b9).find((x) => x.approx)!;
    expect(shapeNotes(b9, o)).toMatch(/plain B7 shape.*Leaves out the 9/);
    const dfs = chord('D/F#');
    expect(shapeNotes(dfs, shapeOptions(dfs)[0])).toMatch(/Bass note F#/);
  });
  it('is empty for a plain chord', () => expect(shapeNotes(chord('G'), shapeOptions(chord('G'))[0])).toBe(''));
});

describe('optionsHtml and sheetHtml', () => {
  it('marks the chosen shape and the one nearest the box', () => {
    const S = { ...defaultState(), start: 7, span: 5 };
    const os = shapeOptions(chord('C'));
    const h = optionsHtml(S, os, 0);
    expect(h).toContain('data-shi="0" aria-pressed="true"');
    expect(h.match(/class="box"/g)).toHaveLength(1);
  });
  it('lists each chord once and highlights the current one', () => {
    const v = view('G C G D');
    const h = sheetHtml(v.S, v.chords, v.cur);
    expect(h.match(/data-go=/g)).toHaveLength(3);
    expect(h).toContain('data-go="0" class="on"');
  });
});

describe('panels', () => {
  it('shows where the 3rd goes from G to C', () => {
    const p = panelsHtml(view('G C'));
    expect(p.heading).toBe('G to C');
    expect(p.moves).toContain('up 5 half steps'); // level 1: the 3rd B moves to the 3rd E
  });
  it('asks for chords when empty', () => expect(panelsHtml(view('')).land).toContain('Add some chords'));
  it('groups held chords in the strip', () => {
    const s = stripHtml(view('G G G C'));
    expect(s.html).toContain('<small>×3</small>');
    expect(s.caption).toBe('Chord 1 of 4, 2 changes');
  });
});

describe('handsUi', () => {
  it('describes the right hand, the left hand and what moved', () => {
    const v = view('C F');
    const c = handChain(v.chords);
    const r = handsUi(v, c[1], c[0], 600, 130);
    expect(r.text).toBe('Right hand C F A, 2nd inversion, fingers 1 3 5. Left hand F with finger 5. From C: 1 note stays, the rest move 3 half steps in total.');
    expect(r.svg).toContain('>L5</text>');
  });
});

it('no neck ever draws a shape with a negative size', () => {
  for (const W of [360, 1200]) for (const neck of [true, false]) for (let pos = 0; pos <= 5; pos++) for (let start = 0; start <= 11; start++) for (const tonic of [0, 4, 7]) {
    const v = view('G C', { pos, start, tonic, neck });
    expect(neckSvg(v, W, 260) + scalesSvg(v, W, 240)).not.toMatch(/(width|height|r)="-|NaN/);
  }
});
