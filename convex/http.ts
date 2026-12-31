import { httpRouter, type FunctionArgs } from 'convex/server'
import { ConvexError } from 'convex/values'
import { internal } from './_generated/api'
import { httpAction } from './_generated/server'
import {
  adminProtectedResource,
  handleAdminGet,
  handleAdminOptions,
  handleAdminPost,
} from './adminMcp'
import { finishConnecting } from './garmin'
import { glanceOwner } from './glance'
import {
  authorizationServer,
  handleGet,
  handleOptions,
  handlePost,
  protectedResource,
} from './mcp'
import { APP_ICON_PNG } from './lib/appIcon'
import { parsePush } from './lib/garmin'
import { purchaseChange } from './lib/purchase'
import { readSvixHeaders, verifySvixSignature } from './lib/svix'

const http = httpRouter()

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  })
}

// Today's figures for the home screen widgets and the watch. They carry a
// key the phone issued, not a Clerk session. The device sends its own
// calendar day, since the server does not know the person's timezone.
http.route({
  path: '/glance/today',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const profileId = await glanceOwner(ctx, request)
    if (profileId === null) {
      return json({ error: 'signed-out' }, 401)
    }
    const day = new URL(request.url).searchParams.get('day') ?? ''
    const glance = await ctx.runQuery(internal.glance.today, { profileId, day })
    return glance === null ? json({ error: 'bad-day' }, 400) : json(glance)
  }),
})

// A message to the coach from the watch. The reply lands in the chat on
// the phone, and the watch reads it back through `/glance/today`.
http.route({
  path: '/glance/say',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const profileId = await glanceOwner(ctx, request)
    if (profileId === null) {
      return json({ error: 'signed-out' }, 401)
    }
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return json({ error: 'Send JSON' }, 400)
    }
    const { text, day, localTime } = (body ?? {}) as Record<string, unknown>
    if (
      typeof text !== 'string' ||
      typeof day !== 'string' ||
      typeof localTime !== 'string'
    ) {
      return json({ error: 'Send text, day and localTime' }, 400)
    }
    try {
      await ctx.runMutation(internal.glance.say, {
        profileId,
        text,
        day,
        localTime,
      })
    } catch (error) {
      // The limits explain themselves, so the watch can show the words.
      if (error instanceof ConvexError && typeof error.data === 'string') {
        return json({ error: error.data }, 422)
      }
      throw error
    }
    return json({ ok: true })
  }),
})

// The gym session on the watch: today's planned session, or the sets
// logged today, to tick off and change from the wrist. See `watchGym.ts`.
http.route({
  path: '/glance/gym',
  method: 'GET',
  handler: httpAction(async (ctx, request) => {
    const profileId = await glanceOwner(ctx, request)
    if (profileId === null) {
      return json({ error: 'signed-out' }, 401)
    }
    const day = new URL(request.url).searchParams.get('day') ?? ''
    const session = await ctx.runQuery(internal.watchGym.session, {
      profileId,
      day,
    })
    return json({ session })
  }),
})

// A write from the watch's gym session. The mutation's own validators
// check the fields, so the body is passed on as it came.
type GymWrite =
  | typeof internal.watchGym.sets
  | typeof internal.watchGym.cardio
  | typeof internal.watchGym.finish

function gymWrite(path: string, write: GymWrite) {
  http.route({
    path,
    method: 'POST',
    handler: httpAction(async (ctx, request) => {
      const profileId = await glanceOwner(ctx, request)
      if (profileId === null) {
        return json({ error: 'signed-out' }, 401)
      }
      let body: unknown
      try {
        body = await request.json()
      } catch {
        return json({ error: 'Send JSON' }, 400)
      }
      if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        return json({ error: 'Send an object' }, 400)
      }
      const args = { ...body, profileId } as FunctionArgs<GymWrite>
      try {
        await ctx.runMutation(write, args)
      } catch (error) {
        // The limits explain themselves, so the watch can show the words.
        if (error instanceof ConvexError && typeof error.data === 'string') {
          return json({ error: error.data }, 422)
        }
        return json({ error: 'That did not save. Try on your phone.' }, 400)
      }
      return json({ ok: true })
    }),
  })
}

