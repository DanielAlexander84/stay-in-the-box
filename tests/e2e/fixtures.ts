import { test as base, expect, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export const APP = 'file://' + fileURLToPath(new URL('../../dist/index.html', import.meta.url));
export const FAKE_DB = fileURLToPath(new URL('./fake-db.js', import.meta.url));

/** Opens the built app on its first screen, the practice card. Returns the list that collects page errors. */
export async function openHome(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts|ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  // Fonts come from Google; block them so tests don't depend on the network.
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto(APP);
  return errors;
}

/** Opens the app and skips the card, straight to the fretboard. */
export async function open(page: Page): Promise<string[]> {
  const errors = await openHome(page);
  await toBoard(page);
  return errors;
}
export const toBoard = (page: Page) => page.click('#home [data-a="board"]');

/** The app, opened fresh on the fretboard; the test fails on any page error or console error. */
export const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    const errors = await open(page);
    await use(page);
    expect(errors, 'page errors').toEqual([]);
  },
});
export { expect };

/** Type a chart into the chords box and wait out the 200 ms debounce. */
export async function paste(page: Page, text: string) {
  await page.fill('#prog', text);
  await page.waitForTimeout(260);
}

/** Press a shortcut with focus outside form fields, the way a player would. */
export async function press(page: Page, key: string) {
  await page.locator('.head h1').click();
  await page.keyboard.press(key);
}
