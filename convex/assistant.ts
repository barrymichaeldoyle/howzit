import { v } from 'convex/values'
import { internalMutation, internalQuery } from './_generated/server'
import { sendMessage } from './lib/sendMessage'
import { localClock } from './lib/assistant'

/*
 * The database side of `mcp.ts`, where an AI assistant acts for one
 * person. Kept apart because an HTTP action cannot read the database
 * itself.
 */

/** The profile behind a Clerk user, for an OAuth token. */
export const profileOfUser = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const issuer = process.env.CLERK_JWT_ISSUER_DOMAIN
    if (issuer === undefined) {
      return null
    }
    const profile = await ctx.db
      .query('profiles')
      .withIndex('by_token', (q) =>
        q.eq('tokenIdentifier', `${issuer}|${userId}`),
      )
      .unique()
    return profile?._id ?? null
  },
})

/**
 * The person's calendar day and clock time. An assistant's request does not
 * come from their phone, so the offset is the one the app last reported at
 * launch, then the one a phone gave for reminders. Without either, UTC.
 */
export const clock = internalQuery({
  args: { profileId: v.id('profiles'), now: v.number() },
  handler: async (ctx, { profileId, now }) => {
    const profile = await ctx.db.get(profileId)
    if (profile?.utcOffsetMinutes !== undefined) {
      return localClock(now, profile.utcOffsetMinutes)
    }
    const phones = await ctx.db
      .query('pushTokens')
      .withIndex('by_profile', (q) => q.eq('profileId', profileId))
      .take(10)
    const newest = phones.toSorted((a, b) => b.seenAt - a.seenAt)[0]
    return localClock(now, newest?.utcOffsetMinutes ?? null)
  },
})

/** Send a message as the person, as if typed in the chat. */
export const send = internalMutation({
  args: {
    profileId: v.id('profiles'),
    text: v.string(),
    day: v.string(),
    localTime: v.string(),
  },
  handler: async (ctx, { profileId, ...message }) => {
    const profile = await ctx.db.get(profileId)
    if (profile === null) {
      return null
    }
    return await sendMessage(ctx, profile, message)
  },
})

/** A reply's words once it has landed, or null while it is being written. */
export const replyText = internalQuery({
  args: { replyId: v.id('messages') },
  handler: async (ctx, { replyId }) => {
    const reply = await ctx.db.get(replyId)
    if (reply === null) {
      return { status: 'error' as const, text: 'The reply was removed.' }
    }
    if (reply.status === 'pending') {
      return null
    }
    return { status: reply.status, text: reply.text }
  },
})
