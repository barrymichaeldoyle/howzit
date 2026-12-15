import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import {
  action,
  internalMutation,
  internalQuery,
  type ActionCtx,
} from './_generated/server'
import { findProfile } from './lib/auth'
import { isDay } from './lib/day'
import { dayTargetOf, trainingOn } from './lib/dayEnergy'
import { glanceOf } from './lib/glance'
import { hashKey, newKey } from './lib/glanceKey'
import { sendMessage } from './lib/sendMessage'

// A person has a phone and maybe a watch, which share one key. A few more
// cover a new phone before the old one is wiped.
const MAX_KEYS = 4

export const store = internalMutation({
  args: { hash: v.string() },
  handler: async (ctx, { hash }) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      throw new ConvexError('Sign in first')
    }
    const keys = await ctx.db
      .query('glanceKeys')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .order('asc')
      .take(MAX_KEYS + 4)
    for (const old of keys.slice(0, Math.max(0, keys.length - MAX_KEYS + 1))) {
      await ctx.db.delete(old._id)
    }
    await ctx.db.insert('glanceKeys', { profileId: profile._id, hash })
  },
})

/**
 * A new key for this phone's widgets and watch. Only its hash is kept, so
 * the key itself is returned once, here.
 */
export const issue = action({
  args: {},
  handler: async (ctx): Promise<string> => {
    const key = newKey()
    await ctx.runMutation(internal.glance.store, { hash: await hashKey(key) })
    return key
  },
})

export const drop = internalMutation({
  args: { hash: v.string() },
  handler: async (ctx, { hash }) => {
    const row = await ctx.db
      .query('glanceKeys')
      .withIndex('by_hash', (q) => q.eq('hash', hash))
      .unique()
    if (row !== null) {
      await ctx.db.delete(row._id)
    }
  },
})

/**
 * Stops a key working, on sign out. Holding the key is the permission, so
 * this works after the Clerk session has gone.
 */
export const revoke = action({
  args: { key: v.string() },
  handler: async (ctx, { key }) => {
    await ctx.runMutation(internal.glance.drop, { hash: await hashKey(key) })
  },
})

export const owner = internalQuery({
  args: { hash: v.string() },
  handler: async (ctx, { hash }) => {
    const row = await ctx.db
      .query('glanceKeys')
      .withIndex('by_hash', (q) => q.eq('hash', hash))
      .unique()
    return row?.profileId ?? null
  },
})

/** Today's figures for a widget or the watch. */
export const today = internalQuery({
  args: { profileId: v.id('profiles'), day: v.string() },
  handler: async (ctx, { profileId, day }) => {
    const profile = await ctx.db.get(profileId)
    if (profile === null || !isDay(day)) {
      return null
    }
    const entries = await ctx.db
      .query('entries')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).eq('day', day),
      )
      .take(200)
    const plans = await ctx.db
      .query('plans')
      .withIndex('by_profile_and_day', (q) =>
        q.eq('profileId', profileId).eq('day', day),
      )
      .take(100)
    const reply = await ctx.db
      .query('messages')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .order('desc')
      .take(1)
    return glanceOf({
      day,
      unit: profile.energyUnit,
      target: dayTargetOf(profile, await trainingOn(ctx, profile, day)),
      targetProteinG: profile.targetProteinG ?? null,
      entries,
      plans,
      latest: reply[0] ?? null,
    })
  },
})

export const say = internalMutation({
  args: {
    profileId: v.id('profiles'),
    text: v.string(),
    day: v.string(),
    localTime: v.string(),
  },
  handler: async (ctx, { profileId, ...message }) => {
    const profile = await ctx.db.get(profileId)
    if (profile === null) {
      throw new ConvexError('Sign in on your phone first')
    }
    await sendMessage(ctx, profile, message)
  },
})

export const touch = internalMutation({
  args: { hash: v.string() },
  handler: async (ctx, { hash }) => {
    const row = await ctx.db
      .query('glanceKeys')
      .withIndex('by_hash', (q) => q.eq('hash', hash))
      .unique()
    // Written at most hourly, so a widget refreshing does not churn rows.
    if (row !== null && Date.now() - (row.usedAt ?? 0) > 60 * 60 * 1000) {
      await ctx.db.patch(row._id, { usedAt: Date.now() })
    }
  },
})

/** The profile a request's bearer key belongs to, or null. */
export async function glanceOwner(
  ctx: ActionCtx,
  request: Request,
): Promise<Id<'profiles'> | null> {
  const header = request.headers.get('Authorization') ?? ''
  const match = /^Bearer (\S+)$/.exec(header)
  if (match?.[1] === undefined) {
    return null
  }
  const hash = await hashKey(match[1])
  const profileId = await ctx.runQuery(internal.glance.owner, { hash })
  if (profileId !== null) {
    await ctx.runMutation(internal.glance.touch, { hash })
  }
  return profileId
}
