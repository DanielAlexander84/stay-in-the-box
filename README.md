# Stay in the Box

A practice tool for guitar and piano. Paste a song's chords, pick a hand position (the "box") on the guitar neck, and the app shows which notes under your fingers are the root, 3rd, 5th and 7th of each chord as the song moves along.

## Practice cards

The app opens on one card: a title, what to play, and what counts as a win.

- **Start** sets up the card's chords, box, level and tempo, and runs a 5-minute timer. Your own fretboard is put aside and comes back when the card ends.
- **Got it** and **Not yet** both fill one of three boxes. After three, retire the card or do three more.
- Two cards are active at a time. Swap switches between them, the rest wait in a queue.
- Some cards travel up the neck. Tap a shape to move the box there.
- The tempo you end on is remembered for the next session. Your own tempo, click and pad come back after the card.
- **Just the fretboard** skips the cards.

The starter deck lives in `DECK` in `src/cards.ts`.

## The fretboard

It also shows:

- **Chord shapes for guitar:** the open chord plus up to five movable CAGED shapes per chord, with finger numbers. You can pick a default ("easiest" or "nearest my box") and save a shape per chord with each song.
- **Hand shapes for piano:** the right hand plays the inversion that moves least from the last chord, with finger numbers. The left hand holds the root.
- **Scale reference:** major and minor pentatonic positions 1 to 5 and the key's scale, with interval or note-name labels.
- **Practice levels 1 to 5:** from "land the 3rd" up to guide tones and connecting lines.
- **Playback:** a metronome and a chord pad.
- **Saved songs.**

It's a single static HTML page with no server and no tracking.

## Quick start

```bash
npm install
npx playwright install chromium   # once, for the browser tests
npm run dev                       # http://localhost:5173
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Builds `dist/index.html`, one self-contained file with all JS and CSS inlined |
| `npm run typecheck` | TypeScript, strict mode |
| `npm test` | Unit tests (Vitest), about a second |
| `npm run test:e2e` | Browser tests (Playwright) against the built file, desktop and phone sizes |
| `npm run check` | All of the above, in order. CI runs this on every push. |

## Where things live

```
index.html            markup
src/
  main.ts             entry: loads styles, starts the app
  app.ts              controller: state, events, redraw (all()), transport
  cards.ts            practice cards: the deck, boxes, queue and timer (pure logic)
  state.ts            State type, defaults, sanitising, localStorage
  sync.ts             optional sync through the claude.ai artifact database
  audio.ts            metronome click and chord pad (Web Audio)
  content.ts          level texts and preset progressions
  music/              pure music logic, no DOM; this is where most tests point
    theory.ts         pitch classes, keys, note spelling
    chords.ts         chord symbols, chart parsing, chord tones per level
    key.ts            key guessing
    scales.ts         pentatonic positions and scale membership
    shapes.ts         guitar chord shapes (data + choosing)
    voicing.ts        piano hand shapes and fingering
  render/             pure string renderers (SVG and HTML), given a View
  styles.css
tests/
  unit/               Vitest, one file per module
  e2e/                Playwright, user-level flows, plus a fake database
```

The music and render modules never touch the DOM or global state. They take plain values and return plain values or HTML strings, so they're easy to test. `app.ts` is the only place that wires state, DOM and events together.

## Storage and sync

Songs and settings are saved in the browser's localStorage. When the page runs as a claude.ai artifact, `window.claude.use('db')` is available and `src/sync.ts` also syncs songs (collection `songs`) and settings (doc `prefs/main`) to the owner's account. Card progress has its own doc, `prefs/practice`. It follows other open devices live, and the newest copy wins. Changes made before sync connected, or that failed to save, are kept as a list in the browser and made again on top of the newest copy, so an early tap can't overwrite the account. The card screen says so when cards aren't syncing. Anywhere else (GitHub Pages, opening the file locally), the page just uses localStorage.

While a card runs, saving always writes your own fretboard, never the card's. The running session stays in the browser that started it, so it survives a reload. Two tabs of one browser share the running card and its boxes.

Chord names like `D/F#` make poor database field names, so shape picks are stored as `[name, shape]` pairs in the database.

## Deploying

`dist/index.html` is the whole app. Any static host works, or the file can be opened directly. To update the claude.ai artifact, publish `dist/index.html` as the artifact's `index.html`. Always publish from a build of this repo, never by editing the published file by hand.

## Contributing

See [TESTING.md](TESTING.md). Short version: every change comes with tests, and `npm run check` has to pass.
