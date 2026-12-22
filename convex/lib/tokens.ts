/**
 * Every Howzit token starts with this, so a request can tell one from a Clerk
 * OAuth token without a database read, and so a token pasted somewhere it
 * should not be is recognisable to secret scanners.
 */
export const TOKEN_PREFIX = 'howzit_pat_'

/** 32 random bytes, which is more guessing than anyone will ever do. */
const TOKEN_BYTES = 32

export function isAccessToken(token: string): boolean {
  return token.startsWith(TOKEN_PREFIX)
}

export function generateAccessToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TOKEN_BYTES))
  return TOKEN_PREFIX + base64Url(bytes)
}

/** SHA-256 as lowercase hex. The database stores this, never the token. */
export async function hashAccessToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  )
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

/** Enough of the end to tell tokens apart in a list, not enough to use. */
export function tokenHint(token: string): string {
  return token.slice(-4)
}

/** What a token is called when the person gives it no name. */
export const UNNAMED = 'AI assistant'

/** A token name as typed, trimmed, or a plain default. */
export function cleanTokenName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ').slice(0, 60)
  return trimmed || UNNAMED
}

/**
 * The token from an `Authorization: Bearer ...` header, or null. The scheme
 * is case-insensitive, as RFC 6750 says it is.
 */
export function bearerToken(header: string | null): string | null {
  const match = header?.match(/^Bearer\s+(\S+)\s*$/i)
  return match?.[1] ?? null
}

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}
