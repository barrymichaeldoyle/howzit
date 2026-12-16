'use node'

import { createSign } from 'node:crypto'
import { connect } from 'node:http2'
import { v } from 'convex/values'
import { internal } from './_generated/api'
import { internalAction } from './_generated/server'
import { apnsHost, isDeadToken, topicFor, type Device } from './lib/widgetPush'

// Apple accepts a provider token for an hour and refuses one refreshed
// more than every 20 minutes.
const AUTH_REUSE_MS = 40 * 60 * 1000
const PAYLOAD = JSON.stringify({ aps: { 'content-changed': true } })

function base64url(value: Buffer | string): string {
  return Buffer.from(value).toString('base64url')
}

function signAuth(
  key: string,
  keyId: string,
  teamId: string,
  at: number,
): string {
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: keyId }))
  const claims = base64url(
    JSON.stringify({ iss: teamId, iat: Math.floor(at / 1000) }),
  )
  const signer = createSign('SHA256')
  signer.update(`${header}.${claims}`)
  const signature = signer.sign({ key, dsaEncoding: 'ieee-p1363' })
  return `${header}.${claims}.${base64url(signature)}`
}

type Sent = { status: number; reason?: string }

function post(
  host: string,
  token: string,
  topic: string,
  jwt: string,
): Promise<Sent> {
  return new Promise((resolve, reject) => {
    const session = connect(`https://${host}`)
    session.on('error', reject)
    const request = session.request({
      ':method': 'POST',
      ':path': `/3/device/${token}`,
      authorization: `bearer ${jwt}`,
      'apns-push-type': 'widgets',
      'apns-topic': topic,
      'content-type': 'application/json',
    })
    let status = 0
    let body = ''
    request.setEncoding('utf8')
    request.on('response', (headers) => {
      status = Number(headers[':status'])
    })
    request.on('data', (chunk: string) => {
      body += chunk
    })
    request.on('end', () => {
      session.close()
      let reason: string | undefined
      try {
        reason = (JSON.parse(body) as { reason?: string }).reason
      } catch {
        // An empty body means it went through.
      }
      resolve(reason === undefined ? { status } : { status, reason })
    })
    request.on('error', (error) => {
      session.close()
      reject(error)
    })
    request.end(PAYLOAD)
  })
}

/** Tells WidgetKit on each of a person's devices that today changed. */
export const send = internalAction({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, { profileId }) => {
    const key = process.env.APNS_KEY
    const keyId = process.env.APNS_KEY_ID
    const teamId = process.env.APNS_TEAM_ID
    const tokens = await ctx.runMutation(internal.widgetPush.take, {
      profileId,
    })
    if (!key || !keyId || !teamId || tokens.length === 0) {
      return
    }
    const now = Date.now()
    let auth = await ctx.runQuery(internal.widgetPush.auth, {})
    if (auth === null || now - auth.issuedAt > AUTH_REUSE_MS) {
      auth = { jwt: signAuth(key, keyId, teamId, now), issuedAt: now }
      await ctx.runMutation(internal.widgetPush.storeAuth, auth)
    }
    for (const { token, device, sandbox } of tokens) {
      try {
        const sent = await post(
          apnsHost(sandbox),
          token,
          topicFor(device as Device),
          auth.jwt,
        )
        if (isDeadToken(sent.status, sent.reason)) {
          await ctx.runMutation(internal.widgetPush.drop, { token })
        } else if (sent.status !== 200) {
          console.warn('Widget push refused', sent.status, sent.reason)
        }
      } catch (error) {
        console.warn('Widget push failed', error)
      }
    }
  },
})
