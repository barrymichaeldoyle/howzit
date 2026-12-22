import { v } from 'convex/values'
import { costUsd } from './lib/cost'
import { internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import {
  internalMutation,
  internalQuery,
  mutation,
  type MutationCtx,
} from './_generated/server'
import { findProfile } from './lib/auth'

// Small enough that one batch stays well inside a transaction's limits.
const BATCH = 200

/**
 * Deletes up to `BATCH` of a profile's documents, one table at a time.
 * Returns true when it deleted something, so the caller knows to go again.
 */
async function purgeBatch(
  ctx: MutationCtx,
  profileId: Id<'profiles'>,
): Promise<boolean> {
  // First, so an assistant loses access before anything else goes.
  const tokens = await ctx.db
    .query('accessTokens')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const token of tokens) {
    await ctx.db.delete(token._id)
  }
  if (tokens.length > 0) {
    return true
  }

  const messages = await ctx.db
    .query('messages')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const message of messages) {
    if (message.imageId !== undefined) {
      await ctx.storage.delete(message.imageId)
    }
    await ctx.db.delete(message._id)
  }
  if (messages.length > 0) {
    return true
  }

  const saves = await ctx.db
    .query('assistantSaves')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const row of saves) {
    await ctx.db.delete(row._id)
  }
  if (saves.length > 0) {
    return true
  }

  const memories = await ctx.db
    .query('memories')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const memory of memories) {
    await ctx.db.delete(memory._id)
  }
  if (memories.length > 0) {
    return true
  }

  const foods = await ctx.db
    .query('foods')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const food of foods) {
    await ctx.db.delete(food._id)
  }
  if (foods.length > 0) {
    return true
  }

  const gyms = await ctx.db
    .query('gyms')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const gym of gyms) {
    await ctx.db.delete(gym._id)
  }
  if (gyms.length > 0) {
    return true
  }

  const gaps = await ctx.db
    .query('gaps')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const gap of gaps) {
    await ctx.db.delete(gap._id)
  }
  if (gaps.length > 0) {
    return true
  }

  const feedback = await ctx.db
    .query('feedback')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const row of feedback) {
    await ctx.db.delete(row._id)
  }
  if (feedback.length > 0) {
    return true
  }

  const keys = await ctx.db
    .query('glanceKeys')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const key of keys) {
    await ctx.db.delete(key._id)
  }
  if (keys.length > 0) {
    return true
  }

  const phones = await ctx.db
    .query('pushTokens')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const phone of phones) {
    await ctx.db.delete(phone._id)
  }
  if (phones.length > 0) {
    return true
  }

  // Routines go before plans, so the daily fill cannot put plans back
  // behind the purge.
  const routines = await ctx.db
    .query('routines')
    .withIndex('by_profile', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const routine of routines) {
    await ctx.db.delete(routine._id)
  }
  if (routines.length > 0) {
    return true
  }

  const notes = await ctx.db
    .query('exerciseNotes')
    .withIndex('by_profile_and_key', (q) => q.eq('profileId', profileId))
    .take(BATCH)
  for (const note of notes) {
    await ctx.db.delete(note._id)
  }
  if (notes.length > 0) {
    return true
  }

  for (const table of [
    'entries',
    'workouts',
    'lifts',
    'healthDays',
    'healthImports',
    'garminDays',
    'weights',
    'plans',
    'events',
    'dayStats',
  ] as const) {
    const rows = await ctx.db
      .query(table)
      .withIndex('by_profile_and_day', (q) => q.eq('profileId', profileId))
      .take(BATCH)
    for (const row of rows) {
      await ctx.db.delete(row._id)
    }
    if (rows.length > 0) {
      return true
    }
  }
  return false
}

/**
 * Deletes everything Howzit holds about the caller. The profile goes at
 * once, so the app resets straight away. The rest follows in batches. The
 * app deletes the Clerk account itself afterwards.
 */
export const deleteEverything = mutation({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return
    }
    await ctx.db.delete(profile._id)
    // Garmin is told first, while the tokens to tell it are still here.
    await ctx.scheduler.runAfter(0, internal.garmin.forgetProfile, {
      profileId: profile._id,
    })
    await ctx.scheduler.runAfter(0, internal.account.purge, {
      profileId: profile._id,
    })
  },
})

/**
 * The same deletion, for an account that was deleted at Clerk. Called by
 * the webhook in `http.ts`. Does nothing when the profile is already gone,
 * which is the usual case after `deleteEverything`.
 */
export const deleteForClerkUser = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const issuer = process.env.CLERK_JWT_ISSUER_DOMAIN
    if (issuer === undefined) {
      throw new Error('CLERK_JWT_ISSUER_DOMAIN is not set on this deployment')
    }
    const profile = await ctx.db
      .query('profiles')
      .withIndex('by_token', (q) =>
        q.eq('tokenIdentifier', `${issuer}|${userId}`),
      )
      .unique()
    if (profile === null) {
      return
    }
    await ctx.db.delete(profile._id)
    // Garmin is told first, while the tokens to tell it are still here.
    await ctx.scheduler.runAfter(0, internal.garmin.forgetProfile, {
      profileId: profile._id,
    })
    await ctx.scheduler.runAfter(0, internal.account.purge, {
      profileId: profile._id,
    })
  },
})

export const purge = internalMutation({
  args: { profileId: v.id('profiles') },
  handler: async (ctx, args) => {
    if (await purgeBatch(ctx, args.profileId)) {
      await ctx.scheduler.runAfter(0, internal.account.purge, args)
    }
  },
})

/**
 * Tokens used per person per day, newest day first, for working out what a
 * person costs. Run it with `npx convex run account:usage`.
 */
export const usage = internalQuery({
  args: { days: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const since = Date.now() - (args.days ?? 7) * 24 * 60 * 60 * 1000
    const rows = new Map<
      string,
      {
        profileId: Id<'profiles'>
        day: string
        replies: number
        inputTokens: number
        outputTokens: number
        cacheReadTokens: number
        // Null when any reply came from a model with no known price, or
        // from before the model was recorded.
        costUsd: number | null
      }
    >()
    // A full scan by creation time, bounded. Fine for an operator's report
    // on a small user base, not something the app calls.
    const recent = await ctx.db.query('messages').order('desc').take(5000)
    for (const message of recent) {
      if (message._creationTime < since) {
        break
      }
      // The welcome written at sign-up is an assistant message that no
      // model wrote. Counted, it made the day's cost unknown.
      if (
        message.role !== 'assistant' ||
        (message.model === undefined && message.inputTokens === undefined)
      ) {
        continue
      }
      const key = `${message.profileId} ${message.day}`
      const row = rows.get(key) ?? {
        profileId: message.profileId,
        day: message.day,
        replies: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        costUsd: 0,
      }
      const used = {
        inputTokens: message.inputTokens ?? 0,
        outputTokens: message.outputTokens ?? 0,
        cacheReadTokens: message.cacheReadTokens ?? 0,
        cacheWriteTokens: message.cacheWriteTokens ?? 0,
      }
      const cost =
        message.costUsd ??
        (message.model === undefined ? null : costUsd(message.model, used))
      row.replies += 1
      row.inputTokens += used.inputTokens
      row.outputTokens += used.outputTokens
      row.cacheReadTokens += used.cacheReadTokens
      row.costUsd =
        row.costUsd === null || cost === null
          ? null
          : Math.round((row.costUsd + cost) * 10_000) / 10_000
      rows.set(key, row)
    }
    return [...rows.values()].toSorted((a, b) => b.day.localeCompare(a.day))
  },
})