gymWrite('/glance/gym/sets', internal.watchGym.sets)
gymWrite('/glance/gym/cardio', internal.watchGym.cardio)
gymWrite('/glance/gym/finish', internal.watchGym.finish)

// The push token WidgetKit gave a widget extension on the phone or the
// watch, so changes on the server reload the widgets straight away.
http.route({
  path: '/glance/widget-token',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const profileId = await glanceOwner(ctx, request)
    if (profileId === null) {
      return json({ error: 'signed-out' }, 401)
    }
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return json({ error: 'Send JSON' }, 400)
    }
    const { token, device, sandbox, widgets } = (body ?? {}) as Record<
      string,
      unknown
    >
    if (
      typeof token !== 'string' ||
      (device !== 'phone' && device !== 'watch') ||
      typeof sandbox !== 'boolean' ||
      typeof widgets !== 'number'
    ) {
      return json({ error: 'Send token, device, sandbox and widgets' }, 400)
    }
    const stored = await ctx.runMutation(internal.widgetPush.register, {
      profileId,
      token,
      device,
      sandbox,
      widgets,
    })
    return stored ? json({ ok: true }) : json({ error: 'bad-token' }, 400)
  }),
})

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

// The address to give Garmin is this prefix and then the key. Its portal
// shows a saved address without the query string, so a key kept there
// cannot be checked.
const GARMIN_PUSH_PREFIX = '/garmin/push/'

// Garmin pushes data here as it syncs. Pushes carry no signature, so the
// URL holds a key only Garmin's endpoint settings know. Garmin wants a 200
// before any work is done, so the work is scheduled.
const garminPush = httpAction(async (ctx, request) => {
  const key = process.env.GARMIN_PUSH_KEY
  if (key === undefined || key === '') {
    console.error('GARMIN_PUSH_KEY is not set on this deployment')
    return new Response('Not set up', { status: 503 })
  }
  const url = new URL(request.url)
  const given = url.pathname.startsWith(GARMIN_PUSH_PREFIX)
    ? url.pathname.slice(GARMIN_PUSH_PREFIX.length)
    : url.searchParams.get('key')
  if (given !== key) {
    // The likely cause is an address in Garmin's portal with an old key,
    // which otherwise looks the same as Garmin sending nothing.
    console.warn('Garmin push turned away: wrong or missing key')
    return new Response('Not allowed', { status: 401 })
  }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return new Response('Not JSON', { status: 400 })
  }
  // Parsed here, not in the mutation: Garmin sends samples as an object with
  // a key per reading, and Convex takes no argument with over 1024 fields.
  await ctx.scheduler.runAfter(0, internal.garmin.ingest, {
    push: parsePush(body),
  })
  return new Response(null, { status: 200 })
})

http.route({
  pathPrefix: GARMIN_PUSH_PREFIX,
  method: 'POST',
  handler: garminPush,
})
http.route({ path: '/garmin/push', method: 'POST', handler: garminPush })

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

// The admin MCP endpoint, which reads across everyone's data for the
// people running Howzit. Off unless ADMIN_USER_IDS is set. See "Admin
// access" in the README.
http.route({ path: '/admin/mcp', method: 'POST', handler: handleAdminPost })
http.route({ path: '/admin/mcp', method: 'GET', handler: handleAdminGet })
http.route({
  path: '/admin/mcp',
  method: 'OPTIONS',
  handler: handleAdminOptions,
})
http.route({
  path: '/.well-known/oauth-protected-resource/admin/mcp',
  method: 'GET',
  handler: adminProtectedResource,
})

http.route({
  path: '/.well-known/oauth-authorization-server',
  method: 'GET',
  handler: authorizationServer,
})

export default http
