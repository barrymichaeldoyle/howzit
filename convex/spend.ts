import { v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { internal } from './_generated/api'
import { internalAction, internalQuery } from './_generated/server'
import { planOf } from './lib/access'
import {
  monthText,
  MONTH_ALERT_USD,
  spendReport,
  spendText,
  worthAlerting,
} from './lib/spend'

const DAY_MS = 24 * 60 * 60 * 1000
const MONTH_MS = 30 * DAY_MS
// Messages read per query on the 30-day look, well under Convex's limits.
const PAGE = 4000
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
    if (
      !(await email(
        `Howzit: AI spend ${report.totalUsd > 0 ? `$${report.totalUsd.toFixed(2)}` : ''} in a day`,
        text,
      ))
    ) {
      return 'Not configured.'
    }
    return `Sent. ${text}`
  },
})

/** One page of the 30-day look, oldest first. */
export const monthPage = internalQuery({
  args: { after: v.number() },
  handler: async (ctx, { after }) => {
    const messages = await ctx.db
      .query('messages')
      .withIndex('by_creation_time', (q) => q.gt('_creationTime', after))
      .take(PAGE)
    return {
      last: messages.at(-1)?._creationTime ?? null,
      done: messages.length < PAGE,
      replies: messages
        .filter((message) => message.role === 'assistant')
        .map((message) => ({
          profileId: message.profileId as string,
          costUsd: message.costUsd,
        })),
    }
  },
})

export const plansOf = internalQuery({
  args: { profileIds: v.array(v.id('profiles')) },
  handler: async (ctx, { profileIds }) => {
    const now = Date.now()
    const plans: [string, string][] = []
    for (const id of profileIds) {
      const profile = await ctx.db.get(id)
      if (profile !== null) {
        plans.push([id, planOf(profile, now)])
      }
    }
    return plans
  },
})

/**
 * Emails the people who cost more over 30 days than a month of Plus
 * brings in. The daily check catches spikes. This catches the person who
 * is a little expensive every day.
 */
export const checkMonth = internalAction({
  args: {},
  handler: async (ctx): Promise<string> => {
    const replies: { profileId: string; costUsd?: number | undefined }[] = []
    let after = Date.now() - MONTH_MS
    for (;;) {
      const page = await ctx.runQuery(internal.spend.monthPage, { after })
      replies.push(...page.replies)
      if (page.done || page.last === null) {
        break
      }
      after = page.last
    }
    const report = spendReport(replies, MONTH_ALERT_USD)
    if (report.standouts.length === 0) {
      return spendText(spendReport(replies))
    }
    const plans = new Map(
      await ctx.runQuery(internal.spend.plansOf, {
        profileIds: report.standouts.map(
          (person) => person.profileId as Id<'profiles'>,
        ),
      }),
    )
    const text = monthText(report, plans)
    if (
      !(await email('Howzit: people costing more than Plus brings in', text))
    ) {
      return 'Not configured.'
    }
    return `Sent. ${text}`
  },
})

/** Sends through Resend. False when email is not configured. */
async function email(subject: string, text: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY
  const to = process.env.GAP_DIGEST_TO
  const from = process.env.GAP_DIGEST_FROM
  if (apiKey === undefined || to === undefined || from === undefined) {
    console.warn(`Spend alert not sent, email is not configured. ${text}`)
    return false
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, text }),
  })
  if (!response.ok) {
    throw new Error(
      `Resend refused the spend alert: ${response.status} ${await response.text()}`,
    )
  }
  return true
}
