import { expect, FAKE_DB, open, paste, test, toBoard } from './fixtures';

test('saves, reloads, loads and deletes a song in this browser', async ({ app }) => {
  await paste(app, 'Am F C G');
  await app.click('#shOpts button[data-shi="1"]');
  await app.fill('#songName', 'Practice');
  await app.click('#save');
  await expect(app.locator('#songs button[data-load]')).toHaveText(['Practice']);
  await app.reload();
  await toBoard(app);
  await paste(app, 'E');
  await app.click('#songs button[data-load="0"]');
  await expect(app.locator('#cur')).toHaveText('Am');
  await expect(app.locator('#shForm')).toContainText('2 of');
  await app.click('#songs button[data-del="0"]');
  await expect(app.locator('#songs')).toContainText('No saved songs yet.');
});

test('syncs songs and settings through the db, with shape picks as pairs', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __dbSeed: unknown }).__dbSeed = { songs: { oddity: { name: 'Oddity', chords: 'C Em', shapes: [['C', 'A@3']] } }, prefs: { bpm: 88 } }; });
  await page.addInitScript({ path: FAKE_DB });
  const errors = await open(page);
  await expect(page.locator('#syncInfo')).toContainText('sync to your claude.ai account');
  await expect(page.locator('#bpm')).toHaveValue('88');
  await page.click('#songs button[data-load="0"]');
  await expect(page.locator('#shForm')).toHaveText('A shape, fret 3 · 2 of 6');
  await page.click('#shOpts button[data-shi="0"]');
  await page.fill('#songName', 'D slash');
  await paste(page, 'D/F# G');
  await page.click('#save');
  await expect(page.locator('#songs button[data-load]')).toHaveText(['D slash', 'Oddity']);
  const song = await page.evaluate(() => (window as unknown as { __db: { songs: Map<string, { chords: string }> } }).__db.songs.get('d-slash'));
  expect(song?.chords).toBe('D/F# G');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __db: { prefs?: { shapes: unknown } } }).__db.prefs?.shapes), { timeout: 5000 })
    .toEqual(expect.arrayContaining([['C', 'open']]));
  expect(errors).toEqual([]);
});
