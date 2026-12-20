import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/engine/test/**/*.test.ts', 'src/**/*.test.ts'],
    coverage: { include: ['packages/engine/src/**'], thresholds: { lines: 90, functions: 90 } },
  },
});
