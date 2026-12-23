import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api'
import {
  type ActionCtx,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
} from './_generated/server'
import { findProfile } from './lib/auth'
import {
  daysAway,
  isPushToken,
  isUtcOffset,
  nudgeCopy,
  nudgeDue,
  replyPreview,
} from './lib/push'

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'
// A person with more phones than this is not a person.
const MAX_PHONES = 5
const BATCH = 100

/**
 * Called each time the app opens with notifications allowed. Stores the
 * phone's push token against the caller and notes that the app was open.
 */
export const register = mutation({
  args: {
    token: v.string(),
    utcOffsetMinutes: v.number(),
    replies: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (!isPushToken(args.token) || !isUtcOffset(args.utcOffsetMinutes)) {
      throw new ConvexError('That is not a push token')
    }
    const profile = await findProfile(ctx)
    if (profile === null) {
      return null
    }
    const fields = {
      profileId: profile._id,
      utcOffsetMinutes: args.utcOffsetMinutes,
      seenAt: Date.now(),
      replies: args.replies === true,
    }
    const existing = await ctx.db
      .query('pushTokens')
      .withIndex('by_token', (q) => q.eq('token', args.token))
      .unique()
    if (existing !== null) {
      // The same phone, perhaps with someone else signed in now.
      await ctx.db.patch(existing._id, fields)
      return null
    }
    const phones = await ctx.db
      .query('pushTokens')
      .withIndex('by_profile', (q) => q.eq('profileId', profile._id))
      .take(MAX_PHONES)
    if (phones.length >= MAX_PHONES) {
      const oldest = phones.reduce((a, b) => (a.seenAt <= b.seenAt ? a : b))
      await ctx.db.delete(oldest._id)
    }
    await ctx.db.insert('pushTokens', { ...fields, token: args.token })
    return null
  },
})

/** Called before signing out, so the phone stops getting this person's pushes. */
export const unregister = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const profile = await findProfile(ctx)
    const existing = await ctx.db
      .query('pushTokens')
      .withIndex('by_token', (q) => q.eq('token', args.token))
      .unique()
    if (
      profile !== null &&
      existing !== null &&
      existing.profileId === profile._id
    ) {
      await ctx.db.delete(existing._id)
    }
    return null
  },
})

/**
 * Finds phones whose owner has been away long enough for a nudge and
 * queues one push each. Runs hourly from `crons.ts`, a page at a time.
 */
export const sweep = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { cursor }) => {
    const now = Date.now()
    const page = await ctx.db
      .query('pushTokens')
      .paginate({ cursor, numItems: BATCH })
    for (const phone of page.page) {
      const input = {
        now,
        seenAt: phone.seenAt,
        utcOffsetMinutes: phone.utcOffsetMinutes,
        ...(phone.nudgedAt === undefined ? {} : { nudgedAt: phone.nudgedAt }),
      }
      if (!nudgeDue(input)) {
        continue
      }
      const profile = await ctx.db.get(phone.profileId)
      if (profile === null) {
        await ctx.db.delete(phone._id)
        continue
      }
      // The evening nudge setting covers this too.
      if (profile.reminders?.log !== true) {
        continue
      }
      await ctx.db.patch(phone._id, { nudgedAt: now })
      await ctx.scheduler.runAfter(0, internal.push.send, {
        token: phone.token,
        ...nudgeCopy(profile.name, daysAway(input)),
        open: 'coach',
      })
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.push.sweep, {
        cursor: page.continueCursor,
      })
    }
    return null
  },
})

export const drop = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const existing = await ctx.db
      .query('pushTokens')
      .withIndex('by_token', (q) => q.eq('token', token))
      .unique()
    if (existing !== null) {
      await ctx.db.delete(existing._id)
    }
    return null
  },
})

type Push = {
  token: string
  title: string
  body: string
  // The tab a tap opens, read by `useNotificationTaps`. Only `coach` is
  // pushed for now. The app also knows `today`, `progress` and `profile`.
  open?: 'coach' | undefined
}

async function deliver(
  ctx: ActionCtx,
  { token, title, body, open }: Push,
): Promise<string> {
  const response = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to: token,
      title,
      body,
      sound: 'default',
      channelId: 'reminders',
      ...(open === undefined ? {} : { data: { open } }),
    }),
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`Expo push failed with ${response.status}: ${text}`)
  }
  // A phone that uninstalled the app keeps failing, so forget it.
  if (text.includes('DeviceNotRegistered')) {
    await ctx.runMutation(internal.push.drop, { token })
    return 'Dropped: the phone no longer has the app.'
  }
  return text
}

/**
 * Sends one push through Expo. The text passes through Expo and Apple or
 * Google, so it must never hold anything from the log. To try it by hand:
 * `npx convex run push:send '{"token":"...","title":"Hi","body":"Test"}'`
 */
export const send = internalAction({
  args: {
    token: v.string(),
    title: v.string(),
    body: v.string(),
    open: v.optional(v.literal('coach')),
  },
  handler: async (ctx, push) => await deliver(ctx, push),
})

/**
 * What the push about a reply says. It holds the coach's words only for
 * someone who has been told that it does, and has not turned it off. Null when the reply is gone, as after
 * deleting an account.
 */
export const replyBody = internalQuery({
  args: { replyId: v.id('messages') },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { replyId }) => {
    const reply = await ctx.db.get(replyId)
    const profile = reply === null ? null : await ctx.db.get(reply.profileId)
    if (reply === null || profile === null) {
      return null
    }
    const words = profile.replyPreview === true ? replyPreview(reply.text) : ''
    return words === '' ? 'The coach has replied.' : words
  },
})

/**
 * Tells one phone the coach has answered. It is given the reply's id and
 * not its words, so they are never kept in the queue of scheduled jobs.
 */
export const sendReply = internalAction({
  args: { token: v.string(), replyId: v.id('messages') },
  returns: v.null(),
  handler: async (ctx, { token, replyId }) => {
    const body: string | null = await ctx.runQuery(internal.push.replyBody, {
      replyId,
    })
    if (body !== null) {
      await deliver(ctx, { token, title: 'Howzit', body, open: 'coach' })
    }
    return null
  },
})
