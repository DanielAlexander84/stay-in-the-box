import type { Page } from '@playwright/test';
import { expect, FAKE_DB, open, openHome, paste, test, toBoard } from './fixtures';

const act = (page: Page, a: string) => page.click(`[data-a="${a}"]:visible`);
const title = (page: Page) => page.locator('#home h1');
const boxes = (page: Page) => page.locator('#home .pcard .boxes');
const bar = (page: Page) => page.locator('#runbar');

/** One short session, start to finish. */
async function session(page: Page, result: 'got' | 'notyet' = 'got') {
  await act(page, 'start');
  await act(page, 'finish');
  await act(page, result);
}

test.describe('practice cards', () => {
  let errors: string[];
  test.beforeEach(async ({ page }) => { await page.clock.install(); errors = await openHome(page); });
  test.afterEach(() => expect(errors, 'page errors').toEqual([]));

  test('opens on one card with everything else out of the way', async ({ page }) => {
    await expect(title(page)).toHaveText('E7 to F, make it creepy');
    await expect(page.locator('#home .cshapes figure')).toHaveCount(2);
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: open, open, open');
    await expect(page.locator('#neck')).toBeHidden();
    await expect(page.locator('.keys')).toBeHidden();
  });

  test('just the fretboard skips the card, and Cards comes back', async ({ page }) => {
    await toBoard(page);
    await expect(page.locator('#neck circle').first()).toBeVisible();
    await expect(page.locator('#home')).toBeHidden();
    await page.click('#toCards');
    await expect(title(page)).toBeVisible();
    await expect(page.locator('#neck')).toBeHidden();
  });

  test('start sets up chords, box and tempo with one tap', async ({ page }) => {
    await act(page, 'start');
    await expect(bar(page)).toContainText('E7 to F, make it creepy');
    await expect(page.locator('#cur')).toHaveText('E7');
    await expect(page.locator('#nxt')).toHaveText('F');
    await expect(page.locator('#bpm')).toHaveValue('60');
    await expect(page.locator('#neck circle').first()).toBeVisible();
    await expect(page.locator('.side')).toBeHidden();
  });

  test('the timer runs, pauses, and lets me keep playing after 5 minutes', async ({ page }) => {
    await act(page, 'start');
    await page.clock.runFor(60_000);
    await expect(page.locator('#clock')).toHaveText('4:00');
    await act(page, 'pause');
    await page.clock.runFor(30_000);
    await expect(page.locator('#clock')).toHaveText('4:00');
    await act(page, 'pause');
    await page.clock.runFor(239_000);
    await expect(bar(page)).not.toContainText("That's 5 minutes");
    await page.click('#play');
    await page.clock.runFor(2_000);
    await expect(bar(page)).toContainText("That's 5 minutes. Keep playing if you like.");
    await expect(page.locator('#play')).toHaveText('Stop'); // the click keeps going
    await act(page, 'got');
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: got it, open, open');
    await page.click('#home [data-a="board"]');
    await expect(page.locator('#play')).toHaveText('Play');
  });

  test('got it and not yet both fill a box, and not counting leaves it empty', async ({ page }) => {
    await session(page, 'notyet');
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: not yet, open, open');
    await session(page, 'got');
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: not yet, got it, open');
    await act(page, 'start');
    await act(page, 'finish');
    await act(page, 'drop');
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: not yet, got it, open');
  });

  test('finish can be taken back with keep going', async ({ page }) => {
    await act(page, 'start');
    await page.clock.runFor(10_000);
    await act(page, 'finish');
    await page.clock.runFor(60_000);
    await act(page, 'keep');
    await page.clock.runFor(1_000);
    await expect(page.locator('#clock')).toHaveText('4:49');
  });

  test('undo takes back a wrong tap', async ({ page }) => {
    await session(page, 'notyet');
    await page.clock.runFor(700); // Undo sits where Not yet was, and a second tap right away counts as a double tap
    await act(page, 'undo');
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: open, open, open');
  });

  test('three sessions, then retire brings in the next card', async ({ page }) => {
    for (let i = 0; i < 3; i++) await session(page);
    await expect(page.locator('#home .ask')).toBeVisible();
    await expect(page.locator('#home [data-a="start"]')).toHaveCount(0);
    await act(page, 'retire');
    await expect(title(page)).toHaveText('The little triad');
    await expect(page.locator('#home')).toContainText('Retired (1)');
  });

  test('three sessions, then three more with the same card', async ({ page }) => {
    for (let i = 0; i < 3; i++) await session(page);
    await act(page, 'repeat');
    await expect(title(page)).toHaveText('E7 to F, make it creepy');
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: open, open, open');
  });

  test('swap switches to the other card and it stays after a reload', async ({ page }) => {
    await act(page, 'swap');
    await expect(title(page)).toHaveText('G to C at fret 3');
    await page.reload();
    await expect(title(page)).toHaveText('G to C at fret 3');
  });

  test('a raised tempo is remembered for the next session', async ({ page }) => {
    await act(page, 'start');
    await page.fill('#bpm', '64');
    await act(page, 'finish');
    await act(page, 'got');
    await expect(page.locator('#home')).toContainText('at 64 bpm');
    await act(page, 'start');
    await expect(page.locator('#bpm')).toHaveValue('64');
  });

  test('my own fretboard comes back after a card, even after a reload in the middle', async ({ page }) => {
    await toBoard(page);
    await page.fill('#prog', 'Am Dm E7');
    await page.clock.runFor(300);
    await page.fill('#bpm', '91');
    await page.click('#toCards');
    await act(page, 'start');
    await page.clock.runFor(30_000);
    await page.reload();
    await expect(bar(page)).toContainText('E7 to F, make it creepy'); // the session goes on
    await expect(page.locator('#clock')).toHaveText(/^4:(30|29)$/);
    await act(page, 'finish');
    await act(page, 'got');
    await toBoard(page);
    await expect(page.locator('#prog')).toHaveValue('Am Dm E7');
    await expect(page.locator('#bpm')).toHaveValue('91');
    await expect(page.locator('#cur')).toHaveText('Am');
  });

  test('shortcuts do nothing on the card screen and work while a card runs', async ({ page }) => {
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press(' ');
    await act(page, 'start');
    await expect(page.locator('#cur')).toHaveText('E7');
    await expect(page.locator('#play')).toHaveText('Play');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#cur')).toHaveText('F');
  });

  test('the whole deck can be played through and restarted', async ({ page }) => {
    for (let c = 0; c < 7; c++) {
      for (let i = 0; i < 3; i++) await session(page);
      await act(page, 'retire');
    }
    await expect(title(page)).toHaveText('Deck finished');
    await act(page, 'restart');
    await expect(title(page)).toHaveText('E7 to F, make it creepy');
  });

  test('no card scrolls the page sideways', async ({ page }) => {
    const wide = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    for (let c = 0; c < 7; c++) {
      expect(await wide()).toBeLessThanOrEqual(0);
      await act(page, 'start');
      expect(await wide()).toBeLessThanOrEqual(0);
      await act(page, 'finish');
      expect(await wide()).toBeLessThanOrEqual(0);
      await act(page, 'got');
      for (let i = 0; i < 2; i++) await session(page);
      await act(page, 'retire');
    }
  });
});

