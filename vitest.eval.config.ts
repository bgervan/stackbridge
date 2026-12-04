import { defineConfig } from 'vitest/config'

/** `pnpm eval`: scores the project-goal interpretation (see evals/). Not part of `pnpm test`. */
export default defineConfig({
  test: {
    include: ['evals/**/*.eval.ts'],
    environment: 'node',
    // The report is the point of an eval run, so print it even when the checks pass.
    disableConsoleIntercept: true,
  },
})
