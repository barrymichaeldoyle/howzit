import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  query,
  type ActionCtx,
  type MutationCtx,
} from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'
import { isDay, shiftDay } from './lib/day'
import {
  authUrl,
  GARMIN_API,
  GARMIN_TOKEN_URL,
  garminPush,
  parseTokens,
  pkceChallenge,
  randomToken,
} from './lib/garmin'
import { cleanHealth, cleanNight } from './lib/health'
import { storeWeights, storeWorkouts } from './lib/healthStore'

// Garmin Connect, once the person connects it. Garmin pushes their daily
// figures, sleep, workouts and weigh-ins to `http.ts`, which hands them to
// `ingest` here. The only thing Howzit writes to Garmin is a planned
// workout the person sends to their watch, see `garminWorkouts.ts`.

// A connection not finished at Garmin within this long is dropped.
const START_TTL_MS = 15 * 60 * 1000
// Garmin sends late updates to earlier days. Older ones are not kept.
const KEEP_DAYS = 30

function clientId(): string {
  const id = process.env.GARMIN_CLIENT_ID
  if (id === undefined || id === '') {
    throw new Error('GARMIN_CLIENT_ID is not set on this deployment')
  }
  return id
}

function clientSecret(): string {
  const secret = process.env.GARMIN_CLIENT_SECRET
  if (secret === undefined || secret === '') {
    throw new Error('GARMIN_CLIENT_SECRET is not set on this deployment')
  }
  return secret
}

/** Where Garmin sends the person back to, the same on every call. */
function redirectUri(): string {
  return `${process.env.CONVEX_SITE_URL}/garmin/callback`
}

/** Whether Garmin is connected, for Profile. Null while signed out. */
export const status = query({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return null
    }
    const connection = await ctx.db
      .query('garminConnections')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .first()
    if (connection === null) {
      return { connected: false as const }
    }
    return {
      connected: true as const,
      // False can mean the wrong Garmin account, one with no watch on it.
      hasSent: connection.lastPushAt !== undefined,
      sharesHealth: connection.permissions.includes('HEALTH_EXPORT'),
      sharesActivities: connection.permissions.includes('ACTIVITY_EXPORT'),
      takesWorkouts: connection.permissions.includes('WORKOUT_IMPORT'),
    }
  },
})

const latestDay = v.union(v.string(), v.null())

/**
 * What has arrived from Garmin, for the screen that shows it. Each kind
 * gives the last day in the past 30 that has it, or null. Weigh-ins are
 * left out: once in the log they carry no mark of where they came from.
 */
export const shared = query({
  args: { today: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      connectedAt: v.number(),
      lastPushAt: v.union(v.number(), v.null()),
      sharesHealth: v.boolean(),
      sharesActivities: v.boolean(),
      latest: v.object({
        sleep: latestDay,
        steps: latestDay,
        active: latestDay,
        restingHr: latestDay,
        hrv: latestDay,
        workouts: latestDay,
      }),
    }),
  ),
  handler: async (ctx, { today }) => {
    const profile = await findProfile(ctx)
    if (profile === null || !isDay(today)) {
      return null
    }
    const connection = await ctx.db
      .query('garminConnections')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .first()
    if (connection === null) {
      return null
    }
    const oldest = shiftDay(today, -KEEP_DAYS)
    const days = await ctx.db
      .query('garminDays')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).gte('day', oldest),
      )
      .order('desc')
      .take(KEEP_DAYS + 2)
    const workouts = await ctx.db
      .query('workouts')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profile._id).gte('day', oldest),
      )
      .order('desc')
      .take(200)
    const last = (
      key: 'sleepMinutes' | 'steps' | 'activeKj' | 'restingHr' | 'hrvMs',
    ) => days.find((row) => row[key] !== undefined)?.day ?? null
    return {
      connectedAt: connection._creationTime,
      lastPushAt: connection.lastPushAt ?? null,
      sharesHealth: connection.permissions.includes('HEALTH_EXPORT'),
      sharesActivities: connection.permissions.includes('ACTIVITY_EXPORT'),
      latest: {
        sleep: last('sleepMinutes'),
        steps: last('steps'),
        active: last('activeKj'),
        restingHr: last('restingHr'),
        hrv: last('hrvMs'),
        workouts: workouts.find((one) => one.fromGarmin === true)?.day ?? null,
      },
    }
  },
})

