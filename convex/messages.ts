import { v } from 'convex/values'
import { mutation, query } from './_generated/server'
import { findProfile, requireProfile } from './lib/auth'
import { sessionLines } from './lib/exercises'
import { plainText } from './lib/rich'
import { sendMessage } from './lib/sendMessage'
import type { Id } from './_generated/dataModel'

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
    // Everything a reply saved is read fresh, so a card shows the log as
    // it is now. Something removed since is counted, not listed.
    const read = async <Table extends 'entries' | 'workouts' | 'plans'>(
      ids: Id<Table>[] | undefined,
    ) => {
      const found = await Promise.all((ids ?? []).map((id) => ctx.db.get(id)))
      const kept = found.filter((row) => row !== null)
      return { kept, removed: found.length - kept.length }
    }
    return await Promise.all(
      recent.toReversed().map(async (message) => {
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
                q.eq('profileId', profile._id).lt('day', weight.day),
              )
              .order('desc')
              .first()
            return {
              _id: weight._id,
              day: weight.day,
              kg: weight.kg,
              before:
                before === null ? null : { day: before.day, kg: before.kg },
            }
          }),
        )
        return {
          _id: message._id,
          day: message.day,
          // When it was said, for the time on the bubble. A reply counts
          // from when it landed. Older app versions ignore the field.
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
      }),
    )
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
