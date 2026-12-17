import { v, type Infer } from 'convex/values'

// Something the coach noticed the app could not do for a person. Reports
// are read by the people building Howzit in a weekly email, so they say
// what was missing and never who asked.

export const GAP_KINDS = ['missing', 'broken', 'wrong', 'confusing'] as const
export const gapKind = v.union(...GAP_KINDS.map((kind) => v.literal(kind)))
export type GapKind = Infer<typeof gapKind>

// How the digest names each kind, in the order it lists them.
const KIND_TITLES: Record<GapKind, string> = {
  broken: 'Something broke',
  wrong: 'The app got something wrong',
  missing: 'Asked for something the app cannot do',
  confusing: 'Hard to understand or find',
}

// Enough for a few clear sentences. A longer report is the model pasting
// in the conversation.
export const MAX_GAP_LENGTH = 400

// A person who keeps hitting walls should not fill the inbox. Past this
// many in a week, the coach is told the team has heard enough from them.
export const MAX_GAPS_PER_WEEK = 3

export type GapInput = { kind: GapKind; summary: string; want: string }

function field(raw: Record<string, unknown>, key: string): string {
  const value = raw[key]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${key} must be some text`)
  }
  return value.trim().slice(0, MAX_GAP_LENGTH)
}

export function parseGapInput(raw: unknown): GapInput {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Expected an object')
  }
  const input = raw as Record<string, unknown>
  const kind = input['kind']
  if (!GAP_KINDS.some((known) => known === kind)) {
    throw new Error(`kind must be one of ${GAP_KINDS.join(', ')}`)
  }
  return {
    kind: kind as GapKind,
    summary: field(input, 'summary'),
    want: field(input, 'want'),
  }
}

export type DigestGap = GapInput & { day: string }

/**
 * The plain text of the weekly email: the reports grouped by kind, newest
 * first within each, so a cluster of the same request stands out.
 */
export function digestText(gaps: DigestGap[], weekOf: string): string {
  if (gaps.length === 0) {
    return ''
  }
  const order: GapKind[] = ['broken', 'wrong', 'missing', 'confusing']
  const sections = order.flatMap((kind) => {
    const ofKind = gaps
      .filter((gap) => gap.kind === kind)
      .toSorted((a, b) => b.day.localeCompare(a.day))
    if (ofKind.length === 0) {
      return []
    }
    const items = ofKind.map(
      (gap) => `- ${gap.day}: ${gap.summary}\n  Would help: ${gap.want}`,
    )
    return [`${KIND_TITLES[kind]} (${ofKind.length})\n\n${items.join('\n\n')}`]
  })
  const count = gaps.length === 1 ? '1 report' : `${gaps.length} reports`
  return [
    `Howzit gap reports, week of ${weekOf}: ${count}.`,
    'The coach files these when it cannot help someone. They hold no names or account details.',
    ...sections,
  ].join('\n\n')
}

/**
 * A report with the person's name taken out. The tool asks for none, and
 * the models still opened with "Barry asked whether...". Reports are read
 * by people, so this holds whatever the model wrote.
 */
export function withoutName(text: string, name: string | undefined): string {
  const first = name?.trim().split(/\s+/)[0] ?? ''
  if (first.length < 2) {
    return text
  }
  const escaped = first.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`)
  return text
    .replaceAll(
      new RegExp(String.raw`(^|[.!?]\s+)${escaped}['’]s\b`, 'gi'),
      '$1Their',
    )
    .replaceAll(new RegExp(String.raw`\b${escaped}['’]s\b`, 'gi'), 'their')
    .replaceAll(
      new RegExp(String.raw`(^|[.!?]\s+)${escaped}\b`, 'gi'),
      '$1The person',
    )
    .replaceAll(new RegExp(String.raw`\b${escaped}\b`, 'gi'), 'the person')
}
