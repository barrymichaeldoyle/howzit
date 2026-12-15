import { internal } from './_generated/api'
import { internalAction, internalQuery } from './_generated/server'
import { spendReport, spendText, worthAlerting } from './lib/spend'

const DAY_MS = 24 * 60 * 60 * 1000
// Far more replies than a day brings for now. Past this the report would
// undercount, so it says so.
const MAX_REPLIES = 20_000

export const lastDay = internalQuery({
  args: {},
  handler: async (ctx) => {
    const since = Date.now() - DAY_MS
    const messages = await ctx.db
      .query('messages')
      .withIndex('by_creation_time', (q) => q.gt('_creationTime', since))
      .take(MAX_REPLIES)
    return {
      full: messages.length === MAX_REPLIES,
      replies: messages
        .filter((message) => message.role === 'assistant')
        .map((message) => ({
          profileId: message.profileId as string,
          costUsd: message.costUsd,
        })),
    }
  },
})

/** Emails a warning when a day's AI spend or one person's is unusual. */
export const check = internalAction({
  args: {},
  handler: async (ctx): Promise<string> => {
    const day = await ctx.runQuery(internal.spend.lastDay, {})
    const report = spendReport(day.replies)
    const text = `${spendText(report)}${day.full ? `\n\nOnly the first ${MAX_REPLIES} messages were counted.` : ''}`
    if (!worthAlerting(report) && !day.full) {
      return text
    }
    const apiKey = process.env.RESEND_API_KEY
    const to = process.env.GAP_DIGEST_TO
    const from = process.env.GAP_DIGEST_FROM
    if (apiKey === undefined || to === undefined || from === undefined) {
      console.warn(`Spend alert not sent, email is not configured. ${text}`)
      return 'Not configured.'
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
        subject: `Howzit: AI spend ${report.totalUsd > 0 ? `$${report.totalUsd.toFixed(2)}` : ''} in a day`,
        text,
      }),
    })
    if (!response.ok) {
      throw new Error(
        `Resend refused the spend alert: ${response.status} ${await response.text()}`,
      )
    }
    return `Sent. ${text}`
  },
})
