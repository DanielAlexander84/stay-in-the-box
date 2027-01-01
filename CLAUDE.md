# Notes for Claude

- Source of truth is this repo. `dist/index.html` is build output: never edit it, and never edit the published artifact by hand.
- Before finishing any change: `npm run check` must pass. Add unit tests for logic and a Playwright test for the user flow (see TESTING.md).
- Keep `src/music/` and `src/render/` free of DOM and global state; `src/app.ts` does the wiring.
- Don't change visuals or behaviour that weren't asked for. If a test expectation seems wrong, say so before changing it.
- Text in the UI: short plain sentences, no em-dashes.
- To publish to the claude.ai artifact (slug 8b15f1f2-1125-427c-97ce-0dddd33de256): build, then publish `dist/index.html` as `index.html` with publish_files (mode patch, base_version = live version, list_files first).