export const begin = internalMutation({
  args: { state: v.string(), verifier: v.string() },
  handler: async (ctx, { state, verifier }) => {
    const profile = await requireProfile(ctx)
    const earlier = await ctx.db
      .query('garminStarts')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .take(10)
    for (const row of earlier) {
      await ctx.db.delete(row._id)
    }
    await ctx.db.insert('garminStarts', {
      profileId: profile._id,
      state,
      verifier,
      consentedAt: Date.now(),
    })
  },
})

/**
 * The person agreed on the phone to the coach reading their Garmin data.
 * Returns the Garmin page where they sign in and choose what to share.
 */
export const start = action({
  args: {},
  handler: async (ctx): Promise<string> => {
    const state = randomToken()
    const verifier = randomToken()
    await ctx.runMutation(internal.garmin.begin, { state, verifier })
    return authUrl({
      clientId: clientId(),
      challenge: await pkceChallenge(verifier),
      redirectUri: redirectUri(),
      state,
    })
  },
})

/** The start that `state` names, used up, or null when stale or unknown. */
export const claimStart = internalMutation({
  args: { state: v.string() },
  handler: async (ctx, { state }) => {
    const row = await ctx.db
      .query('garminStarts')
      .withIndex('by_state', (q) => q.eq('state', state))
      .first()
    if (row === null) {
      return null
    }
    await ctx.db.delete(row._id)
    if (Date.now() - row._creationTime > START_TTL_MS) {
      return null
    }
    return {
      profileId: row.profileId,
      verifier: row.verifier,
      consentedAt: row.consentedAt,
    }
  },
})

const tokens = {
  accessToken: v.string(),
  refreshToken: v.string(),
  accessExpiresAt: v.number(),
  refreshExpiresAt: v.number(),
}

export const saveConnection = internalMutation({
  args: {
    profileId: v.id('profiles'),
    garminUserId: v.string(),
    permissions: v.array(v.string()),
    consentedAt: v.number(),
    ...tokens,
  },
  handler: async (ctx, args) => {
    if ((await ctx.db.get(args.profileId)) === null) {
      return
    }
    // One Garmin account feeds one Howzit profile: the newest to connect.
    const holders = await ctx.db
      .query('garminConnections')
      .withIndex('by_garmin_user', (q) =>
        q.eq('garminUserId', args.garminUserId),
      )
      .take(10)
    const mine = await ctx.db
      .query('garminConnections')
      .withIndex('by_profile', (q) => q.eq('profileId', args.profileId))
      .take(10)
    for (const row of [...holders, ...mine]) {
      if ((await ctx.db.get(row._id)) !== null) {
        await ctx.db.delete(row._id)
      }
    }
    await ctx.db.insert('garminConnections', args)
  },
})

/** Finishes connecting, from the page Garmin redirects to. */
export async function finishConnecting(
  ctx: ActionCtx,
  state: string,
  code: string,
): Promise<boolean> {
  const begun = await ctx.runMutation(internal.garmin.claimStart, { state })
  if (begun === null) {
    return false
  }
  const response = await fetch(GARMIN_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId(),
      client_secret: clientSecret(),
      code,
      code_verifier: begun.verifier,
      redirect_uri: redirectUri(),
    }),
  })
  if (!response.ok) {
    console.error('Garmin token exchange failed', response.status)
    return false
  }
  const got = parseTokens(await response.json(), Date.now())
  if (got === null) {
    console.error('Garmin token exchange returned no tokens')
    return false
  }
  const headers = { Authorization: `Bearer ${got.accessToken}` }
  const idResponse = await fetch(`${GARMIN_API}/user/id`, { headers })
  const idBody: unknown = idResponse.ok ? await idResponse.json() : null
  const garminUserId =
    typeof idBody === 'object' &&
    idBody !== null &&
    'userId' in idBody &&
    typeof idBody.userId === 'string'
      ? idBody.userId
      : null
  if (garminUserId === null) {
    console.error('Garmin user id lookup failed', idResponse.status)
    return false
  }
  const permissionResponse = await fetch(`${GARMIN_API}/user/permissions`, {
    headers,
  })
  const permissionBody: unknown = permissionResponse.ok
    ? await permissionResponse.json()
    : null
  const permissions =
    typeof permissionBody === 'object' &&
    permissionBody !== null &&
    'permissions' in permissionBody &&
    Array.isArray(permissionBody.permissions)
      ? permissionBody.permissions.filter(
          (one): one is string => typeof one === 'string',
        )
      : []
  await ctx.runMutation(internal.garmin.saveConnection, {
    profileId: begun.profileId,
    garminUserId,
    permissions,
    consentedAt: begun.consentedAt,
    ...got,
  })
  return true
}

