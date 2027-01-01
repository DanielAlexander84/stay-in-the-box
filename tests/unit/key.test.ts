import { describe, expect, it } from 'vitest';
import { parseChart } from '../../src/music/chords';
import { guessKey } from '../../src/music/key';

const g = (t: string) => guessKey(t, parseChart(t));

describe('guessKey', () => {
  it('trusts a Key: line', () => expect(g('Key: G#m\nC D')).toEqual({ tonic: 8, mode: 'minor' }));
  it('reads Key: Bb', () => expect(g('key: Bb\nG')).toEqual({ tonic: 10, mode: 'major' }));
  it('does not read maj as minor', () => expect(g('Key: Cmaj\nG')).toEqual({ tonic: 0, mode: 'major' }));
  it('finds G major from I IV V', () => expect(g('G C D G')).toEqual({ tonic: 7, mode: 'major' }));
  it('finds E minor from i iv v', () => expect(g('Em Am Bm Em')).toEqual({ tonic: 4, mode: 'minor' }));
  it('finds A minor from the Andalusian cadence', () => expect(g('Am G F E')).toEqual({ tonic: 9, mode: 'minor' }));
  it('returns null with no chords', () => expect(g('just words here')).toBeNull());
});
