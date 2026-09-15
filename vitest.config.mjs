import { defineConfig } from 'vitest/config'

export default defineConfig({
  // markdown.jsx is tested directly; React 19 uses the automatic JSX runtime.
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    include: ['test/**/*.test.{js,jsx}'],
    // The git suites create and push real repositories, which is slow on Windows.
    testTimeout: 60_000,
    hookTimeout: 60_000
  }
})