/** Deletes every Garmin figure kept for a profile, a batch at a time. */
async function deleteGarminDays(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
): Promise<void> {
  const rows = await ctx.db
    .query('garminDays')
    .withIndex('by_profile_and_day', (q) => q.eq('profileId', profileId))
    .take(500)
  for (const row of rows) {
    await ctx.db.delete(row._id)
  }
  if (rows.length === 500) {
    await ctx.scheduler.runAfter(0, internal.garmin.forgetDays, { profileId })
  }
}

export const forgetDays = internalMutation({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, { profileId }) => {
    await deleteGarminDays(ctx, profileId)
  },
})

/**
 * Removes the connection and the daily figures, and hands back the tokens
 * so Garmin can be told. Workouts and weigh-ins already in the log stay,
 * as with Apple Health: they are the person's log now.
 */
export const takeConnection = internalMutation({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, { profileId }) => {
    const rows = await ctx.db
      .query('garminConnections')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .take(10)
    for (const row of rows) {
      await ctx.db.delete(row._id)
    }
    await deleteGarminDays(ctx, profileId)
    const [row] = rows
    return row === undefined
      ? null
      : {
          accessToken: row.accessToken,
          refreshToken: row.refreshToken,
          accessExpiresAt: row.accessExpiresAt,
          refreshExpiresAt: row.refreshExpiresAt,
        }
  },
})

type Tokens = {
  accessToken: string
  refreshToken: string
  accessExpiresAt: number
  refreshExpiresAt: number
}

/** Tokens with a usable access token, refreshed first when it has run out. */
async function freshTokens(held: Tokens): Promise<Tokens | null> {
  const now = Date.now()
  if (held.accessExpiresAt > now) {
    return held
  }
  if (held.refreshExpiresAt <= now) {
    return null
  }
  const response = await fetch(GARMIN_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: clientId(),
      client_secret: clientSecret(),
      refresh_token: held.refreshToken,
    }),
  })
  if (!response.ok) {
    return null
  }
  return parseTokens(await response.json(), now)
}

async function freshAccessToken(held: Tokens): Promise<string | null> {
  return (await freshTokens(held))?.accessToken ?? null
}

export const connectionOf = internalQuery({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, { profileId }) =>
    await ctx.db
      .query('garminConnections')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .first(),
})

export const storeTokens = internalMutation({
  args: { connectionId: v.id('garminConnections'), ...tokens },
  handler: async (ctx, { connectionId, ...fresh }) => {
    if ((await ctx.db.get(connectionId)) !== null) {
      await ctx.db.patch(connectionId, fresh)
    }
  },
})

/**
 * A usable access token for the person's Garmin and what they let Howzit
 * do, or null when Garmin is not connected or the connection has lapsed.
 * A refreshed token is saved, since Garmin may replace the refresh token.
 */
export async function garminAccess(
  ctx: ActionCtx,
  profileId: Id<'profiles'>,
): Promise<{ token: string; permissions: string[] } | null> {
  const connection = await ctx.runQuery(internal.garmin.connectionOf, {
    profileId,
  })
  if (connection === null) {
    return null
  }
  const fresh = await freshTokens(connection)
  if (fresh === null) {
    return null
  }
  if (fresh.accessToken !== connection.accessToken) {
    await ctx.runMutation(internal.garmin.storeTokens, {
      connectionId: connection._id,
      ...fresh,
    })
  }
  return { token: fresh.accessToken, permissions: connection.permissions }
}

