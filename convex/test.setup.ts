/// <reference types="vite/client" />
import { beforeEach, vi } from 'vitest'

// convex-test needs every function module, including `_generated`. Tests and
// type declarations are left out.
export const modules = import.meta.glob([
  './**/*.ts',
  './**/*.js',
  '!./**/*.test.ts',
  '!./**/*.d.ts',
])

/**
 * The instant every test runs at. Days in the tests are written out, and
 * the server rejects a day that is not close to its own clock.
 */
export const TEST_NOW = new Date('2026-12-11T10:00:00Z')

beforeEach(() => {
  vi.setSystemTime(TEST_NOW)
})
