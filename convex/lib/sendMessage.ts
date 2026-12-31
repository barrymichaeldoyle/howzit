import { ConvexError } from 'convex/values'
import { internal } from '../_generated/api'
import type { Doc, Id } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import { MESSAGES_PER_DAY, planOf } from './access'
import { MAX_WAITING, waitingBehind } from './chat'
import { AI_CONSENT_NEEDED, aiAllowed } from './consent'
import { isCurrentDay, isDay } from './day'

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

/**
 * Saves a message from the person and starts the coach's reply, or queues
 * it behind the reply in progress. Returns the reply being written, or
 * null when the message waits. The phone, the watch and AI assistants
 * (`mcp.ts`) all send through here, so the limits are the same on each.
 */
export async function sendMessage(
  ctx: MutationCtx,
  profile: Doc<'profiles'>,
  args: {
    text: string
    // The device's calendar day and clock time, see `lib/day.ts`.
    day: string
    localTime: string
    imageId?: Id<'_storage'>
    scan?: 'label'
  },
): Promise<Id<'messages'> | null> {
  if (!aiAllowed(profile)) {
    throw new ConvexError(AI_CONSENT_NEEDED)
  }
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
        finishedAt: Date.now(),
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
    // Only a photo can be a scanned label.
    ...(args.imageId !== undefined && args.scan === 'label'
      ? { scan: 'label' as const }
      : {}),
  })
  if (queued) {
    return null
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
  return replyId
}
