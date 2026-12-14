import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api'
import { mutation, query } from './_generated/server'
import { MESSAGES_PER_DAY, planOf } from './lib/access'
import { findProfile, requireProfile } from './lib/auth'
import { MAX_WAITING, waitingBehind } from './lib/chat'
import { isCurrentDay, isDay } from './lib/day'
import { plainText } from './lib/rich'
import type { Id } from './_generated/dataModel'

const MAX_TEXT = 2000
const DAY_MS = 24 * 60 * 60 * 1000
// A reply that has not landed after this long is treated as lost, so one
// failed action cannot lock the chat for good. It sits above the longest a
// reply can honestly take: several model requests, one after another.
const REPLY_TIMEOUT_MS = 5 * 60 * 1000
// The model accepts images up to 5 MB. Photos are resized on the phone, so
// anything near that did not come from the app.
const MAX_IMAGE_BYTES = 4_500_000
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const LOCAL_TIME = /^([01]\d|2[0-3]):[0-5]\d$/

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
          role: message.role,
          text: rich === true ? message.text : plainText(message.text),
          status: message.status,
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
  },
  handler: async (ctx, args) => {
    const text = args.text.trim()
    if (text === '' && args.imageId === undefined) {
      throw new ConvexError('Write a message or attach a photo')
    }
    if (text.length > MAX_TEXT) {
      throw new ConvexError(`Keep messages under ${MAX_TEXT} characters`)
    }
    if (!isDay(args.day) || !LOCAL_TIME.test(args.localTime)) {
      throw new ConvexError('Day must be YYYY-MM-DD and time HH:MM')
    }
    if (!isCurrentDay(args.day, Date.now())) {
      throw new ConvexError('Check the date and time on your phone')
    }
    const profile = await requireProfile(ctx)

    if (args.imageId !== undefined) {
      const file = await ctx.db.system.get(args.imageId)
      if (
        file === null ||
        file.size > MAX_IMAGE_BYTES ||
        !IMAGE_TYPES.has(file.contentType ?? '')
      ) {
        throw new ConvexError(
          'That photo could not be used. Try a smaller JPEG or PNG',
        )
      }
    }

    // Far enough back to see the reply being written and all that may wait
    // behind it.
    const newest = await ctx.db
      .query('messages')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .order('desc')
      .take(MAX_WAITING + 2)
    const waiting = waitingBehind(newest.toReversed())
    const awaited = newest.find((message) => message.status === 'pending')
    let queued = false
    if (waiting !== null && awaited !== undefined) {
      if (Date.now() - awaited._creationTime < REPLY_TIMEOUT_MS) {
        if (waiting >= MAX_WAITING) {
          throw new ConvexError('The coach is still replying')
        }
        // The reply in progress answers what came before it. When it lands,
        // `coachData.finish` starts the reply to this one.
        queued = true
      } else {
        await ctx.db.patch(awaited._id, {
          status: 'error',
          text: 'I could not reply just now. Please try again.',
        })
      }
    }

    // Counted over the last 24 hours on the server's clock, so the cap does
    // not depend on the day the device reports.
    const now = Date.now()
    const plan = planOf(profile, now)
    const limit = MESSAGES_PER_DAY[plan]
    const lately = await ctx.db
      .query('messages')
      .withIndex('by_profile', (q) =>
        q.eq('profileId', profile._id).gt('_creationTime', now - DAY_MS),
      )
      .take(limit * 2 + 2)
    const sent = lately.filter((message) => message.role === 'user').length
    if (sent >= limit) {
      throw new ConvexError(
        plan === 'free'
          ? `You have sent today's ${limit} messages. Plus allows ${MESSAGES_PER_DAY.plus} a day`
          : 'You have reached the message limit for today',
      )
    }

    await ctx.db.insert('messages', {
      profileId: profile._id,
      day: args.day,
      role: 'user',
      text,
      status: 'done',
      ...(args.imageId === undefined ? {} : { imageId: args.imageId }),
    })
    if (queued) {
      return
    }
    const replyId = await ctx.db.insert('messages', {
      profileId: profile._id,
      day: args.day,
      role: 'assistant',
      text: '',
      status: 'pending',
    })
    await ctx.scheduler.runAfter(0, internal.coach.reply, {
      profileId: profile._id,
      replyId,
      day: args.day,
      localTime: args.localTime,
    })
  },
})
