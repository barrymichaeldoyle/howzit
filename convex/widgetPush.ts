import { v } from 'convex/values'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import {
  internalMutation,
  internalQuery,
  type MutationCtx,
} from './_generated/server'
import {
  isApnsToken,
  MAX_DEVICES,
  mightBeToday,
  pushDelay,
} from './lib/widgetPush'

const device = v.union(v.literal('phone'), v.literal('watch'))

/**
 * Stores the token a widget extension got from WidgetKit. A device with no
 * widgets placed sends `widgets: 0`, and its token is dropped.
 */
export const register = internalMutation({
  args: {
    profileId: v.id('profiles'),
    token: v.string(),
    device,
    sandbox: v.boolean(),
    widgets: v.number(),
  },
  handler: async (ctx, args) => {
    if (!isApnsToken(args.token)) {
      return false
    }
    const existing = await ctx.db
      .query('widgetTokens')
      .withIndex('by_token', (q) => q.eq('token', args.token))
      .unique()
    if (args.widgets === 0) {
      if (existing !== null) {
        await ctx.db.delete(existing._id)
      }
      return true
    }
    const fields = {
      profileId: args.profileId,
      device: args.device,
      sandbox: args.sandbox,
      updatedAt: Date.now(),
    }
    if (existing !== null) {
      // The same device, perhaps with someone else signed in now.
      await ctx.db.patch(existing._id, fields)
      return true
    }
    const devices = await ctx.db
      .query('widgetTokens')
      .withIndex('by_profile', (q) => q.eq('profileId', args.profileId))
      .take(MAX_DEVICES)
    if (devices.length >= MAX_DEVICES) {
      const oldest = devices.reduce((a, b) =>
        a.updatedAt <= b.updatedAt ? a : b,
      )
      await ctx.db.delete(oldest._id)
    }
    await ctx.db.insert('widgetTokens', { ...fields, token: args.token })
    return true
  },
})

/**
 * Called whenever a day's totals change. Queues one push to the person's
 * widgets if the day might be the one they show.
 */
export async function queueWidgetPush(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
  day: string,
): Promise<void> {
  const now = Date.now()
  if (!mightBeToday(day, now)) {
    return
  }
  const tokens = await ctx.db
    .query('widgetTokens')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(MAX_DEVICES)
  const delay = pushDelay(tokens, now)
  if (delay === null) {
    return
  }
  for (const token of tokens) {
    await ctx.db.patch(token._id, { queuedAt: now })
  }
  await ctx.scheduler.runAfter(delay, internal.widgetPushNode.send, {
    profileId,
  })
}

/** Takes the queued push: the tokens to send to, now marked as sent. */
export const take = internalMutation({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, { profileId }) => {
    const now = Date.now()
    const tokens = await ctx.db
      .query('widgetTokens')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .take(MAX_DEVICES)
    for (const token of tokens) {
      await ctx.db.patch(token._id, { queuedAt: undefined, sentAt: now })
    }
    return tokens.map((t) => ({
      token: t.token,
      device: t.device,
      sandbox: t.sandbox,
    }))
  },
})

export const drop = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const row = await ctx.db
      .query('widgetTokens')
      .withIndex('by_token', (q) => q.eq('token', token))
      .unique()
    if (row !== null) {
      await ctx.db.delete(row._id)
    }
  },
})

export const auth = internalQuery({
  args: {},
  handler: async (ctx) => {
    const row = await ctx.db.query('apnsAuth').first()
    return row === null ? null : { jwt: row.jwt, issuedAt: row.issuedAt }
  },
})

export const storeAuth = internalMutation({
  args: { jwt: v.string(), issuedAt: v.number() },
  handler: async (ctx, args) => {
    const rows = await ctx.db.query('apnsAuth').take(10)
    for (const row of rows) {
      await ctx.db.delete(row._id)
    }
    await ctx.db.insert('apnsAuth', args)
  },
})
