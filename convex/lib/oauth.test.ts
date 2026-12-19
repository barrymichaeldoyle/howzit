import { describe, expect, test } from 'vitest'
import {
  grantOf,
  subjectOf,
  verifyClerkOAuthGrant,
  verifyClerkOAuthToken,
} from './oauth'

/** The shape Clerk's verify endpoint answers with, trimmed to what we read. */
const VERIFIED = {
  object: 'clerk_idp_oauth_access_token',
  id: 'oat_123',
  client_id: 'client_abc',
  subject: 'user_barry',
  scopes: ['profile', 'email'],
  revoked: false,
  expired: false,
}

function fakeClerk(status: number, body: unknown) {
  const seen: { url: string; init: RequestInit | undefined }[] = []
  const fetchFn = (async (url: string, init?: RequestInit) => {
    seen.push({ url, init })
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetchFn, seen }
}

describe('subjectOf', () => {
  test('is the user behind a live token', () => {
    expect(subjectOf(VERIFIED)).toBe('user_barry')
  })

  test('a revoked or expired token has nobody behind it', () => {
    expect(subjectOf({ ...VERIFIED, revoked: true })).toBeNull()
    expect(subjectOf({ ...VERIFIED, expired: true })).toBeNull()
  })

  test('only a user can have a kitchen', () => {
    expect(subjectOf({ ...VERIFIED, subject: 'mch_robot' })).toBeNull()
    expect(subjectOf({ ...VERIFIED, subject: 42 })).toBeNull()
    expect(subjectOf(null)).toBeNull()
  })
})

describe('verifyClerkOAuthToken', () => {
  test('asks Clerk with the secret key and returns the subject', async () => {
    const { fetchFn, seen } = fakeClerk(200, VERIFIED)
    expect(await verifyClerkOAuthToken('oat_123', 'sk_test_x', fetchFn)).toBe(
      'user_barry',
    )
    expect(seen).toHaveLength(1)
    expect(seen[0]?.url).toBe(
      'https://api.clerk.com/v1/oauth_applications/access_tokens/verify',
    )
    expect(seen[0]?.init?.headers).toMatchObject({
      Authorization: 'Bearer sk_test_x',
    })
    expect(JSON.parse(String(seen[0]?.init?.body))).toEqual({
      access_token: 'oat_123',
    })
  })

  test('a token Clerk does not know is nobody', async () => {
    const { fetchFn } = fakeClerk(404, { errors: [] })
    expect(await verifyClerkOAuthToken('oat_nope', 'sk', fetchFn)).toBeNull()
  })
})

describe('grantOf', () => {
  test('keeps the OAuth app the token was issued to', () => {
    expect(grantOf(VERIFIED)).toEqual({
      userId: 'user_barry',
      clientId: 'client_abc',
    })
  })

  test('has no app when Clerk names none', () => {
    const { client_id: _clientId, ...rest } = VERIFIED
    expect(grantOf(rest)).toEqual({ userId: 'user_barry', clientId: null })
  })

  test('has nobody behind a revoked token', () => {
    expect(grantOf({ ...VERIFIED, revoked: true })).toBeNull()
  })
})

describe('verifyClerkOAuthGrant', () => {
  test('returns the user and the app', async () => {
    const { fetchFn } = fakeClerk(200, VERIFIED)
    expect(await verifyClerkOAuthGrant('oat_123', 'sk', fetchFn)).toEqual({
      userId: 'user_barry',
      clientId: 'client_abc',
    })
  })
})
