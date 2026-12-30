import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __ARTIFACT__: 'false' },
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    environment: 'node',
  },
});
