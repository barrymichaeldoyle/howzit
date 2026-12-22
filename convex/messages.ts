import { paginationOptsValidator } from 'convex/server'
import { v } from 'convex/values'
import { mutation, query, type QueryCtx } from './_generated/server'
import { canSearch, planOf } from './lib/access'
import { findProfile, requireProfile } from './lib/auth'
import { reactionOf } from './lib/chat'
import { sessionLines } from './lib/exercises'
import { plainText } from './lib/rich'
import { sendMessage } from './lib/sendMessage'
import type { Doc, Id } from './_generated/dataModel'

/**
 * One message as the chat shows it. Everything a reply saved is read fresh,
 * so a card shows the log as it is now. Something removed since is counted,
 * not listed.
 */
async function shown(
  ctx: QueryCtx,
  message: Doc<'messages'>,
  rich: boolean | undefined,
) {
  const read = async <Table extends 'entries' | 'workouts' | 'plans'>(
    ids: Id<Table>[] | undefined,
  ) => {
    const found = await Promise.all((ids ?? []).map((id) => ctx.db.get(id)))
    const kept = found.filter((row) => row !== null)
    return { kept, removed: found.length - kept.length }
  }
  const entries = await read(message.logged)
  const workouts = await read(message.workouts)
  const plans = await read(message.plans)
  const weights = await Promise.all(
    (message.weights ?? []).map(async (id) => {
      const weight = await ctx.db.get(id)
      if (weight === null) {
        return null
      }
      const before = await ctx.db
        .query('weights')
        .withIndex('by_profile_and_day', (q) =>
          q.eq('profileId', message.profileId).lt('day', weight.day),
        )
        .order('desc')
        .first()
      return {
        _id: weight._id,
        day: weight.day,
        kg: weight.kg,
        before: before === null ? null : { day: before.day, kg: before.kg },
      }
    }),
  )
  return {
    _id: message._id,
    day: message.day,
    // When it was said, for the time on the bubble. A reply counts from
    // when it landed. Older app versions ignore the field.
    at: message.finishedAt ?? message._creationTime,
    role: message.role,
    text: rich === true ? message.text : plainText(message.text),
    status: message.status,
    activity: message.activity ?? null,
    thinking: message.thinking ?? null,
    heldBack: message.heldBack === true,
    imageUrl:
      message.imageId === undefined
        ? null
        : await ctx.storage.getUrl(message.imageId),
    replies: message.replies ?? [],
    logged:
      message.logged === undefined
        ? null
        : {
            entries: entries.kept.map((entry) => ({
              _id: entry._id,
              day: entry.day,
              description: entry.description,
              energyKj: entry.energyKj,
              proteinG: entry.proteinG,
              // Null for food logged before these were estimated.
              fibreG: entry.fibreG ?? null,
              satFatG: entry.satFatG ?? null,
              estimate: entry.source === 'estimate',
            })),
            removed: entries.removed,
          },
    workouts: workouts.kept.map((workout) => ({
      _id: workout._id,
      day: workout.day,
      description: workout.description,
      minutes: workout.minutes,
      energyKj: workout.energyKj,
    })),
    plans: plans.kept.map((plan) => ({
      _id: plan._id,
      day: plan.day,
      kind: plan.kind,
      title: plan.title,
      minutes: plan.minutes,
      energyKj: plan.energyKj,
      proteinG: plan.proteinG,
      done: plan.doneAt !== undefined,
      // Whether the gym screen can lay out its sets, so the card can
      // offer to log them.
      loggable:
        plan.kind === 'workout' && sessionLines(plan.details).length > 0,
    })),
    weights: weights.filter((weight) => weight !== null),
  }
}

/**
 * The newest 100 messages, oldest first. Kept for app versions from before
 * the chat scrolled back, which still subscribe to it.
 */
export const list = query({
  // App versions that draw bold text say so. Older ones get the words
  // without the markers.
  args: { rich: v.optional(v.boolean()) },
  handler: async (ctx, { rich }) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return []
    }
    const recent = await ctx.db
      .query('messages')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .order('desc')
      .take(100)
    return await Promise.all(
      recent.toReversed().map((message) => shown(ctx, message, rich)),
    )
  },
})

/**
 * The chat a page at a time, newest first, back to the very first
 * message. Everyone can scroll back through all of it: an old answer about
 * their health is never held back.
 */
export const page = query({
  args: {
    rich: v.optional(v.boolean()),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, { rich, paginationOpts }) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      // Signed out or purged: an empty, finished list.
      return { page: [], isDone: true, continueCursor: '' }
    }
    const result = await ctx.db
      .query('messages')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .order('desc')
      .paginate(paginationOpts)
    return {
      ...result,
      page: await Promise.all(
        result.page.map((message) => shown(ctx, message, rich)),
      ),
    }
  },
})

// Enough to see how many messages wait behind a reply (at most
// `MAX_WAITING`) and the last reply in words on a busy day.
const RECENT = 20

/**
 * The newest messages, oldest first, without their cards. For the Today
 * screen, which needs the last reply and whether one is being written but
 * not the whole chat.
 */
export const recent = query({
  args: {},
  handler: async (ctx) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return []
    }
    const newest = await ctx.db
      .query('messages')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .order('desc')
      .take(RECENT)
    return newest.toReversed().map((message) => ({
      _id: message._id,
      day: message.day,
      role: message.role,
      text: message.text,
      status: message.status,
    }))
  },
})

// More than a screen of results. Search ranks by relevance, so the best
// matches are first and the rest are rarely wanted.
const SEARCH_RESULTS = 40

/**
 * The person's own messages that match the words, best match first.
 * Search is part of Plus, decided by `canSearch`. Reading the chat is not:
 * everyone scrolls back through all of it with `page`.
 */
export const search = query({
  args: { words: v.string() },
  handler: async (ctx, { words }) => {
    const profile = await findProfile(ctx)
    if (profile === null) {
      return { allowed: false, results: [] }
    }
    if (!canSearch(planOf(profile, Date.now()))) {
      return { allowed: false, results: [] }
    }
    const trimmed = words.trim()
    if (trimmed === '') {
      return { allowed: true, results: [] }
    }
    const found = await ctx.db
      .query('messages')
      .withSearchIndex('search_text', (q) =>
        q.search('text', trimmed).eq('profileId', profile._id),
      )
      .take(SEARCH_RESULTS)
    return {
      allowed: true,
      results: found
        // An emoji reaction is not something anyone searches for, and a
        // reply still being written has nothing to show yet.
        .filter(
          (message) =>
            message.status === 'done' && reactionOf(message.text) === null,
        )
        .map((message) => ({
          _id: message._id,
          day: message.day,
          at: message.finishedAt ?? message._creationTime,
          role: message.role,
          text: plainText(message.text),
        })),
    }
  },
})

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireProfile(ctx)
    return await ctx.storage.generateUploadUrl()
  },
})

export const send = mutation({
  args: {
    text: v.string(),
    // The device's calendar day and clock time, see `lib/day.ts`.
    day: v.string(),
    localTime: v.string(),
    imageId: v.optional(v.id('_storage')),
    scan: v.optional(v.literal('label')),
  },
  // The person's message, so the phone can keep showing its own copy of a
  // photo instead of downloading the one it just uploaded.
  handler: async (ctx, args): Promise<Id<'messages'> | null> => {
    const profile = await requireProfile(ctx)
    await sendMessage(ctx, profile, args)
    const sent = await ctx.db
      .query('messages')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .order('desc')
      .take(2)
    return sent.find((message) => message.role === 'user')?._id ?? null
  },
})
