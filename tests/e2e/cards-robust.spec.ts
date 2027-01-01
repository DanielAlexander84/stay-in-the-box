import type { BrowserContext, Page } from '@playwright/test';
import { expect, FAKE_DB, openHome, test, toBoard } from './fixtures';

// The awkward moments: double taps, reloads, sleeping tabs, several tabs, slow or failing sync.

const act = (page: Page, a: string) => page.click(`[data-a="${a}"]:visible`);
const boxes = (page: Page) => page.locator('#home .pcard .boxes');
const title = (page: Page) => page.locator('#home h1');
const setBpm = async (page: Page, n: number) => { await page.fill('#bpm', String(n)); await page.press('#bpm', 'Enter'); };
async function session(page: Page, result: 'got' | 'notyet' = 'got') { await act(page, 'start'); await act(page, 'finish'); await act(page, result); }

interface Win { __notes: { type: string; hz: number }[]; __lock: { asked: number; released: number }; __fail?: boolean; __dbSeed: unknown; __db: { practice?: { active: string[]; retired: string[]; progress: { id: string; marks: string; bpm: number }[] }; pushPractice(d: unknown): void } }
const win = (page: Page) => page.evaluate(() => { const w = window as unknown as Win; return { chimes: w.__notes.filter((n) => n.type === 'sine').length, clicks: w.__notes.filter((n) => n.type === 'square').length, lock: w.__lock }; });

/** Counts the sounds the page starts and the screen locks it takes. */
const spy = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as Win;
  w.__notes = [];
  w.__lock = { asked: 0, released: 0 };
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (t?: number) { w.__notes.push({ type: this.type, hz: this.frequency.value }); return start.call(this, t); };
  Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { w.__lock.asked++; return { release: async () => { w.__lock.released++; } }; } } });
});

