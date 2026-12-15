import { httpRouter } from 'convex/server'
import { internal } from './_generated/api'
import { httpAction } from './_generated/server'
import { finishConnecting } from './garmin'
import {
  authorizationServer,
  handleGet,
  handleOptions,
  handlePost,
  protectedResource,
} from './mcp'
import { APP_ICON_PNG } from './lib/appIcon'
import { purchaseChange } from './lib/purchase'
import { readSvixHeaders, verifySvixSignature } from './lib/svix'

const http = httpRouter()

// The icon Garmin shows when someone connects their account to Howzit.
http.route({
  path: '/garmin/icon.png',
  method: 'GET',
  handler: httpAction(async () => {
    const bytes = Uint8Array.from(atob(APP_ICON_PNG), (char) =>
      char.charCodeAt(0),
    )
    return new Response(bytes, {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=86400',
      },
    })
  }),
})

// Garmin sends the person here after they choose what to share. The app
// waits on its own scheme, so the answer goes back as a redirect to it.
http.route({
  path: '/garmin/callback',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url)
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    let connected = false
    if (code !== null && state !== null) {
      try {
        connected = await finishConnecting(ctx, state, code)
      } catch (error) {
        console.error('Garmin connection failed', error)
      }
    }
    return new Response(null, {
      status: 302,
      headers: {
        Location: `howzit://garmin?result=${connected ? 'connected' : 'failed'}`,
      },
    })
  }),
})

// Garmin pushes data here as it syncs. Pushes carry no signature, so the
// URL holds a key only Garmin's endpoint settings know. Garmin wants a 200
// before any work is done, so the work is scheduled.
http.route({
  path: '/garmin/push',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const key = process.env.GARMIN_PUSH_KEY
    if (key === undefined || key === '') {
      console.error('GARMIN_PUSH_KEY is not set on this deployment')
      return new Response('Not set up', { status: 503 })
    }
    if (new URL(request.url).searchParams.get('key') !== key) {
      return new Response('Not allowed', { status: 401 })
    }
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return new Response('Not JSON', { status: 400 })
    }
    await ctx.scheduler.runAfter(0, internal.garmin.ingest, { body })
    return new Response(null, { status: 200 })
  }),
})

// RevenueCat calls this when a subscription starts, renews or ends. It
// sends the secret set in its dashboard as the Authorization header.
http.route({
  path: '/revenuecat',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.REVENUECAT_WEBHOOK_SECRET
    if (secret === undefined || secret === '') {
      return new Response('Not set up', { status: 503 })
    }
    if (request.headers.get('Authorization') !== `Bearer ${secret}`) {
      return new Response('Not allowed', { status: 401 })
    }
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return new Response('Not JSON', { status: 400 })
    }
    const change = purchaseChange(body)
    if (change !== null) {
      await ctx.runMutation(internal.access.fromPurchase, change)
    }
    // Anything not understood is acknowledged, or it is sent again for days.
    return new Response(null, { status: 200 })
  }),
})

// Clerk calls this when an account is deleted, however that happened: from
// its own account screen in the app, its dashboard or its API. Without it
// the person would be gone from Clerk while their health data stayed here.
http.route({
  path: '/clerk',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const secret = process.env.CLERK_WEBHOOK_SECRET
    if (secret === undefined || secret === '') {
      // A 500 is retried, so the event survives until the secret is set.
      console.error('CLERK_WEBHOOK_SECRET is not set on this deployment')
      return new Response('Not set up', { status: 500 })
    }
    const headers = readSvixHeaders(request.headers)
    if (headers === null) {
      return new Response('Missing Svix headers', { status: 400 })
    }
    const body = await request.text()
    const verified = await verifySvixSignature({
      secret,
      headers,
      body,
      now: Date.now(),
    })
    if (!verified) {
      return new Response('Not allowed', { status: 401 })
    }
    const userId = deletedUserId(body)
    if (userId !== null) {
      await ctx.runMutation(internal.account.deleteForClerkUser, { userId })
    }
    // Any other event is acknowledged, or it is sent again for days.
    return new Response(null, { status: 200 })
  }),
})

/** The Clerk user a `user.deleted` event names, or null for anything else. */
function deletedUserId(body: string): string | null {
  let event: unknown
  try {
    event = JSON.parse(body)
  } catch {
    return null
  }
  if (typeof event !== 'object' || event === null) {
    return null
  }
  const { type, data } = event as { type?: unknown; data?: unknown }
  if (type !== 'user.deleted' || typeof data !== 'object' || data === null) {
    return null
  }
  const { id } = data as { id?: unknown }
  return typeof id === 'string' ? id : null
}

// The MCP endpoint, which lets an AI assistant read and change someone's
// log and plan. See "AI assistants" in the README.
http.route({ path: '/mcp', method: 'POST', handler: handlePost })
http.route({ path: '/mcp', method: 'GET', handler: handleGet })
http.route({ path: '/mcp', method: 'OPTIONS', handler: handleOptions })

// OAuth discovery. RFC 9728 puts the resource's own path after the
// well-known prefix, and some clients only try the bare form, so both.
for (const path of [
  '/.well-known/oauth-protected-resource',
  '/.well-known/oauth-protected-resource/mcp',
]) {
  http.route({ path, method: 'GET', handler: protectedResource })
  http.route({ path, method: 'OPTIONS', handler: handleOptions })
}
http.route({
  path: '/.well-known/oauth-authorization-server',
  method: 'GET',
  handler: authorizationServer,
})

export default http
