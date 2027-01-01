import type { Level } from './music/chords';
import type { Mode } from './music/theory';

/** Level descriptions shown under the level buttons. */
export const LEVEL_TEXT: Record<Level, string> = {
  1: 'Only the 3rds. On every change, hit the pink dot nearest your hand.',
  2: 'Root, 3rd and 5th. Move to the closest chord tone when the chord changes.',
  3: 'Guide tones: 3rds and 7ths. They usually move by a half or whole step.',
  4: 'Every chord tone, plus the scale notes between them to connect with.',
  5: 'Same song, new box. Shuffle the position and do levels 1 to 3 again.',
};

/** [label, chords, tonic, mode] */
export const PRESETS: [string, string, number, Mode][] = [
  ['I to IV: G to C (start here)', 'G C', 7, 'major'],
  ['I to V: G to D', 'G D', 7, 'major'],
  ['I IV V: G C D', 'G C D G', 7, 'major'],
  ['Pop four: I V vi IV', 'G D Em C', 7, 'major'],
  ['Fifties: I vi IV V', 'G Em C D', 7, 'major'],
  ['Sad pop: vi IV I V', 'Em C G D', 7, 'major'],
  ['Rock: I bVII IV', 'G F C G', 7, 'mixolydian'],
  ['Jazz: ii V I', 'Am7 D7 Gmaj7 Gmaj7', 7, 'major'],
  ['12-bar blues in G', 'G7 G7 G7 G7 C7 C7 G7 G7 D7 C7 G7 D7', 7, 'mixolydian'],
  ['Minor: i iv v in E minor', 'Em Am Bm Em', 4, 'minor'],
  ['Andalusian: Am G F E', 'Am G F E', 9, 'minor'],
];
