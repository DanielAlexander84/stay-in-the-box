# Testing

```bash
npm run check   # typecheck, unit tests, build, browser tests
```

## Two layers

**Unit tests** (`tests/unit/*.test.ts`, Vitest, Node) cover the logic: parsing, music theory, chord shapes, voicing, state sanitising, sync, and the HTML/SVG renderers. They're fast, so most tests should go here.

**Browser tests** (`tests/e2e/*.spec.ts`, Playwright) cover what a player does: paste a chart, step through chords, pick shapes, save songs, play, and run practice cards. They run against the built `dist/index.html` at desktop (1400px) and phone (Pixel 7) sizes. Every test fails on any page error or console error.

## Rules for new features

1. Put the logic in `src/music/` or `src/render/` as a pure function, then test it in `tests/unit/`.
2. Add at least one browser test for the user-visible flow in `tests/e2e/`.
3. New saved state goes into `State` and `defaultState()` in `src/state.ts`, gets sanitised in `applyPrefs`, and gets a test in `state.test.ts` for bad input.
4. Anything that syncs is tested against the fake database. Tests never touch real data.
5. Data tables (like the chord shapes) get exhaustive tests: every entry, every key.

## Helpers

- `tests/unit/helpers.ts`: `chord('F#m7')` parses a symbol or fails the test.
- `tests/unit/fakeDb.ts`: an in-memory database for `Sync` unit tests.
- `tests/e2e/fixtures.ts`:
  - The `app` fixture opens a fresh page and fails the test on any errors.
  - `paste(page, text)` types a chart into the chords box.
  - `press(page, key)` sends a keyboard shortcut.
  - The app opens on the practice card. `app` and `open(page)` skip it and land on the fretboard; `openHome(page)` stays on the card; `toBoard(page)` leaves it, for example after a reload.
  - `open(page)` opens the app for tests that need setup first, such as the fake clock or the fake db.
- `tests/e2e/fake-db.js`: an in-browser fake of `window.claude.use('db')`. Load it with `page.addInitScript({ path: FAKE_DB })`. Seed it by setting `window.__dbSeed` first, and inspect writes in `window.__db`. `window.__db.pushPractice(data)` plays the part of another device saving card progress.

## Timing

The transport uses `setTimeout` and `performance.now()`. The card timer uses `Date.now()`, so it survives a reload. Browser tests drive both with `page.clock`, so nothing waits in real time. The exceptions are the two sync tests in `cards.spec.ts`, which wait about two seconds for the settings debounce, and the sync tests in `cards-robust.spec.ts`, which wait for a slow fake db.

The second of two taps on the same spot within 600 ms is ignored, because the buttons change place. Wait 700 ms (`page.clock.runFor(700)`) when a test presses two buttons that share a spot.

## Using a system Chromium

If Playwright can't download browsers, point it at an installed Chromium:

```bash
CHROMIUM_PATH=/path/to/chrome npm run test:e2e
```
