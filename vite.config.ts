import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The artifact host serves one HTML file, so the build inlines all JS and CSS into dist/index.html.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { target: 'es2022' },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
