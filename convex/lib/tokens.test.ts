import { describe, expect, test } from 'vitest'
import {
  bearerToken,
  cleanTokenName,
  generateAccessToken,
  hashAccessToken,
  isAccessToken,
  TOKEN_PREFIX,
  tokenHint,
} from './tokens'

describe('generateAccessToken', () => {
  test('is prefixed, URL-safe and long enough', () => {
    const token = generateAccessToken()
    expect(token.startsWith(TOKEN_PREFIX)).toBe(true)
    // 32 bytes is 43 base64url characters without padding.
    expect(token.slice(TOKEN_PREFIX.length)).toMatch(/^[\w-]{43}$/)
    expect(isAccessToken(token)).toBe(true)
  })

  test('never repeats', () => {
    const tokens = new Set(Array.from({ length: 100 }, generateAccessToken))
    expect(tokens.size).toBe(100)
  })
})

describe('hashAccessToken', () => {
  test('is SHA-256 in hex', async () => {
    // The FIPS 180-2 test vector for "abc".
    expect(await hashAccessToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })
})

describe('isAccessToken', () => {
  test('tells a Howzit token from an OAuth one', () => {
    expect(isAccessToken('oat_abc')).toBe(false)
    expect(isAccessToken('eyJhbGciOi.x.y')).toBe(false)
  })
})

describe('tokenHint', () => {
  test('is the last four characters', () => {
    expect(tokenHint('howzit_pat_abcdWXYZ')).toBe('WXYZ')
  })
})

describe('cleanTokenName', () => {
  test('trims and collapses whitespace', () => {
    expect(cleanTokenName('  Grok   on my phone ')).toBe('Grok on my phone')
  })

  test('falls back to a default when blank', () => {
    expect(cleanTokenName('   ')).toBe('AI assistant')
  })

  test('is capped at 60 characters', () => {
    expect(cleanTokenName('x'.repeat(100))).toHaveLength(60)
  })
})

describe('bearerToken', () => {
  test('reads the token from the header', () => {
    expect(bearerToken('Bearer abc.def')).toBe('abc.def')
  })

  test('the scheme is case-insensitive', () => {
    expect(bearerToken('bearer abc')).toBe('abc')
  })

  test('anything else is no token', () => {
    expect(bearerToken(null)).toBeNull()
    expect(bearerToken('')).toBeNull()
    expect(bearerToken('Basic dXNlcjpwYXNz')).toBeNull()
    expect(bearerToken('Bearer ')).toBeNull()
    expect(bearerToken('Bearer two tokens')).toBeNull()
  })
})