interface FakeWin { __dbSeed: unknown; __db: { practice?: { progress: unknown[] }; prefs?: { chordsText: string }; pushPractice(d: unknown): void } }

test('boxes sync, follow another device, and a card never overwrites synced settings', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as FakeWin).__dbSeed = { songs: {}, prefs: { chordsText: 'Em Am', bpm: 88 }, practice: { active: ['triad', 'e7-f'], progress: [{ id: 'triad', marks: 'g', bpm: null }], updated: 1000 } }; });
  await page.addInitScript({ path: FAKE_DB });
  const errors = await openHome(page);
  await expect(title(page)).toHaveText('The little triad');
  await session(page, 'notyet');
  await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: got it, not yet, open');
  const db = () => page.evaluate(() => { const d = (window as unknown as FakeWin).__db; return { progress: d.practice?.progress, chords: d.prefs?.chordsText }; });
  expect((await db()).progress).toMatchObject([{ id: 'triad', marks: 'gn', bpm: null }]);

  await page.evaluate(() => (window as unknown as FakeWin).__db.pushPractice({ active: ['landing', 'triad'], progress: [], updated: Date.now() + 60_000 }));
  await expect(title(page)).toHaveText('Land the change');

  await act(page, 'start');
  await page.click('#next');
  await page.waitForTimeout(1800); // past the settings debounce
  expect((await db()).chords).toBe('Em Am');
  await act(page, 'finish');
  await page.waitForTimeout(700); // "Don't count it" can sit where Finish was, and a second tap right away counts as a double tap
  await act(page, 'drop');
  await toBoard(page);
  await expect(page.locator('#prog')).toHaveValue('Em Am');
  expect(errors).toEqual([]);
});

test('settings that arrive late do not break a running card', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as FakeWin).__dbSeed = { prefs: { chordsText: 'Em Am', bpm: 88 } }; });
  await page.addInitScript({ path: FAKE_DB });
  await page.addInitScript(() => { const c = (window as unknown as { claude: { use(n: string): Promise<unknown> } }).claude, use = c.use; c.use = async (n) => { await new Promise((r) => setTimeout(r, 1200)); return use(n); }; });
  const errors = await openHome(page);
  await act(page, 'start');
  await page.waitForTimeout(1600);
  await expect(page.locator('#cur')).toHaveText('E7');
  await expect(page.locator('#bpm')).toHaveValue('60');
  await act(page, 'finish');
  await act(page, 'got');
  await toBoard(page);
  await expect(page.locator('#prog')).toHaveValue('Em Am');
  await expect(page.locator('#bpm')).toHaveValue('88');
  expect(errors).toEqual([]);
});

test('a saved song still works next to cards', async ({ page }) => {
  await open(page);
  await paste(page, 'Am F C G');
  await page.fill('#songName', 'Mine');
  await page.click('#save');
  await page.click('#toCards');
  await session(page);
  await toBoard(page);
  await expect(page.locator('#songs button[data-load]')).toHaveText(['Mine']);
  await expect(page.locator('#cur')).toHaveText('Am');
});
