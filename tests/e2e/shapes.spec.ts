import { expect, paste, press, test } from './fixtures';

test.beforeEach(async ({ app }) => { await paste(app, 'C F'); });

test('shows the easiest shape first and lets me pick another', async ({ app }) => {
  await expect(app.locator('#shForm')).toHaveText('open chord · 1 of 6');
  await expect(app.locator('#shReset')).toBeHidden();
  await app.click('#shOpts button[data-shi="1"]');
  await expect(app.locator('#shForm')).toHaveText('A shape, fret 3 · 2 of 6');
  await expect(app.locator('#shReset')).toBeVisible();
  await app.click('#shReset');
  await expect(app.locator('#shForm')).toHaveText('open chord · 1 of 6');
});

test('[ and ] flip through shapes', async ({ app }) => {
  await press(app, ']');
  await expect(app.locator('#shForm')).toContainText('2 of 6');
  await press(app, '[');
  await press(app, '[');
  await expect(app.locator('#shForm')).toContainText('6 of 6');
});

test('nearest my box follows the box', async ({ app }) => {
  await app.selectOption('#shDef', 'box');
  await app.locator('#start').evaluate((e: HTMLInputElement) => { e.value = '7'; e.dispatchEvent(new Event('input')); });
  await expect(app.locator('#shForm')).toHaveText('E shape, fret 8 · 4 of 6');
});

test('shows the next chord and slash-chord notes', async ({ app, isMobile }) => {
  if (!isMobile) await expect(app.locator('#shNextL')).toHaveText('next F');
  await paste(app, 'D/F# G');
  await expect(app.locator('#shNote')).toContainText('Bass note F#');
});

test('the song sheet lists each chord and jumps to it', async ({ app }) => {
  await app.click('#sheet summary');
  await expect(app.locator('#sheetGrid button')).toHaveCount(2);
  await app.click('#sheetGrid button[data-go="1"]');
  await expect(app.locator('#cur')).toHaveText('F');
  await expect(app.locator('#sheetGrid button.on b')).toHaveText('F');
});

test('piano hand shapes describe the voicing; chord tones view still works', async ({ app }) => {
  await expect(app.locator('#khint')).toHaveText(/^Right hand C E G, root position, fingers 1 3 5\./);
  await app.click('#next');
  await expect(app.locator('#khint')).toContainText('From C: 1 note stays');
  await app.selectOption('#kmode', 'tones');
  await expect(app.locator('#khint')).toHaveText('');
  await expect(app.locator('#kp')).toContainText('The colours follow the chord');
});
