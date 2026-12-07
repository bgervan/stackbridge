import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      // Server code and shared schemas. Route handlers are one-line wrappers over the services and
      // run in the CI smoke test against the built app; the Vue UI is exercised by the demo recording.
      include: ['server/**/*.ts', 'shared/**/*.ts'],
      exclude: ['server/api/**', 'server/routes/**', 'server/plugins/**', 'server/db/migrations/**'],
      reporter: ['text-summary', 'text'],
      // Measured 7 Dec 2026: 93.7% lines, 81% branches. A drop below these fails `pnpm test:coverage` and CI.
      thresholds: { lines: 90, statements: 88, functions: 85, branches: 75 },
    },
  },
})