/** Tells Garmin to stop sending this person's data. */
async function deregister(held: Tokens | null): Promise<void> {
  if (held === null) {
    return
  }
  const token = await freshAccessToken(held)
  if (token === null) {
    // Garmin stops on its own once the refresh token runs out.
    console.error('Garmin token lapsed before it could be deregistered')
    return
  }
  const response = await fetch(`${GARMIN_API}/user/registration`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok && response.status !== 404) {
    console.error('Garmin deregistration failed', response.status)
  }
}

export const profileOf = internalQuery({
  args: {},
  handler: async (ctx) => (await findProfile(ctx))?._id ?? null,
})

/** Stops reading Garmin and deletes the figures kept from it. */
export const disconnect = action({
  args: {},
  handler: async (ctx) => {
    const profileId = await ctx.runQuery(internal.garmin.profileOf, {})
    if (profileId === null) {
      throw new ConvexError('Sign in again to change this')
    }
    const held = await ctx.runMutation(internal.garmin.takeConnection, {
      profileId,
    })
    await deregister(held)
  },
})

/** The same, for an account being deleted. */
export const forgetProfile = internalAction({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, { profileId }) => {
    const held = await ctx.runMutation(internal.garmin.takeConnection, {
      profileId,
    })
    await deregister(held)
  },
})

/** Stores one push from Garmin. Called from `http.ts`. */
export const ingest = internalMutation({
  args: { push: garminPush },
  handler: async (ctx, { push }) => {
    const serverDay = new Date(Date.now()).toISOString().slice(0, 10)
    const newest = shiftDay(serverDay, 1)
    const oldest = shiftDay(serverDay, -KEEP_DAYS)
    const inRange = (day: string) =>
      isDay(day) && day <= newest && day >= oldest

    const connectionByGarminUser = async (garminUserId: string) =>
      await ctx.db
        .query('garminConnections')
        .withIndex('by_garmin_user', (q) => q.eq('garminUserId', garminUserId))
        .first()

    for (const userId of push.deregistered) {
      const connection = await connectionByGarminUser(userId)
      if (connection !== null) {
        await ctx.db.delete(connection._id)
        await deleteGarminDays(ctx, connection.profileId)
      }
    }

    for (const { userId, permissions } of push.permissions) {
      const connection = await connectionByGarminUser(userId)
      if (connection !== null) {
        await ctx.db.patch(connection._id, { permissions })
      }
    }

    for (const update of push.updates) {
      const connection = await connectionByGarminUser(update.userId)
      if (connection === null) {
        // Without this line, data for nobody we know leaves no trace.
        console.warn('Garmin sent data for an account that is not connected')
        continue
      }
      const profileId = connection.profileId
      if ((await ctx.db.get(profileId)) === null) {
        // The account was deleted and Garmin has not caught up yet.
        await ctx.db.delete(connection._id)
        continue
      }
      await ctx.db.patch(connection._id, { lastPushAt: Date.now() })
      for (const { day, figures } of update.days) {
        if (!inRange(day)) {
          continue
        }
        const night = cleanNight(figures.night)
        const clean = {
          ...cleanHealth(figures),
          ...(night === undefined ? {} : { night }),
        }
        const existing = await ctx.db
          .query('garminDays')
          .withIndex('by_profile_and_day', (q) =>
            q.eq('profileId', profileId).eq('day', day),
          )
          .unique()
        if (existing !== null) {
          await ctx.db.patch(existing._id, {
            ...clean,
            // A new total with no shape clears the old night's shape.
            ...(clean.sleepMinutes !== undefined && night === undefined
              ? { night: undefined }
              : {}),
          })
        } else if (Object.keys(clean).length > 0) {
          await ctx.db.insert('garminDays', { profileId, day, ...clean })
        }
      }
      await storeWorkouts(
        ctx,
        profileId,
        update.workouts.filter((workout) => inRange(workout.day)),
        'garmin',
      )
      await storeWeights(
        ctx,
        profileId,
        update.weights.filter((weight) => inRange(weight.day)),
      )
    }
  },
})
