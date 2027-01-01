import { expect, paste, press, test } from './fixtures';

test('starts on G to C with chord tones on the neck', async ({ app }) => {
  await expect(app.locator('#cur')).toHaveText('G');
  await expect(app.locator('#nxt')).toHaveText('C');
  await expect(app.locator('#neck circle[fill="#ff2e7e"]').first()).toBeVisible();
  await expect(app.locator('#syncInfo')).toContainText('Saved in this browser only.');
});

test('reads a pasted chart and skips lyrics and info lines', async ({ app }) => {
  await paste(app, '[Verse]\nTuning: E A D G B E\nCapo: 2\nG     C\nGround control to Major Tom\nAm D7 %');
  await expect(app.locator('#parsed')).toContainText('5 chords read');
  await expect(app.locator('#strip .chip')).toHaveText(['G', 'C', 'Am', 'D7×2']);
});

test('steps through chords with buttons and keys, and switches levels', async ({ app }) => {
  await app.click('#next');
  await expect(app.locator('#cur')).toHaveText('C');
  await press(app, 'ArrowLeft');
  await expect(app.locator('#cur')).toHaveText('G');
  await press(app, '3');
  await expect(app.locator('#lvd')).toContainText('Guide tones');
  await expect(app.locator('#lv button[data-l="3"]')).toHaveAttribute('aria-pressed', 'true');
});

test('guesses the key', async ({ app }) => {
  await paste(app, 'Em Am Bm Em');
  await app.click('#guess');
  await expect(app.locator('#parsed')).toContainText('key of E minor');
});

test('moves and resizes the box', async ({ app }) => {
  await app.selectOption('#tonic', '9');
  await app.click('#suggest');
  await expect(app.locator('#startVal')).toContainText('4 (frets 4 to 8)');
  await app.selectOption('#span', '4');
  await expect(app.locator('#startVal')).toContainText('frets 4 to 7');
});

test('a preset loads its chords and key', async ({ app }) => {
  await app.selectOption('#preset', '8');
  await expect(app.locator('#parsed')).toContainText('12 chords read · key of G mixolydian');
});

test('scale reference shows positions', async ({ app }) => {
  await app.click('#scl summary');
  await app.click('#posb button[data-p="1"]');
  await expect(app.locator('#posInfo')).toContainText('Position 1');
  await expect(app.locator('#scsvg circle').first()).toBeVisible();
});

test('focus mode hides everything but the neck', async ({ app }) => {
  await press(app, 'f');
  await expect(app.locator('.cards')).toBeHidden();
  await expect(app.locator('#shp')).toBeHidden();
  await expect(app.locator('#neck')).toBeVisible();
  await app.click('#focus');
  await expect(app.locator('.cards')).toBeVisible();
});

test('never scrolls sideways', async ({ app }) => {
  await paste(app, 'C#m7b5 F#7 Bmaj7 E9 A13 D7sus4 Gaug Cadd9 Fm6 Bbdim7 Ebsus2 Ab5 '.repeat(4));
  const overflow = await app.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
