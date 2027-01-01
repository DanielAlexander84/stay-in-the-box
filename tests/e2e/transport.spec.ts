import { expect, open, paste, test } from './fixtures';

test('play advances chords on the beat and stop resets', async ({ page }) => {
  await page.clock.install();
  const errors = await open(page);
  await paste(page, 'G C');
  await page.click('#play');
  await expect(page.locator('#play')).toHaveText('Stop');
  await expect(page.locator('#left')).toHaveText('in 4');
  await page.clock.runFor(60000 / 70 * 4 + 50); // four beats at 70 bpm
  await expect(page.locator('#cur')).toHaveText('C');
  await page.click('#play');
  await expect(page.locator('#play')).toHaveText('Play');
  await expect(page.locator('#left')).toHaveText('');
  expect(errors).toEqual([]);
});

test('bpm and beats per chord steppers stay in range', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 6; i++) await page.click('.stp button[data-k="bpb"][data-d="-1"]');
  await expect(page.locator('#bpb')).toHaveValue('1');
  await page.fill('#bpm', '500');
  await page.locator('#bpm').blur();
  await expect(page.locator('#bpm')).toHaveValue('240');
});