test.describe('with a fake clock', () => {
  let errors: string[];
  test.beforeEach(async ({ page }) => { await page.clock.install(); await spy(page); errors = await openHome(page); });
  test.afterEach(() => expect(errors, 'page errors').toEqual([]));

  /** Taps twice on the same spot, like a nervous finger. */
  async function twice(page: Page, sel: string, touch: boolean, gap = 200) {
    const el = page.locator(`${sel}:visible`);
    await el.scrollIntoViewIfNeeded();
    const r = (await el.boundingBox())!, x = r.x + r.width / 2, y = r.y + r.height / 2;
    const tap = () => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    await tap();
    await page.clock.runFor(gap);
    await tap();
    await page.clock.runFor(50);
  }

  test('a double tap only counts once, on every button', async ({ page, hasTouch }) => {
    const t = !!hasTouch;
    await twice(page, '[data-a="start"]', t);
    await expect(page.locator('#bpm')).toHaveValue('60');
    await expect(page.locator('#play')).toHaveText('Play');
    await page.clock.runFor(240_000);
    await twice(page, '[data-a="finish"]', t);
    await expect(page.locator('#runbar')).toContainText('How did it go?');
    await twice(page, '[data-a="notyet"]', t);
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: not yet, open, open');
    await session(page);
    await session(page);
    await twice(page, '[data-a="repeat"]', t);
    await expect(page.locator('#home [data-a="start"]')).toBeVisible();
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: open, open, open');
    for (let i = 0; i < 3; i++) await session(page);
    await twice(page, '[data-a="retire"]', t);
    await expect(title(page)).toHaveText('The little triad');
    await page.clock.runFor(700);
    await twice(page, '[data-a="swap"]', t);
    await expect(title(page)).toHaveText('G to C at fret 3');
  });

  test('a tap on Finish just as the time runs out does not pick an answer', async ({ page }) => {
    await act(page, 'start');
    const r = (await page.locator('[data-a="finish"]').boundingBox())!;
    await page.clock.runFor(300_250);
    await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    await expect(page.locator('#runbar')).toContainText("That's 5 minutes");
    await page.clock.runFor(700);
    await act(page, 'got');
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: got it, open, open');
  });

  test('the chime plays once, two notes, and not again', async ({ page }) => {
    await act(page, 'start');
    await page.clock.runFor(299_000);
    expect((await win(page)).chimes).toBe(0);
    await page.clock.runFor(20_000);
    expect((await win(page)).chimes).toBe(2);
    await expect(page.locator('#say')).toContainText("That's 5 minutes");
  });

  test('after a reload the page says sound is off, and any touch brings the chime back', async ({ page }) => {
    await act(page, 'start');
    await page.clock.runFor(60_000);
    await page.reload();
    await page.clock.runFor(500);
    await expect(page.locator('#quiet')).toBeVisible();
    await page.locator('#runtext .todo').click();
    await expect(page.locator('#quiet')).toBeHidden();
    await page.clock.runFor(245_000);
    expect((await win(page)).chimes).toBe(2);
  });

  test('a sleeping tab catches up at once and does not replay missed clicks', async ({ page }) => {
    await act(page, 'start');
    await page.click('#play');
    await page.clock.runFor(2_000);
    const before = (await win(page)).clicks;
    await page.clock.fastForward(600_000);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.locator('#runbar')).toContainText("That's 5 minutes");
    await page.clock.runFor(1_000);
    expect((await win(page)).clicks - before).toBeLessThanOrEqual(3);
    expect((await win(page)).chimes).toBe(2);
    expect((await win(page)).lock.asked).toBe(2); // the browser drops the screen lock while the page is hidden
  });

  test('the screen is kept awake while a card runs, and let go after', async ({ page }) => {
    await act(page, 'start');
    await expect.poll(async () => (await win(page)).lock).toEqual({ asked: 1, released: 0 });
    await act(page, 'finish');
    await act(page, 'got');
    await expect.poll(async () => (await win(page)).lock).toEqual({ asked: 1, released: 1 });
  });

  test('pause, tempo and sound survive a reload, and my own settings come back', async ({ page }) => {
    await toBoard(page);
    await setBpm(page, 133);
    await page.click('#toCards');
    await act(page, 'start');
    await setBpm(page, 72);
    await page.uncheck('#click');
    await page.clock.runFor(60_000);
    await act(page, 'pause');
    await page.reload();
    await page.clock.runFor(30_000);
    await expect(page.locator('#clock')).toHaveText('4:00');
    await expect(page.locator('#bpm')).toHaveValue('72');
    await expect(page.locator('#click')).not.toBeChecked();
    await act(page, 'finish');
    await act(page, 'got');
    await expect(page.locator('#home')).toContainText('at 72 bpm');
    await toBoard(page);
    await expect(page.locator('#bpm')).toHaveValue('133');
    await expect(page.locator('#click')).toBeChecked();
  });

  test('a tempo still being typed when the card ends stays with the card', async ({ page }) => {
    await toBoard(page);
    await setBpm(page, 133);
    await page.click('#toCards');
    await act(page, 'start');
    await page.clock.runFor(301_000);
    await page.fill('#bpm', '66');
    await page.evaluate(() => document.querySelector<HTMLElement>('[data-a="got"]')!.click()); // on iPhones a tap leaves the box focused
    await expect(page.locator('#home')).toContainText('at 66 bpm');
    await toBoard(page);
    await expect(page.locator('#bpm')).toHaveValue('133');
  });

  test('the timer carries on when the clock is set back an hour', async ({ page }) => {
    const t = await page.evaluate(() => Date.now());
    await act(page, 'start');
    await page.clock.runFor(120_000);
    await page.clock.setSystemTime(t - 3_600_000);
    await page.clock.runFor(60_000);
    await expect(page.locator('#clock')).toHaveText(/^(2:00|1:59)$/);
    await page.reload();
    await expect(page.locator('#clock')).toHaveText(/^(2:00|1:5\d)$/);
  });

  test('the shape keys rest while a card runs', async ({ page }) => {
    await act(page, 'start');
    await page.keyboard.press(']');
    await page.keyboard.press('[');
    await act(page, 'finish');
    await act(page, 'got');
    await toBoard(page);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('stay-in-the-box-v1')!).shapes)).toEqual({});
  });

  test('keyboard focus stays in the bar when the time runs out', async ({ page }) => {
    await act(page, 'start');
    await page.focus('[data-a="pause"]');
    await page.clock.runFor(301_000);
    await expect(page.locator('#runbar h2')).toBeFocused();
  });

  test('on a card that travels, tapping a shape moves the box', async ({ page }) => {
    for (let i = 0; i < 3; i++) await session(page);
    await act(page, 'retire');
    await act(page, 'start');
    await expect(page.locator('#startVal')).toHaveText('3 (frets 3 to 6)');
    await page.click('[data-box="2"]');
    await expect(page.locator('#startVal')).toHaveText('10 (frets 10 to 13)');
    await expect(page.locator('[data-box="2"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-box="0"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('[data-box="2"]')).toBeInViewport();
    await expect(page.locator('#neck')).toContainText('12');
  });
});

