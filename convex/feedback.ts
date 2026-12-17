import { ConvexError, v } from 'convex/values'
import { internal } from './_generated/api'
import {
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
} from './_generated/server'
import { requireProfile } from './lib/auth'
import {
  feedbackBody,
  feedbackKind,
  feedbackProblem,
  feedbackSubject,
  isEmail,
  MAX_FEEDBACK_PER_DAY,
} from './lib/feedback'

const DAY_MS = 24 * 60 * 60 * 1000

/** Feedback from Profile. Stored, then emailed to the team. */
export const send = mutation({
  args: {
    kind: feedbackKind,
    text: v.string(),
    replyTo: v.optional(v.string()),
    // The app version and the phone's OS, to help with a problem.
    app: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const profile = await requireProfile(ctx)
    const problem = feedbackProblem(args.text)
    if (problem !== null) {
      throw new ConvexError(problem)
    }
    if (args.replyTo !== undefined && !isEmail(args.replyTo)) {
      throw new ConvexError('That email address does not look right')
    }
    const now = Date.now()
    const recent = await ctx.db
      .query('feedback')
      .withIndex('by_profile', (q) =>
        q.eq('profileId', profile._id).gt('_creationTime', now - DAY_MS),
      )
      .take(MAX_FEEDBACK_PER_DAY)
    if (recent.length >= MAX_FEEDBACK_PER_DAY) {
      throw new ConvexError(
        'That is a lot of feedback for one day. Try again tomorrow.',
      )
    }
    const id = await ctx.db.insert('feedback', {
      profileId: profile._id,
      kind: args.kind,
      text: args.text.trim(),
      ...(args.replyTo === undefined ? {} : { replyTo: args.replyTo }),
      ...(args.app === undefined ? {} : { app: args.app.slice(0, 160) }),
    })
    await ctx.scheduler.runAfter(0, internal.feedback.deliver, { id })
    return null
  },
})

export const one = internalQuery({
  args: { id: v.id('feedback') },
  handler: async (ctx, { id }) => await ctx.db.get(id),
})

export const markSent = internalMutation({
  args: { id: v.id('feedback') },
  handler: async (ctx, { id }) => {
    if ((await ctx.db.get(id)) !== null) {
      await ctx.db.patch(id, { sentAt: Date.now() })
    }
  },
})

/**
 * Emails one piece of feedback to the team through Resend, to the same
 * inbox as the gap reports. Without the settings it stays stored and
 * unsent, so a dev deployment never sends mail.
 */
export const deliver = internalAction({
  args: { id: v.id('feedback') },
  handler: async (ctx, { id }) => {
    const row = await ctx.runQuery(internal.feedback.one, { id })
    if (row === null || row.sentAt !== undefined) {
      return
    }
    const apiKey = process.env.RESEND_API_KEY
    const to = process.env.GAP_DIGEST_TO
    const from = process.env.GAP_DIGEST_FROM
    if (apiKey === undefined || to === undefined || from === undefined) {
      console.warn('Feedback stored, but Resend is not configured')
      return
    }
    const mail = {
      kind: row.kind,
      text: row.text,
      replyTo: row.replyTo,
      app: row.app,
      sentAt: row._creationTime,
    }
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        ...(row.replyTo === undefined ? {} : { reply_to: row.replyTo }),
        subject: feedbackSubject(mail),
        text: feedbackBody(mail),
      }),
    })
    if (!response.ok) {
      // Kept unsent in the table, where it can still be read.
      throw new Error(
        `Resend refused feedback: ${response.status} ${await response.text()}`,
      )
    }
    await ctx.runMutation(internal.feedback.markSent, { id })
  },
})
