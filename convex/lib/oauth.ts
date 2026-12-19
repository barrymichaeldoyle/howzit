import { isRecord } from './mcp'

const CLERK_API = 'https://api.clerk.com/v1'

/**
 * The Clerk user behind an OAuth access token, or null if Clerk does not
 * vouch for it. Clerk is the authorisation server: it runs the consent
 * screen, registers MCP clients dynamically and issues the tokens. Howzit
 * only has to ask whether one is still good.
 *
 * `fetch` is a parameter so the tests can stand in for Clerk.
 */
export async function verifyClerkOAuthToken(
  token: string,
  secretKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  return (
    (await verifyClerkOAuthGrant(token, secretKey, fetchFn))?.userId ?? null
  )
}

/** Who a token acts for, and the OAuth app it was issued to. */
export type OAuthGrant = { userId: string; clientId: string | null }

/**
 * The same check, keeping the OAuth app the token was issued to. Every
 * assistant that connects registers its own app with Clerk, so this tells
 * one connector of a person's from another.
 */
export async function verifyClerkOAuthGrant(
  token: string,
  secretKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<OAuthGrant | null> {
  const response = await fetchFn(
    `${CLERK_API}/oauth_applications/access_tokens/verify`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ access_token: token }),
    },
  )
  if (!response.ok) {
    // 404 is Clerk's answer for a token it does not know. Anything worse
    // is logged, since it means nobody can connect over OAuth right now.
    if (response.status >= 500 || response.status === 401) {
      console.error(`Clerk token verification failed: ${response.status}`)
    }
    return null
  }
  return grantOf(await response.json())
}

/** The user and OAuth app of a verified token, or null as `subjectOf`. */
export function grantOf(body: unknown): OAuthGrant | null {
  const userId = subjectOf(body)
  if (userId === null || !isRecord(body)) {
    return null
  }
  const clientId = body['client_id']
  return {
    userId,
    clientId: typeof clientId === 'string' && clientId !== '' ? clientId : null,
  }
}

/** The subject of a verified token, unless it has expired or been revoked. */
export function subjectOf(body: unknown): string | null {
  if (!isRecord(body)) {
    return null
  }
  const { subject, revoked, expired } = body
  if (revoked === true || expired === true) {
    return null
  }
  // Clerk users are `user_...`. A machine or an organisation is not a person
  // with a log.
  return typeof subject === 'string' && subject.startsWith('user_')
    ? subject
    : null
}