test.describe('two tabs of one browser', () => {
  const tab = async (context: BrowserContext) => { const p = await context.newPage(); return { p, errors: await openHome(p) }; };

  test('boxes filled in one tab show up in the other and are never overwritten', async ({ context }) => {
    const a = await tab(context), b = await tab(context);
    await session(a.p);
    await expect(boxes(b.p)).toHaveAttribute('aria-label', 'Sessions: got it, open, open');
    await toBoard(b.p);
    await b.p.click('#next');
    await a.p.reload();
    await expect(boxes(a.p)).toHaveAttribute('aria-label', 'Sessions: got it, open, open');
    expect([...a.errors, ...b.errors]).toEqual([]);
  });

  test('a card keeps running while the other tab is used', async ({ context }) => {
    const a = await tab(context), b = await tab(context);
    await act(a.p, 'start');
    await toBoard(b.p);
    await b.p.click('#next');
    await a.p.reload();
    await expect(a.p.locator('#runbar')).toContainText('E7 to F');
  });

  test('a card open in both tabs counts once and closes in both', async ({ context }) => {
    const a = await tab(context);
    await act(a.p, 'start');
    const b = await tab(context);
    await expect(b.p.locator('#runbar')).toContainText('E7 to F');
    await act(a.p, 'finish');
    await act(a.p, 'got');
    await expect(b.p.locator('#home')).toContainText('closed in another tab');
    await expect(boxes(b.p)).toHaveAttribute('aria-label', 'Sessions: got it, open, open');
    await b.p.reload();
    await expect(boxes(b.p)).toHaveAttribute('aria-label', 'Sessions: got it, open, open');
  });
});

