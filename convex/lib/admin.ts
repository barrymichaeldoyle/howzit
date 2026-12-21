import { ConvexError } from 'convex/values'
import { isDay, shiftDay } from './day'

/*
 * The rules for the admin MCP endpoint in `convex/adminMcp.ts`, which lets
 * the people running Howzit read across everyone's data to improve the
 * app. Nothing here touches Convex, so the rules can be tested on their
 * own. See "Admin access" in the README.
 */

/**
 * The Clerk user ids in `ADMIN_USER_IDS`, split on commas or spaces.
 * Anything that is not a `user_` id is dropped, so a stray word cannot
 * let someone in. Empty means the endpoint is off.
 */
export function adminIds(setting: string | undefined): Set<string> {
  return new Set(
    (setting ?? '').split(/[\s,]+/).filter((id) => id.startsWith('user_')),
  )
}

/**
 * The Clerk OAuth app ids in `ADMIN_CLIENT_IDS`, split on commas or spaces.
 * Each assistant that connects registers its own app, so this names the
 * one connector allowed in. An admin's other connectors, such as their
 * personal one for `/mcp`, are turned away.
 */
export function adminClientIds(setting: string | undefined): Set<string> {
  return new Set((setting ?? '').split(/[\s,]+/).filter((id) => id !== ''))
}

/**
 * Whether the tools that read people's chats and logs are offered. They
 * stay off until `ADMIN_READS_CHATS` is `on`, so the endpoint can go live
 * with the figures alone while the privacy policy catches up.
 */
export function readsChats(setting: string | undefined): boolean {
  return setting === 'on'
}

/** About a quarter. Longer ranges are better asked as several. */
export const MAX_RANGE_DAYS = 92

/**
 * A range of whole UTC days: the days as given, and the instants from the
 * start of the first to the start of the day after the last.
 */
export type DayRange = { from: string; to: string; start: number; end: number }

function dayArg(args: Record<string, unknown>, key: string): string | null {
  const value = args[key]
  if (value === undefined || value === null || value === '') {
    return null
  }
  if (typeof value !== 'string' || !isDay(value)) {
    throw new ConvexError(`${key} must be a day as YYYY-MM-DD`)
  }
  return value
}

/** `from` and `to` from a tool's arguments. `to` is today when left out. */
export function parseRange(
  args: Record<string, unknown>,
  now: number,
): DayRange {
  const today = new Date(now).toISOString().slice(0, 10)
  const from = dayArg(args, 'from')
  if (from === null) {
    throw new ConvexError('from is needed, as YYYY-MM-DD')
  }
  const to = dayArg(args, 'to') ?? today
  if (to < from) {
    throw new ConvexError('to is before from')
  }
  const start = Date.parse(`${from}T00:00:00Z`)
  const end = Date.parse(`${shiftDay(to, 1)}T00:00:00Z`)
  if (end - start > MAX_RANGE_DAYS * 86_400_000) {
    throw new ConvexError(
      `That is more than ${MAX_RANGE_DAYS} days. Ask for a shorter range.`,
    )
  }
  return { from, to, start, end }
}

/** How many times each value appears, most common first. */
export function countBy(values: readonly string[]): Record<string, number> {
  const counts = new Map<string, number>()
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  return Object.fromEntries(
    [...counts].toSorted((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
  )
}

export type UsageMessage = {
  profileId: string
  role: 'user' | 'assistant'
  status: 'pending' | 'done' | 'error'
  photo: boolean
  labelScan: boolean
  heldBack: boolean
  model?: string | undefined
  costUsd?: number | undefined
  tells?: readonly string[] | undefined
}

/**
 * The greeting written when someone finishes onboarding. It is a finished
 * assistant message with no model, since no model wrote it. Every reply a
 * model writes records its model, so this is the only such row. It is not
 * the coach answering anyone and is left out of usage and who chatted.
 */
export function isWelcome(message: {
  role: string
  status: string
  model?: string | undefined
}): boolean {
  return (
    message.role === 'assistant' &&
    message.status === 'done' &&
    message.model === undefined
  )
}

function cents(usd: number): number {
  return Math.round(usd * 100) / 100
}

/**
 * What a range of chat messages adds up to. Costs are what the API billed,
 * before any credit card or tax on top. A reply's cost covers its whole
 * turn, which can use the quick model and then the full one, so cost is
 * grouped by the model that answered rather than split between models.
 */
export function usageReport(messages: readonly UsageMessage[]) {
  const people = new Set<string>()
  const models = new Map<string, { replies: number; costUsd: number }>()
  let fromPeople = 0
  let replies = 0
  let errors = 0
  let photos = 0
  let labelScans = 0
  let heldBack = 0
  let costUsd = 0
  const tells: string[] = []
  for (const message of messages) {
    if (isWelcome(message)) {
      continue
    }
    if (message.role === 'user') {
      people.add(message.profileId)
      fromPeople += 1
      photos += message.photo ? 1 : 0
      labelScans += message.labelScan ? 1 : 0
      continue
    }
    replies += 1
    errors += message.status === 'error' ? 1 : 0
    heldBack += message.heldBack ? 1 : 0
    costUsd += message.costUsd ?? 0
    tells.push(...(message.tells ?? []))
    const model = message.model ?? 'unknown'
    const row = models.get(model) ?? { replies: 0, costUsd: 0 }
    row.replies += 1
    row.costUsd += message.costUsd ?? 0
    models.set(model, row)
  }
  return {
    peopleChatting: people.size,
    messagesFromPeople: fromPeople,
    photos,
    labelScans,
    coachReplies: replies,
    replyErrors: errors,
    heldBack,
    costUsd: cents(costUsd),
    byAnsweringModel: Object.fromEntries(
      [...models]
        .toSorted((a, b) => b[1].replies - a[1].replies)
        .map(([model, row]) => [
          model,
          { replies: row.replies, costUsd: cents(row.costUsd) },
        ]),
    ),
    tells: countBy(tells),
  }
}
