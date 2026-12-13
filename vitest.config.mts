import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const from = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  resolve: {
    // The same aliases as `tsconfig.json`, most specific first.
    alias: [
      { find: '@/convex', replacement: from('./convex') },
      { find: '@', replacement: from('./src') },
    ],
  },
  test: {
    // convex-test runs functions in the same runtime Convex does.
    environment: 'edge-runtime',
    setupFiles: ['convex/test.setup.ts'],
    include: ['convex/**/*.test.ts', 'src/**/*.test.ts'],
    server: { deps: { inline: ['convex-test'] } },
  },
})