test.describe('slow or failing sync', () => {
  const account = { prefs: { chordsText: 'Em Am', bpm: 88 }, practice: { active: ['landing', 'c-form'], retired: ['e7-f', 'triad'], progress: [{ id: 'landing', marks: 'gg', bpm: 96 }], updated: 1000 } };
  const db = (page: Page) => page.evaluate(() => (window as unknown as Win).__db.practice);
  /** Opens the app with a db that answers after `ms`, and can refuse card saves. */
  async function connect(page: Page, seed: unknown, ms = 0) {
    await page.addInitScript((s) => { (window as unknown as Win).__dbSeed = s; }, seed);
    await page.addInitScript({ path: FAKE_DB });
    await page.addInitScript((wait) => {
      type Ref = { set(d: unknown): Promise<unknown> };
      const c = (window as unknown as { claude: { use(n: string): Promise<{ doc(p: string): Ref }> } }).claude, use = c.use;
      c.use = async (n) => {
        await new Promise((r) => setTimeout(r, wait));
        const d = await use(n), doc = d.doc;
        d.doc = (p) => { const ref = doc(p), set = ref.set; return p === 'prefs/practice' ? { ...ref, set: async (x) => { if ((window as unknown as Win).__fail) throw new Error('offline'); return set(x); } } : ref; };
        return d;
      };
    }, ms);
    return openHome(page);
  }

  test('tapping Swap before sync connects does not wipe the account', async ({ page }) => {
    const errors = await connect(page, account, 800);
    await expect(page.locator('#homeSync')).toContainText('Connecting');
    await act(page, 'swap');
    await expect(title(page)).toHaveText('Land the change');
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: got it, got it, open');
    await expect(page.locator('#homeSync')).toBeHidden();
    const { updated: _v, ...cards } = account.practice;
    await expect.poll(() => db(page)).toMatchObject(cards);
    await page.click('#home .later summary');
    await toBoard(page); // saves again, and must not bring the empty copy back
    await page.click('#toCards');
    await expect(title(page)).toHaveText('Land the change');
    expect(errors).toEqual([]);
  });

  test('a session finished before sync connects is added to the account', async ({ page }) => {
    await connect(page, { practice: { ...account.practice, active: ['e7-f', 'landing'], retired: ['triad'], progress: [{ id: 'e7-f', marks: 'n', bpm: 90 }, ...account.practice.progress] } }, 1500);
    await session(page);
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: not yet, got it, open');
    expect(await db(page)).toMatchObject({ retired: ['triad'], progress: expect.arrayContaining([expect.objectContaining({ id: 'landing', marks: 'gg', bpm: 96 }), expect.objectContaining({ id: 'e7-f', marks: 'ng' })]) });
  });

  test('a card retired on another device while it runs here fills no box', async ({ page }) => {
    await connect(page, { practice: { ...account.practice, active: ['e7-f', 'landing'], retired: ['triad'] } });
    await act(page, 'start');
    await page.evaluate((p) => (window as unknown as Win).__db.pushPractice({ ...p, updated: Date.now() }), account.practice);
    await act(page, 'finish');
    await act(page, 'got');
    await expect(page.locator('#home')).toContainText('You retired this card on another device.');
    await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: got it, got it, open');
  });

  test('settings that arrive late keep the tempo I set', async ({ page }) => {
    await connect(page, { prefs: account.prefs }, 1200);
    await act(page, 'start');
    await setBpm(page, 76);
    await page.click('#next');
    await page.waitForTimeout(1500);
    await expect(page.locator('#bpm')).toHaveValue('76');
    await expect(page.locator('#cur')).toHaveText('F');
    await act(page, 'finish');
    await page.waitForTimeout(700); // longer than a double tap
    await act(page, 'drop');
    await toBoard(page);
    await expect(page.locator('#bpm')).toHaveValue('88');
  });

  test('a failed save is shown on the card screen and sent when back online', async ({ page }) => {
    await connect(page, { prefs: account.prefs });
    await expect(page.locator('#homeSync')).toBeHidden();
    await page.evaluate(() => { (window as unknown as Win).__fail = true; });
    await session(page);
    await expect(page.locator('#homeSync')).toBeVisible();
    await expect(page.locator('#homeSync')).toContainText('Sync is unavailable');
    expect(await db(page)).toBeUndefined();
    await page.evaluate(() => { (window as unknown as Win).__fail = false; window.dispatchEvent(new Event('online')); });
    await expect(page.locator('#homeSync')).toBeHidden();
    expect((await db(page))!.progress).toMatchObject([{ id: 'e7-f', marks: 'g' }]);
  });
});

test('works with blocked storage', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError'); } }));
  const errors = await openHome(page);
  await session(page);
  await expect(boxes(page)).toHaveAttribute('aria-label', 'Sessions: got it, open, open');
  expect(errors).toEqual([]);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`card buttons and links are readable in ${scheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openHome(page);
    const low = () => page.evaluate(() => {
      const nums = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
      const lum = (c: number[]) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const back = (e: Element | null): number[] => { for (; e; e = e.parentElement) { const c = nums(getComputedStyle(e).backgroundColor); if (c.length === 3 || c[3] > 0) return c.slice(0, 3); } return [255, 255, 255]; };
      return [...document.querySelectorAll('#home button, #home em, #runbar button')].filter((e) => e.getClientRects().length).map((e) => {
        const a = lum(nums(getComputedStyle(e).color).slice(0, 3)), b = lum(back(e));
        return { text: e.textContent, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      }).filter((x) => x.ratio < 4.5);
    });
    expect(await low()).toEqual([]);
    await act(page, 'start');
    await act(page, 'finish');
    expect(await low()).toEqual([]);
    await act(page, 'got');
    expect(await low()).toEqual([]);
  });
}
