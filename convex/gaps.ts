import { v } from 'convex/values'
import { internal } from './_generated/api'
import {
  internalAction,
  internalMutation,
  internalQuery,
} from './_generated/server'
import type { Id } from './_generated/dataModel'
import { digestText, type DigestGap } from './lib/gap'

type DigestRow = DigestGap & { _id: Id<'gaps'> }

// More than a week of reports from a busy launch still fits one email.
const DIGEST_LIMIT = 200

/** Reports not yet sent, oldest first. */
export const unsent = internalQuery({
  args: {},
  handler: async (ctx) => {
    const gaps = await ctx.db
      .query('gaps')
      .withIndex('by_sent', (q) => q.eq('sentAt', undefined))
      .take(DIGEST_LIMIT)
    return gaps.map(({ _id, day, kind, summary, want }) => ({
      _id,
      day,
      kind,
      summary,
      want,
    }))
  },
})

export const markSent = internalMutation({
  args: { ids: v.array(v.id('gaps')), sentAt: v.number() },
  handler: async (ctx, { ids, sentAt }) => {
    for (const id of ids) {
      // A report can go with its account between reading and marking.
      if ((await ctx.db.get(id)) !== null) {
        await ctx.db.patch(id, { sentAt })
      }
    }
  },
})

/**
 * Emails the week's gap reports to the team through Resend. Without the
 * three settings it logs and leaves the reports for next week, so a dev
 * deployment never sends mail.
 *
 *   npx convex run gaps:sendDigest
 */
export const sendDigest = internalAction({
  args: {},
  handler: async (ctx): Promise<string> => {
    const apiKey = process.env.RESEND_API_KEY
    const to = process.env.GAP_DIGEST_TO
    const from = process.env.GAP_DIGEST_FROM
    const gaps: DigestRow[] = await ctx.runQuery(internal.gaps.unsent, {})
    if (gaps.length === 0) {
      return 'Nothing to send.'
    }
    if (apiKey === undefined || to === undefined || from === undefined) {
      console.warn(
        `${gaps.length} gap reports waiting, but RESEND_API_KEY, GAP_DIGEST_TO or GAP_DIGEST_FROM is not set.`,
      )
      return 'Not configured.'
    }
    const weekOf = new Date().toISOString().slice(0, 10)
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `Howzit: ${gaps.length} gap ${gaps.length === 1 ? 'report' : 'reports'} this week`,
        text: digestText(gaps, weekOf),
      }),
    })
    if (!response.ok) {
      // Left unsent, so next week's email carries them.
      throw new Error(
        `Resend refused the digest: ${response.status} ${await response.text()}`,
      )
    }
    await ctx.runMutation(internal.gaps.markSent, {
      ids: gaps.map((gap) => gap._id),
      sentAt: Date.now(),
    })
    return `Sent ${gaps.length}.`
  },
})
