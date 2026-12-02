import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    coverage: {
      include: ['src/core/**', 'src/rules/**', 'src/scoring/**'],
      thresholds: { lines: 80 },
    },
  },
});
